import "./server-only";
import { commerce, site } from "@/config/site";
import { quote, type Quote } from "@/lib/pricing";
import { addYears, formatSecond } from "@/lib/time";
import type { Content } from "@/lib/validation";
import { asUser, sql, tx, type Db } from "./db";
import { simulationsAllowed } from "./env";
import { AppError, notFound } from "./errors";
import { enqueue } from "./notifications";
import { payments } from "./payments";
import type { PaymentEvent } from "./payments/types";

export const TERMS_VERSION = "2026-12-draft";
interface Res { id: string; second_of_day: number; user_id: string; state: string; start_at: Date | null; end_at: Date | null; hold_expires_at: Date | null; price_minor: number; currency: string; is_gift: boolean; visibility: string }
interface Order { id: string; reservation_id: string; user_id: string; kind: "purchase" | "renewal"; amount_minor: number; refunded_minor: number; currency: string; payment_status: string; provider: string; provider_checkout_id: string | null; provider_payment_id: string | null; checkout_url: string | null }

export async function priceOf(second: number, kind: "purchase" | "renewal" = "purchase"): Promise<Quote & { blocked: boolean }> {
  const [s] = await sql<{ price_override: number | null; administrative_status: string }>(`select price_override, administrative_status from time_slots where second_of_day = $1`, [second]);
  return { ...quote(second, s?.price_override, kind), blocked: s?.administrative_status === "blocked" };
}

// ---------------------------------------------------------------- hold

export async function hold(userId: string, second: number) {
  const price = await priceOf(second);
  const [r] = await sql<{ reservation_id: string; expires_at: Date; outcome: string }>(
    `select * from acquire_hold($1,$2,$3,$4,$5,$6,$7)`,
    [second, userId, price.amount, price.currency, commerce.holdMinutes, commerce.maxActiveHoldsPerUser, simulationsAllowed()]);
  switch (r.outcome) {
    case "created": case "existing": {
      const [row] = await sql<Res>(`select * from reservations where id = $1`, [r.reservation_id]);
      return { reservationId: row.id, state: row.state, expiresAt: new Date(row.hold_expires_at!).toISOString(), amount: row.price_minor, currency: row.currency, tier: price.tier };
    }
    case "held": throw new AppError(409, "held", "Someone is completing a reservation for this second right now. It may open again in a few minutes.");
    case "too_many": throw new AppError(429, "too_many_holds", `You can hold ${commerce.maxActiveHoldsPerUser} seconds at a time. Finish or release one first.`);
    case "blocked": throw new AppError(409, "blocked", "This second is not available.");
    default: throw new AppError(409, "reserved", "This moment already has a story.");
  }
}
export async function releaseHold(userId: string, second: number) {
  await sql(`update reservations set state = 'CANCELLED', close_reason = 'released' where second_of_day = $1 and user_id = $2 and state = 'HELD'`, [second, userId]);
}

// ---------------------------------------------------------------- checkout

