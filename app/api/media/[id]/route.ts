import { z } from "zod";
import { anonOwner, getUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { notFound } from "@/lib/server/errors";
import { route } from "@/lib/server/http";
import { storage } from "@/lib/server/storage";
/** Published images are public. Anything else opens only for its owner or a moderator. */
export const GET = route<{ id: string }>(async (_req, { id }) => {
  if (!z.uuid().safeParse(id).success) throw notFound("That photograph");
  const [a] = await sql(`select m.storage_path, m.mime_type, m.user_id, m.anon_owner, exists (select 1 from public_moments p where p.image_asset_id = m.id) as published from media_assets m where m.id = $1 and m.processing_status = 'ready'`, [id]);
  if (!a) throw notFound("That photograph");
  if (!a.published) { const u = await getUser(); if (!(u && (u.role === "admin" || u.id === a.user_id)) && !(a.anon_owner && !a.user_id && a.anon_owner === (await anonOwner()))) throw notFound("That photograph"); }
  const data = await storage().get(a.storage_path); if (!data) throw notFound("That photograph");
  // Short public lifetime so a takedown or deletion reaches caches within minutes.
  return new Response(data as BodyInit, { headers: { "content-type": a.mime_type, "content-length": String(data.length), "content-security-policy": "default-src 'none'; sandbox", "cross-origin-resource-policy": "same-site", "cache-control": a.published ? "public, max-age=300, s-maxage=300" : "private, no-store" } });
});
