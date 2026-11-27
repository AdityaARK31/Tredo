import bcrypt from "bcrypt";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createSession } from "@/lib/session";

type LoginUser = { id: number; email: string; password: string };

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json({ message: "Email and password are required." }, { status: 400 });
    }

    const user = getDb().prepare("SELECT id, email, password FROM users WHERE email = ?").get(email) as LoginUser | undefined;
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return NextResponse.json({ message: "Invalid email or password." }, { status: 401 });
    }

    await createSession(String(user.id), user.email);
    return NextResponse.json({ message: "Signed in successfully." });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ message: "Unable to sign in." }, { status: 500 });
  }
}
