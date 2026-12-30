import { z } from "zod";
import { loginWithCode } from "@/lib/server/auth";
import { body, clientIp, json, rateLimit, route } from "@/lib/server/http";
import { emailSchema, safeNext } from "@/lib/validation";
export const POST = route(async (req) => { const p = await body(req, z.object({ email: emailSchema, code: z.string().trim().regex(/^\d{6}$/, "The code has six digits.") })); await rateLimit("code-ip", clientIp(req), 30, 900); await rateLimit("code", p.email, 12, 900); return json({ next: safeNext(await loginWithCode(p.email, p.code)) }); });
