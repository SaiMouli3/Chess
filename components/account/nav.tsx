"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function AccountNav({ items, signOut = true }: { items: [string, string][]; signOut?: boolean }) { const p = usePathname(); return <div className="flex items-center justify-between border-b border-line mb-12"><nav className="tabs -ml-3.5" aria-label="Section">{items.map(([h, l]) => <Link key={h} href={h} aria-current={p === h || (h === "/dashboard" && p === "/dashboard/moments") ? "page" : undefined}>{l}</Link>)}</nav>{signOut && <button className="lab bg-transparent border-0 min-h-11 whitespace-nowrap hover:text-ink" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); location.assign("/"); }}>Sign out</button>}</div>; }
