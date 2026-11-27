"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type CartItem = {
  id: string;
  brand: string;
  name: string;
  price: string;
  image: string;
  quantity: number;
};

type CartContextValue = {
  cartItems: CartItem[];
  cartLoaded: boolean;
  addToCart: (item: Omit<CartItem, "quantity">) => void;
  removeFromCart: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  removePurchasedItems: (items: { productSlug: string; quantity: number }[], confirmationId: string) => void;
};

const CartContext = createContext<CartContextValue | undefined>(undefined);
const CART_STORAGE_KEY = "tredo-cart";
const COMPLETED_CHECKOUTS_KEY = "tredo-completed-checkouts";

export function CartProvider({ children }: { children: ReactNode }) {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
      const parsedCart = savedCart ? JSON.parse(savedCart) as CartItem[] : [];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the browser cart after hydration
      if (Array.isArray(parsedCart)) setCartItems(parsedCart);
    } catch {
      // The in-memory cart also works when browser storage is unavailable.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // Keep shopping available if storage is full or disabled.
    }
  }, [cartItems, loaded]);

  const addToCart = (item: Omit<CartItem, "quantity">) => {
    setCartItems((currentItems) => {
      const existingItem = currentItems.find((cartItem) => cartItem.id === item.id);

      if (existingItem) {
        return currentItems.map((cartItem) =>
          cartItem.id === item.id
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem,
        );
      }

      return [...currentItems, { ...item, quantity: 1 }];
    });
  };

  const removeFromCart = (id: string) => {
    setCartItems((currentItems) => currentItems.filter((item) => item.id !== id));
  };

  const updateQuantity = (id: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(id);
      return;
    }

    setCartItems((currentItems) =>
      currentItems.map((item) => (item.id === id ? { ...item, quantity } : item)),
    );
  };

  const clearCart = () => setCartItems([]);

  const removePurchasedItems = (items: { productSlug: string; quantity: number }[], confirmationId: string) => {
    try {
      const completed = JSON.parse(window.localStorage.getItem(COMPLETED_CHECKOUTS_KEY) ?? "[]") as unknown;
      const completedIds = Array.isArray(completed) ? completed.filter((value): value is string => typeof value === "string") : [];
      if (completedIds.includes(confirmationId)) return;
      window.localStorage.setItem(COMPLETED_CHECKOUTS_KEY, JSON.stringify([...completedIds.slice(-49), confirmationId]));
    } catch {
      // The current page still removes the purchased items if storage is unavailable.
    }

    const quantities = new Map(items.map((item) => [item.productSlug, item.quantity]));
    setCartItems((currentItems) => currentItems.flatMap((item) => {
      const purchased = quantities.get(item.id) ?? 0;
      const remaining = item.quantity - purchased;
      return remaining > 0 ? [{ ...item, quantity: remaining }] : [];
    }));
  };

  return (
    <CartContext.Provider value={{ cartItems, cartLoaded: loaded, addToCart, removeFromCart, updateQuantity, clearCart, removePurchasedItems }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }

  return context;
}
