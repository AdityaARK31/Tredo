"use client";

import { FiChevronDown, FiX } from "react-icons/fi";
import { useState } from "react";

type FilterSidebarProps = {
  open: boolean;
  onClose: () => void;
};

const filterGroups = ["Category", "Brand", "Price"];
const categories = ["New in", "Clothing", "Bags", "Shoes"];
const brands = ["Tredo", "Tredo Atelier", "Tredo Studio", "Maison Margiela"];
const prices = ["Under $100", "$100 – $200", "$200 – $500", "$500 and above"];

export default function FilterSidebar({ open, onClose }: FilterSidebarProps) {
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    Category: true,
    Brand: false,
    Price: false,
  });

  const toggleGroup = (group: string) => {
    setExpandedGroups((current) => ({ ...current, [group]: !current[group] }));
  };

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/30 transition-opacity duration-300 ${open ? "visible opacity-100" : "invisible opacity-0"}`}
      />
      <aside
        aria-label="Filter products"
        aria-hidden={!open}
        className={`fixed bottom-0 left-0 top-0 z-50 flex w-full max-w-[390px] flex-col bg-white shadow-2xl transition-transform duration-300 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex items-center justify-between border-b border-black/10 px-6 py-5">
          <h2 className="text-lg font-medium">Filters</h2>
          <button type="button" onClick={onClose} aria-label="Close filters" className="p-1 hover:text-neutral-500">
            <FiX size={22} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          {filterGroups.map((group) => (
            <div key={group} className="border-b border-black/10">
              <button type="button" onClick={() => toggleGroup(group)} className="flex w-full items-center justify-between py-5 text-left text-sm">
                {group}
                <FiChevronDown className={`transition-transform duration-200 ${expandedGroups[group] ? "rotate-180" : ""}`} size={17} />
              </button>
              {group === "Category" && expandedGroups[group] && (
                <div className="-mt-1 space-y-3 pb-5 text-sm text-neutral-600">
                  {categories.map((category) => (
                    <button key={category} type="button" className="block transition-colors hover:text-black">
                      {category}
                    </button>
                  ))}
                </div>
              )}
              {group === "Brand" && expandedGroups[group] && (
                <div className="-mt-1 space-y-3 pb-5 text-sm text-neutral-600">
                  {brands.map((brand) => (
                    <button key={brand} type="button" className="block transition-colors hover:text-black">
                      {brand}
                    </button>
                  ))}
                </div>
              )}
              {group === "Price" && expandedGroups[group] && (
                <div className="-mt-1 space-y-3 pb-5 text-sm text-neutral-600">
                  {prices.map((price) => (
                    <button key={price} type="button" className="block transition-colors hover:text-black">
                      {price}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-3 border-t border-black/10 p-6">
          <button type="button" onClick={onClose} className="flex-1 border border-black px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em]">
            Clear all
          </button>
          <button type="button" onClick={onClose} className="flex-1 bg-black px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white">
            Apply filters
          </button>
        </div>
      </aside>
    </>
  );
}
