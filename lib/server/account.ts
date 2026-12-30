import "./server-only";
import { asUser, sql, tx } from "./db";
import { removeFiles, scrubReservation } from "./reservations";
import { toMoment } from "./moments";

export interface DashboardItem {
  id: string; second: number; state: string; startAt: string | null; endAt: string | null; visibility: string; price: number; currency: string; isGift: boolean;
  gift: { status: string; mine: boolean; recipient: string } | null; approved: ReturnType<typeof toMoment> | null;
  latest: (ReturnType<typeof toMoment> & { status: string; reason: string | null }) | null; orderId: string | null;
  views: number; visitors: number; clicks: number; shares: number; demo: boolean;
}
export async function myReservations(userId: string): Promise<DashboardItem[]> {
  const rows = await asUser(userId, async (db) => {
    const res = await db.query(`select r.*, g.redemption_status, g.sender_id, g.recipient_name from reservations r left join gifts g on g.reservation_id = r.id
      where (r.state in ('PAID_PENDING_REVIEW','ACTIVE','EXPIRED','REFUNDED') or (r.state = 'HELD' and r.hold_expires_at > now()) or r.state = 'PAYMENT_PENDING') order by r.created_at desc limit 200`);
    const versions = await db.query(`select v.*, m.alt_text, m.width as image_width, m.height as image_height from moment_versions v left join media_assets m on m.id = v.image_asset_id order by v.created_at desc`);
    const orders = await db.query(`select id, reservation_id from orders where payment_status in ('paid','partially_refunded','refunded','refund_pending') order by created_at desc`);
    return { res, versions, orders };
  });
  const stats = await sql(`select reservation_id, event_type, count(*)::int n, count(distinct anonymous_session_reference)::int u from analytics_events where reservation_id = any($1::uuid[]) group by 1,2`, [rows.res.map((r) => r.id)]);
  return rows.res.map((r) => {
    const vs = rows.versions.filter((v) => v.reservation_id === r.id).map((v): any => ({ ...v, version_id: v.id, second_of_day: r.second_of_day, start_at: r.start_at ?? r.created_at, end_at: r.end_at ?? r.created_at, is_demo: r.is_demo }));
    const ap = vs.find((v) => v.moderation_status === "approved"), latest = vs.find((v) => v.moderation_status !== "removed" || v.moderation_reason);
    const stat = (types: string[], k: "n" | "u" = "n") => stats.filter((s) => s.reservation_id === r.id && types.includes(s.event_type)).reduce((a, s) => a + s[k], 0);
    return {
      id: r.id, second: r.second_of_day, state: r.state, startAt: r.start_at && new Date(r.start_at).toISOString(), endAt: r.end_at && new Date(r.end_at).toISOString(),
      visibility: r.visibility, price: r.price_minor, currency: r.currency, isGift: r.is_gift, demo: r.is_demo,
      gift: r.redemption_status ? { status: r.redemption_status, mine: r.sender_id === userId, recipient: r.recipient_name } : null,
      approved: ap ? toMoment(ap) : null, latest: latest ? { ...toMoment(latest), status: latest.moderation_status, reason: latest.moderation_reason } : null,
      orderId: rows.orders.find((o) => o.reservation_id === r.id)?.id ?? null,
      views: stat(["story_view"]), visitors: stat(["story_view"], "u"), clicks: stat(["website_click"]), shares: stat(["card_download", "video_download", "share", "copy_link"]),
    };
  });
}
export const myOrders = (userId: string) => asUser(userId, (db) => db.query(
  `select o.*, coalesce(r.second_of_day, -1) as second_of_day from orders o left join reservations r on r.id = o.reservation_id where o.payment_status not in ('created') order by o.created_at desc limit 200`));

export async function exportData(userId: string) {
  return asUser(userId, async (db) => ({
    exportedAt: new Date().toISOString(),
    profile: (await db.query(`select email, display_name, timezone, preferred_time_format, notify_renewal, notify_product, created_at from profiles`))[0],
    reservations: await db.query(`select second_of_day, state, start_at, end_at, visibility, price_minor, currency, created_at from reservations`),
    stories: await db.query(`select reservation_id, display_name, headline, message, category, external_url, location, dedication, moderation_status, created_at from moment_versions`),
    orders: await db.query(`select id, kind, amount_minor, tax_minor, refunded_minor, currency, payment_status, created_at from orders`),
    gifts: await db.query(`select sender_name, recipient_name, private_message, redemption_status, created_at from gifts`),
  }));
}
/** Releases every second, erases words and images, and anonymises the profile. Payment records stay for accounting, without an email. */
export async function deleteAccount(userId: string) {
  const files = await tx(async (db) => {
    const rs = await db.query<{ id: string; state: string }>(`select id, state from reservations where user_id = $1 for update`, [userId]);
    const paths: string[] = [];
    for (const r of rs) {
      paths.push(...(await scrubReservation(db, r.id)));
      if (["HELD", "ACTIVE", "PAID_PENDING_REVIEW"].includes(r.state)) await db.query(`update reservations set state = 'CANCELLED', close_reason = 'account_deleted' where id = $1`, [r.id]);
    }
    await db.query(`update gifts set sender_name = '', recipient_name = '', private_message = '' where sender_id = $1 and redemption_status <> 'redeemed'`, [userId]);
    const loose = await db.query<{ storage_path: string }>(`update media_assets set processing_status = 'deleted' where user_id = $1 and processing_status <> 'deleted' returning storage_path`, [userId]);
    paths.push(...loose.map((l) => l.storage_path));
    const [p] = await db.query<{ email: string }>(`select email from profiles where id = $1`, [userId]);
    await db.query(`delete from login_tokens where lower(email) = lower($1)`, [p.email]);
    await db.query(`delete from notification_jobs where lower(recipient) = lower($1)`, [p.email]);
    await db.query(`delete from sessions where user_id = $1`, [userId]);
    await db.query(`update profiles set email = 'deleted+' || id || '@invalid', display_name = '', role = 'member', notify_renewal = false, notify_product = false where id = $1`, [userId]);
    return paths;
  });
  await removeFiles(files);
}
