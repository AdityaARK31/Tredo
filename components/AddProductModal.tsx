"use client";

import { ChangeEvent, useRef, useState } from "react";
import { FiX } from "react-icons/fi";
import { toast } from "react-toastify";

type AddProductModalProps = {
  open: boolean;
  onClose: () => void;
  product?: ProductFormData | null;
  onSaved?: () => void;
};

export type ProductFormData = {
  id: string; name: string; sku: string; availability: string; price: number; color: string;
  quantity: number; productDetails: string; category: string; subcategory: string; brand: string;
};

export default function AddProductModal({ open, onClose, product = null, onSaved }: AddProductModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [selectedImageCount, setSelectedImageCount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  if (!open) return null;

  const handleImagesChange = (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedImageCount(event.target.files?.length ?? 0);
  };

  const clearImages = () => {
    if (imageInputRef.current) imageInputRef.current.value = "";
    setSelectedImageCount(0);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = formRef.current;
    if (!form) return;
    setIsSaving(true);

    try {
      const formData = new FormData(form);
      if (product) formData.set("id", product.id);
      const response = await fetch("/api/products", { method: product ? "PUT" : "POST", body: formData });
      const result = (await response.json()) as { message?: string; productId?: string };
      if (!response.ok) throw new Error(result.message ?? "Unable to save product.");


      toast.success(product ? "Product updated successfully." : "Product saved successfully.");
      formRef.current?.reset();
      setSelectedImageCount(0);
      onSaved?.();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to save product.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 px-5 py-8" role="dialog" aria-modal="true" aria-label="Add a product">
      <div className="relative max-h-[calc(100vh-4rem)] w-full max-w-lg overflow-y-auto bg-white p-7 text-[#171717] shadow-2xl sm:p-10">
        <button type="button" onClick={onClose} aria-label="Close add product modal" className="absolute right-5 top-5 p-1 transition-colors hover:text-neutral-500">
          <FiX size={21} />
        </button>
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-neutral-500">Admin portal</p>
        <h2 className="mt-3 text-2xl font-medium">{product ? "Edit listing" : "Create listing"}</h2>
        <p className="mt-2 text-sm text-neutral-600">{product ? "Update product information." : "Add product information to your Tredo catalog."}</p>

        <form ref={formRef} className="mt-7 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="product-name" className="mb-2 block text-sm font-medium">Product name</label>
            <input id="product-name" name="name" type="text" defaultValue={product?.name} placeholder="Product name" required className="h-12 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
          </div>
          <div>
            <label htmlFor="product-sku" className="mb-2 block text-sm font-medium">SKU</label>
            <input id="product-sku" name="sku" type="text" defaultValue={product?.sku} placeholder="TRD-PRODUCT-001" required className="h-12 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
          </div>
          <div>
            <label htmlFor="product-price" className="mb-2 block text-sm font-medium">Price</label>
            <input id="product-price" name="price" type="number" min="0" step="0.01" defaultValue={product?.price} placeholder="0.00" required className="h-12 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="product-color" className="mb-2 block text-sm font-medium">Color</label>
              <input id="product-color" name="color" type="text" defaultValue={product?.color} placeholder="Black" required className="h-12 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
            </div>
          </div>
          <div>
            <label htmlFor="product-details" className="mb-2 block text-sm font-medium">Product details</label>
            <textarea id="product-details" name="productDetails" rows={4} defaultValue={product?.productDetails} placeholder="Describe the product" required className="w-full resize-none border border-black/25 p-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
          </div>
          <div>
            <label htmlFor="product-images" className="mb-2 block text-sm font-medium">Product images</label>
            <div className="relative">
              <input
                id="product-images"
                name="images"
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                required={!product}
                onChange={handleImagesChange}
                className="w-full border border-black/25 bg-white px-3 py-3 pr-12 text-sm file:mr-4 file:border-0 file:bg-black file:px-4 file:py-2 file:text-xs file:font-semibold file:uppercase file:tracking-[0.1em] file:text-white"
              />
              {selectedImageCount > 0 && (
                <button type="button" onClick={clearImages} aria-label="Clear selected images" className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-600 transition-colors hover:text-red-700">
                  <FiX aria-hidden="true" size={18} />
                </button>
              )}
            </div>
            {selectedImageCount > 0 && (
              <div className="mt-2 flex items-center justify-between text-xs text-neutral-600">
                <span>{selectedImageCount} {selectedImageCount === 1 ? "file" : "files"} selected</span>
                <span>Clear selection</span>
              </div>
            )}
            <p className="mt-2 text-xs text-neutral-500">{product ? "Choose files to replace the current photos, or leave empty to keep them." : "Upload JPG, PNG, or WebP images."}</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="product-category" className="mb-2 block text-sm font-medium">Category</label>
              <select id="product-category" name="category" defaultValue={product?.category ?? ""} required className="h-12 w-full border border-black/25 bg-white px-3 text-sm outline-none focus:border-black">
                <option value="" disabled>Select category</option>
                <option value="womenswear">Womenswear</option>
                <option value="menswear">Menswear</option>
                <option value="kidswear">Kidswear</option>
              </select>
            </div>
            <div>
              <label htmlFor="product-subcategory" className="mb-2 block text-sm font-medium">Subcategory</label>
              <select id="product-subcategory" name="subcategory" defaultValue={product?.subcategory ?? ""} required className="h-12 w-full border border-black/25 bg-white px-3 text-sm outline-none focus:border-black">
                <option value="" disabled>Select subcategory</option>
                <option value="new-in">New in</option>
                <option value="clothing">Clothing</option>
                <option value="bags">Bags</option>
                <option value="shoes">Shoes</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="product-brand" className="mb-2 block text-sm font-medium">Brand</label>
            <input id="product-brand" name="brand" type="text" defaultValue={product?.brand} placeholder="Tredo" required className="h-12 w-full border border-black/25 px-3 text-sm outline-none placeholder:text-neutral-400 focus:border-black" />
          </div>
          <button type="submit" disabled={isSaving} className="w-full bg-black px-6 py-4 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60">{isSaving ? "Saving..." : product ? "Update product" : "Save product"}</button>
        </form>
      </div>
    </div>
  );
}
