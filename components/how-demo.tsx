"use client";
import { useRef, useState } from "react";
import { ClockSlot, ClockStage, type ClockHandle } from "@/components/clock/stage";
import { StaticDigits } from "@/components/clock/digits";
import { formatSecond, toSecond } from "@/lib/time";
const demo = [[toSecond(4, 32, 17), "The moment she was born."], [toSecond(11, 11, 11), "For the person who changed my life."], [toSecond(18, 45, 12), "Mum, this one is yours."]] as const;
/** Clearly an illustration: nothing here is presented as a real reservation. */
export function HowDemo() {
  const [i, set] = useState(1), clock = useRef<ClockHandle>(null);
  return <ClockStage ref={clock} selected={demo[i][0]} className="how"><ClockSlot><div className="clock-face"><StaticDigits second={demo[i][0]} /><div className="face-sub">UTC</div><p key={i} className="serif fade text-xl leading-tight mt-3 max-w-[11em] h-0">{demo[i][1]}</p></div></ClockSlot><p className="lab mt-7 mb-3 text-center">Try an example</p><div className="flex justify-center flex-wrap gap-2">{demo.map(([s], k) => <button key={s} className="chip num" aria-pressed={k === i} onClick={() => { set(k); clock.current?.pulse(s); }}>{formatSecond(s)}</button>)}</div></ClockStage>;
}
