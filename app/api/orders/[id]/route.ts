import { after } from "next/server";
import { requireUser } from "@/lib/server/auth";
import { anonymousRef, track } from "@/lib/server/analytics";
import { sql } from "@/lib/server/db";
import { notFound } from "@/lib/server/errors";
import { json, route } from "@/lib/server/http";
import { z } from "zod";
const seen = new Set<string>();
/** Truth comes from the webhook-updated row. The redirect that brought the visitor here proves nothing. */
export const GET = route<{ id: string }>(async (req, { id }) => {
  const u = await requireUser(); if (!z.uuid().safeParse(id).success) throw notFound("That order");
  const [o] = await sql(`select o.id, o.kind, o.payment_status, o.refund_reason, r.id as reservation_id, r.second_of_day, r.state, r.start_at, r.end_at, r.is_gift, v.headline, v.message, v.display_name, v.image_asset_id, v.moderation_status
    from orders o join reservations r on r.id = o.reservation_id left join lateral (select * from moment_versions v where v.reservation_id = r.id order by created_at desc limit 1) v on true where o.id = $1 and o.user_id = $2`, [id, u.id]);
  if (!o) throw notFound("That order");
  if (o.payment_status === "paid" && !seen.has(id)) { seen.add(id); if (seen.size > 5000) seen.clear(); after(() => track(anonymousRef(req), [{ type: "payment_succeeded" }]).catch(() => {})); }
  return json({ id: o.id, kind: o.kind, status: o.payment_status, reason: o.refund_reason, reservationId: o.reservation_id, second: o.second_of_day, state: o.state, startAt: o.start_at, endAt: o.end_at, isGift: o.is_gift, headline: o.headline, message: o.message, name: o.display_name, imageId: o.image_asset_id, published: o.moderation_status === "approved", referral: u.referral_code });
});
