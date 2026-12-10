/**
 * Streaming Kaldi log-mel filterbank for the phrase spotter (10 Dec 2026), as sherpa-onnx computes it
 * for the icefall KWS model: 16 kHz, 25 ms povey window, 10 ms shift, 80 mel bins between 20 Hz and
 * 7600 Hz, DC removed, pre-emphasis 0.97, no dither, samples as they are (in [-1, 1], NOT x 32768),
 * 512-point FFT, natural log, and `snip_edges = false`: frame f is centred on sample f*160 + 80 and the
 * very start of the stream is mirrored. (../listener/fbank.ts is the speaker model's recipe: other edges,
 * other scale, other top frequency.)
 *
 * Pure: imports only ../listener/dsp.
 */
import { fft } from "../listener/dsp";

export const KWS_FBANK_DIM = 80;
const FRAME = 400, SHIFT = 160, NFFT = 512, PREEMPH = 0.97, LOW = 20, HIGH = 7600, EPS = 1.1920929e-7;
/** Frame f starts at sample f*SHIFT - LEAD (its centre less half a window). */
const LEAD = FRAME / 2 - SHIFT / 2;

const mel = (f: number) => 1127 * Math.log(1 + f / 700);

let bank: { start: Int32Array; weights: Float64Array[] } | null = null;
let win: Float64Array | null = null;

function setup() {
  if (bank && win) return;
  win = new Float64Array(FRAME);
  for (let i = 0; i < FRAME; i++) win[i] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)), 0.85);
  const lowM = mel(LOW), highM = mel(HIGH);
  const delta = (highM - lowM) / (KWS_FBANK_DIM + 1);
  const binW = 16000 / NFFT;
  const start = new Int32Array(KWS_FBANK_DIM);
  const weights: Float64Array[] = [];
  for (let b = 0; b < KWS_FBANK_DIM; b++) {
    const left = lowM + b * delta, centre = lowM + (b + 1) * delta, right = lowM + (b + 2) * delta;
    let first = -1;
    const w: number[] = [];
    for (let k = 0; k < NFFT / 2; k++) {
      const m = mel(binW * k);
      let v = 0;
      if (m > left && m <= centre) v = (m - left) / (centre - left);
      else if (m > centre && m < right) v = (right - m) / (right - centre);
      if (v > 0 && first < 0) first = k;
      if (first >= 0) w.push(v);
    }
    start[b] = Math.max(first, 0);
    weights.push(Float64Array.from(w));
  }
  bank = { start, weights };
}

/**
 * Feed samples as they come; `frames` grows by one row of 80 numbers for every 10 ms. Frames already
 * read can be dropped with `drop(n)` so a lesson-long stream holds a second or two.
 */
export class FbankStream {
  private buf = new Float32Array(16000);
  private len = 0; // samples held in buf
  private base = 0; // stream index of buf[0]
  private total = 0; // samples fed
  private made = 0; // frames made
  private rows: Float32Array[] = [];
  private rowBase = 0; // frame index of rows[0]
  private re = new Float64Array(NFFT);
  private im = new Float64Array(NFFT);
  private x = new Float64Array(FRAME);

  constructor() {
    setup();
  }

  /** Frames made so far (since the start or the last reset). */
  get frames(): number {
    return this.made;
  }

  reset(): void {
    this.len = 0; this.base = 0; this.total = 0; this.made = 0; this.rows = []; this.rowBase = 0;
  }

  accept(samples: Float32Array): void {
    if (!samples.length) return;
    if (this.len + samples.length > this.buf.length) {
      const bigger = new Float32Array(Math.max(this.buf.length * 2, this.len + samples.length));
      bigger.set(this.buf.subarray(0, this.len));
      this.buf = bigger;
    }
    this.buf.set(samples, this.len);
    this.len += samples.length;
    this.total += samples.length;
    // Frame f needs samples up to f*SHIFT - LEAD + FRAME (exclusive).
    while (this.made * SHIFT - LEAD + FRAME <= this.total) this.make(this.made++);
    // Keep only what the next frame still reads.
    const keepFrom = Math.max(0, this.made * SHIFT - LEAD);
    const cut = keepFrom - this.base;
    if (cut > 8000) {
      this.buf.copyWithin(0, cut, this.len);
      this.len -= cut;
      this.base += cut;
    }
  }

  /** Row of frame f (80 numbers), or null when it was dropped or is not made yet. */
  row(f: number): Float32Array | null {
    return this.rows[f - this.rowBase] ?? null;
  }

  /** Forget the frames before f. */
  drop(f: number): void {
    const n = Math.min(this.rows.length, Math.max(0, f - this.rowBase));
    if (n > 0) { this.rows.splice(0, n); this.rowBase += n; }
  }

  private make(f: number): void {
    const x = this.x, re = this.re, im = this.im;
    const first = f * SHIFT - LEAD;
    let mean = 0;
    for (let i = 0; i < FRAME; i++) {
      let s = first + i;
      if (s < 0) s = -s - 1; // the start of the stream is mirrored (Kaldi, snip_edges = false)
      const v = this.buf[s - this.base] ?? 0;
      x[i] = v; mean += v;
    }
    mean /= FRAME;
    for (let i = 0; i < FRAME; i++) x[i] -= mean;
    for (let i = FRAME - 1; i > 0; i--) x[i] -= PREEMPH * x[i - 1];
    x[0] -= PREEMPH * x[0];
    re.fill(0); im.fill(0);
    for (let i = 0; i < FRAME; i++) re[i] = x[i] * win![i];
    fft(re, im);
    const out = new Float32Array(KWS_FBANK_DIM);
    const { start, weights } = bank!;
    for (let b = 0; b < KWS_FBANK_DIM; b++) {
      const w = weights[b], s0 = start[b];
      let e = 0;
      for (let k = 0; k < w.length; k++) { const j = s0 + k; e += w[k] * (re[j] * re[j] + im[j] * im[j]); }
      out[b] = Math.log(Math.max(e, EPS));
    }
    this.rows.push(out);
  }
}
