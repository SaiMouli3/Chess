import type { Metadata } from "next";
import { Verify } from "@/components/account/verify";
export const metadata: Metadata = { title: "Sign in", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) { return <div className="page wrap"><Verify token={(await searchParams).token ?? ""} /></div>; }
