import { errorResponse } from "@/lib/server/http";
import { availability } from "@/lib/server/moments";
import { gzipSync } from "node:zlib";
export const dynamic = "force-dynamic";
const zipped = new WeakMap<Uint8Array, Uint8Array>();
export async function GET(req: Request) {
  try {
    const a = await availability(), etag = `"a${a.version}"`, headers: Record<string, string> = { etag, "cache-control": "public, max-age=0, s-maxage=2, stale-while-revalidate=10, must-revalidate", vary: "accept-encoding" };
    if (req.headers.get("if-none-match")?.includes(`a${a.version}"`)) return new Response(null, { status: 304, headers });
    headers["content-type"] = "application/octet-stream";
    if (!/\bgzip\b/.test(req.headers.get("accept-encoding") ?? "")) return new Response(a.bytes as BodyInit, { headers });
    let z = zipped.get(a.bytes); if (!z) zipped.set(a.bytes, (z = new Uint8Array(gzipSync(a.bytes))));
    return new Response(z as BodyInit, { headers: { ...headers, "content-encoding": "gzip" } });
  } catch (e) { return errorResponse(e); }
}