export interface GiftInput { senderName: string; recipientName: string; privateMessage: string }
export async function insertVersion(db: Db, reservationId: string, c: Content, status: "draft" | "pending") {
  const [v] = await db.query<{ id: string }>(
    `insert into moment_versions (reservation_id, display_name, headline, message, category, image_asset_id, external_url, location, dedication, moderation_status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [reservationId, c.displayName, c.headline, c.message, c.category, c.imageAssetId ?? null, c.externalUrl, c.location || null, c.dedication || null, status]);
  return v.id;
}
/** The upload must belong to this visitor (by account or by their signed anonymous cookie). */
export async function claimAsset(db: Db, assetId: string | null | undefined, userId: string, anon: string | null, alt: string) {
  if (!assetId) return;
  const [a] = await db.query(
    `update media_assets set user_id = $2, alt_text = $4 where id = $1 and processing_status = 'ready'
       and (user_id = $2 or (user_id is null and anon_owner is not null and anon_owner = $3)) returning id`, [assetId, userId, anon, alt]);
  if (!a) throw new AppError(422, "asset", "Your photograph has expired. Please add it again.", { "content.imageAssetId": "Please add your photograph again." });
}

export async function startCheckout(p: { userId: string; email: string; anon: string | null; second: number; content: Content; gift?: GiftInput | null; expectedAmount: number; referral?: string | null }) {
  const h = await hold(p.userId, p.second);
  if (h.amount !== p.expectedAmount) throw new AppError(409, "price_changed", "The price of this second has changed. Please review it before paying.");
  const prepared = await tx(async (db) => {
    const [r] = await db.query<Res>(`select * from reservations where id = $1 for update`, [h.reservationId]);
    await claimAsset(db, p.content.imageAssetId, p.userId, p.anon, p.content.altText);
    await db.query(`delete from moment_versions where reservation_id = $1 and moderation_status = 'draft'`, [r.id]);
    await insertVersion(db, r.id, p.content, "draft");
    await db.query(`delete from gifts where reservation_id = $1`, [r.id]);
    if (p.gift) await db.query(`insert into gifts (reservation_id, sender_id, sender_name, recipient_name, private_message) values ($1,$2,$3,$4,$5)`,
      [r.id, p.userId, p.gift.senderName, p.gift.recipientName, p.gift.privateMessage]);
    // A gift stays private until the recipient accepts it.
    await db.query(`update reservations set is_gift = $2, visibility = $3 where id = $1`, [r.id, !!p.gift, p.gift ? "private" : "public"]);

    // Refreshing during checkout returns to the same payment page instead of creating a second charge.
    const [open] = await db.query<Order>(`select * from orders where reservation_id = $1 and kind = 'purchase' and payment_status = 'pending' and checkout_url is not null order by created_at desc limit 1`, [r.id]);
    if (r.state === "PAYMENT_PENDING" && open) return { url: open.checkout_url!, order: open };
    const [order] = await db.query<Order>(
      `insert into orders (reservation_id, user_id, amount_minor, currency, provider, terms_version, referral_code, is_demo) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [r.id, p.userId, r.price_minor, r.currency, payments().name, TERMS_VERSION, p.referral ?? null, simulationsAllowed()]);
    if (r.state === "HELD") await db.query(`update reservations set state = 'PAYMENT_PENDING', hold_expires_at = now() + make_interval(mins => $2) where id = $1`,
      [r.id, commerce.checkoutMinutes + commerce.settleGraceMinutes]);
    return { order };
  });
  if ("url" in prepared && prepared.url) return { orderId: prepared.order.id, url: prepared.url };
  return openSession(prepared.order, p.email, p.second);
}

async function openSession(order: Order, email: string, second: number) {
  try {
    const s = await payments().createCheckout({
      orderId: order.id, amount: order.amount_minor, currency: order.currency, email, expiresInMinutes: commerce.checkoutMinutes,
      description: `${formatSecond(second)} UTC, one year`, returnUrl: `${site.url}/success?order=${order.id}`,
    });
    await sql(`update orders set provider_checkout_id = $2, checkout_url = $3, payment_status = 'pending' where id = $1 and payment_status = 'created'`, [order.id, s.checkoutId, s.url]);
    return { orderId: order.id, url: s.url };
  } catch (e) {
    console.error("[checkout]", (e as Error).message);
    await tx(async (db) => {
      await db.query(`update orders set payment_status = 'failed' where id = $1`, [order.id]);
      if (order.kind === "purchase") await db.query(`update reservations set state = 'HELD', hold_expires_at = now() + make_interval(mins => $2) where id = $1 and state = 'PAYMENT_PENDING'`, [order.reservation_id, commerce.holdMinutes]);
    });
    throw new AppError(502, "provider", "The payment page is not responding. Your second is still held. Please try again in a moment.");
  }
}

// ---------------------------------------------------------------- renewal

export async function startRenewal(userId: string, email: string, reservationId: string) {
  const { order, second } = await tx(async (db) => {
    const [r] = await db.query<Res>(`select * from reservations where id = $1 and user_id = $2 for update`, [reservationId, userId]);
    if (!r) throw notFound("That reservation");
    if (r.state !== "ACTIVE" || +new Date(r.end_at!) <= Date.now()) throw new AppError(409, "not_renewable", "Only an active reservation can be renewed.");
    if (+new Date(r.end_at!) - Date.now() > commerce.renewalWindowDays * 86_400_000)
      throw new AppError(409, "too_early", `Renewal opens ${commerce.renewalWindowDays} days before your reservation ends.`);
    const [open] = await db.query<Order>(`select * from orders where reservation_id = $1 and kind = 'renewal' and payment_status = 'pending' and created_at > now() - make_interval(mins => $2) limit 1`, [r.id, commerce.checkoutMinutes]);
    if (open) return { order: open, second: r.second_of_day };
    const [s] = await db.query<{ price_override: number | null }>(`select price_override from time_slots where second_of_day = $1`, [r.second_of_day]);
    const q = quote(r.second_of_day, s?.price_override, "renewal");
    const [o] = await db.query<Order>(`insert into orders (reservation_id, user_id, kind, amount_minor, currency, provider, terms_version, is_demo) values ($1,$2,'renewal',$3,$4,$5,$6,$7) returning *`,
      [r.id, userId, q.amount, q.currency, payments().name, TERMS_VERSION, simulationsAllowed()]);
    return { order: o, second: r.second_of_day };
  });
  return order.checkout_url ? { orderId: order.id, url: order.checkout_url } : openSession(order, email, second);
}

