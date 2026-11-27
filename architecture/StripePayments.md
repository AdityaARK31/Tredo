# Stripe sandbox payments and saved orders

Status: implemented in code. A Stripe sandbox secret key and webhook signing secret must still be added to `.env` before an end-to-end payment can run.

## Goal and chosen approach

Customers choose **Cash on delivery** or **Stripe** in the existing checkout form. Both choices save the order and its items in the existing SQLite database. Stripe customers are redirected to Stripe's hosted Checkout page to enter test card details, then return to Tredo to see their payment result.

Use Stripe's sandbox, one-time payments, and card payments for the first implementation. Use USD to match the current dollar prices and keep delivery free. Real payments, subscriptions, and automated refunds are outside this initial implementation.

The server creates a Checkout Session and returns its hosted URL. This approach needs the server-side `stripe` package. It does not require a custom card form, `@stripe/react-stripe-js`, or a browser publishable key. Card details stay on Stripe's page. See [Stripe's Checkout Session API](https://docs.stripe.com/api/checkout/sessions/create).

## What already exists

- `components/Checkout.tsx` collects customer details and contains both payment options. Currently it sends every submission to `POST /api/orders` without the payment method, then clears the cart immediately.
- `app/api/orders/route.ts` already authenticates customer submissions, reads product prices from the database, and saves `orders` and `order_items` in a transaction.
- `lib/db.ts` opens `data/tredo.sqlite` using `better-sqlite3`. `lib/schema.sql` defines the tables.
- The existing order route checks stock but does not decrement it when saving an order.
- `components/Orders.tsx` displays orders for administrators. `proxy.ts` protects administrative order operations.
- Stripe is not installed, and the database has no payment method, payment status, or Stripe identifiers yet.

The older `architecture/Save&ShowOrders.md` describes MongoDB. This plan follows the current SQLite implementation. No MongoDB connection or Mongoose order model is needed.

## Existing files to reuse and update

| Existing file | Planned use or change |
| --- | --- |
| `components/Checkout.tsx` | Submit the selected method. Send cash orders to the existing route and Stripe orders to the new Checkout Session route. Redirect to Stripe when a URL is returned. Preserve the selection through sign-in. Keep the cart during an unfinished payment. |
| `app/api/orders/route.ts` | Retain cash order creation and admin listing. Share validation and persistence with the Stripe flow. Save the cash payment method explicitly and return payment fields in admin responses. Reject Stripe submissions here so they cannot bypass the payment flow. Protect paid orders from deletion or payment-field edits through existing admin actions. |
| `lib/db.ts` | Run versioned migrations for existing databases before serving requests. Keep SQLite transactions short and separate from Stripe network requests. |
| `lib/schema.sql` | Define payment fields and supporting tables for new databases. |
| `context/CartContext.tsx` | Reuse cart state and local storage. Add a way to remove purchased quantities after confirmed payment while retaining items added during the redirect. Make cleanup safe on repeated success-page visits. |
| `components/Orders.tsx` | Show payment method and payment status separately from delivery/order status. Prevent unpaid Stripe orders from being marked ready for fulfillment. |
| `package.json` and `package-lock.json` | Add the `stripe` server SDK and the focused test command. |
| `.env` | Add sandbox configuration locally. Keep secrets out of committed files and browser bundles. |

These existing files are reused with little or no expected change:

| Existing file | Role |
| --- | --- |
| `lib/session.ts` | Identify the customer from the verified session cookie. |
| `app/api/auth/session/route.ts` | Existing checkout sign-in check. |
| `components/SignIn-SignUp-Modal.tsx` | Existing sign-in experience. |
| `app/cart/page.tsx` | Continue rendering the checkout component. |
| `app/admin/orders/page.tsx` | Continue rendering the updated admin order table. |
| `proxy.ts` and `lib/admin-auth.ts` | Keep admin operations protected. New customer routes must check sessions themselves. The Stripe webhook authenticates Stripe's signature rather than a customer/admin cookie. |

## Files created during implementation

| New file | Responsibility |
| --- | --- |
| `lib/stripe.ts` | Server-only Stripe client, sandbox key validation, and trusted application URL configuration. Reject live keys for this sandbox implementation. |
| `lib/order-service.ts` | Shared customer/cart validation, server-calculated totals, order/item persistence, stock reservation, and repeat-request handling. |
| `lib/payment-service.ts` | Create/recover Checkout Sessions and apply verified payment or expiry results exactly once. Shared by the webhook and reconciliation task. |
| `lib/migrations.ts` | Versioned migration runner, including adding payment columns to existing tables without deleting orders. `CREATE TABLE IF NOT EXISTS` alone cannot add columns to an existing table. |
| `app/api/stripe/checkout/route.ts` | Authenticated `POST`: validate checkout, save an unpaid order, create or reuse its Stripe Session, and return `{ orderId, checkoutUrl }`. |
| `app/api/stripe/webhook/route.ts` | `POST`: verify the raw request body and Stripe signature, then record payment completion or Session expiry in the database. |
| `app/api/orders/[id]/payment-status/route.ts` | Authenticated `GET`: return minimal payment/order data only to the owner. Disable caching. A Session ID or order ID alone must not grant access. |
| `app/checkout/success/page.tsx` | Return page that renders the payment result component. |
| `components/PaymentResult.tsx` | Fetch the owned order's status, show confirmation or “Confirming payment”, poll briefly while confirmation is pending, and clean up purchased cart items only after confirmed payment. Offer a retry of the status check if confirmation takes longer. |
| `app/checkout/cancel/page.tsx` | Explain that checkout was left unfinished and link back to the cart. Visiting this URL does not mark the order cancelled or release stock. |
| `scripts/reconcile-payments.ts` | Scheduled task to retrieve unresolved Stripe Sessions, recover from missed webhooks/timeouts, and release reservations after confirmed expiry. |
| `.env.example` | Configuration names and placeholders only. |
| `tests/payments.test.ts` | Isolated database tests for totals, duplicate requests/events, ownership, payment transitions, and stock handling. Use mocked Stripe calls for automated tests. |

The files above are now present in the project. The Stripe and webhook credentials remain environment-specific and are intentionally absent from source control.

## Database changes

Reuse `orders`, `order_items`, `products`, and `users` in `data/tredo.sqlite`. Do not create a second order database.

Add these fields to `orders`:

| Field | Purpose |
| --- | --- |
| `payment_method` | `cash_on_delivery` or `stripe`. Allow unknown/null on historical orders whose method was never recorded. |
| `payment_status` | `unknown`, `unpaid`, `paid`, `failed`, or `expired`. Historical orders start as `unknown`, never automatically `paid`. |
| `currency` | `usd` for this implementation. |
| `total_minor` | Authoritative integer total in cents, calculated on the server. |
| `checkout_request_id` | Unique per user and logical checkout attempt, preventing duplicate order creation on retries. |
| `checkout_request_hash` | Detect reuse of the same request ID with changed items, address, or payment method. |
| `stripe_checkout_session_id` | Unique nullable Session ID linking the order to Stripe. |
| `stripe_payment_intent_id` | Nullable unique payment identifier for support and future refund work. |
| `paid_at` | Timestamp of confirmed payment. |
| `checkout_expires_at` | Stripe Session expiry used for reconciliation. |
| `inventory_status` | `none`, `reserved`, `committed`, or `released`, so stock changes happen once. |

Add `unit_amount_minor` to order items for immutable price snapshots. Preserve the existing decimal price/total fields for compatible display, deriving new values from the integer snapshots. Convert current database prices deterministically to cents, rejecting invalid/non-finite values and applying a consistent rounding rule. The browser's formatted prices are never authoritative.

Add `stripe_webhook_events`, keyed by Stripe event ID, with event type and processed time. Insert the event record and its order transition in the same transaction. A failed transaction must remain retryable.

Keep existing `orders.status` values (`Pending`, `Processing`, `Completed`, `Cancelled`) for fulfillment. Payment status is independent: a cash order may be `Pending` and `unpaid`, while a Stripe order may be `Pending` and `paid`. Only cash orders or paid Stripe orders are eligible for fulfillment. Cash collection should use a separate explicit admin confirmation if implemented later.

Migration steps must back up the database, preserve historical orders/items, track applied versions, and work on both a fresh database and the existing one. Never infer historical payment success from an order's fulfillment status.

## Customer and server flow

```text
Customer fills details and chooses payment method
                       |
              Sign in if necessary
                       |
          Server validates details and cart
              /                       \
     Cash on delivery                 Stripe
              |                         |
      POST /api/orders        POST /api/stripe/checkout
              |                         |
 Save order + items, unpaid   Save order + items, unpaid
 Commit stock allocation       Reserve stock atomically
              |                         |
 Show order confirmation       Create Checkout Session
 Clear purchased cart items     Return hosted payment URL
                                        |
                             Customer pays on Stripe
                                /                 \
                     Signed webhook          Browser returns
                            |                      |
                  Verify payment and         Read owned order
                  update SQLite to paid      from status API
                            |                      |
                  Commit reservation         Show confirmation
                                             once DB says paid
```

### Stripe payment details

1. Preserve a checkout request ID across retries and sign-in. Create a new ID for a new logical checkout after changing the order or after an expired attempt.
2. On the server, derive the customer identity from `getSession()`. Validate positive integer quantities, active products, customer fields, and availability. Calculate every charge from current database prices.
3. In a transaction, save the order, item snapshots, request hash, and stock reservation. A repeat request by the same user returns the same attempt. A changed payload with the same ID is rejected.
4. Outside the transaction, create a Checkout Session with `mode: payment`, card payments, server-generated line items, customer email, and the internal order ID in metadata/client reference. Use a stable Stripe idempotency key derived from the saved attempt.
5. Save the Session ID and expiry. Return the hosted URL and redirect the browser. Use `APP_URL` for success/cancel URLs rather than an arbitrary request host. The success URL identifies the order and may include Stripe's `{CHECKOUT_SESSION_ID}` placeholder.
6. Stripe sends a webhook independently of the browser redirect. Verify its signature against the raw body using `STRIPE_WEBHOOK_SECRET`. Confirm sandbox mode, Session/order association, `payment_status`, currency, and total against the saved order before marking it paid.
7. Handle `checkout.session.completed` only as a paid transition when payment is actually paid. Handle `checkout.session.expired` for abandoned unpaid attempts. If delayed payment methods are later enabled, add `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed` explicitly.
8. The success page reads the database through the owner-checked status endpoint. It never marks an order paid based on URL parameters or simply being opened. Confirmation must still work if the webhook arrives after the redirect, and the database must update even if the customer closes the browser.

Stripe recommends webhook-based fulfillment, checking payment status, and making fulfillment safe to execute more than once. See [Stripe's fulfillment guide](https://docs.stripe.com/checkout/fulfillment).

### Stock, retries, cancellation, and recovery

- Reserve stock by atomically reducing available `products.quantity` only when enough remains. Order insertion and stock adjustment belong to the same transaction. Record whether the order owns a reservation.
- A paid Stripe order commits its existing reservation without decrementing stock a second time. A definitively expired unpaid Session releases it once. Cash orders commit their stock allocation when created.
- A cancel-page visit or a declined card is not proof that the Session can never complete. Keep the reservation while the Session remains open and let the customer resume the same attempt.
- A definitive Session-creation error marks the attempt failed and releases stock. A network timeout has an unknown outcome: retry with the same Stripe idempotency key or reconcile before releasing anything or creating another attempt.
- The reconciliation script runs periodically, including during local testing when validating recovery. It retrieves Stripe state for unresolved attempts and uses the same payment-transition logic. It must confirm expiry remotely before releasing a reservation, so a delayed paid webhook cannot lead to overselling.
- Deduplicate both event IDs and order state transitions. Different events for an already paid order must not allocate stock again or downgrade it to unpaid/expired.
- Preserve paid orders and payment identifiers. Admin cancellation must not silently imply a Stripe refund. Block destructive deletion of Stripe attempts with active or completed payments. Handle ordinary unpaid cancellation and stock release through the shared service.
- Keep the cart on cancellation, declined payment, or pending confirmation. On success remove only the purchased snapshot quantities once, preserving unrelated additions made while the payment page was open.

## Sandbox configuration and local test flow

Proposed local configuration:

```dotenv
STRIPE_SECRET_KEY=sk_test_replace_with_sandbox_key
STRIPE_WEBHOOK_SECRET=whsec_replace_with_signing_secret
APP_URL=http://localhost:3000
```

Keep the existing `SESSION_SECRET`. Use credentials and webhook events from the same Stripe sandbox. Never expose the secret key with a `NEXT_PUBLIC_` prefix.

The `stripe` server dependency is installed. Install and authenticate the Stripe CLI separately, then start Next.js and forward local events in another terminal:

```sh
npm run dev
```

```sh
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Put the signing secret printed by this listener in `STRIPE_WEBHOOK_SECRET` and restart the app. This local signing secret differs from a deployed endpoint's secret. Signature checks require the unmodified request body. See [Stripe's webhook documentation](https://docs.stripe.com/webhooks).

Select Stripe in Tredo and complete an actual sandbox checkout with card `4242 4242 4242 4242`, a future expiry date, and any three-digit CVC. Sandbox transactions do not move real money. See [Stripe's test card instructions](https://docs.stripe.com/testing).

Confirm the result in three places: the Tredo success page, the admin orders table, and the matching Stripe sandbox payment. Inspect SQLite to verify the saved order/items, payment IDs, and payment status. Generated CLI events alone do not prove that a real Tredo order was linked correctly.

## Implementation order and acceptance checks

1. Add the SDK/configuration, database migration, and shared order/payment services. Verify migrations on an existing database copy and a fresh test database.
2. Connect cash orders to the shared validation/persistence path and confirm no Stripe call occurs for cash orders.
3. Implement authenticated Stripe Session creation and redirect. Verify modified browser prices, duplicate submissions, invalid quantities, and insufficient stock are handled correctly.
4. Add signed webhook handling and reconciliation. Verify invalid signatures cannot change orders, repeated events change stock once, and paid orders cannot be downgraded by later events.
5. Add success/cancel pages, owner-only status reads, cart cleanup, and payment columns in admin orders. Confirm another user cannot read an order by guessing its ID.
6. Test successful payment, declined card followed by retry, leaving Checkout, Session expiry, missing webhook followed by recovery, server timeout after Session creation, and a browser closed before redirect.
7. Test two customers competing for the last stock item and repeated success-page visits. Confirm money amounts match between Stripe and SQLite.
8. Run lint, TypeScript checks, production build, and the focused payment tests. Complete a real sandbox checkout with the local webhook listener running.

Completion means both payment methods save orders, Stripe payment confirmation is reflected reliably in SQLite, and the admin can distinguish unpaid cash orders from paid Stripe orders.
