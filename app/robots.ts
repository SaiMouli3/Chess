import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { simulationsAllowed } from "@/lib/server/env";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots { return simulationsAllowed() ? { rules: { userAgent: "*", disallow: "/" } } : { rules: { userAgent: "*", allow: ["/", "/api/og", "/api/media/", "/api/second/"], disallow: ["/api/", "/dashboard", "/admin", "/claim/", "/success", "/login", "/gift/", "/dev/"] }, sitemap: `${site.url}/sitemap.xml` }; }
