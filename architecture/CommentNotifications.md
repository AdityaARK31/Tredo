# Phone notifications for product comments

## Proposed behavior

A signed-in customer can enable phone alerts. When another customer posts an accepted comment, the phone shows “New comment on [product name]”. Tapping it opens the product’s comments. The author is excluded on every device.

The proposed audience is customers who have previously commented on the same product and enabled alerts on their phone. The audience is still a product decision. Store-wide alerts for all opted-in customers would use a broader recipient query and would need different wording on the opt-in control.

## Implementation plan

1. **Offer alerts from the comment section.** Add a “Notify me about products I’ve commented on” control to `components/UserReview.tsx`. Explain the scope before requesting browser permission. On approval, register a service worker and save the device’s push subscription. Provide a control to turn alerts off. Customers can still comment if permission is denied.
2. **Associate each phone with its signed-in user.** Add an authenticated subscription route at `app/api/push/subscriptions/route.ts`. Use `lib/session.ts` to identify the owner and record the session expiry. Extend `lib/schema.sql` with a SQLite table containing the user ID, unique device endpoint, encryption keys and expiry. Update the device binding on sign-in and revoke it on that device’s logout through `app/api/auth/logout/route.ts`.
3. **Queue delivery when the comment is saved.** In the customer POST handler in `app/api/reviews/route.ts`, keep the existing session, product and language checks. Use one SQLite transaction to insert the review and queue deliveries for eligible devices. Select distinct devices using the product slug and exclude the author by user ID. A unique review ID and subscription ID pair prevents duplicate queue entries.
4. **Deliver the notification.** A server-side worker will process queued deliveries using a Web Push library and VAPID credentials. Recheck subscription ownership and expiry before sending. Retry temporary failures and remove expired endpoints reported by the push service. The comment stays saved if a phone is unreachable. Keep the VAPID private key on the server and serve the site over HTTPS.
5. **Open the relevant discussion.** Add `public/sw.js` to display the product name and open a same-origin product URL on tap. Add a comments anchor in `components/UserReview.tsx`. Use the review ID as the notification tag so a retried delivery can replace the earlier alert.

## Phone support and verification

Add a standalone web app manifest in `app/manifest.ts`. For iPhone users, explain how to add Tredo to the Home Screen and enable alerts from there. WebKit introduced Home Screen Web Push in iOS 16.4 and requires a user gesture for the permission request. [WebKit’s iOS Web Push guide](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

Test on Android and an iPhone Home Screen installation with two customer accounts. Have both comment on the same product, enable alerts on the recipient’s phone, close the storefront, and post another comment as the author. Verify that tapping the alert opens the right discussion. Check that the author, signed-out devices and customers who only commented on other products receive no alert. Also test a rejected comment, denied permission, opt-out and a temporary delivery failure.

## Implementation

The notification system uses these files:

- `components/CommentNotifications.tsx` provides the signed-in customer opt-in and opt-out control.
- `lib/push-client.ts` registers `public/sw.js`, creates the browser subscription and synchronizes it with the signed-in account.
- `app/api/push/subscriptions/route.ts` authenticates subscription creation and removal.
- `lib/push-notifications.ts` selects eligible customers, creates durable queue entries, sends Web Push messages and handles retries or expired endpoints.
- `app/api/push/deliver/route.ts` processes pending retries for an authenticated scheduler.
- `app/api/reviews/route.ts` inserts the comment and its notification queue entries in one SQLite transaction, then starts immediate delivery after the response.
- `app/api/auth/logout/route.ts` removes the current phone subscription before clearing the session.
- `app/manifest.ts` enables standalone installation and `public/sw.js` displays and opens notifications.
- `lib/schema.sql` defines `push_subscriptions` and `push_notification_queue`.

The server requires `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `PUSH_DELIVERY_SECRET`. Local values live in the ignored `.env` file. Set separate secrets in the production environment.

Schedule an authenticated GET or POST request to `/api/push/deliver` with `Authorization: Bearer <PUSH_DELIVERY_SECRET>`. Immediate delivery runs after each accepted comment. The scheduled request handles temporary failures and remaining batches.
