"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FiChevronDown, FiChevronRight, FiShoppingBag, FiSliders } from "react-icons/fi";
import FilterSidebar from "@/components/Filter-sidebar";
import { useCart } from "@/context/CartContext";
import { toast } from "react-toastify";

const filters = [{ label: "New in", value: "new-in" }, { label: "Clothing", value: "clothing" }, { label: "Bags", value: "bags" }, { label: "Shoes", value: "shoes" }];
const sortOptions = ["Newest first", "Price: high to low", "Price: low to high"];


type Product = { slug: string; brand: string; name: string; price: number; image: string | null; category: string; subcategory: string; createdAt: string };

export default function WomenProducts() {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [selectedSort, setSelectedSort] = useState("Newest first");
  const [selectedFilter, setSelectedFilter] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { addToCart } = useCart();

  useEffect(() => {
    const loadProducts = async () => {
      try {
        const response = await fetch("/api/products?active=true", { cache: "no-store" });
        const responseText = await response.text();
        let result: { products?: Product[]; message?: string } = {};
        if (responseText.trim()) {
          try {
            result = JSON.parse(responseText) as { products?: Product[]; message?: string };
          } catch {
            // The API may return an HTML or empty error response.
          }
        }
        if (!response.ok) throw new Error(result.message ?? "Unable to load products.");
        setProducts((result.products ?? []).filter((product) => product.category.toLowerCase() === "womenswear"));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load products.");
      } finally {
        setLoading(false);
      }
    };
    void loadProducts();
  }, []);

  const visibleProducts = useMemo(() => {
    const filtered = selectedFilter ? products.filter((product) => product.subcategory.toLowerCase() === selectedFilter) : products;
    return [...filtered].sort((left, right) => selectedSort === "Price: high to low" ? right.price - left.price : selectedSort === "Price: low to high" ? left.price - right.price : new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
  }, [products, selectedFilter, selectedSort]);

  return (
    <>
      <FilterSidebar open={filtersOpen} onClose={() => setFiltersOpen(false)} />
      <section className="bg-white px-5 pb-20 pt-8 text-[#252525] sm:px-10 lg:px-16">
      <div className="mx-auto max-w-[1500px]">
        <div className="text-xs text-neutral-600">
          <Link href="/" className="hover:text-black">Home</Link>
          <span className="mx-3">›</span>
          <span>Womenswear</span>
        </div>

        <div className="mt-10">
          <h1 className="text-3xl font-normal sm:text-4xl">Womenswear</h1>
          <p className="mt-3 max-w-5xl text-sm leading-6 text-neutral-700">
            Discover considered womenswear from the world&apos;s most sought-after designers. Explore new-season clothing, shoes, bags and accessories made for every expression.
            <button type="button" className="ml-2 underline underline-offset-2">More</button>
          </p>
        </div>

        <div className="relative mt-10 flex flex-wrap items-center gap-3 border-y border-black/10 py-4">
          <button type="button" onClick={() => setFiltersOpen(true)} className="flex shrink-0 items-center gap-3 border border-black px-4 py-3 text-sm font-medium">
            All filters <FiSliders size={16} />
          </button>
          {filters.map((filter) => (
            <button key={filter.value} type="button" aria-pressed={selectedFilter === filter.value} onClick={() => setSelectedFilter((current) => current === filter.value ? null : filter.value)} className={`shrink-0 border px-4 py-3 text-sm transition-colors ${selectedFilter === filter.value ? "border-black bg-black text-white" : "border-black/20 hover:border-black"}`}>
              {filter.label}
            </button>
          ))}
          <button type="button" aria-label="More filters" className="shrink-0 p-2"><FiChevronRight size={18} /></button>
          <div className="relative ml-auto hidden shrink-0 md:block">
            <button
              type="button"
              onClick={() => setSortOpen((open) => !open)}
              aria-expanded={sortOpen}
              className="flex items-center gap-3 text-sm font-medium"
            >
              Sort by: {selectedSort} <FiChevronDown className={sortOpen ? "rotate-180" : ""} size={16} />
            </button>
            {sortOpen && (
              <div className="absolute right-0 top-full z-50 min-w-52 border border-black/15 bg-white py-2 shadow-lg">
                {sortOptions.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setSelectedSort(option);
                      setSortOpen(false);
                    }}
                    className={`block w-full px-4 py-3 text-left text-sm hover:bg-neutral-50 ${option === selectedSort ? "font-medium" : ""}`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-6">
          {loading ? <p className="col-span-full py-16 text-center text-sm text-neutral-500">Loading products...</p> : error ? <p className="col-span-full py-16 text-center text-sm text-red-700">{error}</p> : visibleProducts.length === 0 ? <p className="col-span-full py-16 text-center text-sm text-neutral-500">No {selectedFilter ? filters.find((filter) => filter.value === selectedFilter)?.label.toLowerCase() : "womenswear"} products available yet.</p> : visibleProducts.map((product) => (
            <article key={product.slug} className="group relative">
              <Link href={`/products/${product.slug}`}>
                <div className="relative aspect-square overflow-hidden bg-[#fafafa]">
                  {product.image ? <Image src={product.image} alt={product.name} fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-contain mix-blend-multiply transition-transform duration-500 group-hover:scale-105" /> : <div className="flex h-full items-center justify-center text-xs text-neutral-400">Image unavailable</div>}
                </div>
                <div className="mt-4 text-sm">
                  <h2 className="font-semibold">{product.brand}</h2>
                  <p className="mt-1 text-neutral-700">{product.name}</p>
                  <p className="mt-2 font-medium">${product.price.toFixed(2)}</p>
                </div>
              </Link>
              <button type="button" onClick={() => { if (!product.image) return; addToCart({ id: product.slug, brand: product.brand, name: product.name, price: `$${product.price.toFixed(2)}`, image: product.image }); toast.success("Product added to the cart"); }} aria-label={`Add ${product.name} to cart`} className="absolute right-4 top-4 transition-transform hover:scale-110">
                <FiShoppingBag size={21} strokeWidth={1.25} />
              </button>
            </article>
          ))}
        </div>
      </div>
      </section>
    </>
  );
}
