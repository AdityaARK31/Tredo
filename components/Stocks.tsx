"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import { stockTypes, type StockType } from "@/lib/stock-types";

type Product = { id: string; sku: string; name: string; quantity: number; types: StockType[] };
type Adjustment = { id: number; productId: string; sku: string; delta: number; reason: string; date: string };
const stockStatus = (quantity: number) => quantity === 0 ? "Out of stock" : quantity <= 5 ? "Low stock" : "In stock";
const field = "block w-full border border-black/25 p-2 text-sm";

export default function Stocks() {
  const [data, setData] = useState<{ products: Product[]; history: Adjustment[] } | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [filter, setFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("");
  const [form, setForm] = useState<{productId: string; requestId: string; initialTypes: StockType[]} | null>(null);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const params = new URLSearchParams();
        if (date) {
          const start = new Date(date + "T00:00:00");
          const end = new Date(start);
          end.setDate(end.getDate() + 1);
          params.set("start", start.toISOString());
          params.set("end", end.toISOString());
        }
        const response = await fetch(`/api/admin/stock?${params}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Could not load inventory.");
        const result = await response.json();
        if (current) { setData(result); setError(""); }
      } catch { if (current) setError("Could not load inventory."); }
    }
    void load();
    return () => { current = false; };
  }, [revision, date]);

  function open(productId = "") {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    setForm({productId, initialTypes: data?.products.find(p => p.id === productId)?.types ?? [],
      requestId: Array.from(bytes, b => b.toString(16).padStart(2,"0")).join("")});
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving) return;
    const values = new FormData(event.currentTarget);
    const selected = values.getAll("stockType");
    const typeChanges = stockTypes.filter(type => selected.includes(type) !== form.initialTypes.includes(type))
      .map(type => ({ type, assigned: selected.includes(type) }));
    setSaving(true);
    try {
      const response = await fetch("/api/admin/stock", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: form.requestId, productId: values.get("productId"), typeChanges,
          delta: Number(values.get("quantity")) * (values.get("direction") === "remove" ? -1 : 1), reason: values.get("reason") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setForm(null);
      setRevision(n => n + 1);
      toast.success("Stock updated.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not save adjustment."); }
    finally { setSaving(false); }
  }

  async function clearStock(product: Product) {
    if (clearing || !window.confirm(`Set available stock for ${product.name} (${product.sku}) to zero?`)) return;
    setClearing(product.id);
    try {
      const response = await fetch("/api/admin/stock", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setRevision(n => n + 1);
      toast.success("Stock cleared.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not clear stock.");
    } finally {
      setClearing(null);
    }
  }

  const visible = data?.products.filter(p => (!date || data.history.some(adjustment => adjustment.productId === p.id))
    && (!typeFilter || p.types.some(t => t === typeFilter))
    && (filter === "All" || stockStatus(p.quantity) === filter)
    && (p.name + " " + p.sku).toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="flex-1 px-6 py-8 sm:px-10">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs uppercase tracking-widest">Admin portal</p><h1 className="mt-3 text-3xl font-medium">Stock</h1></div>
      <button className="bg-black px-5 py-3 text-sm text-white disabled:opacity-50" disabled={!data?.products.length} onClick={() => open()}>Receive stock</button>
    </header>
    {form && <form onSubmit={save} className="mt-5 grid max-w-2xl gap-4 border bg-white p-5 sm:grid-cols-2">
      <label>Product / SKU<select required name="productId" value={form.productId} onChange={e => open(e.target.value)} className={field}><option value="">Select a product</option>{data?.products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}</select></label>
      <label>Adjustment<select name="direction" className={field}><option value="add">Add units</option><option value="remove">Remove units</option></select></label>
      <label>Quantity<input name="quantity" type="number" min="1" step="1" required className={field}/></label>
      <label>Reason<input name="reason" required maxLength={250} placeholder="Delivery, damage, or correction" className={field}/></label>
      <fieldset key={form.requestId} disabled={!form.productId || saving} className="sm:col-span-2">
        <legend>Stock types</legend>
        <div className="mt-2 flex flex-wrap gap-4">{stockTypes.map(type => (
          <label key={type} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="stockType" value={type} defaultChecked={form.initialTypes.includes(type)} />{type}
          </label>
        ))}</div>
      </fieldset>
      <button disabled={saving} className="bg-black p-2 text-white">Save adjustment</button>
      <button type="button" disabled={saving} onClick={() => setForm(null)}>Cancel</button>
    </form>}
    <div className="my-6 flex flex-wrap gap-3">
      <input aria-label="Search stock" placeholder="Search name or SKU" value={search} onChange={e => setSearch(e.target.value)} className="border p-2"/>
      <select aria-label="Stock type" value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="border p-2">
        <option value="">All stock types</option>{stockTypes.map(type => <option key={type}>{type}</option>)}
      </select>
      <select aria-label="Stock status" value={filter} onChange={e => setFilter(e.target.value)} className="border p-2">
        {["All","Low stock","Out of stock","In stock"].map(s => <option key={s}>{s}</option>)}
      </select>
      <input type="date" aria-label="Filter stock by adjustment date" value={date} onChange={e => setDate(e.target.value)} className="border p-2" />
    </div>
    {error && <p role="alert">{error} <button onClick={() => setRevision(n => n+1)}>Retry</button></p>}
    {!data && !error && <p>Loading inventory…</p>}
    {data && <><div className="overflow-x-auto"><table className="w-full bg-white text-left text-sm"><thead><tr>{["Product","SKU","Available","Status",""].map(s => <th className="border-b p-3" key={s}>{s}</th>)}</tr></thead>
      <tbody>{visible?.map(p => <tr key={p.id} className="border-b"><td className="p-3">{p.name}</td><td>{p.sku}</td><td>{p.quantity}</td><td>{stockStatus(p.quantity)}</td>
        <td className="p-3"><div className="flex flex-wrap gap-2"><button className="border px-3 py-1" disabled={!!form || !!clearing} onClick={() => open(p.id)}>Adjust stock</button><button className="border border-red-200 px-3 py-1 text-red-700 disabled:opacity-50" disabled={!!form || !!clearing || p.quantity === 0} onClick={() => void clearStock(p)}>{clearing === p.id ? "Clearing…" : "Delete"}</button></div></td></tr>)}</tbody></table></div>
      {!visible?.length && <p className="p-3">No matching stock records.</p>}
      <h2 className="mt-8 text-lg font-medium">Recent adjustments</h2>
      {data.history.length ? <ul className="mt-2 divide-y">{data.history.map(a => <li key={a.id} className="flex flex-wrap gap-4 py-2 text-sm">
        <time>{new Date(a.date.replace(" ","T")+"Z").toLocaleString()}</time><strong>{a.sku}</strong><span>{a.delta > 0 ? "+" : ""}{a.delta}</span><span>{a.reason}</span>
      </li>)}</ul> : <p className="mt-2 text-sm">{date ? "No adjustments found for this date." : "No adjustments recorded yet."}</p>}
    </>}
  </section>;
}
