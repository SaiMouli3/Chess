import type { Metadata } from "next";
import { Checkout } from "@/components/claim/checkout";
import { getUser } from "@/lib/server/auth";
import { simulationsAllowed } from "@/lib/server/env";
export const metadata: Metadata = { title: "Reserve", robots: { index: false } };
export default async function Page() { return <Checkout email={(await getUser())?.email ?? null} demo={simulationsAllowed()} />; }
