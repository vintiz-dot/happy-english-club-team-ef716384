// The Lark import's encode Workers: `size` Workers (larkWorker.ts), each making one part at a time, so up to four
// transmitters are made in parallel off the main thread. A Worker that dies (out of memory, a script error) fails
// only the part it was making and is replaced for the next one; the scheduler (larkPipeline.ts) tries that part
// again. Each message carries the transmitter's File handles (structured clone, no bytes copied); the Worker reads
// them with File.slice, so nothing is held whole.

import type { EncodedChunk } from "./larkPipeline";

/** The part of a Worker the pool uses (a fake in the tests). */
export interface WorkerLike {
  postMessage(msg: unknown): void;
  addEventListener(type: "message" | "error" | "messageerror", fn: (e: any) => void): void;
  removeEventListener(type: "message" | "error" | "messageerror", fn: (e: any) => void): void;
  terminate(): void;
}

export class LarkWorkerPool {
  private idle: WorkerLike[] = [];
  private all = new Set<WorkerLike>();
  private waiters: { resolve: (w: WorkerLike) => void; reject: (e: Error) => void }[] = [];
  private closed = false;
  private nextId = 1;

  constructor(private size: number, private make: () => WorkerLike) {}

  /** Workers alive now (made lazily, at most `size`). */
  get workers() { return this.all.size; }

  private take(): Promise<WorkerLike> {
    if (this.closed) return Promise.reject(new Error("Stopped"));
    const w = this.idle.pop();
    if (w) return Promise.resolve(w);
    if (this.all.size < this.size) {
      const made = this.make();
      this.all.add(made);
      return Promise.resolve(made);
    }
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }

  private give(w: WorkerLike) {
    if (this.closed) { w.terminate(); return; }
    const next = this.waiters.shift();
    if (next) next.resolve(w); else this.idle.push(w);
  }

  private drop(w: WorkerLike) {
    w.terminate();
    this.all.delete(w);
    const next = this.waiters.shift();
    if (next && !this.closed) { const made = this.make(); this.all.add(made); next.resolve(made); }
  }

  /** Make one part in a free Worker. */
  async encode(msg: Record<string, unknown>): Promise<EncodedChunk> {
    const w = await this.take();
    const id = this.nextId++;
    let broken = false;
    try {
      return await new Promise<EncodedChunk>((resolve, reject) => {
        const done = () => {
          w.removeEventListener("message", onMsg);
          w.removeEventListener("error", onErr);
          w.removeEventListener("messageerror", onErr);
        };
        const onMsg = (e: MessageEvent) => {
          if (e.data?.id !== id) return;
          done();
          if (e.data.ok) resolve({ bytes: new Uint8Array(e.data.bytes), sha256: e.data.sha256, tStartMs: e.data.tStartMs, tEndMs: e.data.tEndMs });
          else reject(new Error(e.data.message));
        };
        const onErr = (e: any) => {
          done();
          broken = true;
          if (typeof e?.preventDefault === "function") e.preventDefault();
          reject(new Error(`The audio worker stopped (${e?.message || "out of memory?"})`));
        };
        w.addEventListener("message", onMsg);
        w.addEventListener("error", onErr);
        w.addEventListener("messageerror", onErr);
        w.postMessage({ ...msg, id });
      });
    } finally {
      if (broken) this.drop(w); else this.give(w);
    }
  }

  /** Stop every Worker (Pause finished, the page closed). */
  terminate() {
    this.closed = true;
    for (const w of this.all) w.terminate();
    this.all.clear();
    this.idle = [];
    for (const x of this.waiters.splice(0)) x.reject(new Error("Stopped"));
  }
}
