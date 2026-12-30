"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { ClockSlot, type ClockHandle } from "./stage";
import { DAY, hourWindow, minuteWindow, pick, type Window } from "@/lib/clock/geometry";
import { useAvailability } from "@/lib/client/availability";
import { useFormat } from "@/lib/client/prefs";
import { sound } from "@/lib/client/sound";
import { track } from "@/lib/client/analytics";
import { formatSecond, fromSecond, pad } from "@/lib/time";

const segment = (w: Window) => (w.span === 86400 ? 3600 : w.span === 3600 ? 60 : 1);
const snap = (s: number, seg: number) => Math.floor(s / seg) * seg;

export function useExplorer(open: (second: number) => void) {
  const [win, setWin] = useState<Window>(DAY), handle = useRef<ClockHandle>(null);
  const go = useCallback((w: Window) => { setWin((c) => { if (c.start !== w.start || c.span !== w.span) sound.zoom(); return w; }); track("clock_interaction", undefined, { once: true }); }, []);
  const choose = useCallback((s: number, w: Window) => { if (w.span === 86400) go(hourWindow(s)); else if (w.span === 3600) go(minuteWindow(s)); else { sound.select(); open(s); } }, [go, open]);
  const up = useCallback(() => setWin((w) => (w.span === 60 ? hourWindow(w.start) : DAY)), []);
  return { win, go, choose, up, handle, reset: useCallback(() => go(DAY), [go]) };
}
export type Explorer = ReturnType<typeof useExplorer>;

/** The dial as a control: hover, tap, or arrow keys. */
export function ExplorerDial({ ex, children, className, style }: { ex: Explorer; children?: ReactNode; className?: string; style?: React.CSSProperties }) {
  const el = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null), av = useAvailability(), fmt = useFormat();
  const [hot, setHot] = useState<number | null>(null), [cursor, setCursor] = useState<number | null>(null), { win, handle } = ex, seg = segment(win);
  useEffect(() => { setHot(null); setCursor((c) => (c === null ? null : win.start)); handle.current?.hover(null); }, [win, handle]);
  const active = hot ?? cursor;
  useEffect(() => { handle.current?.hover(active, seg); }, [active, seg, handle]);
  const at = (e: { clientX: number; clientY: number }) => { const r = el.current!.getBoundingClientRect(); return pick(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, r.width / 2, win); };
  const info = useMemo(() => active === null ? null : describe(active, seg, av.claimed.count(active, active + seg), av.pending.has(active) && seg === 1, fmt), [active, seg, av, fmt]);
  const move = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return; const s = at(e); const v = s === null ? null : snap(s, seg); if (v !== hot) { setHot(v); if (v !== null) sound.tick(); }
    const r = el.current!.getBoundingClientRect(); if (tip.current) tip.current.style.transform = `translate(${Math.round(e.clientX - r.left + 18)}px, ${Math.round(e.clientY - r.top + 18)}px)`;
  };
  const key = (e: React.KeyboardEvent) => {
    const n = win.span / seg, i = cursor === null ? -1 : (cursor - win.start) / seg, set = (j: number) => { e.preventDefault(); setHot(null); setCursor(win.start + ((j + n) % n) * seg); };
    if (e.key === "ArrowRight" || e.key === "ArrowDown") set(i + 1); else if (e.key === "ArrowLeft" || e.key === "ArrowUp") set(i < 0 ? n - 1 : i - 1);
    else if (e.key === "PageDown") set(i + (n === 24 ? 6 : 15)); else if (e.key === "PageUp") set(i - (n === 24 ? 6 : 15)); else if (e.key === "Home") set(0); else if (e.key === "End") set(n - 1);
    else if ((e.key === "Enter" || e.key === " ") && cursor !== null) { e.preventDefault(); ex.choose(cursor, win); } else if ((e.key === "Escape" || e.key === "Backspace") && win.span < 86400) { e.preventDefault(); ex.up(); }
  };
  return (
    <ClockSlot slotRef={el} className={`dial ${hot !== null ? "dial-hot" : ""} ${className ?? ""}`} style={style} tabIndex={0} role="slider" aria-label="Clock navigator. Use arrow keys to move, Enter to open, Escape to go back."
      aria-valuemin={0} aria-valuemax={86399} aria-valuenow={cursor ?? win.start} aria-valuetext={info ? `${info.title}. ${info.line}` : "Whole day"} onPointerMove={move} onPointerLeave={() => setHot(null)} onKeyDown={key} onBlur={() => setCursor(null)}
      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setCursor(win.start); }} onClick={(e) => { const s = at(e); if (s !== null) ex.choose(s, win); }}>
      {children}
      {info && hot !== null && <div ref={tip} className="dial-tip" aria-hidden="true"><span className="num">{info.title}</span><span>{info.line}</span></div>}
    </ClockSlot>
  );
}
function describe(s: number, seg: number, n: number, pending: boolean, fmt: (n: number) => string) {
  const count = `${n.toLocaleString("en-US")} claimed, ${(seg - n).toLocaleString("en-US")} open`;
  if (seg === 1) return { title: fmt(s), line: n ? "Claimed" : pending ? "On hold" : "Available" };
  return { title: `${formatSecond(s).slice(0, seg === 60 ? 5 : 5)} to ${formatSecond(s + seg - 1)}`, line: count };
}

export function Breadcrumbs({ ex, className }: { ex: Explorer; className?: string }) {
  const { h, m } = fromSecond(ex.win.start), span = ex.win.span;
  return (
    <nav aria-label="Zoom level" className={`crumbs num ${className ?? ""}`}>
      <button type="button" onClick={ex.reset} aria-current={span === 86400 || undefined}>Day</button>
      {span <= 3600 && <><span aria-hidden="true">/</span><button type="button" onClick={() => ex.go(hourWindow(ex.win.start))} aria-current={span === 3600 || undefined}>{h % 12 || 12} {h < 12 ? "AM" : "PM"}</button></>}
      {span <= 60 && <><span aria-hidden="true">/</span><button type="button" aria-current="true" onClick={() => {}}>{pad(m)} {m === 1 ? "minute" : "minutes"}</button></>}
      {span < 86400 && <button type="button" className="crumb-live" onClick={ex.reset}>Return to live</button>}
    </nav>
  );
}
