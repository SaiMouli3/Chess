import { z } from "zod";
import { categories, limits } from "@/config/site";
import { SECONDS_PER_DAY } from "./time";

/** Removes control and bidi-override characters that could disguise text. React escapes the rest. */
export const cleanText = (s: string) =>
  s.normalize("NFC").replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, "").replace(/\n{3,}/g, "\n\n").trim();
const text = (max: number, label: string) =>
  z.string().transform(cleanText).pipe(z.string().max(max, `${label} can be up to ${max} characters.`));
const required = (max: number, label: string) =>
  z.string().transform(cleanText).pipe(z.string().min(1, `${label} is needed.`).max(max, `${label} can be up to ${max} characters.`));

/** Only plain http(s) links to public host names. */
export function safeUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z][a-z0-9-]{1,}$/.test(h) || /\.(local|internal|localhost|test|invalid|onion)$/.test(h)) return null;
  return u.toString().length <= 300 ? u.toString() : null;
}

export const secondSchema = z.number().int().min(0).max(SECONDS_PER_DAY - 1);
export const contentSchema = z.object({
  displayName: required(limits.displayName, "Display name"),
  headline: required(limits.headline, "Headline"),
  message: text(limits.message, "Message").default(""),
  category: z.enum(categories, "Choose a category."),
  imageAssetId: z.uuid().nullish(),
  altText: text(limits.altText, "Image description").default(""),
  externalUrl: z.string().default("").transform((v, ctx) => {
    if (!v.trim()) return null;
    const u = safeUrl(v);
    if (!u) { ctx.addIssue({ code: "custom", message: "Use a full public web address, such as https://example.com." }); return z.NEVER; }
    return u;
  }),
  location: text(limits.location, "Location").default(""),
  dedication: text(limits.dedication, "Dedication").default(""),
});
export type ContentInput = z.input<typeof contentSchema>;
export type Content = z.output<typeof contentSchema>;

export const giftSchema = z.object({
  senderName: required(limits.giftName, "Your name"),
  recipientName: text(limits.giftName, "Their name").default(""),
  privateMessage: text(limits.giftMessage, "Private message").default(""),
});
export const checkoutSchema = z.object({
  second: secondSchema, content: contentSchema, gift: giftSchema.nullish(),
  acceptTerms: z.literal(true, "Please accept the terms to continue."),
  expectedAmount: z.number().int().min(0),
  referral: z.string().regex(/^[a-z0-9]{4,20}$/).nullish(),
});
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254));

/** Only same-site paths. Blocks //evil.com, /\evil.com and absolute URLs. */
export function safeNext(p: string | null | undefined, fallback = "/dashboard"): string {
  return p && /^\/(?![/\\])[^\s\\]*$/.test(p) ? p : fallback;
}
