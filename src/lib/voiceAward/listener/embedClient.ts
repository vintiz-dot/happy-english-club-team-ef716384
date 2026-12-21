/**
 * Main-thread side of the speaker model: downloads the ONNX file once (kept in
 * Cache Storage, cache "hec-voiceprint-v1"), starts the worker, and hands out an
 * Embedder. One worker is shared by enrolment and listening in the same page.
 */
import { VOICEPRINT_MODEL_URL } from "../listenerApi";
import type { Embedder } from "./embedding";

export const MODEL_CACHE = "hec-pinky-models-v1";
export const EMBED_TIMEOUT_MS = 8000;
const MIN_MODEL_BYTES = 20_000_000; // the real file is 26.5 MB; anything smaller is a broken download
const LOCAL_WESPEAKER_CACHE_KEY = "/models/voice/wespeaker-r34lm.onnx";
const LOCAL_WESPEAKER_PARTS = [
  "/models/voice/wespeaker-r34lm.onnx.part1",
  "/models/voice/wespeaker-r34lm.onnx.part2",
] as const;
const LOCAL_WESPEAKER_BYTES = 26_530_550;

async function loadLocalTwoPartModel(
  cache: Cache | null,
  onProgress?: (fraction: number) => void,
): Promise<ArrayBuffer | null> {
  if (typeof window === "undefined") return null;
  const cacheUrl = new URL(LOCAL_WESPEAKER_CACHE_KEY, window.location.origin).href;
  if (cache) {
    try {
      const hit = await cache.match(cacheUrl);
      if (hit) {
        const buf = await hit.arrayBuffer();
        if (buf.byteLength >= MIN_MODEL_BYTES) {
          onProgress?.(1);
          return buf;
        }
        await cache.delete(cacheUrl);
      }
    } catch {
      /* fetch parts */
    }
  }
  try {
    const chunks: Uint8Array[] = [];
    let totalGot = 0;
    for (const rel of LOCAL_WESPEAKER_PARTS) {
      const res = await fetch(new URL(rel, window.location.origin).href);
      if (!res.ok) return null;
      if (res.body) {
        const reader = res.body.getReader();
        const partChunks: Uint8Array[] = [];
        let partLen = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          partChunks.push(value);
          partLen += value.byteLength;
          totalGot += value.byteLength;
          onProgress?.(Math.min(0.99, totalGot / LOCAL_WESPEAKER_BYTES));
        }
        const mergedPart = new Uint8Array(partLen);
        let pos = 0;
        for (const c of partChunks) {
          mergedPart.set(c, pos);
          pos += c.byteLength;
        }
        chunks.push(mergedPart);
      } else {
        const ab = new Uint8Array(await res.arrayBuffer());
        totalGot += ab.byteLength;
        onProgress?.(Math.min(0.99, totalGot / LOCAL_WESPEAKER_BYTES));
        chunks.push(ab);
      }
    }
    const totalLen = chunks.reduce((s, c) => s + c.byteLength, 0);
    if (totalLen < MIN_MODEL_BYTES) return null;
    const joined = new Uint8Array(totalLen);
    let offset = 0;
    for (const c of chunks) {
      joined.set(c, offset);
      offset += c.byteLength;
    }
    if (cache) {
      try {
        await cache.put(
          cacheUrl,
          new Response(joined.buffer.slice(0), {
            headers: { "content-type": "application/octet-stream" },
          }),
        );
      } catch {
        /* quota */
      }
    }
    onProgress?.(1);
    return joined.buffer;
  } catch {
    return null;
  }
}

