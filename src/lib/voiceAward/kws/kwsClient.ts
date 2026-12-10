/**
 * Main-thread side of the phrase spotter: fetches the model files from the app's own address once
 * (kept in Cache Storage, cache "hec-voice-kws-v1", which the service worker leaves alone), starts the
 * worker, and hands out a SpotFeed. One worker per page.
 */
import { KWS_FILES, KWS_MODEL_VERSION, KWS_TOTAL_BYTES, type KwsFileKey } from "./modelFiles";
import type { SpotFeed, SpotResult } from "./stream";

export const KWS_CACHE = "hec-voice-kws-v1";
export const SPOT_TIMEOUT_MS = 8000;

function fileUrl(key: KwsFileKey): string {
  const base = (import.meta.env?.BASE_URL as string | undefined) ?? "/";
  return new URL(`${base}voice-kws/${KWS_FILES[key].path}?v=${KWS_MODEL_VERSION}`, window.location.origin).href;
}

async function loadFile(key: KwsFileKey, cache: Cache | null, got: (bytes: number) => void): Promise<ArrayBuffer> {
  const url = fileUrl(key);
  const want = KWS_FILES[key].bytes;
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        const buf = await hit.arrayBuffer();
        if (buf.byteLength === want) { got(want); return buf; }
        await cache.delete(url);
      }
    } catch { /* fall through to the network */ }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The listening model could not be downloaded (${res.status}). Check the internet connection.`);
  const buf = await res.arrayBuffer();
  // A cut download, or the site's own page answered in the file's place.
  if (buf.byteLength !== want) throw new Error("The listening model did not download whole. Check the internet connection.");
  got(want);
  if (cache) {
    try { await cache.put(url, new Response(buf.slice(0), { headers: { "content-type": "application/octet-stream" } })); } catch { /* quota: it downloads again next time */ }
  }
  return buf;
}

export async function loadKwsFiles(onProgress?: (fraction: number) => void) {
  let cache: Cache | null = null;
  try { cache = typeof caches !== "undefined" ? await caches.open(KWS_CACHE) : null; } catch { cache = null; }
  let done = 0;
  const got = (b: number) => { done += b; onProgress?.(Math.min(1, done / KWS_TOTAL_BYTES)); };
  // One after another: four files, 6 MB in all.
  const encoder = await loadFile("encoder", cache, got);
  const decoder = await loadFile("decoder", cache, got);
  const joiner = await loadFile("joiner", cache, got);
  const tokens = new TextDecoder().decode(await loadFile("tokens", cache, got));
  return { encoder, decoder, joiner, tokens };
}

export interface SpotService extends SpotFeed {
  dispose(): void;
  /** False once the worker has stopped: ask getSpotService for a new one. */
  alive(): boolean;
}

let shared: Promise<SpotService> | null = null;

/** Starts (once) the worker and the model. `onProgress` gets 0..1 while the files download. */
export function getSpotService(onProgress?: (fraction: number) => void): Promise<SpotService> {
  if (!shared) {
    const forget = () => { if (shared === p) shared = null; };
    const p: Promise<SpotService> = createService(forget, onProgress).catch((e) => { forget(); throw e; });
    shared = p;
  }
  return shared;
}

async function createService(onDead: () => void, onProgress?: (fraction: number) => void): Promise<SpotService> {
  const files = await loadKwsFiles(onProgress);
  const worker = new Worker(new URL("./kwsWorker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<number, { resolve(v: SpotResult[]): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>();
  let nextId = 1;
  let dead = false;
  const die = (message: string) => {
    // The worker crashed or hung: fail everything waiting, and let the next getSpotService start a new one.
    if (dead) return;
    dead = true;
    onDead();
    try { worker.terminate(); } catch { /* gone already */ }
    for (const w of waiting.values()) { clearTimeout(w.timer); w.reject(new Error(message)); }
    waiting.clear();
  };
  await new Promise<void>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { type: string; id?: number; message?: string; hits?: SpotResult[] };
      if (m.type === "ready") resolve();
      else if (m.type === "error" && m.id === undefined) reject(new Error(m.message || "The listening model could not start."));
      else if (m.id !== undefined) {
        const w = waiting.get(m.id);
        waiting.delete(m.id);
        if (!w) return;
        clearTimeout(w.timer);
        if (m.type === "hits") w.resolve(m.hits ?? []);
        else w.reject(new Error(m.message || "The listener failed."));
      }
    };
    worker.onerror = (e) => { reject(new Error(e.message || "The listening model could not start.")); die(e.message || "The listening worker stopped."); };
    worker.onmessageerror = () => die("The listening worker sent something unreadable.");
    worker.postMessage({ type: "init", ...files }, [files.encoder, files.decoder, files.joiner]);
  });
  return {
    accept(samples: Float32Array, at: number, fresh: boolean): Promise<SpotResult[]> {
      return new Promise((resolve, reject) => {
        if (dead) { reject(new Error("The listening worker stopped.")); return; }
        const id = nextId++;
        const timer = setTimeout(() => die("The listener took too long."), SPOT_TIMEOUT_MS);
        waiting.set(id, { resolve, reject, timer });
        const copy = samples.slice(); // the caller keeps its own buffer
        worker.postMessage({ type: "feed", id, samples: copy, at, fresh }, [copy.buffer]);
      });
    },
    alive: () => !dead,
    dispose() { die("Stopped."); },
  };
}
