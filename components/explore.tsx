"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { categories, categoryLabels, type Category } from "@/config/site";
import { Breadcrumbs, ExplorerDial, useExplorer } from "@/components/clock/explorer";
import { LiveDigits, StaticDigits } from "@/components/clock/digits";
import { ClockStage } from "@/components/clock/stage";
import { TimeSearch } from "@/components/clock/time-search";
import { MomentCard } from "@/components/story/moment-card";
import { SecondSheet } from "@/components/story/second-sheet";
import { StoryViewer } from "@/components/story/viewer";
import { useAvailability } from "@/lib/client/availability";
import { ApiError, api } from "@/lib/client/api";
import { timeFormat, useReducedMotion } from "@/lib/client/prefs";
import { onSecond } from "@/lib/client/time-sync";
import { sound } from "@/lib/client/sound";
import { minuteWindow } from "@/lib/clock/geometry";
import type { Moment } from "@/lib/moment";
import { formatSecond, pad } from "@/lib/time";

type View = "clock" | "grid" | "stories";
const views: [View, string][] = [["clock", "Clock"], ["grid", "Grid"], ["stories", "Stories"]];
export function Explore({ initial, initialView, video }: { initial: { items: Moment[]; more: boolean }; initialView: View; video: boolean }) {
  const [view, setView] = useState<View>(initialView), [sheet, setSheet] = useState<number | null>(null), ex = useExplorer(setSheet), tf = timeFormat.use(), reduced = useReducedMotion();
  const [story, setStory] = useState<{ items: Moment[]; i: number } | null>(null), [travel, setTravel] = useState<number | null>(null), [note, setNote] = useState(""), seen = useRef<number[]>([]);
  const show = (v: View) => { setView(v); history.replaceState(null, "", v === "clock" ? "/explore" : `/explore?view=${v}`); };
  const find = (s: number) => { ex.go(minuteWindow(s)); setTimeout(() => setSheet(s), view === "clock" && !reduced ? 1000 : 0); };
  const wander = async () => {
    setNote("");
    try {
      const { moment } = await api<{ moment: Moment | null }>(`/api/moments/random?not=${seen.current.join(",")}`);
      if (!moment) { setNote("No stories are public yet. Yours could be the first."); return; }
      seen.current = [...seen.current, moment.second].slice(-40); setStory(null);
      if (view === "clock" && !reduced) { setTravel(moment.second); ex.reset(); ex.handle.current?.sweep(moment.second, 1100); await new Promise((r) => setTimeout(r, 1200)); ex.handle.current?.pulse(moment.second); sound.select(); await new Promise((r) => setTimeout(r, 550)); }
      setStory({ items: [moment], i: 0 }); setTravel(null);
    } catch (e) { setNote((e as ApiError).message); }
  };
  return (
    <div className="page pb-0!">
      <div className="wrap">
        <div className="grid gap-7 md:grid-cols-[1fr_minmax(280px,360px)] md:items-end"><h1 className="h1">Every second has a story.</h1><TimeSearch onFind={find} /></div>
        <div className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line">
          <div className="tabs" role="group" aria-label="View">{views.map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => show(k)}>{l}</button>)}</div>
          <div className="flex items-center gap-6"><button type="button" className="link" onClick={wander}>Take me somewhere in time <span className="arrow" aria-hidden="true">↗</span></button><button type="button" className="lab num min-h-11 bg-transparent border-0 hidden sm:block" onClick={() => timeFormat.set(tf === "24h" ? "12h" : "24h")} aria-label={`Switch to ${tf === "24h" ? "12" : "24"}-hour time`}>{tf === "24h" ? "24 h" : "12 h"}</button></div>
        </div>
        {note && <p className="notice mt-6" role="status">{note}</p>}
      </div>
      {view === "clock" && <ClockStage ref={ex.handle} window={ex.win} selected={sheet ?? travel} className="xclock">
        <Breadcrumbs ex={ex} className="mb-5" />
        <ExplorerDial ex={ex} className="xdial"><div className="clock-face">{travel !== null ? <StaticDigits second={travel} /> : <LiveDigits />}<div className="face-sub">{travel === null && <span className="live-dot" />}{travel !== null ? "TRAVELLING" : "UTC · LIVE"}</div></div></ExplorerDial>
        <ZoomPicker ex={ex} onOpen={setSheet} /><Legend />
      </ClockStage>}
      {view === "grid" && <Grid onOpen={setSheet} find={ex.win.span === 60 ? ex.win.start : null} />}
      {view === "stories" && <Stories initial={initial} onOpen={(items, i) => setStory({ items, i })} />}
      <SecondSheet second={sheet} onClose={() => setSheet(null)} onChange={(s) => { ex.go(minuteWindow(s)); setSheet(s); }} onView={(m) => { setSheet(null); setStory({ items: [m], i: 0 }); }} />
      <StoryViewer items={story?.items ?? []} index={story?.i ?? null} onIndex={(i) => setStory((s) => s && { ...s, i })} onClose={() => setStory(null)} video={video} />
    </div>
  );
}
function Legend() { const n = useAvailability(), c = n.claimed.count(); return <div className="legend"><span style={{ "--c": "#737570" } as any} className="tag num">Available {n.ready && (86400 - c - n.pending.count()).toLocaleString("en-US")}</span><span style={{ "--c": "#D6B77A" } as any} className="tag num">Claimed {n.ready && c.toLocaleString("en-US")}</span><span style={{ "--c": "#F0D6A1" } as any} className="tag">Selected</span><span style={{ "--c": "#FFF4D9" } as any} className="tag">Current</span></div>; }

