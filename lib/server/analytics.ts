import "./server-only";
import { sql } from "./db";
import { digest } from "./crypto";
import { clientIp } from "./http";

/** Cookie-free. The reference changes every day and cannot be reversed to an address or followed across days. */
export const anonymousRef = (req: Request) =>
  digest(`${new Date().toISOString().slice(0, 10)}|${clientIp(req)}|${req.headers.get("user-agent") ?? ""}`).slice(0, 24);
export const isBot = (req: Request) => /bot|crawl|spider|preview|headless|lighthouse|facebookexternalhit|slurp/i.test(req.headers.get("user-agent") ?? "bot");
export async function track(ref: string, events: { type: string; second?: number; source?: string | null }[]) {
  for (const e of events) {
    // One view per visitor per story per half hour, so a refresh never inflates a number shown to customers.
    await sql(`insert into analytics_events (reservation_id, event_type, anonymous_session_reference, source)
      select r.id, $2::text, $3::text, $4 from (select 1) x left join reservations r on r.second_of_day = $1::int and r.state = 'ACTIVE'
      where not ($2::text = 'story_view' and (r.id is null or exists (select 1 from analytics_events a where a.reservation_id = r.id and a.event_type = 'story_view' and a.anonymous_session_reference = $3::text and a.occurred_at > now() - interval '30 minutes')))`,
      [e.second ?? null, e.type, ref, e.source?.slice(0, 60) ?? null]);
  }
}
