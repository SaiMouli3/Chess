import { z } from "zod";
import { requestLogin } from "@/lib/server/auth";
import { body, clientIp, json, rateLimit, route } from "@/lib/server/http";
import { emailSchema, safeNext } from "@/lib/validation";
export const POST = route(async (req) => { const p = await body(req, z.object({ email: emailSchema, next: z.string().max(500).optional() })); await rateLimit("login-ip", clientIp(req), 20, 900); await rateLimit("login", p.email, 5, 900); await requestLogin(p.email, safeNext(p.next)); return json({ ok: true }); });
