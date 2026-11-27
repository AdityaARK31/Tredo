import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import PaymentResult from "@/components/PaymentResult";

export default async function CheckoutSuccessPage({ searchParams }: { searchParams: Promise<{ order_id?: string; session_id?: string }> }) {
  const { order_id: orderId = "", session_id: sessionId = "" } = await searchParams;
  return <><Navbar /><main className="min-h-[60vh] px-5"><PaymentResult orderId={orderId} sessionId={sessionId} /></main><Footer /></>;
}
