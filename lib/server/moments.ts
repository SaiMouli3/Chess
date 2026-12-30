import "./server-only";
import { Bitset, encodeAvailability } from "@/lib/bitset";
import type { Moment } from "@/lib/moment";
import { asAnon, sql } from "./db";
import { simulationsAllowed } from "./env";

/**
 * Read path. Every query is keyed by one availability counter that a database trigger bumps, so a
 * process answers any number of visitors from memory and touches PostgreSQL about once a second.
 */
let ver = { value: 0, at: 0, pending: null as Promise<number> | null };
export async function currentVersion(): Promise<number> {
  if (Date.now() - ver.at < 1000) return ver.value;
  return (ver.pending ??= sql<{ version: number }>(`select version from availability_state where id = 1`).then(([r]) => {
    ver = { value: Number(r.version), at: Date.now(), pending: null }; return ver.value;
  }, (e) => { ver.pending = null; throw e; }));
}
const cache = new Map<string, { v: number; until: number; data: Promise<unknown> }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const v = await currentVersion(), hit = cache.get(key);
  if (hit && hit.v === v && hit.until > Date.now()) return hit.data as Promise<T>;
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  const data = fn();
  cache.set(key, { v, until: Date.now() + ttlMs, data });
  data.catch(() => cache.delete(key));
  return data;
}

const cols = `version_id, second_of_day, display_name, headline, message, category, image_asset_id, alt_text, image_width, image_height, external_url, location, dedication, start_at, end_at, is_demo`;
const demoFilter = () => (simulationsAllowed() ? "true" : "not is_demo");
export const toMoment = (r: any): Moment => ({
  second: r.second_of_day, displayName: r.display_name, headline: r.headline, message: r.message, category: r.category,
  image: r.image_asset_id && r.image_width ? { id: r.image_asset_id, alt: r.alt_text || "", width: r.image_width, height: r.image_height } : null,
  url: r.external_url, location: r.location, dedication: r.dedication,
  claimedAt: new Date(r.start_at).toISOString(), endsAt: new Date(r.end_at).toISOString(), versionId: r.version_id, demo: r.is_demo,
  ...(r.views !== undefined ? { views: Number(r.views) } : {}),
});

export const availability = () => cached("availability", 60_000, async () => {
  const claimed = new Bitset(), pending = new Bitset();
  const rows = await sql<{ second_of_day: number; state: string }>(
    `select second_of_day, state from reservations where state in ('PAID_PENDING_REVIEW','ACTIVE') or (state = 'HELD' and hold_expires_at > now()) or state = 'PAYMENT_PENDING'
     union all select second_of_day, 'BLOCKED' from time_slots where administrative_status = 'blocked'`);
  let claimedCount = 0;
  for (const r of rows) {
    if (r.state === "ACTIVE" || r.state === "PAID_PENDING_REVIEW") { if (!claimed.has(r.second_of_day)) claimedCount++; claimed.set(r.second_of_day); }
    else pending.set(r.second_of_day);
  }
  const version = await currentVersion();
  return { version, claimedCount, claimed, pending, bytes: encodeAvailability(version, claimed, pending) };
});

/** Real, approved, publicly visible reservations. Never estimated. */
export const publicCount = () => cached("count", 60_000, async () => {
  const [r] = await asAnon((db) => db.query<{ n: number }>(`select count(*)::int as n from public_moments where visibility = 'public' and ${demoFilter()}`));
  return r.n;
});
/** Public or unlisted: unlisted stories open by direct link only. */
export const momentAt = (second: number) => cached(`m:${second}`, 60_000, async () => {
  const [r] = await asAnon((db) => db.query(`select ${cols}, visibility from public_moments where second_of_day = $1 and ${demoFilter()}`, [second]));
  return r ? { ...toMoment(r), listed: r.visibility === "public" } : null;
});

export const upcoming = (from: number, n: number) => cached(`up:${from}:${n}`, 60_000, async () => {
  const q = (cmp: string) => asAnon((db) => db.query(`select ${cols} from public_moments where visibility = 'public' and ${demoFilter()} and second_of_day ${cmp} $1 order by second_of_day limit $2`, [from, n]));
  const after = await q(">=");
  return [...after, ...(after.length < n ? (await q("<")).slice(0, n - after.length) : [])].map(toMoment);
});
export const preceding = (from: number, n: number) => cached(`pre:${from}:${n}`, 60_000, async () => {
  const q = (cmp: string) => asAnon((db) => db.query(`select ${cols} from public_moments where visibility = 'public' and ${demoFilter()} and second_of_day ${cmp} $1 order by second_of_day desc limit $2`, [from, n]));
  const before = await q("<");
  return [...before, ...(before.length < n ? (await q(">")).slice(0, n - before.length) : [])].map(toMoment);
});

export type Sort = "recent" | "upcoming" | "viewed";
export const stories = (p: { category: string | null; sort: Sort; offset: number; limit: number; now: number }) => {
  const bucket = p.sort === "upcoming" ? Math.floor(p.now / 10) * 10 : 0;
  return cached(`s:${p.category}:${p.sort}:${bucket}:${p.offset}:${p.limit}`, 30_000, async () => {
    const order = p.sort === "recent" ? "p.start_at desc, p.second_of_day" : p.sort === "viewed" ? "views desc, p.second_of_day" : `(p.second_of_day - ${bucket} + 86400) % 86400`;
    // Views need the analytics table, which anonymous access cannot read, so this one runs as the system over the public view.
    const rows = await sql(`select p.*, coalesce(a.n, 0) as views from public_moments p
      left join (select reservation_id, count(*) n from analytics_events where event_type = 'story_view' group by 1) a on a.reservation_id = p.reservation_id
      where p.visibility = 'public' and ${demoFilter()} and ($1::text is null or p.category = $1) order by ${order} limit $2 offset $3`, [p.category, p.limit + 1, p.offset]);
    return { items: rows.slice(0, p.limit).map(toMoment), more: rows.length > p.limit };
  });
};
/** Random without recent repeats: the client sends the seconds it has already visited. */
export async function randomMoment(exclude: number[]): Promise<Moment | null> {
  const pick = (ex: number[]) => asAnon((db) => db.query(`select ${cols} from public_moments where visibility = 'public' and ${demoFilter()} and not (second_of_day = any($1::int[])) order by random() limit 1`, [ex]));
  const [r] = await pick(exclude.slice(-200));
  const [again] = r ? [r] : await pick(exclude.slice(-1));
  return again ? toMoment(again) : null;
}
/** For the sitemap. */
export const indexable = () => cached("index", 600_000, async () =>
  (await asAnon((db) => db.query(`select second_of_day, published_at from public_moments where visibility = 'public' and not is_demo order by published_at desc limit 5000`)))
    .map((r) => ({ second: r.second_of_day as number, at: new Date(r.published_at) })));
