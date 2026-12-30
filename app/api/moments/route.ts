import { z } from "zod";
import { categories } from "@/config/site";
import { json, route } from "@/lib/server/http";
import { stories } from "@/lib/server/moments";
import { secondOfDay } from "@/lib/time";
const q = z.object({ category: z.enum(categories).nullish(), sort: z.enum(["recent", "upcoming", "viewed"]).default("recent"), offset: z.coerce.number().int().min(0).max(100_000).default(0) });
export const GET = route(async (req) => { const p = q.parse(Object.fromEntries(new URL(req.url).searchParams)); return json(await stories({ category: p.category ?? null, sort: p.sort, offset: p.offset, limit: 24, now: secondOfDay(Date.now()) }), { headers: { "cache-control": "public, max-age=0, s-maxage=10" } }); });
