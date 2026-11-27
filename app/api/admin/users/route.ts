import bcrypt from "bcrypt";
import { NextResponse } from "next/server";
import { getDb, isDatabaseId, isUniqueConstraintError } from "@/lib/db";

type UserRow = { id: number; name: string; email: string; createdAt: string };

export async function GET() {
  try {
    const users = getDb().prepare(`
      SELECT id, name, email, created_at AS createdAt
      FROM users
      ORDER BY created_at DESC, id DESC
    `).all() as UserRow[];

    return NextResponse.json({
      users: users.map((user) => ({
        id: String(user.id),
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      })),
    });
  } catch (error) {
    console.error("Admin users error:", error);
    return NextResponse.json({ message: "Unable to load users." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!name || !email || password.length < 8) return NextResponse.json({ message: "Name, email, and a password of at least 8 characters are required." }, { status: 400 });
    const passwordHash = await bcrypt.hash(password, 12);
    const result = getDb().prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?)").run(name, email, passwordHash);
    const user = getDb().prepare("SELECT id, name, email, created_at AS createdAt FROM users WHERE id = ?").get(result.lastInsertRowid) as UserRow;
    return NextResponse.json({ message: "User created successfully.", user: { ...user, id: String(user.id) } }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) return NextResponse.json({ message: "An account with this email already exists." }, { status: 409 });
    console.error("Create user error:", error);
    return NextResponse.json({ message: "Unable to create user." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = (await request.json()) as { id?: string };

    if (!isDatabaseId(id)) {
      return NextResponse.json({ message: "A valid user ID is required." }, { status: 400 });
    }

    const database = getDb();
    const orderCount = database.prepare("SELECT COUNT(*) FROM orders WHERE user_id = ?").pluck().get(Number(id)) as number;
    if (orderCount > 0) return NextResponse.json({ message: "Users with order history cannot be deleted." }, { status: 409 });
    const deletedUser = database.prepare("DELETE FROM users WHERE id = ?").run(Number(id));

    if (deletedUser.changes === 0) {
      return NextResponse.json({ message: "User not found." }, { status: 404 });
    }

    return NextResponse.json({ message: "User deleted successfully." });
  } catch (error) {
    console.error("Delete user error:", error);
    return NextResponse.json({ message: "Unable to delete user." }, { status: 500 });
  }
}
