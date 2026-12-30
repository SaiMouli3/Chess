// Builds once into its own folder, starts from an empty embedded database, and serves the result in demo mode.
import { execSync, spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
const port = process.env.PORT ?? "3100", env = { ...process.env, APP_MODE: "demo", NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1", PGLITE_DIR: ".data/e2e", STORAGE_DIR: ".data/e2e-files", DATABASE_URL: "", NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL ?? `http://localhost:${port}` };
for (const d of [".data/e2e", ".data/e2e-files"]) rmSync(d, { recursive: true, force: true });
if (!process.env.E2E_SKIP_BUILD || !existsSync(".next-e2e/BUILD_ID")) execSync("npx next build", { stdio: "inherit", env });
const child = spawn("npx", ["next", "start", "-p", port], { stdio: "inherit", env }); for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => child.kill(s)); child.on("exit", (c) => process.exit(c ?? 0));
