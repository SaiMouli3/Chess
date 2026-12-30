import { NextResponse, type NextRequest } from "next/server";
/** Per-request nonce for a strict Content Security Policy. */
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID()), dev = process.env.NODE_ENV === "development";
  const csp = [`default-src 'self'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' blob: data:`,
    `media-src 'self' blob:`, `font-src 'self'`, `connect-src 'self'${dev ? " ws:" : ""}`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'self'`, `object-src 'none'`].join("; ");
  const headers = new Headers(req.headers); headers.set("x-nonce", nonce); headers.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers } }); res.headers.set("content-security-policy", csp); return res;
}
export const config = { matcher: [{ source: "/((?!api|_next/static|_next/image|fonts|art|icon|robots.txt|sitemap.xml).*)", missing: [{ type: "header", key: "next-router-prefetch" }] }] };
