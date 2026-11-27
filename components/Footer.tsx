import Link from "next/link";

const shopLinks = ["Womenswear", "Menswear", "Kidswear", "New arrivals", "Sale"];
const helpLinks = ["Contact us", "Delivery & returns", "Size guide", "FAQs", "Track your order"];

export default function Footer() {
  return (
    <footer className="border-t border-black/10 bg-[#f7f7f5] text-[#171717]">
      <div className="mx-auto max-w-[1536px] px-5 py-12 sm:px-10 sm:py-16 lg:px-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.2fr_1fr_1fr_1.5fr] md:gap-8">
          <div className="col-span-2 md:col-span-1">
            <Link
              href="/"
              aria-label="Tredo home"
              className="inline-block font-serif text-5xl font-semibold tracking-[0.08em] text-black transition-opacity hover:opacity-70"
            >
              TREDO
            </Link>
            <p className="mt-5 max-w-xs text-sm leading-6 text-neutral-600">
              Curated fashion for every expression, delivered to your door.
            </p>
          </div>

          <div className="col-span-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em]">Shop</h2>
            <ul className="mt-5 space-y-3 text-sm text-neutral-600">
              {shopLinks.map((item) => (
                <li key={item}>
                  <Link href={`/${item.toLowerCase().replaceAll(" ", "-")}`} className="transition-colors hover:text-black">
                    {item}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em]">Customer care</h2>
            <ul className="mt-5 space-y-3 text-sm text-neutral-600">
              {helpLinks.map((item) => (
                <li key={item}>
                  <Link href="#" className="transition-colors hover:text-black">{item}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 md:col-span-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em]">Stay in the know</h2>
            <p className="mt-5 max-w-sm text-sm leading-6 text-neutral-600">
              Sign up for first access to new collections, exclusive offers, and more.
            </p>
            <form className="mt-5 flex max-w-sm border-b border-black pb-2">
              <label htmlFor="footer-email" className="sr-only">Email address</label>
              <input
                id="footer-email"
                type="email"
                placeholder="Your email address"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-neutral-500"
              />
              <button type="submit" className="text-xs font-semibold uppercase tracking-[0.12em] transition-opacity hover:opacity-60">
                Subscribe
              </button>
            </form>
            <div className="mt-6 flex gap-5 text-xs font-medium uppercase tracking-[0.12em]">
              <Link href="#" className="hover:text-neutral-500">Instagram</Link>
              <Link href="#" className="hover:text-neutral-500">Facebook</Link>
              <Link href="#" className="hover:text-neutral-500">Pinterest</Link>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-black/10 pt-5 text-xs text-neutral-500 sm:mt-16 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Tredo. All rights reserved.</p>
          <div className="flex gap-5">
            <Link href="#" className="hover:text-black">Privacy</Link>
            <Link href="#" className="hover:text-black">Terms</Link>
            <Link href="#" className="hover:text-black">Accessibility</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
