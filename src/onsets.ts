// ASR times mark letters, not breath and held notes. The loudness of the recording tells when the voice really
// sets in and falls silent, so each verse is moved to the nearest such moment.
import type { Segment } from "./match.ts";
export const RATE = 50; // loudness values a second

export class Loudness {
  private values: number[] = []; private rest = new Float32Array(0); private step: number;
  constructor(sampleRate = 16000) { this.step = sampleRate / RATE; }
  push(pcm: Float32Array) {
    const all = new Float32Array(this.rest.length + pcm.length); all.set(this.rest); all.set(pcm, this.rest.length);
    let at = 0;
    for (; at + this.step <= all.length; at += this.step) { let e = 0; for (let i = at; i < at + this.step; i++) e += all[i] * all[i]; this.values.push(10 * Math.log10(e / this.step + 1e-9)); }
    this.rest = all.slice(at);
  }
  get db() { return this.values; }
}

/** Voice or not, for each value: judged against what is quiet and loud within ten seconds around it. */
export function voiced(db: number[]): Uint8Array {
  const out = new Uint8Array(db.length), block = RATE * 5, limits: number[] = [];
  for (let b = 0; b * block < db.length; b++) {
    const around = db.slice(Math.max(0, (b - 1) * block), (b + 2) * block).sort((x, y) => x - y);
    const low = around[Math.floor(around.length * 0.05)], high = around[Math.floor(around.length * 0.9)];
    limits.push(Math.max(high - 32, Math.min(low + 0.35 * (high - low), high - 12)));
  }
  for (let i = 0; i < db.length; i++) out[i] = +(db[i] > limits[Math.floor(i / block)]);
  return out;
}

export function snapToVoice(segments: Segment[], db: number[]): Segment[] {
  const v = voiced(db), GAP = 0.14 * RATE, total = db.length / RATE;
  const silentFor = (i: number, dir: 1 | -1) => { let n = 0; while (i >= 0 && i < v.length && !v[i] && n < GAP) { n++; i += dir; } return n >= GAP || i < 0 || i >= v.length; };
  const out = segments.map((s) => ({ ...s }));
  out.forEach((s, k) => {
    const floor = k ? segments[k - 1].end - 0.3 : 0;
    let i = Math.min(v.length - 1, Math.round((s.start + 0.12) * RATE));
    while (i < v.length - 1 && !v[i] && i < (s.start + 1) * RATE) i++;
    const reach = Math.max(0, Math.round(Math.max(floor, s.start - 2.5) * RATE));
    let at = i; while (at > reach && !silentFor(at - 1, -1)) at--;
    if (at > reach || k === 0) s.start = at / RATE; // otherwise the verses are joined without a breath
  });
  out.forEach((s, k) => {
    const limit = k + 1 < out.length ? out[k + 1].start : total;
    let i = Math.round(Math.min(s.end, limit) * RATE) - 2;
    while (i > s.start * RATE && !v[i]) i--;
    while (i < limit * RATE && i < v.length && !silentFor(i, 1)) i++;
    s.end = Math.max(s.start + 0.2, Math.min(limit, i / RATE + 0.1));
  });
  return out;
}
