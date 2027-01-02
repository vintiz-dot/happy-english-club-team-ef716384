/**
 * Lark mic imports that outlive their page (owner, 2 Dec 2026).
 *
 * Why: Jupiter, 1 Dec 2026. The import of the four transmitters ran inside the "Add Lark mics" panel
 * (LarkImport.tsx) and nowhere else, so it stopped the moment the panel unmounted: another page, a reload, or the
 * reload 25 s after a Cloudflare deploy (src/lib/chunkReload.ts) at 23:30. About half of each mic was on the server,
 * the lesson monitor made the report without them, and nothing on screen said the upload had stopped.
 *
 * Now the import is a job of this queue, which belongs to the app, not to a page:
 *   - moving to another page does not touch it (the panel is only a view of it, and HighlightUploadsBoot's twin,
 *     LarkImportsBoot, starts the queue at sign-in);
 *   - a reload or a closed tab does not lose it: the job (which transmitters, which files, how far it got) is saved on
 *     the device (store.ts), with the files themselves where the browser allows it (a file handle in Chrome and Edge,
 *     a copy of small files elsewhere). The next load picks it up again; where the browser wants the teacher's say
 *     to read the files again, it waits for ONE tap ("Allow"), and where it kept nothing, it names the files to choose
 *     again (matched by name and size, as the server's own resume is);
 *   - while a job runs, chunkReload does not reload the page after a deploy (setBusy below).
 * What each part does on the server is unchanged: larkPipeline.ts registers, uploads, reads back and confirms each
 * part, recorder_lark_begin says which parts the server already holds (so a resumed job only does the rest), and
 * recorder_lark_finish checks them all before a transmitter may be wiped.
 *
 * One job per recording, run one at a time; one tab per person runs them (Web Lock `hec-lark-imports:<user>`, the
 * highlight queue's pattern). Pure on purpose: the pipeline, the encoders, the server, the device store and the clock
 * are passed in (scripts/pgtest/lark-imports.test.mjs runs it with the real pipeline and stand-ins), and nothing here
 * imports the app.
 *
 * True words (never "in the background" alone): JavaScript stops when Safari goes to the background, the phone
 * locks or the laptop sleeps. The import then pauses and carries on when the app is back in front (retryAll on
 * `online` and `visibilitychange`), or on the next load.
 */
import type { TransmitterLayout, ChunkSpan } from "../recorder/larkImport";
import type { EncodedChunk, LarkPipelineIO, LarkPipelineJob, LarkPipelineOptions, TxState } from "../recorder/larkPipeline";

/** How a picked file is kept on the device for a reload: a handle (Chrome, Edge), a copy, or not at all. */
export type KeptAs = "handle" | "blob" | "none";

export interface LarkJobFile {
  /** The page's key for the file (relativePath|bytes|lastModified): the layouts and the encode plan name files by it. */
  key: string;
  name: string;
  relativePath: string;
  bytes: number;
  lastModified: number;
  transmitter: number;
  /** The transmitter's own identity read from the file (remembered once its upload is done). */
  device: string | null;
  kept: KeptAs;
}

/** What is saved on the device for one import. */
export interface LarkJobRecord {
  /** One job per recording: the recording's id. */
  id: string;
  userId: string;
  recordingId: string;
  /** "Jupiter, 1 Dec" - for the toast on other pages. */
  label: string;
  /** The transmitters to upload, laid out when the teacher pressed Upload. */
  layouts: TransmitterLayout[];
  files: LarkJobFile[];
  /** Each transmitter's last state, so a reload shows where it was. */
  states: Record<number, TxState>;
  /** "pause": the teacher pressed Pause; nothing starts until Continue. */
  wanted: "run" | "pause";
  /** Automatic run attempts that failed in a row: each waits longer (RETRY_AFTER_MS), so later uploads are not starved. */
  tries?: number;
  /** Whole-file uploads under way (5 Dec 2026), by R2 path: where each got to, so a reload carries on. */
  raw?: Record<string, { uploadId: string; parts: Record<number, string> }>;
  /** Mics this device had already finished and the teacher sent again: the server says whether it still holds them. */
  again?: number[];
  addedAt: number;
  updatedAt: number;
}

export type LarkJobPhase =
  | "running"            // parts are being made and uploaded now
  | "queued"             // another lesson's import goes first
  | "checking_files"     // reading the kept files again after a load
  | "needs_permission"   // the browser wants the teacher's tap to read the kept files again
  | "needs_files"        // the device kept nothing of these files: choose them again (`missing`)
  | "paused"             // the teacher paused it, or it stopped after its tries (`error`); Continue carries on
  | "done"               // every transmitter is done (or refused): nothing more to do
  | "elsewhere";         // another tab of this person runs the imports

