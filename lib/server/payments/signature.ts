import "../server-only";
import { createHmac } from "node:crypto";
import { safeEqual } from "../crypto";
import { AppError } from "../errors";

/** Standard Webhooks: base64(hmac-sha256(`${id}.${timestamp}.${body}`)). */
export function signWebhook(secret: string, id: string, timestamp: string, body: string) {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}
export function verifyWebhook(secret: string, headers: Headers, body: string, now = Date.now()): string {
  const id = headers.get("webhook-id"), ts = headers.get("webhook-timestamp"), sig = headers.get("webhook-signature");
  const bad = () => new AppError(401, "bad_signature", "Webhook signature is not valid.");
  if (!id || !ts || !sig || Math.abs(now / 1000 - Number(ts)) > 300 || Number.isNaN(Number(ts))) throw bad();
  const expected = signWebhook(secret, id, ts, body);
  if (!sig.split(" ").some((s) => safeEqual(s, expected))) throw bad();
  return id;
}