/** The same journey without aiming at a ring: three plain selects. */
function ZoomPicker({ ex, onOpen }: { ex: ReturnType<typeof useExplorer>; onOpen: (s: number) => void }) {
  const [h, setH] = useState(0), [m, setM] = useState(0), [s, setS] = useState(0);
  useEffect(() => { if (ex.win.span < 86400) { setH(Math.floor(ex.win.start / 3600)); if (ex.win.span === 60) setM(Math.floor((ex.win.start % 3600) / 60)); } }, [ex.win]);
  const sel = (label: string, n: number, v: number, on: (x: number) => void) => <select aria-label={label} className="input num" value={v} onChange={(e) => on(+e.target.value)}>{Array.from({ length: n }, (_, i) => <option key={i} value={i}>{pad(i)}</option>)}</select>;
  return <div className="zpick">{sel("Hour", 24, h, (x) => { setH(x); ex.go({ start: x * 3600, span: 3600 }); })}{sel("Minute", 60, m, (x) => { setM(x); ex.go({ start: h * 3600 + x * 60, span: 60 }); })}{sel("Second", 60, s, setS)}<button className="btn btn-line btn-sm" onClick={() => { const t = h * 3600 + m * 60 + s; ex.go(minuteWindow(t)); onOpen(t); }}>Open</button></div>;
}

/** Whole day on one canvas (24 rows of 60 minutes), then real buttons for the sixty seconds of a chosen minute. */
function Grid({ onOpen, find }: { onOpen: (s: number) => void; find: number | null }) {
  const av = useAvailability(), wrap = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), [minute, setMinute] = useState<number | null>(find !== null ? Math.floor(find / 60) : null), [hov, setHov] = useState<number | null>(null), [now, setNow] = useState(-1), panel = useRef<HTMLDivElement>(null);
  useEffect(() => onSecond((s) => setNow(s)), []);
  useEffect(() => { if (find !== null) setMinute(Math.floor(find / 60)); }, [find]);
  const nowMin = Math.floor(now / 60);
  const paint = useCallback(() => {
    const c = cv.current, w = wrap.current?.clientWidth ?? 0; if (!c || !w) return; const d = Math.min(devicePixelRatio || 1, 2), left = 34, cell = (w - left) / 60, rh = Math.max(15, Math.min(24, cell * 1.35)), h = rh * 24 + 2; c.style.height = `${h}px`; c.width = w * d; c.height = h * d;
    const g = c.getContext("2d")!; g.scale(d, d); g.font = "11px GeistMono, monospace"; g.textBaseline = "middle";
    for (let i = 0; i < 1440; i++) { const x = left + (i % 60) * cell, y = Math.floor(i / 60) * rh, n = av.claimed.count(i * 60, i * 60 + 60), gap = cell > 9 ? 1.5 : 0.75;
      g.fillStyle = "#1b1c1d"; g.fillRect(x + gap, y + gap, cell - gap * 2, rh - gap * 2);
      // Fill height is the true share of claimed seconds, with a 2 pixel floor so a single claim can be seen.
      if (n) { const fh = Math.max(2, (rh - gap * 2) * (n / 60)); g.fillStyle = "#D6B77A"; g.fillRect(x + gap, y + rh - gap - fh, cell - gap * 2, fh); }
      if (i === nowMin || i === minute || i === hov) { g.strokeStyle = i === minute ? "#F0D6A1" : i === nowMin ? "#FFF4D9" : "#A8A69F"; g.lineWidth = 1.5; g.strokeRect(x + gap, y + gap, cell - gap * 2, rh - gap * 2); } }
    g.fillStyle = "#85847F"; for (let k = 0; k < 24; k++) g.fillText(pad(k), 2, k * rh + rh / 2 + 0.5);
  }, [av, nowMin, minute, hov]);
  useEffect(() => { paint(); const ro = new ResizeObserver(paint); ro.observe(wrap.current!); return () => ro.disconnect(); }, [paint]);
  const at = (e: React.MouseEvent) => { const r = cv.current!.getBoundingClientRect(), cell = (r.width - 34) / 60, x = Math.floor((e.clientX - r.left - 34) / cell), y = Math.floor((e.clientY - r.top) / (r.height / 24)); return x < 0 || x > 59 || y < 0 || y > 23 ? null : y * 60 + x; };
  const label = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const pickMin = (m: number) => { setMinute(m); sound.select(); setTimeout(() => panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60); };
  const key = (e: React.KeyboardEvent) => { const d = ({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: 60, ArrowUp: -60 } as any)[e.key]; if (d) { e.preventDefault(); setHov((h) => ((h ?? minute ?? 0) + d + 1440) % 1440); } if ((e.key === "Enter" || e.key === " ") && hov !== null) { e.preventDefault(); pickMin(hov); } };
  return (
    <div className="wrap py-8 pb-24"><div className="flex flex-wrap justify-between gap-3 mb-4"><Legend /><p className="lab num" aria-live="polite">{hov !== null ? `${label(hov)}, ${av.claimed.count(hov * 60, hov * 60 + 60)} of 60 claimed` : "Each row is an hour. Each cell is a minute."}</p></div>
      <div ref={wrap}><canvas ref={cv} className="w-full cursor-pointer block" tabIndex={0} role="application" aria-label="Every minute of the day. Arrow keys move, Enter opens a minute." onKeyDown={key} onMouseMove={(e) => { const m = at(e); if (m !== hov) setHov(m); }} onMouseLeave={() => setHov(null)} onClick={(e) => { const m = at(e); if (m !== null) pickMin(m); }} /></div>
      {minute !== null && <div ref={panel} className="fade mt-8 border-t border-line pt-6"><div className="flex items-baseline justify-between"><h2 className="h3 num">{label(minute)}</h2><p className="lab num">{av.claimed.count(minute * 60, minute * 60 + 60)} of 60 claimed</p></div>
        <div className="secs">{Array.from({ length: 60 }, (_, i) => { const s = minute * 60 + i, c = av.claimed.has(s), p = av.pending.has(s); return <button key={i} type="button" className="num" data-s={c ? "c" : p ? "p" : "a"} data-now={now === s || undefined} aria-label={`${formatSecond(s)}, ${c ? "claimed" : p ? "on hold" : "available"}`} onClick={() => onOpen(s)}>{pad(i)}</button>; })}</div></div>}
    </div>
  );
}

