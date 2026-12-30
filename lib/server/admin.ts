import "./server-only";
import { commerce } from "@/config/site";
import { addYears } from "@/lib/time";
import { tierOf } from "@/lib/pricing";
import { sql, tx, type Db } from "./db";
import { AppError, notFound } from "./errors";
import { enqueue } from "./notifications";
import type { User } from "./auth";

export const moderationReasons = {
  illegal: "Illegal content", harassment: "Harassment", impersonation: "Impersonation", sexual: "Explicit sexual content",
  personal_info: "Exposes personal information", fraud: "Fraudulent promotion", dangerous_link: "Dangerous external link",
  copyright: "Copyright complaint", spam: "Spam",
} as const;
export type ModerationReason = keyof typeof moderationReasons;

/** Optional automated assistance. Returns hints for a human; it can never approve or reject by itself. */
export interface ModerationAdapter { name: string; review(c: { headline: string; message: string; url: string | null }): Promise<{ flags: ModerationReason[]; note?: string }> }
/** Built in, no AI and no network: flags a few obvious patterns for the reviewer. */
export const ruleAdapter: ModerationAdapter = {
  name: "rules",
  async review({ headline, message, url }) {
    const t = `${headline} ${message}`, flags = new Set<ModerationReason>();
    if (/\b[\w.+-]+@[\w-]+\.\w{2,}\b/.test(t) || /(?:\+?\d[\s().-]?){9,}/.test(t)) flags.add("personal_info");
    if (/guaranteed|double your|crypto|casino|free money|act now/i.test(t)) flags.add("fraud");
    if (url && (/^http:/.test(url) || /(bit\.ly|tinyurl|t\.co|goo\.gl|xn--)/i.test(url))) flags.add("dangerous_link");
    if (/(.)\1{7,}/.test(t) || (t.match(/https?:/g)?.length ?? 0) > 1) flags.add("spam");
    return { flags: [...flags] };
  },
};

export async function audit(db: Db, adminId: string, action: string, type: string, id: string, detail?: string) {
  await db.query(`insert into admin_audit_logs (admin_id, action, target_type, target_id, detail) values ($1,$2,$3,$4,$5)`, [adminId, action, type, id, detail ?? null]);
}

export type Decision = "approve" | "reject" | "request_changes" | "remove";
export async function moderate(admin: User, versionId: string, decision: Decision, category: ModerationReason | null, note: string) {
  if (decision !== "approve" && !category && !note) throw new AppError(422, "reason", "Record a reason for this decision.", { note: "A reason is needed." });
  await tx(async (db) => {
    const [v] = await db.query(`select * from moment_versions where id = $1 for update`, [versionId]);
    if (!v) throw notFound("That story");
    const [r] = await db.query(`select r.*, p.email from reservations r join profiles p on p.id = r.user_id where r.id = $1 for update of r`, [v.reservation_id]);
    if (r.state !== "ACTIVE" && r.state !== "PAID_PENDING_REVIEW") throw new AppError(409, "closed", "This reservation is no longer active.");
    const reason = [category && moderationReasons[category], note].filter(Boolean).join(". ") || null;
    const set = (status: string) => db.query(`update moment_versions set moderation_status = $2, moderation_reason = $3, moderation_category = $4, reviewed_at = now() where id = $1`, [versionId, status, reason, category]);
    if (decision === "approve") {
      if (v.moderation_status !== "pending") throw new AppError(409, "state", "This version is not waiting for review.");
      const [leaving] = await db.query(`select 1 from orders where reservation_id = $1 and kind = 'purchase' and payment_status = 'refund_pending'`, [r.id]);
      if (leaving) throw new AppError(409, "refunding", "This reservation is being refunded, so its story can no longer be published.");
      const [before] = await db.query(`select 1 from moment_versions where reservation_id = $1 and id <> $2 and moderation_status in ('approved','superseded','removed') and reviewed_at is not null limit 1`, [r.id, versionId]);
      await db.query(`update moment_versions set moderation_status = 'superseded' where reservation_id = $1 and moderation_status = 'approved'`, [r.id]);
      await set("approved");
      // The paid year starts on first approval, so review time is never taken from the customer.
      const now = new Date(), end = before ? new Date(r.end_at) : addYears(now, commerce.termYears);
      await db.query(`update reservations set state = 'ACTIVE', start_at = $2, end_at = $3 where id = $1`, [r.id, before ? r.start_at : now, end]);
      await enqueue(db, "approved", r.email, r.id, { second: r.second_of_day, headline: v.headline, endAt: end.toISOString() }, `approved:${versionId}`);
    } else if (decision === "remove") {
      if (v.moderation_status !== "approved") throw new AppError(409, "state", "Only a published story can be removed.");
      await set("removed");
      await db.query(`update reservations set state = 'PAID_PENDING_REVIEW' where id = $1 and state = 'ACTIVE'`, [r.id]);
      await enqueue(db, "rejected", r.email, r.id, { second: r.second_of_day, reason: reason ?? undefined }, `removed:${versionId}`);
    } else {
      if (v.moderation_status !== "pending") throw new AppError(409, "state", "This version is not waiting for review.");
      await set(decision === "reject" ? "rejected" : "changes_requested");
      await enqueue(db, decision === "reject" ? "rejected" : "changes_requested", r.email, r.id, { second: r.second_of_day, reason: reason ?? undefined }, `${decision}:${versionId}`);
    }
    await audit(db, admin.id, `moment.${decision}`, "moment_version", versionId, reason ?? undefined);
  });
}
export async function resolveReport(admin: User, id: string, status: "upheld" | "dismissed", note: string) {
  const [r] = await sql(`update reports set status = $2, resolution = $3, resolved_at = now() where id = $1 and status = 'open' returning moment_id, reason`, [id, status, note]);
  if (!r) throw notFound("That open report");
  await audit({ query: sql as any }, admin.id, `report.${status}`, "report", id, note);
  if (status === "upheld") {
    const [v] = await sql(`select moderation_status from moment_versions where id = $1`, [r.moment_id]);
    if (v?.moderation_status === "approved") await moderate(admin, r.moment_id, "remove", r.reason, note);
  }
}
export async function setSlot(admin: User, second: number, override: number | null, status: "open" | "blocked") {
  await tx(async (db) => {
    await db.query(`insert into time_slots (second_of_day, pricing_tier, price_override, administrative_status) values ($1,$2,$3,$4)
      on conflict (second_of_day) do update set price_override = excluded.price_override, administrative_status = excluded.administrative_status, updated_at = now()`, [second, tierOf(second), override, status]);
    await audit(db, admin.id, "slot.update", "time_slot", String(second), `price=${override ?? "tier"} status=${status}`);
  });
}

