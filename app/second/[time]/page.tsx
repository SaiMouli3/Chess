import type { Metadata } from "next";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { OpenSecond, SecondPage } from "@/components/second-page";
import { availability, momentAt, preceding, upcoming } from "@/lib/server/moments";
import { priceOf } from "@/lib/server/reservations";
import { videoAvailable } from "@/lib/server/videos";
import { formatMoney } from "@/lib/pricing";
import { formatSecond, fromSlug, parseTime, toSlug, wrapSecond } from "@/lib/time";
type P = { params: Promise<{ time: string }> };
const load = cache(async (time: string) => { const s = fromSlug(time); return s === null ? null : { s, m: await momentAt(s) }; });
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { time } = await params, d = await load(time); if (!d) return {}; const { s, m } = d, t = formatSecond(s);
  // Empty and private seconds are never indexed, and their metadata says nothing about a person.
  if (!m) return { title: `${t} UTC`, description: "One second of the day.", robots: { index: false }, alternates: { canonical: `/second/${time}` } };
  const card = { url: `/api/second/${time}/card?format=wide&v=${m.versionId.slice(0, 8)}`, width: 1200, height: 630, alt: `${t}. ${m.headline}` }, description = m.message || `A moment by ${m.displayName}, every day at ${t} UTC.`;
  return { title: `${t}. ${m.headline}`, description, alternates: { canonical: `/second/${time}` }, robots: { index: m.listed && !m.demo }, openGraph: { type: "article", title: `${t}. ${m.headline}`, description, url: `/second/${time}`, images: [card] }, twitter: { card: "summary_large_image", images: [card] } };
}
export default async function Page({ params }: P) {
  const { time } = await params, d = await load(time);
  if (!d) { const s = parseTime(decodeURIComponent(time)); if (s !== null) permanentRedirect(`/second/${toSlug(s)}`); notFound(); }
  const { s, m } = d;
  if (m) { const [n, p] = await Promise.all([upcoming(wrapSecond(s + 1), 1), preceding(s, 1)]), other = (x?: typeof n[number]) => (x && x.second !== s ? x : null); return <SecondPage m={m} next={other(n[0])} prev={other(p[0])} video={videoAvailable()} />; }
  const [a, price] = await Promise.all([availability(), priceOf(s)]);
  return <OpenSecond second={s} price={formatMoney(price.amount, price.currency)} status={a.claimed.has(s) ? "claimed" : price.blocked ? "blocked" : a.pending.has(s) ? "pending" : "available"} />;
}
