/**
 * The phrase spotter (10 Dec 2026): hears "HEC add", "HEC give", "HEC yes"... in a stream of 16 kHz
 * sound, on the device, for ANY voice and with no set-up. It replaces the wake word that was matched
 * against five samples of one teacher's own "HEC" on one microphone (listener/dtw.ts).
 *
 * It is a very small speech recogniser (icefall's streaming Zipformer transducer trained for keyword
 * spotting on GigaSpeech, 3.3 M weights, Apache-2.0, from the sherpa-onnx project) whose search only
 * follows the phrases in the keyword graph. This file is a port of sherpa-onnx's
 * KeywordSpotterTransducerImpl and TransducerKeywordDecoder (Apache-2.0, Xiaomi Corp. 2023-2024) onto
 * onnxruntime-web, which the app already ships for the speaker model: the three ONNX files are run as
 * they are, and scripts/pgtest/voice-phrase-spotter.test.mjs checks the port against speech.
 *
 *   sound -> 80 log-mel numbers every 10 ms (fbankStream.ts)
 *         -> encoder, 45 frames at a time, 32 new (0.32 s) -> 8 output frames of 40 ms
 *         -> for each output frame: decoder + joiner over at most four hypotheses, the keyword graph
 *            adding its boost (contextGraph.ts); a hypothesis that finishes a phrase, with a pause
 *            after it and clear enough sounds, is a hit.
 *
 * Pure of the browser: onnxruntime is handed in. Imports only kws modules.
 */
import { ContextGraph, type ContextState } from "./contextGraph";
import { FbankStream, KWS_FBANK_DIM } from "./fbankStream";

/** The slice of onnxruntime-web used here. */
export interface KwsTensor {
  data: ArrayLike<number> | ArrayLike<bigint>;
  dims: readonly number[];
}
export interface KwsSession {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(feeds: Record<string, unknown>): Promise<Record<string, KwsTensor>>;
}
export interface KwsOrt {
  Tensor: new (type: "float32" | "int64", data: Float32Array | BigInt64Array, dims: number[]) => KwsTensor;
  InferenceSession: { create(model: Uint8Array, opts?: Record<string, unknown>): Promise<KwsSession> };
}

/** What the encoder file is (its own metadata; `voice-phrase-spotter.test.mjs` reads the file and compares). */
export const KWS_MODEL = {
  /** Feature frames the encoder reads at a time, and how many of them are new each time. */
  chunk: 45,
  shift: 32,
  /** Output frames are 40 ms: four feature frames. */
  subsampling: 4,
  encoderDims: [128, 128, 128, 128, 128, 128],
  queryHeadDims: [32, 32, 32, 32, 32, 32],
  valueHeadDims: [12, 12, 12, 12, 12, 12],
  numHeads: [4, 4, 4, 8, 4, 4],
  numEncoderLayers: [1, 1, 1, 1, 1, 1],
  cnnModuleKernels: [31, 31, 15, 15, 15, 31],
  leftContextLen: [64, 32, 16, 8, 16, 32],
  contextSize: 2,
  vocabSize: 500,
  joinerDim: 320,
} as const;

/** The search resets itself after this much speech-free time (as sherpa-onnx does). */
export const AUTO_RESET_SECONDS = 1.5;

export interface SpotterOptions {
  maxActivePaths?: number;
  /** A phrase counts once more than this many blank frames (40 ms each) follow it. */
  numTrailingBlanks?: number;
  /** Token id of <unk>, treated as blank. */
  unkId?: number;
}

export interface SpotterHit {
  phrase: string;
  tokens: number[];
  /** For each token, the output frame (40 ms steps since the last `reset`) it was heard on. */
  frames: number[];
  /** Mean acoustic probability of its tokens (0..1). */
  prob: number;
}

interface Hyp {
  ys: number[];
  frames: number[];
  probs: number[];
  logProb: number;
  state: ContextState;
  trailingBlanks: number;
}

const BLANKS = [-1, 0];
const logAdd = (a: number, b: number) => {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  return lo === -Infinity ? hi : hi + Math.log1p(Math.exp(lo - hi));
};

export async function createSessions(ort: KwsOrt, files: { encoder: Uint8Array; decoder: Uint8Array; joiner: Uint8Array }, sessionOptions: Record<string, unknown> = {}) {
  const opts = { executionProviders: ["wasm"], graphOptimizationLevel: "all", ...sessionOptions };
  // One after another: three wasm sessions compiled at once is the peak of memory on a phone.
  const encoder = await ort.InferenceSession.create(files.encoder, opts);
  const decoder = await ort.InferenceSession.create(files.decoder, opts);
  const joiner = await ort.InferenceSession.create(files.joiner, opts);
  return { encoder, decoder, joiner };
}

