// The Lark transmitters' files sent WHOLE (owner, 5 Dec 2026: "upload everything immediately to cloud ... then do
// the checks remotely"; chose "Raw whole files to cloud").
//
// Before, the laptop made 4-minute 16 kHz FLAC parts of each transmitter and registered, uploaded, read back and
// confirmed each one (larkPipeline.ts): a lot of small round trips over the school's line, and the teacher waited for
// all of it. Now, per transmitter:
//   1. lark_raw_begin  - one row for the lesson and transmitter, with the files and how they lie on its timeline
//                        (the same layout the laptop worked out before, so the server makes the same track);
//   2. each WAV goes up as it is into R2 (bucket lark-raw), 32 MB parts, a few at a time across every transmitter,
//      each part with its own time limit and tries; a reload carries on with the parts already up;
//   3. lark_raw_uploaded - the server checks every file is there at its size. The teacher may leave.
// The lesson monitor (Oracle VM, lark_raw.py) then makes the FLAC parts and adds them with the same
// recorder_lark_* checks as before, and deletes the raw files.
//
// Pure: no browser, no network (scripts/pgtest/lark-raw.test.mjs runs it with stand-ins).

import type { TransmitterLayout } from "./larkImport";
import type { EncodePlan } from "./larkEncode";
import type { TxState } from "./larkPipeline";
import type { MultipartState, PartsOptions } from "../fileStore";

export const LARK_RAW_BUCKET = "lark-raw";
/** Parts in flight at once, across every transmitter. The school line (5 Dec 2026: 122 Mbit/s up but 95 ms and 5.4 % packet loss) caps ONE stream far below the line, so many go together. */
export const LARK_RAW_PARTS_AT_ONCE = 12;
/** The Worker's part size (PART_BYTES in hec-files/worker/src/index.ts). */
export const LARK_RAW_PART_BYTES = 16 * 1024 * 1024;

/** A file name safe in an R2 path: letters, digits, dot, dash, underscore. */
export const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "_").slice(0, 120) || "file";

/** {recording}/{transmitter}/{n}-{name}: n keeps two files of one name (two folders) apart. */
export const rawPath = (recordingId: string, transmitter: number, index: number, name: string) =>
  `${recordingId}/${transmitter}/${index + 1}-${safeName(name)}`;

/** What lark_raw_begin keeps as `layout`: the encode plan, the 16 kHz length, and each file's path and size. */
export function rawLayout(recordingId: string, l: TransmitterLayout, plan: EncodePlan) {
  return {
    sampleRate: plan.sampleRate, timelineFrames: plan.timelineFrames, outFrames: l.outFrames, durationMs: l.durationMs,
    files: plan.files.map((f, i) => {
      const src = l.files.find((x) => x.key === f.key)!;
      return { ...f, name: src.name, bytes: src.keepBytes ?? src.bytes, path: rawPath(recordingId, l.transmitter, i, src.name) };
    }),
  };
}

export interface RawRow { id: string; state: string }

export interface LarkRawIO {
  begin(transmitter: number, layout: TransmitterLayout): Promise<RawRow>;
  uploadParts(path: string, file: Blob, o: PartsOptions): Promise<void>;
  uploaded(id: string): Promise<RawRow>;
  online?(): boolean;
  sleep?(ms: number): Promise<void>;
}

export interface LarkRawJob {
  transmitter: number;
  layout: TransmitterLayout;
  /** Each file of the layout, by its key, with its R2 path. */
  files: { key: string; path: string; blob: Blob }[];
}

export interface LarkRawOptions {
  shouldStop(): boolean;
  onState(transmitter: number, s: TxState): void;
  onDone?(transmitter: number): void;
  saved(path: string): MultipartState | null;
  save(path: string, s: MultipartState | null): void;
  /** How many parts go at once in all. A FairGate gives each transmitter its own lane, served in turn. */
  gate: { acquire(): Promise<void>; release(): void; lane?(key: number): { acquire(): Promise<void>; release(): void } };
  pausedByTeacher: string;
  tries?: number;
}

/**
 * A gate shared by every transmitter that serves them IN TURN (owner, 7 Dec 2026, Venus: "check why all lark drives
 * are not being uploaded at once"). The plain FIFO gate let the first transmitter to start queue every part of its
 * first file (about 90 parts of 16 MB) ahead of the others, so the 12 places went to it until that file was nearly
 * up and the other transmitters sat at 0 %: one after another, not together. Each transmitter now has its own lane,
 * and a free place goes to the next lane in turn that has a part waiting.
 */
export class FairGate {
  private active = 0;
  private lanes = new Map<number, (() => void)[]>();
  private order: number[] = [];
  private next = 0;
  limit: number;
  constructor(limit: number) { this.limit = limit; }
  get inUse() { return this.active; }
  acquire(): Promise<void> { return this.lane(-1).acquire(); }
  release() { this.active--; this.pump(); }
  lane(key: number) {
    return {
      acquire: (): Promise<void> => {
        if (this.active < this.limit && this.waiting() === 0) { this.active++; return Promise.resolve(); }
        return new Promise<void>((r) => {
          if (!this.lanes.has(key)) { this.lanes.set(key, []); this.order.push(key); }
          this.lanes.get(key)!.push(r);
          this.pump();
        });
      },
      release: () => this.release(),
    };
  }
  private waiting() { let n = 0; for (const q of this.lanes.values()) n += q.length; return n; }
  private pump() {
    while (this.active < this.limit && this.order.length) {
      let served = false;
      for (let i = 0; i < this.order.length; i++) {
        const k = this.order[(this.next + i) % this.order.length];
        const q = this.lanes.get(k)!;
        if (q.length) {
          this.next = (this.next + i + 1) % this.order.length;
          this.active++;
          q.shift()!();
          served = true;
          break;
        }
      }
      if (!served) break;
    }
  }
}

