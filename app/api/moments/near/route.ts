import { z } from "zod";
import { json, route } from "@/lib/server/http";
import { preceding, upcoming } from "@/lib/server/moments";
export const GET = route(async (req) => {
  // Rounded to 10 seconds so thousands of simultaneous visitors share a handful of cached answers.
  const s = z.coerce.number().int().min(0).max(86399).parse(new URL(req.url).searchParams.get("s")), at = Math.floor(s / 10) * 10;
  const [next, recent] = await Promise.all([upcoming(at, 30), preceding(at + 10 > 86399 ? 86399 : at + 10, 14)]);
  return json({ next: next.filter((m) => m.second > s || m.second < at), recent: recent.filter((m) => m.second <= s || m.second >= at + 10).slice(0, 8) });
});
