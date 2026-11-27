import Dashboard from "@/components/Dashboard";
import Sidebar from "@/components/Sidebar";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

type CountRow = { count: number };

export default function AdminDashboardPage() {
  const database = getDb();
  const counts = {
    products: (database.prepare("SELECT COUNT(*) AS count FROM products").get() as CountRow).count,
    reviews: (database.prepare("SELECT COUNT(*) AS count FROM reviews").get() as CountRow).count,
    orders: (database.prepare("SELECT COUNT(*) AS count FROM orders").get() as CountRow).count,
  };

  return (
    <main className="flex min-h-screen bg-[#fafafa] text-[#171717]">
      <Sidebar />
      <Dashboard counts={counts} />
    </main>
  );
}
