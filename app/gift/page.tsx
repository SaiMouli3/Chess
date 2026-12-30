import type { Metadata } from "next";
import Link from "next/link";
import { commerce } from "@/config/site";
import { formatMoney } from "@/lib/pricing";
export const metadata: Metadata = { title: "Give a second", description: "Save one second of every day for someone you love.", alternates: { canonical: "/gift" } };
const steps = [["Choose their second", "The time they were born, the minute you met, or a number only they will understand."], ["Write to them", "A public story for the clock, and a private note that only they will ever read."], ["Send one link", "You get a private link after payment. It opens once, for them, and moves the second into their account."]];
export default function Page() {
  return <div className="page wrap"><div className="grid gap-14 lg:grid-cols-[1.1fr_1fr] lg:gap-24"><div><h1 className="h1 max-w-[12ch]">Save a moment for someone.</h1><p className="lead mt-6">Birthdays, weddings, graduations, a message to a parent. Give them one second that returns every day for a year.</p><div className="mt-9 flex flex-wrap items-center gap-7"><Link className="btn btn-gold" href="/claim?gift=1">Give a second</Link><p className="text-ink2 num">From {formatMoney(commerce.prices.standard)}</p></div></div>
    <ol className="rows list-none p-0 m-0">{steps.map(([t, d]) => <li key={t} className="py-7"><h2 className="h3">{t}</h2><p className="text-ink2 mt-2">{d}</p></li>)}</ol></div>
    <div className="prose mt-20"><h2>Good to know</h2><p>The gift stays private until it is accepted. The person you give it to decides whether the story becomes public. The link works for {commerce.giftLinkDays} days, and you can make a new one from your account if it runs out. The year begins when the story is approved. Until the gift is accepted, it remains in your account.</p></div></div>;
}
