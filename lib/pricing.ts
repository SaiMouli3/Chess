import { commerce } from "@/config/site";
import { formatSecond, fromSecond, SECONDS_PER_DAY, toSecond } from "./time";

export const tiers = ["standard", "pattern", "repeating", "premium", "iconic"] as const;
export type Tier = (typeof tiers)[number];
export const tierLabels: Record<Tier, string> = {
  standard: "Standard second", pattern: "Pattern second", repeating: "Repeating second",
  premium: "Premium second", iconic: "Iconic second",
};

const ICONIC = new Set([toSecond(0, 0, 0), toSecond(11, 11, 11), toSecond(12, 0, 0), toSecond(23, 59, 59)]);
const SEQUENCES = new Set([toSecond(1, 23, 45), toSecond(12, 34, 56)]);

/**
 * Tiers are tested from most to least valuable and the first match wins, so a second that
 * matches several rules always resolves to exactly one price.
 *
 *  iconic     00:00:00, 11:11:11, 12:00:00, 23:59:59
 *  premium    any exact hour (HH:00:00), and the running sequences 01:23:45 and 12:34:56
 *  repeating  HH = MM = SS (01:01:01 ... 22:22:22)
 *  pattern    six-digit palindromes (12:33:21), HH:MM:00 with HH = MM (07:07:00), and half hours (HH:30:00)
 *  standard   everything else
 */
export function tierOf(second: number): Tier {
  const { h, m, s } = fromSecond(second);
  if (ICONIC.has(second)) return "iconic";
  if ((m === 0 && s === 0) || SEQUENCES.has(second)) return "premium";
  if (h === m && m === s) return "repeating";
  const d = formatSecond(second, "");
  if (d === [...d].reverse().join("") || (h === m && s === 0) || (m === 30 && s === 0)) return "pattern";
  return "standard";
}

export interface Quote { tier: Tier; amount: number; currency: string; overridden: boolean }
/** `override` comes from time_slots.price_override and always wins, including when it is lower. */
export function quote(second: number, override?: number | null, kind: "purchase" | "renewal" = "purchase"): Quote {
  const tier = tierOf(second);
  const has = override !== null && override !== undefined;
  if (has && (!Number.isInteger(override) || override < 0)) throw new RangeError("Override must be a whole number of minor units");
  const base = has ? override : commerce.prices[tier];
  return {
    tier, currency: commerce.currency, overridden: has,
    amount: kind === "renewal" ? Math.round(base * commerce.renewalMultiplier) : base,
  };
}
export const formatMoney = (minor: number, currency: string = commerce.currency) =>
  new Intl.NumberFormat(commerce.locale, {
    style: "currency", currency, minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);

let byTier: Record<Tier, number[]> | undefined;
/** Sorted once for the whole day, then remembered. */
export function secondsInTier(tier: Tier): number[] {
  if (!byTier) { byTier = Object.fromEntries(tiers.map((t) => [t, [] as number[]])) as Record<Tier, number[]>; for (let s = 0; s < SECONDS_PER_DAY; s++) byTier[tierOf(s)].push(s); }
  return byTier[tier];
}
