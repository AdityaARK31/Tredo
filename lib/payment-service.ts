import Stripe from "stripe";
import type Database from "better-sqlite3";
import { getDb } from "@/lib/db";
import { getAppUrl, getStripe } from "@/lib/stripe";
import { getSavedOrder, releaseStripeReservation, type SavedOrder } from "@/lib/order-service";

function paymentIntentId(value: string | Stripe.PaymentIntent | null) {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

function orderIdFromSession(session: Stripe.Checkout.Session) {
  const raw = session.metadata?.orderId ?? session.client_reference_id ?? "";
  return /^[1-9]\d*$/.test(raw) ? Number(raw) : null;
}

function unknownStripeOutcome(error: unknown) {
  return error instanceof Stripe.errors.StripeConnectionError
    || error instanceof Stripe.errors.StripeAPIError
    || error instanceof Stripe.errors.StripeRateLimitError;
}

export async function createOrResumeStripeCheckout(order: SavedOrder) {
  if (order.paymentMethod !== "stripe") throw new Error("This order does not use Stripe.");
  if (order.paymentStatus === "paid") throw new Error("This order has already been paid.");
  if (order.paymentStatus === "expired" || order.paymentStatus === "failed" || order.inventoryStatus === "released") {
    throw new Error("This payment attempt is no longer available. Start checkout again.");
  }

  let stripe: Stripe;
  let appUrl: string;
  try {
    stripe = getStripe();
    appUrl = getAppUrl();
  } catch (error) {
    releaseStripeReservation(order.id, "failed");
    throw error;
  }
  if (order.stripeCheckoutSessionId) {
    let existing: Stripe.Checkout.Session;
    try {
      existing = await stripe.checkout.sessions.retrieve(order.stripeCheckoutSessionId);
    } catch (error) {
      if (!unknownStripeOutcome(error)) releaseStripeReservation(order.id, "failed");
      throw error;
    }
    if (existing.status === "open" && existing.url) return { orderId: order.id, checkoutUrl: existing.url };
    if (existing.payment_status === "paid") {
      applyStripeSession(existing, `resume:${existing.id}:paid`, "checkout.session.completed");
      throw new Error("This order has already been paid.");
    }
    if (existing.status === "expired") {
      applyStripeSession(existing, `resume:${existing.id}:expired`, "checkout.session.expired");
      throw new Error("This payment attempt expired. Start checkout again.");
    }
    throw new Error("This Stripe payment is still being confirmed.");
  }

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      allowed_payment_method_types: ["card"],
      customer_email: order.email,
      client_reference_id: String(order.id),
      metadata: { source: "tredo", orderId: String(order.id), userId: String(order.userId), checkoutRequestId: order.checkoutRequestId },
      line_items: order.items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: order.currency,
          unit_amount: item.unitAmountMinor,
          product_data: { name: item.name, metadata: { productSlug: item.productSlug } },
        },
      })),
      success_url: `${appUrl}/checkout/success?order_id=${order.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/checkout/cancel?order_id=${order.id}`,
    }, { idempotencyKey: `tredo-checkout-${order.userId}-${order.checkoutRequestId}` });
  } catch (error) {
    if (!unknownStripeOutcome(error)) releaseStripeReservation(order.id, "failed");
    throw error;
  }

  if (!session.url) throw new Error("Stripe did not return a checkout URL.");
  const expiresAt = new Date(session.expires_at * 1000).toISOString();
  const database = getDb();
  const updated = database.prepare(`
    UPDATE orders SET stripe_checkout_session_id = ?, checkout_expires_at = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND payment_method = 'stripe' AND (stripe_checkout_session_id IS NULL OR stripe_checkout_session_id = ?)
  `).run(session.id, expiresAt, order.id, session.id);
  if (updated.changes !== 1) throw new Error("The Stripe session could not be linked to the order.");
  return { orderId: order.id, checkoutUrl: session.url };
}

export function applyStripeSession(session: Stripe.Checkout.Session, eventId: string, eventType: string, database: Database.Database = getDb()) {
  if (session.livemode) throw new Error("Live Stripe events are not accepted by this sandbox integration.");
  const orderId = orderIdFromSession(session);
  if (!orderId) throw new Error("Stripe Session is missing a valid order reference.");
  return database.transaction(() => {
    const duplicate = database.prepare("SELECT 1 FROM stripe_webhook_events WHERE event_id = ?").get(eventId);
    if (duplicate) return { orderId, duplicate: true, changed: false };

    const order = getSavedOrder(orderId, database);
    if (!order || order.paymentMethod !== "stripe" || session.metadata?.source !== "tredo") throw new Error("The Stripe Session does not match a Tredo Stripe order.");
    if (session.metadata?.userId && session.metadata.userId !== String(order.userId)) throw new Error("Stripe Session user mismatch.");
    if (session.metadata?.checkoutRequestId && session.metadata.checkoutRequestId !== order.checkoutRequestId) throw new Error("Stripe Session checkout mismatch.");
    if (order.stripeCheckoutSessionId && order.stripeCheckoutSessionId !== session.id) throw new Error("Stripe Session ID mismatch.");
    if (session.currency !== order.currency || session.amount_total !== order.totalMinor) throw new Error("Stripe Session amount or currency mismatch.");

    let changed = false;
    if (session.payment_status === "paid") {
      const result = database.prepare(`
        UPDATE orders SET payment_status = 'paid', inventory_status = 'committed',
          stripe_checkout_session_id = ?, stripe_payment_intent_id = ?, paid_at = COALESCE(paid_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ? AND payment_status != 'paid' AND inventory_status = 'reserved'
      `).run(session.id, paymentIntentId(session.payment_intent), orderId);
      changed = result.changes === 1;
    } else if (eventType === "checkout.session.expired" || session.status === "expired") {
      if (order.paymentStatus !== "paid" && order.inventoryStatus === "reserved") {
        const restore = database.prepare("UPDATE products SET quantity = quantity + ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?");
        for (const item of order.items) if (item.productId) restore.run(item.quantity, item.productId);
        database.prepare(`
          UPDATE orders SET payment_status = 'expired', inventory_status = 'released',
            stripe_checkout_session_id = COALESCE(stripe_checkout_session_id, ?), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
          WHERE id = ?
        `).run(session.id, orderId);
        changed = true;
      }
    }

    database.prepare("INSERT INTO stripe_webhook_events (event_id, event_type, order_id) VALUES (?, ?, ?)").run(eventId, eventType, orderId);
    return { orderId, duplicate: false, changed };
  })();
}

export async function reconcileStripeSession(sessionId: string) {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  return applyStripeSession(session, `reconcile:${session.id}:${session.status}:${session.payment_status}`, "reconciliation");
}
