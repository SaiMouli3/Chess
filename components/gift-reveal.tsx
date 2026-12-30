"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoginForm } from "@/components/account/login-form";
import { StaticDigits } from "@/components/clock/digits";
import { ClockSlot, ClockStage, type ClockHandle } from "@/components/clock/stage";
import { api } from "@/lib/client/api";
import { useReducedMotion } from "@/lib/client/prefs";
import { sound } from "@/lib/client/sound";
import type { GiftView } from "@/lib/server/gifts";
export function GiftReveal({ g, token, email, demo }: { g: GiftView; token: string; email: string | null; demo: boolean }) {
  const [phase, setPhase] = useState(0), [ready, setReady] = useState(false), [pub, setPub] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [done, setDone] = useState(false), clock = useRef<ClockHandle>(null), reduced = useReducedMotion(), router = useRouter();
  useEffect(() => { if (!ready) return; if (reduced) return setPhase(3); clock.current?.dim(0.7); const t = [setTimeout(() => clock.current?.sweep(g.second, 1500), 900), setTimeout(() => { setPhase(1); clock.current?.pulse(g.second, 2800); clock.current?.dim(0.15); sound.seal(); }, 2350), setTimeout(() => setPhase(2), 3700), setTimeout(() => { setPhase(3); clock.current?.dim(0); }, 5400)]; return () => t.forEach(clearTimeout); }, [ready, reduced, g.second]);
  return (
    <ClockStage ref={clock} selected={phase >= 1 ? g.second : null} className="gift" onReady={() => setReady(true)}>
      <ClockSlot><div className="clock-face">{phase >= 1 && <div className="late"><StaticDigits second={g.second} /><div className="face-sub">UTC</div></div>}</div></ClockSlot>
      <div className="mt-9 grid gap-5 justify-items-center min-h-[210px] max-w-[560px]" aria-live="polite">
        {phase < 3 && !done && phase < 2 ? <button className="link" onClick={() => { setPhase(3); clock.current?.dim(0); }}>Skip</button> : null}
        {phase >= 2 && <h1 className="h2 late">{done ? "It is yours now." : <>{g.recipientName && `${g.recipientName}, `}{g.recipientName ? "someone" : "Someone"} saved this moment for you.</>}</h1>}
        {phase >= 3 && !done && <div className="late grid gap-6 justify-items-center">{g.message && <p className="whitespace-pre-line text-[17px] text-[#d3cfc4] wrap-anywhere">{g.message}</p>}<p className="text-gold">{g.senderName}</p>
          {g.headline && <p className="text-ink2 text-[15px]">They wrote this for the clock: “{g.headline}”</p>}
          {email ? <div className="grid gap-4 w-full max-w-sm text-left"><label className="check"><input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} /><span>Show the story publicly on the clock. You can change this at any time. The private note above is never shown.</span></label>{err && <p className="err" role="alert">{err}</p>}<button className="btn btn-gold" disabled={busy} onClick={async () => { setBusy(true); setErr(""); try { await api(`/api/gift/${token}`, { body: { makePublic: pub } }); setDone(true); clock.current?.pulse(g.second, 2600); sound.seal(); } catch (e) { setErr((e as Error).message); } setBusy(false); }}>Accept this second</button><p className="hint text-center">It will be saved to {email}.</p></div>
            : <div className="w-full max-w-sm text-left"><p className="text-ink2 mb-4 text-center">Tell us where to keep it for you.</p><LoginForm next={`/gift/${token}`} demo={demo} onDone={() => router.refresh()} /></div>}</div>}
        {done && <Link className="btn btn-gold late" href="/dashboard">See your second</Link>}
      </div></ClockStage>
  );
}
