import { NextResponse } from "next/server";
import { isDatabaseId } from "@/lib/db";
import { getSession } from "@/lib/session";
import { getOwnedPaymentOrder } from "@/lib/order-service";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  const session = await getSession();
  if (!session || !isDatabaseId(session.userId)) return NextResponse.json({ message: "You must be logged in." }, { status: 401 });
  const { id } = await params;
  if (!isDatabaseId(id)) return NextResponse.json({ message: "A valid order ID is required." }, { status: 400 });

  const order = getOwnedPaymentOrder(Number(id), Number(session.userId));
  if (!order) return NextResponse.json({ message: "Order not found." }, { status: 404 });

  const requestedSessionId = new URL(request.url).searchParams.get("session_id");
  if (requestedSessionId && requestedSessionId !== order.stripeCheckoutSessionId) return NextResponse.json({ message: "Payment Session does not match this order." }, { status: 409 });
  return NextResponse.json({
    id: String(order.id), paymentMethod: order.paymentMethod, paymentStatus: order.paymentStatus,
    status: order.status, currency: order.currency, totalMinor: order.totalMinor, items: order.items,
  }, { headers: { "Cache-Control": "no-store" } });
}
