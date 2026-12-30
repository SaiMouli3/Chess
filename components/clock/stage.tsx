"use client";
import { createContext, useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import type { ClockEngine, Intro } from "@/lib/clock/engine";
import { drawDial } from "@/lib/clock/draw2d";
import { angleOf, clamp01, DAY, easeInOut, lerpWindow, TAU, type Window } from "@/lib/clock/geometry";
import { useAvailability } from "@/lib/client/availability";
import { nowSecond, startSync } from "@/lib/client/time-sync";
import { useReducedMotion } from "@/lib/client/prefs";

export interface ClockHandle { pulse(s: number, ms?: number): void; sweep(s: number, ms?: number): void; dim(v: number): void; focus(s: number, v: number): void; hover(s: number | null, span?: number): void; skipIntro(): void }
interface Ctx { slot: (el: HTMLDivElement | null) => void; plate: Ref<HTMLImageElement>; canvas: Ref<HTMLCanvasElement>; gl: boolean }
const StageContext = createContext<Ctx | null>(null);

interface Props { children: ReactNode; className?: string; window?: Window; selected?: number | null; ref?: Ref<ClockHandle>; intro?: boolean; parallax?: boolean; onReady?: () => void }
type Two = { win: Window; from: Window; to: Window; at: number; hover: { s: number; span: number } | null; pulse: { s: number; at: number; ms: number } | null; sweep: { s: number; at: number; ms: number } | null; dim: number; dimTo: number; dirty: boolean };

/** Without a graphics card the browser would compute every pixel on the processor and freeze the page, so the 2D clock is the better one. */
let gpu: boolean | undefined;
function hasGpu(): boolean {
  if (gpu !== undefined) return gpu;
  const c = document.createElement("canvas"), g = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true }); if (!g) return (gpu = false);
  const x = g.getExtension("WEBGL_debug_renderer_info"), name = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension("WEBGL_lose_context")?.loseContext();
  return (gpu = !/swiftshader|llvmpipe|software|basic render/i.test(name));
}

/**
 * Hosts the timepiece. The 2D version is always there first: server-rendered plate, then live data.
 * WebGL loads afterwards and takes over only if it proves it can run. Neither path touches React per frame.
 */