export async function overview() {
  const [r] = await sql(`select
    (select count(*)::int from reservations where state = 'ACTIVE') as active,
    (select count(*)::int from reservations where state in ('HELD','PAYMENT_PENDING')) as held,
    (select count(*)::int from moment_versions v join reservations r on r.id = v.reservation_id where v.moderation_status = 'pending' and r.state in ('PAID_PENDING_REVIEW','ACTIVE')) as pending,
    (select count(*)::int from reports where status = 'open') as reports,
    (select count(*)::int from orders where payment_status in ('paid','partially_refunded')) as paid,
    (select coalesce(sum(amount_minor),0)::int from orders where payment_status in ('paid','refund_pending','partially_refunded','refunded')) as gross,
    (select coalesce(sum(refunded_minor),0)::int from orders) as refunded,
    (select count(*)::int from orders where payment_status = 'refund_pending') as refunds_open,
    (select count(*)::int from reservations where state = 'ACTIVE' and end_at < now() + interval '30 days') as expiring,
    (select count(*)::int from profiles where created_at > now() - interval '30 days') as customers,
    (select count(*)::int from analytics_events where event_type in ('share','card_download','copy_link','video_download') and occurred_at > now() - interval '30 days') as shares,
    (select count(distinct anonymous_session_reference)::int from analytics_events where occurred_at > now() - interval '30 days') as visitors,
    (select count(*)::int from analytics_events where event_type = 'page_view' and occurred_at > now() - interval '30 days') as page_views,
    (select count(*)::int from notification_jobs where status = 'failed') as failed_mail,
    (select count(*)::int from payment_events where processing_status = 'failed') as failed_events`);
  return r;
}
export const funnelSteps = [
  ["page_view", "Visited"], ["clock_interaction", "Touched the clock"], ["second_selected", "Chose an open second"], ["claim_started", "Started a claim"],
  ["preview_completed", "Finished the preview"], ["checkout_started", "Opened payment"], ["payment_succeeded", "Paid"],
] as const;
export async function funnel() {
  const rows = await sql<{ event_type: string; n: number }>(`select event_type, count(distinct anonymous_session_reference)::int as n from analytics_events where occurred_at > now() - interval '30 days' group by 1`);
  const by = new Map(rows.map((r) => [r.event_type, r.n]));
  return funnelSteps.map(([k, label]) => ({ label, n: by.get(k) ?? 0 }));
}
export const sources = () => sql<{ source: string; n: number }>(`select source, count(distinct anonymous_session_reference)::int as n from analytics_events where source is not null and occurred_at > now() - interval '30 days' group by 1 order by 2 desc limit 8`);
