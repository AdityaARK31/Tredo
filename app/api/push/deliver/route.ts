import { NextResponse } from "next/server";
import { processNotificationQueue } from "@/lib/push-notifications";

async function deliver(request: Request) {
  const secret = process.env.PUSH_DELIVERY_SECRET;
  if (!secret) {
    return NextResponse.json({ message: "Push delivery is not configured." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
  }

  return NextResponse.json(await processNotificationQueue(100));
}

export const GET = deliver;
export const POST = deliver;
