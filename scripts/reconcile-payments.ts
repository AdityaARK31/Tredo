import { getDb } from "../lib/db";
import { createOrResumeStripeCheckout, reconcileStripeSession } from "../lib/payment-service";
import { getSavedOrder } from "../lib/order-service";

async function main() {
  const database = getDb();
  const unresolved = database.prepare(`
    SELECT id, stripe_checkout_session_id AS sessionId
    FROM orders
    WHERE payment_method = 'stripe' AND payment_status = 'unpaid' AND inventory_status = 'reserved'
    ORDER BY id
  `).all() as { id: number; sessionId: string | null }[];

  let checked = 0;
  let failed = 0;
  for (const entry of unresolved) {
    try {
      if (entry.sessionId) await reconcileStripeSession(entry.sessionId);
      else {
        const order = getSavedOrder(entry.id, database);
        if (order) await createOrResumeStripeCheckout(order);
      }
      checked += 1;
    } catch (error) {
      failed += 1;
      console.error(`Unable to reconcile Stripe order #${entry.id}:`, error);
    }
  }
  console.log(`Stripe reconciliation finished: ${checked} checked, ${failed} failed.`);
  if (failed) process.exitCode = 1;
}

void main();
