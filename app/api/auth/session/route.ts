import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

import { getDb } from "@/lib/db";

export async function GET() {
  const session = await getSession();
  return NextResponse.json({
    user: session ? getDb().prepare("SELECT CAST(id AS TEXT) AS id, name, email FROM users WHERE id = ?").get(session.userId) ?? null : null,
  });
}
