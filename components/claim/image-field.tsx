"use client";
import { useEffect, useRef, useState } from "react";
import { limits } from "@/config/site";
import { imageUrl } from "@/lib/moment";
type Img = { id: string; alt: string; width: number; height: number };
const OUT_W = 1280, OUT_H = 1600;

export function ImageField({ value, onChange, error }: { value: Img | null; onChange: (v: Img | null) => void; error?: string }) {
  const [src, setSrc] = useState<{ url: string; w: number; h: number } | null>(null), [err, setErr] = useState(""), [prog, setProg] = useState<number | null>(null), [over, setOver] = useState(false), input = useRef<HTMLInputElement>(null), last = useRef<Blob | null>(null);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src.url); }, [src]);
  const choose = (f?: File | null) => {
    setErr(""); if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setErr("Please use a JPEG, PNG or WebP photograph."); if (f.size > limits.uploadBytes) return setErr("That photograph is larger than 8 MB.");
    const url = URL.createObjectURL(f), i = new Image(); i.onload = () => { if (Math.min(i.naturalWidth, i.naturalHeight) < 200) { URL.revokeObjectURL(url); return setErr("That photograph is too small. Use one at least 200 pixels on each side."); } setSrc({ url, w: i.naturalWidth, h: i.naturalHeight }); }; i.onerror = () => { URL.revokeObjectURL(url); setErr("We could not read that photograph. Try another one."); }; i.src = url;
  };
  const upload = (blob: Blob) => {
    last.current = blob; setErr(""); setProg(0); setSrc(null); const x = new XMLHttpRequest(); x.open("POST", "/api/uploads");
    x.upload.onprogress = (e) => e.lengthComputable && setProg(Math.round((e.loaded / e.total) * 100));
    x.onload = () => { setProg(null); let r: any = {}; try { r = JSON.parse(x.responseText); } catch { /* handled below */ } if (x.status === 201) { last.current = null; onChange({ id: r.id, alt: "", width: r.width, height: r.height }); } else setErr(r.error ?? "The upload did not finish."); };
    x.onerror = () => { setProg(null); setErr("The upload was interrupted."); }; x.send(blob);
  };
  return (
    <div className="field"><span className="flabel">Photograph <span className="count">Optional</span></span>
      {src ? <Cropper src={src} onCancel={() => setSrc(null)} onDone={upload} /> : prog !== null ? <div className="drop cursor-default!" role="status"><p>{prog < 100 ? `Uploading, ${prog}%` : "Preparing your photograph"}</p><div className="prog w-full"><div style={{ width: `${prog}%` }} /></div></div>
        : value ? <div className="grid grid-cols-[96px_1fr] gap-5 items-start">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={imageUrl(value.id)} alt={value.alt} className="w-24 aspect-[4/5] object-cover" /><div className="grid gap-3"><div className="field"><label htmlFor="alt">Describe it for people who cannot see it</label><input id="alt" className="input" maxLength={limits.altText} value={value.alt} onChange={(e) => onChange({ ...value, alt: e.target.value })} placeholder="Two people laughing under one umbrella" /></div><div className="flex gap-6"><button type="button" className="link" onClick={() => input.current?.click()}>Replace</button><button type="button" className="link" onClick={() => onChange(null)}>Remove</button></div></div></div>
        : <label className="drop" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}><span>Choose a photograph or drop it here</span><span className="hint">JPEG, PNG or WebP, up to 8 MB. Location data is removed.</span><input ref={input} type="file" className="sr" accept="image/jpeg,image/png,image/webp" aria-label="Photograph" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} /></label>}
      {value && !src && prog === null && <input ref={input} type="file" className="sr" tabIndex={-1} accept="image/jpeg,image/png,image/webp" aria-label="Replace photograph" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />}
      {(err || error) && <p className="err" role="alert">{err || error} {last.current && err && <button type="button" className="link" onClick={() => upload(last.current!)}>Try again</button>}</p>}
    </div>
  );
}
function Cropper({ src, onDone, onCancel }: { src: { url: string; w: number; h: number }; onDone: (b: Blob) => void; onCancel: () => void }) {
  const box = useRef<HTMLDivElement>(null), [zoom, setZoom] = useState(1), [pos, setPos] = useState({ x: 0, y: 0 }), drag = useRef<{ x: number; y: number } | null>(null), [bw, setBw] = useState(320);
  useEffect(() => { if (box.current) setBw(box.current.clientWidth); }, []);
  const bh = bw * 1.25, base = Math.max(bw / src.w, bh / src.h), s = base * zoom, w = src.w * s, h = src.h * s;
  const clamp = (p: { x: number; y: number }, z = zoom) => { const mx = (src.w * base * z - bw) / 2, my = (src.h * base * z - bh) / 2; return { x: Math.max(-mx, Math.min(mx, p.x)), y: Math.max(-my, Math.min(my, p.y)) }; };
  const done = () => { const c = document.createElement("canvas"), k = Math.min(1, 1 / s / (OUT_W / bw) || 1); c.width = Math.round(OUT_W * Math.max(0.3, k)); c.height = Math.round(OUT_H * Math.max(0.3, k)); const r = c.width / bw, i = new Image(); i.onload = () => { c.getContext("2d")!.drawImage(i, (bw / 2 - w / 2 + pos.x) * r, (bh / 2 - h / 2 + pos.y) * r, w * r, h * r); c.toBlob((b) => b && onDone(b), "image/jpeg", 0.9); }; i.src = src.url; };
  return (
    <div className="grid gap-4 border border-line p-5"><div ref={box} className="crop" tabIndex={0} role="group" aria-label="Position the photograph. Drag, or use the arrow keys." onKeyDown={(e) => { const d = ({ ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] } as any)[e.key]; if (d) { e.preventDefault(); setPos((p) => clamp({ x: p.x + d[0], y: p.y + d[1] })); } }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX - pos.x, y: e.clientY - pos.y }; }} onPointerMove={(e) => { if (drag.current) setPos(clamp({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })); }} onPointerUp={() => { drag.current = null; }}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src.url} alt="" style={{ width: w, height: h, transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))` }} /></div>
      <label className="grid grid-cols-[auto_1fr] items-center gap-4 text-sm text-ink2">Zoom<input type="range" min={1} max={3} step={0.01} value={zoom} className="accent-gold min-h-11" onChange={(e) => { const z = +e.target.value; setZoom(z); setPos((p) => clamp(p, z)); }} /></label>
      <div className="flex gap-3"><button type="button" className="btn btn-gold btn-sm" onClick={done}>Use photograph</button><button type="button" className="btn btn-line btn-sm" onClick={onCancel}>Cancel</button></div></div>
  );
}
