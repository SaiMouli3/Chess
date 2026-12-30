import { notFound } from "next/navigation";
import { sql } from "@/lib/server/db";
import { simulationsAllowed } from "@/lib/server/env";
export const metadata = { title: "Test mailbox", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  if (!simulationsAllowed()) notFound(); const { to = "" } = await searchParams, rows = await sql(`select * from dev_mailbox where ($1 = '' or lower(recipient) = lower($1)) order by created_at desc limit 40`, [to]);
  return <div className="page wrap narrow"><h1 className="h1 mb-4">Test mailbox</h1><p className="lead mb-8">Emails are kept here instead of being sent. This page does not exist in production.</p><form className="flex gap-3 items-end mb-10"><div className="field grow"><label htmlFor="to">Recipient</label><input id="to" name="to" type="email" className="input" defaultValue={to} /></div><button className="btn btn-line">Filter</button></form>{rows.length === 0 && <p className="text-ink2">No emails yet.</p>}
    <ul className="rows list-none p-0 m-0">{rows.map((m, i) => <li key={m.id} className="py-6"><details open={i === 0}><summary className="cursor-pointer"><span className="text-ink">{m.subject}</span><span className="hint block num">{m.recipient}, {new Date(m.created_at).toISOString().slice(11, 19)} UTC</span></summary><iframe title={m.subject} sandbox="allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" srcDoc={m.html} className="w-full h-[460px] border border-line mt-5" /><details className="mt-3"><summary className="cursor-pointer text-ink2 text-sm">Plain text</summary><pre className="whitespace-pre-wrap text-sm text-ink2 font-[inherit] wrap-anywhere">{m.body_text}</pre></details></details></li>)}</ul></div>;
}
