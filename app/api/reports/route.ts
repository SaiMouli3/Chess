import { z } from "zod";
import { sql } from "@/lib/server/db";
import { notFound } from "@/lib/server/errors";
import { body, clientIp, json, rateLimit, route } from "@/lib/server/http";
import { cleanText } from "@/lib/validation";
export const POST = route(async (req) => {
  await rateLimit("report", clientIp(req), 10, 3600); const p = await body(req, z.object({ versionId: z.uuid(), reason: z.enum(["illegal", "harassment", "impersonation", "sexual", "personal_info", "fraud", "dangerous_link", "copyright", "spam"]), details: z.string().max(1000).transform(cleanText).default("") }));
  const [r] = await sql(`insert into reports (moment_id, reason, details) select version_id, $2, $3 from public_moments where version_id = $1 returning id`, [p.versionId, p.reason, p.details]); if (!r) throw notFound("That story"); return json({ ok: true }, { status: 201 });
});
