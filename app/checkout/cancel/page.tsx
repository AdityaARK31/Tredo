import Link from "next/link";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";

export default function CheckoutCancelPage() {
  return <><Navbar /><main className="min-h-[60vh] px-5"><section className="mx-auto my-16 max-w-xl border border-black/15 p-8 text-[#252525]"><h1 className="text-3xl font-medium">Payment not completed</h1><p className="mt-4 text-neutral-600">Your order has not been paid. Your cart is still available, and you can return to Stripe checkout when you are ready.</p><Link href="/cart" className="mt-7 inline-block bg-black px-5 py-3 text-xs font-semibold uppercase text-white">Return to cart</Link></section></main><Footer /></>;
}