// ---------------------------------------------------------------- payment events

/** Same advisory key as acquire_hold, so allocation decisions for one second never interleave. */
async function slotIsFree(db: Db, second: number, exceptId: string) {
  await db.query(`select pg_advisory_xact_lock(2, $1)`, [second]);
  const [x] = await db.query(`select 1 from reservations where second_of_day = $1 and id <> $2 and state in ('HELD','PAYMENT_PENDING','PAID_PENDING_REVIEW','ACTIVE')`, [second, exceptId]);
  return !x;
}
async function queueRefund(db: Db, orderId: string, reason: string) {
  await db.query(`update orders set payment_status = 'refund_pending', refund_reason = $2, refund_requested_at = null where id = $1`, [orderId, reason]);
}

/**
 * Idempotent and order-independent. The unique (provider, provider_event_id) row and the state change commit
 * together, so a duplicate delivery is a no-op and a crash halfway through is retried cleanly.
 */
export async function processPaymentEvent(provider: string, ev: PaymentEvent): Promise<"processed" | "duplicate" | "ignored"> {
  try {
    return await tx(async (db) => {
      await db.query(`insert into payment_events (provider, provider_event_id, event_type) values ($1,$2,$3) on conflict do nothing`, [provider, ev.id, ev.type]);
      const [row] = await db.query<{ id: string; processing_status: string }>(`select id, processing_status from payment_events where provider = $1 and provider_event_id = $2 for update`, [provider, ev.id]);
      if (row.processing_status === "processed" || row.processing_status === "ignored") return "duplicate";
      const [o] = ev.type === "ignored" ? [] : await db.query<Order>(
        `select * from orders where provider = $1 and (id::text = $2 or provider_checkout_id = $3 or provider_payment_id = $4) order by (id::text = $2) desc nulls last limit 1 for update`,
        [provider, ev.orderId ?? null, ev.checkoutId ?? null, ev.paymentId ?? null]);
      if (o) await applyEvent(db, o, ev);
      const status = o ? "processed" : "ignored";
      await db.query(`update payment_events set processing_status = $2, order_id = $3, processed_at = now(), error = null where id = $1`, [row.id, status, o?.id ?? null]);
      return status;
    });
  } catch (e) {
    await sql(`insert into payment_events (provider, provider_event_id, event_type, processing_status, error) values ($1,$2,$3,'failed',$4)
      on conflict (provider, provider_event_id) do update set processing_status = 'failed', error = excluded.error where payment_events.processing_status in ('received','failed')`,
      [provider, ev.id, ev.type, (e as Error).message.slice(0, 300)]);
    throw e;
  }
}