export class PhraseSpotter {
  private fb = new FbankStream();
  private processed = 0; // feature frames the encoder has moved past
  private outFrames = 0; // output frames decoded since reset()
  private states: KwsTensor[] = [];
  private hyps: Hyp[] = [];
  private decoderCache = new Map<string, Float32Array>();
  private readonly maxActive: number;
  private readonly trailing: number;
  private readonly unk: number;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly ort: KwsOrt,
    private readonly sessions: { encoder: KwsSession; decoder: KwsSession; joiner: KwsSession },
    private readonly graph: ContextGraph,
    opts: SpotterOptions = {},
  ) {
    this.maxActive = opts.maxActivePaths ?? 4;
    this.trailing = opts.numTrailingBlanks ?? 1;
    this.unk = opts.unkId ?? -1;
    this.softReset();
  }

  /** Samples heard since the last reset() that the encoder has not moved past yet do not count: frames are 10 ms. */
  get featureFrames(): number {
    return this.fb.frames;
  }

  /** Everything forgotten: a new stream starts at frame 0 (the engine calls it after a silence). */
  reset(): void {
    this.queue = this.queue.then(() => {
      this.fb.reset();
      this.processed = 0;
      this.outFrames = 0;
      this.softReset();
    }, () => undefined);
  }

  /** Feed 16 kHz mono samples in [-1, 1]. Calls are run one after another, in order. */
  accept(samples: Float32Array): Promise<SpotterHit[]> {
    const run = this.queue.then(() => this.step(samples));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private softReset(): void {
    this.hyps = [{ ys: BLANKS.slice(), frames: [], probs: [], logProb: 0, state: this.graph.root, trailingBlanks: 0 }];
    this.states = this.initStates();
  }

  private initStates(): KwsTensor[] {
    const M = KWS_MODEL, T = this.ort.Tensor;
    const zeros = (dims: number[]) => new T("float32", new Float32Array(dims.reduce((a, b) => a * b, 1)), dims);
    const out: KwsTensor[] = [];
    for (let i = 0; i < M.encoderDims.length; i++) {
      const keyDim = M.queryHeadDims[i] * M.numHeads[i];
      const valueDim = M.valueHeadDims[i] * M.numHeads[i];
      const nonlin = (3 * M.encoderDims[i]) / 4;
      for (let j = 0; j < M.numEncoderLayers[i]; j++) {
        out.push(zeros([M.leftContextLen[i], 1, keyDim]));
        out.push(zeros([1, 1, M.leftContextLen[i], nonlin]));
        out.push(zeros([M.leftContextLen[i], 1, valueDim]));
        out.push(zeros([M.leftContextLen[i], 1, valueDim]));
        out.push(zeros([1, M.encoderDims[i], Math.floor(M.cnnModuleKernels[i] / 2)]));
        out.push(zeros([1, M.encoderDims[i], Math.floor(M.cnnModuleKernels[i] / 2)]));
      }
    }
    const embedDim = Math.floor((Math.floor((KWS_FBANK_DIM - 1) / 2) - 1) / 2);
    out.push(zeros([1, 128, 3, embedDim]));
    out.push(new T("int64", new BigInt64Array(1), [1]));
    return out;
  }

  private async step(samples: Float32Array): Promise<SpotterHit[]> {
    const hits: SpotterHit[] = [];
    this.fb.accept(samples);
    const M = KWS_MODEL;
    while (this.processed + M.chunk < this.fb.frames) {
      // No speech for a while: forget the encoder's memory and the search (features run on).
      const best = this.best();
      if (best.trailingBlanks * M.subsampling * 0.01 > AUTO_RESET_SECONDS) this.softReset();
      const x = new Float32Array(M.chunk * KWS_FBANK_DIM);
      for (let f = 0; f < M.chunk; f++) x.set(this.fb.row(this.processed + f)!, f * KWS_FBANK_DIM);
      this.processed += M.shift;
      this.fb.drop(this.processed);
      const enc = this.sessions.encoder;
      const feeds: Record<string, unknown> = { [enc.inputNames[0]]: new this.ort.Tensor("float32", x, [1, M.chunk, KWS_FBANK_DIM]) };
      for (let i = 1; i < enc.inputNames.length; i++) feeds[enc.inputNames[i]] = this.states[i - 1];
      const out = await enc.run(feeds);
      for (let i = 1; i < enc.outputNames.length; i++) this.states[i - 1] = out[enc.outputNames[i]];
      const eo = out[enc.outputNames[0]];
      const n = eo.dims[1];
      const data = eo.data as Float32Array;
      let heard = false;
      for (let t = 0; t < n; t++) {
        const hit = await this.decodeFrame(data.subarray(t * M.joinerDim, (t + 1) * M.joinerDim), this.outFrames + t);
        if (hit) { hits.push(hit); heard = true; }
      }
      this.outFrames += n;
      // Heard: the encoder's memory starts again too (as the callers of sherpa-onnx do after a keyword).
      if (heard) this.softReset();
    }
    return hits;
  }

  private best(): Hyp {
    let b = this.hyps[0];
    for (const h of this.hyps) if (h.logProb > b.logProb) b = h;
    return b;
  }

  private async decoderOut(prev: Hyp[]): Promise<Float32Array> {
    const M = KWS_MODEL;
    const all = new Float32Array(prev.length * M.joinerDim);
    const need: number[] = [];
    const keys = prev.map((h) => `${h.ys[h.ys.length - 2]},${h.ys[h.ys.length - 1]}`);
    keys.forEach((k, i) => {
      const hit = this.decoderCache.get(k);
      if (hit) all.set(hit, i * M.joinerDim);
      else need.push(i);
    });
    if (need.length) {
      const y = new BigInt64Array(need.length * M.contextSize);
      need.forEach((i, r) => {
        const ys = prev[i].ys;
        for (let c = 0; c < M.contextSize; c++) y[r * M.contextSize + c] = BigInt(ys[ys.length - M.contextSize + c]);
      });
      const dec = this.sessions.decoder;
      const out = await dec.run({ [dec.inputNames[0]]: new this.ort.Tensor("int64", y, [need.length, M.contextSize]) });
      const d = out[dec.outputNames[0]].data as Float32Array;
      if (this.decoderCache.size > 4000) this.decoderCache.clear();
      need.forEach((i, r) => {
        const row = Float32Array.from(d.subarray(r * M.joinerDim, (r + 1) * M.joinerDim));
        this.decoderCache.set(keys[i], row);
        all.set(row, i * M.joinerDim);
      });
    }
    return all;
  }

  private async decodeFrame(encFrame: Float32Array, frame: number): Promise<SpotterHit | null> {
    const M = KWS_MODEL, V = M.vocabSize;
    const prev = this.hyps;
    const n = prev.length;
    const dOut = await this.decoderOut(prev);
    const eRep = new Float32Array(n * M.joinerDim);
    for (let i = 0; i < n; i++) eRep.set(encFrame, i * M.joinerDim);
    const j = this.sessions.joiner;
    const out = await j.run({
      [j.inputNames[0]]: new this.ort.Tensor("float32", eRep, [n, M.joinerDim]),
      [j.inputNames[1]]: new this.ort.Tensor("float32", dOut, [n, M.joinerDim]),
    });
    const logit = out[j.outputNames[0]].data as Float32Array;
    // log-softmax per hypothesis (the acoustic log-probabilities), then the hypothesis' own score on top
    const ac = new Float64Array(n * V);
    const total = new Float64Array(n * V);
    for (let i = 0; i < n; i++) {
      let max = -Infinity;
      for (let k = 0; k < V; k++) if (logit[i * V + k] > max) max = logit[i * V + k];
      let sum = 0;
      for (let k = 0; k < V; k++) sum += Math.exp(logit[i * V + k] - max);
      const lse = max + Math.log(sum);
      for (let k = 0; k < V; k++) {
        const v = logit[i * V + k] - lse;
        ac[i * V + k] = v;
        total[i * V + k] = v + prev[i].logProb;
      }
    }
    // the best few of all continuations
    const top: number[] = [];
    for (let k = 0; k < total.length; k++) {
      if (top.length < this.maxActive) {
        top.push(k);
        if (top.length === this.maxActive) top.sort((a, b) => total[b] - total[a]);
      } else if (total[k] > total[top[top.length - 1]]) {
        let p = top.length - 1;
        while (p > 0 && total[top[p - 1]] < total[k]) { top[p] = top[p - 1]; p--; }
        top[p] = k;
      }
    }
    if (top.length < this.maxActive) top.sort((a, b) => total[b] - total[a]);
    const next = new Map<string, Hyp>();
    for (const k of top) {
      const hi = Math.floor(k / V), token = k % V;
      const from = prev[hi];
      const h: Hyp = { ys: from.ys.slice(), frames: from.frames.slice(), probs: from.probs.slice(), logProb: 0, state: from.state, trailingBlanks: from.trailingBlanks };
      let contextScore = 0;
      if (token !== 0 && token !== this.unk) {
        h.ys.push(token);
        h.frames.push(frame);
        h.probs.push(Math.exp(ac[k]));
        h.trailingBlanks = 0;
        const r = this.graph.forwardOneStep(from.state, token);
        contextScore = r.score;
        h.state = r.state;
        // Off every phrase: start matching from the root again and forget the history.
        if (h.state.token === -1) { h.ys = BLANKS.slice(); h.frames = []; h.probs = []; }
      } else h.trailingBlanks++;
      h.logProb = total[k] + contextScore;
      const key = h.ys.join("-");
      const same = next.get(key);
      if (same) same.logProb = logAdd(same.logProb, h.logProb);
      else next.set(key, h);
    }
    this.hyps = [...next.values()];
    const best = this.best();
    const end = this.graph.matched(best.state);
    if (end && best.probs.length >= end.level) {
      let p = 0;
      for (let i = 0; i < end.level; i++) p += best.probs[best.probs.length - end.level + i];
      p /= end.level;
      if (best.trailingBlanks > this.trailing && p >= end.acThreshold) {
        const hit: SpotterHit = {
          phrase: end.phrase,
          tokens: best.ys.slice(best.ys.length - end.level),
          frames: best.frames.slice(best.frames.length - end.level),
          prob: p,
        };
        // Heard: the search starts again from the root.
        this.hyps = [{ ys: BLANKS.slice(), frames: [], probs: [], logProb: 0, state: this.graph.root, trailingBlanks: 0 }];
        return hit;
      }
    }
    return null;
  }
}
