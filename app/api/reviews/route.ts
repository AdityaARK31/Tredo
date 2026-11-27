import { after, NextResponse } from "next/server";
import { containsAbusiveLanguage } from "@/lib/comment-moderation";
import { getDb, isDatabaseId } from "@/lib/db";
import { enqueueCommentNotifications, processNotificationQueue } from "@/lib/push-notifications";
import { getSession } from "@/lib/session";

type ReviewRow = {
  id: number;
  userId: number;
  productSlug: string;
  userName: string;
  userEmail: string;
  comment: string;
  createdAt: string;
};

type UserRow = { id: number; name: string; email: string };

export async function GET() {
  try {
    const reviews = getDb().prepare(`
      SELECT id, user_id AS userId, product_slug AS productSlug, user_name AS userName,
             user_email AS userEmail, comment, created_at AS createdAt
      FROM reviews
      ORDER BY created_at DESC, id DESC
    `).all() as ReviewRow[];

    return NextResponse.json({ reviews: reviews.map((review) => ({ ...review, id: String(review.id), userId: String(review.userId), userEmail: review.userEmail || "Not available" })) });
  } catch (error) {
    console.error("Load reviews error:", error);
    return NextResponse.json({ message: "Unable to load reviews." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !isDatabaseId(session.userId)) return NextResponse.json({ message: "You must be logged in to submit a review." }, { status: 401 });

    const body = await request.json();
    const productSlug = typeof body.productSlug === "string" ? body.productSlug.trim() : "";
    const comment = typeof body.comment === "string" ? body.comment.trim() : "";
    if (!productSlug || !comment) return NextResponse.json({ message: "Product and review comment are required." }, { status: 400 });
    if (comment.length > 2000) return NextResponse.json({ message: "Review must be 2,000 characters or less." }, { status: 400 });
    if (containsAbusiveLanguage(comment)) return NextResponse.json({ message: "Please remove abusive or inappropriate language from your comment." }, { status: 400 });

    const database = getDb();
    const user = database.prepare("SELECT id, name, email FROM users WHERE id = ?").get(Number(session.userId)) as UserRow | undefined;
    if (!user) return NextResponse.json({ message: "User account not found." }, { status: 401 });
    if (!database.prepare("SELECT id FROM products WHERE slug = ? AND is_active = 1").get(productSlug)) {
      return NextResponse.json({ message: "Product not found." }, { status: 404 });
    }

    database.transaction(() => {
      const result = database.prepare(`
        INSERT INTO reviews (product_slug, user_id, user_name, user_email, comment)
        VALUES (?, ?, ?, ?, ?)
      `).run(productSlug, user.id, user.name, user.email, comment);
      enqueueCommentNotifications(database, Number(result.lastInsertRowid), productSlug, user.id);
    })();

    after(async () => {
      try {
        await processNotificationQueue();
      } catch (error) {
        console.error("Process comment notifications error:", error);
      }
    });
    return NextResponse.json({ message: "Review submitted successfully." }, { status: 201 });
  } catch (error) {
    console.error("Create review error:", error);
    return NextResponse.json({ message: "Unable to submit review." }, { status: 500 });
  }
}

