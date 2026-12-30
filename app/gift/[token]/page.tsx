import type { Metadata } from "next";
import Link from "next/link";
import { GiftReveal } from "@/components/gift-reveal";
import { getUser } from "@/lib/server/auth";
import { simulationsAllowed } from "@/lib/server/env";
import { readGift } from "@/lib/server/gifts";
export const metadata: Metadata = { title: "A gift for you", description: "Someone saved a moment for you.", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, g = await readGift(token);
  if (!g || g.status !== "open") return <div className="page wrap narrow grid gap-5 justify-items-start"><h1 className="h1">{g?.status === "redeemed" ? "This gift has been accepted." : "This gift link no longer works."}</h1><p className="lead">{g?.status === "redeemed" ? "If you accepted it, you will find your second in your account." : "It may have expired, or been replaced by a newer one. Ask the person who sent it to make a new link from their account."}</p><Link className="btn btn-gold mt-3" href={g?.status === "redeemed" ? "/dashboard" : "/"}>{g?.status === "redeemed" ? "Open my account" : "Visit the clock"}</Link></div>;
  return <GiftReveal g={g} token={token} email={(await getUser())?.email ?? null} demo={simulationsAllowed()} />;
}
