import Link from "next/link";
import { site } from "@/config/site";
const links = [["/gift", "Give a second"], ["/how-it-works", "How it works"], ["/guidelines", "Guidelines"], ["/terms", "Terms"], ["/privacy", "Privacy"], ["/refunds", "Refunds"], ["/contact", "Contact"]] as const;
export function Footer({ demo }: { demo: boolean }) {
  return <footer className="ftr"><div className="wrap ftr-in"><p className="num">{site.name}<span className="text-muted"> {site.tagline}</span></p><nav aria-label="Footer">{links.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}{site.social.instagram && <a href={site.social.instagram} rel="noopener">Instagram</a>}{site.social.x && <a href={site.social.x} rel="noopener">X</a>}</nav>
    {demo && <p className="hint w-full">Demonstration mode. Sample stories are fictional and no real payment is taken. <Link className="link" href="/dev/mailbox">Open the test mailbox</Link></p>}</div></footer>;
}
