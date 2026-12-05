// The Lark import's scheduler (owner, 30 Nov 2026: "upload everything at the same time to save time").
// Up to four transmitters (mic1..mic4) are worked on together instead of one after another, with every limit
// bounded:
//
//   encoders   parts being MADE at once (decode + resample + FLAC), one Worker each; capped by the device's cores
//              and memory (larkConcurrency below). A 4-minute part of a 32-bit float file needs about 75 MB while
//              it is made.
//   uploads    parts being registered, uploaded, read back and confirmed at once (a shared pool for all
//              transmitters). It halves after a failed try and grows back by one with each success, so weak school
//              Wi-Fi is not hammered by retries all at once.
//   lanes      parts started and not yet confirmed, at most encoders + uploads: a made part waits for an upload
//              slot holding a few MB, so the browser never holds more than about ten parts.
//
// Parts are handed out round robin (mic1 part 1, mic2 part 1, ... mic1 part 2, ...) so every transmitter moves
// together. Each part keeps the guarantees the one-at-a-time import had:
//   registered, then uploaded, then proven byte-identical (storage checked its SHA-256 on arrival, or it is read
//   back), then confirmed by the server; a part the server already
//   confirmed (a dropped connection, the same files picked again) is skipped, and a part made again must come out
//   with the SHA-256 the server holds; a transmitter is said to be safe to wipe only after recorder_lark_finish
//   checked every part's byte count. A failure stops only its own transmitter; Pause lets the parts already on
//   their way finish and starts nothing new.
//
// Pure: no browser, no network. LarkImport.tsx hands in the I/O; scripts/pgtest/recorder-lark-tracks.test.mjs runs
// it with fakes and against the real SQL.

import type { ChunkSpan } from "./larkImport";

export type TxState =
  | { kind: "idle" }
  | { kind: "working"; done: number; total: number; note: string }
  | { kind: "paused"; done: number; total: number; error: string }
  /** raw: the files went up whole (larkRaw.ts); the server makes the mic track from them. */
  | { kind: "done"; chunks: number; minutes: number; raw?: boolean }
  | { kind: "refused"; error: string };

export interface EncodedChunk { bytes: Uint8Array; sha256: string; tStartMs: number; tEndMs: number }
export interface PriorChunk { seq: number; sha256: string; confirmed: boolean }
export interface RegisteredChunk { chunk_id: string; storage_path: string; confirmed: boolean }

/** What the scheduler does to the world. Every call may throw; the scheduler decides whether to try again. */
export interface LarkPipelineIO {
  /** recorder_lark_begin: the parts the server already has (a resume), or none. */
  begin(transmitter: number): Promise<{ chunks: PriorChunk[] }>;
  /** Make one part (in a Worker in the browser). */
  encode(transmitter: number, span: ChunkSpan): Promise<EncodedChunk>;
  /** recorder_lark_chunk. */
  register(transmitter: number, span: ChunkSpan, c: EncodedChunk): Promise<RegisteredChunk>;
  /**
   * Upload, asking storage to check the part's SHA-256 (5 Dec 2026). `verifiedSha256`: what storage says it checked
   * and holds, or null/absent when it did not check; only then is the part read back.
   */
  upload(storagePath: string, bytes: Uint8Array, sha256: string): Promise<{ verifiedSha256?: string | null } | undefined>;
  readBack(storagePath: string): Promise<Uint8Array>;
  /** recorder_lark_confirm with the SHA-256 of what storage returned. */
  confirm(chunkId: string, readbackSha256: string): Promise<unknown>;
  /** recorder_lark_finish: the server's byte check of every part. */
  finish(transmitter: number): Promise<{ chunks: number; audio_ms: number }>;
  sha256(bytes: Uint8Array): Promise<string>;
  online?(): boolean;
  sleep?(ms: number): Promise<void>;
}

export interface LarkPipelineJob { transmitter: number; spans: ChunkSpan[] }

export interface LarkPipelineOptions {
  encoders: number;
  uploads: number;
  /** Parts started and not yet confirmed (default encoders + uploads). */
  lanes?: number;
  /** Tries per part and per server call before the transmitter pauses (default 6, as before). */
  maxAttempts?: number;
  shouldStop(): boolean;
  onState(transmitter: number, s: TxState): void;
  /** After the server checked every part of this transmitter. */
  onDone?(transmitter: number): void;
}

