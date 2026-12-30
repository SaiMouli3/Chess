"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { api } from "@/lib/client/api";
export const reportReasons: [string, string][] = [["illegal", "Illegal content"], ["harassment", "Harassment"], ["impersonation", "Impersonation"], ["sexual", "Explicit sexual content"], ["personal_info", "Shows someone's personal information"], ["fraud", "Fraud or a misleading promotion"], ["dangerous_link", "A dangerous link"], ["copyright", "Uses my work without permission"], ["spam", "Spam"]];
export function ReportDialog({ versionId, open, onClose }: { versionId: string; open: boolean; onClose: () => void }) {
  const [reason, setReason] = useState(""), [details, setDetails] = useState(""), [state, set] = useState<"idle" | "busy" | "done">("idle"), [err, setErr] = useState("");
  return (
    <Dialog open={open} onClose={onClose} label="Report this story">
      {state === "done" ? <div className="grid gap-3"><h2 className="h3">Thank you.</h2><p className="text-ink2">A person will read your report. If the story breaks our guidelines it will be taken down.</p><button className="btn btn-line mt-3" onClick={onClose}>Close</button></div> :
        <form className="grid gap-5" onSubmit={async (e) => { e.preventDefault(); if (!reason) return setErr("Choose a reason."); set("busy"); setErr(""); try { await api("/api/reports", { body: { versionId, reason, details } }); set("done"); } catch (x) { setErr((x as Error).message); set("idle"); } }}>
          <h2 className="h3">What is wrong with this story?</h2>
          <fieldset className="grid border-0 p-0 m-0"><legend className="sr">Reason</legend>{reportReasons.map(([k, l]) => <label key={k} className="check"><input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} />{l}</label>)}</fieldset>
          <div className="field"><label htmlFor="det">Anything we should know <span className="count">Optional</span></label><textarea id="det" className="input" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} /></div>
          {err && <p className="err" role="alert">{err}</p>}<button className="btn btn-gold" disabled={state === "busy"}>Send report</button>
        </form>}
    </Dialog>
  );
}
