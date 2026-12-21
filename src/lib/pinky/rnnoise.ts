/**
 * On-device RNNoise WASM denoiser (`/vendor/rnnoise-0.2.1.wasm`) and voice-pitch detector
 * for Pinky's classroom microphone pipeline.
 */
import { PINKY_MODEL_CACHE } from "./prefs";

const RNNOISE_URL = "/vendor/rnnoise-0.2.1.wasm";
const FRAME_48K = 480; // 10 ms at 48 kHz

interface RnnoiseBindings {
  create(): number;
  destroy(statePtr: number): void;
  malloc(bytes: number): number;
  free(ptr: number): void;
  processFrame(statePtr: number, outPtr: number, inPtr: number): number;
  buffer(): ArrayBuffer;
}

let enginePromise: Promise<RnnoiseBindings | null> | null = null;

async function fetchRnnoiseWasm(): Promise<ArrayBuffer | null> {
  if (typeof window === "undefined" || !window.WebAssembly || typeof fetch !== "function") {
    return null;
  }
  let cache: Cache | null = null;
  try {
    cache = typeof caches !== "undefined" ? await caches.open(PINKY_MODEL_CACHE) : null;
  } catch {
    cache = null;
  }
  if (cache) {
    try {
      const hit = await cache.match(RNNOISE_URL);
      if (hit) {
        const buf = await hit.arrayBuffer();
        if (buf.byteLength > 50_000) return buf;
      }
    } catch {
      /* fetch fresh */
    }
  }
  const res = await fetch(RNNOISE_URL);
  if (!res.ok) return null;
  const buf = await res.arrayBuffer();
  if (buf.byteLength < 50_000) return null;
  if (cache) {
    try {
      await cache.put(
        RNNOISE_URL,
        new Response(buf.slice(0), { headers: { "content-type": "application/wasm" } }),
      );
    } catch {
      /* quota */
    }
  }
  return buf;
}

export function loadRnnoise(): Promise<RnnoiseBindings | null> {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    const wasmBytes = await fetchRnnoiseWasm();
    if (!wasmBytes) return null;
    let wasmMem: WebAssembly.Memory | null = null;
    const imports = {
      a: {
        a: (requestedBytes: number) => {
          if (!wasmMem) return 0;
          try {
            const delta = Math.max(
              0,
              Math.ceil(((requestedBytes >>> 0) - wasmMem.buffer.byteLength) / 65536),
            );
            if (delta > 0) wasmMem.grow(delta);
            return 1;
          } catch {
            return 0;
          }
        },
        b: (dst: number, src: number, count: number) => {
          if (!wasmMem) return;
          new Uint8Array(wasmMem.buffer).copyWithin(dst, src, src + count);
        },
      },
    };
    const { instance } = await WebAssembly.instantiate(wasmBytes, imports);
    const exp = instance.exports as Record<string, any>;
    wasmMem = exp.c as WebAssembly.Memory;
    if (typeof exp.d === "function") exp.d();
    return {
      create: () => Number(exp.f(0)),
      destroy: (st: number) => {
        exp.h(st);
      },
      malloc: (bytes: number) => Number(exp.g(bytes)),
      free: (ptr: number) => {
        exp.i(ptr);
      },
      processFrame: (st: number, outPtr: number, inPtr: number) => Number(exp.j(st, outPtr, inPtr)),
      buffer: () => wasmMem!.buffer,
    };
  })().catch(() => {
    enginePromise = null;
    return null;
  });
  return enginePromise;
}

/** Upsample 16 kHz mono to 48 kHz mono via linear interpolation (exact 1:3 ratio). */
function upsample16kTo48k(samples16k: Float32Array): Float32Array {
  const n = samples16k.length;
  if (n === 0) return new Float32Array(0);
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = samples16k[i];
    const b = i + 1 < n ? samples16k[i + 1] : a;
    const base = i * 3;
    out[base] = a;
    out[base + 1] = a + (b - a) * (1 / 3);
    out[base + 2] = a + (b - a) * (2 / 3);
  }
  return out;
}

/** Downsample 48 kHz mono back to 16 kHz mono with 3-tap box anti-aliasing. */
function downsample48kTo16k(samples48k: Float32Array, targetLen: number): Float32Array {
  const out = new Float32Array(targetLen);
  for (let i = 0; i < targetLen; i++) {
    const base = i * 3;
    if (base + 2 < samples48k.length) {
      out[i] = (samples48k[base] + samples48k[base + 1] + samples48k[base + 2]) / 3;
    } else if (base < samples48k.length) {
      out[i] = samples48k[base];
    }
  }
  return out;
}

