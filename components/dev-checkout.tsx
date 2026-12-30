"use client";
import { useState } from "react";
import { api } from "@/lib/client/api";
const outcomes = [["success", "Pay", "btn btn-gold"], ["fail", "Decline the payment", "btn btn-line"], ["cancel", "Cancel and go back", "btn btn-line"], ["expire", "Let the hold run out", "btn btn-line"]] as const;
export function DevCheckout({ id }: { id: string }) { const [busy, setBusy] = useState(false), [err, setErr] = useState(""); return <div className="grid gap-3">{outcomes.map(([o, l, c]) => <button key={o} className={c} disabled={busy} onClick={async () => { setBusy(true); try { const r = await api("/api/dev/pay", { body: { checkoutId: id, outcome: o } }); location.assign(o === "cancel" ? "/claim/checkout" : `/success?order=${r.orderId}`); } catch (e) { setErr((e as Error).message); setBusy(false); } }}>{l}</button>)}{err && <p className="err" role="alert">{err}</p>}</div>; }
