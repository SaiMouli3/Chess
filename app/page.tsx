import Link from "next/link";
import { Home } from "@/components/home";
import { site } from "@/config/site";
import { simulationsAllowed } from "@/lib/server/env";
import { preceding, publicCount, stories, upcoming } from "@/lib/server/moments";
import { videoAvailable } from "@/lib/server/videos";
import { formatSecond, secondOfDay, toSlug } from "@/lib/time";
import { headers } from "next/headers";
import type { Metadata } from "next";
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Page() {
  const s = Math.floor(secondOfDay(Date.now())), nonce = (await headers()).get("x-nonce") ?? undefined;
  const [count, next, recent, picks] = await Promise.all([publicCount(), upcoming(s, 24), preceding(s, 8), stories({ category: null, sort: "recent", offset: 0, limit: 6, now: s })]);
  return (
    <>
      <script type="application/ld+json" nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: site.name, url: site.url, description: site.description }).replace(/</g, "\\u003c") }} />
      <Home initialSecond={s} count={count} next={next} recent={recent} video={videoAvailable()} demo={simulationsAllowed()} />
      <div className="wrap pt-[clamp(72px,12vh,136px)] pb-[clamp(72px,12vh,136px)]">
        {picks.items.length > 0 && <section aria-labelledby="day"><h2 id="day" className="h2 max-w-[18ch]">Someone already gave these seconds a meaning.</h2>
          <ol className="rows mt-12 list-none p-0">{picks.items.map((m) => <li key={m.versionId}><Link href={`/second/${toSlug(m.second)}`} className="dayrow"><span className="num dayrow-t">{formatSecond(m.second)}</span><span className="serif dayrow-h">{m.headline}</span><span className="lab">{m.displayName}{m.demo && <em className="demo"> Sample</em>}</span></Link></li>)}</ol></section>}
        <section className={`grid gap-8 md:grid-cols-[1fr_auto] md:items-end ${picks.items.length ? "mt-[clamp(72px,12vh,136px)]" : ""}`}><div><h2 className="h2">Your second comes back every day.</h2><p className="lead mt-4">Choose a time, add a photograph or a few words, and it appears at that exact second for a year.</p></div><div className="flex flex-wrap items-center gap-7"><Link href="/claim" className="btn btn-gold">Claim a second</Link><Link href="/how-it-works" className="link">How it works</Link></div></section>
      </div>
    </>
  );
}
