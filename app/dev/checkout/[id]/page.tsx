import { notFound, redirect } from "next/navigation";
import { DevCheckout } from "@/components/dev-checkout";
import { sql } from "@/lib/server/db";
import { simulationsAllowed } from "@/lib/server/env";
import { formatMoney } from "@/lib/pricing";
import { formatSecond } from "@/lib/time";
export const metadata = { title: "Test payment", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!simulationsAllowed()) notFound(); const { id } = await params;
  const [o] = await sql(`select o.id, o.amount_minor, o.currency, o.payment_status, r.second_of_day from orders o join reservations r on r.id = o.reservation_id where o.provider = 'mock' and o.provider_checkout_id = $1`, [id]); if (!o) notFound(); if (o.payment_status !== "pending") redirect(`/success?order=${o.id}`);
  return <div className="page wrap"><div className="max-w-md mx-auto"><p className="notice mb-9">This stands in for the payment provider. No money moves. Choose what should happen.</p><h1 className="h1">{formatMoney(o.amount_minor, o.currency)}</h1><p className="lead num mt-2 mb-9">{formatSecond(o.second_of_day)} UTC, one year</p><DevCheckout id={id} /></div></div>;
}
