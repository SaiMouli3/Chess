"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { StaticDigits, Ticking } from "@/components/clock/digits";
import { Dialog } from "@/components/ui/dialog";
import { api } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { useZone, timeFormat } from "@/lib/client/prefs";
import { imageUrl, type Moment } from "@/lib/moment";
import { formatMoney, tierLabels, type Tier } from "@/lib/pricing";
import { formatCountdown, formatLocal, formatSecond, nextOccurrence, toSlug } from "@/lib/time";
import { serverNow } from "@/lib/client/time-sync";

export interface SecondInfo { second: number; status: "available" | "pending" | "claimed" | "blocked"; moment: Moment | null; tier: Tier; amount: number; currency: string; nearest: number[] }
export function SecondSheet({ second, onClose, onView, onChange }: { second: number | null; onClose: () => void; onView: (m: Moment) => void; onChange: (s: number) => void }) {
  const [info, set] = useState<SecondInfo | null>(null), [err, setErr] = useState(""), zone = useZone(), f = timeFormat.use();
  useEffect(() => {
    if (second === null) return; let on = true; set(null); setErr("");
    api<SecondInfo>(`/api/second/${toSlug(second)}`).then((r) => { if (on) { set(r); if (r.status === "available") track("second_selected", second); } }, (e) => on && setErr(e.message));
    return () => { on = false; };
  }, [second]);
  return (
    <Dialog open={second !== null} onClose={onClose} label={second !== null ? `${formatSecond(second)} UTC` : "Second"}>
      {second !== null && <div className="grid gap-5">
        <div><p className="text-[52px]"><StaticDigits second={second} className="justify-start!" /></p><p className="lab mt-3 num">UTC{zone && zone !== "UTC" ? `. ${formatLocal(nextOccurrence(second, serverNow()), zone, f === "12h")} for you` : ""}</p></div>
        {err && <p className="notice bad" role="alert">{err}</p>}
        {!info && !err && <div className="grid gap-3" aria-label="Loading"><div className="skel h-7 w-3/5" /><div className="skel h-4 w-2/5" /><div className="skel h-12 w-full mt-3" /></div>}
        {info?.status === "available" && <><div className="flex items-baseline justify-between gap-4 border-y border-line py-4"><span>{tierLabels[info.tier]}</span><span className="num">{formatMoney(info.amount, info.currency)} for one year</span></div>
          <Link className="btn btn-gold" href={`/claim?t=${toSlug(second)}`}>Claim this second</Link></>}
        {info?.status === "claimed" && (info.moment ? <><button type="button" className="sheet-story" onClick={() => onView(info.moment!)}>{info.moment.image && <img src={imageUrl(info.moment.image.id)} alt={info.moment.image.alt} />}<span><span className="serif block text-2xl leading-tight">{info.moment.headline}</span><span className="lab">{info.moment.displayName}{info.moment.demo && <em className="demo"> Sample</em>}</span></span></button>
            <p className="lab">Appears again in <Ticking render={(_, e) => formatCountdown(nextOccurrence(second, e) - e)} /></p><button className="btn btn-gold" onClick={() => onView(info.moment!)}>View story</button></>
          : <p className="text-ink2">This second is reserved. Its story is not public.</p>)}
        {(info?.status === "pending" || info?.status === "blocked") && <p className="text-ink2">{info.status === "pending" ? "Someone is completing a reservation for this second. If they do not finish, it opens again in a few minutes." : "This second is not available."}</p>}
        {info && info.status !== "available" && info.nearest.length > 0 && <div><p className="lab mb-2">Open nearby</p><div className="flex flex-wrap gap-2">{info.nearest.map((n) => <button key={n} className="chip num" onClick={() => onChange(n)}>{formatSecond(n)}</button>)}</div></div>}
      </div>}
    </Dialog>
  );
}
