import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import type Stripe from "stripe";
import { createCustomerOrder, getOwnedPaymentOrder, OrderServiceError } from "../lib/order-service";
import { applyStripeSession } from "../lib/payment-service";
import { runMigrations } from "../lib/migrations";

function setupDatabase() {
  const database = new Database(":memory:");
  database.pragma("foreign_keys = ON");
  database.exec(readFileSync(join(process.cwd(), "lib", "schema.sql"), "utf8"));
  const insertUser = database.prepare("INSERT INTO users (name, email, password) VALUES (?, ?, 'hash')");
  insertUser.run("First User", "first@example.com");
  insertUser.run("Second User", "second@example.com");
  const insertProduct = database.prepare(`
    INSERT INTO products (name, sku, availability, price, color, quantity, product_details, category, subcategory, brand, slug, is_active)
    VALUES (?, ?, 'In stock', ?, 'Black', ?, 'Test product', 'Menswear', 'Test', 'Tredo', ?, 1)
  `);
  insertProduct.run("Main product", "MAIN", 123, 5, "main-product");
  insertProduct.run("Last product", "LAST", 10, 1, "last-product");
  return database;
}

function checkoutInput(overrides: Record<string, unknown> = {}) {
  return {
    userId: 1,
    fullName: "First User",
    phone: "0123456789",
    email: "first@example.com",
    address: "Test address",
    paymentMethod: "stripe",
    checkoutRequestId: "checkout_request_0001",
    items: [{ id: "main-product", quantity: 2 }],
    ...overrides,
  };
}

function stripeSession(order: ReturnType<typeof createCustomerOrder>["order"], state: "paid" | "expired") {
  return {
    id: `cs_test_order_${order.id}`,
    livemode: false,
    metadata: { source: "tredo", orderId: String(order.id), userId: String(order.userId), checkoutRequestId: order.checkoutRequestId },
    client_reference_id: String(order.id),
    currency: order.currency,
    amount_total: order.totalMinor,
    payment_status: state === "paid" ? "paid" : "unpaid",
    status: state === "paid" ? "complete" : "expired",
    payment_intent: state === "paid" ? `pi_test_order_${order.id}` : null,
  } as unknown as Stripe.Checkout.Session;
}

test("server prices, idempotent checkout, and paid events change stock once", () => {
  const database = setupDatabase();
  try {
    const first = createCustomerOrder(checkoutInput(), database);
    assert.equal(first.created, true);
    assert.equal(first.order.totalMinor, 24600);
    assert.equal(first.order.items[0].unitAmountMinor, 12300);
    assert.equal(database.prepare("SELECT quantity FROM products WHERE slug = 'main-product'").pluck().get(), 3);
    assert.equal(getOwnedPaymentOrder(first.order.id, 1, database)?.id, first.order.id);
    assert.equal(getOwnedPaymentOrder(first.order.id, 2, database), null);

    const repeated = createCustomerOrder(checkoutInput(), database);
    assert.equal(repeated.created, false);
    assert.equal(repeated.order.id, first.order.id);
    assert.equal(database.prepare("SELECT quantity FROM products WHERE slug = 'main-product'").pluck().get(), 3);

    assert.throws(
      () => createCustomerOrder(checkoutInput({ address: "Changed address" }), database),
      (error) => error instanceof OrderServiceError && error.code === "REQUEST_CONFLICT",
    );

    const session = stripeSession(first.order, "paid");
    assert.equal(applyStripeSession(session, "evt_paid_1", "checkout.session.completed", database).changed, true);
    assert.equal(applyStripeSession(session, "evt_paid_1", "checkout.session.completed", database).duplicate, true);
    const paid = database.prepare("SELECT payment_status, inventory_status FROM orders WHERE id = ?").get(first.order.id) as { payment_status: string; inventory_status: string };
    assert.deepEqual(paid, { payment_status: "paid", inventory_status: "committed" });
    assert.equal(database.prepare("SELECT quantity FROM products WHERE slug = 'main-product'").pluck().get(), 3);

    const lateExpiry = { ...session, payment_status: "unpaid", status: "expired" } as Stripe.Checkout.Session;
    applyStripeSession(lateExpiry, "evt_expired_late", "checkout.session.expired", database);
    assert.equal(database.prepare("SELECT payment_status FROM orders WHERE id = ?").pluck().get(first.order.id), "paid");
    assert.equal(database.prepare("SELECT quantity FROM products WHERE slug = 'main-product'").pluck().get(), 3);
  } finally {
    database.close();
  }
});

