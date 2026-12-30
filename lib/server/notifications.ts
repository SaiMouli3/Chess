import "./server-only";
import { jobTemplates, type JobPayload, type JobType } from "@/lib/email/templates";
import type { Db } from "./db";
import { sql } from "./db";
import { sendMail } from "./mail";

/** dedupeKey makes a send idempotent: the same key can only ever be queued once. */
export async function enqueue(db: Db, type: JobType, to: string, reservationId: string | null, payload: JobPayload, dedupeKey: string) {
  await db.query(`insert into notification_jobs (reservation_id, recipient, notification_type, payload, dedupe_key)
    values ($1,$2,$3,$4,$5) on conflict (dedupe_key) do nothing`, [reservationId, to, type, JSON.stringify(payload), dedupeKey]);
}
const MAX_ATTEMPTS = 6;
export async function deliverNotifications(limit = 20): Promise<number> {
  // Jobs stuck in "sending" after a crash are retried; the provider key prevents a double send.
  const jobs = await sql<{ id: string; recipient: string; notification_type: JobType; payload: JobPayload; attempts: number; dedupe_key: string }>(
    `update notification_jobs set status = 'sending', attempts = attempts + 1, scheduled_at = now() where id in (
       select id from notification_jobs where (status = 'queued' and scheduled_at <= now()) or (status = 'sending' and scheduled_at < now() - interval '10 minutes')
       order by scheduled_at limit $1 for update skip locked) returning id, recipient, notification_type, payload, attempts, dedupe_key`, [limit]);
  for (const j of jobs) {
    try {
      await sendMail(j.recipient, jobTemplates[j.notification_type](j.payload), j.dedupe_key);
      await sql(`update notification_jobs set status = 'sent', sent_at = now() where id = $1`, [j.id]);
    } catch (e) {
      await sql(`update notification_jobs set status = $2, last_error = $3, scheduled_at = now() + make_interval(mins => $4) where id = $1`,
        [j.id, j.attempts >= MAX_ATTEMPTS ? "failed" : "queued", (e as Error).message.slice(0, 200), 2 ** j.attempts]);
    }
  }
  return jobs.length;
}
