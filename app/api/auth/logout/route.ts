import { NextResponse } from "next/server";
import { getDb, isDatabaseId } from "@/lib/db";
import { clearSession, getSession } from "@/lib/session";

export async function POST(request: Request) {
  const session = await getSession();
  const body = await request.json().catch(() => ({})) as { pushEndpoint?: unknown };
  const pushEndpoint = typeof body.pushEndpoint === "string" ? body.pushEndpoint : "";

  if (session && isDatabaseId(session.userId) && pushEndpoint) {
    getDb().prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
      .run(Number(session.userId), pushEndpoint);
  }
  await clearSession();
  return NextResponse.json({ message: "Logged out successfully." });
}
