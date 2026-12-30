import { env } from "@/lib/server/env";
import { forbidden } from "@/lib/server/errors";
import { json, route } from "@/lib/server/http";
import { safeEqual } from "@/lib/server/crypto";
import { runJobs } from "@/lib/server/jobs";
export const maxDuration = 60;
/** For platforms without a long-running worker. Send `Authorization: Bearer $CRON_SECRET` every minute. */
export const GET = route(async (req) => { const s = env().CRON_SECRET; if (!s || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${s}`)) throw forbidden(); await runJobs({ force: true, video: false }); return json({ ok: true }); });
