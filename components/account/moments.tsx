"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { commerce } from "@/config/site";
import { Ticking } from "@/components/clock/digits";
import { StoryForm, useFocusError, validateStory, type StoryFields } from "@/components/claim/story-form";
import { SharePanel } from "@/components/story/share";
import { StoryViewer } from "@/components/story/viewer";
import { Dialog } from "@/components/ui/dialog";
import { ApiError, api } from "@/lib/client/api";
import { draftContent, type Draft } from "@/lib/client/draft";
import { imageUrl } from "@/lib/moment";
import type { DashboardItem } from "@/lib/server/account";
import { formatCountdown, formatDate, formatSecond, nextOccurrence, toSlug } from "@/lib/time";
import { GiftLink } from "./gift-link";

const DAY = 86_400_000;
function status(r: DashboardItem): [string, string] {
  if (r.state === "HELD" || r.state === "PAYMENT_PENDING") return ["Waiting for payment", "#A8A69F"]; if (r.state === "EXPIRED") return ["Ended", "#737570"]; if (r.state === "REFUNDED") return ["Refunded", "#737570"];
  if (r.latest?.status === "changes_requested") return ["Changes needed", "#D98078"]; if (r.latest?.status === "rejected") return ["Not published", "#D98078"]; if (r.gift?.mine && r.gift.status !== "redeemed") return ["Gift, not accepted yet", "#D6B77A"];
  if (r.state === "ACTIVE") return [r.latest?.status === "pending" ? "Live, new version in review" : r.visibility === "public" ? "Live" : r.visibility === "unlisted" ? "Live, by link only" : "Private", "#92B39B"]; return [r.latest?.status === "pending" ? "In review" : "No story yet", "#D6B77A"];
}
type Mode = { id: string; kind: "edit" | "share" | "privacy" | "delete" | "gift" | "refund" | "view" } | null;
export function MyMoments({ items, video, referral, now }: { items: DashboardItem[]; video: boolean; referral: string; now: number }) {
  const [mode, setMode] = useState<Mode>(null), router = useRouter(), [busy, setBusy] = useState(false), [err, setErr] = useState(""), r = items.find((i) => i.id === mode?.id), close = () => { setMode(null); setErr(""); }, open = (id: string, kind: NonNullable<Mode>["kind"]) => { setErr(""); setMode({ id, kind }); };
  const act = async (id: string, body: object, then?: (x: any) => void) => { setBusy(true); setErr(""); try { const x = await api(`/api/reservations/${id}`, { body }); then ? then(x) : (close(), router.refresh()); } catch (e) { setErr((e as ApiError).message); } setBusy(false); };
  if (!items.length) return <div className="py-14 grid gap-5 justify-items-start"><h1 className="h1">No seconds yet.</h1><p className="lead">There are 86,400 to choose from. When you claim one, it will live here.</p><Link className="btn btn-gold mt-3" href="/claim">Claim a second</Link></div>;
  return (
    <><div className="flex flex-wrap items-end justify-between gap-6 mb-10"><h1 className="h1">My moments</h1><Link className="btn btn-line" href="/claim">Claim another</Link></div>{err && !mode && <p className="notice bad mb-6" role="alert">{err}</p>}
      <ul className="rows list-none p-0 m-0">{items.map((r) => { const [label, color] = status(r), m = r.approved ?? r.latest, on = r.state === "ACTIVE" || r.state === "PAID_PENDING_REVIEW", left = r.endAt ? +new Date(r.endAt) - now : 0, renew = r.state === "ACTIVE" && left < commerce.renewalWindowDays * DAY, gone = r.latest?.status === "removed", mineGift = r.gift?.mine && r.gift.status !== "redeemed"; return (
        <li key={r.id} className="mres">{m?.image && !gone ? <img className="mres-img" src={imageUrl(m.image.id)} alt={m.image.alt} /> : <span className="mres-img num text-muted" aria-hidden="true">{formatSecond(r.second).slice(0, 5)}</span>}
          <div className="min-w-0"><p className="num text-[26px] font-light leading-none mb-2">{formatSecond(r.second)}</p><h2 className="h3 wrap-anywhere">{gone ? "Story removed" : m?.headline ?? "No story yet"}</h2><p className="tag mt-2" style={{ "--c": color } as any}>{label}{r.demo && <em className="demo">Demo</em>}</p>
            {on && r.latest?.reason && ["changes_requested", "rejected", "removed"].includes(r.latest.status) && <p className="notice bad mt-4">{r.latest.reason}</p>}
            {on && <p className="lab num mt-3">{r.approved ? <>Reserved {formatDate(r.startAt!)} to {formatDate(r.endAt!)}<br />Returns in <Ticking render={(_, e) => formatCountdown(nextOccurrence(r.second, e) - e)} /></> : "Your year starts when the story is approved"}</p>}
            {r.approved && <p className="lab num mt-1">{r.views} {r.views === 1 ? "view" : "views"}, {r.visitors} unique {r.visitors === 1 ? "visitor" : "visitors"}{r.approved.url ? `, ${r.clicks} website ${r.clicks === 1 ? "click" : "clicks"}` : ""}, {r.shares} {r.shares === 1 ? "share" : "shares and downloads"}</p>}</div>
          <div className="mres-act flex flex-wrap md:flex-col items-start gap-x-6 content-start">{(r.state === "HELD" || r.state === "PAYMENT_PENDING") && <Link className="link" href="/claim/checkout">Finish payment</Link>}
            {renew && <button className="btn btn-gold btn-sm mb-2" disabled={busy} onClick={() => act(r.id, { action: "renew" }, (x) => location.assign(x.url))}>Renew</button>}{r.approved && r.visibility !== "private" && <><Link className="link" href={`/second/${toSlug(r.second)}`}>View moment</Link><button className="link" onClick={() => open(r.id, "share")}>Share and download</button></>}{r.approved && r.visibility === "private" && <button className="link" onClick={() => open(r.id, "view")}>Preview</button>}
            {mineGift && on && <button className="link" onClick={() => open(r.id, "gift")}>Gift link</button>}{on && <button className="link" onClick={() => open(r.id, "edit")}>{gone || !m ? "Write a story" : "Edit story"}</button>}{on && !mineGift && <button className="link" onClick={() => open(r.id, "privacy")}>Privacy</button>}{on && m && !gone && <button className="link" onClick={() => open(r.id, "delete")}>Delete story</button>}{r.state === "PAID_PENDING_REVIEW" && !gone && !r.approved && r.orderId && <button className="link" onClick={() => open(r.id, "refund")}>Cancel and refund</button>}{r.orderId && <a className="link" href={`/api/orders/${r.orderId}/receipt`}>Receipt</a>}{r.state === "EXPIRED" && <Link className="link" href={`/claim?t=${toSlug(r.second)}`}>Reserve again</Link>}</div></li>); })}</ul>
      {r && <><Dialog open={mode?.kind === "share"} onClose={close} label="Share"><h2 className="h3 mb-5">Share your moment</h2><SharePanel second={r.second} video={video} referral={referral} /></Dialog>
        <Dialog open={mode?.kind === "gift"} onClose={close} label="Gift link"><h2 className="h3 mb-4">Send your gift</h2><GiftLink reservationId={r.id} sent={r.gift?.status === "sent"} /></Dialog>
        <Dialog open={mode?.kind === "privacy"} onClose={close} label="Privacy"><Privacy r={r} busy={busy} err={err} onSave={(visibility) => act(r.id, { action: "visibility", visibility })} /></Dialog>
        <Dialog open={mode?.kind === "delete"} onClose={close} label="Delete story"><Confirm title="Delete this story?" text="The words and photograph are erased for good and the page goes blank. The second stays yours, and you can write something new." cta="Delete story" busy={busy} err={err} onYes={() => act(r.id, { action: "delete_content" })} /></Dialog>
        <Dialog open={mode?.kind === "refund"} onClose={close} label="Cancel"><Confirm title="Cancel this reservation?" text="You receive a full refund and the second opens for someone else." cta="Cancel and refund" busy={busy} err={err} onYes={() => act(r.id, { action: "refund" })} /></Dialog>
        <Dialog open={mode?.kind === "edit"} onClose={close} label="Edit story"><Edit r={r} busy={busy} err={err} onSave={(c) => act(r.id, { action: "revise", content: c })} /></Dialog>{mode?.kind === "view" && r.approved && <StoryViewer items={[r.approved]} index={0} onIndex={() => {}} onClose={close} />}</>}</>
  );
}
function Confirm({ title, text, cta, busy, err, onYes }: { title: string; text: string; cta: string; busy: boolean; err: string; onYes: () => void }) { return <div className="grid gap-4"><h2 className="h3">{title}</h2><p className="text-ink2">{text}</p>{err && <p className="err" role="alert">{err}</p>}<button className="btn btn-line border-err! mt-2" disabled={busy} onClick={onYes}>{cta}</button></div>; }
function Privacy({ r, busy, err, onSave }: { r: DashboardItem; busy: boolean; err: string; onSave: (v: string) => void }) { const [v, set] = useState(r.visibility); return <div className="grid gap-4"><h2 className="h3">Who can see it?</h2>{[["public", "Everyone", "It appears on the clock, in Explore and in search engines."], ["unlisted", "Anyone with the link", "Its page works, but it is not listed or shown on the clock."], ["private", "Only you", "The second stays yours. Nobody else sees the story."]].map(([k, l, d]) => <label key={k} className="check"><input type="radio" name="vis" checked={v === k} onChange={() => set(k)} /><span><span className="text-ink block">{l}</span>{d}</span></label>)}{err && <p className="err" role="alert">{err}</p>}<button className="btn btn-gold" disabled={busy} onClick={() => onSave(v)}>Save</button></div>; }
function Edit({ r, busy, err, onSave }: { r: DashboardItem; busy: boolean; err: string; onSave: (c: object) => void }) {
  const src = r.latest && r.latest.status !== "removed" ? r.latest : r.approved, [d, set] = useState<StoryFields>({ displayName: src?.displayName ?? "", headline: src?.headline ?? "", message: src?.message ?? "", category: src?.category ?? "", externalUrl: src?.url ?? "", location: src?.location ?? "", dedication: src?.dedication ?? "", image: src?.image ?? null, gift: null }), [errors, setErrors] = useState<Record<string, string>>({}), focus = useFocusError();
  useEffect(() => setErrors({}), []);
  return <form noValidate className="grid gap-6" onSubmit={(e) => { e.preventDefault(); const x = validateStory(d); setErrors(x); if (Object.keys(x).length) return focus(x); onSave(draftContent(d as Draft)); }}><div><h2 className="h3">Edit your story</h2><p className="text-ink2 mt-2 text-[15px]">{r.approved ? "The current version stays public until we have reviewed the new one." : "We review it before it becomes public."}</p></div><StoryForm value={d} errors={errors} onChange={(p) => set((x) => ({ ...x, ...p }))} />{err && <p className="err" role="alert">{err}</p>}<button className="btn btn-gold" disabled={busy}>Send for review</button></form>;
}
