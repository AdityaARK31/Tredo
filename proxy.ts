import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, verifyAdminToken } from "@/lib/admin-auth";

function requiresAdmin(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/admin")) return pathname !== "/admin/login";
  if (pathname.startsWith("/api/admin")) return !["/api/admin/login", "/api/admin/logout"].includes(pathname);
  if (pathname === "/api/products") return request.method !== "GET";
  if (pathname === "/api/orders") return request.method !== "POST";
  if (pathname === "/api/reviews") return ["PUT", "PATCH", "DELETE"].includes(request.method);
  return false;
}

export async function proxy(request: NextRequest) {
  const sessionSecret = process.env.SESSION_SECRET ?? "";
  const session = await verifyAdminToken(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, sessionSecret);
  const { pathname } = request.nextUrl;

  if (pathname === "/admin/login" && session) return NextResponse.redirect(new URL("/admin/dashboard", request.url));
  if (!requiresAdmin(request) || session) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ message: "Admin authentication is required." }, { status: 401 });
  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/api/products", "/api/orders", "/api/reviews"],
};
