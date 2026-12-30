"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { site } from "@/config/site";
import { Dialog, Icon } from "@/components/ui/dialog";
import { soundPref } from "@/lib/client/prefs";
import { sound, toggleSound } from "@/lib/client/sound";
import { track } from "@/lib/client/analytics";

export function Mark({ size = 22 }: { size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10.2" stroke="#D6B77A" strokeWidth="1.2" /><path d="M12 1.8v4M22.2 12h-2M12 22.2v-2M1.8 12h2" stroke="#D6B77A" strokeWidth="1.2" /><path d="M12 12L17.4 5.2" stroke="#FFF4D9" strokeWidth="1.2" strokeLinecap="round" /></svg>; }
const nav = [["/", "Live"], ["/explore", "Explore"], ["/how-it-works", "How it works"]] as const;
export function Header({ signedIn, admin }: { signedIn: boolean; admin: boolean }) {
  const path = usePathname(), [solid, setSolid] = useState(false), [menu, setMenu] = useState(false), snd = soundPref.use();
  useEffect(() => { const f = () => setSolid(scrollY > 24); f(); addEventListener("scroll", f, { passive: true }); return () => removeEventListener("scroll", f); }, []);
  useEffect(() => { setMenu(false); let source: string | undefined; const q = new URLSearchParams(location.search), ref = q.get("ref"); if (ref && /^[a-z0-9]{4,20}$/.test(ref)) try { localStorage.setItem("ref", ref); } catch { /* fine */ }
    source = q.get("utm_source") ?? (ref ? "referral" : undefined); try { if (!source && document.referrer && new URL(document.referrer).host !== location.host) source = new URL(document.referrer).hostname; } catch { /* fine */ } track("page_view", undefined, { source }); }, [path]);
  useEffect(() => { if (snd !== "on") return; const go = () => sound.setRoom(true); addEventListener("pointerdown", go, { once: true }); return () => removeEventListener("pointerdown", go); }, [snd]);
  const account = signedIn ? <Link href="/dashboard">My moments</Link> : <Link href="/login">Sign in</Link>;
  const S = <button type="button" className="ib" onClick={toggleSound} aria-pressed={snd === "on"} aria-label={snd === "on" ? "Turn sound off" : "Turn sound on"}><Icon name={snd === "on" ? "sound" : "mute"} size={19} /></button>;
  return (
    <header className={`hdr ${solid ? "hdr-solid" : ""}`}>
      <a href="#main" className="skip">Skip to content</a>
      <Link href="/" className="hdr-id" aria-label={`${site.name}, home`}><Mark /><span className="num">{site.name}</span></Link>
      <nav aria-label="Main" className="hdr-nav">{nav.map(([h, l]) => <Link key={h} href={h} aria-current={path === h ? "page" : undefined}>{l}</Link>)}</nav>
      <div className="hdr-end"><span className="hdr-acc">{admin && <Link href="/admin">Admin</Link>}{account}</span>{S}<button type="button" className="ib hdr-menu" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="menu" /></button></div>
      <Dialog open={menu} onClose={() => setMenu(false)} label="Menu" variant="menu"><div className="menu"><button className="ib menu-x" onClick={() => setMenu(false)} aria-label="Close menu"><Icon name="close" /></button><nav className="serif" aria-label="Menu" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setMenu(false); }}>{nav.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}<Link href="/gift">Give a second</Link>{account}{admin && <Link href="/admin">Admin</Link>}</nav><Link href="/claim" className="btn btn-gold" onClick={() => setMenu(false)}>Claim a second</Link></div></Dialog>
    </header>
  );
}
