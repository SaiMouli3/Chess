import "./server-only";
import { commerce } from "@/config/site";
import { quote } from "@/lib/pricing";
import { addYears, DAY_MS, parseTime, secondOfDay, wrapSecond } from "@/lib/time";
import { digest, newToken } from "./crypto";
import { sql, tx, type Db } from "./db";
import { simulationsAllowed } from "./env";
import { processImage } from "./images";
import { TERMS_VERSION } from "./reservations";
import { drawScene } from "./seed-data/scenes";
import { fixed, rolling, type Story } from "./seed-data/stories";
import { storage } from "./storage";

/** Fictional fixtures for development and demonstrations. Refuses to run in production. */
export const DEMO = { owner: "demo@example.com", admin: "admin@example.com", other: "someone@example.com", giftToken: "demonstration-gift", heldSecond: 57_296 };
const ROLLING = "rolling@example.com";
const guard = () => { if (!simulationsAllowed()) throw new Error("Demonstration data is not allowed in production"); };

async function user(db: Db, email: string, name: string, role = "member") {
  const [u] = await db.query<{ id: string }>(`insert into profiles (email, display_name, role) values ($1,$2,$3) on conflict (lower(email)) do update set role = excluded.role returning id`, [email, name, role]);
  return u.id;
}
const shared = new Map<string, { data: Uint8Array; width: number; height: number }>();
async function picture(db: Db, owner: string, [scene, alt]: NonNullable<Story["scene"]>, seed: number) {
  const k = `${scene}:${seed}`; if (!shared.has(k)) shared.set(k, await processImage(new Uint8Array(await drawScene(scene, seed))));
  const img = shared.get(k)!, key = `images/demo-${newToken(9)}.webp`; await storage().put(key, img.data, "image/webp");
  const [a] = await db.query<{ id: string }>(`insert into media_assets (user_id, storage_path, mime_type, size_bytes, width, height, alt_text) values ($1,$2,'image/webp',$3,$4,$5,$6) returning id`, [owner, key, img.data.length, img.width, img.height, alt]);
  return a.id;
}
interface Opt { state?: string; status?: string; start?: Date; end?: Date; reason?: string; gift?: { sender: string; name: string; to: string; message: string; token: string } }
async function put(db: Db, owner: string, second: number, s: Story, seed: number, o: Opt = {}) {
  const [busy] = await db.query(`select 1 from reservations where second_of_day = $1 and state in ('HELD','PAYMENT_PENDING','PAID_PENDING_REVIEW','ACTIVE')`, [second]); if (busy) return null;
  const start = o.start ?? new Date(), q = quote(second, null), state = o.state ?? "ACTIVE", paid = state !== "HELD";
  const [r] = await db.query<{ id: string }>(`insert into reservations (second_of_day, user_id, state, start_at, end_at, hold_expires_at, price_minor, currency, visibility, is_gift, is_demo) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true) returning id`,
    [second, owner, state, paid ? start : null, paid ? o.end ?? addYears(start, commerce.termYears) : null, paid ? null : new Date(Date.now() + DAY_MS), q.amount, q.currency, o.gift ? "private" : "public", !!o.gift]);
  const img = s.scene ? await picture(db, owner, s.scene, seed) : null;
  await db.query(`insert into moment_versions (reservation_id, display_name, headline, message, category, image_asset_id, external_url, location, dedication, moderation_status, moderation_reason, created_at, reviewed_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [r.id, s.name, s.headline, s.message ?? "", s.category, img, s.url ?? null, s.location ?? null, s.dedication ?? null, o.status ?? (paid ? "approved" : "draft"), o.reason ?? null, start, (o.status ?? "approved") === "pending" || !paid ? null : start]);
  if (o.gift) await db.query(`insert into gifts (reservation_id, sender_id, sender_name, recipient_name, private_message, redemption_token_digest, redemption_status, expires_at) values ($1,$2,$3,$4,$5,$6,'sent',$7)`, [r.id, o.gift.sender, o.gift.name, o.gift.to, o.gift.message, digest(o.gift.token), new Date(Date.now() + commerce.giftLinkDays * DAY_MS)]);
  return { id: r.id, amount: q.amount, start };
}
const order = (db: Db, r: { id: string; amount: number; start: Date } | null, owner: string) => r && db.query(`insert into orders (reservation_id, user_id, amount_minor, currency, provider, provider_checkout_id, provider_payment_id, payment_status, terms_version, is_demo, created_at, paid_at) values ($1,$2,$3,$4,'mock',$5,$6,'paid',$7,true,$8,$8)`, [r.id, owner, r.amount, commerce.currency, `mock_cs_${newToken(8)}`, `mock_pay_${newToken(8)}`, TERMS_VERSION, r.start]);
const ago = (days: number) => new Date(Date.now() - days * DAY_MS);

export async function seed() {
  guard();
  await tx(async (db) => {
    const cast = await user(db, "stories@example.com", ""), owner = await user(db, DEMO.owner, "Theo"), other = await user(db, DEMO.other, "Someone"); await user(db, DEMO.admin, "Admin", "admin");
    let i = 0;
    for (const s of fixed) { i++; const mine = s.at === "18:45:12", r = await put(db, mine ? owner : cast, parseTime(s.at as string)!, s, i, { start: ago((i * 37) % 290 + 2) }); if (mine) await order(db, r, owner); }
    // One example of every situation a customer or a moderator can meet.
    await order(db, await put(db, owner, parseTime("07:30:00")!, { at: 0, name: "Theo", headline: "The kettle, the radio, the light", category: "family", scene: ["lamp", "A lamp on a desk before sunrise"] }, 71, { start: ago(354), end: new Date(Date.now() + 11 * DAY_MS) }), owner);
    await order(db, await put(db, owner, parseTime("16:08:31")!, { at: 0, name: "Theo", headline: "Our first garden", message: "Everything died except the mint. The mint is immortal.", category: "memory", scene: ["field", "Evening light on tall grass"] }, 72, { state: "PAID_PENDING_REVIEW", status: "pending", start: ago(0.2) }), owner);
    await order(db, await put(db, owner, parseTime("13:05:50")!, { at: 0, name: "Theo", headline: "Call me on 555 0100", category: "other" }, 73, { state: "PAID_PENDING_REVIEW", status: "changes_requested", start: ago(3), reason: "Exposes personal information. Please remove the phone number." }), owner);
    await order(db, await put(db, owner, parseTime("19:19:19")!, { at: 0, name: "Theo", headline: "For the best sister I could have asked for", category: "birthday", scene: ["snow", "A small cabin in the snow"] }, 74, { state: "PAID_PENDING_REVIEW", status: "pending", start: ago(0.1), gift: { sender: owner, name: "Theo", to: "Nell", message: "You taught me to ride a bike, and then ran beside me long after I needed you to.\n\nThis second is yours. Every day.", token: DEMO.giftToken } }), owner);
    await put(db, other, parseTime("08:15:20")!, { at: 0, name: "Quickgain", headline: "Guaranteed returns, act now", message: "Double your money at http://bit.ly/example", category: "business", url: "http://bit.ly/example" }, 75, { state: "PAID_PENDING_REVIEW", status: "pending", start: ago(0.4) });
    await put(db, other, DEMO.heldSecond, { at: 0, name: "Someone", headline: "Still deciding", category: "other" }, 76, { state: "HELD" });
    const [v] = await db.query<{ id: string }>(`select v.id from moment_versions v join reservations r on r.id = v.reservation_id where r.second_of_day = $1`, [parseTime("21:21:21")]);
    await db.query(`insert into reports (moment_id, reason, details) values ($1, 'spam', 'Demonstration report. I never got the pizza.')`, [v.id]);
  });
  await rollDemo();
}
/** Moves the upcoming demo stories next to the present, but only once visitors would find an empty clock. */
export async function rollDemo() {
  guard(); const now = Math.floor(secondOfDay(Date.now()));
  const soon = await sql(`select 1 from public_moments where is_demo and visibility = 'public' and (second_of_day - $1 + 86400) % 86400 between 5 and 240 limit 1`, [now]); if (soon.length) return false;
  const old = await tx(async (db) => {
    const id = await user(db, ROLLING, "");
    await db.query(`delete from reservations where user_id = $1`, [id]);
    const paths = await db.query<{ storage_path: string }>(`delete from media_assets where user_id = $1 returning storage_path`, [id]);
    let i = 100; for (const s of rolling) { i++; for (let k = 0; k < 40; k++) if (await put(db, id, wrapSecond(now + s.at + k), s, i, { start: ago(((i * 29) % 200) + 1) })) break; }
    return paths;
  });
  for (const p of old) await storage().remove(p.storage_path).catch(() => {});
  return true;
}
export async function seedIfEmpty() {
  const [r] = await sql<{ n: number }>(`select count(*)::int as n from profiles`);
  if (r.n === 0) await seed(); else if ((await sql(`select 1 from profiles where email = $1`, [ROLLING])).length) await rollDemo();
}
/** Empties a demonstration database. Used by tests and by \`npm run seed -- --reset\`. */
export async function reset() { guard(); if ((await sql(`select 1 from orders where provider <> 'mock' and payment_status not in ('created','expired','failed') limit 1`)).length) throw new Error("This database holds real payments. It will not be erased."); await sql(`truncate profiles, login_tokens, sessions, time_slots, reservations, media_assets, moment_versions, orders, payment_events, gifts, reports, analytics_events, admin_audit_logs, notification_jobs, dev_mailbox, video_exports, rate_limits, stored_files cascade`); await sql(`update availability_state set version = version + 1`); }
