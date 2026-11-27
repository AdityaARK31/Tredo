"use client";

import { FormEvent, useState } from "react";
import { FiX } from "react-icons/fi";
import { toast } from "react-toastify";

type AuthModalProps = {
  open: boolean;
  onClose: () => void;
};

export default function SignInSignUpModal({ open, onClose }: AuthModalProps) {
  const [mode, setMode] = useState<"sign in" | "sign up">("sign in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    void submitForm();
  };

  const submitForm = async () => {
    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/auth/${mode === "sign up" ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      // Some server/proxy failures can return an empty body. Avoid exposing
      // the low-level "Unexpected end of JSON input" parser error to users.
      const responseText = await response.text();
      let result: { message?: string } = {};
      if (responseText.trim()) {
        try {
          result = JSON.parse(responseText) as { message?: string };
        } catch {
          // Keep the generic fallback below for non-JSON responses.
        }
      }

      if (!response.ok) {
        throw new Error(result.message ?? "Something went wrong.");
      }

      toast.success(mode === "sign up" ? "Account created successfully." : "Signed in successfully.");
      window.dispatchEvent(new Event("tredo-auth-changed"));
      setName("");
      setEmail("");
      setPassword("");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-5 py-8" role="dialog" aria-modal="true" aria-label={mode === "sign in" ? "Sign in" : "Create account"}>
      <div className="relative w-full max-w-md bg-white p-7 text-[#171717] shadow-2xl sm:p-10">
        <button type="button" onClick={onClose} aria-label="Close sign in modal" className="absolute right-5 top-5 p-1 hover:text-neutral-500">
          <FiX size={21} />
        </button>

        <div className="flex border-b border-black/10 text-sm">
          <button type="button" onClick={() => setMode("sign in")} className={`flex-1 pb-4 ${mode === "sign in" ? "border-b-2 border-black font-medium" : "text-neutral-500"}`}>Sign in</button>
          <button type="button" onClick={() => setMode("sign up")} className={`flex-1 pb-4 ${mode === "sign up" ? "border-b-2 border-black font-medium" : "text-neutral-500"}`}>Create account</button>
        </div>

        <h2 className="mt-8 font-serif text-3xl">{mode === "sign in" ? "Welcome back" : "Join Tredo"}</h2>
        <p className="mt-2 text-sm text-neutral-600">{mode === "sign in" ? "Sign in to continue to your account." : "Create an account to save your details and orders."}</p>

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          {mode === "sign up" && (
            <div>
              <label htmlFor="auth-name" className="mb-2 block text-sm">Full name</label>
              <input id="auth-name" name="name" value={name} onChange={(event) => setName(event.target.value.replace(/\p{N}/gu, ""))} type="text" autoComplete="name" required className="h-12 w-full border border-black/30 px-3 text-sm outline-none focus:border-black" />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="mb-2 block text-sm">Email address</label>
            <input id="auth-email" name="email" value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" required className="h-12 w-full border border-black/30 px-3 text-sm outline-none focus:border-black" />
          </div>
          <div>
            <label htmlFor="auth-password" className="mb-2 block text-sm">Password</label>
            <input id="auth-password" name="password" value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete={mode === "sign up" ? "new-password" : "current-password"} minLength={8} required className="h-12 w-full border border-black/30 px-3 text-sm outline-none focus:border-black" />
          </div>
          <button type="submit" disabled={isSubmitting} className="w-full bg-black px-6 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60">
            {isSubmitting ? "Please wait..." : mode === "sign in" ? "Sign in" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
