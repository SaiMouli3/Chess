import { errorResponse } from "@/lib/server/http";
import { availability } from "@/lib/server/moments";
export const dynamic = "force-dynamic";
/** Raw bitsets. The "+text" suffix marks the type as compressible, so the server gzips it; the framework removes a hand-set content-encoding. */
export async function GET(req: Request) {
  try {
    const a = await availability(), etag = `W/"a${a.version}"`, headers: Record<string, string> = { etag, "cache-control": "public, max-age=0, s-maxage=2, stale-while-revalidate=10, must-revalidate" };
    if (req.headers.get("if-none-match")?.includes(`a${a.version}"`)) return new Response(null, { status: 304, headers });
    return new Response(a.bytes as BodyInit, { headers: { ...headers, "content-type": "application/vnd.availability+text" } });
  } catch (e) { return errorResponse(e); }
}
