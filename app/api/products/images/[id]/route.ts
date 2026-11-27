import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { NextResponse } from "next/server";
import { getDb, isDatabaseId } from "@/lib/db";

type ImageRow = { filename: string; contentType: string };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!isDatabaseId(id)) return NextResponse.json({ message: "Invalid image ID." }, { status: 400 });

    const image = getDb().prepare("SELECT filename, content_type AS contentType FROM product_images WHERE id = ?").get(Number(id)) as ImageRow | undefined;
    if (!image) return NextResponse.json({ message: "Image not found." }, { status: 404 });
    if (basename(image.filename) !== image.filename) throw new Error("Invalid stored image filename");

    const contents = await readFile(join(process.cwd(), "uploads", "products", image.filename));
    return new NextResponse(contents, { headers: { "Content-Type": image.contentType, "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return NextResponse.json({ message: "Image not found." }, { status: 404 });
    console.error("Read product image error:", error);
    return NextResponse.json({ message: "Unable to load image." }, { status: 500 });
  }
}
