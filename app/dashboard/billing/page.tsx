import type { Metadata } from "next";
import Link from "next/link";
import { myOrders } from "@/lib/server/account";
import { pageUser } from "@/lib/server/auth";
import { formatMoney } from "@/lib/pricing";
import { formatDate, formatSecond } from "@/lib/time";
export const metadata: Metadata = { title: "Payments", robots: { index: false } };
const words: Record<string, string> = { pending: "Not finished", paid: "Paid", failed: "Failed", cancelled: "Cancelled", expired: "Expired", refund_pending: "Refund on its way", partially_refunded: "Partly refunded", refunded: "Refunded" };
export default async function Page() { const u = await pageUser("/dashboard/billing"), rows = await myOrders(u.id);
  return <><h1 className="h1 mb-10">Payments</h1>{rows.length === 0 ? <div className="grid gap-5 justify-items-start"><p className="lead">Nothing here yet. Your receipts will appear after your first reservation.</p><Link className="btn btn-line" href="/claim">Claim a second</Link></div> : <div className="overflow-x-auto"><table className="table bill"><thead><tr><th>Date</th><th>For</th><th>Amount</th><th>Status</th><th><span className="sr">Receipt</span></th></tr></thead><tbody>{rows.map((o) => <tr key={o.id}><td className="whitespace-nowrap">{formatDate(o.created_at)}</td><td className="num">{formatSecond(o.second_of_day < 0 ? 0 : o.second_of_day)} UTC{o.kind === "renewal" && ", renewal"}</td><td className="num">{formatMoney(o.amount_minor + o.tax_minor, o.currency)}{o.refunded_minor > 0 && <span className="hint block">{formatMoney(o.refunded_minor, o.currency)} returned</span>}</td><td>{words[o.payment_status] ?? o.payment_status}</td><td>{o.paid_at && <a className="link min-h-0!" href={`/api/orders/${o.id}/receipt`}>Receipt</a>}</td></tr>)}</tbody></table></div>}</>; }
