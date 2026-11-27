"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FiMenu, FiShoppingBag, FiUser, FiX } from "react-icons/fi";
import { toast } from "react-toastify";
import { useCart } from "@/context/CartContext";
import SignInSignUpModal from "@/components/SignIn-SignUp-Modal";
import { currentPushSubscription } from "@/lib/push-client";

import EditProfileModal, { type Profile } from "./EditProfileModal";

const navigation = [
  { label: "Womenswear", href: "/womenswear" },
  { label: "Menswear", href: "/menswear" },
  { label: "Kidswear", href: "/kidswear" },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [user, setUser] = useState<Profile | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const { cartItems } = useCart();
  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);

  useEffect(() => {
    const checkSession = () => {
      fetch("/api/auth/session")
        .then((response) => response.json())
        .then((data: { user: Profile | null }) => setUser(data.user))
        .catch(() => setUser(null));
    };

    checkSession();
    window.addEventListener("tredo-auth-changed", checkSession);
    return () => window.removeEventListener("tredo-auth-changed", checkSession);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;

    const closeAccountMenu = (event: PointerEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeAccountMenu);
    return () => document.removeEventListener("pointerdown", closeAccountMenu);
  }, [accountMenuOpen]);

  const handleLogout = async () => {
    try {
      const subscription = await currentPushSubscription().catch(() => null);
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pushEndpoint: subscription?.endpoint }),
      });
      if (!response.ok) throw new Error("Logout failed");

      await subscription?.unsubscribe().catch(() => false);
      setAccountMenuOpen(false);
      setUser(null);
      window.dispatchEvent(new Event("tredo-auth-changed"));
      toast.success("Logged out successfully.");
    } catch {
      toast.error("Unable to log out. Please try again.");
    }
  };

  return (
    <header className="border-b border-black/[0.06] bg-white text-[#171717]">
      <SignInSignUpModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      {editingProfile && user && <EditProfileModal user={user} onClose={() => setEditingProfile(false)} onSaved={setUser} />}
      <nav
        aria-label="Main navigation"
        className="relative mx-auto grid h-[70px] max-w-[1536px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:px-10 lg:px-16"
      >
        <button
          type="button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
          className="flex h-10 w-10 items-center justify-start md:hidden"
        >
          {menuOpen ? <FiX size={22} strokeWidth={1.4} /> : <FiMenu size={22} strokeWidth={1.4} />}
        </button>

        <div className="hidden min-w-0 items-center gap-7 overflow-x-auto pr-4 text-sm text-[#252525] sm:gap-8 md:flex">
          {navigation.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="whitespace-nowrap transition-colors duration-200 hover:text-neutral-500"
            >
              {item.label}
            </Link>
          ))}
        </div>

        <Link
          href="/"
          aria-label="Tredo home"
          className="absolute left-1/2 -translate-x-1/2 transition-opacity hover:opacity-70 md:static md:translate-x-0"
        >
          <span className="font-serif text-3xl font-semibold tracking-[0.04em] text-black sm:text-4xl">
            TREDO
          </span>
        </Link>

        <div className="col-start-3 row-start-1 ml-auto flex items-center justify-end gap-3 text-black sm:gap-5">
          {user ? (
            <div
              ref={accountMenuRef}
              className="group relative"
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setAccountMenuOpen(true); }}
              onPointerLeave={(event) => { if (event.pointerType === "mouse") setAccountMenuOpen(false); }}
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setAccountMenuOpen(false); }}
            >
              <button
                type="button"
                aria-label="Account menu"
                aria-expanded={accountMenuOpen}
                aria-controls="account-menu"
                onClick={() => setAccountMenuOpen((open) => !open)}
                className="flex h-10 w-10 items-center justify-center transition-colors hover:text-neutral-500"
              >
                <FiUser className="transition-transform duration-200 group-hover:-translate-y-0.5" size={20} strokeWidth={1.25} />
              </button>
              <div
                id="account-menu"
                hidden={!accountMenuOpen}
                className="absolute right-0 top-full z-30 pt-3"
              >
                <div className="grid border border-black/10 bg-white shadow-lg">
                  <button type="button" className="whitespace-nowrap px-5 py-3 text-left text-sm hover:bg-[#fafafa]"
                    onClick={() => { setAccountMenuOpen(false); setEditingProfile(true); }}>
                    Edit Profile
                  </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="whitespace-nowrap px-5 py-3 text-left text-sm transition-colors hover:bg-[#fafafa]"
                >
                  Log out
                </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label="Log in"
              className="group flex h-10 w-10 items-center justify-center transition-colors hover:text-neutral-500"
            >
              <FiUser className="transition-transform duration-200 group-hover:-translate-y-0.5" size={20} strokeWidth={1.25} />
            </button>
          )}
          <Link
            href="/cart"
            aria-label="Shopping bag"
            className="group relative transition-colors hover:text-neutral-500"
          >
            <FiShoppingBag className="transition-transform duration-200 group-hover:-translate-y-0.5" size={20} strokeWidth={1.25} />
            {cartCount > 0 && (
              <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[9px] font-semibold leading-none text-white">
                {cartCount}
              </span>
            )}
          </Link>
        </div>

        <div
          id="mobile-navigation"
          className={`absolute left-0 right-0 top-[70px] z-20 border-b border-black/10 bg-white px-5 shadow-lg transition-[visibility,opacity,transform] duration-200 md:hidden ${
            menuOpen ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"
          }`}
        >
          <div className="flex flex-col py-3">
            {navigation.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="border-b border-black/[0.07] py-4 text-sm transition-colors last:border-0 hover:text-neutral-500"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </nav>
    </header>
  );
}
