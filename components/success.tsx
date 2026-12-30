"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GiftLink } from "@/components/account/gift-link";
import { StaticDigits, Ticking } from "@/components/clock/digits";
import { ClockSlot, ClockStage, type ClockHandle } from "@/components/clock/stage";
import { SharePanel } from "@/components/story/share";
import { ApiError, api } from "@/lib/client/api";
import { clearDraft } from "@/lib/client/draft";
import { useReducedMotion } from "@/lib/client/prefs";
import { sound } from "@/lib/client/sound";
import { DAY, type Window } from "@/lib/clock/geometry";
import { formatCountdown, formatDate, formatSecond, nextOccurrence, toSlug } from "@/lib/time";

export interface OrderView { id: string; kind: "purchase" | "renewal"; status: string; reason: string | null; reservationId: string; second: number; state: string; startAt: string | null; endAt: string | null; isGift: boolean; headline: string | null; message: string | null; name: string | null; imageId: string | null; published: boolean; referral: string }
const waiting = (s: string) => s === "created" || s === "pending";
export function Success({ initial, video }: { initial: OrderView; video: boolean }) {
  const [o, set] = useState(initial), [slow, setSlow] = useState(false), [net, setNet] = useState(false), [phase, setPhase] = useState(0), [ready, setReady] = useState(false), [win, setWin] = useState<Window>(DAY), clock = useRef<ClockHandle>(null), reduced = useReducedMotion(), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const paid = o.status === "paid";
  // Only the server's record, updated by the verified webhook, can move this page forward.
  useEffect(() => {
    if (!waiting(o.status)) return; let on = true, n = 0; const t0 = setTimeout(() => setSlow(true), 20_000);
    const poll = async () => { try { const r = await api<OrderView>(`/api/orders/${o.id}`); if (!on) return; setNet(false); set(r); if (!waiting(r.status)) return; } catch (e) { if (!on) return; setNet((e as ApiError).status === 0); } setTimeout(poll, Math.min(1200 + n++ * 300, 6000)); };
    const t = setTimeout(poll, 600); return () => { on = false; clearTimeout(t); clearTimeout(t0); };
  }, [o.id, o.status]);
  useEffect(() => { if (paid) clearDraft(); }, [paid]);
  const finish = () => { timers.current.forEach(clearTimeout); clock.current?.dim(0); clock.current?.focus(o.second, 0); setWin(DAY); setPhase(4); };
  useEffect(() => {
    if (!paid || !ready) return; if (reduced) return finish(); const at = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
    clock.current?.dim(0.62); at(1000, () => { setPhase(1); clock.current?.focus(o.second, 1); }); at(1900, () => clock.current?.sweep(o.second, 1150)); at(3050, () => { setPhase(2); clock.current?.dim(0.12); clock.current?.pulse(o.second, 2600); sound.seal(); }); at(4100, () => { setPhase(3); clock.current?.focus(o.second, 0); }); at(5000, () => { setPhase(4); clock.current?.dim(0); });
    return () => timers.current.forEach(clearTimeout);
  }, [paid, ready, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!paid && !waiting(o.status)) return <Problem o={o} />;
  return (
    <div className="story-stage"><div className="wrap split items-center!"><ClockStage ref={clock} window={win} selected={phase >= 2 ? o.second : null} onReady={() => setReady(true)} className="scs"><ClockSlot><div className="clock-face">{phase >= 3 ? <div className="fade grid justify-items-center"><StaticDigits second={o.second} /><div className="face-sub">UTC</div></div> : !paid && <p className="serif text-2xl text-ink2">One moment</p>}</div></ClockSlot></ClockStage>
      <div className="min-h-[340px]" aria-live="polite">
        {!paid ? <div className="grid gap-4"><h1 className="h1">Confirming your payment.</h1><p className="lead">We are waiting for the payment provider to confirm. This usually takes a few seconds.</p>{net && <p className="notice bad">You appear to be offline. We will keep trying.</p>}{slow && <p className="notice">This is taking longer than usual. You can close this page safely. We will email you as soon as it is confirmed, and your second stays held for you.</p>}</div>
          : phase < 4 ? <button className="link" onClick={finish}>Skip</button>
          : <div className="fade grid gap-6"><h1 className="h1">{o.kind === "renewal" ? "Another year is yours." : o.isGift ? "This second is theirs." : "This second is yours."}</h1>
            {o.headline && <div className="border-l border-gold-dark pl-5"><p className="h3">{o.headline}</p>{o.message && <p className="text-ink2 mt-2 whitespace-pre-line line-clamp-4">{o.message}</p>}</div>}
            {!o.published && <p className="notice"><span className="text-ink">Your second is reserved. Your story is awaiting review.</span><br />It is not public yet. We will email you when it is, and your year starts then.</p>}
            <dl className="rows m-0"><div className="kv"><dt>{o.published ? "Reserved until" : "Reserved for"}</dt><dd>{o.published && o.endAt ? formatDate(o.endAt) : "One year from approval"}</dd></div><div className="kv"><dt>{o.published ? "Next appearance" : "Next time it comes around"}</dt><dd><Ticking render={(_, e) => formatCountdown(nextOccurrence(o.second, e) - e)} /></dd></div></dl>
            {o.isGift && o.kind === "purchase" && <GiftLink reservationId={o.reservationId} />}
            {o.published ? <SharePanel second={o.second} video={video} referral={o.referral} /> : <p className="hint">Your share images and film are ready to download as soon as the story is approved.</p>}
            <div className="flex flex-wrap items-center gap-x-7 gap-y-2">{o.published && <Link className="btn btn-gold" href={`/second/${toSlug(o.second)}`}>View your second</Link>}<Link className={o.published ? "link" : "btn btn-gold"} href="/dashboard">Manage reservation</Link><a className="link" href={`/api/orders/${o.id}/receipt`}>Download receipt</a></div></div>}
      </div></div></div>
  );
}
function Problem({ o }: { o: OrderView }) {
  const refund = ["refund_pending", "refunded", "partially_refunded"].includes(o.status);
  return <div className="page wrap narrow grid gap-5"><p className="num text-5xl font-light">{formatSecond(o.second)}</p><h1 className="h1">{refund ? "We are returning your money." : o.status === "failed" ? "The payment did not go through." : "This checkout has closed."}</h1>
    <p className="lead">{refund ? o.reason ?? "Your payment is being refunded in full." : o.status === "failed" ? "Nothing was charged. Your story is saved in this browser and your second is held for a few more minutes." : "Nothing was charged. Your story is saved in this browser, so you can pick up where you left off."}</p>
    <div className="flex flex-wrap gap-6 items-center mt-3">{refund ? <Link className="btn btn-gold" href="/claim">Choose another second</Link> : <Link className="btn btn-gold" href="/claim/checkout">Try again</Link>}<Link className="link" href="/dashboard/billing">Your payments</Link></div></div>;
}
