import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Success, type OrderView } from "@/components/success";
import { pageUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { videoAvailable } from "@/lib/server/videos";
export const metadata: Metadata = { title: "Your second", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams; if (!z.uuid().safeParse(order).success) notFound(); const u = await pageUser(`/success?order=${order}`);
  const [o] = await sql(`select o.id, o.kind, o.payment_status, o.refund_reason, r.id as rid, r.second_of_day, r.state, r.start_at, r.end_at, r.is_gift, v.headline, v.message, v.display_name, v.image_asset_id, v.moderation_status from orders o join reservations r on r.id = o.reservation_id left join lateral (select * from moment_versions v where v.reservation_id = r.id order by created_at desc limit 1) v on true where o.id = $1 and o.user_id = $2`, [order, u.id]);
  if (!o) notFound(); const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
  const view: OrderView = { id: o.id, kind: o.kind, status: o.payment_status, reason: o.refund_reason, reservationId: o.rid, second: o.second_of_day, state: o.state, startAt: iso(o.start_at), endAt: iso(o.end_at), isGift: o.is_gift, headline: o.headline, message: o.message, name: o.display_name, imageId: o.image_asset_id, published: o.moderation_status === "approved", referral: u.referral_code };
  return <Success initial={view} video={videoAvailable()} />;
}
