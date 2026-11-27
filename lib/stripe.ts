import Stripe from "stripe";

let stripeClient: Stripe | null = null;

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (!secretKey) throw new Error("Stripe sandbox is not configured. Add STRIPE_SECRET_KEY to .env.");
  if (!secretKey.startsWith("sk_test_") && !secretKey.startsWith("rk_test_")) throw new Error("Only a Stripe sandbox secret key is allowed.");
  stripeClient ??= new Stripe(secretKey);
  return stripeClient;
}

export function getStripeWebhookSecret() {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  if (!secret.startsWith("whsec_")) throw new Error("Stripe webhook signing secret is not configured.");
  return secret;
}

export function getAppUrl() {
  const value = process.env.APP_URL?.trim() ?? "http://localhost:3000";
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("APP_URL must use http or https.");
  return url.origin;
}
