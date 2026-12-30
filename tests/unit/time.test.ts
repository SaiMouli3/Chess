import { describe, expect, it } from "vitest";
import { addYears, countdownParts, DAY_MS, formatCountdown, formatSecond, formatSecond12, fromSecond, fromSlug, localToUtcSecond, nextOccurrence, parseTime, secondOfDay, secondsUntil, toSecond, toSlug, utcToLocalSecond, wrapSecond, zoneOffsetMinutes, zoneShifts } from "@/lib/time";
import { Bitset, decodeAvailability, encodeAvailability, nearestFree } from "@/lib/bitset";
import { calendar } from "./ics-helper";
const utc = (s: string) => Date.parse(s);
describe("every second of the day", () => {
  it("maps all 86,400 values to a unique time and back", () => { const seen = new Set<string>(); for (let i = 0; i < 86400; i++) { const { h, m, s } = fromSecond(i), t = formatSecond(i); if (toSecond(h, m, s) !== i || parseTime(t) !== i || fromSlug(toSlug(i)) !== i || parseTime(formatSecond12(i)) !== i) throw new Error(t); seen.add(t); } expect(seen.size).toBe(86400); });
  it("rejects values outside the day", () => { for (const n of [-1, 86400, 1.5, NaN]) expect(() => fromSecond(n)).toThrow(RangeError); expect(() => toSecond(24, 0, 0)).toThrow(); expect(fromSlug("24-00-00")).toBeNull(); expect(fromSlug("1-2-3")).toBeNull(); });
  it.each([["11:11:11", 40271], ["111111", 40271], ["7:07:07 pm", 68827], ["12:00 am", 0], ["12:00 PM", 43200], ["23:59:59", 86399], ["9:30", 34200]])("reads %s", (t, n) => expect(parseTime(t)).toBe(n));
  it.each(["", "abc", "25:00:00", "11:60", "13:00 pm", "0:00 am", "11:11:11:11", "-1:00"])("refuses %j", (t) => expect(parseTime(t)).toBeNull());
});
describe("midnight", () => {
  it("rolls from 86,399 to 0 without a gap", () => { const end = utc("2026-12-31T23:59:59.999Z"); expect(Math.floor(secondOfDay(end))).toBe(86399); expect(secondOfDay(end + 1)).toBe(0); expect(wrapSecond(86400)).toBe(0); expect(wrapSecond(-1)).toBe(86399); });
  it("finds the next occurrence across midnight", () => { const now = utc("2026-06-10T23:59:58Z"); expect(nextOccurrence(3, now)).toBe(utc("2026-06-11T00:00:03Z")); expect(secondsUntil(3, now)).toBe(5); });
  it("treats the current second as already begun", () => { const now = utc("2026-06-10T10:00:00Z"); expect(nextOccurrence(36000, now)).toBe(now + DAY_MS); expect(nextOccurrence(36000, now - 1)).toBe(now); });
  it("counts down in whole seconds and never below zero", () => { expect(formatCountdown(3_661_000)).toBe("01:01:01"); expect(countdownParts(-5).total).toBe(0); });
  it("works before 1970 as well", () => expect(secondOfDay(-1000)).toBe(86399));
});
describe("timezones", () => {
  it("knows fractional offsets", () => { expect(zoneOffsetMinutes("Asia/Kolkata", utc("2026-01-01T00:00:00Z"))).toBe(330); expect(zoneOffsetMinutes("Asia/Kathmandu", utc("2026-01-01T00:00:00Z"))).toBe(345); });
  it("converts local to UTC and back, across the date line", () => { const at = utc("2026-01-15T00:00:00Z"); for (const z of ["Asia/Kolkata", "America/New_York", "Pacific/Auckland", "UTC"]) for (const s of [0, 1, 43200, 86399]) expect(utcToLocalSecond(localToUtcSecond(s, z, at), z, at)).toBe(s); expect(formatSecond(localToUtcSecond(toSecond(5, 0, 0), "Asia/Kolkata", at))).toBe("23:30:00"); });
  it("moves with daylight saving time", () => { const s = toSecond(17, 0, 0); expect(utcToLocalSecond(s, "America/New_York", utc("2026-01-10T12:00:00Z"))).toBe(toSecond(12, 0, 0)); expect(utcToLocalSecond(s, "America/New_York", utc("2026-07-10T12:00:00Z"))).toBe(toSecond(13, 0, 0)); });
  it("warns only where clocks change", () => { const at = utc("2026-01-01T00:00:00Z"); expect(zoneShifts("Europe/Paris", at)).toBe(true); expect(zoneShifts("Asia/Tokyo", at)).toBe(false); });
});
it("adds calendar years, including from 29 February", () => { expect(addYears(new Date("2028-02-29T10:00:00Z"), 1).toISOString()).toBe("2029-02-28T10:00:00.000Z"); expect(addYears(new Date("2026-12-30T10:00:00Z"), 1).toISOString()).toBe("2027-12-30T10:00:00.000Z"); });
describe("availability bitset", () => {
  it("survives the wire for every bit", () => { const c = new Bitset(), p = new Bitset(); for (let i = 0; i < 86400; i += 7) c.set(i); p.set(86399); const d = decodeAvailability(encodeAvailability(9, c, p).buffer as ArrayBuffer); expect(d.version).toBe(9); expect(d.claimed.count()).toBe(Math.ceil(86400 / 7)); expect(d.pending.indices()).toEqual([86399]); expect(() => decodeAvailability(new ArrayBuffer(222))).toThrow(); });
  it("suggests neighbours around midnight", () => expect(nearestFree(0, (i) => i === 1, 3)).toEqual([86399, 2, 86398]));
});
it("writes calendar files in UTC", () => { const f = calendar(); expect(f).toContain("BEGIN:VCALENDAR"); expect(f).toMatch(/DTSTART:20260610T111111Z/); expect(f).toContain("BEGIN:VALARM"); expect(f.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true); });
