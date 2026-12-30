import { ReportActions } from "@/components/admin/actions";
import { StoryRow } from "@/components/admin/story-row";
import { moderationReasons, type ModerationReason } from "@/lib/server/admin";
import { adminPage } from "@/lib/server/admin-page";
import { sql } from "@/lib/server/db";
export default async function Page() {
  await adminPage("/admin/reports"); const rows = await sql(`select v.*, x.id as report_id, x.reason, x.details, x.status, x.resolution, x.created_at as reported_at, r.second_of_day, r.is_demo, p.email, m.alt_text from reports x join moment_versions v on v.id = x.moment_id join reservations r on r.id = v.reservation_id join profiles p on p.id = r.user_id left join media_assets m on m.id = v.image_asset_id order by (x.status = 'open') desc, x.created_at desc limit 50`);
  return <><h1 className="h1 mb-8">Reports</h1>{rows.length === 0 && <p className="lead">No one has reported anything.</p>}<ul className="rows list-none p-0 m-0">{rows.map((v) => <StoryRow key={v.report_id} v={v}><p className={v.status === "open" ? "text-err" : "text-ink2"}>{moderationReasons[v.reason as ModerationReason]}</p>{v.details && <p className="text-ink2 text-[15px] mt-2 wrap-anywhere">{v.details}</p>}<div className="mt-5">{v.status === "open" ? <ReportActions id={v.report_id} /> : <p className="hint">{v.status === "upheld" ? "Upheld" : "Dismissed"}. {v.resolution}</p>}</div></StoryRow>)}</ul></>;
}
