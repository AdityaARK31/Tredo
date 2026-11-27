import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { getDb } from "@/lib/db";

export type PaymentMethod = "cash_on_delivery" | "stripe";
export type PaymentStatus = "unknown" | "unpaid" | "paid" | "failed" | "expired";
export type SubmittedOrderItem = { id?: unknown; quantity?: unknown };

type ProductRow = {
  id: number;
  slug: string;
  name: string;
  brand: string;
  price: number;
  quantity: number;
};

export type SavedOrderItem = {
  productId: number | null;
  productSlug: string;
  name: string;
  brand: string;
  unitAmountMinor: number;
  quantity: number;
};

export type SavedOrder = {
  id: number;
  userId: number;
  email: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  currency: string;
  totalMinor: number;
  checkoutRequestId: string;
  checkoutRequestHash: string;
  stripeCheckoutSessionId: string | null;
  checkoutExpiresAt: string | null;
  inventoryStatus: "none" | "reserved" | "committed" | "released";
  items: SavedOrderItem[];
};

export class OrderServiceError extends Error {
  constructor(public code: "INVALID_INPUT" | "INVALID_SESSION" | "PRODUCT_UNAVAILABLE" | "INSUFFICIENT_STOCK" | "REQUEST_CONFLICT", message: string) {
    super(message);
  }
}

function moneyToMinorUnits(value: number) {
  if (!Number.isFinite(value) || value < 0) throw new OrderServiceError("PRODUCT_UNAVAILABLE", "A product has an invalid price.");
  return Math.round((value + Number.EPSILON) * 100);
}

function normalizeInput(input: {
  userId: number;
  fullName: unknown;
  phone: unknown;
  email: unknown;
  address: unknown;
  paymentMethod: unknown;
  checkoutRequestId: unknown;
  items: unknown;
}) {
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const phone = typeof input.phone === "string" ? input.phone.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const address = typeof input.address === "string" ? input.address.trim() : "";
  const paymentMethod = input.paymentMethod;
  const checkoutRequestId = typeof input.checkoutRequestId === "string" ? input.checkoutRequestId.trim() : "";
  const submittedItems = Array.isArray(input.items) ? input.items as SubmittedOrderItem[] : [];

  if (!Number.isSafeInteger(input.userId) || input.userId < 1) throw new OrderServiceError("INVALID_SESSION", "You must be logged in to place an order.");
  if (!fullName || fullName.length > 150 || !phone || phone.length > 50 || !address || address.length > 1000) throw new OrderServiceError("INVALID_INPUT", "All valid customer details are required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new OrderServiceError("INVALID_INPUT", "Please provide a valid email address.");
  if (paymentMethod !== "cash_on_delivery" && paymentMethod !== "stripe") throw new OrderServiceError("INVALID_INPUT", "Please select a valid payment method.");
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(checkoutRequestId)) throw new OrderServiceError("INVALID_INPUT", "The checkout request is invalid. Please try again.");
  if (!submittedItems.length || submittedItems.length > 100) throw new OrderServiceError("INVALID_INPUT", "Your cart is empty or contains invalid items.");

  const items = submittedItems.map((item) => {
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const quantity = item.quantity;
    if (!id || id.length > 200 || !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 1000) {
      throw new OrderServiceError("INVALID_INPUT", "Your cart is empty or contains invalid items.");
    }
    return { id, quantity: Number(quantity) };
  });
  if (new Set(items.map((item) => item.id)).size !== items.length) throw new OrderServiceError("INVALID_INPUT", "Your cart contains duplicate products.");

  const hashPayload = { fullName, phone, email, address, paymentMethod, items: [...items].sort((a, b) => a.id.localeCompare(b.id)) };
  const checkoutRequestHash = createHash("sha256").update(JSON.stringify(hashPayload)).digest("hex");
  return { fullName, phone, email, address, paymentMethod, checkoutRequestId, checkoutRequestHash, items };
}

function readSavedOrder(database: Database.Database, orderId: number) {
  const row = database.prepare(`
    SELECT id, user_id AS userId, email, payment_method AS paymentMethod, payment_status AS paymentStatus,
      currency, total_minor AS totalMinor, checkout_request_id AS checkoutRequestId,
      checkout_request_hash AS checkoutRequestHash, stripe_checkout_session_id AS stripeCheckoutSessionId,
      checkout_expires_at AS checkoutExpiresAt, inventory_status AS inventoryStatus
    FROM orders WHERE id = ?
  `).get(orderId) as Omit<SavedOrder, "items"> | undefined;
  if (!row || (row.paymentMethod !== "cash_on_delivery" && row.paymentMethod !== "stripe")) return null;
  const items = database.prepare(`
    SELECT product_id AS productId, product_slug AS productSlug, name, brand,
      unit_amount_minor AS unitAmountMinor, quantity
    FROM order_items WHERE order_id = ? ORDER BY id
  `).all(orderId) as SavedOrderItem[];
  return { ...row, items } as SavedOrder;
}

