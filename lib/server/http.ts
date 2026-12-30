import "./server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError } from "./errors";
import { sql } from "./db";
import { digest } from "./crypto";
import { env } from "./env";

/** Behind a proxy the left-most address can be forged, so use the last hop that the platform appended. */
export function clientIp(req: Request): string {
  const real = req.headers.get("x-real-ip");
  if (real) return real;
  return req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local";
}

export async function rateLimit(name: string, key: string, max: number, windowSeconds: number) {
  const bucket = `${name}:${digest(key).slice(0, 24)}`;
  const [r] = await sql<{ hits: number }>(
    `insert into rate_limits (bucket, hits, resets_at) values ($1, 1, now() + make_interval(secs => $2))
     on conflict (bucket) do update set
       hits = case when rate_limits.resets_at <= now() then 1 else rate_limits.hits + 1 end,
       resets_at = case when rate_limits.resets_at <= now() then excluded.resets_at else rate_limits.resets_at end
     returning hits`, [bucket, windowSeconds]);
  if (r.hits > max) throw new AppError(429, "rate_limited", "Too many attempts. Please wait a moment and try again.");
}

/** Reject cross-site writes. SameSite=Lax cookies are the first line, this is the second. */
function assertSameOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (new URL(origin).host !== host) throw new AppError(403, "bad_origin", "This request came from another site.");
}

export const json = (data: unknown, init?: ResponseInit) => {
  const r = NextResponse.json(data, init);
  if (!r.headers.has("cache-control")) r.headers.set("cache-control", "no-store");
  return r;
};

type Ctx<P> = { params: Promise<P> };
export function route<P = Record<string, string>>(fn: (req: Request, params: P) => Promise<Response>, opts: { crossOrigin?: boolean } = {}) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      env();
      if (!opts.crossOrigin) assertSameOrigin(req);
      return await fn(req, await ctx.params);
    } catch (e) { return errorResponse(e); }
  };
}
export function errorResponse(e: unknown) {
  if (e instanceof AppError) return json({ error: e.message, code: e.code, fields: e.fields }, { status: e.status });
  if (e instanceof z.ZodError) {
    const fields: Record<string, string> = {};
    for (const i of e.issues) fields[i.path.join(".")] ??= i.message;
    return json({ error: "Please check the highlighted fields.", code: "invalid", fields }, { status: 422 });
  }
  // Message only: never the request body, which may hold private words.
  console.error("[api]", e instanceof Error ? e.message : "unknown error");
  return json({ error: "Something went wrong on our side. Nothing was lost. Please try again.", code: "internal" }, { status: 500 });
}
export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try { raw = await req.json(); } catch { throw new AppError(400, "bad_json", "The request could not be read."); }
  return schema.parse(raw);
}
