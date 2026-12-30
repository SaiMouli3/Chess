import { z } from "zod";
import { loginWithToken } from "@/lib/server/auth";
import { AppError } from "@/lib/server/errors";
import { body, clientIp, json, rateLimit, route } from "@/lib/server/http";
import { safeNext } from "@/lib/validation";
// POST only, so mail scanners that open links cannot use up the token.
export const POST = route(async (req) => { await rateLimit("token-ip", clientIp(req), 30, 900); const { token } = await body(req, z.object({ token: z.string().max(100) })); const next = await loginWithToken(token); if (!next) throw new AppError(400, "expired", "This sign-in link has expired or was already used."); return json({ next: safeNext(next) }); });
