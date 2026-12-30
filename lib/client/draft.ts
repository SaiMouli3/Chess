"use client";
import { useSyncExternalStore } from "react";
import type { Category } from "@/config/site";
export interface Draft {
  second: number | null; displayName: string; headline: string; message: string; category: Category | ""; externalUrl: string; location: string; dedication: string;
  image: { id: string; alt: string; width: number; height: number } | null; gift: { senderName: string; recipientName: string; privateMessage: string } | null; previewed: boolean;
}
export const emptyDraft: Draft = { second: null, displayName: "", headline: "", message: "", category: "", externalUrl: "", location: "", dedication: "", image: null, gift: null, previewed: false };
const KEY = "claim-draft"; let cur: Draft | null = null; const subs = new Set<() => void>();
const read = (): Draft => { if (cur) return cur; try { cur = { ...emptyDraft, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { cur = { ...emptyDraft }; } return cur!; };
/** Kept in this browser only, so going back, refreshing or signing in never loses anyone's words. */
export function setDraft(p: Partial<Draft>) { cur = { ...read(), ...p }; try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* private mode: memory only */ } subs.forEach((f) => f()); }
export function clearDraft() { cur = { ...emptyDraft }; try { localStorage.removeItem(KEY); } catch { /* fine */ } subs.forEach((f) => f()); }
export const useDraft = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, read, () => null);
export const draftContent = (d: Draft) => ({ displayName: d.displayName, headline: d.headline, message: d.message, category: d.category || "other", imageAssetId: d.image?.id ?? null, altText: d.image?.alt ?? "", externalUrl: d.externalUrl, location: d.location, dedication: d.dedication });
