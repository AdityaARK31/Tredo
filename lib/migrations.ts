import type Database from "better-sqlite3";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

const PAYMENT_MIGRATION_VERSION = 1;

function quoteSqlString(value: string) {
  return `'${value.replaceAll("'", "''")}'`;
}

function hasColumn(database: Database.Database, table: string, column: string) {
  const columns = database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return columns.some((entry) => entry.name === column);
}

function addColumn(database: Database.Database, table: string, column: string, definition: string) {
  if (!hasColumn(database, table, column)) database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

export function runMigrations(database: Database.Database, databasePath: string) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    )
  `);

  const applied = database.prepare("SELECT 1 FROM schema_migrations WHERE version = ?").get(PAYMENT_MIGRATION_VERSION);
  if (applied) return;

  const backupPath = join(dirname(databasePath), "tredo.before-stripe-payments.sqlite");
  if (!existsSync(backupPath)) database.exec(`VACUUM INTO ${quoteSqlString(backupPath)}`);

  database.transaction(() => {
    addColumn(database, "orders", "payment_method", "TEXT CHECK (payment_method IS NULL OR payment_method IN ('cash_on_delivery', 'stripe'))");
    addColumn(database, "orders", "payment_status", "TEXT NOT NULL DEFAULT 'unknown' CHECK (payment_status IN ('unknown', 'unpaid', 'paid', 'failed', 'expired'))");
    addColumn(database, "orders", "currency", "TEXT NOT NULL DEFAULT 'usd'");
    addColumn(database, "orders", "total_minor", "INTEGER CHECK (total_minor IS NULL OR total_minor >= 0)");
    addColumn(database, "orders", "checkout_request_id", "TEXT");
    addColumn(database, "orders", "checkout_request_hash", "TEXT");
    addColumn(database, "orders", "stripe_checkout_session_id", "TEXT");
    addColumn(database, "orders", "stripe_payment_intent_id", "TEXT");
    addColumn(database, "orders", "paid_at", "TEXT");
    addColumn(database, "orders", "checkout_expires_at", "TEXT");
    addColumn(database, "orders", "inventory_status", "TEXT NOT NULL DEFAULT 'none' CHECK (inventory_status IN ('none', 'reserved', 'committed', 'released'))");
    addColumn(database, "order_items", "unit_amount_minor", "INTEGER CHECK (unit_amount_minor IS NULL OR unit_amount_minor >= 0)");

    database.exec(`
      UPDATE orders SET total_minor = CAST(ROUND(total * 100) AS INTEGER) WHERE total_minor IS NULL;
      UPDATE order_items SET unit_amount_minor = CAST(ROUND(price * 100) AS INTEGER) WHERE unit_amount_minor IS NULL;
      CREATE TABLE IF NOT EXISTS stripe_webhook_events (
        event_id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
        processed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_checkout_request ON orders(user_id, checkout_request_id) WHERE checkout_request_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_stripe_session ON orders(stripe_checkout_session_id) WHERE stripe_checkout_session_id IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_stripe_payment_intent ON orders(stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_orders_unresolved_payment ON orders(payment_method, payment_status, checkout_expires_at);
    `);
    database.prepare("INSERT INTO schema_migrations (version, name) VALUES (?, ?)").run(PAYMENT_MIGRATION_VERSION, "stripe payments and inventory reservations");
  })();
}
