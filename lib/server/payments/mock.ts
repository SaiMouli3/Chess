import "../server-only";
import { site } from "@/config/site";
import { sql } from "../db";
import { newToken } from "../crypto";
import { simulationsAllowed } from "../env";
import type { PaymentEvent, PaymentProvider } from "./types";
import { signWebhook, verifyWebhook } from "./signature";

/** Local provider. Goes through the same signed webhook handler as the real one. */
export const MOCK_SECRET = "whsec_" + Buffer.from("local-mock-webhook-secret").toString("base64");
const guard = () => { if (!simulationsAllowed()) throw new Error("Simulated payments are disabled in production"); };

export const mockProvider: PaymentProvider = {
  name: "mock",
  async createCheckout(r) { guard(); const checkoutId = `mock_cs_${newToken(12)}`; return { checkoutId, url: `${site.url}/dev/checkout/${checkoutId}` }; },
  async getStatus(id) {
    guard();
    const [o] = await sql<{ payment_status: string }>(`select payment_status from orders where provider_checkout_id = $1`, [id]);
    return { status: o?.payment_status === "failed" ? "failed" : "open" };
  },
  async refund(paymentId, amount) {
    guard();
    const refundId = `mock_re_${newToken(8)}`;
    // Deliver the confirmation the way a provider would: later, and through the webhook path.
    const { processPaymentEvent } = await import("../reservations");
    setTimeout(() => void processPaymentEvent("mock", { id: `evt_${refundId}`, type: "refund.succeeded", paymentId, amount }).catch((e) => console.error("[mock refund]", e.message)), 50);
    return { refundId };
  },
  parseWebhook(raw, headers) { guard(); const id = verifyWebhook(MOCK_SECRET, headers, raw); return { ...(JSON.parse(raw) as PaymentEvent), id }; },
};
export function mockWebhook(event: Omit<PaymentEvent, "id"> & { id?: string }) {
  const id = event.id ?? `evt_${newToken(10)}`, ts = String(Math.floor(Date.now() / 1000)), body = JSON.stringify(event);
  return { body, headers: new Headers({ "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": signWebhook(MOCK_SECRET, id, ts, body) }) };
}