export function ClockStage({ children, className, window: win = DAY, selected = null, ref, intro = false, parallax = true, onReady }: Props) {
  const root = useRef<HTMLDivElement>(null), glCanvas = useRef<HTMLCanvasElement>(null), slotEl = useRef<HTMLDivElement | null>(null), canvas = useRef<HTMLCanvasElement>(null), plate = useRef<HTMLImageElement>(null);
  const engine = useRef<ClockEngine | null>(null), av = useAvailability(), reduced = useReducedMotion(), [gl, setGl] = useState(false);
  const two = useRef<Two>({ win, from: win, to: win, at: 0, hover: null, pulse: null, sweep: null, dim: 0, dimTo: 0, dirty: true });
  const latest = useRef({ win, selected, av, reduced, onReady, claims: [] as number[] }); latest.current = { ...latest.current, win, selected, av, reduced, onReady };

  useImperativeHandle(ref, () => ({
    pulse(s, ms = 2200) { engine.current?.pulse(s, ms); two.current.pulse = { s, at: performance.now(), ms }; },
    sweep(s, ms = 1100) { engine.current?.sweep(s, ms); two.current.sweep = { s, at: performance.now(), ms }; },
    dim(v) { engine.current?.dim(v); two.current.dimTo = v; }, focus(s, v) { engine.current?.focus(s, v); },
    hover(s, span = 300) { engine.current?.setHover(s, span); two.current.hover = s === null ? null : { s, span }; two.current.dirty = true; }, skipIntro() { engine.current?.skip(); document.documentElement.removeAttribute("data-intro"); },
  }), []);

  const layout = useCallback(() => {
    const r = root.current, s = slotEl.current; if (!r || !s) return;
    const a = r.getBoundingClientRect(), b = s.getBoundingClientRect();
    engine.current?.setLayout({ width: a.width, height: a.height, cx: b.left - a.left + b.width / 2, cy: b.top - a.top + b.height / 2, diameter: b.width });
    two.current.dirty = true;
  }, []);

  // data, window, selection
  useEffect(() => { latest.current.claims = av.claimed.indices(); engine.current?.setData(av.claimed, av.pending); two.current.dirty = true; }, [av]);
  useEffect(() => {
    engine.current?.setWindow(win); const t = two.current;
    if (win.start !== t.to.start || win.span !== t.to.span) { t.from = t.win; t.to = win; t.at = reduced ? -1e9 : performance.now(); t.dirty = true; }
  }, [win, reduced]);
  useEffect(() => { engine.current?.setSelected(selected); two.current.dirty = true; }, [selected]);

  // 2D renderer: a few frames a second at rest, full rate only while something moves
  useEffect(() => {
    if (gl) return;
    startSync(); let raf = 0, last = 0, alive = true;
    const frame = (t: number) => {
      if (!alive) return; raf = requestAnimationFrame(frame);
      const c = canvas.current, s = slotEl.current, d = two.current; if (!c || !s || document.hidden) return;
      const moving = t - d.at < 1150 || d.pulse || d.sweep || Math.abs(d.dimTo - d.dim) > 0.01, spin = d.to.span === 60 ? 33 : 200;
      if (!moving && !d.dirty && t - last < spin) return; last = t; d.dirty = false;
      const css = s.clientWidth * 1.041667, dpr = Math.min(devicePixelRatio || 1, 2), px = Math.round(css * dpr); if (px < 4) return;
      if (c.width !== px) c.width = c.height = px;
      const g = c.getContext("2d")!; g.clearRect(0, 0, px, px);
      const p = clamp01((t - d.at) / 1100), k = easeInOut(p); d.win = lerpWindow(d.from, d.to, k); if (p >= 1) d.from = d.to;
      d.dim += (d.dimTo - d.dim) * 0.12; const L = latest.current, now = nowSecond();
      let pulse = null, sweep = null;
      if (d.pulse) { const q = (t - d.pulse.at) / d.pulse.ms; if (q >= 1) d.pulse = null; else pulse = { s: d.pulse.s, t: q }; }
      if (d.sweep) { const q = (t - d.sweep.at) / d.sweep.ms; if (q >= 1.4) d.sweep = null; else sweep = { angle: angleOf(d.sweep.s, d.win) - TAU * (1 - easeInOut(q)), a: q < 1 ? Math.min(1, q * 8) : 1 - (q - 1) / 0.4 }; }
      drawDial(g, { cx: px / 2, cy: px / 2, radius: (px / 2) * 0.96, window: d.win, claimed: L.claims, pending: d.win.span <= 90 ? new Set(L.av.pending.indices(Math.floor(d.win.start), Math.ceil(d.win.start + d.win.span))) : undefined,
        now, selected: L.selected, hover: d.hover, pulse, sweep, dim: d.dim * 0.8, dense: s.clientWidth > 400, labelAlpha: p < 1 ? Math.abs(p * 2 - 1) : 1 });
    };
    raf = requestAnimationFrame(frame); void document.fonts?.load("16px GeistMono").then(() => { two.current.dirty = true; });
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [gl]);

  // WebGL
  useEffect(() => {
    let dead = false, late = 0, e: ClockEngine | null = null; const html = document.documentElement;
    const giveUp = () => { html.removeAttribute("data-intro"); setGl(false); latest.current.onReady?.(); };
    const forced = new URLSearchParams(location.search).get("renderer") ?? (() => { try { return sessionStorage.getItem("renderer"); } catch { return null; } })();
    if (forced) try { sessionStorage.setItem("renderer", forced); } catch { /* fine */ }
    const first = intro && html.dataset.intro === "1";
    // Any key, tap or scroll ends the opening at once.
    const skip = () => { engine.current?.skip(); html.removeAttribute("data-intro"); }, ways = ["keydown", "pointerdown", "wheel", "touchmove"]; if (first) for (const w of ways) window.addEventListener(w, skip, { once: true, passive: true });
    const load = async () => {
      if (forced === "canvas" || (forced !== "webgl" && !hasGpu())) return giveUp();
      try {
        const [{ ClockEngine }] = await Promise.all([import("@/lib/clock/engine"), document.fonts?.load("16px GeistMono").catch(() => {})]);
        if (dead || !glCanvas.current) return;
        const coarse = matchMedia("(pointer: coarse)").matches, low = coarse || ((navigator as any).deviceMemory ?? 8) <= 4;
        e = new ClockEngine(glCanvas.current, { now: nowSecond, quality: low ? "low" : "high", reducedMotion: latest.current.reduced, force: forced === "webgl",
          onSlow: () => { engine.current = null; e?.dispose(); e = null; try { sessionStorage.setItem("renderer", "canvas"); } catch { /* fine */ } giveUp(); },
          onFirstFrame: () => { setGl(true); if (first && html.dataset.intro) { html.dataset.intro = "2"; late = window.setTimeout(() => html.removeAttribute("data-intro"), 2300); } else html.removeAttribute("data-intro"); latest.current.onReady?.(); } });
        engine.current = e; layout();
        const L = latest.current; e.setData(L.av.claimed, L.av.pending); e.setWindow(L.win, false); e.setSelected(L.selected);
        await e.warm(); if (dead) return;
        const kind: Intro = first ? "full" : "short"; e.play(kind); e.start();
        glCanvas.current.addEventListener("webglcontextlost", (x) => { x.preventDefault(); if (!dead) { engine.current = null; giveUp(); } }, { once: true });
      } catch { if (!dead) giveUp(); }
    };
    // First paint and first interaction win over the heavy renderer.
    const id = first ? window.setTimeout(load, 0) : window.setTimeout(load, 120);
    return () => { dead = true; clearTimeout(id); for (const w of ways) window.removeEventListener(w, skip); if (late) { clearTimeout(late); html.removeAttribute("data-intro"); } engine.current = null; e?.dispose(); setGl(false); };
  }, [intro, layout]);

  useEffect(() => {
    const ro = new ResizeObserver(layout); if (root.current) ro.observe(root.current); if (slotEl.current) ro.observe(slotEl.current);
    const io = new IntersectionObserver(([x]) => (x.isIntersecting ? engine.current?.start() : engine.current?.stop())); if (root.current) io.observe(root.current);
    window.addEventListener("resize", layout); void document.fonts?.ready.then(layout);
    return () => { ro.disconnect(); io.disconnect(); window.removeEventListener("resize", layout); };
  }, [layout]);
  useEffect(() => {
    if (!parallax || reduced || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = root.current!; const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(); engine.current?.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1); }, leave = () => engine.current?.setPointer(0, 0);
    el.addEventListener("pointermove", move, { passive: true }); el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [parallax, reduced, gl]);

  const ctx = useMemo<Ctx>(() => ({ slot: (el) => { slotEl.current = el; }, plate, canvas, gl }), [gl]);
  return <StageContext value={ctx}><div ref={root} className={`clock-stage ${className ?? ""}`}><canvas ref={glCanvas} className="clock-gl" aria-hidden="true" style={{ visibility: gl ? undefined : "hidden" }} />{children}</div></StageContext>;
}

/** Where the clock sits. Its box is the outer edge of the case. */
export function ClockSlot({ children, className, style, slotRef, ...rest }: { children?: ReactNode; className?: string; style?: React.CSSProperties; slotRef?: Ref<HTMLDivElement> } & React.HTMLAttributes<HTMLDivElement>) {
  const c = useContext(StageContext)!;
  const set = useCallback((el: HTMLDivElement | null) => { c.slot(el); if (typeof slotRef === "function") slotRef(el); else if (slotRef) slotRef.current = el; }, [c.slot, slotRef]); // eslint-disable-line
  return (
    <div ref={set} className={`clock-slot ${className ?? ""}`} style={style} {...rest}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={c.plate} className="clock-2d intro-hide" src="/art/clock-plate.webp" srcSet="/art/clock-plate-640.webp 640w, /art/clock-plate.webp 1200w" sizes="(max-width: 767px) 88vw, 560px" width={1200} height={1200} alt="" fetchPriority="high" style={{ opacity: c.gl ? 0 : undefined }} draggable={false} />
      <canvas ref={c.canvas} className="clock-2d intro-hide" aria-hidden="true" style={{ opacity: c.gl ? 0 : undefined }} />
      {children}
    </div>
  );
}