export async function loadModelBytes(onProgress?: (fraction: number) => void, url = VOICEPRINT_MODEL_URL): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try { cache = typeof caches !== "undefined" ? await caches.open(MODEL_CACHE) : null; } catch { cache = null; }
  if (url === VOICEPRINT_MODEL_URL && typeof window !== "undefined") {
    const localBuf = await loadLocalTwoPartModel(cache, onProgress);
    if (localBuf) return localBuf;
  }
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        const buf = await hit.arrayBuffer();
        if (buf.byteLength >= MIN_MODEL_BYTES) { onProgress?.(1); return buf; }
        await cache.delete(url);
      }
    } catch { /* fall through to the network */ }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The voice model could not be downloaded (${res.status}). Check the internet connection and try again.`);
  const declared = Number(res.headers.get("content-length")) || 0;
  const total = declared || 26_530_309;
  // 1 Dec 2026 (iPhone memory): the cache gets its own copy of the stream (res.clone()) while the
  // bytes are read ONCE into a buffer of the declared size. Before, the parts, the joined copy and
  // a slice for the cache were all held at once (about 80 MB on the main thread).
  let cached: Promise<boolean> | null = null;
  if (cache && res.body) {
    try {
      const copy = res.clone();
      cached = cache.put(url, copy).then(() => true, () => false); // quota: it downloads again next time
    } catch {
      cached = null;
    }
  }
  let buf: ArrayBuffer;
  if (res.body) {
    const reader = res.body.getReader();
    let all = new Uint8Array(declared > 0 ? declared : total);
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (got + value.length > all.length) {
        // More than declared (or no length given): grow once by half again.
        const bigger = new Uint8Array(Math.max(got + value.length, Math.ceil(all.length * 1.5)));
        bigger.set(all.subarray(0, got));
        all = bigger;
      }
      all.set(value, got);
      got += value.length;
      onProgress?.(Math.min(0.99, got / total));
    }
    buf = got === all.length ? all.buffer : all.slice(0, got).buffer;
  } else {
    buf = await res.arrayBuffer();
  }
  if (buf.byteLength < MIN_MODEL_BYTES) {
    if (cache && cached) {
      try { await cached; await cache.delete(url); } catch { /* nothing kept */ }
    }
    throw new Error("The voice model download was cut short. Please try again.");
  }
  if (cache && !cached) {
    // No stream to copy (an old browser): keep the buffer itself.
    try { await cache.put(url, new Response(buf.slice(0), { headers: { "content-type": "application/octet-stream" } })); } catch { /* quota */ }
  } else if (cached) {
    await cached;
  }
  onProgress?.(1);
  return buf;
}

export interface EmbedService extends Embedder {
  dispose(): void;
}

let shared: Promise<EmbedService> | null = null;
const sharedRef: { p: Promise<EmbedService> | null } = { p: null };

/** Starts (once) the worker and the model. `onProgress` gets 0..1 while the model downloads. */
export function getEmbedService(onProgress?: (fraction: number) => void): Promise<EmbedService> {
  if (!shared) {
    shared = createService(onProgress).catch((e) => { shared = null; throw e; });
    sharedRef.p = shared;
  }
  return shared;
}

async function createService(onProgress?: (fraction: number) => void): Promise<EmbedService> {
  const model = await loadModelBytes(onProgress);
  const worker = new Worker(new URL("./embedWorker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<number, { resolve(v: Float32Array): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>();
  let nextId = 1;
  let dead = false;
  const die = (message: string) => {
    // The worker crashed or hung: fail everything waiting, and let the next getEmbedService start a new one.
    dead = true;
    if (shared === sharedRef.p) shared = null;
    try { worker.terminate(); } catch { /* gone already */ }
    for (const w of waiting.values()) { clearTimeout(w.timer); w.reject(new Error(message)); }
    waiting.clear();
  };
  await new Promise<void>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; message?: string; embedding?: Float32Array };
      if (m.type === "ready") resolve();
      else if (m.type === "error" && m.id === undefined) reject(new Error(m.message || "The voice model could not start."));
      else if (m.type === "embedding" && m.id !== undefined) { const w = waiting.get(m.id); if (w) { clearTimeout(w.timer); w.resolve(m.embedding!); } waiting.delete(m.id); }
      else if (m.type === "error" && m.id !== undefined) { const w = waiting.get(m.id); if (w) { clearTimeout(w.timer); w.reject(new Error(m.message || "Voice check failed.")); } waiting.delete(m.id); }
    };
    worker.onerror = (e) => { reject(new Error(e.message || "The voice model could not start.")); die(e.message || "The voice worker stopped."); };
    worker.onmessageerror = () => die("The voice worker sent something unreadable.");
    worker.postMessage({ type: "init", model }, [model]);
  });
  return {
    embed(wave: Float32Array): Promise<Float32Array> {
      return new Promise((resolve, reject) => {
        if (dead) { reject(new Error("The voice worker stopped.")); return; }
        const id = nextId++;
        const timer = setTimeout(() => die("The voice check took too long."), EMBED_TIMEOUT_MS);
        waiting.set(id, { resolve, reject, timer });
        const copy = wave.slice(); // the caller keeps its own buffer
        worker.postMessage({ type: "embed", id, wave: copy }, [copy.buffer]);
      });
    },
    dispose() { die("Stopped."); },
  };
}
