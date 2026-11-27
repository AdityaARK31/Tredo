import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/context/CartContext";
import ToastProvider from "@/components/ToastProvider";

export const metadata: Metadata = {
  title: "My App",
  description: "",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <CartProvider>
          {children}
          <ToastProvider />
        </CartProvider>
      </body>
    </html>
  );
}
