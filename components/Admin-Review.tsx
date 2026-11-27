"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FiMessageSquare, FiSearch } from "react-icons/fi";

type Review = { id: string; userId: string; productSlug: string; userName: string; userEmail: string; comment: string; createdAt: string };
export default function AdminReview() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [date, setDate] = useState("");
  const [search, setSearch] = useState(""); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const load = useCallback(async () => { try { const response = await fetch("/api/reviews", { cache: "no-store" }); const result = await response.json() as { reviews?: Review[]; message?: string }; if (!response.ok) throw new Error(result.message); setReviews(result.reviews ?? []); } catch (e) { setError(e instanceof Error ? e.message : "Unable to load reviews."); } finally { setLoading(false); } }, []);
  useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reviews.filter(review =>
      [review.userName, review.userEmail, review.productSlug, review.comment].some(value => value.toLowerCase().includes(term))
      && (!date || new Date(review.createdAt).toLocaleDateString("en-CA") === date));
  }, [reviews, search, date]);
  return <section className="flex-1 px-6 py-8 text-[#171717] sm:px-10">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-medium uppercase tracking-[0.18em] text-neutral-500">Admin portal</p><h1 className="mt-3 text-3xl font-medium">Comments</h1><p className="mt-2 text-sm text-neutral-600">View and search product comments.</p></div><div className="flex flex-wrap gap-3"><input type="date" aria-label="Filter comments by submission date" value={date} onChange={event => setDate(event.target.value)} className="h-11 border px-3" /><label className="relative"><FiSearch className="absolute left-3 top-1/2 -translate-y-1/2" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search comments" className="h-11 border pl-10 pr-3" /></label></div></div>
    <div className="mt-8 overflow-x-auto border bg-white"><div className="min-w-[780px]"><div className="grid grid-cols-[1fr_1.2fr_1.3fr_2fr_120px] border-b px-5 py-4 text-xs font-semibold uppercase text-neutral-500"><span>User</span><span>Email</span><span>Product</span><span>Review</span><span>Submitted</span></div>{loading ? <div className="flex min-h-48 items-center justify-center">Loading reviews...</div> : error ? <div className="flex min-h-48 items-center justify-center text-red-700">{error}</div> : filtered.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-neutral-500"><FiMessageSquare /><p>No reviews to display yet.</p></div> : <div className="divide-y">{filtered.map((review) => <div key={review.id} className="grid grid-cols-[1fr_1.2fr_1.3fr_2fr_120px] items-center px-5 py-4 text-sm"><span>{review.userName}</span><span>{review.userEmail}</span><span className="truncate">{review.productSlug}</span><span>{review.comment}</span><span>{new Date(review.createdAt).toLocaleDateString()}</span></div>)}</div>}</div></div>
  </section>;
}
