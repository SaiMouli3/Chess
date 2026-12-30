import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { chownSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestProject } from "vitest/node";
declare module "vitest" { interface ProvidedContext { pg: string } }
/**
 * Uses TEST_DATABASE_URL, or starts a throwaway PostgreSQL if its binaries are installed.
 * Otherwise every file runs on PGlite and the tests that need several connections are skipped.
 */
export default async function setup(p: TestProject) {
  if (process.env.TEST_DATABASE_URL) { p.provide("pg", process.env.TEST_DATABASE_URL); return; }
  const root = "/usr/lib/postgresql", v = existsSync(root) ? readdirSync(root).sort().pop() : undefined, bin = v && path.join(root, v, "bin");
  if (!bin || !existsSync(path.join(bin, "initdb"))) { console.warn("PostgreSQL is not installed: running on PGlite, concurrency tests are skipped."); p.provide("pg", ""); return; }
  const dir = mkdtempSync(path.join(tmpdir(), "seconds-pg-")), port = 20000 + Math.floor(Math.random() * 20000), opt: { uid?: number; gid?: number } = {};
  // PostgreSQL refuses to run as root, which is what containers usually are.
  if (process.getuid?.() === 0) { opt.uid = Number(execFileSync("id", ["-u", "postgres"])); opt.gid = Number(execFileSync("id", ["-g", "postgres"])); chownSync(dir, opt.uid, opt.gid); }
  execFileSync(path.join(bin, "initdb"), ["-D", dir, "-U", "test", "-A", "trust", "-N"], { ...opt, cwd: dir, stdio: "ignore" });
  const child: ChildProcess = spawn(path.join(bin, "postgres"), ["-D", dir, "-p", String(port), "-k", dir, "-c", "listen_addresses=127.0.0.1", "-c", "fsync=off", "-c", "max_connections=200"], { ...opt, cwd: dir, stdio: "ignore" });
  const { default: pg } = await import("pg"), url = `postgres://test@127.0.0.1:${port}/postgres`;
  for (let i = 0; ; i++) { const c = new pg.Client(url); try { await c.connect(); await c.end(); break; } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 100)); } }
  p.provide("pg", url);
  return async () => { const gone = new Promise((r) => child.once("exit", r)); child.kill("SIGINT"); await gone; rmSync(dir, { recursive: true, force: true }); };
}
