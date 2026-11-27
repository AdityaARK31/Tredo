"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { FiBox, FiEdit2, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import { toast } from "react-toastify";
import AddProductModal, { ProductFormData } from "@/components/AddProductModal";

type Product = ProductFormData & { image: string | null; slug: string; isActive: boolean };

export default function Listings() {
  const [products, setProducts] = useState<Product[]>([]);
  const [publication, setPublication] = useState("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const loadProducts = useCallback(async () => {
    try {
      setError("");
      const response = await fetch("/api/admin/products", { cache: "no-store" });
      const result = (await response.json()) as { products?: Product[]; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Unable to load listings.");
      setProducts(result.products ?? []);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Unable to load listings."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadProducts();
  }, [loadProducts]);
  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter(p => (publication === "All" || p.isActive === (publication === "Published"))
      && [p.name, p.sku, p.category, p.subcategory, p.brand].some(v => v.toLowerCase().includes(term)));
  }, [products, search, publication]);

  async function publish(product: Product) {
    try {
      const response = await fetch("/api/products", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: product.id, isActive: !product.isActive }) });
      if (!response.ok) throw new Error();
      await loadProducts();
    } catch { toast.error("Could not update listing visibility."); }
  }

  const deleteProduct = async (product: Product) => {
    if (!window.confirm(`Delete ${product.name}? This action cannot be undone.`)) return;
    const response = await fetch("/api/products", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: product.id }) });
    const result = (await response.json()) as { message?: string };
    if (!response.ok) return toast.error(result.message ?? "Unable to delete product.");
    setProducts((current) => current.filter((item) => item.id !== product.id));
    toast.success("Product deleted successfully.");
  };

  return (
    <section className="flex-1 px-6 py-8 text-[#171717] sm:px-10">
      <AddProductModal key={editing?.id ?? "new"} open={modalOpen} product={editing} onClose={() => { setModalOpen(false); setEditing(null); }} onSaved={() => void loadProducts()} />
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="text-xs font-medium uppercase tracking-[0.18em] text-neutral-500">Admin portal</p><h1 className="mt-3 text-3xl font-medium">Listings</h1><p className="mt-2 text-sm text-neutral-600">Manage product details and storefront visibility.</p></div>
        <button type="button" onClick={() => { setEditing(null); setModalOpen(true); }} className="inline-flex items-center justify-center gap-2 bg-black px-5 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white"><FiPlus /> Create listing</button>
      </div>
      <label className="relative mt-8 block w-full sm:w-72"><span className="sr-only">Search listings</span><FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search listings" className="h-11 w-full border border-black/20 bg-white pl-10 pr-3 text-sm outline-none focus:border-black" /></label>
      <select aria-label="Publication status" value={publication} onChange={e => setPublication(e.target.value)} className="mt-3 border p-2 text-sm">{["All", "Published", "Unpublished"].map(s => <option key={s}>{s}</option>)}</select>
      <div className="mt-8 overflow-x-auto border border-black/10 bg-white"><div className="min-w-[950px]">
        <div className="grid grid-cols-[1.5fr_1.1fr_1fr_1fr_110px_100px_215px] border-b border-black/10 px-5 py-4 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-500"><span>Product</span><span>SKU</span><span>Category</span><span>Brand</span><span>Visibility</span><span>Price</span><span>Actions</span></div>
        {loading ? <div className="flex min-h-48 items-center justify-center text-sm text-neutral-500">Loading listings...</div> : error ? <div className="flex min-h-48 items-center justify-center text-sm text-red-700">{error}</div> : filteredProducts.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-sm text-neutral-500"><FiBox size={25} /><p>No matching listings.</p></div> : <div className="divide-y divide-black/10">{filteredProducts.map((product) => <div key={product.id} className="grid grid-cols-[1.5fr_1.1fr_1fr_1fr_110px_100px_215px] items-center px-5 py-4 text-sm"><div>{product.image && <Image src={product.image} alt="" width={40} height={40} className="mb-1 h-10 w-10 object-cover" />}<p className="font-medium">{product.name}</p><p className="mt-1 text-xs text-neutral-500">{product.subcategory}</p></div><span>{product.sku}</span><span className="capitalize">{product.category}</span><span>{product.brand}</span><span>{product.isActive ? "Published" : "Unpublished"}</span><span>${product.price.toFixed(2)}</span><div className="flex gap-2"><button className="border px-2 text-xs" onClick={() => void publish(product)}>{product.isActive ? "Unpublish" : "Publish"}</button><button onClick={() => { setEditing(product); setModalOpen(true); }} className="inline-flex items-center gap-1 border border-black/15 px-2 py-1 text-xs"><FiEdit2 /> Edit</button><button onClick={() => void deleteProduct(product)} className="inline-flex items-center gap-1 border border-red-200 px-2 py-1 text-xs text-red-700"><FiTrash2 /> Delete</button></div></div>)}</div>}
      </div></div>
    </section>
  );
}