export interface LarkJobItem extends LarkJobRecord {
  phase: LarkJobPhase;
  /** Pause was pressed: the parts on their way finish first. */
  pausing: boolean;
  /** The relative paths of the files to choose again (phase needs_files). */
  missing: string[];
  /** Encoders and uploads at once, while running. */
  lanes: { encoders: number; uploads: number } | null;
  /** Why it stopped, when it was not the teacher's Pause. */
  error: string | null;
  /** When it goes again by itself after a fault (`tick`), or null. */
  retryAt?: number | null;
}

export interface LarkJobStore {
  list(userId: string): Promise<LarkJobRecord[]>;
  put(record: LarkJobRecord): Promise<void>;
  delete(id: string): Promise<void>;
}

/** Where the files are kept for a reload (store.ts in the browser; a stand-in in the test). */
export interface LarkFileKeeper {
  /** Keep a picked file for this job, as well as this browser allows. `totalBytes`: the whole job's, to decide on copies. */
  keep(jobId: string, key: string, file: Blob, handle: unknown, totalBytes: number): Promise<KeptAs>;
  /** The kept file, "permission" when the browser wants the teacher's tap first, null when nothing was kept. */
  open(jobId: string, key: string): Promise<Blob | "permission" | null>;
  /** Inside the teacher's tap: may this page read the kept files again? */
  allow(jobId: string): Promise<boolean>;
  forget(jobId: string): Promise<void>;
}

export interface LarkEncoders {
  encode(transmitter: number, plan: unknown, span: ChunkSpan, files: Record<string, Blob>): Promise<EncodedChunk>;
  terminate(): void;
}

/** The files sent whole (larkRaw.ts, 5 Dec 2026). "unavailable": the server or Worker is older; use the parts. */
export interface LarkRawRunner {
  run(job: LarkJobRecord, layouts: TransmitterLayout[], files: Map<string, Blob>, opts: {
    shouldStop(): boolean;
    onState(transmitter: number, s: TxState): void;
    onDone?(transmitter: number): void;
    saved(path: string): { uploadId: string; parts: Record<number, string> } | null;
    save(path: string, s: { uploadId: string; parts: Record<number, string> } | null): void;
  }): Promise<Record<number, TxState> | "unavailable">;
}

export interface LarkQueueDeps {
  /** Send the files whole when the server takes them (else the 4-minute parts, as before). */
  raw?: LarkRawRunner;
  /**
   * Of these transmitters, the ones whose audio the server already holds whole (their files landed, or their mic
   * track is complete). Asked only when this device no longer has a job's files: 6 Dec 2026, Sun Class, the page
   * closed as mic 1's last piece landed, its own note still said "unfinished", and the next morning it asked the
   * teacher to choose five files again although the server had had them since the evening.
   */
  alreadyThere?(job: LarkJobRecord, transmitters: number[]): Promise<number[]>;
  store: LarkJobStore;
  keeper: LarkFileKeeper;
  /** runLarkPipeline (larkPipeline.ts). */
  runPipeline(jobs: LarkPipelineJob[], io: LarkPipelineIO, opts: LarkPipelineOptions): Promise<Record<number, TxState>>;
  /** larkConcurrency for this device. */
  concurrency(transmitters: number): { encoders: number; uploads: number; lanes: number };
  /** chunkPlan + encodePlan of one transmitter. */
  plan(layout: TransmitterLayout): { spans: ChunkSpan[]; plan: unknown };
  /** The server side of one job (everything but encode). */
  io(job: LarkJobRecord): Omit<LarkPipelineIO, "encode">;
  /** A pool of encode Workers. */
  encoders(size: number): LarkEncoders;
  /** The pipeline's word for the teacher's Pause (PAUSED_BY_TEACHER). */
  pausedByTeacher: string;
  /** A transmitter's upload was checked by the server: remember which device was which number. */
  onTransmitterDone?(job: LarkJobRecord, transmitter: number): void;
  /** chunkReload's flag: true while a job is running. */
  setBusy?(on: boolean): void;
  tryLock?(userId: string): Promise<boolean>;
  now?(): number;
}

/** A file the teacher picked, with what the browser gave for it. */
export interface PickedFile {
  key: string;
  file: Blob;
  name: string;
  relativePath: string;
  bytes: number;
  lastModified: number;
  transmitter: number;
  device: string | null;
  /** A FileSystemFileHandle, where the file was chosen with the browser's file picker that gives one. */
  handle?: unknown;
}

export interface AddInput {
  recordingId: string;
  label: string;
  layouts: TransmitterLayout[];
  files: PickedFile[];
}

/**
 * A value as plain data: primitives, arrays and plain objects, with every File or Blob, function, and any object
 * that is not a plain one (a file handle) left out. `found` counts the Files and Blobs dropped and their bytes.
 *
 * Why (10 Dec 2026): a job record is saved on the device at every step, and IndexedDB saves a File by COPYING its
 * bytes. The plug-and-go panel's layouts carried each recording's File (layoutTransmitter copies the file objects
 * it is given), so every save copied the transmitters' recordings onto the laptop's drive C: 25 GB by 10 Dec 2026.
 * Nothing that is saved may hold a File: `toRecord` passes the layouts through this.
 */
