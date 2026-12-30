import { z } from "zod";
import { adminRefund } from "@/lib/server/reservations";
import { audit, moderate, moderationReasons, resolveReport, setSlot } from "@/lib/server/admin";
import { requireAdmin } from "@/lib/server/auth";
import { sql } from "@/lib/server/db";
import { body, json, route } from "@/lib/server/http";
import { cleanText, secondSchema } from "@/lib/validation";
const note = z.string().max(500).transform(cleanText).default(""), schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("moderate"), versionId: z.uuid(), decision: z.enum(["approve", "reject", "request_changes", "remove"]), category: z.enum(Object.keys(moderationReasons) as [keyof typeof moderationReasons]).nullish(), note }),
  z.object({ action: z.literal("report"), id: z.uuid(), status: z.enum(["upheld", "dismissed"]), note }), z.object({ action: z.literal("refund"), orderId: z.uuid(), amount: z.number().int().positive().nullable(), note }),
  z.object({ action: z.literal("slot"), second: secondSchema, override: z.number().int().min(0).max(100_000_00).nullable(), status: z.enum(["open", "blocked"]) })]);
export const POST = route(async (req) => {
  const admin = await requireAdmin(), p = await body(req, schema);
  if (p.action === "moderate") await moderate(admin, p.versionId, p.decision, p.category ?? null, p.note); else if (p.action === "report") await resolveReport(admin, p.id, p.status, p.note);
  else if (p.action === "refund") { await adminRefund(p.orderId, p.amount, p.note || "Refund from support"); await audit({ query: sql as any }, admin.id, "order.refund", "order", p.orderId, `${p.amount ?? "full"} ${p.note}`); } else await setSlot(admin, p.second, p.override, p.status);
  return json({ ok: true });
});
