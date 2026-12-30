import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { HowDemo } from "@/components/how-demo";
import { commerce } from "@/config/site";
import { formatMoney, tiers, tierLabels } from "@/lib/pricing";
export const metadata: Metadata = { title: "How it works", description: "Choose a second, give it a story, and watch it return every day.", alternates: { canonical: "/how-it-works" } };
const steps = [["Choose a second.", "Pick a time that matters to you."], ["Give it a story.", "Add a photograph, a message or something you want to share."], ["Watch it return.", "Your moment appears at that UTC second every day during your reservation."]];
const examples = { standard: "Any other time", pattern: "12:33:21, 07:07:00, 09:30:00", repeating: "07:07:07, 22:22:22", premium: "06:00:00, 12:34:56", iconic: "00:00:00, 11:11:11, 12:00:00, 23:59:59" };
const faq: [string, string][] = [
  ["What exactly am I buying?", "A time-limited display on this website. For one year, your story is attached to one second of the day, appears on the live clock at that second, and has its own page. You are not buying ownership of time, and it is not a financial asset."],
  ["How long does my reservation last?", "One year. The year begins when your story is first approved, so the time we spend reviewing it is not taken from you. It does not renew by itself and we do not store your card."],
  ["Can someone take my second?", "No. Nobody can outbid you or take over an active reservation. It is protected until it ends."],
  ["What happens when my reservation expires?", "Your story and photograph stop being public and the second opens for anyone. We email you 30 days, 7 days and 1 day before."],
  ["Can I change my message?", "Yes, at any time from your account. The current version stays visible until we have reviewed the new one."],
  ["Can I gift a second?", "Yes. You write a private note, pay, and receive a link that works once. The person who opens it takes over the second and decides whether its story is public."],
  ["Which timezone is used?", "UTC, the world's reference clock, which never changes for summer time. We always show your local time next to it. In places that change their clocks, your second appears an hour earlier or later by local time for part of the year."],
  ["How long will my story appear?", "The clock never slows down, so the exact second lasts one second. Your story then stays on the clock for about seven seconds, unless another reserved second follows, and remains in the list of recent moments and on its own page."],
  ["Can I reserve multiple seconds?", `Yes, each as a separate reservation. You can have up to ${commerce.maxActiveHoldsPerUser} unpaid holds at the same time.`],
  ["What happens if nobody is watching?", "Your moment still happens, and its page can be opened and replayed at any time. We do not promise views, visitors, customers or any return. Your account shows the real number of views, even when it is zero."],
  ["Can I remove my photograph?", "Yes. You can replace or delete it whenever you like. Deleted images are erased from our storage."],
  ["What content is prohibited?", "Anything illegal, hateful, harassing, sexually explicit, deceptive or dangerous, other people's private information, and work you do not have the right to use. The guidelines explain this in full."],
  ["What happens if my content is rejected?", "Your second stays reserved. We tell you why, and you can send another version. If nothing has been published yet, you can take a full refund instead."],
  ["How do refunds work?", "Until your story is published for the first time, you can cancel in your account and receive a full refund. If a payment arrives after a hold has ended and the second has gone, we refund it automatically."],
  ["Can I renew my second?", `Yes. Renewal opens ${commerce.renewalWindowDays} days before the end, adds one year to your current end date, and keeps your page and address.`]];
export default async function Page() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <div className="page wrap"><script type="application/ld+json" nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }).replace(/</g, "\\u003c") }} />
    <div className="split items-center!"><div><h1 className="h1">A day lasts 86,400 seconds.<br />Make one meaningful.</h1><ol className="list-none p-0 mt-12 grid gap-8">{steps.map(([t, d], i) => <li key={t} className="grid grid-cols-[52px_1fr]"><span className="num text-gold pt-1">0{i + 1}</span><div><h2 className="h3">{t}</h2><p className="text-ink2 mt-1">{d}</p></div></li>)}</ol></div><HowDemo /></div>
    <section className="mt-28 grid gap-10 lg:grid-cols-[1fr_1.6fr]"><h2 className="h2">Prices</h2><dl className="rows m-0">{tiers.map((t) => <div key={t} className="kv"><dt className="text-ink!">{tierLabels[t]}<span className="hint num block">{examples[t]}</span></dt><dd className="num">{formatMoney(commerce.prices[t])} <span className="text-ink2">a year</span></dd></div>)}</dl></section>
    <section className="mt-28 grid gap-10 lg:grid-cols-[1fr_1.6fr]"><h2 className="h2">Questions</h2><div>{faq.map(([q, a]) => <details key={q} className="faq"><summary>{q}</summary><p>{a}</p></details>)}</div></section>
    <div className="mt-28 flex flex-wrap items-center justify-between gap-6"><h2 className="h2">Which one belongs to you?</h2><Link className="btn btn-gold" href="/claim">Claim a second</Link></div></div>;
}