async function applyEvent(db: Db, o: Order, ev: PaymentEvent) {
  const [r] = await db.query<Res>(`select * from reservations where id = $1 for update`, [o.reservation_id]);
  const [u] = await db.query<{ email: string }>(`select email from profiles where id = $1`, [o.user_id]);

  if (ev.type === "payment.succeeded") {
    if (["paid", "refund_pending", "partially_refunded", "refunded"].includes(o.payment_status)) return;
    if (ev.currency && ev.currency !== o.currency) throw new Error(`Currency mismatch on order ${o.id}`);
    if (ev.amount !== undefined && ev.amount < o.amount_minor) throw new Error(`Underpaid order ${o.id}`);
    await db.query(`update orders set payment_status = 'paid', paid_at = now(), provider_payment_id = $2, tax_minor = $3 where id = $1`, [o.id, ev.paymentId ?? null, ev.tax ?? 0]);
    await enqueue(db, "receipt", u.email, r.id, { second: r.second_of_day, amount: ev.amount ?? o.amount_minor, tax: ev.tax, currency: o.currency, orderId: o.id, kind: o.kind }, `receipt:${o.id}`);
    return o.kind === "renewal" ? settleRenewal(db, o, r) : settlePurchase(db, o, r, u.email);
  }
  if (ev.type === "payment.failed" || ev.type === "payment.cancelled") {
    // Ignored when a success for the same order has already arrived.
    if (o.payment_status !== "created" && o.payment_status !== "pending") return;
    await db.query(`update orders set payment_status = $2 where id = $1`, [o.id, ev.type === "payment.failed" ? "failed" : "cancelled"]);
    if (o.kind === "purchase" && r.state === "PAYMENT_PENDING")
      await db.query(`update reservations set state = 'HELD', hold_expires_at = now() + make_interval(mins => $2) where id = $1`, [r.id, commerce.holdMinutes]);
    return;
  }
  if (ev.type === "refund.failed") {
    if (o.payment_status === "refund_pending") await db.query(`update orders set payment_status = 'paid', refund_reason = 'Provider refused the refund. Needs manual attention.' where id = $1`, [o.id]);
    return;
  }
  if (ev.type === "refund.succeeded") {
    const total = Math.min(o.amount_minor, o.refunded_minor + (ev.amount ?? o.amount_minor));
    const full = total >= o.amount_minor;
    await db.query(`update orders set refunded_minor = $2, payment_status = $3 where id = $1`, [o.id, total, full ? "refunded" : "partially_refunded"]);
    await enqueue(db, "refund", u.email, r.id, { second: r.second_of_day, amount: total - o.refunded_minor, currency: o.currency }, `refund:${ev.id}`);
    if (!full) return; // A partial refund never changes who holds the second.
    if (o.kind === "renewal") {
      if (r.state === "ACTIVE") await db.query(`update reservations set end_at = greatest(start_at + interval '1 second', end_at - make_interval(years => $2)) where id = $1`, [r.id, commerce.termYears]);
      return;
    }
    // Leave the reservation alone if a different paid order is what holds it (duplicate-payment refund).
    const [other] = await db.query(`select 1 from orders where reservation_id = $1 and id <> $2 and kind = 'purchase' and payment_status in ('paid','partially_refunded')`, [r.id, o.id]);
    if (!other && ["PAID_PENDING_REVIEW", "ACTIVE", "EXPIRED", "CANCELLED"].includes(r.state)) {
      await db.query(`update reservations set state = 'REFUNDED', close_reason = 'refunded' where id = $1`, [r.id]);
      await db.query(`update moment_versions set moderation_status = 'removed' where reservation_id = $1 and moderation_status in ('approved','pending','draft')`, [r.id]);
    }
  }
}

async function settlePurchase(db: Db, o: Order, r: Res, email: string) {
  if (r.state === "PAID_PENDING_REVIEW" || r.state === "ACTIVE") return queueRefund(db, o.id, "Duplicate payment for a second you already hold.");
  if (r.state === "REFUNDED" || r.state === "EXPIRED") return queueRefund(db, o.id, "The reservation had already closed.");
  if (r.state === "CANCELLED" && !(await slotIsFree(db, r.second_of_day, r.id)))
    // Late payment, slot already belongs to someone else. Never allocate another second: refund.
    return queueRefund(db, o.id, "Your payment arrived after the hold ended and the second had been taken. You have been refunded in full.");
  if (r.state === "HELD") await db.query(`update reservations set state = 'PAYMENT_PENDING' where id = $1`, [r.id]);
  const start = new Date(), end = addYears(start, commerce.termYears);
  await db.query(`update reservations set state = 'PAID_PENDING_REVIEW', start_at = $2, end_at = $3, hold_expires_at = null, close_reason = null where id = $1`, [r.id, start, end]);
  await db.query(`update moment_versions set moderation_status = 'pending' where id = (select id from moment_versions where reservation_id = $1 and moderation_status = 'draft' order by created_at desc limit 1)`, [r.id]);
  await enqueue(db, "confirmation", email, r.id, { second: r.second_of_day }, `confirm:${r.id}`);
}
async function settleRenewal(db: Db, o: Order, r: Res) {
  if (r.state === "ACTIVE" || r.state === "PAID_PENDING_REVIEW") {
    const from = new Date(Math.max(+new Date(r.end_at!), Date.now()));
    await db.query(`update reservations set end_at = $2 where id = $1`, [r.id, addYears(from, commerce.termYears)]);
  } else if (r.state === "EXPIRED" && (await slotIsFree(db, r.second_of_day, r.id))) {
    await db.query(`update reservations set state = 'ACTIVE', end_at = $2, close_reason = null where id = $1`, [r.id, addYears(new Date(), commerce.termYears)]);
  } else await queueRefund(db, o.id, "Your renewal arrived after the second had been released to someone else.");
}

