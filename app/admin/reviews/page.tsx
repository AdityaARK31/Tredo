import AdminReview from "@/components/Admin-Review";
import Sidebar from "@/components/Sidebar";

export default function AdminReviewsPage() {
  return (
    <main className="flex min-h-screen bg-[#fafafa]">
      <Sidebar />
      <AdminReview />
    </main>
  );
}
