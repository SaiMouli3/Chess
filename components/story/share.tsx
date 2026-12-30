"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/dialog";
import { site } from "@/config/site";
import { api } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { formatSecond, toSlug } from "@/lib/time";

export function CopyLink({ url, second, label = "Copy link", className = "btn btn-line" }: { url: string; second?: number; label?: string; className?: string }) {
  const [state, set] = useState<"idle" | "done" | "failed">("idle"), t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  return <button type="button" className={className} onClick={async () => { try { await navigator.clipboard.writeText(url); set("done"); track("copy_link", second); } catch { set("failed"); } clearTimeout(t.current); t.current = setTimeout(() => set("idle"), 2200); }}><Icon name={state === "done" ? "check" : "copy"} size={18} /><span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Copy the address bar" : label}</span></button>;
}
const cards = [["story", "Story", "1080 × 1920"], ["square", "Post", "1080 × 1080"], ["wide", "Link", "1200 × 630"]] as const;
/** Everything needed to share one public moment. Nothing is ever posted automatically. */
export function SharePanel({ second, video, referral }: { second: number; video: boolean; referral?: string }) {
  const slug = toSlug(second), url = `${site.url}/second/${slug}${referral ? `?ref=${referral}` : ""}`;
  const [caption, setCaption] = useState(`I reserved ${formatSecond(second)} for someone special.\nEvery day, this little moment comes back.`), [canShare, setCan] = useState(false), [err, setErr] = useState("");
  useEffect(() => setCan(typeof navigator.share === "function"), []);
  const share = async () => {
    setErr("");
    try {
      const blob = await (await fetch(`/api/second/${slug}/card?format=story`)).blob(), file = new File([blob], `${slug}.png`, { type: "image/png" });
      const data = { text: caption, url, files: [file] }; track("share", second);
      await navigator.share(navigator.canShare?.(data) ? data : { text: caption, url });
    } catch (e) { if ((e as Error).name !== "AbortError") setErr("Sharing did not open. Copy the link instead."); }
  };
  return (
    <div className="grid gap-6">
      <div className="field"><label htmlFor="cap">Caption</label><textarea id="cap" className="input" rows={3} maxLength={400} value={caption} onChange={(e) => setCaption(e.target.value)} /></div>
      <div className="flex flex-wrap gap-3">{canShare && <button type="button" className="btn btn-gold" onClick={share}><Icon name="share" size={18} />Share</button>}<CopyLink url={url} second={second} /><CopyLink url={`${caption}\n${url}`} second={second} label="Copy caption" /></div>
      {err && <p className="err" role="alert">{err}</p>}
      <div><p className="lab mb-3">Download</p><div className="cards">{cards.map(([f, name, size]) => (
        <a key={f} href={`/api/second/${slug}/card?format=${f}&download=1`} download={`${slug}-${f}.png`} onClick={() => track("card_download", second)} className={`cardlink cardlink-${f}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/second/${slug}/card?format=${f}`} alt={`${name} image for ${formatSecond(second)}`} loading="lazy" /><span>{name}<span className="hint block num">{size}</span></span></a>))}</div></div>
      {video && <VideoExport second={second} />}
    </div>
  );
}
function VideoExport({ second }: { second: number }) {
  const slug = toSlug(second), [s, set] = useState<{ status: string; progress: number } | null>(null), [err, setErr] = useState(""), live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const poll = async () => { try { const r = await api(`/api/second/${slug}/video`); if (!live.current) return; set(r); if (r.status === "queued" || r.status === "rendering") setTimeout(poll, 1500); } catch { if (live.current) setTimeout(poll, 5000); } };
  const busy = s && (s.status === "queued" || s.status === "rendering");
  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
      <div className="grow"><p>Eight-second film</p><p className="hint" aria-live="polite">{busy ? (s.status === "queued" ? "Waiting to render" : `Rendering, ${s.progress}%`) : s?.status === "failed" ? "The film could not be made." : "Vertical, 1080 × 1920, silent"}</p></div>
      {s?.status === "ready" ? <a className="btn btn-line btn-sm" href={`/api/second/${slug}/video?download=1`} download={`${slug}.mp4`} onClick={() => track("video_download", second)}><Icon name="download" size={18} />Download film</a>
        : <button type="button" className="btn btn-line btn-sm" disabled={!!busy} onClick={async () => { setErr(""); try { await api(`/api/second/${slug}/video`, { method: "POST", body: {} }); void poll(); } catch (e) { setErr((e as Error).message); } }}>{busy ? "Making it" : s?.status === "failed" ? "Try again" : "Make the film"}</button>}
      {err && <p className="err w-full" role="alert">{err}</p>}
    </div>
  );
}
