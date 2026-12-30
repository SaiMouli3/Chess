import type { Metadata } from "next";
import { Explore } from "@/components/explore";
import { stories } from "@/lib/server/moments";
import { videoAvailable } from "@/lib/server/videos";
export const metadata: Metadata = { title: "Explore the day", description: "Travel through 86,400 seconds and the stories people have left in them.", alternates: { canonical: "/explore" } };
export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  return <Explore initial={await stories({ category: null, sort: "recent", offset: 0, limit: 24, now: 0 })} initialView={view === "grid" || view === "stories" ? view : "clock"} video={videoAvailable()} />;
}
