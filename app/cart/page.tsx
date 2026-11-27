import Checkout from "@/components/Checkout";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";

export default function CartPage() {
  return (
    <>
      <Navbar />
      <main>
        <Checkout />
      </main>
      <Footer />
    </>
  );
}
