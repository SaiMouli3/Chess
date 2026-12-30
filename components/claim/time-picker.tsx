"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/dialog";
import { sound } from "@/lib/client/sound";
import { fromSecond, pad, parseTime, toSecond, wrapSecond } from "@/lib/time";

export function TimePicker({ value, onChange, label }: { value: number; onChange: (s: number) => void; label: string }) {
  const p = fromSecond(value), v = [p.h, p.m, p.s], max = [24, 60, 60], unit = [3600, 60, 1], names = ["Hours", "Minutes", "Seconds"], refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, n: number) => { const x = [...v]; x[i] = ((n % max[i]) + max[i]) % max[i]; onChange(toSecond(x[0], x[1], x[2])); };
  return (
    <div role="group" aria-label={label} className="tp num" onPaste={(e) => { const s = parseTime(e.clipboardData.getData("text")); if (s !== null) { e.preventDefault(); onChange(s); } }}>
      {v.map((n, i) => <div key={i} className="contents">{i > 0 && <span className="tp-sep" aria-hidden="true">:</span>}<Col refEl={(el) => { refs.current[i] = el; }} name={names[i]} value={n} max={max[i]} onSet={(x) => set(i, x)} onStep={(d) => { onChange(wrapSecond(value + d * unit[i])); sound.tick(); }} onDone={() => refs.current[i + 1]?.select()} /></div>)}
    </div>
  );
}
function Col({ name, value, max, onSet, onStep, onDone, refEl }: { name: string; value: number; max: number; onSet: (n: number) => void; onStep: (d: number) => void; onDone: () => void; refEl: (el: HTMLInputElement | null) => void }) {
  const [text, setText] = useState<string | null>(null), box = useRef<HTMLDivElement>(null), prev = useRef(value), step = useRef(onStep); step.current = onStep;
  useEffect(() => { const el = box.current!, from = prev.current; prev.current = value; if (from === value || text !== null) return; const up = (value - from + max) % max <= max / 2; delete el.dataset.roll; void el.offsetWidth; el.dataset.roll = up ? "up" : "down"; }, [value, max, text]);
  // Wheel and drag need non-passive listeners to keep the page still.
  useEffect(() => {
    const el = box.current!; let acc = 0, y: number | null = null;
    const wheel = (e: WheelEvent) => { e.preventDefault(); acc += e.deltaY; while (Math.abs(acc) >= 40) { step.current(acc > 0 ? 1 : -1); acc -= Math.sign(acc) * 40; } };
    const down = (e: PointerEvent) => { if (e.pointerType !== "mouse") y = e.clientY; }, move = (e: PointerEvent) => { if (y === null) return; while (Math.abs(e.clientY - y) >= 22) { const d = e.clientY < y ? 1 : -1; step.current(d); y -= d * 22; } }, up = () => { y = null; };
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("pointerdown", down); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
  }, []);
  return (
    <div className="tp-col"><button type="button" className="ib" onClick={() => onStep(1)} aria-label={`Increase ${name.toLowerCase()}`}><Icon name="up" /></button>
      <div className="tp-win" ref={box}><input ref={refEl} aria-label={name} inputMode="numeric" autoComplete="off" role="spinbutton" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max - 1} aria-valuetext={pad(value)} value={text ?? pad(value)} onFocus={(e) => e.target.select()} onBlur={() => setText(null)}
        onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(-2); setText(d); if (d && +d < max) { onSet(+d); if (d.length === 2 || +d * 10 >= max) { setText(null); onDone(); } } }}
        onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); onStep(1); } if (e.key === "ArrowDown") { e.preventDefault(); onStep(-1); } if (e.key === "PageUp") { e.preventDefault(); onStep(10); } if (e.key === "PageDown") { e.preventDefault(); onStep(-10); } }} /></div>
      <button type="button" className="ib" onClick={() => onStep(-1)} aria-label={`Decrease ${name.toLowerCase()}`}><Icon name="down" /></button></div>
  );
}
