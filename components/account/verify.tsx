"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/client/api";
export function Verify({ token }: { token: string }) { const [err, setErr] = useState(""), [busy, setBusy] = useState(false); return <div className="max-w-md mx-auto grid gap-5 justify-items-start"><h1 className="h1">{err ? "That link did not work." : "Ready when you are."}</h1>{err ? <><p className="lead" role="alert">{err}</p><Link className="btn btn-gold" href="/login">Get a new link</Link></> : <button className="btn btn-gold" disabled={busy} onClick={async () => { setBusy(true); try { location.replace((await api("/api/auth/token", { body: { token } })).next); } catch (e) { setErr((e as Error).message); setBusy(false); } }}>Sign in</button>}</div>; }
