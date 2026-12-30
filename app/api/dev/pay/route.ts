import { z } from "zod";
import { sql } from "@/lib/server/db";
import { simulationsAllowed } from "@/lib/server/env";
import { notFound } from "@/lib/server/errors";
import { body, json, route } from "@/lib/server/http";
import { newToken } from "@/lib/server/crypto";
import { mockProvider, mockWebhook } from "@/lib/server/payments/mock";
import { processPaymentEvent, sweepHolds } from "@/lib/server/reservations";
/** Test controls for the local checkout page. Answers 404 in production. */
export const POST = route(async (req) => {
  if (!simulationsAllowed()) throw notFound(); const p = await body(req, z.object({ checkoutId: z.string(), outcome: z.enum(["success", "fail", "cancel", "expire"]) }));
  const [o] = await sql(`select id, amount_minor, currency, reservation_id from orders where provider_checkout_id = $1`, [p.checkoutId]); if (!o) throw notFound("That checkout");
  if (p.outcome === "expire") { await sql(`update reservations set hold_expires_at = now() - interval '1 second' where id = $1 and state = 'PAYMENT_PENDING'`, [o.reservation_id]); await sweepHolds(); return json({ ok: true, orderId: o.id }); }
  const w = mockWebhook({ type: p.outcome === "success" ? "payment.succeeded" : p.outcome === "fail" ? "payment.failed" : "payment.cancelled", orderId: o.id, checkoutId: p.checkoutId, paymentId: `mock_pay_${newToken(8)}`, amount: o.amount_minor, currency: o.currency, tax: 0 });
  await processPaymentEvent("mock", mockProvider.parseWebhook(w.body, w.headers)); return json({ ok: true, orderId: o.id });
});
