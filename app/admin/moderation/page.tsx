import { Review } from "@/components/admin/actions";
import { StoryRow } from "@/components/admin/story-row";
import { moderationReasons, ruleAdapter } from "@/lib/server/admin";
import { adminPage } from "@/lib/server/admin-page";
import { sql } from "@/lib/server/db";
export default async function Page() {
  await adminPage("/admin/moderation"); const rows = await sql(`select v.*, r.second_of_day, r.is_demo, r.is_gift, p.email, m.alt_text, exists (select 1 from moment_versions a where a.reservation_id = r.id and a.moderation_status = 'approved') as revision from moment_versions v join reservations r on r.id = v.reservation_id join profiles p on p.id = r.user_id left join media_assets m on m.id = v.image_asset_id where v.moderation_status = 'pending' and r.state in ('PAID_PENDING_REVIEW','ACTIVE') order by v.created_at limit 50`);
  const flags = await Promise.all(rows.map((v) => ruleAdapter.review({ headline: v.headline, message: v.message, url: v.external_url })));
  return <><h1 className="h1 mb-3">Review</h1>{rows.length ? <p className="lead mb-8">Oldest first. Nothing is public until you approve it.</p> : <p className="lead">Everything has been reviewed.</p>}<ul className="rows list-none p-0 m-0">{rows.map((v, i) => <StoryRow key={v.id} v={v}>{v.revision && <p className="hint mb-2">An edit. The earlier version is still public.</p>}{v.is_gift && <p className="hint mb-2">Part of a gift. The private note is not shown here.</p>}{flags[i].flags.length > 0 && <p className="notice bad mb-4">Check for: {flags[i].flags.map((f) => moderationReasons[f].toLowerCase()).join(", ")}</p>}<Review versionId={v.id} reasons={moderationReasons} /></StoryRow>)}</ul></>;
}
