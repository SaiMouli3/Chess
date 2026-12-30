"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { site } from "@/config/site";
import { Breadcrumbs, ExplorerDial, useExplorer } from "@/components/clock/explorer";
import { LiveDigits, Ticking } from "@/components/clock/digits";
import { ClockStage } from "@/components/clock/stage";
import { SecondSheet } from "@/components/story/second-sheet";
import { StoryViewer } from "@/components/story/viewer";
import { useAvailability } from "@/lib/client/availability";
import { api } from "@/lib/client/api";
import { timeFormat, useReducedMotion, useZone } from "@/lib/client/prefs";
import { sound } from "@/lib/client/sound";
import { nowSecond, onSecond } from "@/lib/client/time-sync";
import { imageUrl, type Moment } from "@/lib/moment";
import { formatCountdown, formatLocal, formatSecond, nextOccurrence, wrapSecond } from "@/lib/time";

const SHOW_MS = 7000, RECENT = 8;
/**
 * Follows the real clock and reveals approved stories when their second arrives. The live time is never
 * slowed. There is one visible preview and one bounded list, so back-to-back seconds cannot pile up.
 */
/** Soonest first. A story that passed while an answer was on its way moves to the end, a day from now. */
const soonest = (l: Moment[], now = nowSecond()) => [...l].sort((a, b) => wrapSecond(a.second - Math.floor(now) - 1) - wrapSecond(b.second - Math.floor(now) - 1));
function useLive(initialNext: Moment[], initialRecent: Moment[], onLive: (m: Moment) => void) {
  const { version } = useAvailability(), [next, setNext] = useState(initialNext), [recent, setRecent] = useState(initialRecent), [live, setLive] = useState<Moment | null>(null);
  const list = useRef(next), cb = useRef(onLive), t = useRef<ReturnType<typeof setTimeout>>(undefined); list.current = next; cb.current = onLive;
  const load = useCallback(() => api<{ next: Moment[]; recent: Moment[] }>(`/api/moments/near?s=${Math.floor(nowSecond())}`).then((r) => { setNext(soonest(r.next)); setRecent((c) => { const have = new Set(c.map((m) => m.second)); return c.length ? [...c.filter((m) => r.recent.some((x) => x.versionId === m.versionId)), ...r.recent.filter((m) => !have.has(m.second))].slice(0, RECENT) : r.recent; }); }).catch(() => {}), []);
  useEffect(() => { if (version) void load(); }, [version, load]);
  useEffect(() => {
    let last = -1;
    const off = onSecond((s) => {
      // After a suspended tab wakes up we resume at the true time and do not replay what was missed.
      if (last < 0) { const l = soonest(list.current, s - 1); if (l[0]?.second !== list.current[0]?.second) { list.current = l; setNext(l); } }
      const missed = last >= 0 && wrapSecond(s - last) > 3; last = s; if (missed) { void load(); return; }
      const hit = list.current.find((m) => m.second === s); if (!hit) return;
      cb.current(hit); setLive(hit); clearTimeout(t.current); t.current = setTimeout(() => setLive(null), SHOW_MS);
      setRecent((r) => [hit, ...r.filter((m) => m.second !== s)].slice(0, RECENT));
      const rest = list.current.filter((m) => m.second !== s); list.current = rest; setNext(rest); if (rest.length < 6) void load();
    });
    return () => { off(); clearTimeout(t.current); };
  }, [load]);
  return { next, recent, live };
}

