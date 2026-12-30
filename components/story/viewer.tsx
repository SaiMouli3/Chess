"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { StaticDigits } from "@/components/clock/digits";
import { Dialog, Icon } from "@/components/ui/dialog";
import { imageUrl, type Moment } from "@/lib/moment";
import { track } from "@/lib/client/analytics";
import { sound } from "@/lib/client/sound";
import { toSlug } from "@/lib/time";
import { MomentBody } from "./moment-card";
import { ReportDialog } from "./report";
import { SharePanel } from "./share";

const HOLD = 9000;
/** Full-screen story. Independent of the live clock: it can be paused, replayed and stepped through. */
export function StoryViewer({ items, index, onIndex, onClose, video = false }: { items: Moment[]; index: number | null; onIndex: (i: number) => void; onClose: () => void; video?: boolean }) {
  const open = index !== null && !!items[index], m = open ? items[index] : null, [paused, setPaused] = useState(false), [run, setRun] = useState(0), [report, setReport] = useState(false), [share, setShare] = useState(false), bar = useRef<HTMLDivElement>(null), many = items.length > 1;
  const step = useCallback((d: number) => { if (index !== null) { onIndex((index + d + items.length) % items.length); setRun((r) => r + 1); sound.select(); } }, [index, items.length, onIndex]);
  useEffect(() => { if (m) track("story_view", m.second, { once: true }); }, [m]);
  useEffect(() => { if (!open) { setPaused(false); setShare(false); } }, [open]);
  const hold = paused || report || share;
  useEffect(() => {
    if (!open) return; let raf = 0, at = 0, spent = 0; const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const f = (t: number) => { if (at && !hold && !document.hidden) spent += Math.min(100, t - at); at = t; if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, spent / HOLD)})`; if (spent >= HOLD && many && !reduce) { step(1); return; } raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [open, hold, step, many, run]);
  return (
    <>
      <Dialog open={open} onClose={onClose} label="Story" variant="full">
        {m && <div className="viewer" onKeyDown={(e) => { if ((e.target as HTMLElement).closest("textarea,input")) return; if (e.key === "ArrowRight" && many) step(1); if (e.key === "ArrowLeft" && many) step(-1); }}>
          <div className={`viewer-in ${m.image ? "" : "viewer-text"}`} key={`${m.versionId}-${run}`}>
            {m.image && <figure className="viewer-img"><img src={imageUrl(m.image.id)} alt={m.image.alt} width={m.image.width} height={m.image.height} /></figure>}
            <div className="viewer-copy"><p className="viewer-time"><StaticDigits second={m.second} /><span className="stamp">UTC</span></p><MomentBody m={m} onWebsite={() => track("website_click", m.second)} />
              <div className="viewer-links"><Link className="link" href={`/second/${toSlug(m.second)}`}>Open its page</Link><button className="link" onClick={() => setShare(true)}>Share</button><button className="link" onClick={() => setReport(true)}>Report</button></div></div>
          </div>
          <div className="viewer-ctl">
            <div className="viewer-bar" aria-hidden="true"><div ref={bar} /></div>
            {many && <button className="ib" onClick={() => step(-1)} aria-label="Previous moment"><Icon name="prev" /></button>}
            <button className="ib" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}><Icon name={paused ? "play" : "pause"} /></button>
            <button className="ib" onClick={() => { setPaused(false); setRun((r) => r + 1); }} aria-label="Replay"><Icon name="replay" /></button>
            {many && <button className="ib" onClick={() => step(1)} aria-label="Next moment"><Icon name="next" /></button>}
          </div>
        </div>}
      </Dialog>
      {m && <ReportDialog versionId={m.versionId} open={report} onClose={() => setReport(false)} />}
      {m && <Dialog open={share} onClose={() => setShare(false)} label="Share this moment"><h2 className="h3 mb-5">Share this moment</h2><SharePanel second={m.second} video={video} /></Dialog>}
    </>
  );
}
