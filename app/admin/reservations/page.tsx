import Link from "next/link";
import { SlotForm, Review } from "@/components/admin/actions";
import { Search } from "@/components/admin/search";
import { moderationReasons } from "@/lib/server/admin";
import { adminPage } from "@/lib/server/admin-page";
import { sql } from "@/lib/server/db";
import { formatMoney } from "@/lib/pricing";
import { formatDate, formatSecond, parseTime, toSlug } from "@/lib/time";
const states = ["HELD", "PAYMENT_PENDING", "PAID_PENDING_REVIEW", "ACTIVE", "EXPIRED", "CANCELLED", "REFUNDED"];
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await adminPage("/admin/reservations"); const { q = "", status = "" } = await searchParams, second = parseTime(q);
  const rows = await sql(`select r.*, p.email, v.id as version_id, v.headline from reservations r join profiles p on p.id = r.user_id left join moment_versions v on v.reservation_id = r.id and v.moderation_status = 'approved' where ($1 = '' or r.state = $1) and ($2 = '' or strpos(lower(p.email), lower($2)) > 0 or r.second_of_day = $3::int) order by r.created_at desc limit 100`, [states.includes(status) ? status : "", q.trim(), second]);
  const slots = await sql(`select * from time_slots order by updated_at desc limit 20`);
  return <><h1 className="h1 mb-8">Reservations</h1><Search q={q} status={status} options={states} label="Email or time" />
    {rows.length ? <div className="overflow-x-auto"><table className="table"><thead><tr><th>Second</th><th>Account</th><th>State</th><th>Ends</th><th>Story</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td className="num"><Link className="link min-h-0!" href={`/second/${toSlug(r.second_of_day)}`}>{formatSecond(r.second_of_day)}</Link></td><td className="wrap-anywhere">{r.email}</td><td>{r.state.toLowerCase().replace(/_/g, " ")}<span className="hint block">{r.visibility}{r.is_gift && ", gift"}</span></td><td className="whitespace-nowrap">{r.end_at ? formatDate(r.end_at) : ""}</td><td className="min-w-56">{r.headline ? <details><summary className="cursor-pointer">{r.headline}</summary><div className="py-3"><Review versionId={r.version_id} reasons={moderationReasons} published /></div></details> : <span className="text-muted">Not published</span>}</td></tr>)}</tbody></table></div> : <p className="lead">No reservations match.</p>}
    <h2 className="h3 mt-16 mb-2">Price and availability of one second</h2><p className="text-ink2 mb-6">Leave the price empty to use the normal one. Existing reservations keep the price they paid.</p><SlotForm />{slots.length > 0 && <table className="table mt-8 max-w-xl"><thead><tr><th>Second</th><th>Price</th><th>Status</th></tr></thead><tbody>{slots.map((s) => <tr key={s.second_of_day}><td className="num">{formatSecond(s.second_of_day)}</td><td className="num">{s.price_override === null ? "Normal" : formatMoney(s.price_override)}</td><td>{s.administrative_status === "open" ? "On sale" : "Off sale"}</td></tr>)}</tbody></table>}</>;
}
