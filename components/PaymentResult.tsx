"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "@/context/CartContext";

type PaymentOrder = {
  id: string;
  paymentStatus: "unknown" | "unpaid" | "paid" | "failed" | "expired";
  totalMinor: number | null;
  currency: string;
  items: { productSlug: string; name: string; quantity: number }[];
};

export default function PaymentResult({ orderId, sessionId }: { orderId: string; sessionId: string }) {
  const { cartLoaded, removePurchasedItems } = useCart();
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const cleanedRef = useRef(false);

  const checkStatus = useCallback(async () => {
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}/payment-status?session_id=${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      const result = await response.json() as PaymentOrder & { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Unable to verify the payment.");
      setOrder(result);
      setError("");
      return result.paymentStatus;
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Unable to verify the payment.");
      return null;
    } finally {
      setChecking(false);
    }
  }, [orderId, sessionId]);

  useEffect(() => {
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    const poll = async () => {
      const status = await checkStatus();
      if (!cancelled && status === "unpaid" && attempts < 9) {
        attempts += 1;
        timeout = setTimeout(poll, 1500);
      }
    };
    void poll();
    return () => { cancelled = true; if (timeout) clearTimeout(timeout); };
  }, [checkStatus]);

  useEffect(() => {
    if (cartLoaded && order?.paymentStatus === "paid" && !cleanedRef.current) {
      cleanedRef.current = true;
      removePurchasedItems(order.items, `stripe-order-${order.id}`);
    }
  }, [cartLoaded, order, removePurchasedItems]);

  if (checking && !order) return <ResultCard title="Confirming payment" message="Please wait while we verify your Stripe payment." />;
  if (error) return <ResultCard title="We could not verify the payment" message={error}><button type="button" onClick={() => { setChecking(true); void checkStatus(); }} className="border border-black px-5 py-3 text-xs font-semibold uppercase">Try again</button></ResultCard>;
  if (order?.paymentStatus === "paid") {
    const amount = order.totalMinor == null ? "" : new Intl.NumberFormat("en-US", { style: "currency", currency: order.currency.toUpperCase() }).format(order.totalMinor / 100);
    return <ResultCard title="Payment successful" message={`Order #${order.id} has been paid${amount ? ` (${amount})` : ""}.`}><Link href="/" className="inline-block bg-black px-5 py-3 text-xs font-semibold uppercase text-white">Continue shopping</Link></ResultCard>;
  }
  if (order?.paymentStatus === "failed" || order?.paymentStatus === "expired") return <ResultCard title="Payment was not completed" message="Your Stripe payment attempt is no longer active. Your cart has been kept so you can try again."><Link href="/cart" className="inline-block bg-black px-5 py-3 text-xs font-semibold uppercase text-white">Return to cart</Link></ResultCard>;
  return <ResultCard title="Confirming payment" message="Stripe accepted your checkout, but confirmation is still arriving. Use the button below to check again."><button type="button" onClick={() => { setChecking(true); void checkStatus(); }} className="border border-black px-5 py-3 text-xs font-semibold uppercase">Check again</button></ResultCard>;
}

function ResultCard({ title, message, children }: { title: string; message: string; children?: React.ReactNode }) {
  return <section className="mx-auto my-16 max-w-xl border border-black/15 p-8 text-[#252525]"><h1 className="text-3xl font-medium">{title}</h1><p className="mt-4 text-neutral-600">{message}</p>{children && <div className="mt-7">{children}</div>}</section>;
}
