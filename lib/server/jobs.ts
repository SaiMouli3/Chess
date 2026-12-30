import "./server-only";
import { sql } from "./db";
import { deliverNotifications } from "./notifications";
import { processRefunds, queueRenewalReminders, sweepExpired, sweepHolds } from "./reservations";
import { sweepOrphanUploads } from "./images";
import { renderNextVideo } from "./videos";
import { simulationsAllowed } from "./env";

const last: Record<string, number> = {};
const every = (name: string, seconds: number) => { const due = Date.now() - (last[name] ?? 0) >= seconds * 1000; if (due) last[name] = Date.now(); return due; };

/** One pass of background work. Every step is idempotent and safe to run from several processes. */
export async function runJobs(opts: { video?: boolean; force?: boolean } = {}) {
  const step = async (name: string, seconds: number, fn: () => Promise<unknown>) => {
    if (!opts.force && !every(name, seconds)) return;
    try { await fn(); } catch (e) { console.error(`[job:${name}]`, (e as Error).message); }
  };
  await step("holds", 15, sweepHolds);
  await step("refunds", 15, processRefunds);
  await step("mail", 3, deliverNotifications);
  await step("expired", 60, sweepExpired);
  await step("reminders", 3600, queueRenewalReminders);
  await step("uploads", 3600, sweepOrphanUploads);
  await step("tidy", 3600, async () => {
    await sql(`delete from rate_limits where resets_at < now()`);
    await sql(`delete from login_tokens where expires_at < now() - interval '1 day'`);
    await sql(`delete from sessions where expires_at < now()`);
    await sql(`delete from analytics_events where occurred_at < now() - interval '400 days' and event_type <> 'story_view'`);
  });
  // Demonstrations only: keep fictional stories near the present.
  if (simulationsAllowed()) await step("demo", 60, async () => { const { seedIfEmpty } = await import("./seed"); if ((await sql(`select 1 from profiles where email = 'rolling@example.com'`)).length) await seedIfEmpty(); });
  if (opts.video !== false) await step("video", 3, renderNextVideo);
}

const g = globalThis as unknown as { __worker?: boolean };
export function startInlineWorker() {
  if (g.__worker) return;
  g.__worker = true;
  const loop = async () => { await runJobs(); setTimeout(loop, 2000).unref(); };
  setTimeout(loop, 1500).unref();
}
