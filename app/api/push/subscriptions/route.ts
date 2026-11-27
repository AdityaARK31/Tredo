import { NextResponse } from "next/server";
import { getDb, isDatabaseId } from "@/lib/db";
import { getPushConfiguration } from "@/lib/push-notifications";
import { getSession } from "@/lib/session";

type SubscriptionBody = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
};

function readSubscription(body: SubscriptionBody) {
  const endpoint = typeof body.endpoint === "string" ? body.endpoint.trim() : "";
  const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
  const auth = typeof body.keys?.auth === "string" ? body.keys.auth.trim() : "";

  try {
    if (new URL(endpoint).protocol !== "https:") return null;
  } catch {
    return null;
  }

  if (!p256dh || !auth || endpoint.length > 2048 || p256dh.length > 512 || auth.length > 512) {
    return null;
  }

  return { endpoint, p256dh, auth };
}

export async function GET() {
  const session = await getSession();
  if (!session || !isDatabaseId(session.userId)) {
    return NextResponse.json({ message: "Sign in to manage comment alerts." }, { status: 401 });
  }

  return NextResponse.json(getPushConfiguration());
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !isDatabaseId(session.userId)) {
    return NextResponse.json({ message: "Sign in to enable comment alerts." }, { status: 401 });
  }

  const configuration = getPushConfiguration();
  if (!configuration.configured) {
    return NextResponse.json({ message: "Comment alerts are not configured." }, { status: 503 });
  }

  try {
    const subscription = readSubscription(await request.json() as SubscriptionBody);
    if (!subscription) {
      return NextResponse.json({ message: "The phone subscription is invalid." }, { status: 400 });
    }

    getDb().prepare(`
      INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, expires_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET
        user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        expires_at = excluded.expires_at,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    `).run(
      Number(session.userId),
      subscription.endpoint,
      subscription.p256dh,
      subscription.auth,
      new Date(session.expiresAt).toISOString(),
    );

    return NextResponse.json({ message: "Comment alerts enabled." });
  } catch (error) {
    console.error("Save push subscription error:", error);
    return NextResponse.json({ message: "Unable to enable comment alerts." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session || !isDatabaseId(session.userId)) {
    return NextResponse.json({ message: "Sign in to disable comment alerts." }, { status: 401 });
  }

  try {
    const body = await request.json() as { endpoint?: unknown };
    const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
    if (!endpoint) {
      return NextResponse.json({ message: "A phone subscription is required." }, { status: 400 });
    }

    getDb().prepare("DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?")
      .run(Number(session.userId), endpoint);
    return NextResponse.json({ message: "Comment alerts disabled." });
  } catch (error) {
    console.error("Delete push subscription error:", error);
    return NextResponse.json({ message: "Unable to disable comment alerts." }, { status: 500 });
  }
}
