import { categoryLabels } from "@/config/site";
import { imageUrl, type Moment } from "@/lib/moment";
import { formatSecond } from "@/lib/time";
/* eslint-disable @next/next/no-img-element */
/** Editorial preview. Same 4:5 frame with or without a photograph. */
export function MomentCard({ m, onOpen, meta }: { m: Moment; onOpen: () => void; meta?: string }) {
  return (
    <button type="button" className="mcard" onClick={onOpen}>
      <span className="mcard-art">{m.image ? <img src={imageUrl(m.image.id)} alt={m.image.alt} loading="lazy" width={m.image.width} height={m.image.height} /> : m.message ? <span className="mcard-quote serif">{m.message}</span> : <MiniDial second={m.second} />}</span>
      <span className="stamp mcard-time">{formatSecond(m.second)}</span>
      <span className="mcard-head serif">{m.headline}</span>
      <span className="lab">{m.displayName}, {categoryLabels[m.category].toLowerCase()}{meta ? `, ${meta}` : ""}{m.demo && <em className="demo"> Sample</em>}</span>
    </button>
  );
}
export function MomentBody({ m, preview = false, onWebsite, heading: H = "h2" }: { m: Pick<Moment, "headline" | "message" | "displayName" | "dedication" | "location" | "url"> & { demo?: boolean }; preview?: boolean; onWebsite?: () => void; heading?: "h1" | "h2" }) {
  let host = ""; try { host = m.url ? new URL(m.url).hostname.replace(/^www\./, "") : ""; } catch { /* invalid while typing */ }
  return (
    <div className="mbody">
      {m.dedication && <p className="mbody-ded">For {m.dedication.replace(/^for\s+/i, "")}</p>}
      <H className="mbody-head serif">{m.headline || (preview ? "Your headline" : "")}</H>
      {m.message && <p className="mbody-msg">{m.message}</p>}
      <p className="mbody-by">{m.displayName || (preview ? "Your name" : "")}{m.location && <span>, {m.location}</span>}{m.demo && <em className="demo"> Sample</em>}</p>
      {host && <a className="link" href={m.url!} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={onWebsite}>{host} <span className="arrow" aria-hidden="true">↗</span></a>}
    </div>
  );
}

/** Where in the day this second lives. Used when a story has neither a photograph nor a message. */
function MiniDial({ second }: { second: number }) { const a = (second / 86400) * 360; return <svg className="mcard-dial" viewBox="0 0 200 250" aria-hidden="true"><g transform="translate(100 125)"><circle r="62" fill="none" stroke="#80633A" strokeWidth=".8" /><circle r="55" fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="4" strokeDasharray=".5 6.698" transform="rotate(-90)" /><g transform={`rotate(${a})`}><line y1="-42" y2="-66" stroke="#F0D6A1" strokeWidth="1.2" /><circle cy="-62" r="2.4" fill="#FFF4D9" /></g></g></svg>; }
