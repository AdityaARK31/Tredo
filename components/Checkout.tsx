"use client";

import Image from "next/image";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { FiMinus, FiPlus, FiTrash2 } from "react-icons/fi";
import { toast } from "react-toastify";
import { useCart } from "@/context/CartContext";
import SignInSignUpModal from "@/components/SignIn-SignUp-Modal";

export default function Checkout() {
  const { cartItems, clearCart } = useCart();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(false);
  const [customer, setCustomer] = useState({ fullName: "", phone: "", email: "", address: "" });
  const [paymentMethod, setPaymentMethod] = useState<"cash_on_delivery" | "stripe">("cash_on_delivery");
  const customerRef = useRef(customer);
  const paymentMethodRef = useRef(paymentMethod);
  const checkoutAttemptRef = useRef<{ id: string; signature: string } | null>(null);
  const pendingCheckoutRef = useRef(false);
  const subtotal = cartItems.reduce((total, item) => total + Number(item.price.replace(/[^0-9.]/g, "")) * item.quantity, 0);

  useEffect(() => {
    customerRef.current = customer;
  }, [customer]);

  useEffect(() => {
    pendingCheckoutRef.current = pendingCheckout;
  }, [pendingCheckout]);

  useEffect(() => {
    paymentMethodRef.current = paymentMethod;
  }, [paymentMethod]);

  const submitOrder = useCallback(async () => {
    if (isSubmitting || cartItems.length === 0) return;
    setIsSubmitting(true);

    try {
      const items = cartItems.map((item) => ({ id: item.id, quantity: item.quantity }));
      const payloadWithoutRequestId = { ...customerRef.current, paymentMethod: paymentMethodRef.current, items };
      const signature = JSON.stringify(payloadWithoutRequestId);
      if (!checkoutAttemptRef.current || checkoutAttemptRef.current.signature !== signature) {
        checkoutAttemptRef.current = { id: crypto.randomUUID(), signature };
      }
      const endpoint = paymentMethodRef.current === "stripe" ? "/api/stripe/checkout" : "/api/orders";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payloadWithoutRequestId, checkoutRequestId: checkoutAttemptRef.current.id }),
      });
      const result = (await response.json()) as { message?: string; checkoutUrl?: string; startNewAttempt?: boolean };
      if (result.startNewAttempt) checkoutAttemptRef.current = null;
      if (!response.ok) throw new Error(result.message ?? "Unable to place order.");

      if (paymentMethodRef.current === "stripe") {
        if (!result.checkoutUrl) throw new Error("Stripe did not return a checkout page.");
        window.location.assign(result.checkoutUrl);
        return;
      }

      toast.success("Order placed successfully.");
      clearCart();
      checkoutAttemptRef.current = null;
      setCustomer({ fullName: "", phone: "", email: "", address: "" });
      customerRef.current = { fullName: "", phone: "", email: "", address: "" };
      setPendingCheckout(false);
      pendingCheckoutRef.current = false;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to place order.");
    } finally {
      setIsSubmitting(false);
    }
  }, [cartItems, clearCart, isSubmitting]);

  useEffect(() => {
    const continueCheckoutAfterLogin = async () => {
      if (!pendingCheckoutRef.current) return;
      const response = await fetch("/api/auth/session");
      const result = (await response.json()) as { user: { email: string } | null };
      if (result.user) {
        setPendingCheckout(false);
        pendingCheckoutRef.current = false;
        void submitOrder();
      }
    };

    window.addEventListener("tredo-auth-changed", continueCheckoutAfterLogin);
    return () => window.removeEventListener("tredo-auth-changed", continueCheckoutAfterLogin);
  }, [submitOrder]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (cartItems.length === 0) {
      toast.error("Your bag is empty.");
      return;
    }

    const response = await fetch("/api/auth/session");
    const result = (await response.json()) as { user: { email: string } | null };
    if (!result.user) {
      setPendingCheckout(true);
      pendingCheckoutRef.current = true;
      setAuthModalOpen(true);
      toast.error("Please sign in to continue checkout.");
      return;
    }

    await submitOrder();
  };

  return (
    <>
      <SignInSignUpModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <section className="bg-white px-5 py-12 text-[#252525] sm:px-10 sm:py-16 lg:px-16">
      <div className="mx-auto max-w-[1200px]">
        <h1 className="text-3xl font-normal sm:text-4xl">Your bag</h1>
        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px] lg:gap-16">
          <div className="border-y border-black/10 py-8">
            <CartContents />
          </div>

          <form onSubmit={handleSubmit} className="h-fit border border-black/10 p-6 sm:p-8">
            <div className="border-b border-black/10 pb-7">
              <h2 className="text-lg font-medium">Your details</h2>
              <div className="mt-6 space-y-4">
                <div>
                  <label htmlFor="checkout-full-name" className="mb-2 block text-sm font-medium">Full name</label>
                  <input id="checkout-full-name" name="fullName" value={customer.fullName} onChange={(event) => setCustomer({ ...customer, fullName: event.target.value })} type="text" autoComplete="name" placeholder="Full name" required className="h-11 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
                </div>
                <div>
                  <label htmlFor="checkout-number" className="mb-2 block text-sm font-medium">Number</label>
                  <input id="checkout-number" name="phone" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} type="tel" autoComplete="tel" placeholder="Phone number" required className="h-11 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
                </div>
                <div>
                  <label htmlFor="checkout-email" className="mb-2 block text-sm font-medium">Email</label>
                  <input id="checkout-email" name="email" value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} type="email" autoComplete="email" placeholder="Email address" required className="h-11 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
                </div>
                <div>
                  <label htmlFor="checkout-address" className="mb-2 block text-sm font-medium">Address</label>
                  <textarea id="checkout-address" name="address" value={customer.address} onChange={(event) => setCustomer({ ...customer, address: event.target.value })} autoComplete="street-address" placeholder="Shipping address" rows={3} required className="w-full resize-none border border-black/25 p-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
                </div>
                <fieldset>
                  <legend className="mb-2 block text-sm font-medium">Payment method</legend>
                  <div className="grid gap-2">
                    <label className="flex cursor-pointer items-center gap-3 border border-black/25 px-3 py-3 text-sm has-[:checked]:border-black">
                      <input type="radio" name="paymentMethod" value="cash_on_delivery" checked={paymentMethod === "cash_on_delivery"} onChange={() => setPaymentMethod("cash_on_delivery")} />
                      Cash on delivery
                    </label>
                    <label className="flex cursor-pointer items-center gap-3 border border-black/25 px-3 py-3 text-sm has-[:checked]:border-black">
                      <input type="radio" name="paymentMethod" value="stripe" checked={paymentMethod === "stripe"} onChange={() => setPaymentMethod("stripe")} />
                      Stripe
                    </label>
                  </div>
                </fieldset>
              </div>
            </div>
            <h2 className="text-lg font-medium">Order summary</h2>
            <div className="mt-8 space-y-4 border-b border-black/10 pb-6 text-sm">
              <div className="flex justify-between text-neutral-600">
                <span>Subtotal</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-neutral-600">
                <span>Delivery</span>
                <span>Free</span>
              </div>
            </div>
            <div className="flex justify-between py-6 font-medium">
              <span>Total</span>
              <span>${subtotal.toFixed(2)}</span>
            </div>
            <button type="submit" disabled={isSubmitting} className="w-full bg-black px-6 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40">
              {isSubmitting ? "Processing..." : paymentMethod === "stripe" ? "Pay with Stripe" : "Place order"}
            </button>
          </form>
        </div>
      </div>
      </section>
    </>
  );
}

