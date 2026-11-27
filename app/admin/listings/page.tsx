import Listings from "@/components/Listings";
import Sidebar from "@/components/Sidebar";

export default function AdminListingsPage() {
  return (
    <main className="flex min-h-screen bg-[#fafafa]">
      <Sidebar />
      <Listings />
    </main>
  );
}
