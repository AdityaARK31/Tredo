import type Database from "better-sqlite3";
import * as webPush from "web-push";
import { getDb } from "@/lib/db";

const MAX_DELIVERY_ATTEMPTS = 5;
const vapidSubject = process.env.VAPID_SUBJECT ?? "";
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY ?? "";
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY ?? "";
const pushConfigured = Boolean(vapidSubject && vapidPublicKey && vapidPrivateKey);

if (pushConfigured) {
  webPush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
}

type QueuedNotification = {
  id: number;
  reviewId: number;
  attempts: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  productSlug: string;
  productName: string;
  commenterName: string;
};

type PushError = Error & { statusCode?: number };

export function getPushConfiguration() {
  return {
    configured: pushConfigured,
    publicKey: pushConfigured ? vapidPublicKey : null,
  };
}

export function enqueueCommentNotifications(
  database: Database.Database,
  reviewId: number,
  productSlug: string,
  authorId: number,
) {
  database.prepare(`
    INSERT INTO push_notification_queue (review_id, subscription_id)
    SELECT ?, subscription.id
    FROM push_subscriptions AS subscription
    INNER JOIN (
      SELECT DISTINCT user_id
      FROM reviews
      WHERE product_slug = ? AND user_id != ?
    ) AS participant ON participant.user_id = subscription.user_id
    WHERE subscription.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ON CONFLICT(review_id, subscription_id) DO NOTHING
  `).run(reviewId, productSlug, authorId);
}

function retryAt(attempts: number) {
  const delayMinutes = Math.min(60, 2 ** attempts);
  return new Date(Date.now() + delayMinutes * 60_000).toISOString();
}

function errorMessage(error: unknown) {
  return (error instanceof Error ? error.message : "Unknown push delivery error").slice(0, 500);
}

export async function processNotificationQueue(limit = 25) {
  if (!pushConfigured) {
    return { configured: false, processed: 0, delivered: 0, failed: 0 };
  }

  const database = getDb();
  database.prepare(`
    UPDATE push_notification_queue
    SET status = 'pending', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE status = 'processing'
      AND updated_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 minutes')
  `).run();
  database.prepare(`
    DELETE FROM push_subscriptions
    WHERE expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  `).run();

  const notifications = database.prepare(`
    SELECT queue.id, queue.review_id AS reviewId, queue.attempts,
           subscription.endpoint, subscription.p256dh, subscription.auth,
           review.product_slug AS productSlug, review.user_name AS commenterName,
           product.name AS productName
    FROM push_notification_queue AS queue
    INNER JOIN push_subscriptions AS subscription ON subscription.id = queue.subscription_id
    INNER JOIN reviews AS review ON review.id = queue.review_id
    INNER JOIN products AS product ON product.slug = review.product_slug
    WHERE queue.status = 'pending'
      AND queue.next_attempt_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      AND subscription.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    ORDER BY queue.id
    LIMIT ?
  `).all(Math.max(1, Math.min(limit, 100))) as QueuedNotification[];

  let delivered = 0;
  let failed = 0;

  for (const notification of notifications) {
    const claimed = database.prepare(`
      UPDATE push_notification_queue
      SET status = 'processing', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND status = 'pending'
    `).run(notification.id);
    if (claimed.changes === 0) continue;

    try {
      await webPush.sendNotification(
        {
          endpoint: notification.endpoint,
          keys: { p256dh: notification.p256dh, auth: notification.auth },
        },
        JSON.stringify({
          title: `New comment on ${notification.productName}`,
          body: `${notification.commenterName} added a comment.`,
          tag: `product-comment-${notification.reviewId}`,
          url: `/products/${encodeURIComponent(notification.productSlug)}#customer-comments`,
        }),
        { TTL: 60 * 60, urgency: "normal" },
      );
      database.prepare(`
        UPDATE push_notification_queue
        SET status = 'sent', attempts = attempts + 1,
            delivered_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), last_error = NULL
        WHERE id = ?
      `).run(notification.id);
      delivered += 1;
    } catch (error) {
      const statusCode = (error as PushError).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        database.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(notification.endpoint);
        failed += 1;
        continue;
      }

      const attempts = notification.attempts + 1;
      const exhausted = attempts >= MAX_DELIVERY_ATTEMPTS;
      database.prepare(`
        UPDATE push_notification_queue
        SET status = ?, attempts = ?, next_attempt_at = ?, last_error = ?,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ?
      `).run(
        exhausted ? "failed" : "pending",
        attempts,
        retryAt(attempts),
        errorMessage(error),
        notification.id,
      );
      failed += 1;
    }
  }

  return {
    configured: true,
    processed: delivered + failed,
    delivered,
    failed,
  };
}
