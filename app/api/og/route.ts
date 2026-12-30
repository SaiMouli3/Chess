import { route } from "@/lib/server/http";
import { renderBrandCard } from "@/lib/server/render";
let card: Promise<Uint8Array> | undefined;
export const GET = route(async () => new Response((await (card ??= renderBrandCard())) as BodyInit, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } }));
