import { after } from "next/server";
import { anonOwner, requireUser } from "@/lib/server/auth";
import { anonymousRef, track } from "@/lib/server/analytics";
import { body, json, rateLimit, route } from "@/lib/server/http";
import { startCheckout } from "@/lib/server/reservations";
import { checkoutSchema } from "@/lib/validation";
export const POST = route(async (req) => {
  const u = await requireUser(); await rateLimit("checkout", u.id, 30, 3600); const p = await body(req, checkoutSchema);
  const r = await startCheckout({ userId: u.id, email: u.email, anon: await anonOwner(), second: p.second, content: p.content, gift: p.gift, expectedAmount: p.expectedAmount, referral: p.referral });
  after(() => track(anonymousRef(req), [{ type: "checkout_started" }]).catch(() => {})); return json(r);
});
