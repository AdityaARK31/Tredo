import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_SECONDS, createAdminToken } from "@/lib/admin-auth";

function safeEqual(left: string, right: string) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const adminEmail = process.env.TREDO_ADMIN_EMAIL?.trim().toLowerCase() ?? "";
    const adminPassword = process.env.TREDO_ADMIN_PASSWORD ?? "";
    const sessionSecret = process.env.SESSION_SECRET ?? "";

    if (!adminEmail || !adminPassword || !sessionSecret) {
      console.error("Admin authentication environment variables are missing.");
      return NextResponse.json({ message: "Admin authentication is not configured." }, { status: 500 });
    }
    if (!email || !password || !safeEqual(email, adminEmail) || !safeEqual(password, adminPassword)) {
      return NextResponse.json({ message: "Invalid admin email or password." }, { status: 401 });
    }

    const response = NextResponse.json({ message: "Signed in successfully." });
    response.cookies.set(ADMIN_SESSION_COOKIE, await createAdminToken(email, sessionSecret), {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ADMIN_SESSION_SECONDS,
    });
    return response;
  } catch (error) {
    console.error("Admin login error:", error);
    return NextResponse.json({ message: "Unable to sign in." }, { status: 500 });
  }
}
