"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FiStar } from "react-icons/fi";
import { toast } from "react-toastify";
import CommentNotifications from "@/components/CommentNotifications";
import SignInSignUpModal from "@/components/SignIn-SignUp-Modal";

export type ProductComment = { id: number; userId: string; name: string; createdAt: string; comment: string };
type UserReviewProps = { productName: string; productSlug: string; comments: ProductComment[] };
const commentTime = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "long",
  timeZone: "Asia/Dhaka",
});
type SessionResponse = { user: { id: string; email: string } | null };

export default function UserReview({ productName, productSlug, comments }: UserReviewProps) {
  const router = useRouter();
  const [review, setReview] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const reviewRef = useRef(review);
  const [userId, setUserId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [savingComment, setSavingComment] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSession = () => {
      fetch("/api/auth/session").then(response => response.json()).then((session: SessionResponse) => {
        if (active) setUserId(session.user?.id ?? null);
      }).catch(() => { if (active) setUserId(null); });
    };
    loadSession();
    window.addEventListener("tredo-auth-changed", loadSession);
    return () => { active = false; window.removeEventListener("tredo-auth-changed", loadSession); };
  }, []);

  async function changeComment(id: number, method: "PATCH" | "DELETE") {
    if (savingComment) return;
    if (method === "DELETE" && !window.confirm("Delete this comment?")) return;
    setSavingComment(true);
    try {
      const response = await fetch("/api/comments", {
        method, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, comment: editText }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setEditingId(null);
      router.refresh();
      toast.success(result.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update comment.");
    } finally { setSavingComment(false); }
  }

  useEffect(() => { reviewRef.current = review; }, [review]);

  const submitReview = useCallback(async (comment: string) => {
    if (!comment.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productSlug, comment }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Unable to submit review.");
      setSubmitted(true);
      setReview("");
      router.refresh();
      toast.success("Review submitted successfully.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to submit review.");
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, productSlug, router]);

  useEffect(() => {
    const handleAuthChange = async () => {
      if (!reviewRef.current.trim()) return;
      const response = await fetch("/api/auth/session");
      const session = (await response.json()) as SessionResponse;
      if (session.user) void submitReview(reviewRef.current);
    };
    window.addEventListener("tredo-auth-changed", handleAuthChange);
    return () => window.removeEventListener("tredo-auth-changed", handleAuthChange);
  }, [submitReview]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const comment = review.trim();
    if (!comment) {
      toast.error("Please write a review first.");
      return;
    }
    const response = await fetch("/api/auth/session");
    const session = (await response.json()) as SessionResponse;
    if (!session.user) {
      setAuthModalOpen(true);
      toast.error("Please sign in to submit a review.");
      return;
    }
    await submitReview(comment);
  };

  return (
    <>
      <SignInSignUpModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <section id="customer-comments" className="mx-auto mt-20 max-w-[1400px] scroll-mt-8 border-t border-black/10 pt-12 sm:mt-28">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
          <div>
            <h2 className="text-2xl font-medium sm:text-3xl">Customer comments</h2>
            <div className="mt-6 flex items-center gap-3"><span className="text-3xl font-medium">4.8</span><div aria-label="4.8 out of 5 stars" className="flex gap-1 text-black">{Array.from({ length: 5 }).map((_, index) => <FiStar key={index} size={17} fill="currentColor" />)}</div></div>
            <p className="mt-2 text-sm text-neutral-600">Based on 12 reviews</p>
            <CommentNotifications />
          </div>
          <div>
            <h3 className="text-lg font-medium">Share your thoughts</h3>
            <p className="mt-2 text-sm text-neutral-600">Tell us what you think about the {productName.toLowerCase()}.</p>
            <form onSubmit={handleSubmit} className="mt-5">
              <label htmlFor={`product-review-${productSlug}`} className="sr-only">Write a review</label>
              <textarea id={`product-review-${productSlug}`} value={review} onChange={(event) => { setReview(event.target.value); setSubmitted(false); }} placeholder="Write your review" rows={4} maxLength={2000} className="w-full resize-none border border-black/25 p-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
              <div className="mt-3 flex items-center justify-between gap-4"><p className="text-sm text-neutral-600" aria-live="polite">{submitted ? "Thank you for your review." : ""}</p><button type="submit" disabled={isSubmitting} className="bg-black px-6 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60">{isSubmitting ? "Submitting..." : "Submit review"}</button></div>
            </form>
          </div>
        </div>
        {comments.length > 0 && (
          <ul aria-label="Customer comments" className="mt-8 divide-y divide-black/10 border-t border-black/10">
            {comments.map(({ id, userId: authorId, name, createdAt, comment }) => (
              <li key={id} className="py-5">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-medium break-words">{name}</span>
                  <time dateTime={createdAt} className="text-xs text-neutral-500">
                    {commentTime.format(new Date(createdAt))}
                  </time>
                </div>
                {editingId === id ? (
                  <form className="mt-2" onSubmit={event => { event.preventDefault(); void changeComment(id, "PATCH"); }}>
                    <label className="sr-only" htmlFor={`edit-comment-${id}`}>Edit comment</label>
                    <textarea id={`edit-comment-${id}`} value={editText} onChange={event => setEditText(event.target.value)} required maxLength={2000} className="w-full border border-black/25 p-3 text-sm" />
                    <div className="mt-2 flex gap-4 text-sm"><button disabled={savingComment} type="submit">Save</button><button disabled={savingComment} type="button" onClick={() => setEditingId(null)}>Cancel</button></div>
                  </form>
                ) : <p className="mt-2 text-sm leading-6 whitespace-pre-wrap break-words">{comment}</p>}
                {userId && userId === authorId && editingId !== id && (
                  <div className="mt-2 flex gap-4 text-sm">
                    <button type="button" disabled={savingComment} onClick={() => { setEditingId(id); setEditText(comment); }} className="border border-black px-3 py-1">Edit</button>
                    <button type="button" disabled={savingComment} onClick={() => void changeComment(id, "DELETE")} className="border border-black px-3 py-1">Delete</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
