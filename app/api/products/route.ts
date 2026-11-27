import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { getDb, isDatabaseId, isUniqueConstraintError } from "@/lib/db";

import { listProducts } from "@/lib/list-products";

const allowedImageTypes = new Map([["image/jpeg", ".jpg"], ["image/png", ".png"], ["image/webp", ".webp"]]);
const maxImageSize = 10 * 1024 * 1024;
const uploadsDirectory = join(process.cwd(), "uploads", "products");

type StoredImage = { filename: string; originalName: string; contentType: string };

function createSlug(name: string, sku: string) {
  return `${name}-${sku}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function removeFiles(filenames: string[]) {
  await Promise.all(filenames.map(async (filename) => {
    try { await unlink(join(uploadsDirectory, filename)); }
    catch (error) { if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error; }
  }));
}

export function GET() { return listProducts(true); }

export function PUT(request: Request) { return saveProduct(request, true); }

export async function PATCH(request: Request) {
  try {
    const { id, isActive } = (await request.json()) as { id?: string; isActive?: boolean };
    if (!isDatabaseId(id) || typeof isActive !== "boolean") return NextResponse.json({ message: "A valid product ID and active state are required." }, { status: 400 });

    const result = getDb().prepare(`
      UPDATE products SET is_active = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?
    `).run(isActive ? 1 : 0, Number(id));
    if (result.changes === 0) return NextResponse.json({ message: "Product not found." }, { status: 404 });
    return NextResponse.json({ message: `Product ${isActive ? "activated" : "disabled"} successfully.`, isActive });
  } catch (error) {
    console.error("Update product status error:", error);
    return NextResponse.json({ message: "Unable to update product status." }, { status: 500 });
  }
}

export function POST(request: Request) { return saveProduct(request, false); }

async function saveProduct(request: Request, editing: boolean) {
  const storedImages: StoredImage[] = [];
  try {
    const formData = await request.formData();
    const name = String(formData.get("name") ?? "").trim();
    const sku = String(formData.get("sku") ?? "").trim().toUpperCase();
    const color = String(formData.get("color") ?? "").trim();
    const productDetails = String(formData.get("productDetails") ?? "").trim();
    const category = String(formData.get("category") ?? "").trim();
    const subcategory = String(formData.get("subcategory") ?? "").trim();
    const brand = String(formData.get("brand") ?? "").trim();
    const price = Number(formData.get("price"));
    const id = String(formData.get("id") ?? "");
    if (editing && !isDatabaseId(id)) return NextResponse.json({ message: "Invalid listing." }, { status: 400 });
    const imageFiles = formData.getAll("images").filter((value): value is File => value instanceof File && value.size > 0);

    if (!name || !sku || !color || !productDetails || !category || !subcategory || !brand) return NextResponse.json({ message: "All product fields are required." }, { status: 400 });
    if (!Number.isFinite(price) || price < 0) return NextResponse.json({ message: "Enter a valid price." }, { status: 400 });
    if (!editing && imageFiles.length === 0) return NextResponse.json({ message: "At least one product image is required." }, { status: 400 });
    if (imageFiles.some((file) => !allowedImageTypes.has(file.type) || file.size > maxImageSize)) return NextResponse.json({ message: "Images must be JPG, PNG, or WebP files under 10 MB." }, { status: 400 });

    const database = getDb();

    await mkdir(uploadsDirectory, { recursive: true });
    for (const file of imageFiles) {
      const filename = `${randomUUID()}${allowedImageTypes.get(file.type)}`;
      await writeFile(join(uploadsDirectory, filename), Buffer.from(await file.arrayBuffer()), { flag: "wx" });
      storedImages.push({ filename, originalName: file.name, contentType: file.type });
    }

    const previousImages: string[] = [];
    const save = database.transaction(() => {
      let productId: number | bigint;
      if (editing) {
        const update = database.prepare(`UPDATE products SET name=?, sku=?, price=?, color=?, product_details=?, category=?, subcategory=?, brand=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`)
          .run(name, sku, price, color, productDetails, category, subcategory, brand, Number(id));
        if (!update.changes) throw new Error("LISTING_MISSING");
        productId = Number(id);
        if (storedImages.length) {
          previousImages.push(...database.prepare("SELECT filename FROM product_images WHERE product_id=?").pluck().all(productId) as string[]);
          database.prepare("DELETE FROM product_images WHERE product_id=?").run(productId);
        }
      } else {
      const product = database.prepare(`
        INSERT INTO products (name, sku, availability, price, color, quantity, product_details, category, subcategory, brand, slug, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `).run(name, sku, "out-of-stock", price, color, 0, productDetails, category, subcategory, brand, createSlug(name, sku));
        productId = product.lastInsertRowid;
      }
      const insertImage = database.prepare("INSERT INTO product_images (product_id, filename, original_name, content_type, position) VALUES (?, ?, ?, ?, ?)");
      storedImages.forEach((image, position) => insertImage.run(productId, image.filename, image.originalName, image.contentType, position));
      return productId;
    });

    const productId = save();
    await removeFiles(previousImages).catch(error => console.error("Old product image cleanup failed", error));
    return NextResponse.json({ message: "Listing saved.", productId: String(productId) }, { status: editing ? 200 : 201 });
  } catch (error) {
    try { await removeFiles(storedImages.map((image) => image.filename)); }
    catch (cleanupError) { console.error("Product image cleanup error:", cleanupError); }
    if (error instanceof Error && error.message === "LISTING_MISSING") return NextResponse.json({ message: "Listing not found." }, { status: 404 });
    if (isUniqueConstraintError(error)) return NextResponse.json({ message: "A product with this SKU or slug already exists." }, { status: 409 });
    console.error("Create product error:", error);
    return NextResponse.json({ message: "Unable to save product." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = (await request.json()) as { id?: string };
    if (!isDatabaseId(id)) return NextResponse.json({ message: "A valid product ID is required." }, { status: 400 });

    const database = getDb();
    const images = database.prepare("SELECT filename FROM product_images WHERE product_id = ?").all(Number(id)) as { filename: string }[];
    const result = database.prepare("DELETE FROM products WHERE id = ?").run(Number(id));
    if (result.changes === 0) return NextResponse.json({ message: "Product not found." }, { status: 404 });
    try { await removeFiles(images.map((image) => image.filename)); }
    catch (cleanupError) { console.error("Deleted product image cleanup error:", cleanupError); }
    return NextResponse.json({ message: "Product deleted successfully." });
  } catch (error) {
    console.error("Delete product error:", error);
    return NextResponse.json({ message: "Unable to delete product." }, { status: 500 });
  }
}
