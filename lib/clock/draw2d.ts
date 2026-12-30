import { formatSecond, SECONDS_PER_DAY } from "@/lib/time";
import { angleOf, clamp01, DAY, drawLabels, R, TAU, type Window } from "./geometry";

/**
 * The same timepiece on a 2D canvas: live data over the baked plate. Runs in the browser (when WebGL is
 * missing or slow) and on the server (share cards, Open Graph images, video frames).
 */
export interface Dial2D {
  cx: number; cy: number; radius: number; plate?: any; window?: Window; claimed?: number[]; pending?: Set<number>; now?: number | null;
  selected?: number | null; selectedAlpha?: number; hover?: { s: number; span: number } | null; pulse?: { s: number; t: number } | null; sweep?: { angle: number; a: number } | null;
  labels?: boolean; labelFont?: string; dense?: boolean; dim?: number; labelAlpha?: number;
}
type C = any;
const ray = (g: C, d: Dial2D, a: number, r0: number, r1: number) => { const s = Math.sin(a) * d.radius, c = -Math.cos(a) * d.radius; g.moveTo(d.cx + s * r0, d.cy + c * r0); g.lineTo(d.cx + s * r1, d.cy + c * r1); };
export function glow(g: C, x: number, y: number, r: number, rgb: string, a: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.12, `rgba(${rgb},${a * 0.6})`); gr.addColorStop(0.35, `rgba(${rgb},${a * 0.16})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
export function drawDial(g: C, d: Dial2D) {
  const { cx, cy, radius } = d, w = d.window ?? DAY, lit = 1 - (d.dim ?? 0);
  // The plate was baked with the case at 96% of its width.
  if (d.plate) { const s = (radius * 2) / 0.96; g.drawImage(d.plate, cx - s / 2, cy - s / 2, s, s); }
  g.save();
  const u = radius / 250, line = (width: number, color: string, alpha: number, fn: () => void) => { g.beginPath(); fn(); g.lineWidth = Math.max(0.6, width * u); g.strokeStyle = color; g.globalAlpha = alpha * lit; g.stroke(); };
  const isSec = w.span <= 90, isDay = w.span > 20000, step = isDay ? 300 : w.span > 90 ? 60 : 1;
  if (d.hover) { const a = angleOf(d.hover.s + d.hover.span / 2, w) - Math.PI / 2, half = Math.max((d.hover.span / w.span) * TAU * 0.5, 0.02); g.beginPath(); g.arc(cx, cy, radius * 0.83, a - half, a + half); g.lineWidth = radius * 0.19; g.strokeStyle = "#FFF4D9"; g.globalAlpha = 0.09; g.stroke(); }
  if (!isSec) {
    const first = Math.ceil(w.start / step) * step, end = w.start + w.span;
    const major = isDay ? 3600 : 300, mid = isDay ? 900 : 60;
    line(0.9, "#737570", 0.62, () => { for (let s = first; s < end; s += step) if (s % mid) ray(g, d, angleOf(s, w), 0.897, R.tickOut); });
    line(1, "#8a8b84", 0.8, () => { for (let s = first; s < end; s += step) if (s % mid === 0 && s % major) ray(g, d, angleOf(s, w), R.tickIn, R.tickOut); });
    line(1.5, "#D6B77A", 0.95, () => { for (let s = first; s < end; s += step) if (s % major === 0) ray(g, d, angleOf(s, w), R.hourIn, R.tickOut); });
    line(0.6, "#737570", 0.45, () => g.arc(cx, cy, radius * R.orbit, 0, TAU));
    const claims = d.claimed ?? [];
    g.globalAlpha = lit * Math.max(0.35, Math.min(1, 1400 / Math.max(1, claims.length)));
    g.fillStyle = "#D6B77A";
    for (const s of claims) { if (s < w.start || s >= end) continue; const a = angleOf(s + 0.5, w); g.beginPath(); g.arc(cx + Math.sin(a) * radius * R.orbit, cy - Math.cos(a) * radius * R.orbit, Math.max(1.1, 1.7 * u), 0, TAU); g.fill(); }
  } else {
    const have = new Set(d.claimed ?? []);
    for (let i = 0; i < w.span; i++) {
      const s = w.start + i, a0 = ((i + 0.16) / w.span) * TAU - Math.PI / 2, a1 = ((i + 0.84) / w.span) * TAU - Math.PI / 2;
      g.beginPath(); g.arc(cx, cy, radius * R.tickOut, a0, a1); g.arc(cx, cy, radius * R.orbit, a1, a0, true); g.closePath();
      const c = have.has(s), p = d.pending?.has(s);
      g.globalAlpha = lit * (c ? 1 : p ? 0.35 : 0.12); g.fillStyle = c || p ? "#D6B77A" : "#737570"; g.fill();
      if (d.selected === s) { g.globalAlpha = lit; g.strokeStyle = "#FFF4D9"; g.lineWidth = 2 * u; g.stroke(); }
      else if (!c) { g.globalAlpha = 0.55 * lit; g.strokeStyle = "#737570"; g.lineWidth = Math.max(0.6, 0.9 * u); g.stroke(); }
    }
  }
  if (d.labels !== false) drawLabels(g, cx, cy, radius, w, { alpha: lit * (d.labelAlpha ?? 1), font: d.labelFont, dense: d.dense ?? radius > 200 });
  if (d.sweep && d.sweep.a > 0) {
    const L = 1.3, from = d.sweep.angle - L - Math.PI / 2, gr = g.createConicGradient(from, cx, cy);
    for (let i = 0; i <= 10; i++) gr.addColorStop((i / 10) * (L / TAU), `rgba(240,214,161,${0.55 * d.sweep.a * Math.pow(i / 10, 3)})`);
    gr.addColorStop(L / TAU + 0.0005, "rgba(240,214,161,0)"); gr.addColorStop(1, "rgba(240,214,161,0)");
    g.globalAlpha = 1; g.beginPath(); g.arc(cx, cy, radius * 0.88, from, from + L); g.lineWidth = radius * 0.085; g.strokeStyle = gr; g.stroke();
  }
  const inWin = (s: number) => s >= w.start && s < w.start + w.span;
  if (d.selected != null && inWin(d.selected)) {
    const a = angleOf(d.selected + 0.5, w), x = cx + Math.sin(a) * radius * R.orbit, y = cy - Math.cos(a) * radius * R.orbit, al = d.selectedAlpha ?? 1;
    g.globalAlpha = al; glow(g, x, y, radius * 0.22, "240,206,146", 0.75);
    g.beginPath(); ray(g, d, a, 0.745, isSec ? 0.835 : 0.938); g.lineWidth = Math.max(1, 2 * u); g.strokeStyle = "#F0D6A1"; g.stroke();
  }
  if (d.pulse && inWin(d.pulse.s)) {
    const a = angleOf(d.pulse.s + 0.5, w), x = cx + Math.sin(a) * radius * R.orbit, y = cy - Math.cos(a) * radius * R.orbit, t = clamp01(d.pulse.t);
    g.globalAlpha = 1; glow(g, x, y, radius * 0.2, "255,226,170", (1 - t) * 0.9);
    g.globalAlpha = (1 - t) * 0.5; g.beginPath(); g.arc(x, y, radius * 0.24 * (1 - Math.pow(1 - t, 3)), 0, TAU); g.strokeStyle = "#F0D6A1"; g.lineWidth = 1.2 * u; g.stroke();
  }
  if (d.now != null && inWin(d.now)) {
    const a = angleOf(d.now, w);
    g.beginPath(); ray(g, d, a, 0.715, 0.944); g.globalAlpha = lit; g.strokeStyle = "#FFF4D9"; g.lineWidth = Math.max(1, 1.6 * u); g.stroke();
    glow(g, cx + Math.sin(a) * radius * R.orbit, cy - Math.cos(a) * radius * R.orbit, radius * 0.075, "255,244,217", 0.9 * lit);
  }
  g.restore();
}
export const describeSecond = (s: number) => `${formatSecond(s)} UTC, second ${(s + 1).toLocaleString("en-US")} of ${SECONDS_PER_DAY.toLocaleString("en-US")}`;
