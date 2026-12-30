import "./server-only";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { sessionSecret } from "./env";

export const newToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
/** Keyed digest: a leaked database cannot be used to brute-force short codes offline. */
export const digest = (v: string) => createHmac("sha256", sessionSecret()).update(v).digest("hex");
export const sha = (v: string | Uint8Array) => createHash("sha256").update(v).digest("hex");
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export const sign = (v: string) => `${v}.${digest(`cookie:${v}`).slice(0, 32)}`;
export function unsign(v: string | undefined): string | null {
  if (!v) return null;
  const i = v.lastIndexOf(".");
  return i > 0 && safeEqual(sign(v.slice(0, i)), v) ? v.slice(0, i) : null;
}
