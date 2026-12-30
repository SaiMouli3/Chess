import Link from "next/link";
import { funnel, overview, sources } from "@/lib/server/admin";
import { adminPage } from "@/lib/server/admin-page";
import { sql } from "@/lib/server/db";
import { simulationsAllowed } from "@/lib/server/env";
import { commerce } from "@/config/site";
import { formatMoney } from "@/lib/pricing";
export default async function Page() {
  await adminPage("/admin"); const [o, f, s, log] = await Promise.all([overview(), funnel(), sources(), sql(`select a.*, p.email from admin_audit_logs a left join profiles p on p.id = a.admin_id order by a.created_at desc limit 20`)]);
  const todo = [[o.pending, "stories waiting for review", "/admin/moderation"], [o.reports, "open reports", "/admin/reports"], [o.refunds_open, "refunds in progress", "/admin/orders?status=refund_pending"], [o.failed_events, "payment events that failed", "/admin/orders"], [o.failed_mail, "emails that failed", "/admin/orders"]].filter(([n]) => (n as number) > 0) as [number, string, string][], top = Math.max(1, f[0].n);
  return <><h1 className="h1 mb-8">Overview</h1>{simulationsAllowed() && <p className="notice mb-8">Demonstration data. These numbers include sample reservations and simulated payments.</p>}
    {todo.length ? <ul className="rows list-none p-0 m-0 mb-14">{todo.map(([n, l, h]) => <li key={l}><Link href={h} className="flex justify-between py-4 no-underline hover:text-gold-bright"><span><span className="num text-gold">{n}</span> {l}</span><span className="text-ink2">Open</span></Link></li>)}</ul> : <p className="lead mb-14">Nothing needs your attention.</p>}
    <dl className="stats m-0 mb-16">{[["Active reservations", o.active], ["Being paid for now", o.held], ["Collected", formatMoney(o.gross, commerce.currency)], ["Refunded", formatMoney(o.refunded, commerce.currency)], ["Ending within 30 days", o.expiring], ["New accounts, 30 days", o.customers], ["Visitors, 30 days", o.visitors], ["Shares, 30 days", o.shares]].map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
    <div className="grid gap-16 lg:grid-cols-[1.5fr_1fr] mb-16"><section><h2 className="h3 mb-5">From visit to payment, 30 days</h2><ol className="list-none p-0 m-0 grid gap-3">{f.map((x) => <li key={x.label}><div className="flex justify-between text-sm mb-1"><span className="text-ink2">{x.label}</span><span className="num">{x.n}</span></div><div className="h-[3px] bg-line"><div className="h-full bg-gold" style={{ width: `${Math.min(100, (x.n / top) * 100)}%` }} /></div></li>)}</ol></section>
      <section><h2 className="h3 mb-5">Where visitors came from</h2>{s.length ? <dl className="rows m-0">{s.map((x) => <div key={x.source} className="kv"><dt className="wrap-anywhere">{x.source}</dt><dd className="num">{x.n}</dd></div>)}</dl> : <p className="text-ink2">No referrals recorded yet.</p>}</section></div>
    <h2 className="h3 mb-4">Audit log</h2>{log.length ? <div className="overflow-x-auto"><table className="table"><thead><tr><th>When, UTC</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>{log.map((a) => <tr key={a.id}><td className="num whitespace-nowrap">{new Date(a.created_at).toISOString().slice(0, 16).replace("T", " ")}</td><td>{a.email ?? "Removed account"}</td><td className="num">{a.action}</td><td className="wrap-anywhere">{a.detail}</td></tr>)}</tbody></table></div> : <p className="text-ink2">No actions recorded yet.</p>}</>;
}
