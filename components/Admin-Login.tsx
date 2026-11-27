"use client";

import { FormEvent, useState } from "react";
import { FiLock, FiMail } from "react-icons/fi";

export default function AdminLogin() {
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.get("email"), password: formData.get("password") }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Unable to sign in.");
      window.location.replace("/admin/dashboard");
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Unable to sign in.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#fafafa] px-5 py-12 text-[#171717]">
      <section className="w-full max-w-md border border-black/10 bg-white px-6 py-9 shadow-sm sm:px-10 sm:py-11">
        <div className="text-center">
          <p className="font-serif text-3xl font-semibold tracking-[0.06em]">TREDO</p>
          <p className="mt-3 text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">
            Admin portal
          </p>
          <h1 className="mt-8 text-2xl font-medium">Welcome back</h1>
          <p className="mt-2 text-sm text-neutral-500">
            Sign in to manage your store.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="admin-email" className="mb-2 block text-sm font-medium">
              Email address
            </label>
            <div className="relative">
              <FiMail aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" size={17} />
              <input
                id="admin-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="admin@example.com"
                required
                className="h-12 w-full border border-black/25 pl-10 pr-3 text-sm outline-none transition-colors placeholder:text-neutral-400 focus:border-black"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-password" className="mb-2 block text-sm font-medium">
              Password
            </label>
            <div className="relative">
              <FiLock aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" size={17} />
              <input
                id="admin-password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                className="h-12 w-full border border-black/25 pl-10 pr-3 text-sm outline-none transition-colors placeholder:text-neutral-400 focus:border-black"
              />
            </div>
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-black px-6 py-4 text-xs font-semibold uppercase tracking-[0.16em] text-white transition-opacity hover:opacity-80"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
