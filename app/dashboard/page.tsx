import type { Metadata } from "next";
import { MyMoments } from "@/components/account/moments";
import { myReservations } from "@/lib/server/account";
import { pageUser } from "@/lib/server/auth";
import { videoAvailable } from "@/lib/server/videos";
export const metadata: Metadata = { title: "My moments", robots: { index: false } };
export default async function Page() { const u = await pageUser("/dashboard"); return <MyMoments items={await myReservations(u.id)} video={videoAvailable()} referral={u.referral_code} now={Date.now()} />; }
