import { z } from "zod";
import { anonOwner, requireUser } from "@/lib/server/auth";
import { tx } from "@/lib/server/db";
import { AppError, notFound } from "@/lib/server/errors";
import { createGiftLink } from "@/lib/server/gifts";
import { body, json, rateLimit, route } from "@/lib/server/http";
import { deleteContent, processRefunds, setVisibility, startRenewal, submitRevision } from "@/lib/server/reservations";
import { contentSchema } from "@/lib/validation";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("visibility"), visibility: z.enum(["public", "unlisted", "private"]) }), z.object({ action: z.literal("revise"), content: contentSchema }),
  z.object({ action: z.literal("delete_content") }), z.object({ action: z.literal("renew") }), z.object({ action: z.literal("gift_link") }), z.object({ action: z.literal("refund") })]);
/** Self-service refund: allowed until a story has been published for the first time. */
async function refundUnpublished(userId: string, id: string) {
  await tx(async (db) => {
    const [r] = await db.query(`select id, state from reservations where id = $1 and user_id = $2 for update`, [id, userId]); if (!r) throw notFound("That reservation");
    const [live] = await db.query(`select 1 from moment_versions where reservation_id = $1 and reviewed_at is not null and moderation_status in ('approved','superseded','removed')`, [id]);
    if (live || r.state !== "PAID_PENDING_REVIEW") throw new AppError(409, "published", "This story has already been published. Please contact us about a refund.");
    const [g] = await db.query(`select 1 from gifts where reservation_id = $1 and redemption_status = 'redeemed'`, [id]); if (g) throw new AppError(409, "gift", "A gift can only be refunded to the person who paid for it.");
    const [o] = await db.query(`update orders set payment_status = 'refund_pending', refund_reason = 'Requested before publication', refund_requested_at = null where reservation_id = $1 and user_id = $2 and kind = 'purchase' and payment_status = 'paid' returning id`, [id, userId]); if (!o) throw new AppError(409, "refund", "There is no payment to refund.");
  });
  await processRefunds();
}
export const POST = route<{ id: string }>(async (req, { id }) => {
  const u = await requireUser(); if (!z.uuid().safeParse(id).success) throw notFound("That reservation"); await rateLimit("manage", u.id, 120, 3600); const p = await body(req, schema);
  switch (p.action) {
    case "visibility": await setVisibility(u.id, id, p.visibility); break; case "revise": await submitRevision(u.id, id, p.content, await anonOwner()); break; case "delete_content": await deleteContent(u.id, id); break;
    case "renew": return json(await startRenewal(u.id, u.email, id)); case "gift_link": return json(await createGiftLink(u.id, id)); case "refund": await refundUnpublished(u.id, id); break;
  }
  return json({ ok: true });
});
