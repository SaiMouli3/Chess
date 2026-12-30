"use client";
import { soundPref } from "./prefs";
/** Original procedural sound. Nothing is created until the visitor turns sound on. */
let ctx: AudioContext | null = null, master: GainNode | null = null, room: { stop(): void } | null = null;
function ready(): AudioContext | null {
  if (soundPref.get() !== "on" || document.hidden) return null;
  if (!ctx) { ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0.13; master.connect(ctx.destination);
    document.addEventListener("visibilitychange", () => (document.hidden ? ctx?.suspend() : soundPref.get() === "on" && ctx?.resume())); }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
function tone(c: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = "sine") {
  const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(g).connect(master!); o.start(at); o.stop(at + dur + 0.02);
}
function noise(c: AudioContext, at: number, dur: number, freq: number, q: number, gain: number) {
  const n = Math.ceil(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(master!); s.start(at);
}
export const sound = {
  tick() { const c = ready(); if (c) noise(c, c.currentTime, 0.014, 2600, 3, 0.5); },
  select() { const c = ready(); if (!c) return; const t = c.currentTime; noise(c, t, 0.016, 2200, 2, 0.6); tone(c, 1960, t, 0.22, 0.16); tone(c, 5410, t, 0.09, 0.05); },
  zoom() { const c = ready(); if (c) for (let i = 0; i < 7; i++) noise(c, c.currentTime + 0.1 + i * 0.09 + i * i * 0.004, 0.012, 1700 + i * 90, 4, 0.34 - i * 0.03); },
  seal() { const c = ready(); if (!c) return; const t = c.currentTime; [1, 2.76, 5.4, 8.93].forEach((p, i) => tone(c, 146.8 * p, t, 3.6 / (i + 1), 0.5 / (i + 1.4))); tone(c, 73.4, t, 2.6, 0.5); },
  setRoom(on: boolean) {
    if (!on) { room?.stop(); room = null; return; }
    const c = ready(); if (!c || room) return;
    const g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 180; g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.28, c.currentTime + 4);
    const os = [55, 82.5, 110.3].map((x) => { const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = x; o.connect(f); o.start(); return o; }); f.connect(g).connect(master!);
    room = { stop() { g.gain.linearRampToValueAtTime(0, c.currentTime + 0.6); os.forEach((o) => o.stop(c.currentTime + 0.7)); } };
  },
};
export function toggleSound() { const on = soundPref.get() !== "on"; soundPref.set(on ? "on" : "off"); if (on) { sound.select(); sound.setRoom(true); } else { sound.setRoom(false); void ctx?.suspend(); } }
