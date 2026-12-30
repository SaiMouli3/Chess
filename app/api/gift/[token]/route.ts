import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { redeemGift } from "@/lib/server/gifts";
import { body, json, rateLimit, route } from "@/lib/server/http";
export const POST = route<{ token: string }>(async (req, { token }) => { const u = await requireUser(); await rateLimit("gift", u.id, 20, 3600); const p = await body(req, z.object({ makePublic: z.boolean() })); return json(await redeemGift(token, u, p.makePublic)); });
