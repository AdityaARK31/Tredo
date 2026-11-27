import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { isDatabaseId } from "@/lib/db";
import { createCustomerOrder, orderErrorResponse } from "@/lib/order-service";
import { createOrResumeStripeCheckout } from "@/lib/payment-service";
import { getSavedOrder } from "@/lib/order-service";

export async function POST(request: Request) {
  let orderId: number | null = null;
  try {
    const session = await getSession();
    if (!session || !isDatabaseId(session.userId)) return NextResponse.json({ message: "You must be logged in to place an order." }, { status: 401 });
    const body = await request.json();
    if (body.paymentMethod !== "stripe") return NextResponse.json({ message: "Stripe must be selected for this checkout." }, { status: 400 });
    const { order } = createCustomerOrder({ ...body, userId: Number(session.userId), paymentMethod: "stripe" });
    orderId = order.id;
    const result = await createOrResumeStripeCheckout(order);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const orderError = orderErrorResponse(error);
    if (orderError) return NextResponse.json({ message: orderError.message }, { status: orderError.status });
    const savedOrder = orderId ? getSavedOrder(orderId) : null;
    const startNewAttempt = savedOrder?.inventoryStatus === "released" || savedOrder?.paymentStatus === "failed" || savedOrder?.paymentStatus === "expired";
    console.error("Create Stripe checkout error:", error);
    return NextResponse.json({ message: error instanceof Error ? error.message : "Unable to start Stripe checkout.", startNewAttempt }, { status: 500 });
  }
}
