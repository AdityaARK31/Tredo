import Sidebar from "@/components/Sidebar";
import UserView from "@/components/UserView";

export default function AdminUsersPage() {
  return (
    <main className="flex min-h-screen bg-[#fafafa]">
      <Sidebar />
      <UserView />
    </main>
  );
}
