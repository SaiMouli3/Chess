import type { Metadata } from "next";
import { Settings } from "@/components/account/settings";
import { pageUser } from "@/lib/server/auth";
export const metadata: Metadata = { title: "Settings", robots: { index: false } };
export default async function Page() { const u = await pageUser("/dashboard/settings"); return <Settings user={{ email: u.email, displayName: u.display_name, timezone: u.timezone, timeFormat: u.preferred_time_format, notifyRenewal: u.notify_renewal, notifyProduct: u.notify_product }} />; }
