import Image from "next/image";
import Link from "next/link";

const departments = [
  { name: "Womenswear", image: "/category-womenswear.png", href: "/womenswear" },
  { name: "Menswear", image: "/category-menswear.png", href: "/menswear" },
  { name: "Kidswear", image: "/category-kidswear.png", href: "/kidswear" },
];

export default function Categories() {
  return (
    <section className="bg-white px-3 py-14 sm:px-6 sm:py-16 lg:px-0 lg:py-20">
      <div className="mx-auto max-w-[1500px]">
        <h2 className="text-center text-2xl font-normal text-[#252525] sm:text-3xl">
          Choose a department
        </h2>

        <div className="mt-10 grid gap-5 md:grid-cols-3 md:gap-6">
          {departments.map((department) => (
            <Link
              key={department.name}
              href={department.href}
              className="group relative aspect-[1.65] overflow-hidden bg-neutral-200"
            >
              <Image
                src={department.image}
                alt={`${department.name} collection`}
                fill
                sizes="(min-width: 768px) 33vw, 100vw"
                className="object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-black/25 transition-colors duration-300 group-hover:bg-black/40" />
              <span className="absolute inset-0 flex items-center justify-center text-2xl font-light uppercase tracking-wide text-white sm:text-3xl">
                {department.name}
              </span>
            </Link>
          ))}
        </div>

      </div>
    </section>
  );
}
