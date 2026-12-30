import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { site } from "@/config/site";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { getUser } from "@/lib/server/auth";
import { simulationsAllowed } from "@/lib/server/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url), title: { default: `${site.name}. Which second belongs to you?`, template: `%s, ${site.name}` }, description: site.description, applicationName: site.name,
  openGraph: { type: "website", siteName: site.name, title: site.headline.join(" "), description: site.description, images: [{ url: "/api/og", width: 1200, height: 630, alt: "A gold twenty-four-hour clock" }] },
  twitter: { card: "summary_large_image" }, formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#080909", width: "device-width", initialScale: 1, viewportFit: "cover" };

// Runs before first paint: decides whether this is a first visit that gets the opening sequence.
const boot = `(function(){var d=document.documentElement;d.classList.add('js');try{if(location.pathname==='/'&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!localStorage.getItem('seen')&&sessionStorage.getItem('renderer')!=='canvas'){d.dataset.intro='1';localStorage.setItem('seen','1');setTimeout(function(){if(d.dataset.intro==='1')delete d.dataset.intro},2600)}}catch(e){}})()`;

export default async function Layout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined, user = await getUser();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/Geist-Variable.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/instrument-serif-latin-400-normal.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body><Header signedIn={!!user} admin={user?.role === "admin"} /><main id="main" tabIndex={-1} style={{ outline: "none" }}>{children}</main><Footer demo={simulationsAllowed()} /></body>
    </html>
  );
}
