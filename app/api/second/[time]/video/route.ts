import { AppError, notFound } from "@/lib/server/errors";
import { clientIp, json, rateLimit, route } from "@/lib/server/http";
import { sql } from "@/lib/server/db";
import { momentAt } from "@/lib/server/moments";
import { storage } from "@/lib/server/storage";
import { videoAvailable } from "@/lib/server/videos";
import { fromSlug } from "@/lib/time";
const find = async (time: string) => { const s = fromSlug(time), m = s === null ? null : await momentAt(s); if (!m) throw notFound("That story"); return m; };
export const POST = route<{ time: string }>(async (req, { time }) => {
  if (!videoAvailable()) throw new AppError(503, "video", "Films are not available right now.");
  const m = await find(time); await rateLimit("video", clientIp(req), 10, 3600);
  await sql(`insert into video_exports (version_id) values ($1) on conflict (version_id) do update set status = 'queued', attempts = 0, error = null where video_exports.status = 'failed'`, [m.versionId]);
  return json({ ok: true }, { status: 202 });
});
export const GET = route<{ time: string }>(async (req, { time }) => {
  const m = await find(time), [v] = await sql(`select status, progress, storage_path from video_exports where version_id = $1`, [m.versionId]);
  if (!new URL(req.url).searchParams.has("download")) return json({ status: v?.status ?? "none", progress: v?.progress ?? 0 });
  const data = v?.status === "ready" ? await storage().get(v.storage_path) : null; if (!data) throw notFound("That film");
  return new Response(data as BodyInit, { headers: { "content-type": "video/mp4", "content-length": String(data.length), "content-disposition": `attachment; filename="${time}.mp4"`, "cache-control": "private, max-age=300" } });
});
