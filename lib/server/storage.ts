import "./server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { sql } from "./db";
import { env } from "./env";

/** All objects are private. The media route decides who may read them. */
export interface Storage { put(key: string, data: Uint8Array, mime: string): Promise<void>; get(key: string): Promise<Uint8Array | null>; remove(key: string): Promise<void> }
const check = (key: string) => { if (!/^[a-z0-9][a-z0-9/_.-]*$/i.test(key) || key.includes("..")) throw new Error("Invalid storage key"); return key; };

const local: Storage = {
  async put(key, data) { const f = file(key); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, data); },
  async get(key) { try { return await readFile(file(key)); } catch { return null; } },
  async remove(key) { await unlink(file(key)).catch((e) => { if (e.code !== "ENOENT") throw e; }); },
};
const file = (key: string) => path.join(process.cwd(), /*turbopackIgnore: true*/ env().STORAGE_DIR, check(key));

async function supa(method: string, key: string, data?: Uint8Array, mime?: string) {
  const e = env();
  return fetch(`${e.SUPABASE_URL}/storage/v1/object/${e.SUPABASE_BUCKET}/${check(key)}`, {
    method, signal: AbortSignal.timeout(30_000), body: data as BodyInit | undefined,
    headers: { authorization: `Bearer ${e.SUPABASE_SERVICE_ROLE_KEY}`, ...(mime ? { "content-type": mime, "x-upsert": "true" } : {}) },
  });
}
const supabase: Storage = {
  async put(key, data, mime) { const r = await supa("POST", key, data, mime); if (!r.ok) throw new Error(`Storage answered ${r.status}`); },
  async get(key) { const r = await supa("GET", key); if (r.status === 404 || r.status === 400) return null; if (!r.ok) throw new Error(`Storage answered ${r.status}`); return new Uint8Array(await r.arrayBuffer()); },
  async remove(key) { const r = await supa("DELETE", key); if (!r.ok && r.status !== 404 && r.status !== 400) throw new Error(`Storage answered ${r.status}`); },
};
/** For small demonstrations whose disk does not last. */
const database: Storage = {
  async put(key, data, mime) { await sql(`insert into stored_files (key, mime, data) values ($1,$2,$3) on conflict (key) do update set mime = excluded.mime, data = excluded.data`, [check(key), mime, Buffer.from(data)]); },
  async get(key) { const [f] = await sql<{ data: Uint8Array }>(`select data from stored_files where key = $1`, [check(key)]); return f ? new Uint8Array(f.data) : null; },
  async remove(key) { await sql(`delete from stored_files where key = $1`, [check(key)]); },
};
export const storage = () => ({ supabase, database, local })[env().STORAGE_DRIVER];
