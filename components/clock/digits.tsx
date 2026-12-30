"use client";
import { useEffect, useRef } from "react";
import { onSecond } from "@/lib/client/time-sync";
import { timeFormat } from "@/lib/client/prefs";
import { fromSecond, pad } from "@/lib/time";

const split = (s: number, h12: boolean) => { const { h, m, s: x } = fromSecond(s); return [pad(h12 ? h % 12 || 12 : h), pad(m), pad(x), h12 ? (h < 12 ? "AM" : "PM") : ""]; };
/** Live UTC. Writes text nodes directly, so the page does not re-render every second. */
export function LiveDigits({ initial, className }: { initial?: number; className?: string }) {
  const root = useRef<HTMLSpanElement>(null), f = timeFormat.use();
  useEffect(() => onSecond((s) => { const el = root.current; if (!el) return; split(s, f === "12h").forEach((v, i) => { const n = el.children[i * 2]; if (n.textContent !== v) n.textContent = v; }); }), [f]);
  const v = initial === undefined ? ["--", "--", "--", ""] : split(initial, false);
  return <span ref={root} className={`clock-digits ${className ?? ""}`} role="timer" aria-label="Current UTC time" suppressHydrationWarning><span suppressHydrationWarning>{v[0]}</span><i>:</i><span suppressHydrationWarning>{v[1]}</span><i>:</i><span suppressHydrationWarning>{v[2]}</span><i hidden /><small suppressHydrationWarning>{v[3]}</small></span>;
}
export function StaticDigits({ second, className }: { second: number; className?: string }) {
  const f = timeFormat.use(), v = split(second, f === "12h");
  return <span className={`clock-digits ${className ?? ""}`}><span>{v[0]}</span><i>:</i><span>{v[1]}</span><i>:</i><span>{v[2]}</span>{v[3] && <small>{v[3]}</small>}</span>;
}
/** Text that depends on the clock: countdowns, local time. */
export function Ticking({ render, className, initial = "" }: { render: (second: number, epoch: number) => string; className?: string; initial?: string }) {
  const ref = useRef<HTMLSpanElement>(null), fn = useRef(render); fn.current = render;
  useEffect(() => onSecond((s, e) => { const t = fn.current(s, e); if (ref.current && ref.current.textContent !== t) ref.current.textContent = t; }), []);
  return <span ref={ref} className={`num ${className ?? ""}`} suppressHydrationWarning>{initial}</span>;
}
