"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { formatSecond, formatSecond12, modernZone, zoneOffsetMinutes } from "@/lib/time";
function store<T extends string>(key: string, initial: T) {
  const subs = new Set<() => void>(); let cur: T | undefined;
  const get = () => { if (cur === undefined) { try { cur = (localStorage.getItem(key) as T) || initial; } catch { cur = initial; } } return cur; };
  return { get, set(v: T) { cur = v; try { localStorage.setItem(key, v); } catch { /* private mode */ } subs.forEach((f) => f()); }, use: () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, get, () => initial) };
}
export const timeFormat = store<"24h" | "12h">("tf", "24h");
export const soundPref = store<"off" | "on">("sound", "off");
export function useFormat() { const f = timeFormat.use(); return (s: number) => (f === "12h" ? formatSecond12(s) : formatSecond(s)); }
/** The visitor's zone, known only after hydration so server and browser markup agree. */
export function useZone() { const [z, set] = useState<string | null>(null); useEffect(() => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; set(modernZone[z] ?? z); }, []); return z; }
export function useReducedMotion() {
  return useSyncExternalStore((f) => { const m = matchMedia("(prefers-reduced-motion: reduce)"); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia("(prefers-reduced-motion: reduce)").matches, () => false);
}
export function offsetLabel(tz: string, at = Date.now()) { const o = zoneOffsetMinutes(tz, at), a = Math.abs(o); return `UTC${o < 0 ? "−" : "+"}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, "0")}` : ""}`; }
