import "./server-only";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { env } from "./env";

/**
 * One SQL dialect, two drivers. DATABASE_URL set: node-postgres. Unset (development/demo only):
 * PGlite, a real PostgreSQL compiled to WebAssembly and persisted in .data/pg. Both run the same
 * migrations, constraints and row level security.
 */
export type Row = Record<string, any>;
export interface Db { query<T = Row>(sql: string, params?: unknown[]): Promise<T[]> }
interface Driver extends Db { tx<T>(fn: (db: Db) => Promise<T>): Promise<T>; exec(sql: string): Promise<void>; close(): Promise<void>; kind: "pg" | "pglite" }

export async function createPg(url: string, max = 10): Promise<Driver> {
  const { default: pg } = await import("pg");
  pg.types.setTypeParser(20, Number); // bigint counters fit in a double here
  const pool = new pg.Pool({ connectionString: url, max, ssl: env().DATABASE_SSL === "require" ? { rejectUnauthorized: true } : undefined });
  pool.on("error", (e) => console.error("[db] idle client error", e.message));
  const run = async (c: { query: Function }, sql: string, params?: unknown[]) => (await c.query(sql, params)).rows;
  return {
    kind: "pg",
    query: (sql, params) => run(pool, sql, params),
    exec: async (sql) => { await pool.query(sql); },
    close: () => pool.end(),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn({ query: (sql, params) => run(client, sql, params) as any });
        await client.query("commit");
        return out;
      } catch (e) { await client.query("rollback").catch(() => {}); throw e; } finally { client.release(); }
    },
  };
}

export async function createPglite(dir?: string): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) mkdirSync(dir, { recursive: true });
  const lite = await PGlite.create(dir ? { dataDir: dir } : {});
  return {
    kind: "pglite",
    query: async (sql, params) => (await lite.query(sql, params as any[])).rows as any,
    exec: async (sql) => { await lite.exec(sql); },
    close: () => lite.close(),
    tx: (fn) => lite.transaction((t) => fn({ query: async (sql, params) => (await t.query(sql, params as any[])).rows as any })) as any,
  };
}

export async function migrate(d: Driver, dir = path.join(process.cwd(), "db/migrations")) {
  await d.exec("create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())");
  const done = new Set((await d.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  const applied: string[] = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    // The path is pinned because the default starts with a schema named after the login role.
    // The file name is ours, never user input.
    await d.exec(`begin;\nset local search_path = public;\n${readFileSync(path.join(dir, f), "utf8")}\ninsert into schema_migrations(name) values ('${f}');\ncommit;`);
    applied.push(f);
  }
  return applied;
}

// Survives dev hot reload, which would otherwise open the same PGlite directory twice.
const g = globalThis as unknown as { __db?: Promise<Driver> };
export function driver(): Promise<Driver> {
  return (g.__db ??= (async () => {
    const e = env();
    if (e.DATABASE_URL) return createPg(e.DATABASE_URL);
    if (e.APP_MODE === "production") throw new Error("DATABASE_URL is required in production");
    const d = await createPglite(path.join(process.cwd(), process.env.PGLITE_DIR ?? ".data/pg"));
    await migrate(d);
    return d;
  })().catch((err) => { g.__db = undefined; throw err; }));
}
/** Tests swap in their own database. */
export const setDriver = (d: Driver) => { g.__db = Promise.resolve(d); };

/** System access. Use only for trusted server work. */
export const sql = async <T = Row>(text: string, params?: unknown[]) => (await driver()).query<T>(text, params);
export const tx = async <T>(fn: (db: Db) => Promise<T>) => (await driver()).tx(fn);
/** Run as a signed-in person. Row level security applies to every statement inside. */
export const asUser = <T>(userId: string, fn: (db: Db) => Promise<T>) =>
  tx(async (db) => {
    await db.query("select set_config('app.user_id', $1, true)", [userId]);
    await db.query("set local role app_user");
    return fn(db);
  });
export const asAnon = <T>(fn: (db: Db) => Promise<T>) =>
  tx(async (db) => { await db.query("set local role app_anon"); return fn(db); });
