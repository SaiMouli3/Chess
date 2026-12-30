"use client";
import { modernZone } from "@/lib/time";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Breadcrumbs, ExplorerDial, useExplorer } from "@/components/clock/explorer";
import { StaticDigits, Ticking } from "@/components/clock/digits";
import { ClockStage } from "@/components/clock/stage";
import { StoryViewer } from "@/components/story/viewer";
import type { SecondInfo } from "@/components/story/second-sheet";
import { useAvailability } from "@/lib/client/availability";
import { api } from "@/lib/client/api";
import { track } from "@/lib/client/analytics";
import { setDraft, useDraft } from "@/lib/client/draft";
import { offsetLabel, useZone } from "@/lib/client/prefs";
import { nowSecond, serverNow } from "@/lib/client/time-sync";
import type { Moment } from "@/lib/moment";
import { formatMoney, secondsInTier, tierLabels } from "@/lib/pricing";
import { formatCountdown, formatLocal, formatSecond, localToUtcSecond, nextOccurrence, SECONDS_PER_DAY, toSecond, toSlug, utcToLocalSecond, wrapSecond, zoneShifts } from "@/lib/time";
import { Steps } from "./steps";
import { TimePicker } from "./time-picker";

/** Working out the offset of 400 zones takes a while on a phone, so it happens in small steps after the page is usable. */
function useZones(home: string | null): [string, string][] {
  const [all, set] = useState<[string, string][]>([]), label = (z: string) => `${z.replace(/_/g, " ")} (${z === "UTC" ? "world clock" : offsetLabel(z)})`;
  useEffect(() => {
    const names = [...new Set((((Intl as any).supportedValuesOf?.("timeZone") ?? []) as string[]).map((z) => modernZone[z] ?? z))].filter((z) => z !== "UTC").sort(), out: [string, string][] = []; let i = 0, t: ReturnType<typeof setTimeout>;
    const step = () => { const end = performance.now() + 8; while (i < names.length && performance.now() < end) { const z = names[i++]; out.push([z, label(z)]); } if (i < names.length) t = setTimeout(step, 16); else set(out); };
    t = setTimeout(step, 600); return () => clearTimeout(t);
  }, []);
  return useMemo(() => [["UTC", label("UTC")], ...(home && home !== "UTC" ? [[home, label(home)] as [string, string]] : []), ...all.filter(([z]) => z !== home)], [home, all]);
}
export function Choose({ initial, gift }: { initial: number | null; gift: boolean }) {
  const draft = useDraft(), av = useAvailability(), router = useRouter(), home = useZone();
  const [zone, setZone] = useState("UTC"), [hint, setHint] = useState<"birth" | "memory" | "lucky" | null>(null), [lucky, setLucky] = useState(""), [info, setInfo] = useState<SecondInfo | null>(null), [err, setErr] = useState(""), [view, setView] = useState<Moment | null>(null), started = useRef(false), box = useRef<HTMLDivElement>(null);
  const second = draft?.second ?? initial ?? toSecond(11, 11, 12), pick = (s: number) => setDraft({ second: s, previewed: false }), ex = useExplorer(pick);
  useEffect(() => {
    if (!draft || started.current) return; started.current = true; track("claim_started", undefined, { once: true });
    const p: Parameters<typeof setDraft>[0] = {}; if (initial !== null) p.second = initial; else if (draft.second === null) p.second = toSecond(11, 11, 12);
    if (gift && !draft.gift) p.gift = { senderName: draft.displayName, recipientName: "", privateMessage: "" }; if (Object.keys(p).length) setDraft(p);
  }, [draft, initial, gift]);
  useEffect(() => { let on = true; setErr(""); const t = setTimeout(() => api<SecondInfo>(`/api/second/${toSlug(second)}`).then((r) => { if (on) { setInfo(r); if (r.status === "available") track("second_selected", second); } }, (e) => on && setErr(e.message)), 220); return () => { on = false; clearTimeout(t); }; }, [second, av.version]);
  const zones = useZones(home);
  const free = (s: number) => !av.claimed.has(s) && !av.pending.has(s);
  const special = useMemo(() => !av.ready ? [] : [...secondsInTier("iconic"), ...secondsInTier("premium"), ...secondsInTier("repeating")].filter((s) => av.ready && !av.claimed.has(s) && !av.pending.has(s)).slice(0, 8), [av]);
  const now = serverNow(), shown = zone === "UTC" ? second : utcToLocalSecond(second, zone, now), fresh = info?.second === second ? info : null, open = fresh?.status === "available";
  const other = zone !== "UTC" ? zone : home && home !== "UTC" ? home : null, local = (s: number) => pick(zone === "UTC" ? s : localToUtcSecond(s, zone, now));
  const suggest = (k: "birth" | "memory" | "lucky") => { setHint(k); if (k !== "lucky" && home) setZone(home); if (k !== "lucky") setTimeout(() => box.current?.querySelector("input")?.focus(), 50); };
  const useLucky = () => { const n = parseInt(lucky, 10); if (!Number.isFinite(n) || n < 0 || n >= SECONDS_PER_DAY) return setErr("Choose a number from 0 to 86,399."); setErr(""); pick(n < 24 ? toSecond(n, n, n) : n); };
  return (
    <div className="page wrap"><Steps at={0} />
      <div className="split"><div className="grid gap-7">
        <h1 className="h1">{draft?.gift ? "Find their moment." : "Find your moment."}</h1>
        <div ref={box}><TimePicker value={shown} onChange={local} label={`Time in ${zone}`} /></div>
        <div className="field max-w-sm"><label htmlFor="tz">Timezone</label><select id="tz" className="input" value={zone} onChange={(e) => setZone(e.target.value)}>{zones.map(([z, l]) => <option key={z} value={z}>{l}</option>)}</select></div>
        <div className="text-ink2 grid gap-2 text-[15px]" aria-live="polite">
          {zone !== "UTC" && <p><span className="num text-ink">{formatSecond(shown)}</span> in {zone.replace(/_/g, " ")} is <span className="num text-ink">{formatSecond(second)} UTC</span>. Your reservation is always kept in UTC.</p>}
          {other && zone === "UTC" && <p className="num">{formatLocal(nextOccurrence(second, now), other)} where you are. Next in <Ticking render={(_, e) => formatCountdown(nextOccurrence(second, e) - e)} />.</p>}
          {other && zoneShifts(other, now) && <p>Clocks change in {other.split("/").pop()!.replace(/_/g, " ")} during the year. The UTC second stays the same, so it will appear an hour earlier or later there for part of the year.</p>}
        </div>
        <div className="border-y border-line py-5 min-h-24" aria-live="polite">
          {err ? <p className="err" role="alert">{err}</p> : !fresh ? <div className="skel h-6 w-1/2" /> : open ? <div className="flex flex-wrap items-center justify-between gap-5"><p><span className="text-ink block">{tierLabels[fresh.tier]}</span><span className="num text-ink2">{formatMoney(fresh.amount, fresh.currency)} for one year, plus tax where it applies</span></p><button className="btn btn-gold" onClick={() => router.push("/claim/create")}>Choose this second</button></div>
            : <div className="grid gap-4"><p className="h3">{fresh.status === "claimed" ? "This moment already has a story." : fresh.status === "pending" ? "Someone is reserving this second right now." : "This second is not available."}</p>{fresh.moment && <button className="link justify-self-start" onClick={() => setView(fresh.moment)}>View story</button>}<div><p className="lab mb-2">Nearby seconds that are open</p><div className="flex flex-wrap gap-2">{fresh.nearest.map((n) => <button key={n} className="chip num" onClick={() => pick(n)}>{formatSecond(n)}</button>)}</div></div></div>}
        </div>
        <div><p className="lab mb-3">Not sure yet?</p><div className="flex flex-wrap gap-2">
          <button className="chip" aria-pressed={hint === "birth"} onClick={() => suggest("birth")}>A time of birth</button><button className="chip" aria-pressed={hint === "lucky"} onClick={() => suggest("lucky")}>A lucky number</button><button className="chip" aria-pressed={hint === "memory"} onClick={() => suggest("memory")}>A special memory</button>
          <button className="chip" onClick={() => { setHint(null); let s = 0; for (let i = 0; i < 400; i++) { s = Math.floor(Math.random() * SECONDS_PER_DAY); if (free(s)) break; } pick(s); }}>A random second</button>
          <button className="chip" onClick={() => { setHint(null); let s = wrapSecond(Math.ceil(nowSecond()) + 120); for (let i = 0; i < SECONDS_PER_DAY && !free(s); i++) s = wrapSecond(s + 1); pick(s); }}>The next open second</button></div>
          {hint && <div className="fade mt-4 text-ink2 text-[15px]">{hint === "lucky" ? <form className="flex max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); useLucky(); }}><input className="input num" inputMode="numeric" aria-label="Lucky number, 0 to 86,399" placeholder="7 becomes 07:07:07" value={lucky} onChange={(e) => setLucky(e.target.value)} /><button className="btn btn-line">Use it</button></form> : <p>{hint === "birth" ? "Enter the time on the birth certificate and the timezone of the place. We convert it to UTC." : "Photographs keep the exact second they were taken. Look at the details of the picture you have in mind."}</p>}</div>}</div>
        {special.length > 0 && <div><p className="lab mb-3">Special times that are open now</p><div className="flex flex-wrap gap-2">{special.map((s) => <button key={s} className="chip num" aria-pressed={s === second} onClick={() => { setZone("UTC"); pick(s); }}>{formatSecond(s)}</button>)}</div></div>}
      </div>
      <ClockStage ref={ex.handle} window={ex.win} selected={second} className="cclock"><Breadcrumbs ex={ex} className="mb-4" /><ExplorerDial ex={ex}><div className="clock-face"><StaticDigits second={second} /><div className="face-sub">UTC</div></div></ExplorerDial></ClockStage></div>
      <StoryViewer items={view ? [view] : []} index={view ? 0 : null} onIndex={() => {}} onClose={() => setView(null)} />
    </div>
  );
}
