export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env, isProd } = await import("./lib/server/env");
  const e = env(); // throws here, before serving a single request, if production is misconfigured
  const { driver } = await import("./lib/server/db");
  await driver();
  if (e.APP_MODE === "demo" || (!isProd() && !e.DATABASE_URL)) { const { seedIfEmpty } = await import("./lib/server/seed"); await seedIfEmpty(); }
  if (e.WORKER_INLINE === "true" || (e.WORKER_INLINE !== "false" && !isProd())) (await import("./lib/server/jobs")).startInlineWorker();
}
