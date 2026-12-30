import { SECONDS_PER_DAY } from "./time";
export const BITSET_BYTES = SECONDS_PER_DAY / 8; // 10,800

export class Bitset {
  readonly bytes: Uint8Array;
  constructor(bytes?: Uint8Array) {
    if (bytes && bytes.length !== BITSET_BYTES) throw new RangeError("Bitset must be 10,800 bytes");
    this.bytes = bytes ?? new Uint8Array(BITSET_BYTES);
  }
  has(i: number) { return (this.bytes[i >> 3] & (1 << (i & 7))) !== 0; }
  set(i: number, on = true) { if (on) this.bytes[i >> 3] |= 1 << (i & 7); else this.bytes[i >> 3] &= ~(1 << (i & 7)); }
  /** Exact number of set bits in [from, to). */
  count(from = 0, to = SECONDS_PER_DAY) { let n = 0; for (let i = from; i < to; i++) if (this.has(i)) n++; return n; }
  indices(from = 0, to = SECONDS_PER_DAY) { const out: number[] = []; for (let i = from; i < to; i++) if (this.has(i)) out.push(i); return out; }
}

/** Wire format: [u32 version LE][claimed bitset][pending bitset] = 21,604 bytes before compression. */
export function encodeAvailability(version: number, claimed: Bitset, pending: Bitset): Uint8Array {
  const out = new Uint8Array(4 + BITSET_BYTES * 2);
  new DataView(out.buffer).setUint32(0, version >>> 0, true);
  out.set(claimed.bytes, 4); out.set(pending.bytes, 4 + BITSET_BYTES);
  return out;
}
export function decodeAvailability(buf: ArrayBuffer) {
  if (buf.byteLength !== 4 + BITSET_BYTES * 2) throw new Error("Unexpected availability payload");
  return {
    version: new DataView(buf).getUint32(0, true),
    claimed: new Bitset(new Uint8Array(buf, 4, BITSET_BYTES)),
    pending: new Bitset(new Uint8Array(buf, 4 + BITSET_BYTES, BITSET_BYTES)),
  };
}
/** Closest free seconds to `from`, searching outward in both directions around midnight. */
export function nearestFree(from: number, taken: (i: number) => boolean, count = 6): number[] {
  const out: number[] = [];
  for (let d = 1; d <= SECONDS_PER_DAY / 2 && out.length < count; d++)
    for (const n of [(from + d) % SECONDS_PER_DAY, (from - d + SECONDS_PER_DAY) % SECONDS_PER_DAY])
      if (!taken(n) && out.length < count && !out.includes(n)) out.push(n);
  return out;
}
