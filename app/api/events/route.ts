import { z } from "zod";
import { clientEvents } from "@/lib/analytics-events";
import { anonymousRef, isBot, track } from "@/lib/server/analytics";
import { body, clientIp, json, rateLimit, route } from "@/lib/server/http";
import { secondSchema } from "@/lib/validation";
const schema = z.object({ events: z.array(z.object({ type: z.enum(clientEvents), second: secondSchema.optional(), source: z.string().max(60).optional() })).max(20) });
export const POST = route(async (req) => { if (isBot(req) || req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1") return json({ ok: true }); await rateLimit("events", clientIp(req), 120, 60); await track(anonymousRef(req), (await body(req, schema)).events); return json({ ok: true }, { status: 202 }); });
