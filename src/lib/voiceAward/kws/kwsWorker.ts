/**
 * Module Web Worker: runs the phrase spotter (spotter.ts) with onnxruntime-web (wasm backend, one
 * thread, so no cross-origin isolation is needed) off the main thread.
 *
 * Messages in:  { type: "init", encoder, decoder, joiner: ArrayBuffer, tokens: string }
 *               { type: "feed", id, samples: Float32Array, at, fresh }
 * Messages out: { type: "ready" }  { type: "hits", id, hits, ms }  { type: "error", id?, message }
 *
 * Built like listener/embedWorker.ts: Vite bundles the wasm binary as a hashed asset (the ?url import)
 * and the worker comes from the `new Worker(new URL(...))` in kwsClient.ts.
 */
import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import { ContextGraph } from "./contextGraph";
import { graphPhrases, KWS_BOOST, KWS_THRESHOLD, parseTokens } from "./phrases";
import { createSessions, PhraseSpotter, type KwsOrt } from "./spotter";
import { SpotStream } from "./stream";

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = { wasm: wasmUrl } as unknown as string;

let stream: SpotStream | null = null;

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage(msg: unknown, transfer?: Transferable[]): void;
};

const text = (err: unknown) => (err instanceof Error ? err.message : String(err));

ctx.onmessage = (e: MessageEvent) => {
  const m = e.data as {
    type: string;
    id?: number;
    encoder?: ArrayBuffer;
    decoder?: ArrayBuffer;
    joiner?: ArrayBuffer;
    tokens?: string;
    samples?: Float32Array;
    at?: number;
    fresh?: boolean;
  };
  if (m.type === "init" && m.encoder && m.decoder && m.joiner && typeof m.tokens === "string") {
    const tokens = parseTokens(m.tokens);
    createSessions(ort as unknown as KwsOrt, {
      encoder: new Uint8Array(m.encoder),
      decoder: new Uint8Array(m.decoder),
      joiner: new Uint8Array(m.joiner),
    }).then(
      (sessions) => {
        const graph = new ContextGraph(graphPhrases(tokens), KWS_BOOST, KWS_THRESHOLD);
        stream = new SpotStream(new PhraseSpotter(ort as unknown as KwsOrt, sessions, graph, { unkId: tokens.get("<unk>") }));
        ctx.postMessage({ type: "ready" });
      },
      (err) => ctx.postMessage({ type: "error", message: text(err) }),
    );
  } else if (m.type === "feed" && m.samples) {
    const id = m.id;
    if (!stream) {
      ctx.postMessage({ type: "error", id, message: "The listening model is not loaded yet." });
      return;
    }
    const t0 = performance.now();
    // The spotter keeps its own queue: feeds are answered in the order they came.
    stream.accept(m.samples, m.at ?? 0, !!m.fresh).then(
      (hits) => ctx.postMessage({ type: "hits", id, hits, ms: performance.now() - t0 }),
      (err) => ctx.postMessage({ type: "error", id, message: text(err) }),
    );
  }
};
