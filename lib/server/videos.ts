import "./server-only";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { drawVideoFrame, VIDEO } from "@/lib/render/cards";
import { sql } from "./db";
import { env } from "./env";
import { cardData } from "./render";
import { storage } from "./storage";

let ok: boolean | null = null;
/** The download control is only shown when this machine, or a separate worker, can really encode. */
export function videoAvailable(): boolean {
  if (process.env.VIDEO_WORKER === "external") return true;
  return (ok ??= (() => { const r = spawnSync(env().FFMPEG_PATH, ["-hide_banner", "-encoders"], { encoding: "utf8" }); return r.status === 0 && r.stdout.includes("libx264"); })());
}
export async function renderVideo(m: Parameters<typeof cardData>[0], onProgress?: (p: number) => void): Promise<Uint8Array> {
  const data = await cardData(m), dir = await mkdtemp(path.join(tmpdir(), "moment-")), out = path.join(dir, "out.mp4"), total = VIDEO.fps * VIDEO.seconds;
  try {
    const ff = spawn(env().FFMPEG_PATH, ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${VIDEO.w}x${VIDEO.h}`, "-r", String(VIDEO.fps), "-i", "-",
      "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-vf", "noise=alls=3:allf=t", "-movflags", "+faststart", out], { stdio: ["pipe", "ignore", "pipe"] });
    let err = ""; ff.stderr.on("data", (d) => (err += d)); ff.stdin.on("error", () => {});
    const done = new Promise<void>((res, rej) => { ff.on("error", rej); ff.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg: ${err.slice(0, 200)}`)))); });
    done.catch(() => {});
    const c = createCanvas(VIDEO.w, VIDEO.h), g = c.getContext("2d");
    for (let i = 0; i < total; i++) {
      g.setTransform(1, 0, 0, 1, 0, 0); drawVideoFrame(g, i, data);
      if (ff.exitCode !== null) break;
      if (!ff.stdin.write(Buffer.from(c.data()))) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]);
      if (i % 24 === 0) { onProgress?.(Math.round((i / total) * 95)); await new Promise((r) => setImmediate(r)); }
    }
    ff.stdin.end(); await done;
    return new Uint8Array(await readFile(out));
  } finally { await rm(dir, { recursive: true, force: true }); }
}
let busy = false;
export async function renderNextVideo() {
  if (busy || process.env.VIDEO_WORKER === "external" && process.env.IS_VIDEO_WORKER !== "true" || !videoAvailable()) return false;
  busy = true;
  try {
    const [job] = await sql<{ id: string; version_id: string }>(`update video_exports set status = 'rendering', attempts = attempts + 1, updated_at = now() where id = (
      select id from video_exports where status = 'queued' or (status = 'rendering' and updated_at < now() - interval '5 minutes' and attempts < 3) order by created_at limit 1 for update skip locked) returning id, version_id`);
    if (!job) return false;
    try {
      const [v] = await sql(`select v.headline, v.display_name, v.image_asset_id, r.second_of_day from moment_versions v join reservations r on r.id = v.reservation_id where v.id = $1 and v.moderation_status = 'approved'`, [job.version_id]);
      if (!v) throw new Error("Story is no longer published");
      const mp4 = await renderVideo({ second: v.second_of_day, headline: v.headline, displayName: v.display_name, image: v.image_asset_id ? { id: v.image_asset_id, alt: "", width: 0, height: 0 } : null },
        (p) => void sql(`update video_exports set progress = $2, updated_at = now() where id = $1`, [job.id, p]).catch(() => {}));
      const key = `videos/${job.id}.mp4`; await storage().put(key, mp4, "video/mp4");
      await sql(`update video_exports set status = 'ready', progress = 100, storage_path = $2, updated_at = now() where id = $1`, [job.id, key]);
    } catch (e) { await sql(`update video_exports set status = case when attempts >= 3 then 'failed' else 'queued' end, error = $2, updated_at = now() where id = $1`, [job.id, (e as Error).message.slice(0, 200)]); }
    return true;
  } finally { busy = false; }
}
