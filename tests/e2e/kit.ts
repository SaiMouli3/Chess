import { expect, test as base, type Page } from "@playwright/test";
import sharp from "sharp";
/** Each test looks like a different visitor, so rate limits stay on and tests stay independent. */
export const test = base.extend<{ errors: string[] }>({
  context: async ({ context }, use) => { await context.setExtraHTTPHeaders({ "x-real-ip": `10.${[1, 2, 3].map(() => Math.floor(Math.random() * 250)).join(".")}` }); await context.addInitScript(() => { try { if (!sessionStorage.getItem("first")) localStorage.setItem("seen", "1"); if (!sessionStorage.getItem("renderer")) sessionStorage.setItem("renderer", "webgl"); } catch { /* fine */ } }); await use(context); },
  errors: [async ({ page }, use) => { const e: string[] = []; page.on("pageerror", (x) => e.push(x.message)); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|GPU|WebGL/.test(m.text())) e.push(m.text()); }); await use(e); expect(e, "the page must not log errors").toEqual([]); }, { auto: true }],
});
export { expect };
export const who = (n = "guest") => `${n}-${Math.random().toString(36).slice(2, 9)}@example.com`;
export async function code(page: Page, email: string) { const r = await page.request.get(`/dev/mailbox?to=${encodeURIComponent(email)}`), m = /(\d{6}) is your sign-in code/.exec(await r.text()); expect(m, `a code for ${email}`).not.toBeNull(); return m![1]; }
export async function fillLogin(page: Page, email: string) { await page.getByLabel("Email address").fill(email); await page.getByRole("button", { name: "Email me a code" }).click(); await expect(page.getByLabel("Six-digit code")).toBeVisible(); await page.getByLabel("Six-digit code").fill(await code(page, email)); }
export async function login(page: Page, email: string, next = "/dashboard") { await page.goto(`/login?next=${encodeURIComponent(next)}`); await fillLogin(page, email); await page.waitForURL((u) => u.pathname === next); }
export const picture = () => sharp({ create: { width: 800, height: 1000, channels: 3, background: { r: 120, g: 90, b: 60 } } }).jpeg().toBuffer();
export async function choose(page: Page, slug: string, q = "") { await page.goto(`/claim?t=${slug}${q}`); await page.getByRole("button", { name: "Choose this second" }).click(); await page.waitForURL("**/claim/create"); }
export async function write(page: Page, headline: string, o: { photo?: boolean } = {}) {
  await page.getByRole("button", { name: "Memory" }).click(); await page.getByLabel("Display name").fill("Nell"); await page.getByLabel(/^Headline/).fill(headline); await page.getByLabel(/^Message/).fill("Written by a test.");
  if (o.photo) { await page.locator('input[type="file"]').setInputFiles({ name: "p.jpg", mimeType: "image/jpeg", buffer: await picture() }); await page.getByRole("button", { name: "Use photograph" }).click(); await page.getByLabel("Describe it for people who cannot see it").fill("A brown square"); }
  await page.getByRole("button", { name: "See your preview" }).click(); await page.waitForURL("**/claim/preview");
}
export async function toCheckout(page: Page, email: string) { await page.getByRole("button", { name: "Continue" }).first().click(); await page.waitForURL("**/claim/checkout"); await fillLogin(page, email); await expect(page.getByRole("timer")).toContainText("Held for you"); }
export async function pay(page: Page, outcome: string | RegExp = /^Pay$/) { await page.getByLabel(/I accept the/).check(); await page.getByRole("button", { name: /^Pay \$/ }).click(); await page.waitForURL("**/dev/checkout/**"); await page.getByRole("button", { name: outcome }).click(); }
/** From nothing to a confirmed payment. */
export async function buy(page: Page, slug: string, headline: string, email = who("buyer"), o: { photo?: boolean; q?: string } = {}) { await choose(page, slug, o.q); if (o.q) await page.getByLabel("Your name").fill("Theo"); await write(page, headline, o); await toCheckout(page, email); await pay(page); await expect(page.getByRole("heading", { level: 1 })).toContainText(/second is (yours|theirs)/, { timeout: 25_000 }); return email; }
export async function approve(page: Page, headline: string) { await login(page, "admin@example.com", "/admin/moderation"); const row = page.getByRole("listitem").filter({ hasText: headline }); await row.getByRole("button", { name: "Approve", exact: true }).click(); await expect(row).toHaveCount(0); }
export const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "no sideways scrolling").toBeLessThanOrEqual(0);
/** The 3D clock is slow without a graphics card. Flows that are not about it use the 2D one; the main purchase journey and every clock test keep 3D. */
export const flatClock = () => test.beforeEach(async ({ context }, info) => { if (!info.title.startsWith("claims a second")) await context.addInitScript(() => { try { sessionStorage.setItem("renderer", "canvas"); } catch { /* fine */ } }); });
