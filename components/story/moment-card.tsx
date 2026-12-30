import { categoryLabels } from "@/config/site";
import { imageUrl, type Moment } from "@/lib/moment";
import { formatSecond } from "@/lib/time";
/* eslint-disable @next/next/no-img-element */
/** Editorial preview. Same 4:5 frame with or without a photograph. */
export function MomentCard({ m, onOpen, meta }: { m: Moment; onOpen: () => void; meta?: string }) {
  return (
    <button type="button" className="mcard" onClick={onOpen}>
      <span className="mcard-art">{m.image ? <img src={imageUrl(m.image.id)} alt={m.image.alt} loading="lazy" width={m.image.width} height={m.image.height} /> : <span className="mcard-quote serif">{m.message || m.headline}</span>}</span>
      <span className="stamp mcard-time">{formatSecond(m.second)}</span>
      <span className="mcard-head serif">{m.headline}</span>
      <span className="lab">{m.displayName}, {categoryLabels[m.category].toLowerCase()}{meta ? `, ${meta}` : ""}{m.demo && <em className="demo"> Sample</em>}</span>
    </button>
  );
}
export function MomentBody({ m, preview = false, onWebsite }: { m: Pick<Moment, "headline" | "message" | "displayName" | "dedication" | "location" | "url"> & { demo?: boolean }; preview?: boolean; onWebsite?: () => void }) {
  let host = ""; try { host = m.url ? new URL(m.url).hostname.replace(/^www\./, "") : ""; } catch { /* invalid while typing */ }
  return (
    <div className="mbody">
      {m.dedication && <p className="mbody-ded">For {m.dedication.replace(/^for\s+/i, "")}</p>}
      <h2 className="mbody-head serif">{m.headline || (preview ? "Your headline" : "")}</h2>
      {m.message && <p className="mbody-msg">{m.message}</p>}
      <p className="mbody-by">{m.displayName || (preview ? "Your name" : "")}{m.location && <span>, {m.location}</span>}{m.demo && <em className="demo"> Sample</em>}</p>
      {host && <a className="link" href={m.url!} target="_blank" rel="noopener noreferrer nofollow ugc" onClick={onWebsite}>{host} <span className="arrow" aria-hidden="true">↗</span></a>}
    </div>
  );
}
