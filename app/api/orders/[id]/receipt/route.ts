import { displayHost, site } from "@/config/site";
import { requireUser } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { notFound } from "@/lib/server/errors";
import { route } from "@/lib/server/http";
import { formatMoney } from "@/lib/pricing";
import { formatDate, formatSecond } from "@/lib/time";
import { z } from "zod";
export const GET = route<{ id: string }>(async (_req, { id }) => {
  const u = await requireUser(); if (!z.uuid().safeParse(id).success) throw notFound("That receipt");
  const [o] = await sql(`select o.*, r.second_of_day from orders o join reservations r on r.id = o.reservation_id where o.id = $1 and o.user_id = $2 and o.paid_at is not null`, [id, u.id]); if (!o) throw notFound("That receipt");
  const lines = [`${site.name} (${displayHost})`, ...(site.legalEntity ? [site.legalEntity] : []), "", "RECEIPT", "", `Order          ${o.id}`, `Paid           ${formatDate(o.paid_at)}`, `Customer       ${u.email}`, "", `${o.kind === "renewal" ? "Renewal" : "Reservation"} of ${formatSecond(o.second_of_day)} UTC, one year`, `Subtotal       ${formatMoney(o.amount_minor, o.currency)} ${o.currency}`, `Tax            ${formatMoney(o.tax_minor, o.currency)}`,
    ...(o.refunded_minor ? [`Refunded       ${formatMoney(o.refunded_minor, o.currency)}`] : []), "", ...(o.is_demo ? ["DEMONSTRATION. No real payment was taken.", ""] : []), "This is a time-limited digital display reservation. It is not ownership of time and not a financial asset."];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="receipt-${o.id.slice(0, 8)}.txt"`, "cache-control": "private, no-store" } });
});
