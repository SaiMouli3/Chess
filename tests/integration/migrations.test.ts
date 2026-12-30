import pg from "pg";
import { expect, inject, it } from "vitest";
import { createPg, createPglite, migrate } from "@/lib/server/db";
it("applies every migration once on the embedded database", async () => { const d = await createPglite(); expect((await migrate(d)).length).toBeGreaterThanOrEqual(3); expect(await migrate(d)).toEqual([]); await d.close(); });
it.runIf(!!inject("pg"))("is not confused by a login role that shares its name with a schema", async () => {
  const c = new pg.Client(inject("pg")); await c.connect();
  for (const role of ["app", "seconds_private"]) {
    const db = `role_${role}`; await c.query("select pg_advisory_lock(42)"); await c.query(`do $$ begin create role ${role} login superuser; exception when duplicate_object then null; end $$`); await c.query(`create database ${db} owner ${role}`);
    const u = new URL(inject("pg")); u.username = role; u.pathname = `/${db}`; const d = await createPg(u.toString(), 2);
    try { expect((await migrate(d)).length).toBeGreaterThanOrEqual(3); expect(await migrate(d)).toEqual([]); expect(await d.query("select table_schema from information_schema.tables where table_name = 'orders'")).toEqual([{ table_schema: "public" }]); expect(await d.query("select refund_requested_at from orders")).toEqual([]); } finally { await d.close(); await c.query("select pg_advisory_unlock(42)"); }
  }
  await c.end();
});
