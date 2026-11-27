import Image from "next/image";
import Link from "next/link";

export default function Hero() {
  return (
    <section className="relative isolate min-h-[560px] overflow-hidden bg-[#cfc0ad] sm:min-h-[640px] lg:aspect-[16/9] lg:min-h-0">
      <Image
        src="/hero-fashion.png"
        alt="Contemporary fashion editorial featuring a tailored olive blazer and ivory trousers"
        fill
        priority
        sizes="100vw"
        className="object-cover object-[62%_center]"
      />
      <div className="absolute inset-0 -z-0 bg-gradient-to-r from-black/20 via-transparent to-transparent" />

      <div className="relative z-10 mx-auto flex min-h-[560px] max-w-[1536px] items-end px-6 pb-28 sm:min-h-[640px] sm:px-10 sm:pb-36 lg:aspect-[16/9] lg:min-h-0 lg:px-16 lg:pb-52">
        <div className="max-w-sm text-white drop-shadow-sm sm:max-w-md lg:max-w-xl">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em]">New season</p>
          <h1 className="font-serif text-5xl leading-[0.95] sm:text-6xl lg:whitespace-nowrap lg:text-7xl">
            Everyday, elevated.
          </h1>
          <p className="mt-5 max-w-xs text-sm leading-6 text-white/90 sm:text-base">
            Discover considered pieces made for wherever the day takes you.
          </p>
          <Link
            href="/new-arrivals"
            className="mt-7 inline-flex bg-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-black transition-colors hover:bg-black hover:text-white"
          >
            Shop new arrivals
          </Link>
        </div>
      </div>
    </section>
  );
}
