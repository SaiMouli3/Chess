"use client";
import { useState } from "react";
import { CopyLink } from "@/components/story/share";
import { api } from "@/lib/client/api";
import { formatDate } from "@/lib/time";
export function GiftLink({ reservationId, sent = false }: { reservationId: string; sent?: boolean }) {
  const [l, set] = useState<{ url: string; expiresAt: string } | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  return <div className="grid gap-3">{l ? <><p className="text-ink2 text-[15px]">Send this private link to them. It works once, until {formatDate(l.expiresAt)}. We show it only now, so copy it before you leave.</p><input className="input stamp" readOnly aria-label="Gift link" value={l.url} onFocus={(e) => e.target.select()} /><CopyLink url={l.url} label="Copy gift link" className="btn btn-gold justify-self-start" /></>
    : <><p className="text-ink2 text-[15px]">{sent ? "You already made a link. Making a new one turns off the old one." : "Create a private link and send it to them however you like."}</p><button className="btn btn-gold justify-self-start" disabled={busy} onClick={async () => { setBusy(true); setErr(""); try { set(await api(`/api/reservations/${reservationId}`, { body: { action: "gift_link" } })); } catch (e) { setErr((e as Error).message); } setBusy(false); }}>{sent ? "Make a new gift link" : "Create gift link"}</button></>}{err && <p className="err" role="alert">{err}</p>}</div>;
}
