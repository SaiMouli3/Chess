/**
 * Time engine. A second of the day is a canonical integer, 0..86399, in UTC.
 *
 * Leap seconds: we use the POSIX 86,400-slot day. When UTC inserts a leap second, platform
 * clocks either repeat or smear 23:59:59, so slot 86399 simply lasts longer. No slot 86400 exists.
 */
export const SECONDS_PER_DAY = 86_400;
export const DAY_MS = 86_400_000;

export interface Hms { h: number; m: number; s: number }
export const pad = (n: number) => String(n).padStart(2, "0");

export function isSecondOfDay(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n < SECONDS_PER_DAY;
}
export function toSecond(h: number, m: number, s: number): number {
  if (![h, m, s].every(Number.isInteger) || h < 0 || h > 23 || m < 0 || m > 59 || s < 0 || s > 59)
    throw new RangeError("Invalid time of day");
  return h * 3600 + m * 60 + s;
}
export function fromSecond(n: number): Hms {
  if (!isSecondOfDay(n)) throw new RangeError("Second must be 0-86399");
  return { h: Math.floor(n / 3600), m: Math.floor((n % 3600) / 60), s: n % 60 };
}
export const wrapSecond = (n: number) => ((n % SECONDS_PER_DAY) + SECONDS_PER_DAY) % SECONDS_PER_DAY;

/** "11:11:11" */
export function formatSecond(n: number, sep = ":"): string {
  const { h, m, s } = fromSecond(n);
  return `${pad(h)}${sep}${pad(m)}${sep}${pad(s)}`;
}
export function formatSecond12(n: number): string {
  const { h, m, s } = fromSecond(n);
  return `${h % 12 || 12}:${pad(m)}:${pad(s)} ${h < 12 ? "AM" : "PM"}`;
}
/** "11-11-11", used in URLs. */
export const toSlug = (n: number) => formatSecond(n, "-");
export function fromSlug(slug: string): number | null {
  const m = /^(\d{2})-(\d{2})-(\d{2})$/.exec(slug);
  if (!m) return null;
  try { return toSecond(+m[1], +m[2], +m[3]); } catch { return null; }
}

/** Accepts 11:11:11, 11:11, 111111, 7:07:07 pm, 11-11-11. Returns null when it is not a time. */
export function parseTime(input: string): number | null {
  const t = input.trim().toLowerCase().replace(/\s+/g, " ");
  let m = /^(\d{1,2})[:.\- ](\d{1,2})(?:[:.\- ](\d{1,2}))?\s*(am|pm|a|p)?$/.exec(t);
  if (!m) {
    const d = /^(\d{2})(\d{2})(\d{2})?$/.exec(t);
    if (!d) return null;
    m = [t, d[1], d[2], d[3], undefined] as unknown as RegExpExecArray;
  }
  let h = +m[1];
  const mer = m[4]?.[0];
  if (mer) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (mer === "p" ? 12 : 0);
  }
  try { return toSecond(h, +m[2], +(m[3] ?? 0)); } catch { return null; }
}

/** Fractional UTC second of day for an epoch timestamp. Correct across midnight by construction. */
export const secondOfDay = (epochMs: number) => (((epochMs % DAY_MS) + DAY_MS) % DAY_MS) / 1000;
export const utcDayStart = (epochMs: number) => Math.floor(epochMs / DAY_MS) * DAY_MS;

/** Epoch ms of the next time `second` begins, strictly after `now`. */
export function nextOccurrence(second: number, now: number): number {
  const today = utcDayStart(now) + second * 1000;
  return today > now ? today : today + DAY_MS;
}
export const secondsUntil = (second: number, now: number) => (nextOccurrence(second, now) - now) / 1000;

export function countdownParts(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return { h: Math.floor(t / 3600), m: Math.floor((t % 3600) / 60), s: t % 60, total: t };
}
export function formatCountdown(ms: number): string {
  const { h, m, s } = countdownParts(ms);
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** UTC offset of a zone at an instant, in minutes. */
export function zoneOffsetMinutes(tz: string, at: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(new Date(at));
  const g = (t: string) => +parts.find((p) => p.type === t)!.value;
  const local = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
  return Math.round((local - Math.floor(at / 1000) * 1000) / 60_000);
}
export function isTimeZone(tz: string): boolean {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}
/** Convert a wall-clock second in `tz` to the UTC second it corresponds to with the offset in force at `at`. */
export const localToUtcSecond = (local: number, tz: string, at: number) => wrapSecond(local - zoneOffsetMinutes(tz, at) * 60);
export const utcToLocalSecond = (utc: number, tz: string, at: number) => wrapSecond(utc + zoneOffsetMinutes(tz, at) * 60);

/** True when the zone's offset changes during the coming year, so a fixed UTC second drifts by local clock. */
export function zoneShifts(tz: string, at: number): boolean {
  const base = zoneOffsetMinutes(tz, at);
  for (let i = 1; i <= 12; i++) if (zoneOffsetMinutes(tz, at + i * 30.4 * DAY_MS) !== base) return true;
  return false;
}
export function formatLocal(epochMs: number, tz: string, hour12 = true): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: hour12 ? "h12" : "h23", timeZoneName: "short",
  }).format(new Date(epochMs));
}
export const formatDate = (d: string | number | Date, tz = "UTC") =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "long", year: "numeric" }).format(new Date(d));

/** Calendar-aware year addition; 29 Feb + 1y becomes 28 Feb. */
export function addYears(d: Date, years: number): Date {
  const r = new Date(d);
  const month = r.getUTCMonth();
  r.setUTCFullYear(r.getUTCFullYear() + years);
  if (r.getUTCMonth() !== month) r.setUTCDate(0);
  return r;
}
/** Browsers still list some cities under names their residents no longer use. Both spellings are the same zone. */
export const modernZone: Record<string, string> = { "Asia/Calcutta": "Asia/Kolkata", "Asia/Saigon": "Asia/Ho_Chi_Minh", "Asia/Katmandu": "Asia/Kathmandu", "Asia/Rangoon": "Asia/Yangon", "Europe/Kiev": "Europe/Kyiv", "Africa/Asmera": "Africa/Asmara", "America/Godthab": "America/Nuuk", "America/Buenos_Aires": "America/Argentina/Buenos_Aires", "Atlantic/Faeroe": "Atlantic/Faroe", "Pacific/Ponape": "Pacific/Pohnpei", "Pacific/Truk": "Pacific/Chuuk" };