// ---------------------------------------------------------------- scheduled work

/** Release dead holds. A second with an open payment is only recycled after the provider confirms nothing was paid. */
export async function sweepHolds() {
  await sql(`update reservations set state = 'CANCELLED', close_reason = 'hold_expired' where state = 'HELD' and hold_expires_at <= now()`);
  const stale = await sql<{ id: string }>(`select id from reservations where state = 'PAYMENT_PENDING' and hold_expires_at <= now() limit 50`);
  for (const { id } of stale) {
    const orders = await sql<Order>(`select * from orders where reservation_id = $1 and kind = 'purchase' and payment_status in ('created','pending') order by created_at desc`, [id]);
    let paid = false, unknown = false;
    for (const o of orders) {
      if (!o.provider_checkout_id) continue;
      try {
        const s = await payments().getStatus(o.provider_checkout_id);
        if (s.status === "paid") {
          paid = true;
          await processPaymentEvent(o.provider, { id: `reconcile:${s.paymentId}`, type: "payment.succeeded", orderId: o.id, paymentId: s.paymentId, amount: s.amount, tax: s.tax, currency: s.currency });
        }
      } catch (e) { unknown = true; console.error("[reconcile]", (e as Error).message); }
    }
    if (paid || unknown) continue; // Unknown: stay protected and ask again on the next run.
    await tx(async (db) => {
      const [r] = await db.query(`update reservations set state = 'CANCELLED', close_reason = 'checkout_expired' where id = $1 and state = 'PAYMENT_PENDING' and hold_expires_at <= now() returning id`, [id]);
      if (r) await db.query(`update orders set payment_status = 'expired' where reservation_id = $1 and payment_status in ('created','pending')`, [id]);
    });
  }
  return stale.length;
}

export async function sweepExpired() {
  const rows = await sql<{ id: string; second_of_day: number; email: string; end_at: Date }>(
    `update reservations r set state = 'EXPIRED', close_reason = 'term_ended' from profiles p
     where p.id = r.user_id and r.state in ('ACTIVE','PAID_PENDING_REVIEW') and r.end_at <= now()
       and not exists (select 1 from orders o where o.reservation_id = r.id and o.kind = 'renewal' and o.payment_status = 'pending' and o.created_at > now() - interval '1 hour')
     returning r.id, r.second_of_day, p.email, r.end_at`);
  for (const r of rows) await enqueue({ query: sql as any }, "expired", r.email, r.id, { second: r.second_of_day }, `expired:${r.id}:${new Date(r.end_at).toISOString()}`);
  return rows.length;
}
export const REMINDER_DAYS = [30, 7, 1];
export async function queueRenewalReminders() {
  for (const days of REMINDER_DAYS) {
    // Smallest matching bucket only, so someone who appears late gets one email rather than three.
    const lower = REMINDER_DAYS.find((d) => d < days) ?? 0;
    const rows = await sql<{ id: string; second_of_day: number; email: string; end_at: Date }>(
      `select r.id, r.second_of_day, p.email, r.end_at from reservations r join profiles p on p.id = r.user_id
       where r.state = 'ACTIVE' and p.notify_renewal and r.end_at > now() + make_interval(days => $2) and r.end_at <= now() + make_interval(days => $1)`, [days, lower]);
    for (const r of rows) {
      const endAt = new Date(r.end_at).toISOString();
      await enqueue({ query: sql as any }, "renewal_reminder", r.email, r.id, { second: r.second_of_day, endAt, days }, `renew${days}:${r.id}:${endAt}`);
    }
  }
}
export async function processRefunds() {
  const due = await sql<Order & { refund_reason: string }>(`update orders set refund_requested_at = now() where id in (
      select id from orders where payment_status = 'refund_pending' and refund_requested_at is null and provider_payment_id is not null limit 10 for update skip locked) returning *`);
  for (const o of due) {
    try { await payments().refund(o.provider_payment_id!, o.amount_minor - o.refunded_minor, o.refunded_minor === 0, o.refund_reason ?? "Refund"); }
    catch (e) {
      console.error("[refund]", o.id, (e as Error).message);
      // Only retry when the provider definitely said no. A timeout may have gone through; an administrator checks those.
      if ((e as { definitive?: boolean }).definitive) await sql(`update orders set refund_requested_at = null where id = $1`, [o.id]);
    }
  }
}
/** Partial or full refund requested by an administrator. */
export async function adminRefund(orderId: string, amount: number | null, reason: string) {
  const [o] = await sql<Order>(`select * from orders where id = $1`, [orderId]);
  if (!o) throw notFound("That order");
  if (!["paid", "partially_refunded"].includes(o.payment_status) || !o.provider_payment_id) throw new AppError(409, "not_refundable", "This order cannot be refunded.");
  const left = o.amount_minor - o.refunded_minor;
  if (amount !== null && (amount <= 0 || amount > left)) throw new AppError(422, "amount", "The refund is larger than what is left on this order.");
  if (amount === null || amount === left) { await queueRefund({ query: sql as any }, orderId, reason); await processRefunds(); }
  else await payments().refund(o.provider_payment_id, amount, false, reason);
}

