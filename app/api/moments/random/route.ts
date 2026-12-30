import { json, route } from "@/lib/server/http";
import { randomMoment } from "@/lib/server/moments";
export const GET = route(async (req) => json({ moment: await randomMoment((new URL(req.url).searchParams.get("not") ?? "").split(",").filter(Boolean).slice(0, 200).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 86400)) }));
