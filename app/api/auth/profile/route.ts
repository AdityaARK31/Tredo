import bcrypt from "bcrypt";
import { getDb, isUniqueConstraintError } from "@/lib/db";
import { getSession } from "@/lib/session";

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ message: "Please sign in to edit your profile." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body?.password ?? "";
  if (!name || !/^[^\s@]+@[^\s@]+$/.test(email) || typeof password !== "string") {
    return Response.json({ message: "Enter a name and a valid email address." }, { status: 400 });
  }
  if (password && (password.length < 8 || Buffer.byteLength(password) > 72)) {
    return Response.json({ message: "Use at least 8 characters and at most 72 bytes for your new password." }, { status: 400 });
  }

  try {
    const hash = password ? await bcrypt.hash(password, 12) : null;
    const user = getDb().prepare(`
      UPDATE users SET name = ?, email = ?, password = COALESCE(?, password),
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? RETURNING name, email
    `).get(name, email, hash, session.userId);
    if (!user) return Response.json({ message: "Account no longer available." }, { status: 404 });
    return Response.json({ user });
  } catch (error) {
    if (isUniqueConstraintError(error)) return Response.json({ message: "That email address is already in use." }, { status: 409 });
    return Response.json({ message: "Unable to save your profile." }, { status: 500 });
  }
}
