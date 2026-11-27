import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

type ProductListRow = {
  id: number; name: string; sku: string; slug: string; category: string; subcategory: string;
  brand: string; quantity: number; availability: string; price: number; createdAt: string;
  isActive: number; imageId: number | null; color: string; productDetails: string;
};
export function listProducts(activeOnly: boolean) {
  try {
    const products = getDb().prepare(`
      SELECT p.id, p.name, p.sku, p.slug, p.category, p.subcategory, p.brand, p.quantity, p.color,
             p.product_details AS productDetails,
             p.availability, p.price, p.created_at AS createdAt, p.is_active AS isActive,
             (SELECT pi.id FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position, pi.id LIMIT 1) AS imageId
      FROM products p
      ${activeOnly ? "WHERE p.is_active = 1" : ""}
      ORDER BY p.created_at DESC, p.id DESC
    `).all() as ProductListRow[];

    return NextResponse.json({ products: products.map((product) => ({
      id: String(product.id), name: product.name, sku: product.sku, slug: product.slug,
      category: product.category, subcategory: product.subcategory, brand: product.brand,
      quantity: product.quantity, availability: product.availability, price: product.price,
      color: product.color, productDetails: product.productDetails,
      createdAt: product.createdAt, isActive: product.isActive === 1,
      image: product.imageId ? `/api/products/images/${product.imageId}` : null,
    })) });
  } catch (error) {
    console.error("Load products error:", error);
    return NextResponse.json({ message: "Unable to load products." }, { status: 500 });
  }
}