export function createCustomerOrder(rawInput: Parameters<typeof normalizeInput>[0], database = getDb()) {
  const input = normalizeInput(rawInput);

  return database.transaction(() => {
    const existing = database.prepare("SELECT id, checkout_request_hash AS requestHash FROM orders WHERE user_id = ? AND checkout_request_id = ?")
      .get(rawInput.userId, input.checkoutRequestId) as { id: number; requestHash: string | null } | undefined;
    if (existing) {
      if (existing.requestHash !== input.checkoutRequestHash) throw new OrderServiceError("REQUEST_CONFLICT", "This checkout attempt changed. Please start checkout again.");
      const saved = readSavedOrder(database, existing.id);
      if (!saved) throw new OrderServiceError("REQUEST_CONFLICT", "The existing checkout attempt cannot be resumed.");
      return { order: saved, created: false };
    }

    if (!database.prepare("SELECT id FROM users WHERE id = ?").get(rawInput.userId)) throw new OrderServiceError("INVALID_SESSION", "You must be logged in to place an order.");
    const productQuery = database.prepare("SELECT id, slug, name, brand, price, quantity FROM products WHERE slug = ? AND is_active = 1");
    const products = input.items.map((submitted) => productQuery.get(submitted.id) as ProductRow | undefined);
    if (products.some((product) => !product)) throw new OrderServiceError("PRODUCT_UNAVAILABLE", "One or more products are no longer available.");

    const orderItems = input.items.map((submitted, index) => {
      const product = products[index] as ProductRow;
      if (submitted.quantity > product.quantity) throw new OrderServiceError("INSUFFICIENT_STOCK", "There is not enough stock for one or more products.");
      return { ...product, orderedQuantity: submitted.quantity, unitAmountMinor: moneyToMinorUnits(product.price) };
    });
    const subtotalMinor = orderItems.reduce((total, item) => total + item.unitAmountMinor * item.orderedQuantity, 0);
    const inventoryStatus = input.paymentMethod === "stripe" ? "reserved" : "committed";
    const order = database.prepare(`
      INSERT INTO orders (
        user_id, full_name, phone, email, address, subtotal, delivery_fee, total, status,
        payment_method, payment_status, currency, total_minor, checkout_request_id,
        checkout_request_hash, inventory_status
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'Pending', ?, 'unpaid', 'usd', ?, ?, ?, ?)
    `).run(
      rawInput.userId, input.fullName, input.phone, input.email, input.address,
      subtotalMinor / 100, subtotalMinor / 100, input.paymentMethod, subtotalMinor,
      input.checkoutRequestId, input.checkoutRequestHash, inventoryStatus,
    );
    const orderId = Number(order.lastInsertRowid);
    const insertItem = database.prepare(`
      INSERT INTO order_items (order_id, product_id, product_slug, name, brand, price, unit_amount_minor, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const reserveStock = database.prepare("UPDATE products SET quantity = quantity - ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND quantity >= ?");
    for (const item of orderItems) {
      if (reserveStock.run(item.orderedQuantity, item.id, item.orderedQuantity).changes !== 1) throw new OrderServiceError("INSUFFICIENT_STOCK", "There is not enough stock for one or more products.");
      insertItem.run(orderId, item.id, item.slug, item.name, item.brand, item.unitAmountMinor / 100, item.unitAmountMinor, item.orderedQuantity);
    }
    const saved = readSavedOrder(database, orderId);
    if (!saved) throw new Error("Unable to read the saved order.");
    return { order: saved, created: true };
  })();
}

export function getSavedOrder(orderId: number, database = getDb()) {
  return readSavedOrder(database, orderId);
}

export function getOwnedPaymentOrder(orderId: number, userId: number, database = getDb()) {
  const order = database.prepare(`
    SELECT id, payment_method AS paymentMethod, payment_status AS paymentStatus, status,
      currency, total_minor AS totalMinor, stripe_checkout_session_id AS stripeCheckoutSessionId
    FROM orders WHERE id = ? AND user_id = ?
  `).get(orderId, userId) as {
    id: number; paymentMethod: string | null; paymentStatus: string; status: string;
    currency: string; totalMinor: number | null; stripeCheckoutSessionId: string | null;
  } | undefined;
  if (!order) return null;
  const items = database.prepare("SELECT product_slug AS productSlug, name, quantity FROM order_items WHERE order_id = ? ORDER BY id")
    .all(order.id) as { productSlug: string; name: string; quantity: number }[];
  return { ...order, items };
}

export function releaseStripeReservation(orderId: number, paymentStatus: "failed" | "expired", database = getDb()) {
  return database.transaction(() => {
    const order = database.prepare("SELECT inventory_status AS inventoryStatus, payment_status AS paymentStatus FROM orders WHERE id = ? AND payment_method = 'stripe'")
      .get(orderId) as { inventoryStatus: string; paymentStatus: string } | undefined;
    if (!order || order.paymentStatus === "paid") return false;
    if (order.inventoryStatus === "reserved") {
      const items = database.prepare("SELECT product_id AS productId, quantity FROM order_items WHERE order_id = ?").all(orderId) as { productId: number | null; quantity: number }[];
      const restore = database.prepare("UPDATE products SET quantity = quantity + ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?");
      for (const item of items) if (item.productId) restore.run(item.quantity, item.productId);
    }
    database.prepare(`UPDATE orders SET payment_status = ?, inventory_status = 'released', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).run(paymentStatus, orderId);
    return true;
  })();
}

export function orderErrorResponse(error: unknown) {
  if (!(error instanceof OrderServiceError)) return null;
  const status = error.code === "INVALID_SESSION" ? 401 : error.code === "INVALID_INPUT" ? 400 : 409;
  return { status, message: error.message };
}
