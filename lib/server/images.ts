import "./server-only";
import sharp from "sharp";
import { limits } from "@/config/site";
import { sql } from "./db";
import { newToken } from "./crypto";
import { AppError } from "./errors";
import { storage } from "./storage";

const MAX_EDGE = 1600;
/** Trust the bytes, not the name or the declared type. */
export function sniff(b: Uint8Array): "jpeg" | "png" | "webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "png";
  const s = (a: number, z: number) => String.fromCharCode(...b.slice(a, z));
  return s(0, 4) === "RIFF" && s(8, 12) === "WEBP" ? "webp" : null;
}
/** Decode, apply orientation, resize and re-encode. The output shares no bytes, metadata or location data with the input. */
export async function processImage(input: Uint8Array) {
  if (input.length > limits.uploadBytes) throw new AppError(413, "too_large", "That photograph is larger than 8 MB.");
  const kind = sniff(input);
  if (!kind) throw new AppError(415, "type", "Please use a JPEG, PNG or WebP photograph.");
  try {
    const img = sharp(input, { limitInputPixels: 60_000_000, failOn: "error" });
    const meta = await img.metadata();
    if (meta.format !== kind || (meta.pages ?? 1) > 1) throw new Error("format mismatch");
    if (Math.min(meta.width ?? 0, meta.height ?? 0) < 200) throw new AppError(422, "too_small", "That photograph is too small. Use one at least 200 pixels on each side.");
    const { data, info } = await img.rotate().resize(MAX_EDGE, MAX_EDGE, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#101112" }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(422, "decode", "We could not read that photograph. It may be damaged. Try another one.");
  }
}
export async function saveUpload(input: Uint8Array, owner: { userId: string | null; anon: string | null }) {
  const out = await processImage(input);
  const key = `images/${newToken(16)}.webp`;
  await storage().put(key, out.data, "image/webp");
  const [a] = await sql<{ id: string }>(`insert into media_assets (user_id, anon_owner, storage_path, mime_type, size_bytes, width, height) values ($1,$2,$3,'image/webp',$4,$5,$6) returning id`,
    [owner.userId, owner.anon, key, out.data.length, out.width, out.height]);
  return { id: a.id, width: out.width, height: out.height };
}
/** Uploads never attached to a paid story are deleted after a week. */
export async function sweepOrphanUploads() {
  const rows = await sql<{ id: string; storage_path: string }>(`select id, storage_path from media_assets m where created_at < now() - interval '7 days'
    and not exists (select 1 from moment_versions v where v.image_asset_id = m.id and v.moderation_status <> 'draft') limit 50`);
  for (const r of rows) { await storage().remove(r.storage_path); await sql(`delete from media_assets where id = $1`, [r.id]); }
}
