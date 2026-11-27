import Link from "next/link";
import { FiArrowUpRight, FiBox, FiClipboard, FiMessageSquare } from "react-icons/fi";

type DashboardProps = {
  counts: { products: number; reviews: number; orders: number };
};

export default function Dashboard({ counts }: DashboardProps) {
  return (
    <section className="flex-1 px-6 py-8 text-[#171717] sm:px-10">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-neutral-500">Admin portal</p>
        <h1 className="mt-3 text-3xl font-medium">Dashboard</h1>
        <p className="mt-2 text-sm text-neutral-600">Manage your Tredo store from one place.</p>
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        <Link href="/admin/listings" className="group border border-black/10 bg-white p-6 transition-colors hover:border-black/30">
          <div className="flex items-start justify-between"><FiBox size={22} strokeWidth={1.5} /><FiArrowUpRight className="opacity-0 transition-opacity group-hover:opacity-100" size={18} /></div>
          <p className="mt-8 text-sm text-neutral-600">Products</p>
          <p className="mt-2 text-3xl font-medium">{counts.products.toLocaleString()}</p>
        </Link>
        <Link href="/admin/reviews" className="group border border-black/10 bg-white p-6 transition-colors hover:border-black/30">
          <div className="flex items-start justify-between"><FiMessageSquare size={22} strokeWidth={1.5} /><FiArrowUpRight className="opacity-0 transition-opacity group-hover:opacity-100" size={18} /></div>
          <p className="mt-8 text-sm text-neutral-600">Reviews</p>
          <p className="mt-2 text-3xl font-medium">{counts.reviews.toLocaleString()}</p>
        </Link>
        <Link href="/admin/orders" className="group border border-black/10 bg-white p-6 transition-colors hover:border-black/30">
          <div className="flex items-start justify-between"><FiClipboard size={22} strokeWidth={1.5} /><FiArrowUpRight className="opacity-0 transition-opacity group-hover:opacity-100" size={18} /></div>
          <p className="mt-8 text-sm text-neutral-600">Orders</p>
          <p className="mt-2 text-3xl font-medium">{counts.orders.toLocaleString()}</p>
        </Link>
      </div>
    </section>
  );
}
