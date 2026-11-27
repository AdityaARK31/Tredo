import { NextResponse } from "next/server";
import { getDb, isDatabaseId } from "@/lib/db";
import { getSession } from "@/lib/session";
import { randomUUID } from "node:crypto";
import { createCustomerOrder, orderErrorResponse } from "@/lib/order-service";

type OrderRow = { id: number; userId: number; fullName: string; phone: string; email: string; address: string; total: number; status: string; paymentMethod: string | null; paymentStatus: string; createdAt: string };
type OrderItemRow = { name: string; quantity: number; productSlug: string };

export async function GET() {
  try {
    const database = getDb();
    const orders = database.prepare(`
      SELECT id, user_id AS userId, full_name AS fullName, phone, email, address, total, status,
        payment_method AS paymentMethod, payment_status AS paymentStatus, created_at AS createdAt
      FROM orders ORDER BY created_at DESC, id DESC
    `).all() as OrderRow[];
    const itemQuery = database.prepare("SELECT name, quantity, product_slug AS productSlug FROM order_items WHERE order_id = ? ORDER BY id");
    return NextResponse.json({
      orders: orders.map((order) => ({ ...order, id: String(order.id), userId: String(order.userId), items: itemQuery.all(order.id) as OrderItemRow[] })),
    });
  } catch (error) {
    console.error("Load orders error:", error);
    return NextResponse.json({ message: "Unable to load orders." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId : "";
    const productSlug = typeof body.productSlug === "string" ? body.productSlug.trim() : "";
    const quantity = Number(body.quantity);
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const address = typeof body.address === "string" ? body.address.trim() : "";
    const status = typeof body.status === "string" ? body.status : "Pending";
    if (!isDatabaseId(userId) || !productSlug || !Number.isInteger(quantity) || quantity < 1 || !fullName || !phone || !email || !address || !["Pending", "Processing", "Completed", "Cancelled"].includes(status)) {
      return NextResponse.json({ message: "All valid order fields are required." }, { status: 400 });
    }
    const { order } = createCustomerOrder({
      userId: Number(userId), fullName, phone, email, address,
      paymentMethod: "cash_on_delivery", checkoutRequestId: `admin_${randomUUID()}`,
      items: [{ id: productSlug, quantity }],
    });
    if (status !== "Pending") getDb().prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, order.id);
    return NextResponse.json({ message: "Order created successfully.", orderId: String(order.id) }, { status: 201 });
  } catch (error) {
    const orderError = orderErrorResponse(error);
    if (orderError) return NextResponse.json({ message: orderError.message }, { status: orderError.status });
    console.error("Admin create order error:", error);
    return NextResponse.json({ message: "Unable to create order." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const id = typeof body.id === "string" ? body.id : "";
    const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const address = typeof body.address === "string" ? body.address.trim() : "";
    const status = typeof body.status === "string" ? body.status : "";
    if (!isDatabaseId(id) || !fullName || !phone || !email || !address || !["Pending", "Processing", "Completed", "Cancelled"].includes(status)) return NextResponse.json({ message: "All valid order fields are required." }, { status: 400 });
    const database = getDb();
    const current = database.prepare("SELECT payment_method AS paymentMethod, payment_status AS paymentStatus FROM orders WHERE id = ?").get(Number(id)) as { paymentMethod: string | null; paymentStatus: string } | undefined;
    if (!current) return NextResponse.json({ message: "Order not found." }, { status: 404 });
    if (current.paymentMethod === "stripe" && current.paymentStatus !== "paid" && ["Processing", "Completed"].includes(status)) {
      return NextResponse.json({ message: "An unpaid Stripe order cannot be processed or completed." }, { status: 409 });
    }
    const result = database.prepare(`UPDATE orders SET full_name = ?, phone = ?, email = ?, address = ?, status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`).run(fullName, phone, email, address, status, Number(id));
    if (result.changes === 0) return NextResponse.json({ message: "Order not found." }, { status: 404 });
    return NextResponse.json({ message: "Order updated successfully." });
  } catch (error) {
    console.error("Update order error:", error);
    return NextResponse.json({ message: "Unable to update order." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = (await request.json()) as { id?: string };
    if (!isDatabaseId(id)) return NextResponse.json({ message: "A valid order ID is required." }, { status: 400 });
    const database = getDb();
    const current = database.prepare("SELECT payment_method AS paymentMethod, payment_status AS paymentStatus, inventory_status AS inventoryStatus FROM orders WHERE id = ?").get(Number(id)) as { paymentMethod: string | null; paymentStatus: string; inventoryStatus: string } | undefined;
    if (!current) return NextResponse.json({ message: "Order not found." }, { status: 404 });
    if (current.paymentMethod === "stripe" && (current.paymentStatus === "paid" || current.inventoryStatus === "reserved")) {
      return NextResponse.json({ message: "Active or paid Stripe orders must be preserved for payment records." }, { status: 409 });
    }
    const result = database.prepare("DELETE FROM orders WHERE id = ?").run(Number(id));
    if (result.changes === 0) return NextResponse.json({ message: "Order not found." }, { status: 404 });
    return NextResponse.json({ message: "Order deleted successfully." });
  } catch (error) {
    console.error("Delete order error:", error);
    return NextResponse.json({ message: "Unable to delete order." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !isDatabaseId(session.userId)) return NextResponse.json({ message: "You must be logged in to place an order." }, { status: 401 });

    const body = await request.json();
    if (body.paymentMethod !== "cash_on_delivery") return NextResponse.json({ message: "Stripe orders must use the secure Stripe checkout route." }, { status: 400 });
    const { order } = createCustomerOrder({ ...body, userId: Number(session.userId), paymentMethod: "cash_on_delivery" });
    return NextResponse.json({ message: "Order placed successfully.", orderId: String(order.id) }, { status: 201 });
  } catch (error) {
    const orderError = orderErrorResponse(error);
    if (orderError) return NextResponse.json({ message: orderError.message }, { status: orderError.status });
    console.error("Create order error:", error);
    return NextResponse.json({ message: "Unable to place order." }, { status: 500 });
  }
}
