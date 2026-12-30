import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, inject } from "vitest";
import { commerce } from "@/config/site";
import { quote } from "@/lib/pricing";
import { createPg, createPglite, driver, migrate, setDriver, sql } from "@/lib/server/db";
import { mockProvider, mockWebhook } from "@/lib/server/payments/mock";
import { processPaymentEvent, startCheckout } from "@/lib/server/reservations";
import { contentSchema } from "@/lib/validation";
import { moderate } from "@/lib/server/admin";

export const realPg = !!inject("pg");
/** Every test file gets its own empty database, so files can run at the same time. */
export function useDatabase() {
  let name = "";
  beforeAll(async () => {
    process.env.STORAGE_DIR = path.relative(process.cwd(), mkdtempSync(path.join(tmpdir(), "seconds-files-")));
    if (realPg) {
      name = `t_${process.pid}_${Math.random().toString(36).slice(2, 10)}`; const c = new pg.Client(inject("pg")); await c.connect(); await c.query(`create database ${name}`); await c.end();
      const u = new URL(inject("pg")); u.pathname = `/${name}`; setDriver(await createPg(u.toString(), 40));
    } else setDriver(await createPglite());
    // Roles belong to the whole server, so only one file may create them at a time.
    if (realPg) { const c = new pg.Client(inject("pg")); await c.connect(); await c.query("select pg_advisory_lock(42)"); try { await migrate(await driver()); } finally { await c.end(); } } else await migrate(await driver());
  });
  afterAll(async () => { await (await driver()).close(); });
}
let n = 0;
export async function person(role = "member") { const email = `p${++n}-${Math.random().toString(36).slice(2, 7)}@example.com`; const [u] = await sql<any>(`insert into profiles (email, role) values ($1,$2) returning *`, [email, role]); return u; }
export const story = (x: object = {}) => contentSchema.parse({ displayName: "Nell", headline: "A small moment", message: "Hello", category: "family", ...x });
export const checkout = (u: any, second: number, x: object = {}) => startCheckout({ userId: u.id, email: u.email, anon: null, second, content: story(), expectedAmount: quote(second).amount, ...x });
export const orderRow = async (id: string) => (await sql(`select o.*, r.state, r.second_of_day, r.end_at, r.start_at, r.visibility from orders o join reservations r on r.id = o.reservation_id where o.id = $1`, [id]))[0];
/** Delivers through the signed webhook parser, exactly like the HTTP route. */
export async function deliver(orderId: string, type: any = "payment.succeeded", x: any = {}) {
  const o = await orderRow(orderId), w = mockWebhook({ type, orderId, checkoutId: o.provider_checkout_id, paymentId: o.provider_payment_id ?? `pay_${orderId}`, amount: o.amount_minor, currency: commerce.currency, tax: 0, ...x });
  return processPaymentEvent("mock", mockProvider.parseWebhook(w.body, w.headers));
}
export async function buy(u: any, second: number, x: object = {}) { const c = await checkout(u, second, x); await deliver(c.orderId); return orderRow(c.orderId); }
export const pendingVersion = async (reservationId: string) => (await sql(`select id from moment_versions where reservation_id = $1 and moderation_status = 'pending' order by created_at desc limit 1`, [reservationId]))[0]?.id as string;
export async function publish(u: any, second: number, x: object = {}) { const o = await buy(u, second, x), admin = await person("admin"); await moderate(admin, await pendingVersion(o.reservation_id), "approve", null, ""); return { ...(await orderRow(o.id)), admin } as any; }
export const until = async (fn: () => Promise<boolean>) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 30)); } throw new Error("Timed out waiting"); };