test("the payment migration preserves existing orders and creates a backup", () => {
  const directory = mkdtempSync(join(tmpdir(), "tredo-payment-migration-"));
  const databasePath = join(directory, "legacy.sqlite");
  const database = new Database(databasePath);
  try {
    database.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, password TEXT NOT NULL);
      CREATE TABLE products (id INTEGER PRIMARY KEY, quantity INTEGER NOT NULL);
      CREATE TABLE orders (
        id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), full_name TEXT NOT NULL,
        phone TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL, subtotal REAL NOT NULL,
        delivery_fee REAL NOT NULL, total REAL NOT NULL, status TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE order_items (
        id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER REFERENCES products(id),
        product_slug TEXT NOT NULL, name TEXT NOT NULL, brand TEXT NOT NULL, price REAL NOT NULL, quantity INTEGER NOT NULL
      );
      INSERT INTO users VALUES (1, 'Legacy User', 'legacy@example.com', 'hash');
      INSERT INTO products VALUES (1, 4);
      INSERT INTO orders (id, user_id, full_name, phone, email, address, subtotal, delivery_fee, total, status)
        VALUES (1, 1, 'Legacy User', '1', 'legacy@example.com', 'Address', 12.34, 0, 12.34, 'Pending');
      INSERT INTO order_items VALUES (1, 1, 1, 'legacy', 'Legacy product', 'Tredo', 12.34, 1);
    `);
    runMigrations(database, databasePath);
    const migrated = database.prepare("SELECT payment_status AS paymentStatus, total_minor AS totalMinor FROM orders WHERE id = 1").get() as { paymentStatus: string; totalMinor: number };
    assert.deepEqual(migrated, { paymentStatus: "unknown", totalMinor: 1234 });
    assert.equal(database.prepare("SELECT unit_amount_minor FROM order_items WHERE id = 1").pluck().get(), 1234);
    assert.equal(existsSync(join(directory, "tredo.before-stripe-payments.sqlite")), true);
    assert.equal(database.prepare("SELECT COUNT(*) FROM schema_migrations WHERE version = 1").pluck().get(), 1);
  } finally {
    database.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("an expired Stripe Session releases its stock reservation once", () => {
  const database = setupDatabase();
  try {
    const order = createCustomerOrder(checkoutInput({ checkoutRequestId: "checkout_request_0002", items: [{ id: "last-product", quantity: 1 }] }), database).order;
    assert.equal(database.prepare("SELECT quantity FROM products WHERE slug = 'last-product'").pluck().get(), 0);
    const session = stripeSession(order, "expired");
    assert.equal(applyStripeSession(session, "evt_expired_1", "checkout.session.expired", database).changed, true);
    assert.equal(applyStripeSession(session, "evt_expired_1", "checkout.session.expired", database).duplicate, true);
    assert.equal(database.prepare("SELECT quantity FROM products WHERE slug = 'last-product'").pluck().get(), 1);
    const state = database.prepare("SELECT payment_status, inventory_status FROM orders WHERE id = ?").get(order.id) as { payment_status: string; inventory_status: string };
    assert.deepEqual(state, { payment_status: "expired", inventory_status: "released" });
  } finally {
    database.close();
  }
});

test("only one customer can reserve the final stock item", () => {
  const database = setupDatabase();
  try {
    createCustomerOrder(checkoutInput({ checkoutRequestId: "checkout_request_0003", items: [{ id: "last-product", quantity: 1 }] }), database);
    assert.throws(
      () => createCustomerOrder(checkoutInput({ userId: 2, email: "second@example.com", checkoutRequestId: "checkout_request_0004", items: [{ id: "last-product", quantity: 1 }] }), database),
      (error) => error instanceof OrderServiceError && error.code === "INSUFFICIENT_STOCK",
    );
    assert.equal(database.prepare("SELECT COUNT(*) FROM orders").pluck().get(), 1);
    assert.equal(database.prepare("SELECT quantity FROM products WHERE slug = 'last-product'").pluck().get(), 0);
  } finally {
    database.close();
  }
});
