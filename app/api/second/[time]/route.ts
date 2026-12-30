import { nearestFree } from "@/lib/bitset";
import { notFound } from "@/lib/server/errors";
import { json, route } from "@/lib/server/http";
import { availability, momentAt } from "@/lib/server/moments";
import { priceOf } from "@/lib/server/reservations";
import { fromSlug } from "@/lib/time";
export const GET = route<{ time: string }>(async (_req, { time }) => {
  const s = fromSlug(time); if (s === null) throw notFound("That second");
  const [a, price] = await Promise.all([availability(), priceOf(s)]), claimed = a.claimed.has(s), pending = a.pending.has(s);
  const m = claimed ? await momentAt(s) : null;
  return json({ second: s, status: claimed ? "claimed" : price.blocked ? "blocked" : pending ? "pending" : "available", moment: m?.listed ? m : null, tier: price.tier, amount: price.amount, currency: price.currency,
    nearest: claimed || pending ? nearestFree(s, (i) => a.claimed.has(i) || a.pending.has(i), 6) : [] });
});
