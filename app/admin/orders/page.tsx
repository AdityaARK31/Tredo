import Orders from "@/components/Orders";
import Sidebar from "@/components/Sidebar";

export default function AdminOrdersPage() {
  return (
    <main className="flex min-h-screen bg-[#fafafa]">
      <Sidebar />
      <Orders />
    </main>
  );
}
