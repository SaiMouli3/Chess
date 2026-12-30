"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { StaticDigits, Ticking } from "@/components/clock/digits";
import { ClockSlot, ClockStage, type ClockHandle } from "@/components/clock/stage";
import { MomentBody } from "@/components/story/moment-card";
import { ReportDialog } from "@/components/story/report";
import { SharePanel } from "@/components/story/share";
import { StoryViewer } from "@/components/story/viewer";
import { Dialog } from "@/components/ui/dialog";
import { track } from "@/lib/client/analytics";
import { useZone } from "@/lib/client/prefs";
import { sound } from "@/lib/client/sound";
import { onSecond } from "@/lib/client/time-sync";
import { imageUrl, type Moment } from "@/lib/moment";
import { formatCountdown, formatDate, formatLocal, formatSecond, nextOccurrence, secondsUntil, toSlug } from "@/lib/time";

export function SecondPage({ m, prev, next, video }: { m: Moment; prev: Moment | null; next: Moment | null; video: boolean }) {
  const clock = useRef<ClockHandle>(null), zone = useZone(), [view, setView] = useState(false), [share, setShare] = useState(false), [report, setReport] = useState(false), [remind, setRemind] = useState(false), [close, setClose] = useState(false), [live, setLive] = useState(false);
  useEffect(() => { track("story_view", m.second, { once: true }); }, [m.second]);
  useEffect(() => { let t: ReturnType<typeof setTimeout>; const off = onSecond((s, e) => { const left = secondsUntil(m.second, e); setClose(left <= 60); if (s === m.second) { setLive(true); clock.current?.pulse(m.second, 3000); sound.select(); clearTimeout(t); t = setTimeout(() => setLive(false), 8000); } }); return () => { off(); clearTimeout(t); }; }, [m.second]);
  const slug = toSlug(m.second);
  return (
    <div className="sec"><div className="story-stage"><div className="wrap split items-center!">
      <ClockStage ref={clock} selected={m.second} className="sec-clock"><ClockSlot><div className="clock-face">{m.image && <div className="face-photo"><img src={imageUrl(m.image.id)} alt="" /></div>}<div className="face-main">
        {live ? <><p className="serif text-3xl fade">It is happening now.</p><div className="face-sub"><span className="live-dot" />LIVE</div></> : <><Ticking className={`clock-digits ${close ? "text-now" : ""}`} render={(_, e) => formatCountdown(nextOccurrence(m.second, e) - e)} initial="--:--:--" /><div className="face-sub">{close ? "STAY, IT IS ALMOST TIME" : "UNTIL IT RETURNS"}</div></>}</div></div></ClockSlot></ClockStage>
      <article><p className="sec-time"><StaticDigits second={m.second} /></p><p className="lab mt-3 mb-9 num">UTC, every day{zone && zone !== "UTC" && <>. {<Ticking render={(_, e) => formatLocal(nextOccurrence(m.second, e), zone)} />} where you are</>}</p>
        <MomentBody heading="h1" m={m} onWebsite={() => track("website_click", m.second)} />
        <div className="mt-9 flex flex-wrap items-center gap-x-7 gap-y-2"><button className="btn btn-gold" onClick={() => { clock.current?.pulse(m.second); setView(true); }}>Watch replay</button><button className="link" onClick={() => setShare(true)}>Share moment</button><button className="link" onClick={() => setRemind(true)}>Add reminder</button></div>
        <p className="hint mt-8">Claimed {formatDate(m.claimedAt)}. Reserved until {formatDate(m.endsAt)}. <button className="link" onClick={() => setReport(true)}>Report content</button></p></article></div></div>
      {m.image && <figure className="wrap sec-photo m-0 pb-16"><img src={imageUrl(m.image.id)} alt={m.image.alt} width={m.image.width} height={m.image.height} loading="lazy" /></figure>}
      <div className="wrap pb-28"><div className="grid md:grid-cols-2 border-y border-line">{[["Earlier", prev], ["Later", next]].map(([l, x]) => x && typeof x === "object" ? <Link key={l as string} href={`/second/${toSlug(x.second)}`} className="no-underline py-8 pr-6 block group"><span className="lab num">{l as string}, {formatSecond(x.second)}</span><span className="h3 block mt-1 group-hover:text-gold-bright transition-colors wrap-anywhere">{x.headline}</span></Link> : <span key={l as string} />)}</div>
        <div className="mt-16 flex flex-wrap items-center justify-between gap-6"><h2 className="h2">Which second would you choose?</h2><Link className="btn btn-gold" href="/claim">Claim your own second</Link></div></div>
      <StoryViewer items={[m]} index={view ? 0 : null} onIndex={() => {}} onClose={() => setView(false)} video={video} />
      <Dialog open={share} onClose={() => setShare(false)} label="Share this moment"><h2 className="h3 mb-5">Share this moment</h2><SharePanel second={m.second} video={video} /></Dialog>
      <Dialog open={remind} onClose={() => setRemind(false)} label="Add a reminder"><h2 className="h3 mb-3">Be here when it returns</h2><p className="text-ink2 mb-6">Your calendar will show {zone ? <>the right local time in {zone.replace(/_/g, " ")}</> : "your local time"}, one minute ahead. If clocks change where you live, the local time moves with them because the moment is kept in UTC.</p><div className="grid gap-3"><a className="btn btn-gold" href={`/api/second/${slug}/calendar`}>Next time only</a><a className="btn btn-line" href={`/api/second/${slug}/calendar?daily`}>Every day</a></div></Dialog>
      <ReportDialog versionId={m.versionId} open={report} onClose={() => setReport(false)} /></div>
  );
}
export function OpenSecond({ second, status, price }: { second: number; status: "available" | "pending" | "claimed" | "blocked"; price: string }) {
  return <div className="sec story-stage"><div className="wrap split items-center!"><ClockStage selected={second} className="sec-clock"><ClockSlot><div className="clock-face"><StaticDigits second={second} /><div className="face-sub">UTC</div></div></ClockSlot></ClockStage>
    <div className="grid gap-5 justify-items-start"><h1 className="h1">{status === "available" ? "This second is waiting for a story." : status === "pending" ? "Someone is reserving this second right now." : status === "claimed" ? "This second belongs to someone." : "This second is not available."}</h1><p className="lead">{status === "available" ? <>Nobody has claimed <span className="num">{formatSecond(second)}</span> yet. It is yours for {price} a year.</> : status === "claimed" ? "Its story is private, or still waiting for review." : "It may open again in a few minutes."}</p><div className="flex flex-wrap items-center gap-x-7 gap-y-2 mt-3"><Link className="btn btn-gold" href={status === "available" ? `/claim?t=${toSlug(second)}` : "/claim"}>{status === "available" ? "Claim this second" : "Find another second"}</Link><Link className="link" href="/explore">Explore moments</Link></div></div></div></div>;
}
