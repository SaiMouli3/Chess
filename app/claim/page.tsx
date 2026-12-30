import type { Metadata } from "next";
import { Choose } from "@/components/claim/choose";
import { fromSlug } from "@/lib/time";
export const metadata: Metadata = { title: "Find your moment", description: "Choose one second of the day and give it a story.", alternates: { canonical: "/claim" } };
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; gift?: string }> }) { const { t, gift } = await searchParams; return <Choose initial={t ? fromSlug(t) : null} gift={gift === "1"} />; }
