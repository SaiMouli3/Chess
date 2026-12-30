"use client";
import { useSyncExternalStore } from "react";
import { Bitset, decodeAvailability } from "@/lib/bitset";

export interface Availability { version: number; claimed: Bitset; pending: Bitset; ready: boolean; error: boolean }
const empty: Availability = { version: 0, claimed: new Bitset(), pending: new Bitset(), ready: false, error: false };
let state = empty, users = 0, es: EventSource | null = null, poll: ReturnType<typeof setInterval> | undefined, inflight = false, again = false;
const subs = new Set<() => void>();
const set = (s: Availability) => { state = s; subs.forEach((f) => f()); };

export async function refreshAvailability() {
  if (inflight) { again = true; return; }
  inflight = true;
  try {
    const r = await fetch("/api/availability"); if (!r.ok) throw new Error();
    set({ ...decodeAvailability(await r.arrayBuffer()), ready: true, error: false });
  } catch { set({ ...state, error: true }); } finally { inflight = false; if (again) { again = false; void refreshAvailability(); } }
}
const onVersion = (v: number) => { if (v !== state.version) void refreshAvailability(); };
function startPolling() { poll ??= setInterval(async () => { if (document.hidden) return; try { onVersion((await (await fetch("/api/live?once=1", { cache: "no-store" })).json()).version); } catch { /* next round */ } }, 15_000); }
function connect() {
  if (es || typeof EventSource === "undefined") return;
  es = new EventSource("/api/live");
  es.onmessage = (e) => { clearInterval(poll); poll = undefined; onVersion(Number(e.data)); };
  // EventSource retries by itself. Until it is back, poll.
  es.onerror = () => startPolling();
}
function subscribe(fn: () => void) {
  subs.add(fn);
  if (users++ === 0) { void refreshAvailability(); connect(); }
  return () => { subs.delete(fn); if (--users === 0) { es?.close(); es = null; clearInterval(poll); poll = undefined; } };
}
export const useAvailability = () => useSyncExternalStore(subscribe, () => state, () => empty);