export function plainData<T>(value: T, found?: { copies: number; bytes: number }): T {
  const walk = (v: unknown): unknown => {
    if (v === null || typeof v !== "object") return typeof v === "function" ? undefined : v;
    if (typeof Blob !== "undefined" && v instanceof Blob) { if (found) { found.copies++; found.bytes += v.size; } return undefined; }
    if (Array.isArray(v)) return v.map((x) => { const y = walk(x); return y === undefined ? null : y; });
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) return undefined;
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) { const y = walk(x); if (y !== undefined) o[k] = y; }
    return o;
  };
  return walk(value) as T;
}

/** How long a finished import stays on the panel. */
export const DONE_KEPT_MS = 7 * 24 * 3600 * 1000;

/**
 * How long a job may hold the line without moving before the queue starts itself again (what a reload does).
 * 8 Dec 2026, Jupiter: transmitter 4 was found at 23:29 and sat "next" behind SKY 1, whose files had all been on the
 * server since 23:13; nothing moved until the page was reloaded. A job still sending (some transmitter not finished)
 * is never cut off: on a slow line 12 parts in flight can take 15 min before one lands (Mars, 7 Dec 2026).
 */
export const STUCK_ENDED_MS = 2 * 60 * 1000;
export const STUCK_CHECKING_MS = 10 * 60 * 1000;
/** So many tries on the spot (the connection is back, the app is in front again); after that only by the clock. */
export const MAX_AUTO_TRIES = 3;
/** And by the clock, with nobody there (2 Jan 2027): after 1, 5 and 15 minutes, then every 30 minutes. */
export const RETRY_AFTER_MS = [1, 5, 15, 30].map((m) => m * 60_000);
const retryWait = (tries: number) => RETRY_AFTER_MS[Math.min(Math.max(tries, 1), RETRY_AFTER_MS.length) - 1];

/** A transmitter that needs no more work. */
export const txEnded = (s: TxState | undefined) => s?.kind === "done" || s?.kind === "refused";

/** Name and size: how a file chosen again is matched to the one first chosen (the folder may be picked differently). */
export const sameFile = (a: { name: string; bytes: number }, b: { name: string; bytes: number }) => a.name === b.name && a.bytes === b.bytes;

const errText = (e: unknown) => String((e as { message?: unknown })?.message ?? e ?? "error");