const errText = (e: unknown) => String((e as any)?.message ?? e ?? "error");
/** The file is already in storage (an upload that got through before the connection dropped): read it back. */
export const isDup = (e: unknown) => /already (exists|there)|duplicate|409/i.test(errText(e));
/** Refusals that another try will not change. */
export const isFinal = (e: unknown) => /not a microphone import|only a teacher|switched off|deletion|different audio|other files|someone else|already added|not this lesson|not the whole lesson|complete recording/i.test(errText(e));

/** Wait before try number `attempt + 1`: 2, 4, 8, 16, 30 s, each 75-125 % so parallel parts do not retry in step. */
export function retryDelay(attempt: number, rand: number = Math.random()): number {
  return Math.round(Math.min(30000, 2000 * 2 ** attempt) * (0.75 + 0.5 * rand));
}

/**
 * How much at once on this device: one encoder per transmitter, at most one fewer than the cores (the page keeps
 * one) and fewer on a small device (navigator.deviceMemory, GB, Chrome only); five uploads in flight.
 */
export function larkConcurrency(nav: { hardwareConcurrency?: number; deviceMemory?: number } | undefined, transmitters: number) {
  const cores = nav?.hardwareConcurrency && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : 2;
  const mem = nav?.deviceMemory && nav.deviceMemory > 0 ? nav.deviceMemory : null;
  let encoders = Math.min(Math.max(1, transmitters), 4, Math.max(1, cores - 1));
  if (mem != null && mem <= 2) encoders = 1;
  else if (mem != null && mem <= 4) encoders = Math.min(encoders, 2);
  const uploads = 5;
  return { encoders, uploads, lanes: encoders + uploads };
}

/** A counting gate whose limit can move. Waiters are served in order. */
export class Gate {
  private active = 0;
  private waiters: (() => void)[] = [];
  constructor(public limit: number) {}
  get inUse() { return this.active; }
  acquire(): Promise<void> {
    if (this.active < this.limit) { this.active++; return Promise.resolve(); }
    return new Promise<void>((r) => this.waiters.push(r));
  }
  release() { this.active--; this.pump(); }
  setLimit(n: number) { this.limit = Math.max(1, n); this.pump(); }
  private pump() {
    while (this.active < this.limit && this.waiters.length) { this.active++; this.waiters.shift()!(); }
  }
}

/** Stops one transmitter at once, without more tries. */
class Halt extends Error {
  constructor(public refuse: boolean, message: string) { super(message); }
}


type Step = "making" | "waiting" | "uploading" | "checking";

interface Tx {
  transmitter: number;
  spans: ChunkSpan[];
  pending: ChunkSpan[];
  prior: Map<number, PriorChunk>;
  done: number;
  total: number;
  active: Map<number, Step>;
  /** Why a part (by seq) or a server call (-1) is being tried again. */
  retries: Map<number, string>;
  offline: boolean;
  phase: "begin" | "parts" | "finish" | "done" | "paused" | "refused";
  error: string;
  result?: { chunks: number; minutes: number };
}

const listParts = (seqs: number[]) => {
  const n = [...seqs].sort((a, b) => a - b).map((s) => s + 1);
  return n.length === 1 ? `part ${n[0]}` : `parts ${n.join(", ")}`;
};

/** The words under a transmitter's bar while it is on its way. */
function noteOf(t: Tx): string {
  const bits: string[] = [];
  if (t.offline) bits.push("offline: waiting for the connection");
  if (t.phase === "begin") bits.push("checking with the server");
  else if (t.phase === "finish") bits.push("the server is checking every part");
  else {
    const by = (s: Step[]) => [...t.active].filter(([, v]) => s.includes(v)).map(([k]) => k);
    const making = by(["making"]), up = by(["uploading", "checking"]), waiting = by(["waiting"]);
    if (making.length) bits.push(`making ${listParts(making)}`);
    if (up.length) bits.push(`uploading ${listParts(up)}`);
    if (waiting.length) bits.push(`${listParts(waiting)} ready to upload`);
  }
  const why = [...t.retries.values()];
  if (why.length) bits.push(why[0] + (why.length > 1 ? ` (and ${why.length - 1} more)` : ""));
  const s = bits.join(" · ");
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}

