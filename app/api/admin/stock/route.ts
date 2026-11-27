import { randomUUID } from "node:crypto";
import { getDb, isDatabaseId } from "@/lib/db";
import { stockTypes } from "@/lib/stock-types";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const start = params.get("start");
  const end = params.get("end");
  const db = getDb();
  const products = db.prepare(`SELECT CAST(p.id AS TEXT) AS id, name, sku, quantity,
    (SELECT json_group_array(stock_type) FROM product_stock_types WHERE product_id=p.id) AS types
    FROM products p ORDER BY name, sku`).all() as { id: string; name: string; sku: string; quantity: number; types: string }[];
  const history = start && end
    ? db.prepare("SELECT id, CAST(product_id AS TEXT) AS productId, sku, delta, reason, created_at AS date FROM stock_adjustments WHERE julianday(created_at) >= julianday(?) AND julianday(created_at) < julianday(?) ORDER BY id DESC").all(start, end)
    : db.prepare("SELECT id, CAST(product_id AS TEXT) AS productId, sku, delta, reason, created_at AS date FROM stock_adjustments ORDER BY id DESC LIMIT 30").all();
  return Response.json({ products: products.map(p => ({ ...p, types: JSON.parse(p.types) })), history }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || !isDatabaseId(body.productId) || !stockTypes.includes(body.type) || typeof body.assigned !== "boolean") {
    return Response.json({ message: "Invalid product or stock type." }, { status: 400 });
  }
  const db = getDb();
  const found = db.transaction(() => {
    if (!db.prepare("SELECT 1 FROM products WHERE id=?").get(body.productId)) return false;
    if (body.assigned) {
      db.prepare("INSERT INTO product_stock_types VALUES (?,?) ON CONFLICT DO NOTHING").run(body.productId, body.type);
    } else {
      db.prepare("DELETE FROM product_stock_types WHERE product_id=? AND stock_type=?").run(body.productId, body.type);
    }
    return true;
  }).immediate();
  return found ? Response.json({ saved: true }) : Response.json({ message: "Product no longer exists." }, { status: 404 });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || !isDatabaseId(body.productId) || !Number.isSafeInteger(body.delta) || !body.delta ||
      typeof body.reason !== "string" || !body.reason.trim() || body.reason.length > 250 ||
      typeof body.requestId !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(body.requestId)) {
    return Response.json({ message: "Select a SKU, enter a nonzero whole quantity and give a reason." }, { status: 400 });
  }
  const db = getDb();
  const result = db.transaction(() => {
    const { productId, delta, requestId } = body;
    const changes = body.typeChanges ?? [];
    if (!Array.isArray(changes) || changes.length > stockTypes.length ||
        changes.some(change => !change || !stockTypes.includes(change.type) || typeof change.assigned !== "boolean")) {
      return "Invalid stock type selection.";
    }
    const reason = body.reason.trim();
    const previous = db.prepare("SELECT product_id, delta, reason FROM stock_adjustments WHERE request_id=?").get(requestId) as {product_id:number; delta:number; reason:string} | undefined;
    if (previous) return previous.product_id === Number(productId) && previous.delta === delta && previous.reason === reason ? null : "This request has already been used.";
    const updated = db.prepare(`UPDATE products SET quantity=quantity+?, updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND quantity+? BETWEEN 0 AND 9007199254740991 RETURNING sku`).get(delta, Number(productId), delta) as { sku:string } | undefined;
    if (!updated) return "Product unavailable or adjustment exceeds available stock.";
    for (const { type, assigned } of changes) {
      if (assigned) db.prepare("INSERT INTO product_stock_types(product_id, stock_type) VALUES (?,?) ON CONFLICT DO NOTHING").run(productId, type);
      else db.prepare("DELETE FROM product_stock_types WHERE product_id=? AND stock_type=?").run(productId, type);
    }
    db.prepare("INSERT INTO stock_adjustments(request_id,product_id,sku,delta,reason) VALUES(?,?,?,?,?)").run(requestId, Number(productId), updated.sku, delta, reason);
    return null;
  }).immediate();
  return result ? Response.json({ message: result }, { status: 409 }) : Response.json({ saved: true });
}

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || !isDatabaseId(body.productId)) {
    return Response.json({ message: "Select a valid product." }, { status: 400 });
  }
  const db = getDb();
  const found = db.transaction(() => {
    const product = db.prepare("SELECT sku, quantity FROM products WHERE id = ?").get(body.productId) as { sku: string; quantity: number } | undefined;
    if (!product) return false;
    if (product.quantity > 0) {
      db.prepare("UPDATE products SET quantity = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(body.productId);
      db.prepare("INSERT INTO stock_adjustments(request_id, product_id, sku, delta, reason) VALUES (?, ?, ?, ?, ?)")
        .run(randomUUID(), body.productId, product.sku, -product.quantity, "Stock cleared");
    }
    return true;
  }).immediate();
  return found ? Response.json({ saved: true }) : Response.json({ message: "Product no longer exists." }, { status: 404 });
}