const sorts = [["recent", "Recently claimed"], ["upcoming", "Upcoming"], ["viewed", "Most viewed"]] as const;
function Stories({ initial, onOpen }: { initial: { items: Moment[]; more: boolean }; onOpen: (items: Moment[], i: number) => void }) {
  const [cat, setCat] = useState<Category | null>(null), [sort, setSort] = useState<(typeof sorts)[number][0]>("recent"), [data, setData] = useState(initial), [state, set] = useState<"idle" | "busy" | "error">("idle"), first = useRef(true), req = useRef(0);
  const load = useCallback(async (offset: number, prev: Moment[]) => { const id = ++req.current; set("busy"); try { const r = await api<{ items: Moment[]; more: boolean }>(`/api/moments?sort=${sort}&offset=${offset}${cat ? `&category=${cat}` : ""}`); if (id !== req.current) return; setData({ items: [...prev, ...r.items.filter((m) => !prev.some((x) => x.versionId === m.versionId))], more: r.more }); set("idle"); } catch { if (id === req.current) set("error"); } }, [cat, sort]);
  useEffect(() => { if (first.current) { first.current = false; return; } void load(0, []); }, [load]);
  return (
    <div className="wrap py-8 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 mb-9"><div className="tabs -mx-3" role="group" aria-label="Category"><button aria-pressed={cat === null} onClick={() => setCat(null)}>All moments</button>{categories.filter((c) => c !== "other").map((c) => <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}>{categoryLabels[c]}</button>)}</div>
        <select className="input w-auto!" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>{sorts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      {state === "error" && <div className="notice bad mb-8 flex flex-wrap items-center gap-4" role="alert">The stories did not load. <button className="link" onClick={() => load(0, [])}>Try again</button></div>}
      {data.items.length === 0 && state === "idle" ? <div className="py-20 text-center"><p className="h2">{cat ? "Nothing here yet." : "The day is still quiet."}</p><p className="lead mx-auto mt-4">Be the first to leave a mark.</p><a className="btn btn-gold mt-8" href="/claim">Claim a second</a></div>
        : <div className="mgrid" aria-busy={state === "busy"} style={{ opacity: state === "busy" ? 0.55 : 1, transition: "opacity .2s" }}>{data.items.map((m, i) => <MomentCard key={m.versionId} m={m} onOpen={() => onOpen(data.items, i)} meta={sort === "viewed" && m.views ? `${m.views} ${m.views === 1 ? "view" : "views"}` : undefined} />)}</div>}
      {data.more && <div className="mt-14 text-center"><button className="btn btn-line" disabled={state === "busy"} onClick={() => load(data.items.length, data.items)}>Show more</button></div>}
    </div>
  );
}