function stateOf(t: Tx): TxState {
  switch (t.phase) {
    case "done": return { kind: "done", chunks: t.result!.chunks, minutes: t.result!.minutes };
    case "refused": return { kind: "refused", error: t.error };
    case "paused": return { kind: "paused", done: t.done, total: t.total, error: t.error };
    default: return { kind: "working", done: t.done, total: t.total, note: noteOf(t) };
  }
}

export const PAUSED_BY_TEACHER = "you pressed Pause";

/** Run every job together. Resolves when every transmitter is done, paused or refused; never rejects. */
export async function runLarkPipeline(jobs: LarkPipelineJob[], io: LarkPipelineIO, opts: LarkPipelineOptions): Promise<Record<number, TxState>> {
  const maxAttempts = Math.max(1, opts.maxAttempts ?? 6);
  const sleep = io.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const isOnline = io.online ?? (() => true);
  const maxUploads = Math.max(1, opts.uploads);
  const encoders = new Gate(Math.max(1, opts.encoders));
  const uploads = new Gate(maxUploads);
  const lanes = Math.max(1, opts.lanes ?? opts.encoders + opts.uploads);

  const txs: Tx[] = jobs.map((j) => ({
    transmitter: j.transmitter, spans: j.spans, pending: [], prior: new Map(), done: 0, total: j.spans.length,
    active: new Map(), retries: new Map(), offline: false, phase: "begin", error: "",
  }));
  const emit = (t: Tx) => opts.onState(t.transmitter, stateOf(t));
  const live = (t: Tx) => t.phase === "parts";
  const ended = (t: Tx) => t.phase === "done" || t.phase === "paused" || t.phase === "refused";
  const halt = (t: Tx, e: unknown) => {
    if (ended(t)) return;
    const refuse = e instanceof Halt ? e.refuse : isFinal(e);
    t.phase = refuse ? "refused" : "paused";
    t.error = errText(e);
    t.pending = [];
    t.active.clear();
    t.retries.clear();
    t.offline = false;
    emit(t);
  };
  /** False while the browser says it is offline: waits 3 s (not counted as a try). */
  const online = async (t: Tx) => {
    if (isOnline()) { if (t.offline) { t.offline = false; emit(t); } return true; }
    if (!t.offline) { t.offline = true; emit(t); }
    await sleep(3000);
    return false;
  };

  /** A server call with the usual tries. Throws when it gives up. `stoppable`: Pause stops it before it starts. */
  async function withTries<T>(t: Tx, stoppable: boolean, fn: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; ) {
      if (stoppable && opts.shouldStop()) throw new Error(PAUSED_BY_TEACHER);
      if (!(await online(t))) continue;
      try {
        const out = await fn();
        if (t.retries.delete(-1)) emit(t);
        return out;
      } catch (e) {
        if (isFinal(e) || attempt + 1 >= maxAttempts || (stoppable && opts.shouldStop())) throw e;
        t.retries.set(-1, `asking the server again (${errText(e)})`);
        emit(t);
        await sleep(retryDelay(attempt));
        attempt++;
      }
    }
  }

  async function finish(t: Tx) {
    t.phase = "finish";
    emit(t);
    try {
      // Every part is up: the check runs even after Pause, so the teacher learns the transmitter may be wiped.
      const fin = await withTries(t, false, () => io.finish(t.transmitter));
      t.phase = "done";
      t.result = { chunks: Number(fin.chunks), minutes: Math.round(Number(fin.audio_ms) / 60000) };
      t.retries.clear();
      emit(t);
      try { opts.onDone?.(t.transmitter); } catch { /* remembering the device is a convenience */ }
    } catch (e) {
      t.phase = "parts";
      halt(t, e);
    }
  }

  /** One part, start to confirmed. Returns when it is confirmed, its transmitter stopped, or on Pause. */
  async function part(t: Tx, span: ChunkSpan) {
    const seq = span.seq;
    const prior = t.prior.get(seq);
    let made: EncodedChunk | null = null;
    const step = (s: Step) => { t.active.set(seq, s); emit(t); };
    try {
      for (let attempt = 0; ; ) {
        if (!live(t) || opts.shouldStop()) return;
        if (!(await online(t))) continue;
        let uploading = false;
        try {
          if (!made) {
            step("making");
            await encoders.acquire();
            try {
              if (!live(t) || opts.shouldStop()) return;
              made = await io.encode(t.transmitter, span);
            } finally { encoders.release(); }
            if (prior && prior.sha256 !== made.sha256) {
              throw new Halt(false, `Part ${seq + 1} came out different from the first try: pick the same files again`);
            }
          }
          step("waiting");
          await uploads.acquire();
          uploading = true;
          try {
            if (!live(t) || opts.shouldStop()) return;
            step("uploading");
            const reg = await io.register(t.transmitter, span, made);
            if (!reg.confirmed) {
              let verified: string | null = null;
              try { verified = (await io.upload(reg.storage_path, made.bytes, made.sha256))?.verifiedSha256 ?? null; }
              catch (e) { if (!isDup(e)) throw e; }
              step("checking");
              // Storage checked the bytes against this part's SHA-256 as they arrived: no need to download it again
              // (that was half of the after-class traffic). Otherwise (an older store, a part already there): read back.
              const sha = verified && verified === made.sha256 ? verified : await io.sha256(await io.readBack(reg.storage_path));
              await io.confirm(reg.chunk_id, sha);
            }
          } finally { uploads.release(); }
          if (uploads.limit < maxUploads) uploads.setLimit(uploads.limit + 1);
          t.active.delete(seq);
          t.retries.delete(seq);
          t.done++;
          emit(t);
          if (t.done === t.total && live(t)) await finish(t);
          return;
        } catch (e) {
          if (e instanceof Halt || isFinal(e) || attempt + 1 >= maxAttempts) { halt(t, e); return; }
          if (opts.shouldStop()) return;
          // A refused or dropped upload: fewer at once for a while (one more back with each success).
          if (uploading) uploads.setLimit(Math.floor(uploads.limit / 2));
          t.active.delete(seq);
          t.retries.set(seq, `trying part ${seq + 1} again (${errText(e)})`);
          emit(t);
          await sleep(retryDelay(attempt));
          attempt++;
        }
      }
    } finally {
      if (t.active.delete(seq)) emit(t);
    }
  }

  // Every transmitter asks the server first, together: what does it already have?
  await Promise.all(txs.map(async (t) => {
    emit(t);
    try {
      const begin = await withTries(t, true, () => io.begin(t.transmitter));
      for (const c of begin?.chunks ?? []) t.prior.set(c.seq, c);
      t.pending = t.spans.filter((s) => !t.prior.get(s.seq)?.confirmed);
      t.done = t.total - t.pending.length;
      t.phase = "parts";
      emit(t);
    } catch (e) {
      t.phase = "parts";
      halt(t, e);
    }
  }));
  // Everything already on the server (the page closed between the last part and the check): only the check.
  await Promise.all(txs.filter((t) => live(t) && t.pending.length === 0).map((t) => finish(t)));

  // Parts round robin across the transmitters, `lanes` at a time.
  let rr = 0;
  const pick = (): [Tx, ChunkSpan] | null => {
    if (opts.shouldStop()) return null;
    for (let i = 0; i < txs.length; i++) {
      const t = txs[(rr + i) % txs.length];
      if (live(t) && t.pending.length) { rr = (rr + i + 1) % txs.length; return [t, t.pending.shift()!]; }
    }
    return null;
  };
  await Promise.all(Array.from({ length: lanes }, async () => {
    for (let next = pick(); next; next = pick()) await part(next[0], next[1]);
  }));

  for (const t of txs) {
    if (!ended(t)) {
      t.phase = "paused";
      t.error = opts.shouldStop() ? PAUSED_BY_TEACHER : "it stopped before every part was sent";
      t.active.clear();
      t.retries.clear();
      t.offline = false;
      emit(t);
    }
  }
  const out: Record<number, TxState> = {};
  for (const t of txs) out[t.transmitter] = stateOf(t);
  return out;
}
