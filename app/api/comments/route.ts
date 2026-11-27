import { containsAbusiveLanguage } from "@/lib/comment-moderation";
import { getDb, isDatabaseId } from "@/lib/db";
import { getSession } from "@/lib/session";

async function changeComment(request: Request, action: "edit" | "delete") {
  const session = await getSession();
  if (!session || !isDatabaseId(session.userId)) {
    return Response.json({ message: "Please sign in to manage your comment." }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "number" ? String(body.id) : body?.id;
  if (!isDatabaseId(id)) return Response.json({ message: "Invalid comment." }, { status: 400 });

  const db = getDb();
  if (action === "delete") {
    const result = db.prepare("DELETE FROM reviews WHERE id = ? AND user_id = ?").run(Number(id), Number(session.userId));
    return result.changes ? Response.json({ message: "Comment deleted." }) : Response.json({ message: "Comment not found." }, { status: 404 });
  }

  const comment = typeof body?.comment === "string" ? body.comment.trim() : "";
  if (!comment || comment.length > 2000) return Response.json({ message: "Enter a comment of up to 2,000 characters." }, { status: 400 });
  if (containsAbusiveLanguage(comment)) return Response.json({ message: "Please remove abusive or inappropriate language from your comment." }, { status: 400 });
  const result = db.prepare("UPDATE reviews SET comment = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? AND user_id = ?")
    .run(comment, Number(id), Number(session.userId));
  return result.changes ? Response.json({ message: "Comment updated." }) : Response.json({ message: "Comment not found." }, { status: 404 });
}

export function PATCH(request: Request) { return changeComment(request, "edit"); }
export function DELETE(request: Request) { return changeComment(request, "delete"); }
