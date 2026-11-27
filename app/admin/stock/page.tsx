import Sidebar from "@/components/Sidebar";
import Stocks from "@/components/Stocks";

export default function AdminStockPage() {
  return (
    <main className="flex min-h-screen bg-[#fafafa]">
      <Sidebar />
      <Stocks />
    </main>
  );
}