export function makeLarkQueue(deps: LarkQueueDeps) {
  const nowFn = deps.now ?? (() => Date.now());
  let userId: string | null = null;
  let active = false;
  let holder = false;
  let gen = 0;
  let items: LarkJobItem[] = [];
  /** The files in hand, per job (key -> Blob): what this load picked or read back from the device. */
  const inHand = new Map<string, Map<string, Blob>>();
  const stopFlags = new Map<string, boolean>();
  /**
   * Transmitters plugged in while their lesson's upload runs (owner, 5 Dec 2026: "the teacher has to go after 20 mins
   * max"). Before, they waited for the running upload to END, so four transmitters plugged in one after another went
   * one after another (Mars 2 Dec, uploaded 5 Dec: 28 + 31 + 8 + 7 minutes). Now the running upload lets the parts on
   * their way finish, takes the newcomers in, and goes on with all of them together; the server's begin skips every
   * part it already confirmed, so nothing is sent twice.
   */
  const joining = new Map<string, AddInput>();
  /** While a job's whole-file run goes on: takes a joining transmitter into it at once (no stop, no restart). */
  const rawJoin = new Map<string, () => void>();
  let running: string | null = null;
  /** When the running job last changed (a part landed, a state moved): see `tick`. */
  let lastMove = 0;
  const listeners = new Set<() => void>();
  let chain: Promise<unknown> = Promise.resolve();

  const emit = () => {
    deps.setBusy?.(running != null);
    for (const l of [...listeners]) l();
  };
  const get = (id: string) => items.find((i) => i.id === id);
  const patch = (id: string, p: Partial<LarkJobItem>): LarkJobItem | null => {
    const cur = get(id);
    if (!cur) return null;
    const next = { ...cur, ...p };
    items = items.map((i) => (i.id === id ? next : i));
    if (id === running) lastMove = nowFn();
    emit();
    return next;
  };
  const toRecord = (i: LarkJobRecord): LarkJobRecord => ({
    // Plain data only: a File in here would be copied onto the device at every save (see plainData).
    id: i.id, userId: i.userId, recordingId: i.recordingId, label: i.label, layouts: plainData(i.layouts),
    files: i.files.map((f) => ({ ...f })), states: { ...i.states }, wanted: i.wanted, addedAt: i.addedAt, updatedAt: nowFn(),
    ...(typeof i.tries === "number" ? { tries: i.tries } : {}),
    ...(i.raw ? { raw: { ...i.raw } } : {}),
    ...(i.again?.length ? { again: [...i.again] } : {}),
  });
  const persist = (i: LarkJobRecord) => {
    const rec = toRecord(i);
    chain = chain.then(() => deps.store.put(rec)).catch((e) => console.warn("lark import: could not save the import on this device", e));
    return chain;
  };
  const allEnded = (i: LarkJobRecord) => i.layouts.every((l) => txEnded(i.states[l.transmitter]));
  const fresh = (r: LarkJobRecord): LarkJobItem => ({
    ...r, phase: allEnded(r) ? "done" : r.wanted === "pause" ? "paused" : "queued", pausing: false, missing: [], lanes: null, error: null,
  });

  /** The files a job still needs (those of transmitters not ended), from memory or the device. */
  async function gather(job: LarkJobItem): Promise<{ blobs: Map<string, Blob> } | { permission: true } | { missing: string[] }> {
    const want = new Set(job.layouts.filter((l) => !txEnded(job.states[l.transmitter])).map((l) => l.transmitter));
    const hand = inHand.get(job.id) ?? new Map<string, Blob>();
    inHand.set(job.id, hand);
    const missing: string[] = [];
    let permission = false;
    for (const f of job.files) {
      if (!want.has(f.transmitter) || hand.has(f.key)) continue;
      const got = f.kept === "none" ? null : await deps.keeper.open(job.id, f.key).catch(() => null);
      if (got === "permission") permission = true;
      else if (got) hand.set(f.key, got);
      else missing.push(f.relativePath);
    }
    if (missing.length) return { missing };
    if (permission) return { permission: true };
    return { blobs: hand };
  }

  /** Of these mics, mark done the ones the server already holds whole. True when any was. A server that cannot be asked
   *  leaves them open: the upload's own first step asks it again. */
  async function settle(id: string, txs: number[]): Promise<boolean> {
    const g = gen;
    const asked = get(id);
    if (!asked || !deps.alreadyThere || !txs.length) return false;
    const there = new Set(await deps.alreadyThere(asked, txs).catch(() => [] as number[]));
    const job = get(id);
    if (g !== gen || !job) return false;
    const settled = job.layouts.filter((l) => txs.includes(l.transmitter) && there.has(l.transmitter));
    const states = { ...job.states };
    for (const l of settled) {
      const was = states[l.transmitter] as { total?: number; done?: number } | undefined;
      states[l.transmitter] = { kind: "done", chunks: was?.total ?? was?.done ?? 0, minutes: Math.round(l.durationMs / 60000), raw: !!job.raw && Object.keys(job.raw).length > 0 };
    }
    if (!settled.length && !job.again) return false;
    await persist(patch(id, { states, again: undefined })!);
    return settled.length > 0;
  }

  /** Run the next job that wants to run, if none is running. */
  function pump() {
    if (!active || !holder || running) return;
    const next = items.find((i) => i.phase === "queued");
    if (next) void runJob(next.id);
  }

  async function runJob(id: string) {
    const g = gen;
    let job = get(id);
    if (!job || running) return;
    running = id;
    lastMove = nowFn();
    patch(id, { phase: "checking_files", error: null, missing: [] });
    try {
      if (job.again?.length && deps.alreadyThere) {
        await settle(id, job.again);
        if (g !== gen) return;
        job = get(id);
        if (!job) return;
        if (allEnded(job)) { await finished(id); return; }
      }
      let files = await gather(job);
      if (g !== gen) return;
      job = get(id);
      if (!job) return;
      if (("missing" in files || "permission" in files) && deps.alreadyThere) {
        // Before the teacher is asked for anything: the server may have had it all along.
        const open = job.layouts.filter((l) => !txEnded(job!.states[l.transmitter]));
        const settled = await settle(id, open.map((l) => l.transmitter));
        if (g !== gen) return;
        job = get(id);
        if (!job) return;
        if (settled) {
          if (allEnded(job)) { await finished(id); return; }
          files = await gather(job);
          if (g !== gen) return;
          job = get(id);
          if (!job) return;
        }
      }
      if ("missing" in files) { patch(id, { phase: "needs_files", missing: files.missing }); return; }
      if ("permission" in files) { patch(id, { phase: "needs_permission" }); return; }
      if (job.wanted === "pause") { patch(id, { phase: "paused" }); return; }
      if (joining.has(id)) { await takeIn(id); return; }

      let todo = job.layouts.filter((l) => !txEnded(job!.states[l.transmitter]));
      if (!todo.length) { await finished(id); return; }
      if (deps.raw) {
        // The files whole (owner, 5 Dec 2026). A server from before that answers "unavailable": the parts below.
        // A transmitter found while this runs joins it AT ONCE, on the same gate (Mars, 7 Dec 2026: mic 3 started
        // alone; mics 1 and 2 joining stopped it, and the restart waited up to 15 min for parts already sent, so
        // nothing moved). The run is no longer stopped for a joiner; only Pause stops it.
        stopFlags.set(id, false);
        patch(id, { phase: "running", pausing: false, lanes: { encoders: 0, uploads: 12 } });
        let lastSaved = "";
        let out = {} as Record<number, TxState> | "unavailable";
        const rawOpts: Parameters<NonNullable<typeof deps.raw>["run"]>[3] = {
          shouldStop: () => g !== gen || stopFlags.get(id) === true,
          onState: (tx, s) => {
            if (g !== gen) return;
            const cur = get(id);
            if (!cur) return;
            const next = patch(id, { states: { ...cur.states, [tx]: s } });
            const mark = JSON.stringify(Object.values(next!.states).map((v) => [v.kind, (v as { done?: number }).done ?? null]));
            if (mark !== lastSaved) { lastSaved = mark; void persist(next!); }
          },
          onDone: (tx) => {
            const cur = get(id);
            if (cur) { try { deps.onTransmitterDone?.(cur, tx); } catch { /* a convenience */ } }
          },
          saved: (path) => get(id)?.raw?.[path] ?? null,
          save: (path, st) => {
            const cur = get(id);
            if (!cur) return;
            const raw = { ...(cur.raw ?? {}) };
            if (st) raw[path] = { uploadId: st.uploadId, parts: { ...st.parts } }; else delete raw[path];
            const next = patch(id, { raw });
            if (next) void persist(next);
          },
        };
        const runRaw = async (lays: TransmitterLayout[]) => {
          try {
            const cur = get(id);
            if (!cur || !lays.length) return;
            const r = await deps.raw!.run(cur, lays, files.blobs, rawOpts);
            if (r === "unavailable") out = "unavailable";
          } catch (e) {
            const cur = get(id);
            if (cur) {
              const states = { ...cur.states };
              for (const l of lays) {
                const s = states[l.transmitter];
                if (!txEnded(s)) states[l.transmitter] = { kind: "paused", done: (s as { done?: number })?.done ?? 0, total: (s as { total?: number })?.total ?? 0, error: errText(e) };
              }
              patch(id, { states });
            }
          }
        };
        const runs: Promise<void>[] = [runRaw(todo)];
        let joinChain = Promise.resolve();
        const join = () => {
          joinChain = joinChain.then(async () => {
            const input = joining.get(id);
            if (!input || g !== gen || stopFlags.get(id)) return;
            const newTx = new Set(input.layouts.map((l) => l.transmitter));
            await takeIn(id);
            const cur = get(id);
            if (!cur || g !== gen) return;
            patch(id, { phase: "running", lanes: { encoders: 0, uploads: 12 } });
            runs.push(runRaw(cur.layouts.filter((l) => newTx.has(l.transmitter) && !txEnded(cur.states[l.transmitter]))));
          });
          runs.push(joinChain);
        };
        rawJoin.set(id, join);
        if (joining.has(id)) join();
        try { for (let i = 0; i < runs.length; i++) await runs[i]; } finally { rawJoin.delete(id); }
        if (out !== "unavailable") {
          if (g !== gen) return;
          const cur = get(id);
          if (!cur) return;
          await persist(cur);
          if (joining.has(id) && cur.wanted === "run") { await takeIn(id); return; }
          if (allEnded(cur)) { await finished(id); return; }
          const stoppedBy = Object.values(cur.states).find((s) => s.kind === "paused" && s.error !== deps.pausedByTeacher) as { error: string } | undefined;
          const nextTries = cur.wanted === "pause" || !stoppedBy ? (cur.tries ?? 0) : (cur.tries ?? 0) + 1;
          const updated = patch(id, {
            phase: "paused",
            pausing: false,
            lanes: null,
            tries: nextTries,
            retryAt: cur.wanted !== "pause" && stoppedBy ? nowFn() + retryWait(nextTries) : null,
            error: cur.wanted === "pause" ? null : stoppedBy?.error ?? null,
          });
          if (updated) await persist(updated);
          return;
        }
      }
      // A transmitter may have joined during the whole-file try: the parts take everyone still to do.
      job = get(id);
      if (!job) return;
      todo = job.layouts.filter((l) => !txEnded(job!.states[l.transmitter]));
      const c = deps.concurrency(todo.length);
      const pool = deps.encoders(c.encoders);
      const byTx = new Map<number, { plan: unknown; files: Record<string, Blob> }>();
      const jobs: LarkPipelineJob[] = [];
      for (const l of todo) {
        const p = deps.plan(l);
        const fs: Record<string, Blob> = {};
        for (const f of job.files) if (f.transmitter === l.transmitter) { const b = files.blobs.get(f.key); if (b) fs[f.key] = b; }
        byTx.set(l.transmitter, { plan: p.plan, files: fs });
        jobs.push({ transmitter: l.transmitter, spans: p.spans });
      }
      stopFlags.set(id, joining.has(id));
      patch(id, { phase: "running", pausing: false, lanes: { encoders: c.encoders, uploads: c.uploads } });
      const io: LarkPipelineIO = {
        ...deps.io(job),
        encode: (tx, span) => pool.encode(tx, byTx.get(tx)!.plan, span, byTx.get(tx)!.files),
      };
      let lastSaved = "";
      try {
        await deps.runPipeline(jobs, io, {
          encoders: c.encoders, uploads: c.uploads, lanes: c.lanes,
          shouldStop: () => g !== gen || stopFlags.get(id) === true,
          onState: (tx, s) => {
            if (g !== gen) return;
            const cur = get(id);
            if (!cur) return;
            const next = patch(id, { states: { ...cur.states, [tx]: s } });
            // Saved when a part lands or a transmitter changes state, not on every note.
            const mark = JSON.stringify(Object.values(next!.states).map((v) => [v.kind, (v as { done?: number }).done ?? null]));
            if (mark !== lastSaved) { lastSaved = mark; void persist(next!); }
          },
          onDone: (tx) => {
            const cur = get(id);
            if (cur) { try { deps.onTransmitterDone?.(cur, tx); } catch { /* a convenience */ } }
          },
        });
      } catch (e) {
        // runLarkPipeline settles every transmitter itself; this only guards against a bug in it.
        const cur = get(id);
        if (cur) {
          const states = { ...cur.states };
          for (const l of todo) {
            const s = states[l.transmitter];
            if (s?.kind === "working") states[l.transmitter] = { kind: "paused", done: s.done, total: s.total, error: errText(e) };
          }
          patch(id, { states });
        }
      } finally {
        pool.terminate();
      }
      if (g !== gen) return;
      const cur = get(id);
      if (!cur) return;
      await persist(cur);
      if (joining.has(id) && cur.wanted === "run") { await takeIn(id); return; }
      if (allEnded(cur)) { await finished(id); return; }
      const stoppedBy = Object.values(cur.states).find((s) => s.kind === "paused" && s.error !== deps.pausedByTeacher) as { error: string } | undefined;
      const nextTries = cur.wanted === "pause" || !stoppedBy ? (cur.tries ?? 0) : (cur.tries ?? 0) + 1;
      const updated = patch(id, {
        phase: "paused",
        pausing: false,
        lanes: null,
        tries: nextTries,
        retryAt: cur.wanted !== "pause" && stoppedBy ? nowFn() + retryWait(nextTries) : null,
        error: cur.wanted === "pause" ? null : stoppedBy?.error ?? null,
      });
      if (updated) await persist(updated);
    } finally {
      if (running === id) running = null;
      stopFlags.delete(id);
      if (g === gen) { emit(); pump(); }
    }
  }

  /** The transmitters that joined (see `joining`): added to the job, which goes back in the line to run at once. */
  async function takeIn(id: string) {
    const input = joining.get(id);
    joining.delete(id);
    const cur = get(id);
    if (!input || !cur) return;
    const newTx = new Set(input.layouts.map((l) => l.transmitter));
    const hand = inHand.get(id) ?? new Map<string, Blob>();
    inHand.set(id, hand);
    const total = [...cur.files.filter((f) => !newTx.has(f.transmitter)), ...input.files].reduce((n, f) => n + f.bytes, 0);
    const files: LarkJobFile[] = cur.files.filter((f) => !newTx.has(f.transmitter));
    for (const f of input.files) {
      hand.set(f.key, f.file);
      const kept = await deps.keeper.keep(id, f.key, f.file, f.handle, total).catch(() => "none" as KeptAs);
      files.push({ key: f.key, name: f.name, relativePath: f.relativePath, bytes: f.bytes, lastModified: f.lastModified, transmitter: f.transmitter, device: f.device, kept });
    }
    const states: Record<number, TxState> = {};
    for (const [tx, s] of Object.entries(cur.states)) {
      if (newTx.has(Number(tx))) continue;
      // Stopped only to take the newcomers in: not the teacher's Pause, not a problem.
      states[Number(tx)] = s.kind === "paused" && s.error === deps.pausedByTeacher ? { kind: "working", done: s.done, total: s.total, note: "" } : s;
    }
    const next = patch(id, {
      layouts: [...cur.layouts.filter((l) => !newTx.has(l.transmitter)), ...input.layouts].sort((a, b) => a.transmitter - b.transmitter),
      files, states, phase: "queued", pausing: false, lanes: null, error: null, missing: [],
    });
    if (next) await persist(next);
  }

  /** Every transmitter is done or refused: the files are not needed any more. The job stays for the panel to show. */
  async function finished(id: string) {
    const cur = get(id);
    if (!cur) return;
    inHand.delete(id);
    await deps.keeper.forget(id).catch(() => {});
    const next = patch(id, { phase: "done", pausing: false, lanes: null, error: null, files: cur.files.map((f) => ({ ...f, kept: "none" as KeptAs })) });
    if (next) await persist(next);
  }

  function stopInternal() {
    gen++;
    for (const k of stopFlags.keys()) stopFlags.set(k, true);
    active = false;
    holder = false;
    userId = null;
    items = [];
    inHand.clear();
    joining.clear();
    running = null;
    emit();
  }

  /** Begin for a signed-in person: their saved imports are picked up again (by the one tab that holds the queue). */
  async function start(uid: string): Promise<void> {
    if (active && userId === uid) return;
    stopInternal();
    userId = uid;
    active = true;
    const g = ++gen;
    const got = deps.tryLock ? await deps.tryLock(uid).catch(() => true) : true;
    if (g !== gen) return;
    holder = got;
    let rows: LarkJobRecord[] = [];
    try { rows = await deps.store.list(uid); } catch (e) { console.warn("lark import: could not read the saved imports", e); }
    if (g !== gen) return;
    // A finished import is shown for a week, then forgotten.
    const old = rows.filter((r) => allEnded(r) && nowFn() - r.updatedAt > DONE_KEPT_MS);
    if (holder) for (const r of old) chain = chain.then(() => deps.store.delete(r.id)).catch(() => {});
    // A record saved before 10 Dec 2026 may still carry Files (see plainData): they are not kept in memory, so the
    // browser can delete its copies once store.ts scrubLarkCopies has rewritten the record.
    rows = rows.filter((r) => !old.includes(r)).map((r) => ({ ...r, layouts: plainData(r.layouts) }));
    const known = new Set(items.map((i) => i.id));
    const loaded = rows.filter((r) => !known.has(r.id)).map((r) => {
      const it = fresh(r);
      // A part that was "working" when the page went is not working now.
      for (const [tx, s] of Object.entries(it.states)) {
        if (s.kind === "working") it.states[Number(tx)] = { kind: "paused", done: s.done, total: s.total, error: "the page was closed or reloaded" };
      }
      return holder ? it : { ...it, phase: it.phase === "done" ? "done" : "elsewhere" } as LarkJobItem;
    });
    if (loaded.length) { items = [...items, ...loaded].sort((a, b) => a.addedAt - b.addedAt); emit(); }
    pump();
  }

  function stop() { stopInternal(); }

  /**
   * Upload these transmitters for this recording. Returns once the job is saved; the work then goes on outside any
   * page. A job already there for the recording (paused, waiting for files) is replaced; one running is not.
   */
  async function add(input: AddInput): Promise<void> {
    if (!active || !userId) throw new Error("Please sign in again.");
    if (!holder) throw new Error("Another tab of this browser is adding Lark mics: carry on there.");
    const id = input.recordingId;
    const old = get(id);
    if (old && (old.phase === "running" || old.phase === "checking_files")) {
      // A transmitter of this upload that is not finished cannot be given again while it runs.
      const busyTx = new Set(old.layouts.filter((l) => !txEnded(old.states[l.transmitter])).map((l) => l.transmitter));
      const before = joining.get(id);
      if (before) for (const l of before.layouts) busyTx.add(l.transmitter);
      if (!input.layouts.length || input.layouts.some((l) => busyTx.has(l.transmitter))) throw new Error("These mics are already on their way.");
      joining.set(id, before ? {
        ...input,
        layouts: [...before.layouts, ...input.layouts],
        files: [...before.files, ...input.files],
      } : input);
      const join = rawJoin.get(id);
      if (join) join(); else stopFlags.set(id, true);
      emit();
      return;
    }
    if (old) { inHand.delete(id); await deps.keeper.forget(id).catch(() => {}); }
    const total = input.files.reduce((n, f) => n + f.bytes, 0);
    const hand = new Map<string, Blob>();
    const files: LarkJobFile[] = [];
    for (const f of input.files) {
      hand.set(f.key, f.file);
      const kept = await deps.keeper.keep(id, f.key, f.file, f.handle, total).catch(() => "none" as KeptAs);
      files.push({ key: f.key, name: f.name, relativePath: f.relativePath, bytes: f.bytes, lastModified: f.lastModified, transmitter: f.transmitter, device: f.device, kept });
    }
    inHand.set(id, hand);
    // A mic sent again is sent again (31 Dec 2026): this device's old "done" used to be kept, so a copy the server had
    // lost or refused was never uploaded. Whether it is still needed is asked of the server when the job runs.
    const states: Record<number, TxState> = {};
    const again = input.layouts.map((l) => l.transmitter).filter((tx) => old?.states[tx]?.kind === "done" || old?.again?.includes(tx));
    const rec: LarkJobRecord = {
      id, userId, recordingId: input.recordingId, label: input.label, layouts: input.layouts, files, states,
      wanted: "run", tries: 0, addedAt: old?.addedAt ?? nowFn(), updatedAt: nowFn(),
      ...(again.length ? { again } : {}),
    };
    const item = fresh(rec);
    items = old ? items.map((i) => (i.id === id ? item : i)) : [...items, item];
    emit();
    await persist(rec);
    pump();
  }

  /**
   * Files chosen again for a job that waits for them: matched by name and size. Returns the paths still missing.
   * When nothing is missing the job carries on.
   */
  function provide(id: string, picked: { file: Blob; name: string; bytes: number }[]): string[] {
    const cur = get(id);
    if (!cur) return [];
    const hand = inHand.get(id) ?? new Map<string, Blob>();
    inHand.set(id, hand);
    for (const f of cur.files) {
      if (hand.has(f.key)) continue;
      const m = picked.find((p) => sameFile(p, f));
      if (m) hand.set(f.key, m.file);
    }
    const want = new Set(cur.layouts.filter((l) => !txEnded(cur.states[l.transmitter])).map((l) => l.transmitter));
    const missing = cur.files.filter((f) => want.has(f.transmitter) && !hand.has(f.key)).map((f) => f.relativePath);
    if (cur.phase === "needs_files") {
      if (missing.length) patch(id, { missing });
      else { patch(id, { phase: "queued", missing: [], wanted: "run" }); pump(); }
    }
    return missing;
  }

  /** "Allow" (inside the teacher's tap): read the kept files again, then carry on. */
  async function allow(id: string): Promise<boolean> {
    const cur = get(id);
    if (!cur) return false;
    const ok = await deps.keeper.allow(id).catch(() => false);
    if (ok && get(id)?.phase === "needs_permission") { patch(id, { phase: "queued" }); pump(); }
    return ok;
  }

  /** "Pause": the parts on their way finish first; nothing new starts. */
  function pause(id: string) {
    const cur = get(id);
    if (!cur || cur.phase === "done") return;
    const next = patch(id, { wanted: "pause", ...(cur.phase === "running" ? { pausing: true } : { phase: "paused" as LarkJobPhase }) });
    if (cur.phase === "running") stopFlags.set(id, true);
    if (next) void persist(next);
  }

  /** "Continue". */
  function resume(id: string) {
    const cur = get(id);
    if (!cur || cur.phase === "running" || cur.phase === "checking_files" || cur.phase === "done" || cur.phase === "elsewhere") return;
    const next = patch(id, { wanted: "run", tries: 0, phase: "queued", error: null });
    if (next) void persist(next);
    pump();
  }

  /** The connection is back, or the app is in front again: an import that stopped after its tries goes again (up to MAX_AUTO_TRIES). */
  function retryAll() {
    let any = false;
    for (const i of items) {
      if (i.phase === "paused" && i.wanted === "run" && i.error && (i.tries ?? 0) < MAX_AUTO_TRIES) {
        patch(i.id, { phase: "queued", error: null });
        any = true;
      }
    }
    if (any) pump();
  }

  /**
   * Called every minute by `tick`: an upload that stopped on a fault goes again when its wait is over, with nobody at
   * the laptop. A failing one waits longer each time, so it never keeps the others from running. Never one a person
   * paused.
   */
  function retryDue() {
    if (!active || !holder) return;
    let any = false;
    for (const i of items) {
      if (i.phase === "paused" && i.wanted === "run" && i.error && i.retryAt != null && nowFn() >= i.retryAt) {
        patch(i.id, { phase: "queued", error: null, retryAt: null });
        any = true;
      }
    }
    if (any) pump();
  }

  /**
   * Called every minute: a job that holds the line while another waits, and has not moved for a while although it has
   * nothing left to send (or is stuck checking its files), is let go: the queue starts again from what this device
   * saved, exactly as a reload does, so the waiting job runs. Returns true when it did.
   */
  function tick(): boolean {
    retryDue();
    if (!active || !holder || !running || !userId) return false;
    if (!items.some((i) => i.phase === "queued")) return false;
    const cur = get(running);
    const idle = nowFn() - lastMove;
    const stuck = !cur
      || (cur.phase !== "running" && cur.phase !== "checking_files" && idle >= STUCK_ENDED_MS)
      || (allEnded(cur) && idle >= STUCK_ENDED_MS)
      || (cur.phase === "checking_files" && idle >= STUCK_CHECKING_MS);
    if (!stuck) return false;
    console.warn(`lark import: ${cur?.label ?? running} held the queue for ${Math.round(idle / 1000)} s without moving; starting the queue again`);
    const uid = userId;
    stopInternal();
    void start(uid);
    return true;
  }

  /** Take a job off this device (done, or the teacher starts over). Not while it runs. */
  async function dismiss(id: string): Promise<void> {
    const cur = get(id);
    if (!cur || cur.phase === "running" || cur.phase === "checking_files") return;
    items = items.filter((i) => i.id !== id);
    inHand.delete(id);
    emit();
    await deps.keeper.forget(id).catch(() => {});
    chain = chain.then(() => deps.store.delete(id)).catch(() => {});
    await chain;
  }

  return {
    start,
    stop,
    add,
    provide,
    allow,
    pause,
    resume,
    retryAll,
    tick,
    dismiss,
    /** Transmitters plugged in while this lesson's upload runs, about to be taken into it. */
    joiningOf: (id: string): number[] => (joining.get(id)?.layouts ?? []).map((l) => l.transmitter),
    /** True while a job's parts are being made and uploaded in this tab. */
    busy: () => running != null && get(running)?.phase === "running",
    /** True when this window is the one that runs the uploads. */
    holds: () => active && holder,
    snapshot: (): readonly LarkJobItem[] => items,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  };
}

export type LarkQueue = ReturnType<typeof makeLarkQueue>;
