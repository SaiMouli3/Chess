import { DAY_MS, formatSecond, nextOccurrence, toSlug } from "./time";
const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
/** RFC 5545: lines are at most 75 octets, continued with a leading space. */
export function fold(line: string): string { const out: string[] = []; let cur = "", n = 0; for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; } cur += ch; n += b; } out.push(cur); return out.join("\r\n "); }
/** A daily event anchored in UTC, so calendars show the right local time in every zone and through daylight saving. */
export function buildIcs(p: { second: number; title: string; url: string; brand: string; host: string; until?: string; now: number; daily: boolean }): string {
  const at = nextOccurrence(p.second, p.now);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${esc(p.brand)}//Moments//EN`, "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT", `UID:${toSlug(p.second)}-${p.daily ? "daily" : "once"}@${p.host.replace(/:\d+$/, "")}`, `DTSTAMP:${stamp(p.now)}`, `DTSTART:${stamp(at)}`, "DURATION:PT1M",
    ...(p.daily ? [`RRULE:FREQ=DAILY${p.until && +new Date(p.until) > at + DAY_MS ? `;UNTIL=${stamp(+new Date(p.until))}` : ""}`] : []), `SUMMARY:${esc(`${formatSecond(p.second)} UTC. ${p.title}`)}`, `DESCRIPTION:${esc(`Watch it at ${p.url}`)}`, `URL:${p.url}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(p.title)}`, "TRIGGER:-PT1M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
