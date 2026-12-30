"use client";
import { secondOfDay } from "@/lib/time";
/**
 * Server time is the authority. We keep one offset between the server clock and the browser's monotonic
 * clock, so changing the device clock, throttled tabs and slow timers cannot make the display drift.
 */
let base = 0;               // server epoch ms at performance.now() === 0
let synced = false, running = false, lastPerf = 0, lastWall = 0;
export interface Sample { sent: number; received: number; server: number }
/** The fastest round trip has the least room for error; assume the reply was stamped halfway. */
export function bestOffset(samples: Sample[]): number {
  const b = samples.reduce((a, s) => (s.received - s.sent < a.received - a.sent ? s : a));
  return b.server - (b.sent + b.received) / 2;
}
export const serverNow = () => (base ? base + performance.now() : Date.now());
export const nowSecond = () => secondOfDay(serverNow());
export const isSynced = () => synced;

async function sync(count = 5) {
  const samples: Sample[] = [];
  for (let i = 0; i < count; i++) {
    try {
      const sent = performance.now(), r = await fetch("/api/time", { cache: "no-store" }), t = await r.json(), received = performance.now();
      if (r.ok && Number.isFinite(t.now)) samples.push({ sent, received, server: t.now });
    } catch { break; }
  }
  if (samples.length) { base = bestOffset(samples); synced = true; }
  return samples.length > 0;
}
export function startSync() {
  if (running) return;
  running = true; base = Date.now() - performance.now();
  lastPerf = performance.now(); lastWall = Date.now();
  let wait = 2000;
  const go = async () => { const ok = await sync(); wait = ok ? 300_000 : Math.min(wait * 2, 60_000); setTimeout(go, wait); };
  void go();
  // Sleep pauses the monotonic clock on some systems; a jump between the two clocks means we must ask again.
  setInterval(() => { const p = performance.now(), w = Date.now(); if (Math.abs(w - lastWall - (p - lastPerf)) > 1500) void sync(3); lastPerf = p; lastWall = w; }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) void sync(3); });
  window.addEventListener("online", () => void sync(3));
}

// One scheduler for everything that changes once a second.
const subs = new Set<(second: number, epoch: number) => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
function tick() {
  const now = serverNow(), s = Math.floor(secondOfDay(now));
  subs.forEach((f) => f(s, now));
  timer = setTimeout(tick, 1000 - (serverNow() % 1000) + 4);
}
export function onSecond(fn: (second: number, epoch: number) => void) {
  subs.add(fn); startSync();
  if (!timer) tick(); else fn(Math.floor(nowSecond()), serverNow());
  return () => { subs.delete(fn); if (!subs.size) { clearTimeout(timer); timer = undefined; } };
}
