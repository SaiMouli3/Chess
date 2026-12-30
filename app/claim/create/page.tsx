import type { Metadata } from "next";
import { Create } from "@/components/claim/create";
export const metadata: Metadata = { title: "Your story", robots: { index: false } };
export default function Page() { return <Create />; }
