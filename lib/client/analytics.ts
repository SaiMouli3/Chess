"use client";
import type { ClientEvent } from "@/lib/analytics-events";
let queue: { type: ClientEvent; second?: number; source?: string }[] = [], timer: ReturnType<typeof setTimeout> | undefined, once = new Set<string>();
function flush() { timer = undefined; if (!queue.length) return; const events = queue.splice(0, 20); navigator.sendBeacon?.("/api/events", new Blob([JSON.stringify({ events })], { type: "application/json" })); if (queue.length) flush(); }
/** Batched, no cookies, no identifiers. Honours Do Not Track and Global Privacy Control. */
export function track(type: ClientEvent, second?: number, opts: { once?: boolean; source?: string } = {}) {
  if (typeof navigator === "undefined" || navigator.doNotTrack === "1" || (navigator as any).globalPrivacyControl) return;
  const k = `${type}:${second ?? ""}`; if (opts.once && once.has(k)) return; once.add(k);
  queue.push({ type, second, source: opts.source }); timer ??= setTimeout(flush, 4000);
}
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
