import bcrypt from "bcrypt";
import { NextResponse } from "next/server";
import { getDb, isUniqueConstraintError } from "@/lib/db";
import { createSession } from "@/lib/session";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!name || !email || !password) {
      return NextResponse.json({ message: "Name, email, and password are required." }, { status: 400 });
    }

    if (/\p{N}/u.test(name)) {
      return NextResponse.json({ message: "Full name cannot contain numbers." }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json({ message: "Password must be at least 8 characters." }, { status: 400 });
    }

    const database = getDb();
    const existingUser = database.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existingUser) {
      return NextResponse.json({ message: "An account with this email already exists." }, { status: 409 });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const result = database.prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)").run(name, email, hashedPassword);
    await createSession(String(result.lastInsertRowid), email);

    return NextResponse.json({ message: "Account created successfully." }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ message: "An account with this email already exists." }, { status: 409 });
    }

    console.error("Signup error:", error);
    return NextResponse.json({ message: "Unable to create account." }, { status: 500 });
  }
}