// ---------------------------------------------------------------- owner actions

export async function submitRevision(userId: string, reservationId: string, content: Content, anon: string | null) {
  await tx(async (db) => {
    const [r] = await db.query<Res>(`select * from reservations where id = $1 and user_id = $2 for update`, [reservationId, userId]);
    if (!r) throw notFound("That reservation");
    if (r.state !== "ACTIVE" && r.state !== "PAID_PENDING_REVIEW") throw new AppError(409, "closed", "This reservation has ended, so its story can no longer be edited.");
    await claimAsset(db, content.imageAssetId, userId, anon, content.altText);
    // The approved version is untouched and stays public until the new one is reviewed.
    await db.query(`update moment_versions set moderation_status = 'superseded' where reservation_id = $1 and moderation_status = 'pending'`, [r.id]);
  });
  // The insert itself runs under row level security as the owner.
  return asUser(userId, (db) => insertVersion(db, reservationId, content, "pending"));
}
export async function setVisibility(userId: string, reservationId: string, visibility: string) {
  const [row] = await sql<{ redeemed: boolean }>(`select coalesce(g.redemption_status = 'redeemed', true) as redeemed from reservations r left join gifts g on g.reservation_id = r.id where r.id = $1 and r.user_id = $2`, [reservationId, userId]);
  if (row && !row.redeemed) throw new AppError(409, "gift", "This gift stays private until it is accepted.");
  const rows = await asUser(userId, (db) => db.query(`update reservations set visibility = $2 where id = $1 returning id`, [reservationId, visibility]));
  if (!rows.length) throw notFound("That reservation");
}
/** Removes the words and photographs for good. The second itself stays reserved. */
export async function deleteContent(userId: string, reservationId: string) {
  const paths = await tx(async (db) => {
    const [r] = await db.query<Res>(`select * from reservations where id = $1 and user_id = $2 for update`, [reservationId, userId]);
    if (!r) throw notFound("That reservation");
    if (r.state === "ACTIVE") await db.query(`update reservations set state = 'PAID_PENDING_REVIEW' where id = $1`, [r.id]);
    return scrubReservation(db, r.id);
  });
  await removeFiles(paths);
}
/** Overwrites personal text and detaches images. Returns storage paths to delete once the transaction commits. */
export async function scrubReservation(db: Db, reservationId: string): Promise<string[]> {
  const assets = await db.query<{ storage_path: string }>(
    `update media_assets set processing_status = 'deleted', alt_text = '' where id in (select image_asset_id from moment_versions where reservation_id = $1) and processing_status <> 'deleted' returning storage_path`, [reservationId]);
  const videos = await db.query<{ storage_path: string | null }>(`delete from video_exports where version_id in (select id from moment_versions where reservation_id = $1) returning storage_path`, [reservationId]);
  await db.query(`update moment_versions set moderation_status = 'removed', display_name = 'Removed', headline = 'Removed', message = '', external_url = null, location = null, dedication = null, image_asset_id = null where reservation_id = $1`, [reservationId]);
  return [...assets, ...videos].map((a) => a.storage_path).filter((p): p is string => !!p);
}
export async function removeFiles(paths: string[]) {
  const { storage } = await import("./storage");
  for (const p of paths) await storage().remove(p).catch((e) => console.error("[storage]", (e as Error).message));
}