function CartContents() {
  const { cartItems, removeFromCart, updateQuantity } = useCart();

  if (cartItems.length === 0) {
    return <p className="text-sm text-neutral-600">Your bag is currently empty.</p>;
  }

  return (
    <div className="space-y-6">
      {cartItems.map((item) => (
        <article key={item.id} className="flex gap-4 border-b border-black/10 pb-6">
          <div className="relative h-28 w-28 shrink-0 overflow-hidden bg-[#FAFAFA]">
            <Image src={item.image} alt={item.name} fill sizes="112px" className="object-contain mix-blend-multiply" />
          </div>
          <div className="min-w-0 flex-1 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{item.brand}</p>
                <p className="mt-1 text-neutral-700">{item.name}</p>
              </div>
              <p className="font-medium">{item.price}</p>
            </div>
            <div className="mt-5 flex items-center justify-between">
              <div className="flex h-9 items-center gap-4 border border-black/20 px-3">
                <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => updateQuantity(item.id, item.quantity - 1)}><FiMinus size={14} /></button>
                <span>{item.quantity}</span>
                <button type="button" aria-label={`Increase ${item.name} quantity`} onClick={() => updateQuantity(item.id, item.quantity + 1)}><FiPlus size={14} /></button>
              </div>
              <button type="button" onClick={() => removeFromCart(item.id)} className="flex items-center gap-2 text-xs text-neutral-500 hover:text-black"><FiTrash2 size={15} /> Remove</button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
