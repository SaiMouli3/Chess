import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
const local = "/opt/pw-browsers/chromium", port = Number(process.env.E2E_PORT ?? 3100);
/** Runs against a real production build in demo mode, with its own embedded database. */
export default defineConfig({
  testDir: "tests/e2e", fullyParallel: true, workers: process.env.CI ? 2 : 4, timeout: 90_000, expect: { timeout: 12_000 }, reporter: [["list"]], retries: 0,
  use: { baseURL: `http://localhost:${port}`, viewport: { width: 1440, height: 900 }, screenshot: "only-on-failure",
    launchOptions: { executablePath: existsSync(local) ? local : undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } },
  webServer: { command: "npm run e2e:server", url: `http://localhost:${port}/api/time`, timeout: 180_000, reuseExistingServer: true, env: { PORT: String(port), NEXT_PUBLIC_SITE_URL: `http://localhost:${port}` } },
});
