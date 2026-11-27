import { NextResponse } from "next/server";
import { getStripe, getStripeWebhookSecret } from "@/lib/stripe";
import { applyStripeSession } from "@/lib/payment-service";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ message: "Missing Stripe signature." }, { status: 400 });

  try {
    const rawBody = await request.text();
    const event = getStripe().webhooks.constructEvent(rawBody, signature, getStripeWebhookSecret());
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.expired") {
      if (event.data.object.metadata?.source === "tredo") applyStripeSession(event.data.object, event.id, event.type);
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook error:", error);
    return NextResponse.json({ message: "Invalid or unprocessable Stripe webhook." }, { status: 400 });
  }
}