const errText = (e: unknown) => String((e as { message?: unknown })?.message ?? e ?? "error");

/** The server or the Worker is from before 5 Dec (migration not pasted, Worker not deployed): use the old way. */
export const rawUnavailable = (e: unknown) =>
  /lark_raw_begin|could not find the function|PGRST202|schema cache|bucket not served|op must be read|takes files in one piece/i.test(errText(e));

export const RAW_UNAVAILABLE = "unavailable" as const;

/** Send every transmitter's files. Resolves with each one's state, or "unavailable" (nothing sent: use the old way). */
export async function runLarkRaw(jobs: LarkRawJob[], io: LarkRawIO, opts: LarkRawOptions): Promise<Record<number, TxState> | typeof RAW_UNAVAILABLE> {
  const out: Record<number, TxState> = {};
  const sleep = io.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const partsOf = (j: LarkRawJob) => j.files.reduce((n, f) => n + Math.max(1, Math.ceil(f.blob.size / LARK_RAW_PART_BYTES)), 0);
  const set = (tx: number, s: TxState) => { out[tx] = s; opts.onState(tx, s); };

  // 1. Every transmitter asks the server first. A server from before 5 Dec: nothing is sent this way.
  const rows = new Map<number, RawRow>();
  let unavailable = false;
  await Promise.all(jobs.map(async (j) => {
    set(j.transmitter, { kind: "working", done: 0, total: partsOf(j), note: "Checking with the server" });
    for (let attempt = 0; ; attempt++) {
      try { rows.set(j.transmitter, await io.begin(j.transmitter, j.layout)); return; }
      catch (e) {
        if (rawUnavailable(e)) { unavailable = true; return; }
        if (/already added|only a teacher|deleted|describe the|someone else|transmitter is number/i.test(errText(e))) {
          set(j.transmitter, { kind: "refused", error: errText(e) });
          return;
        }
        if (attempt + 1 >= (opts.tries ?? 6) || opts.shouldStop()) {
          set(j.transmitter, { kind: "paused", done: 0, total: partsOf(j), error: opts.shouldStop() ? opts.pausedByTeacher : errText(e) });
          return;
        }
        await sleep(Math.min(30000, 2000 * 2 ** attempt));
      }
    }
  }));
  if (unavailable) return RAW_UNAVAILABLE;

  const minutes = (j: LarkRawJob) => Math.round(j.layout.durationMs / 60000);
  const doneState = (j: LarkRawJob): TxState => ({ kind: "done", chunks: partsOf(j), minutes: minutes(j), raw: true });

  // 2. The files, every transmitter at once (a Worker from before 5 Dec refuses multipart: the old parts then); the gate keeps a few parts in flight in all.
  let workerOld = false;
  await Promise.all(jobs.map(async (j) => {
    const row = rows.get(j.transmitter);
    if (!row) return;
    if (row.state !== "uploading") { set(j.transmitter, doneState(j)); opts.onDone?.(j.transmitter); return; }
    const total = partsOf(j);
    const lane = opts.gate.lane ? opts.gate.lane(j.transmitter) : opts.gate;
    const landed = new Map<string, Set<number>>();
    const count = () => [...landed.values()].reduce((n, s) => n + s.size, 0);
    const working = () => set(j.transmitter, { kind: "working", done: count(), total, note: count() < total ? "Sending the files whole" : "The server is checking the files" });
    try {
      for (const f of j.files) {
        landed.set(f.path, new Set());
        await io.uploadParts(f.path, f.blob, {
          saved: opts.saved(f.path),
          onSaved: (s) => opts.save(f.path, s),
          onPart: (n, of) => {
            const s = landed.get(f.path)!;
            if (of === 1 && n === 1) for (let k = 1; k <= Math.max(1, Math.ceil(f.blob.size / LARK_RAW_PART_BYTES)); k++) s.add(k);
            else s.add(n);
            working();
          },
          gate: lane,
          shouldStop: opts.shouldStop,
          sleep: io.sleep,
          tries: opts.tries,
        });
        opts.save(f.path, null);
      }
      working();
      for (let attempt = 0; ; attempt++) {
        try { await io.uploaded(row.id); break; }
        catch (e) { if (attempt + 1 >= (opts.tries ?? 6)) throw e; await sleep(Math.min(30000, 2000 * 2 ** attempt)); }
      }
      set(j.transmitter, doneState(j));
      try { opts.onDone?.(j.transmitter); } catch { /* a convenience */ }
    } catch (e) {
      if (rawUnavailable(e)) { workerOld = true; return; }
      const why = errText(e) === "paused" || opts.shouldStop() ? opts.pausedByTeacher : errText(e);
      set(j.transmitter, { kind: "paused", done: count(), total, error: why });
    }
  }));
  if (workerOld && !Object.values(out).some((s) => s.kind === "done")) return RAW_UNAVAILABLE;
  return out;
}
