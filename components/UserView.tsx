"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { FiSearch, FiTrash2, FiUsers } from "react-icons/fi";
import { toast } from "react-toastify";

type User = { id: string; name: string; email: string; createdAt: string };

export default function UserView() {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadUsers = useCallback(async () => {
    try { const response = await fetch("/api/admin/users", { cache: "no-store" }); const result = await response.json() as { users?: User[]; message?: string }; if (!response.ok) throw new Error(result.message); setUsers(result.users ?? []); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to load users."); } finally { setLoading(false); }
  }, []);
  useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadUsers();
  }, [loadUsers]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return users.filter(user => (user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term))
      && (!date || new Date(user.createdAt).toLocaleDateString("en-CA") === date));
  }, [users, search, date]);

  const deleteUser = async (user: User) => {
    if (!window.confirm(`Delete ${user.name}'s account?`)) return;
    const response = await fetch("/api/admin/users", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: user.id }) }); const result = await response.json() as { message?: string };
    if (!response.ok) return toast.error(result.message); toast.success(result.message); setUsers((current) => current.filter((u) => u.id !== user.id));
  };

  return <section className="flex-1 px-6 py-8 text-[#171717] sm:px-10">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-medium uppercase tracking-[0.18em] text-neutral-500">Admin portal</p><h1 className="mt-3 text-3xl font-medium">Users</h1><p className="mt-2 text-sm text-neutral-600">Search and delete registered users.</p></div><div className="flex flex-wrap gap-3"><input type="date" aria-label="Filter users by registration date" value={date} onChange={e => setDate(e.target.value)} className="h-11 border border-black/20 px-3" /><label className="relative"><FiSearch className="absolute left-3 top-1/2 -translate-y-1/2" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users" className="h-11 border border-black/20 pl-10 pr-3" /></label></div></div>
    <div className="mt-8 border border-black/10 bg-white"><div className="grid grid-cols-[1fr_1fr_140px_180px] border-b border-black/10 px-5 py-4 text-xs font-semibold uppercase text-neutral-500"><span>User</span><span>Email</span><span>Joined</span><span>Actions</span></div>{loading ? <div className="flex min-h-48 items-center justify-center">Loading users...</div> : error ? <div className="flex min-h-48 items-center justify-center text-red-700">{error}</div> : filtered.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-neutral-500"><FiUsers /><p>No users to display yet.</p></div> : <div className="divide-y divide-black/10">{filtered.map((user) => <div key={user.id} className="grid grid-cols-[1fr_1fr_140px_180px] items-center px-5 py-4 text-sm"><span className="font-medium">{user.name}</span><span>{user.email}</span><span>{new Date(user.createdAt).toLocaleDateString()}</span><div className="flex gap-2"><button onClick={() => void deleteUser(user)} className="inline-flex items-center gap-1 border border-red-200 px-2 py-1 text-xs text-red-700"><FiTrash2 /> Delete</button></div></div>)}</div>}</div>
  </section>;
}
