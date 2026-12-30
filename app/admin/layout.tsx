import { notFound } from "next/navigation";
import { AccountNav } from "@/components/account/nav";
import { pageUser } from "@/lib/server/auth";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await pageUser("/admin"); if (u.role !== "admin") notFound(); // Do not reveal that this area exists.
  return <div className="page wrap"><AccountNav signOut={false} items={[["/admin", "Overview"], ["/admin/moderation", "Review"], ["/admin/orders", "Orders"], ["/admin/reservations", "Reservations"], ["/admin/reports", "Reports"]]} />{children}</div>;
}
