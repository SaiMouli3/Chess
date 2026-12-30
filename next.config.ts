import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false, distDir: process.env.NEXT_DIST_DIR || ".next", agentRules: false,
  serverExternalPackages: ["@electric-sql/pglite", "pg", "sharp", "@napi-rs/canvas"],
  outputFileTracingIncludes: { "/**": ["./assets/**", "./db/migrations/**"] },
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    ];
    const forever = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
    return [{ source: "/(.*)", headers: security }, { source: "/fonts/:f*", headers: forever }, { source: "/art/:f*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      // A gift link is a credential: never leak it to other sites or caches.
      { source: "/gift/:token", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "private, no-store" }] },
      { source: "/login/verify", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] }];
  },
};
export default config;
