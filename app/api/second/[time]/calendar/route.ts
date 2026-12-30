import { displayHost, site } from "@/config/site";
import { buildIcs } from "@/lib/ics";
import { notFound } from "@/lib/server/errors";
import { route } from "@/lib/server/http";
import { momentAt } from "@/lib/server/moments";
import { fromSlug } from "@/lib/time";
export const GET = route<{ time: string }>(async (req, { time }) => {
  const s = fromSlug(time), m = s === null ? null : await momentAt(s); if (!m) throw notFound("That story");
  return new Response(buildIcs({ second: m.second, title: m.headline, url: `${site.url}/second/${time}`, brand: site.name, host: displayHost, until: m.endsAt, now: Date.now(), daily: new URL(req.url).searchParams.has("daily") }), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${time}.ics"`, "cache-control": "no-store" } });
});
