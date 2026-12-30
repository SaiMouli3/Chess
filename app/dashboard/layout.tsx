import { AccountNav } from "@/components/account/nav";
export default function Layout({ children }: { children: React.ReactNode }) { return <div className="page wrap"><AccountNav items={[["/dashboard", "My moments"], ["/dashboard/billing", "Payments"], ["/dashboard/settings", "Settings"]]} />{children}</div>; }
