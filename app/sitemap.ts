import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { indexable } from "@/lib/server/moments";
import { toSlug } from "@/lib/time";
export const dynamic = "force-dynamic";
/** Approved, public, active stories only. Empty, private, pending, demo and expired seconds are left out. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> { return [...["", "/explore", "/claim", "/gift", "/how-it-works", "/guidelines", "/terms", "/privacy", "/refunds", "/contact"].map((p) => ({ url: `${site.url}${p}` })), ...(await indexable()).map((m) => ({ url: `${site.url}/second/${toSlug(m.second)}`, lastModified: m.at }))]; }
