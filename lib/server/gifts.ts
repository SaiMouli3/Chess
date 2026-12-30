import "./server-only";
import { commerce, site } from "@/config/site";
import { sql, tx } from "./db";
import { digest, newToken } from "./crypto";
import { AppError, notFound } from "./errors";
import { enqueue } from "./notifications";

/** Creates a fresh single-use link and silently disables any earlier one. Only a digest is stored. */
export async function createGiftLink(userId: string, reservationId: string) {
  const token = newToken();
  const [g] = await sql<{ expires_at: Date }>(
    `update gifts g set redemption_token_digest = $3, redemption_status = 'sent', expires_at = now() + make_interval(days => $4) from reservations r
     where g.reservation_id = r.id and r.id = $1 and g.sender_id = $2 and g.redemption_status <> 'redeemed' and r.state in ('PAID_PENDING_REVIEW','ACTIVE') returning g.expires_at`,
    [reservationId, userId, digest(token), commerce.giftLinkDays]);
  if (!g) throw new AppError(409, "gift", "This gift has already been accepted, or its payment has not been confirmed yet.");
  return { url: `${site.url}/gift/${token}`, expiresAt: new Date(g.expires_at).toISOString() };
}
export interface GiftView { second: number; senderName: string; recipientName: string; message: string; status: "open" | "redeemed" | "expired"; endAt: string; headline: string | null }
export async function readGift(token: string): Promise<GiftView | null> {
  const [g] = await sql(`select g.*, r.second_of_day, r.end_at, r.state,
      (select headline from moment_versions v where v.reservation_id = r.id and v.moderation_status in ('approved','pending') order by created_at desc limit 1) as headline
    from gifts g join reservations r on r.id = g.reservation_id where g.redemption_token_digest = $1 and r.state in ('PAID_PENDING_REVIEW','ACTIVE')`, [digest(token)]);
  if (!g) return null;
  const status = g.redemption_status === "redeemed" ? "redeemed" : +new Date(g.expires_at) <= Date.now() ? "expired" : "open";
  // Once used, the link stops revealing anything private.
  const open = status === "open";
  return { second: g.second_of_day, senderName: open ? g.sender_name : "", recipientName: open ? g.recipient_name : "", message: open ? g.private_message : "", headline: open ? g.headline : null, status, endAt: new Date(g.end_at).toISOString() };
}
export async function redeemGift(token: string, user: { id: string; email: string }, makePublic: boolean) {
  return tx(async (db) => {
    const [g] = await db.query(`update gifts set redemption_status = 'redeemed', redeemed_at = now(), redeemed_by = $2
      where redemption_token_digest = $1 and redemption_status = 'sent' and expires_at > now() returning *`, [digest(token), user.id]);
    if (!g) throw new AppError(409, "gift_used", "This gift has already been accepted, or its link has expired.");
    const [r] = await db.query(`update reservations set user_id = $2, visibility = $3 where id = $1 and state in ('PAID_PENDING_REVIEW','ACTIVE') returning id, second_of_day`, [g.reservation_id, user.id, makePublic ? "public" : "private"]);
    if (!r) throw notFound("That gift");
    await db.query(`update media_assets set user_id = $2 where id in (select image_asset_id from moment_versions where reservation_id = $1)`, [r.id, user.id]);
    await enqueue(db, "gift_redeemed", user.email, r.id, { second: r.second_of_day }, `gift-redeemed:${g.id}`);
    const [s] = await db.query(`select email from profiles where id = $1`, [g.sender_id]);
    if (s && s.email !== user.email) await enqueue(db, "gift_opened", s.email, r.id, { second: r.second_of_day }, `gift-opened:${g.id}`);
    return { second: r.second_of_day as number };
  });
}
