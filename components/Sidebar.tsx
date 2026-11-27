"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FiBox,
  FiClipboard,
  FiHome,
  FiMessageSquare,
  FiPackage,
  FiLogOut,
  FiUsers,
} from "react-icons/fi";

const sidebarItems = [
  { label: "Dashboard", href: "/admin/dashboard", icon: FiHome },
  { label: "Listings", href: "/admin/listings", icon: FiBox },
  { label: "Orders", href: "/admin/orders", icon: FiClipboard },
  { label: "Comments", href: "/admin/reviews", icon: FiMessageSquare },
  { label: "Stock", href: "/admin/stock", icon: FiPackage },
  { label: "User", href: "/admin/users", icon: FiUsers },
];

export default function Sidebar() {
  const router = useRouter();
  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.replace("/admin/login");
    router.refresh();
  };

  return (
    <aside className="flex min-h-screen w-20 shrink-0 flex-col sm:w-48 lg:w-64 border-r border-black/10 bg-white px-5 py-7 text-[#171717]">
      <Link href="/admin/dashboard" className="px-1 font-serif text-base sm:px-3 sm:text-2xl font-semibold tracking-[0.06em]">
        TREDO
      </Link>

      <nav aria-label="Admin navigation" className="mt-10 space-y-1">
        {sidebarItems.map(({ label, href, icon: Icon }) => (
          <Link
            key={label}
            href={href}
            aria-label={label}
            className="flex items-center gap-3 px-3 py-3 text-sm transition-colors hover:bg-[#fafafa] hover:text-neutral-600"
          >
            <Icon aria-hidden="true" size={18} strokeWidth={1.5} />
            <span className="hidden sm:inline">{label}</span>
          </Link>
        ))}
      </nav>
      <button type="button" onClick={() => void handleLogout()} aria-label="Sign out" className="mt-auto flex items-center gap-3 px-3 py-3 text-sm text-neutral-600 transition-colors hover:bg-[#fafafa] hover:text-black">
        <FiLogOut aria-hidden="true" size={18} strokeWidth={1.5} />
        <span className="hidden sm:inline">Sign out</span>
      </button>
    </aside>
  );
}
