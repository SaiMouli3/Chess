import { errorResponse, json } from "@/lib/server/http";
import { currentVersion } from "@/lib/server/moments";
export const dynamic = "force-dynamic";
// One poller per process no matter how many people are connected. Only a version number is ever broadcast.
const clients = new Set<(v: number) => void>(); let timer: ReturnType<typeof setInterval> | undefined, last = 0;
function watch() { timer ??= setInterval(async () => { if (!clients.size) { clearInterval(timer); timer = undefined; return; } try { const v = await currentVersion(); if (v !== last) { last = v; clients.forEach((f) => f(v)); } } catch { /* database blip: clients keep their data */ } }, 1500); }
export async function GET(req: Request) {
  try {
    const v = await currentVersion(); if (new URL(req.url).searchParams.has("once")) return json({ version: v });
    const enc = new TextEncoder(); let done = () => {};
    const body = new ReadableStream({
      start(c) { const send = (s: string) => { try { c.enqueue(enc.encode(s)); } catch { done(); } }, push = (n: number) => send(`data: ${n}\n\n`), beat = setInterval(() => send(": \n\n"), 25_000);
        done = () => { clearInterval(beat); clients.delete(push); try { c.close(); } catch { /* closed */ } };
        send("retry: 5000\n"); push(v); clients.add(push); watch(); req.signal.addEventListener("abort", done); },
      cancel() { done(); },
    });
    return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
  } catch (e) { return errorResponse(e); }
}
