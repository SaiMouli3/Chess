import { SECONDS_PER_DAY, pad } from "@/lib/time";
/** Radii as a fraction of the clock's outer radius. Shared by the WebGL dial, the 2D dial and hit testing. */
export const R = { tickOut: 0.925, tickIn: 0.885, hourIn: 0.862, orbit: 0.845, label: 0.785, innerRing: 0.705, hitIn: 0.66, hitOut: 1.08 } as const;
export const TAU = Math.PI * 2;

/** The portion of the day currently spread around the dial. span is 86400 (day), 3600 (hour) or 60 (minute). */
export interface Window { start: number; span: number }
export const DAY: Window = { start: 0, span: SECONDS_PER_DAY };
export const hourWindow = (s: number): Window => ({ start: Math.floor(s / 3600) * 3600, span: 3600 });
export const minuteWindow = (s: number): Window => ({ start: Math.floor(s / 60) * 60, span: 60 });

export const angleOf = (second: number, w: Window) => ((second - w.start) / w.span) * TAU;
/** dx, dy are pixels from the centre, y down. Returns the exact second under the pointer, or null off the ring. */
export function pick(dx: number, dy: number, radius: number, w: Window): number | null {
  const r = Math.hypot(dx, dy) / radius;
  if (r < R.hitIn || r > R.hitOut) return null;
  const a = (Math.atan2(dx, -dy) + TAU) % TAU;
  return Math.min(w.start + w.span - 1, Math.floor(w.start + (a / TAU) * w.span + 1e-9));
}
/** Dial numerals: centred on tick marks for the day, minutes and seconds. */
export function labels(w: Window, dense = true): { text: string; angle: number; major: boolean }[] {
  const n = w.span === SECONDS_PER_DAY ? 24 : 60, step = w.span === SECONDS_PER_DAY ? (dense ? 1 : 3) : 5;
  const out = [];
  for (let i = 0; i < n; i += step) out.push({ text: pad(i), angle: (i / n) * TAU, major: i % (n === 24 ? 6 : 15) === 0 });
  return out;
}
export function drawLabels(ctx: any, cx: number, cy: number, radius: number, w: Window, opts: { alpha?: number; font?: string; dense?: boolean } = {}) {
  ctx.save();
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const size = radius * (opts.dense === false ? 0.06 : 0.044);
  for (const l of labels(w, opts.dense)) {
    ctx.font = `${size}px ${opts.font ?? "GeistMono, monospace"}`;
    ctx.globalAlpha = (opts.alpha ?? 1) * (l.major ? 0.95 : 0.55);
    ctx.fillStyle = l.major ? "#EBDDBE" : "#A8A69F";
    ctx.fillText(l.text, cx + Math.sin(l.angle) * radius * R.label, cy - Math.cos(l.angle) * radius * R.label);
  }
  ctx.restore();
}
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOut = (t: number) => { const x = clamp01(t); return x * x * x * (x * (6 * x - 15) + 10); };
/** Zoom interpolates span geometrically, so every level feels the same speed, and anchors on the target angle. */
export function lerpWindow(a: Window, b: Window, t: number): Window {
  if (t >= 1) return b;
  if (a.span === b.span) return { span: a.span, start: a.start + (b.start - a.start) * t };
  const span = a.span * Math.pow(b.span / a.span, t);
  const k = (a.span - span) / (a.span - b.span);
  return { span, start: a.start + (b.start - a.start) * k };
}
