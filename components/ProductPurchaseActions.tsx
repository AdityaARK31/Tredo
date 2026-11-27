"use client";

import { useState } from "react";
import { FiMinus, FiPlus } from "react-icons/fi";
import { toast } from "react-toastify";
import { useCart } from "@/context/CartContext";

type ProductPurchaseActionsProps = {
  id: string;
  brand: string;
  name: string;
  price: string;
  image: string | null;
};

export default function ProductPurchaseActions({ id, brand, name, price, image }: ProductPurchaseActionsProps) {
  const [quantity, setQuantity] = useState(1);
  const { addToCart } = useCart();

  const handleAddToCart = () => {
    if (!image) {
      toast.error("This product has no image available.");
      return;
    }

    for (let index = 0; index < quantity; index += 1) {
      addToCart({ id, brand, name, price, image });
    }
    toast.success("Product added to the cart");
  };

  return (
    <div className="mt-8">
      <p className="text-sm">Quantity:</p>
      <div className="mt-2 flex gap-3">
        <div className="flex h-12 w-28 items-center justify-between border border-black/20 px-3">
          <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((current) => Math.max(1, current - 1))}><FiMinus size={16} /></button>
          <span>{quantity}</span>
          <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((current) => current + 1)}><FiPlus size={16} /></button>
        </div>
        <button type="button" onClick={handleAddToCart} className="flex h-12 flex-1 items-center justify-center bg-black text-xs font-semibold uppercase tracking-[0.12em] text-white hover:opacity-80">Add to cart</button>
      </div>
      <button type="button" className="mt-3 h-12 w-full border border-black text-xs font-semibold uppercase tracking-[0.12em] hover:bg-black hover:text-white">Buy it now</button>
    </div>
  );
}
