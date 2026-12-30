"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { displayHost, site } from "@/config/site";
import { ClockSlot, ClockStage, type ClockHandle } from "@/components/clock/stage";
import { StaticDigits } from "@/components/clock/digits";
import { setDraft, useDraft } from "@/lib/client/draft";
import { track } from "@/lib/client/analytics";
import { useReducedMotion } from "@/lib/client/prefs";
import { sound } from "@/lib/client/sound";
import { imageUrl } from "@/lib/moment";
import { drawCard, formats } from "@/lib/render/cards";
import { Steps } from "./steps";
import { StoryPreview, validateStory } from "./story-form";
import type { Draft } from "@/lib/client/draft";

const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
function CardPreview({ d }: { d: Draft }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { let on = true; void (async () => { try { const [plate, photo] = await Promise.all([img("/art/clock-plate.webp"), d.image ? img(imageUrl(d.image.id)) : undefined, document.fonts.load("40px 'Instrument Serif'"), document.fonts.load("300 40px Geist"), document.fonts.load("20px GeistMono")]); if (!on || !ref.current) return; const [w, h] = formats.story; ref.current.width = w; ref.current.height = h;
    drawCard(ref.current.getContext("2d"), "story", { second: d.second!, headline: d.headline, name: d.displayName, host: displayHost, brand: site.name, plate, photo, photoSize: photo && { w: photo.naturalWidth, h: photo.naturalHeight } }, { serif: "'Instrument Serif'", sans: "Geist", light: "Geist", mono: "GeistMono" }); } catch { /* the story preview above is still complete */ } })(); return () => { on = false; }; }, [d]);
  return <canvas ref={ref} role="img" aria-label="Your share image" className="w-full max-w-[300px] aspect-[9/16] bg-bg2 border border-line" />;
}
export function Preview() {
  const d = useDraft(), router = useRouter(), clock = useRef<ClockHandle>(null), reduced = useReducedMotion(), [n, setN] = useState<number>(3), [run, setRun] = useState(0), [ready, setReady] = useState(false);
  const ok = d && d.second !== null && Object.keys(validateStory(d)).length === 0;
  useEffect(() => { if (d && !ok) router.replace(d.second === null ? "/claim" : "/claim/create"); }, [d, ok, router]);
  useEffect(() => {
    if (!ready || !ok) return; if (reduced) { setN(0); setDraft({ previewed: true }); return; }
    setN(3); clock.current?.dim(0.4); sound.tick(); const t = [setTimeout(() => { setN(2); sound.tick(); }, 1000), setTimeout(() => { setN(1); sound.tick(); clock.current?.sweep(d!.second!, 950); }, 2000), setTimeout(() => { setN(0); clock.current?.dim(0); clock.current?.pulse(d!.second!, 2600); sound.select(); track("preview_completed", undefined, { once: true }); setDraft({ previewed: true }); }, 3000)]; return () => t.forEach(clearTimeout);
  }, [ready, run, ok, reduced]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d || !ok) return <div className="page wrap"><Steps at={2} /></div>;
  return (
    <><ClockStage ref={clock} selected={n === 0 ? d.second : null} className="sim" onReady={() => setReady(true)}><h1 className="sr">Preview your second</h1><p className="mb-6 text-gold text-[15px]">This is a preview. Nothing is public yet.</p>
      <ClockSlot><div className="clock-face">{n === 0 && d.image && <div className="face-photo" key={run}><img src={imageUrl(d.image.id)} alt="" /></div>}<div className="face-main" aria-live="polite">{n > 0 ? <span key={`${run}-${n}`} className="sim-n num">{n}</span> : <><StaticDigits second={d.second!} /><div className="face-sub">UTC</div><div className="face-story"><button type="button" onClick={() => document.getElementById("pv")?.scrollIntoView({ behavior: "smooth" })}>{d.headline}</button></div></>}</div></div></ClockSlot>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-1"><button className="btn btn-gold" onClick={() => router.push("/claim/checkout")}>Continue</button><button className="link" onClick={() => setRun((r) => r + 1)}>Replay</button><Link className="link" href="/claim/create">Edit details</Link><Link className="link" href="/claim">Change second</Link></div></ClockStage>
    <div className="wrap py-16" id="pv"><Steps at={2} /><div className="split"><div><h2 className="h2 mb-6">Your public page</h2><StoryPreview d={d} second={d.second!} /></div><div><h2 className="h2 mb-6">Your share image</h2><CardPreview d={d} /><button className="btn btn-gold mt-8" onClick={() => router.push("/claim/checkout")}>Continue</button></div></div></div></>
  );
}
