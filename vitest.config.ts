import path from "node:path";
import { defineConfig } from "vitest/config";
const alias = { "@": path.resolve(import.meta.dirname) };
export default defineConfig({ test: { projects: [
  { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" } },
  { resolve: { alias }, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], environment: "node", globalSetup: "tests/integration/postgres.ts", testTimeout: 20_000, hookTimeout: 40_000 } },
] } });
