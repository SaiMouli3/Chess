import "../server-only";
import { env } from "../env";
import type { PaymentEvent, PaymentProvider } from "./types";
import { verifyWebhook } from "./signature";

/**
 * Dodo Payments (merchant of record: calculates and remits tax, hosts the checkout page).
 * Uses one pay-what-you-want product; the exact amount is always set by this server.
 * https://docs.dodopayments.com/developer-resources/checkout-session
 */
async function call<T>(path: string, init?: { method: string; body: unknown }): Promise<T> {
  const e = env();
  const r = await fetch(`https://${e.DODO_ENVIRONMENT}.dodopayments.com${path}`, {
    method: init?.method ?? "GET", signal: AbortSignal.timeout(20_000),
    headers: { authorization: `Bearer ${e.DODO_PAYMENTS_API_KEY}`, "content-type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
  });
  if (!r.ok) throw Object.assign(new Error(`Payment provider answered ${r.status}`), { definitive: r.status < 500 });
  return r.json() as Promise<T>;
}
const types: Record<string, PaymentEvent["type"]> = {
  "payment.succeeded": "payment.succeeded", "payment.failed": "payment.failed", "payment.cancelled": "payment.cancelled",
  "refund.succeeded": "refund.succeeded", "refund.failed": "refund.failed",
};
export const dodoProvider: PaymentProvider = {
  name: "dodo",
  async createCheckout(r) {
    const s = await call<{ session_id: string; checkout_url: string }>("/checkouts", { method: "POST", body: {
      product_cart: [{ product_id: env().DODO_PRODUCT_ID, quantity: 1, amount: r.amount }],
      customer: { email: r.email }, billing_currency: r.currency, return_url: r.returnUrl,
      metadata: { order_id: r.orderId }, session_expires_in_minutes: Math.max(15, r.expiresInMinutes),
      feature_flags: { allow_currency_selection: false, allow_discount_code: false },
    } });
    return { checkoutId: s.session_id, url: s.checkout_url };
  },
  async getStatus(id) {
    const s = await call<{ payment_id?: string | null; payment_status?: string | null }>(`/checkouts/${encodeURIComponent(id)}`);
    if (s.payment_status === "succeeded" && s.payment_id) {
      const p = await call<{ total_amount: number; tax?: number | null; currency: string }>(`/payments/${encodeURIComponent(s.payment_id)}`);
      return { status: "paid", paymentId: s.payment_id, amount: p.total_amount, tax: p.tax ?? 0, currency: p.currency };
    }
    // Money may still arrive: report unknown so the slot stays protected.
    const settled = [null, undefined, "failed", "cancelled", "requires_payment_method", "requires_confirmation"];
    if (!settled.includes(s.payment_status)) throw new Error("Payment is still processing");
    return { status: s.payment_status === "failed" || s.payment_status === "cancelled" ? "failed" : "open" };
  },
  async refund(paymentId, amount, full, reason) {
    const r = await call<{ refund_id: string }>("/refunds", { method: "POST", body: {
      payment_id: paymentId, reason, ...(full ? {} : { items: [{ item_id: env().DODO_PRODUCT_ID, amount, tax_inclusive: true }] }) } });
    return { refundId: r.refund_id };
  },
  parseWebhook(raw, headers) {
    const id = verifyWebhook(env().DODO_PAYMENTS_WEBHOOK_KEY!, headers, raw);
    const { type, data } = JSON.parse(raw) as { type: string; data: Record<string, any> };
    const kind = types[type] ?? "ignored";
    return {
      id, type: kind, orderId: data?.metadata?.order_id, checkoutId: data?.checkout_session_id ?? undefined, paymentId: data?.payment_id,
      amount: kind.startsWith("refund") ? data?.amount : data?.total_amount, tax: data?.tax ?? 0, currency: data?.currency,
    };
  },
};
