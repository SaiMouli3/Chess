import { NextResponse, type NextRequest } from "next/server";
/** One shared password in front of a hosted demonstration, whose test mailbox would otherwise let anyone sign in as anyone. */
function locked(req: NextRequest) {
  const want = process.env.DEMO_PASSWORD; if (!want || process.env.APP_MODE !== "demo" || req.nextUrl.pathname === "/api/time") return false; // the host's health check
  let got = ""; try { const [kind, v] = (req.headers.get("authorization") ?? "").split(" "); if (kind === "Basic") got = new TextDecoder().decode(Uint8Array.from(atob(v), (c) => c.charCodeAt(0))).split(":").slice(1).join(":"); } catch { /* malformed: stays locked */ }
  let diff = got.length ^ want.length; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (got.charCodeAt(i) || 0); return diff !== 0;
}
/** Per-request nonce for a strict Content Security Policy. */
export function proxy(req: NextRequest) {
  if (locked(req)) return new NextResponse("This demonstration is private.", { status: 401, headers: { "www-authenticate": 'Basic realm="Private demonstration", charset="UTF-8"', "cache-control": "no-store" } });
  if (req.nextUrl.pathname.startsWith("/api/") || req.headers.has("next-router-prefetch") || /^\/(robots\.txt|sitemap\.xml)$/.test(req.nextUrl.pathname)) return NextResponse.next();
  const nonce = btoa(crypto.randomUUID()), dev = process.env.NODE_ENV === "development";
  const csp = [`default-src 'self'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' blob: data:`,
    `media-src 'self' blob:`, `font-src 'self'`, `connect-src 'self'${dev ? " ws:" : ""}`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'self'`, `object-src 'none'`].join("; ");
  const headers = new Headers(req.headers); headers.set("x-nonce", nonce); headers.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers } }); res.headers.set("content-security-policy", csp); return res;
}
export const config = { matcher: ["/((?!_next/static|fonts/|art/|icon).*)"] };
