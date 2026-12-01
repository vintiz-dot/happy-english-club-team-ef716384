/**
 * Streaming windowed-sinc resampler (Blackman-Harris window, 24 taps each side
 * at the lower rate). The sinc is low-passed at 0.475 x the OUTPUT rate when
 * down-sampling, so nothing above 7.6 kHz folds back into the 16 kHz signal.
 *
 * Always on (1 Dec 2026): the weights are worked out ONCE. Rates are whole
 * numbers, so the output positions fall on a fixed set of fractions of an
 * input sample: 48 kHz -> 16 kHz is exactly 3:1 (one kernel), 44.1 kHz is
 * 441:160 (160 kernels), 24 kHz is 3:2 (two). The table holds one kernel per
 * fraction and each output sample is a plain dot product; the old code took a
 * sine and three cosines per tap, millions a second on the main thread, all
 * day. A rate with too many fractions (or not a whole number) falls back to
 * working each weight out, as before.
 * Pure, no imports.
 */
export const TARGET_RATE = 16000;
const HALF = 24;
/** At most this many kernels in the table (44.1k: 160, 22.05k: 320). */
const MAX_PHASES = 4096;

function bh(x: number): number {
  // Blackman-Harris over x in [-1, 1]
  if (x <= -1 || x >= 1) return 0;
  const t = (x + 1) * Math.PI;
  return 0.35875 - 0.48829 * Math.cos(t) + 0.14128 * Math.cos(2 * t) - 0.01168 * Math.cos(3 * t);
}

function gcd(a: number, b: number): number {
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

/** The weight of an input sample at distance d (in input samples) from the output position. */
function weight(d: number, fc: number, half: number): number {
  const arg = 2 * Math.PI * fc * d;
  const s = d === 0 ? 1 : Math.sin(arg) / arg;
  return s * bh(d / half) * 2 * fc;
}

export class Resampler {
  private readonly step: number; // input samples per output sample
  private readonly fc: number; // cutoff relative to the input rate (0..0.5)
  private readonly half: number; // taps each side, in input samples
  private carry = new Float32Array(0);
  private pos = 0; // fallback: position of the next output, in carry coordinates
  // Table mode: step = P / Q exactly; positions are counted in 1/Q of an input sample.
  private readonly P: number = 0;
  private readonly Q: number = 0;
  private posNum = 0;
  private readonly table: Float64Array | null = null;
  private readonly taps: number = 0;

  constructor(readonly fromRate: number, readonly toRate: number = TARGET_RATE) {
    this.step = fromRate / toRate;
    const lowest = Math.min(fromRate, toRate);
    this.fc = (0.475 * lowest) / fromRate;
    this.half = this.step > 1 ? Math.ceil(HALF * this.step) : HALF;
    if (Number.isInteger(fromRate) && Number.isInteger(toRate) && fromRate > 0 && toRate > 0 && fromRate !== toRate) {
      const g = gcd(fromRate, toRate);
      const P = fromRate / g;
      const Q = toRate / g;
      if (Q <= MAX_PHASES) {
        const taps = 2 * this.half;
        const table = new Float64Array(Q * taps);
        for (let ph = 0; ph < Q; ph++) {
          const f = ph / Q; // the output sits this far past input sample c
          for (let j = 0; j < taps; j++) {
            const d = j - this.half + 1 - f; // input sample c - half + 1 + j, measured from the output
            table[ph * taps + j] = weight(d, this.fc, this.half);
          }
        }
        this.P = P;
        this.Q = Q;
        this.taps = taps;
        this.table = table;
      }
    }
  }

  /** True when the precomputed kernels are used (tests and diagnostics). */
  get usesTable(): boolean {
    return !!this.table;
  }

  process(chunk: Float32Array): Float32Array {
    if (this.fromRate === this.toRate) return chunk;
    const buf = new Float32Array(this.carry.length + chunk.length);
    buf.set(this.carry, 0);
    buf.set(chunk, this.carry.length);
    return this.table ? this.processTable(buf) : this.processDirect(buf);
  }

  private processTable(buf: Float32Array): Float32Array {
    const { half, P, Q, taps } = this;
    const table = this.table as Float64Array;
    const n = buf.length;
    let posNum = this.posNum;
    // An output is made while pos + half < n, that is posNum < (n - half) * Q.
    const room = (n - half) * Q - posNum;
    const count = room > 0 ? Math.floor((room + P - 1) / P) : 0;
    const out = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      const c = Math.floor(posNum / Q);
      const base = (posNum - c * Q) * taps;
      const i0 = c - half + 1;
      let acc = 0;
      for (let j = i0 >= 0 ? 0 : -i0; j < taps; j++) acc += buf[i0 + j] * table[base + j];
      out[k] = acc;
      posNum += P;
    }
    const keepFrom = Math.max(0, Math.floor(posNum / Q) - half);
    this.carry = buf.slice(keepFrom);
    this.posNum = posNum - keepFrom * Q;
    return out;
  }

  private processDirect(buf: Float32Array): Float32Array {
    const out: number[] = [];
    const { half, fc, step } = this;
    const n = buf.length;
    let pos = this.pos;
    while (pos + half < n) {
      const c = Math.floor(pos);
      let acc = 0;
      for (let i = c - half + 1; i <= c + half; i++) {
        if (i < 0) continue;
        acc += buf[i] * weight(i - pos, fc, half);
      }
      out.push(acc);
      pos += step;
    }
    const keepFrom = Math.max(0, Math.floor(pos) - half);
    this.carry = buf.slice(keepFrom);
    this.pos = pos - keepFrom;
    return Float32Array.from(out);
  }
}

/** One-shot helper. */
export function resampleTo16k(input: Float32Array, fromRate: number): Float32Array {
  if (fromRate === TARGET_RATE) return input;
  return new Resampler(fromRate, TARGET_RATE).process(input);
}
