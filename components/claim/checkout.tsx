"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { commerce } from "@/config/site";
import { LoginForm } from "@/components/account/login-form";
import { StaticDigits, Ticking } from "@/components/clock/digits";
import type { SecondInfo } from "@/components/story/second-sheet";
import { ApiError, api } from "@/lib/client/api";
import { draftContent, useDraft } from "@/lib/client/draft";
import { useZone } from "@/lib/client/prefs";
import { serverNow } from "@/lib/client/time-sync";
import { imageUrl } from "@/lib/moment";
import { formatMoney, tierLabels } from "@/lib/pricing";
import { countdownParts, formatLocal, formatSecond, nextOccurrence, pad, toSlug } from "@/lib/time";
import { Steps } from "./steps";
import { validateStory } from "./story-form";

export function Checkout({ email, demo }: { email: string | null; demo: boolean }) {
  const d = useDraft(), router = useRouter(), zone = useZone(), [info, setInfo] = useState<SecondInfo | null>(null), [held, setHeld] = useState<{ expiresAt: string; amount: number; currency: string } | null>(null), [err, setErr] = useState<{ m: string; code: string } | null>(null), [terms, setTerms] = useState(false), [busy, setBusy] = useState(false), [termErr, setTermErr] = useState(false);
  const second = d?.second ?? null, ok = d && second !== null && Object.keys(validateStory(d)).length === 0;
  useEffect(() => { if (d && !ok) router.replace(second === null ? "/claim" : "/claim/create"); }, [d, ok, second, router]);
  useEffect(() => { if (second !== null) api<SecondInfo>(`/api/second/${toSlug(second)}`).then(setInfo).catch(() => {}); }, [second]);
  const take = useCallback(async () => { if (second === null) return; setErr(null); try { setHeld(await api("/api/holds", { body: { second } })); } catch (e) { setHeld(null); setErr({ m: (e as ApiError).message, code: (e as ApiError).code }); } }, [second]);
  useEffect(() => { if (email && ok) void take(); }, [email, second]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d || !ok || second === null) return <div className="page wrap"><Steps at={3} /></div>;
  const amount = held?.amount ?? info?.amount, cur = held?.currency ?? info?.currency ?? "USD", gone = err && ["reserved", "held", "blocked"].includes(err.code);
  const pay = async () => {
    if (!terms) { setTermErr(true); document.getElementById("terms")?.focus(); return; } setBusy(true); setErr(null); let ref: string | null = null; try { ref = localStorage.getItem("ref"); } catch { /* fine */ }
    try { const r = await api<{ url: string }>("/api/checkout", { body: { second, content: draftContent(d), gift: d.gift, acceptTerms: true, expectedAmount: held!.amount, referral: ref } }); location.assign(r.url); }
    catch (e) { const x = e as ApiError; setBusy(false); setErr({ m: Object.keys(x.fields).length ? `${x.message} ${Object.values(x.fields)[0]}` : x.message, code: x.code }); if (x.code === "price_changed") void take(); }
  };
  return (
    <div className="page wrap"><Steps at={3} /><div className="split">
      <div><h1 className="h1">{d.gift ? "Reserve it for them." : "Make it yours."}</h1><p className="text-[clamp(52px,6vw,84px)] mt-8 mb-2"><StaticDigits second={second} className="justify-start!" /></p><p className="text-ink2 num">UTC{zone && zone !== "UTC" && `, ${formatLocal(nextOccurrence(second, serverNow()), zone)} where you are`}</p>
        <div className="mt-8 flex gap-5 border-t border-line pt-6">{d.image && <img src={imageUrl(d.image.id)} alt={d.image.alt} className="w-20 aspect-[4/5] object-cover shrink-0" />}<div className="min-w-0"><p className="h3 wrap-anywhere">{d.headline}</p><p className="lab mt-1">{d.displayName}{d.gift && `, a gift${d.gift.recipientName ? ` for ${d.gift.recipientName}` : ""}`}</p><Link className="link" href="/claim/create">Edit</Link></div></div></div>
      <div className="grid gap-6">
        <dl className="rows m-0"><div className="kv"><dt>{info ? tierLabels[info.tier] : "Reservation"}</dt><dd className="num">{amount !== undefined ? formatMoney(amount, cur) : "…"}</dd></div><div className="kv"><dt>Length</dt><dd>One year, does not renew by itself</dd></div><div className="kv"><dt>Tax</dt><dd>Added on the payment page if it applies</dd></div><div className="kv text-lg!"><dt className="text-ink!">Total before tax</dt><dd className="num">{amount !== undefined ? formatMoney(amount, cur) : "…"}</dd></div></dl>
        {err && <div className="notice bad" role="alert"><p>{err.m}</p>{gone && <Link className="link" href="/claim">Find nearby seconds</Link>}{!gone && <button className="link" onClick={take}>Try again</button>}</div>}
        {!email ? <div className="grid gap-5"><div><h2 className="h3">Where should we send your receipt?</h2><p className="text-ink2 mt-1 text-[15px]">Your email is also how you return to manage this second. No password needed.</p></div><LoginForm next="/claim/checkout" demo={demo} onDone={() => router.refresh()} /></div>
          : !gone && <>
            {held && <p className="text-ink2 text-[15px]" role="timer">Held for you for <Ticking className="text-ink" render={(_, e) => { const t = countdownParts(+new Date(held.expiresAt) - e); return t.total ? `${pad(t.m + t.h * 60)}:${pad(t.s)}` : "00:00"; }} />. <HoldWatch at={held.expiresAt} onEnd={() => { setHeld(null); setErr({ m: "Your hold ended before payment, so the second was released. If it is still open you can hold it again.", code: "expired" }); }} /></p>}
            <div className="text-ink2 text-[15px] grid gap-3"><p>You are reserving a time-limited display on this website for {formatSecond(second)} UTC. It is not legal ownership of time and not a financial asset. We do not promise an audience size.</p><p>A person reviews each story before it appears. Until yours is published for the first time you can cancel for a full refund from your account. If we cannot publish it, you can send another story or be refunded. Read the <Link className="link" href="/refunds" target="_blank">refund policy</Link> and <Link className="link" href="/guidelines" target="_blank">content guidelines</Link>.</p></div>
            <div><label className="check"><input id="terms" type="checkbox" checked={terms} onChange={(e) => { setTerms(e.target.checked); setTermErr(false); }} aria-invalid={termErr} /><span>I accept the <Link className="link" href="/terms" target="_blank">terms</Link>, and I have the right to share this story and photograph.</span></label>{termErr && <p className="err" role="alert">Please accept the terms to continue.</p>}</div>
            <button className="btn btn-gold" disabled={!held || busy} onClick={pay}>{busy ? "Opening secure payment" : amount !== undefined ? `Pay ${formatMoney(amount, cur)}` : "Pay"}</button><p className="hint">Signed in as {email}. Payment happens on our payment provider's secure page. We never see your card. The hold lasts {commerce.holdMinutes} minutes.</p></>}
      </div></div></div>
  );
}
function HoldWatch({ at, onEnd }: { at: string; onEnd: () => void }) { useEffect(() => { const t = setTimeout(onEnd, Math.max(0, +new Date(at) - serverNow())); return () => clearTimeout(t); }, [at]); return null; } // eslint-disable-line react-hooks/exhaustive-deps
