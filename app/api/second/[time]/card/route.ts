import { z } from "zod";
import { notFound } from "@/lib/server/errors";
import { route } from "@/lib/server/http";
import { momentAt } from "@/lib/server/moments";
import { renderCard } from "@/lib/server/render";
import { fromSlug } from "@/lib/time";
const cache = new Map<string, Promise<Uint8Array>>();
export const GET = route<{ time: string }>(async (req, { time }) => {
  const s = fromSlug(time), u = new URL(req.url), format = z.enum(["story", "square", "wide"]).catch("wide").parse(u.searchParams.get("format")), m = s === null ? null : await momentAt(s);
  if (!m) throw notFound("That story"); // pending and private stories never reach social metadata
  const key = `${m.versionId}:${format}`; let p = cache.get(key);
  if (!p) { if (cache.size > 120) cache.delete(cache.keys().next().value!); cache.set(key, (p = renderCard(m, format))); p.catch(() => cache.delete(key)); }
  return new Response((await p) as BodyInit, { headers: { "content-type": "image/png", "cache-control": "public, max-age=300, s-maxage=3600", ...(u.searchParams.has("download") ? { "content-disposition": `attachment; filename="${time}-${format}.png"` } : {}) } });
});
