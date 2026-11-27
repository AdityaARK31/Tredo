"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { FiX } from "react-icons/fi";
import { toast } from "react-toastify";

export type Profile = { name: string; email: string };

export default function EditProfileModal({ user, onSaved, onClose }: {
  user: Profile;
  onSaved: (user: Profile) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Unable to save your profile.");
      onSaved(result.user);
      toast.success("Profile updated.");
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  }

  const field = "mt-2 block h-11 w-full border border-black/25 px-3";
  return (
    <dialog ref={dialog} aria-labelledby="edit-profile-title" onCancel={event => {
      event.preventDefault();
      if (!saving) onClose();
    }} className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md bg-white p-8 backdrop:bg-black/40">
      <button type="button" aria-label="Close edit profile" disabled={saving} onClick={onClose} className="absolute right-5 top-5"><FiX /></button>
      <h2 id="edit-profile-title" className="text-2xl font-medium">Edit Profile</h2>
      <form onSubmit={save} className="mt-6 space-y-4">
        <label className="block text-sm">Name<input name="name" autoComplete="name" required defaultValue={user.name} className={field} /></label>
        <label className="block text-sm">Email<input name="email" type="email" autoComplete="email" required defaultValue={user.email} className={field} /></label>
        <label className="block text-sm">New password (leave blank to keep current)<input name="password" type="password" autoComplete="new-password" minLength={8} className={field} /></label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <button disabled={saving} className="w-full bg-black py-3 text-xs font-semibold uppercase text-white">{saving ? "Saving…" : "Save changes"}</button>
      </form>
    </dialog>
  );
}
