import { Refund } from "@/components/admin/actions";
import { Search } from "@/components/admin/search";
import { adminPage } from "@/lib/server/admin-page";
import { sql } from "@/lib/server/db";
import { formatMoney } from "@/lib/pricing";
import { formatSecond, parseTime } from "@/lib/time";
const statuses = ["pending", "paid", "failed", "cancelled", "expired", "refund_pending", "partially_refunded", "refunded"];
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await adminPage("/admin/orders"); const { q = "", status = "" } = await searchParams, second = parseTime(q);
  const rows = await sql(`select o.*, r.second_of_day, p.email from orders o join reservations r on r.id = o.reservation_id join profiles p on p.id = o.user_id where ($1 = '' or o.payment_status = $1) and ($2 = '' or strpos(lower(p.email), lower($2)) > 0 or o.id::text = $2 or o.provider_payment_id = $2 or r.second_of_day = $3::int) order by o.created_at desc limit 100`, [statuses.includes(status) ? status : "", q.trim(), second]);
  const stuck = await sql(`select event_type, error, received_at from payment_events where processing_status = 'failed' order by received_at desc limit 10`);
  return <><h1 className="h1 mb-8">Orders</h1><Search q={q} status={status} options={statuses} label="Email, time or payment number" />{stuck.length > 0 && <div className="notice bad mb-8"><p>These payment events failed. The provider will deliver them again.</p>{stuck.map((s, i) => <p key={i} className="num text-sm text-ink2">{s.event_type}: {s.error}</p>)}</div>}
    {rows.length ? <div className="overflow-x-auto"><table className="table"><thead><tr><th>Created, UTC</th><th>Second</th><th>Account</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map((o) => <tr key={o.id}><td className="num whitespace-nowrap">{new Date(o.created_at).toISOString().slice(0, 16).replace("T", " ")}</td><td className="num">{formatSecond(o.second_of_day)}{o.kind === "renewal" && <span className="hint block">renewal</span>}</td><td className="wrap-anywhere">{o.email}</td><td className="num">{formatMoney(o.amount_minor, o.currency)}{o.refunded_minor > 0 && <span className="hint block">{formatMoney(o.refunded_minor, o.currency)} returned</span>}</td><td>{o.payment_status.replace(/_/g, " ")}{o.refund_reason && <span className="hint block max-w-64">{o.refund_reason}</span>}</td><td>{["paid", "partially_refunded"].includes(o.payment_status) && o.provider_payment_id && <Refund orderId={o.id} left={o.amount_minor - o.refunded_minor} currency={o.currency} />}</td></tr>)}</tbody></table></div> : <p className="lead">No orders match.</p>}</>;
}