/**
 * Cleans a 16 kHz mono command buffer with RNNoise, blending gently so consonants
 * and Vietnamese tones stay crisp while classroom fan/chatter noise is suppressed.
 */
export async function denoise16kBuffer(samples16k: Float32Array): Promise<Float32Array> {
  if (samples16k.length < 1600) return samples16k;
  const bindings = await loadRnnoise();
  if (!bindings) return samples16k;

  let statePtr = 0;
  let framePtr = 0;
  try {
    statePtr = bindings.create();
    framePtr = bindings.malloc(FRAME_48K * 4);
    if (!statePtr || !framePtr) return samples16k;

    const up = upsample16kTo48k(samples16k);
    const cleaned48k = new Float32Array(up.length);
    let mix = 1;

    for (let offset = 0; offset + FRAME_48K <= up.length; offset += FRAME_48K) {
      let heapView = new Float32Array(bindings.buffer(), framePtr, FRAME_48K);
      let inEnergy = 1e-12;
      for (let j = 0; j < FRAME_48K; j++) {
        const s = up[offset + j];
        inEnergy += s * s;
        heapView[j] = s * 32768;
      }
      bindings.processFrame(statePtr, framePtr, framePtr);
      heapView = new Float32Array(bindings.buffer(), framePtr, FRAME_48K);
      let outEnergy = 1e-12;
      for (let j = 0; j < FRAME_48K; j++) {
        const v = heapView[j] / 32768;
        cleaned48k[offset + j] = v;
        outEnergy += v * v;
      }
      // Preserve natural voice texture when SNR is already high; apply full suppression on noise frames
      const targetMix = Math.max(0.15, Math.min(1, (outEnergy / inEnergy - 0.18) / 0.62));
      const prevMix = mix;
      mix = targetMix < prevMix ? targetMix : prevMix + Math.min(0.16, targetMix - prevMix);
      for (let j = 0; j < FRAME_48K; j++) {
        const alpha = prevMix + ((mix - prevMix) * (j + 1)) / FRAME_48K;
        cleaned48k[offset + j] = cleaned48k[offset + j] * (1 - alpha * 0.25) + up[offset + j] * (alpha * 0.25);
      }
    }

    return downsample48kTo16k(cleaned48k, samples16k.length);
  } catch {
    return samples16k;
  } finally {
    try {
      if (framePtr) bindings.free(framePtr);
      if (statePtr) bindings.destroy(statePtr);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Checks whether a 16 kHz audio window contains pitched human speech (75–400 Hz)
 * as opposed to impulsive desk knocks, claps, or fan hum.
 */
export function hasHumanVoicePitch(samples16k: Float32Array): { voiced: boolean; rmsDb: number } {
  if (samples16k.length < 640) return { voiced: false, rmsDb: -100 };
  let sumSq = 0;
  for (let i = 0; i < samples16k.length; i++) {
    sumSq += samples16k[i] * samples16k[i];
  }
  const rms = Math.sqrt(sumSq / samples16k.length);
  const rmsDb = 20 * Math.log10(rms + 1e-10);
  if (rmsDb < -52) return { voiced: false, rmsDb };

  // Autocorrelation over 40..213 samples (75..400 Hz @ 16 kHz) on a 30 ms window near peak energy
  const win = 480;
  let bestStart = 0;
  let bestE = -1;
  for (let start = 0; start + win <= samples16k.length; start += 240) {
    let e = 0;
    for (let j = 0; j < win; j++) e += samples16k[start + j] * samples16k[start + j];
    if (e > bestE) {
      bestE = e;
      bestStart = start;
    }
  }
  if (bestE < 1e-7) return { voiced: false, rmsDb };

  let maxCorr = 0;
  for (let lag = 40; lag <= 213 && bestStart + lag + 240 <= samples16k.length; lag += 2) {
    let num = 0;
    let d0 = 0;
    let d1 = 0;
    for (let j = 0; j < 240; j++) {
      const a = samples16k[bestStart + j];
      const b = samples16k[bestStart + j + lag];
      num += a * b;
      d0 += a * a;
      d1 += b * b;
    }
    const corr = num / Math.sqrt((d0 + 1e-12) * (d1 + 1e-12));
    if (corr > maxCorr) maxCorr = corr;
  }
  return { voiced: maxCorr >= 0.32, rmsDb };
}
