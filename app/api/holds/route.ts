import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { body, clientIp, json, rateLimit, route } from "@/lib/server/http";
import { hold, releaseHold } from "@/lib/server/reservations";
import { secondSchema } from "@/lib/validation";
const input = z.object({ second: secondSchema });
export const POST = route(async (req) => { const u = await requireUser(), { second } = await body(req, input); await rateLimit("hold", u.id, 40, 3600); await rateLimit("hold-ip", clientIp(req), 80, 3600); return json(await hold(u.id, second)); });
export const DELETE = route(async (req) => { const u = await requireUser(), { second } = await body(req, input); await releaseHold(u.id, second); return json({ ok: true }); });
