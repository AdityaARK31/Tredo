import { listProducts } from "@/lib/list-products";

export function GET() { return listProducts(false); }
