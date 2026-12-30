"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/client/api";
export function LoginForm({ next, demo, onDone }: { next: string; demo: boolean; onDone?: () => void }) {
  const router = useRouter(), [email, setEmail] = useState(""), [code, setCode] = useState(""), [step, setStep] = useState<"email" | "code">("email"), [busy, setBusy] = useState(false), [err, setErr] = useState(""), field = useRef<HTMLInputElement>(null);
  useEffect(() => { if (step === "code") field.current?.focus(); }, [step]);
  const run = async (f: () => Promise<void>) => { setBusy(true); setErr(""); try { await f(); } catch (e) { const x = e as ApiError; setErr(Object.values(x.fields ?? {})[0] ?? x.message); field.current?.focus(); } finally { setBusy(false); } };
  const send = () => run(async () => { await api("/api/auth/request", { body: { email, next } }); setCode(""); setStep("code"); });
  const verify = (c: string) => run(async () => { await api("/api/auth/code", { body: { email, code: c } }); if (onDone) { onDone(); router.refresh(); } else { router.replace(next); router.refresh(); } });
  return (
    <form noValidate className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (step === "email") void send(); else void verify(code); }}>
      {step === "email" ? <div className="field"><label htmlFor="email">Email address</label><input ref={field} id="email" className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!err} required /></div>
        : <><p className="text-ink2">We sent a code and a sign-in link to <span className="text-ink">{email}</span>.</p><div className="field"><label htmlFor="code">Six-digit code</label><input ref={field} id="code" className="input num text-2xl! tracking-[.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} aria-invalid={!!err} onChange={(e) => { const c = e.target.value.replace(/\D/g, ""); setCode(c); if (c.length === 6 && !busy) void verify(c); }} /></div></>}
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn btn-gold" disabled={busy}>{step === "email" ? "Email me a code" : "Sign in"}</button>
      {step === "code" && <div className="flex flex-wrap gap-x-6"><button type="button" className="link" disabled={busy} onClick={send}>Send a new code</button><button type="button" className="link" onClick={() => { setStep("email"); setErr(""); }}>Use another email</button></div>}
      {demo && step === "code" && <p className="notice">Demonstration mode sends no real email. <a className="link" href="/dev/mailbox" target="_blank">Open the test mailbox</a></p>}
    </form>
  );
}
