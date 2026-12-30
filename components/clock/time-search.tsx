"use client";
import { useId, useState } from "react";
import { parseTime } from "@/lib/time";
import { track } from "@/lib/client/analytics";
export function TimeSearch({ onFind, label = "Find a time", className }: { onFind: (s: number) => void; label?: string; className?: string }) {
  const [v, set] = useState(""), [bad, setBad] = useState(false), id = useId();
  return (
    <form className={className} noValidate onSubmit={(e) => { e.preventDefault(); const s = parseTime(v); if (s === null) { setBad(true); (e.currentTarget.elements[0] as HTMLInputElement).focus(); return; } setBad(false); track("time_search", s); (document.activeElement as HTMLElement)?.blur(); onFind(s); }}>
      <label className="sr" htmlFor={id}>{label} (UTC)</label>
      <div className="search"><input id={id} className="num" value={v} onChange={(e) => { set(e.target.value); setBad(false); }} placeholder={`${label}, like 11:11:11`} inputMode="text" autoComplete="off" spellCheck={false} aria-invalid={bad} aria-describedby={bad ? `${id}-e` : undefined} /><button type="submit">Go</button></div>
      {bad && <p id={`${id}-e`} className="err" role="alert">Type a time from 00:00:00 to 23:59:59.</p>}
    </form>
  );
}
