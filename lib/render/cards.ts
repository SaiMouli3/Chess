import { drawDial, glow } from "@/lib/clock/draw2d";
import { formatSecond } from "@/lib/time";
import { easeInOut, easeOut, smooth, TAU, angleOf, DAY } from "@/lib/clock/geometry";

/** Share formats. Plain Canvas 2D so the browser preview and the server file are drawn by the same lines of code. */
export const formats = { story: [1080, 1920], square: [1080, 1080], wide: [1200, 630] } as const;
export type Format = keyof typeof formats;
export interface CardData { second: number; headline: string; name: string; host: string; brand: string; plate: any; photo?: any; photoSize?: { w: number; h: number } }
export interface Fonts { serif: string; sans: string; light: string; mono: string }
export const serverFonts: Fonts = { serif: "InstrumentSerif", sans: "Geist", light: "GeistLight", mono: "GeistMono" };
type C = any;

function background(g: C, w: number, h: number) {
  g.globalAlpha = 1; g.fillStyle = "#080909"; g.fillRect(0, 0, w, h);
  const r = g.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.62);
  r.addColorStop(0, "rgba(54,47,36,.55)"); r.addColorStop(0.5, "rgba(26,24,21,.35)"); r.addColorStop(1, "rgba(5,5,5,0)");
  g.fillStyle = r; g.fillRect(0, 0, w, h);
}
function coverPhoto(g: C, d: CardData, x: number, y: number, w: number, h: number, circle = false) {
  if (!d.photo) return;
  const iw = d.photoSize?.w ?? d.photo.width, ih = d.photoSize?.h ?? d.photo.height, s = Math.max(w / iw, h / ih);
  g.save(); g.beginPath(); if (circle) g.arc(x + w / 2, y + h / 2, w / 2, 0, TAU); else g.rect(x, y, w, h); g.clip();
  g.drawImage(d.photo, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s); g.restore();
}
/** Words wrap whole; a single long word is hyphen-free split only when it cannot fit. */
export function wrap(g: C, text: string, max: number, lines: number): string[] {
  const out: string[] = []; let cur = "";
  for (const word of text.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (g.measureText(next).width <= max) { cur = next; continue; }
    if (cur) out.push(cur);
    cur = word;
    while (g.measureText(cur).width > max) { let n = cur.length; while (g.measureText(cur.slice(0, n)).width > max) n--; out.push(cur.slice(0, n)); cur = cur.slice(n); }
  }
  if (cur) out.push(cur);
  if (out.length > lines) { let l = out[lines - 1]; while (g.measureText(l + "…").width > max) l = l.slice(0, -1); return [...out.slice(0, lines - 1), l.trimEnd() + "…"]; }
  return out;
}
/** Narrow the measure while the line count holds, so a last line is never a single orphan. */
function balance(g: C, text: string, max: number, lines: number): string[] {
  let best = wrap(g, text, max, lines);
  for (let m = max * 0.95; m > max * 0.5; m -= max * 0.05) { const w = wrap(g, text, m, lines + 1); if (w.length !== best.length || best.at(-1)!.endsWith("…")) break; best = w; }
  return best;
}
function digits(g: C, text: string, x: number, y: number, size: number, f: Fonts, color = "#F4F1E9") {
  g.font = `${size}px ${f.light}`; g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  const cw = size * 0.605, sw = size * 0.27, total = cw * 6 + sw * 2; let cx = x - total / 2;
  for (const ch of text) { const wd = ch === ":" ? sw : cw; g.fillText(ch, cx + wd / 2, y - (ch === ":" ? size * 0.06 : 0)); cx += wd; }
}
function label(g: C, text: string, x: number, y: number, size: number, f: Fonts, color = "#A8A69F", align = "center", track = 0.16) {
  g.font = `${size}px ${f.sans}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle";
  if ("letterSpacing" in g) g.letterSpacing = `${size * track}px`;
  g.fillText(text, x + (align === "center" ? (size * track) / 2 : 0), y);
  if ("letterSpacing" in g) g.letterSpacing = "0px";
}
function headline(g: C, text: string, x: number, y: number, size: number, max: number, lines: number, f: Fonts, align = "center") {
  g.font = `${size}px ${f.serif}`; g.fillStyle = "#F4F1E9"; g.textAlign = align; g.textBaseline = "middle";
  const rows = balance(g, text, max, lines); rows.forEach((l, i) => g.fillText(l, x, y + i * size * 1.1)); return rows.length * size * 1.1;
}
/** The photograph sits inside the inner ring, like the dial of the watch. */
function clock(g: C, d: CardData, cx: number, cy: number, r: number, f: Fonts, size = r * 0.29) {
  drawDial(g, { cx, cy, radius: r, plate: d.plate, selected: d.second, labels: true, labelFont: f.mono, dense: r > 240 });
  if (d.photo) {
    const q = r * 0.655; coverPhoto(g, d, cx - q, cy - q, q * 2, q * 2, true);
    const sh = g.createRadialGradient(cx, cy, q * 0.1, cx, cy, q); sh.addColorStop(0, "rgba(5,5,5,.58)"); sh.addColorStop(0.72, "rgba(5,5,5,.42)"); sh.addColorStop(1, "rgba(5,5,5,.88)");
    g.beginPath(); g.arc(cx, cy, q + 1, 0, TAU); g.fillStyle = sh; g.fill();
  }
  digits(g, formatSecond(d.second), cx, cy, size, f); label(g, "UTC · EVERY DAY", cx, cy + size * 0.86, Math.max(13, size * 0.17), f, "#D6B77A");
}
export function drawCard(g: C, format: Format, d: CardData, f: Fonts = serverFonts) {
  const [w, h] = formats[format]; background(g, w, h);
  if (format === "story") {
    label(g, d.brand, w / 2, 200, 30, f, "#D6B77A");
    clock(g, d, w / 2, 760, 430, f);
    label(g, "This is my second.", w / 2, 1300, 30, f, "#A8A69F", "center", 0);
    const used = headline(g, d.headline, w / 2, 1392, 84, 900, 3, f);
    label(g, d.name, w / 2, 1392 + used + 10, 32, f, "#D6B77A", "center", 0.02);
    label(g, d.host, w / 2, 1760, 28, f, "#85847F", "center", 0.04);
  } else if (format === "square") {
    clock(g, d, w / 2, 400, 312, f);
    const used = headline(g, d.headline, w / 2, 800, 62, 900, 2, f);
    label(g, d.name, w / 2, 800 + used + 4, 26, f, "#D6B77A", "center", 0.02);
    label(g, `${d.brand}  ·  ${d.host}`, w / 2, 1022, 22, f, "#85847F", "center", 0.04);
  } else {
    clock(g, d, 322, 315, 252, f);
    label(g, "This is my second.", 640, 178, 21, f, "#A8A69F", "left", 0);
    const used = headline(g, d.headline, 640, 246, 60, 490, 3, f, "left");
    label(g, d.name, 640, 246 + used, 23, f, "#D6B77A", "left", 0.02);
    label(g, `${d.brand}  ·  ${d.host}`, 640, 540, 19, f, "#85847F", "left", 0.04);
  }
}
/** Site-wide Open Graph image: no person's content. */
export function drawBrandCard(g: C, d: { plate: any; brand: string; lines: readonly string[]; second?: number }, f: Fonts = serverFonts) {
  const [w, h] = formats.wide; background(g, w, h);
  drawDial(g, { cx: 322, cy: 315, radius: 252, plate: d.plate, selected: d.second ?? 40271, labelFont: f.mono, dense: true });
  digits(g, formatSecond(d.second ?? 40271), 322, 315, 73, f); label(g, "UTC", 322, 378, 14, f, "#D6B77A");
  headline(g, d.lines[1], 640, 230, 66, 480, 3, f, "left"); label(g, d.lines[0], 640, 420, 21, f, "#A8A69F", "left", 0); label(g, d.brand, 640, 540, 21, f, "#D6B77A", "left", 0.06);
}

export const VIDEO = { w: 1080, h: 1920, fps: 30, seconds: 8 } as const;
/** One frame of the 8 second film. A pure function of time, so every render is identical. */
export function drawVideoFrame(g: C, frame: number, d: CardData, f: Fonts = serverFonts) {
  const t = frame / VIDEO.fps, { w, h } = VIDEO;
  background(g, w, h);
  const a = angleOf(d.second + 0.5, DAY), sx = Math.sin(a), sy = -Math.cos(a);
  const reveal = smooth(0.15, 1.7, t), travel = easeInOut((t - 1.5) / 2.6), settle = easeInOut((t - 4.6) / 1.7);
  // 0-2 close on the metal, 2-4 travel to the chosen time, 4-6 it lights, 6-8 pull back to the words
  const zoom = 3.1 - 0.9 * travel - 1.2 * settle + 0.14 * easeOut(t / 8), r = 430 * zoom;
  const start = a - 1.25, view = start + (a - start) * travel, off = 0.87 * (1 - settle);
  const cx = w / 2 - Math.sin(view) * r * off, cy = h * (0.5 - 0.105 * settle) + Math.cos(view) * r * off;
  const lit = smooth(3.9, 4.6, t), sweep = smooth(2.2, 4.1, t);
  g.save(); g.globalAlpha = 1;
  drawDial(g, { cx, cy, radius: r, plate: d.plate, labelFont: f.mono, dense: true, selected: lit > 0 ? d.second : null, selectedAlpha: lit, dim: 0.1 + 0.25 * lit * (1 - settle),
    sweep: { angle: view + 0.9 * (sweep - 1) , a: sweep * (1 - smooth(4.0, 4.7, t)) }, pulse: t > 4.1 && t < 5.9 ? { s: d.second, t: (t - 4.1) / 1.8 } : null });
  g.restore();
  // a thin reflection crossing the bezel in darkness
  const gl = smooth(0.3, 1, t) * (1 - smooth(1.6, 2.6, t));
  if (gl > 0) { const ga = view - 0.35 + 0.5 * easeInOut(t / 2.4); g.globalAlpha = gl; g.globalCompositeOperation = "lighter"; glow(g, cx + Math.sin(ga) * r * 0.975, cy - Math.cos(ga) * r * 0.975, 260, "255,226,170", 0.6); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; }
  g.globalAlpha = 1 - reveal; g.fillStyle = "#050505"; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
  const photo = settle; // the photograph appears inside the ring as the camera pulls back
  if (d.photo && photo > 0) { const q = r * 0.655; g.globalAlpha = photo; coverPhoto(g, d, cx - q, cy - q, q * 2, q * 2, true); g.beginPath(); g.arc(cx, cy, q + 1, 0, TAU); g.fillStyle = "rgba(5,5,5,.5)"; g.fill(); g.globalAlpha = 1; }
  const td = smooth(5.3, 6.0, t); g.globalAlpha = td;
  const dy = cy * settle + h * 0.5 * (1 - settle); digits(g, formatSecond(d.second), w / 2, dy, 128, f); label(g, "UTC · EVERY DAY", w / 2, dy + 108, 24, f, "#D6B77A");
  const tx = smooth(5.9, 6.7, t); g.globalAlpha = tx;
  const used = headline(g, d.headline, w / 2, 1400 + (1 - tx) * 18, 84, 900, 3, f); label(g, d.name, w / 2, 1410 + used, 32, f, "#D6B77A", "center", 0.02);
  g.globalAlpha = smooth(6.4, 7.1, t); label(g, d.host, w / 2, 1770, 30, f, "#A8A69F", "center", 0.04); g.globalAlpha = 1;
}
