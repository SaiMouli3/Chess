import { json, route } from "@/lib/server/http";
import { payments } from "@/lib/server/payments";
import { processPaymentEvent } from "@/lib/server/reservations";
/** Non-2xx makes the provider retry, which is what we want for every failure except a bad signature. */
export const POST = route(async (req) => { const raw = await req.text(), p = payments(), ev = p.parseWebhook(raw, req.headers); return json({ result: await processPaymentEvent(p.name, ev) }); }, { crossOrigin: true });