function NearTimeline() {
  const ref = useRef<HTMLCanvasElement>(null), av = useAvailability(), data = useRef(av), reduced = useReducedMotion(); data.current = av;
  useEffect(() => {
    let raf = 0, last = 0; const f = (t: number) => {
      raf = requestAnimationFrame(f); if (document.hidden || t - last < (reduced ? 1000 : 32)) return; last = t; const c = ref.current; if (!c || !c.clientWidth) return;
      const d = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
      const g = c.getContext("2d")!, now = nowSecond(), gap = 9, half = w / 2 / gap; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
      for (let i = Math.ceil(now - half); i < now + half; i++) { const s = wrapSecond(i), x = w / 2 + (i - now) * gap, fade = Math.pow(1 - Math.abs(i - now) / half, 0.8), cl = data.current.claimed.has(s), five = s % 5 === 0, hh = cl ? 16 : five ? 11 : 6;
        g.globalAlpha = Math.max(0, fade) * (cl ? 1 : five ? 0.8 : 0.5); g.fillStyle = cl ? "#D6B77A" : "#737570"; g.fillRect(x - (cl ? 1 : 0.5), h / 2 - hh / 2, cl ? 2 : 1, hh); }
      g.globalAlpha = 1; g.fillStyle = "#FFF4D9"; g.fillRect(w / 2 - 0.75, h / 2 - 13, 1.5, 26);
    }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [reduced]);
  return <canvas ref={ref} aria-hidden="true" />;
}

export function Home({ initialSecond, count, next: n0, recent: r0, video, demo }: { initialSecond: number; count: number; next: Moment[]; recent: Moment[]; video: boolean; demo: boolean }) {
  const [sheet, setSheet] = useState<number | null>(null), ex = useExplorer(setSheet), zone = useZone(), f = timeFormat.use();
  const { next, recent, live } = useLive(n0, r0, (m) => { ex.handle.current?.pulse(m.second); sound.select(); });
  const [view, setView] = useState<{ items: Moment[]; i: number } | null>(null), open = (items: Moment[], i: number) => setView({ items, i });
  const last = recent[0], up = next[0], zoomed = ex.win.span < 86400;
  return (
    <>
      <ClockStage ref={ex.handle} window={ex.win} selected={sheet} intro className="hero">
        <div className="hero-top">{zoomed ? <Breadcrumbs ex={ex} /> : <>ONE DAY · <span className="num">86,400</span> SECONDS</>}</div>
        <ExplorerDial ex={ex} className="hero-clock">
          <div className="clock-face">
            {live?.image && <div className="face-photo" key={live.versionId}><img src={imageUrl(live.image.id)} alt="" /></div>}
            <div className="face-main"><LiveDigits initial={initialSecond} /><div className="face-sub"><span className="live-dot" />UTC · LIVE</div>
              <div className="face-story" aria-live="polite">{live && <button type="button" key={live.versionId} onClick={(e) => { e.stopPropagation(); open([live, ...recent.filter((m) => m.second !== live.second)], 0); }}>{live.headline}</button>}</div></div>
          </div>
        </ExplorerDial>
        <div className="hero-copy">
          <h1 className="hero-h"><span>{site.headline[0]}</span><span>{site.headline[1]}</span></h1>
          <div className="hero-cta"><Link href="/claim" className="btn btn-gold">Claim a second</Link><Link href="/explore" className="link">Explore moments <span className="arrow" aria-hidden="true">↗</span></Link></div>
          <p className="hero-count num">{count > 0 ? `${count.toLocaleString("en-US")} ${demo ? "sample moments" : count === 1 ? "moment claimed" : "moments claimed"}` : "Be the first to leave a mark."}</p>
        </div>
        <div className="near">
          {last ? <button type="button" onClick={() => open(recent, 0)}><span className="near-l">Just passed, <span className="num">{formatSecond(last.second)}</span></span><span className="near-t">{last.headline}</span></button> : <span className="near-gap" />}
          <NearTimeline />
          {up ? <button type="button" onClick={() => open(next, 0)}><span className="near-l">Next in <Ticking render={(_, e) => formatCountdown(nextOccurrence(up.second, e) - e)} /></span><span className="near-t">{up.headline}</span></button> : <span />}
        </div>
        <p className="local">{zone && <>Your time · <Ticking render={(_, e) => formatLocal(e, zone, f === "12h")} /></>}</p>
      </ClockStage>
      <SecondSheet second={sheet} onClose={() => setSheet(null)} onChange={setSheet} onView={(m) => { setSheet(null); open([m], 0); }} />
      <StoryViewer items={view?.items ?? []} index={view?.i ?? null} onIndex={(i) => setView((v) => v && { ...v, i })} onClose={() => setView(null)} video={video} />
    </>
  );
}
