import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FiChevronDown } from "react-icons/fi";
import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import UserReview, { type ProductComment } from "@/components/UserReview";
import { getDb } from "@/lib/db";
import ProductPurchaseActions from "@/components/ProductPurchaseActions";

export const dynamic = "force-dynamic";

type ProductRow = {
  id: number;
  name: string;
  sku: string;
  availability: string;
  price: number;
  color: string;
  quantity: number;
  productDetails: string;
  category: string;
  subcategory: string;
  brand: string;
  slug: string;
  imageId: number | null;
};

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const database = getDb();
  const productDocument = database.prepare(`
    SELECT p.id, p.name, p.sku, p.availability, p.price, p.color, p.quantity,
           p.product_details AS productDetails, p.category, p.subcategory, p.brand, p.slug,
           (SELECT pi.id FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position, pi.id LIMIT 1) AS imageId
    FROM products p WHERE p.slug = ? AND p.is_active = 1
  `).get(slug) as ProductRow | undefined;
  if (!productDocument) notFound();
  const comments = database.prepare(`
    SELECT id, CAST(user_id AS TEXT) AS userId, user_name AS name, created_at AS createdAt, comment
    FROM reviews WHERE product_slug = ?
    ORDER BY created_at DESC, id DESC
  `).all(slug) as ProductComment[];

  const product = {
    ...productDocument,
    category: productDocument.category.charAt(0).toUpperCase() + productDocument.category.slice(1),
    price: `$${productDocument.price.toFixed(2)}`,
    image: productDocument.imageId ? `/api/products/images/${productDocument.imageId}` : null,
  };
  const isMenswear = product.category.toLowerCase() === "menswear";
  const relatedDocuments = database.prepare(`
    SELECT p.id, p.name, p.sku, p.availability, p.price, p.color, p.quantity,
           p.product_details AS productDetails, p.category, p.subcategory, p.brand, p.slug,
           (SELECT pi.id FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position, pi.id LIMIT 1) AS imageId
    FROM products p
    WHERE p.is_active = 1 AND p.category = ? AND p.slug != ?
    ORDER BY p.created_at DESC, p.id DESC LIMIT 4
  `).all(productDocument.category, productDocument.slug) as ProductRow[];
  const relatedProducts = relatedDocuments.map((related) => ({
    slug: related.slug,
    brand: related.brand,
    name: related.name,
    price: `$${related.price.toFixed(2)}`,
    image: related.imageId ? `/api/products/images/${related.imageId}` : null,
  }));

  return (
    <>
      <Navbar />
      <main className="bg-white px-5 py-8 text-[#252525] sm:px-10 lg:px-16 lg:py-12">
        <div className="mx-auto grid max-w-[1400px] gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(390px,0.85fr)] lg:gap-14">
          <div className="grid grid-cols-[64px_minmax(0,1fr)] gap-4 sm:grid-cols-[82px_minmax(0,1fr)] sm:gap-7">
            <div>
              <button type="button" className="relative block aspect-[3/4] w-full overflow-hidden border border-black/20 bg-[#FAFAFA]">
              {product.image ? <Image src={product.image} alt={`${product.name} thumbnail`} fill sizes="82px" className="object-contain mix-blend-multiply" /> : null}
              </button>
            </div>
            <div className="relative aspect-[4/5] overflow-hidden bg-[#FAFAFA]">
              {product.image ? <Image src={product.image} alt={product.name} fill priority sizes="(min-width: 1024px) 55vw, 90vw" className="object-contain mix-blend-multiply" /> : null}
            </div>
          </div>

          <div className="lg:pt-1">
            <p className="text-xs uppercase tracking-[0.14em] text-neutral-500">{product.category}</p>
            <h1 className="mt-3 text-2xl font-semibold leading-tight sm:text-3xl">{product.name}</h1>
            <p className="mt-5 text-sm text-neutral-600">SKU: <span className="ml-3 text-[#252525]">TRD-{product.slug.slice(0, 7).toUpperCase()}</span></p>
            <p className="mt-2 text-sm text-neutral-600">Availability: <span className="ml-3 text-[#252525]">In stock</span></p>
            <p className="mt-5 text-2xl font-semibold">{product.price}</p>

            <div className="mt-6">
              <label htmlFor="product-size" className="sr-only">Select size</label>
              <div className="relative">
                <select id="product-size" defaultValue="" className="h-12 w-full appearance-none border border-black/60 bg-white px-4 text-sm text-neutral-600 outline-none">
                  <option value="" disabled>Select size</option>
                  <option value="small">Small</option>
                  <option value="medium">Medium</option>
                  <option value="large">Large</option>
                </select>
                <FiChevronDown className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" size={17} />
              </div>
            </div>

            <div className="mt-6">
              <p className="text-sm">Color: <span className="ml-2 uppercase text-neutral-600">{isMenswear ? "Black" : "Brown"}</span></p>
              <button type="button" aria-label="Select color" className="mt-3 flex h-8 w-8 items-center justify-center rounded-full border border-black">
                <span className={`h-6 w-6 rounded-full ${isMenswear ? "bg-neutral-900" : "bg-[#7b4329]"}`} />
              </button>
            </div>

            <ProductPurchaseActions id={product.slug} brand={product.brand} name={product.name} price={product.price} image={product.image} />

            <div className="mt-7 border-t border-black/15 pt-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-[0.08em]">Product details</h2>
                <FiChevronDown size={17} />
              </div>
              <div className="mt-6 space-y-4 text-sm leading-6 text-neutral-600">
                <p>{product.productDetails}</p>
                <p><strong className="font-medium text-[#252525]">Category:</strong> {product.category}</p>
                <p><strong className="font-medium text-[#252525]">Brand:</strong> {product.brand}</p>
              </div>
            </div>
          </div>
        </div>

        <UserReview key={product.slug} productName={product.name} productSlug={product.slug} comments={comments} />

        <section className="mx-auto mt-20 max-w-[1400px] border-t border-black/10 pt-12 sm:mt-28">
          <h2 className="text-2xl font-medium sm:text-3xl">You may also like</h2>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-6">
            {relatedProducts.map((related) => (
              <Link key={related.slug} href={`/products/${related.slug}`} className="group">
                <div className="relative aspect-square overflow-hidden bg-[#FAFAFA]" style={{ backgroundColor: "#FAFAFA" }}>
                  {related.image ? <Image src={related.image} alt={related.name} fill sizes="(min-width: 640px) 25vw, 50vw" className="bg-[#FAFAFA] object-contain mix-blend-multiply transition-transform duration-500 group-hover:scale-105" /> : null}
                </div>
                <p className="mt-3 text-sm font-semibold">{related.brand}</p>
                <p className="mt-1 text-sm text-neutral-600">{related.name}</p>
                <p className="mt-2 text-sm font-medium">{related.price}</p>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
