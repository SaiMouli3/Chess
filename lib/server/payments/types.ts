export interface CheckoutRequest { orderId: string; amount: number; currency: string; description: string; email: string; returnUrl: string; expiresInMinutes: number }
export interface PaymentEvent {
  id: string;
  type: "payment.succeeded" | "payment.failed" | "payment.cancelled" | "refund.succeeded" | "refund.failed" | "ignored";
  orderId?: string; checkoutId?: string; paymentId?: string; amount?: number; tax?: number; currency?: string;
}
export type SessionStatus = { status: "open" | "failed" } | { status: "paid"; paymentId: string; amount?: number; tax?: number; currency?: string };
/** The only surface the rest of the application knows about a payment company. */
export interface PaymentProvider {
  name: "mock" | "dodo";
  createCheckout(r: CheckoutRequest): Promise<{ checkoutId: string; url: string }>;
  /** Used by reconciliation before a slot is ever recycled. Must throw when the provider cannot be reached. */
  getStatus(checkoutId: string): Promise<SessionStatus>;
  refund(paymentId: string, amount: number, full: boolean, reason: string): Promise<{ refundId: string }>;
  /** Throws when the signature is wrong. */
  parseWebhook(rawBody: string, headers: Headers): PaymentEvent;
}
