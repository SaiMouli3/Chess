import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { commerce, site } from "@/config/site";
import { jobTemplates, magicLink, type JobType } from "@/lib/email/templates";
import { formatMoney, quote, secondsInTier, tierOf, tiers } from "@/lib/pricing";
import { blockingStates, canTransition, reservationStates, transitions } from "@/lib/reservation-state";
import { readEnv } from "@/lib/server/env";
import { signWebhook, verifyWebhook } from "@/lib/server/payments/signature";
import { sniff } from "@/lib/server/images";
import { parseTime } from "@/lib/time";
import { checkoutSchema, cleanText, contentSchema, emailSchema, giftSchema, safeNext, safeUrl } from "@/lib/validation";
const s = (t: string) => parseTime(t)!;
describe("pricing", () => {
  it.each([["11:11:11", "iconic", 9900], ["00:00:00", "iconic", 9900], ["12:00:00", "iconic", 9900], ["23:59:59", "iconic", 9900], ["06:00:00", "premium", 4900], ["12:34:56", "premium", 4900], ["07:07:07", "repeating", 1900], ["12:33:21", "pattern", 900], ["07:07:00", "pattern", 900], ["09:30:00", "pattern", 900], ["18:45:12", "standard", 300]])("%s is %s", (t, tier, amount) => expect(quote(s(t))).toMatchObject({ tier, amount, currency: "USD" }));
  it("puts each second in exactly one tier", () => expect(tiers.reduce((n, t) => n + secondsInTier(t).length, 0)).toBe(86400));
  it("lets an administrator override win, even at a lower price", () => { expect(quote(s("11:11:11"), 100).amount).toBe(100); expect(quote(1, 0)).toMatchObject({ amount: 0, overridden: true }); expect(tierOf(s("11:11:11"))).toBe("iconic"); expect(() => quote(1, 1.5)).toThrow(); expect(() => quote(1, -1)).toThrow(); });
  it("renews at the configured multiple", () => expect(quote(5, null, "renewal").amount).toBe(Math.round(commerce.prices.standard * commerce.renewalMultiplier)));
  it("formats minor units", () => { expect(formatMoney(300)).toBe("$3"); expect(formatMoney(1950)).toBe("$19.50"); });
});
describe("reservation states", () => {
  it("matches the database trigger", () => { const q = readFileSync("db/migrations/0001_init.sql", "utf8"); for (const from of reservationStates) { const m = new RegExp(`when '${from}' then new.state in \\(([^)]+)\\)`).exec(q), db = m ? m[1].replace(/'/g, "").split(",").map((x) => x.trim()) : []; expect([...db].sort(), from).toEqual([...transitions[from]].sort()); } });
  it("never sells without payment and never leaves a refund", () => { expect(canTransition("HELD", "ACTIVE")).toBe(false); expect(canTransition("PAYMENT_PENDING", "ACTIVE")).toBe(false); expect(transitions.REFUNDED).toEqual([]); expect(blockingStates).not.toContain("EXPIRED"); });
});
describe("input", () => {
  const ok = { displayName: "Nell", headline: "Hi", category: "love" };
  it("accepts the minimum and trims", () => expect(contentSchema.parse({ ...ok, headline: "  Hi  " })).toMatchObject({ headline: "Hi", message: "", externalUrl: null }));
  it("enforces lengths, category and links", () => { for (const bad of [{ headline: "" }, { headline: "x".repeat(81) }, { displayName: "x".repeat(41) }, { message: "x".repeat(281) }, { category: "ads" }, { externalUrl: "javascript:alert(1)" }, { imageAssetId: "1" }]) expect(contentSchema.safeParse({ ...ok, ...bad }).success, JSON.stringify(bad)).toBe(false); });
  it("removes characters that disguise text", () => expect(cleanText("a\u202Eb\u0000c\n\n\n\nd")).toBe("abc\n\nd"));
  it("allows only public web links", () => { expect(safeUrl("example.com/a")).toBe("https://example.com/a"); for (const u of ["ftp://a.com", "data:text/html,x", "http://127.0.0.1", "http://localhost", "https://u:p@a.com", "https://a.com:8080", "http://x.internal", "//a"]) expect(safeUrl(u), u).toBeNull(); });
  it("never redirects off site", () => { expect(safeNext("/claim/checkout?x=1")).toBe("/claim/checkout?x=1"); for (const n of ["//evil.com", "/\\evil.com", "https://evil.com", "", null]) expect(safeNext(n)).toBe("/dashboard"); });
  it("requires terms at checkout", () => expect(checkoutSchema.safeParse({ second: 1, content: ok, acceptTerms: false, expectedAmount: 300 }).success).toBe(false));
  it("normalises email and limits gift notes", () => { expect(emailSchema.parse(" A@Example.COM ")).toBe("a@example.com"); expect(giftSchema.safeParse({ senderName: "A", privateMessage: "x".repeat(601) }).success).toBe(false); });
  it("recognises images by their bytes", () => { expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0]))).toBe("jpeg"); expect(sniff(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull(); });
});
describe("webhook signatures", () => {
  const secret = "whsec_" + Buffer.from("test").toString("base64"), now = 1_800_000_000_000, ts = String(now / 1000), h = (o: object = {}) => new Headers({ "webhook-id": "e1", "webhook-timestamp": ts, "webhook-signature": signWebhook(secret, "e1", ts, "{}"), ...o });
  it("accepts a valid one, also among several", () => { expect(verifyWebhook(secret, h(), "{}", now)).toBe("e1"); expect(verifyWebhook(secret, h({ "webhook-signature": `v1,bad ${signWebhook(secret, "e1", ts, "{}")}` }), "{}", now)).toBe("e1"); });
  it("refuses a changed body, id, old time or missing header", () => { expect(() => verifyWebhook(secret, h(), "{ }", now)).toThrow(); expect(() => verifyWebhook(secret, h({ "webhook-id": "e2" }), "{}", now)).toThrow(); expect(() => verifyWebhook(secret, h(), "{}", now + 400_000)).toThrow(); expect(() => verifyWebhook(secret, new Headers(), "{}", now)).toThrow(); });
});
describe("production fails closed", () => {
  const full = { NODE_ENV: "production", DATABASE_URL: "postgres://x", CRON_SECRET: "x", RESEND_API_KEY: "x", EMAIL_FROM: "a@example.com", NEXT_PUBLIC_SITE_URL: "https://example.com", SESSION_SECRET: "s".repeat(32), DODO_PAYMENTS_API_KEY: "x", DODO_PAYMENTS_WEBHOOK_KEY: "x", DODO_PRODUCT_ID: "x" };
  it("starts only when complete", () => { expect(readEnv(full).APP_MODE).toBe("production"); for (const k of Object.keys(full).filter((k) => k !== "NODE_ENV")) expect(() => readEnv({ ...full, [k]: "" }), k).toThrow(/Refusing/); });
  it("refuses simulated payments, http and short secrets", () => { for (const x of [{ PAYMENT_PROVIDER: "mock" }, { NEXT_PUBLIC_SITE_URL: "http://example.com" }, { SESSION_SECRET: "short" }]) expect(() => readEnv({ ...full, ...x })).toThrow(/Refusing/); });
  it("keeps live payments out of demos", () => expect(() => readEnv({ APP_MODE: "demo", PAYMENT_PROVIDER: "dodo", DODO_ENVIRONMENT: "live" })).toThrow(/Live payments/));
  it("locks hosted demonstrations", () => { const d = { APP_MODE: "demo", RENDER_EXTERNAL_URL: "https://x.onrender.com" }; expect(() => readEnv(d)).toThrow(/DEMO_PASSWORD/); expect(() => readEnv({ ...d, DEMO_PASSWORD: "short" })).toThrow(); expect(readEnv({ ...d, DEMO_PASSWORD: "long enough here" }).APP_MODE).toBe("demo"); });
  it("needs nothing in development", () => expect(readEnv({}).PAYMENT_PROVIDER).toBe("mock"));
});
describe("emails", () => {
  const p = { second: 40271, headline: "<b>Hi</b>", amount: 300, currency: "USD", orderId: "o", endAt: "2027-01-01T00:00:00Z", days: 7, reason: "<script>" };
  it.each(Object.keys(jobTemplates) as JobType[])("%s has a subject, text and escaped html", (t) => { const m = jobTemplates[t](p); expect(m.subject).toBeTruthy(); expect(m.text).toContain(site.name); expect(m.html).not.toMatch(/<script>|<b>Hi/); expect(m.html + m.text).not.toMatch(/undefined|NaN/); });
  it("puts the code in the sign-in email", () => expect(magicLink({ url: "http://x", code: "123456", minutes: 15 }).text).toContain("15 minutes"));
});
