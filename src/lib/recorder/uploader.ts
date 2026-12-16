// Register -> upload -> confirm, exactly as the contract says
// (C1-revision "Contract for C2", step 4; C1-architecture 5.5):
//
//   captured   --recorder_register_chunk-->  registered (the server chose the path)
//   registered --storage upload (upsert:false)--> uploaded ("already exists" = success so far)
//   uploaded   --download, SHA-256, recorder_confirm_chunk--> confirmed
//
// Every step is safe to repeat; a retried chunk is never duplicated (the seq
// is the key on both sides, and the same bytes register to the same row).
// Per track, chunks are REGISTERED in seq order, so a permanent refusal at
// seq k can never leave a hole below a registered k+1 - a hole would make
// `complete` impossible (chunk_count must equal max(seq) + 1).
//
// Lanes (owner, 1 Dec 2026). A chunk took 5-9 s on a good day and 90 s to 50
// minutes on bad evenings, the lag growing through the lesson: one chunk moved
// at a time per track, and a failed step's backoff (up to 60 s) held the whole
// track behind it; registration waited behind the uploads too (1 Dec, room
// track: a median 422 s after the chunk ended), while the server takes a
// recording over when nothing is registered for 120 s and a chunk registered
// 10 min after it ends is "late". So, per track:
//   - registration is its own lane: one chunk at a time, lowest seq first,
//     never past a missing seq (isHeld / firstMissing / endTrackAt), and it
//     never waits for an upload, a read-back or another chunk's backoff: while
//     anything is in flight the pass looks for newly cut chunks every
//     `rescanMs`;
//   - up to 3 chunks at once go upload -> read-back -> confirm, oldest first.
//     The number halves after a failed try and grows back by one with each
//     confirmed chunk (1 to 3, like the Lark import's pool). A failing chunk
//     waits its own backoff (at most 15 s) and holds nothing else. A lane holds
//     one chunk's bytes at a time.
//   - before every leg a lane looks again: HALTING or offline stops every lane
//     of the recording (no new call starts; what is in flight finishes), and a
//     track ended at seq k (a TRACK_ENDING refusal, a hole) starts no leg of a
//     chunk >= k - not even the confirm of one already uploaded.
//   - after `maxPassMs` a pass starts no new upload, lets what is in flight
//     finish, and ends, so the page hears progress; registration goes on until
//     then.
// Both tracks run side by side.
//
// Confirms can now land out of seq order. That is safe: finalize runs only when
// nothing is pending, and counts the contiguous confirmed run from 0. The one
// way a confirm of k+1 could beat a refusal of k is a TRACK_ENDING refusal at
// k's upload / read-back / confirm (the server's ending refusals all come from
// recorder_register_chunk, which stays in seq order, so this does not happen
// today); then k itself is registered and not counted, so finalize reports
// complete_refused exactly as it did when k+1 was registered early, and the
// lanes stop before any further leg of a chunk >= k.
//
// The time of every leg and every failed try is kept per recording
// (uploadStats.ts): UploadProgress.stats, and the backend's optional
// saveUploadStats (class_recordings.client_info.upload_stats) at most every
// 2 minutes, plus once when a stopped recording has nothing left to send.
//
// Nothing here deletes bytes. That happens only after the server row is
// `complete` (controller.finalize), and only for confirmed chunks.

import type { ChunkMeta, LocalRecording, TrackRole } from "./types";
import type { RecorderBackend } from "./backend";
import type { RecorderStore } from "./store";
import { RecorderError, toRecorderError, type ServerRefusal } from "./errors";
import { backoffDelay } from "./backoff";
import { checkChunkLocally } from "./chunkMath";
import { sha256Hex } from "./hash";
import { UploadStatsCollector, type UploadStats, type UploadStep } from "./uploadStats";

export interface UploadProgress {
  recordingId: string;
  total: number;
  confirmed: number;
  pending: number;
  refused: number;
  bytesPending: number;
  offline: boolean;
  /** Earliest time something is worth retrying (epoch ms), or null. */
  nextWakeAt: number | null;
  lastError: RecorderError | null;
  /** The recording cannot take audio any more (abandoned, not ours...). */
  halted: ServerRefusal | null;
  /** Unregistered chunks: their rows have not reached the server yet. */
  unregistered: number;
  /**
   * "Uploaded too late to count as a live recording" (revision 2 wording).
   * Chunks registered after the tolerance; they are still uploaded and kept.
   */
  late: number;
  lateMs: number;
  /** Ruling (a): chunks the server stored but flagged below the byte floor (silence): never evidence. */
  belowFloor?: number;
  /** C2 revision (B4): the Stop has not reached the server yet (it is being retried). Set by the controller. */
  stopPending?: boolean;
  /** The server refused the Stop for good (with its message). Set by the controller. */
  stopRefused?: string | null;
  /** C2 revision (M3): chunks held in memory because the browser would not store them yet. Set by the controller. */
  heldInMemory?: number;
  /** 1 Dec 2026: how long each leg takes, failures, throughput and lag (uploadStats.ts); absent until something was measured. */
  stats?: UploadStats;
}

export interface UploaderOptions {
  now?: () => number;
  random?: () => number;
  /** Longest wait before a failed chunk is tried again (default 15 s). */
  maxBackoffMs?: number;
  /** Fallback when the row has no late_after_ms: registered later than the chunk end + this is "late" (default 10 min). */
  lateToleranceMs?: number;
  onChunk?: (c: ChunkMeta) => void;
  onError?: (e: RecorderError, c?: ChunkMeta) => void;
  /**
   * C2 revision (M3): is this (track, seq) still on its way into the store
   * (held in memory)? Then a later seq waits instead of the gap being taken
   * for a hole.
   */
  isHeld?: (recordingId: string, track: TrackRole, seq: number) => boolean;
  /** Upload lanes per track at most (default 3). */
  maxLanes?: number;
  /** While anything is in flight, how often the pass looks for newly cut chunks (default 1 s). */
  rescanMs?: number;
  /** After this long a pass starts no new upload and ends once those in flight are done (default 2 min). */
  maxPassMs?: number;
  /** A monotonic clock for timing the legs (default performance.now). */
  perfNow?: () => number;
  /** Least time between two saves of the timings to the server (default 2 min). */
  statsEveryMs?: number;
  /** A register or confirm call that has not answered in this long is given up and tried again (default 60 s). */
  callTimeoutMs?: number;
}

/**
 * Refusals after which no later chunk of the track can be accepted either.
 * (below_byte_floor stays here for an old server; the revised server flags
 * such a chunk instead of refusing it - ruling (a) - and refuses only < 40 bytes.)
 */
const TRACK_ENDING: ServerRefusal[] = ["stop_requested", "after_stop", "after_window", "span_too_long", "below_byte_floor", "conflicting_chunk"];
/** Refusals that stop the whole recording. */
const HALTING: ServerRefusal[] = ["recording_closed", "not_your_recording", "not_started", "no_longer_teaching"];
const TRACK_ROLES: TrackRole[] = ["teacher", "room"];

/**
 * 10 Dec 2026: register and confirm are small RPCs through supabase-js, which has no time limit of its own. On
 * 8 Dec 2026 the database froze for 21 minutes and calls waited on it; one hung register held the track's
 * registration lane, and with it the pass every later run() shares, so nothing of the recording moved until the
 * call came back. A call that has not answered in `ms` now fails as "the server did not answer" and is tried again
 * on the chunk's backoff. Both are safe to repeat (the same bytes register to the same row; a confirmed chunk
 * confirms again as true), so a late answer to the cut call changes nothing. 60 s is long for a small call and
 * shorter than the 120 s with nothing registered after which the server takes a recording over. Uploads and
 * read-backs are not limited here: the file store cuts those itself, after a time that grows with the size.
 */
function callLimit<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new RecorderError("server_unavailable", `The server did not answer in time (${Math.round(ms / 1000)} s): it is tried again`, { retryable: true })), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

type PassState = { offline: boolean; lastError: RecorderError | null; halted: ServerRefusal | null };

export class Uploader {
  private now: () => number;
  private random: () => number;
  private perf: () => number;
  private running = new Map<string, Promise<UploadProgress>>();
  private lateToleranceMs: number;
  private maxLanes: number;
  private rescanMs: number;
  private maxPassMs: number;
  private statsEveryMs: number;
  private callTimeoutMs: number;
  /** Upload lanes per `${recording}|${track}`: maxLanes at first, halved by a failed try, +1 per confirmed chunk. */
  private laneLimit = new Map<string, number>();
  /** Where a track ended (`${recording}|${track}`), known here at once - before the store has it. */
  private ended = new Map<string, { seq: number; reason: string }>();
  private stats = new Map<string, { c: UploadStatsCollector; savedVersion: number; savedAt: number }>();
  /** Saves of the timings, one after another (an older one never lands last). */
  private saving: Promise<void> = Promise.resolve();
  /** The uploader's own read-change-write of a recording row, one at a time. */
  private recWrites: Promise<void> = Promise.resolve();
  /** Waiting passes, woken when run() is asked again. */
  private wakers = new Map<string, Set<() => void>>();

  constructor(private store: RecorderStore, private backend: RecorderBackend, private o: UploaderOptions = {}) {
    this.now = o.now ?? (() => Date.now());
    this.lateToleranceMs = o.lateToleranceMs ?? 10 * 60000;
    this.random = o.random ?? Math.random;
    this.perf = o.perfNow ?? (typeof performance !== "undefined" && typeof performance.now === "function" ? () => performance.now() : () => Date.now());
    this.maxLanes = Math.max(1, Math.floor(o.maxLanes ?? 3));
    this.rescanMs = Math.max(1, o.rescanMs ?? 1000);
    this.maxPassMs = Math.max(1, o.maxPassMs ?? 2 * 60000);
    this.statsEveryMs = Math.max(0, o.statsEveryMs ?? 2 * 60000);
    this.callTimeoutMs = Math.max(1, o.callTimeoutMs ?? 60000);
  }

  /** One pass over a recording; concurrent calls for the same recording share the pass. */
  run(recordingId: string): Promise<UploadProgress> {
    const have = this.running.get(recordingId);
    if (have) { this.wake(recordingId); return have; }
    const p = this.pass(recordingId).finally(() => this.running.delete(recordingId));
    this.running.set(recordingId, p);
    return p;
  }

  /** Upload lanes per track right now (1 to maxLanes). */
  lanes(recordingId: string): Record<TrackRole, number> {
    return {
      teacher: this.laneLimit.get(`${recordingId}|teacher`) ?? this.maxLanes,
      room: this.laneLimit.get(`${recordingId}|room`) ?? this.maxLanes,
    };
  }

  /** Clear cached track-end markers when a closed recording is reopened for late rescue. */
  clearTrackEnds(recordingId: string): void {
    for (const t of TRACK_ROLES) this.ended.delete(`${recordingId}|${t}`);
  }

  private async pass(recordingId: string): Promise<UploadProgress> {
    const rec = await this.store.getRecording(recordingId);
    if (!rec) throw new RecorderError("internal", `no local recording ${recordingId}`);
    const state: PassState = { offline: false, lastError: null, halted: null };
    // C2 round 3: nothing is registered before the server knows where its start sits on the timeline.
    if (rec.startedAtServer && rec.preStartAcked !== false) {
      const uploadsUntil = this.perf() + this.maxPassMs;
      await Promise.all(TRACK_ROLES.map((t) => this.track(rec, t, state, uploadsUntil)));
    }
    const p = await this.progress(recordingId, state);
    await this.saveStats(recordingId, p);
    return p;
  }

  async progress(recordingId: string, state: { offline: boolean; lastError: RecorderError | null; halted: ServerRefusal | null } = { offline: false, lastError: null, halted: null }): Promise<UploadProgress> {
    const chunks = await this.store.listChunks(recordingId);
    const open = chunks.filter((c) => c.state !== "confirmed" && c.state !== "refused");
    const waits = open.map((c) => c.nextAttemptAt ?? 0).filter((t) => t > 0);
    const now = this.now();
    const st = this.stats.get(recordingId);
    const oldest = open.reduce<number | null>((m, c) => (m === null || c.createdAt < m ? c.createdAt : m), null);
    return {
      recordingId,
      total: chunks.length,
      confirmed: chunks.filter((c) => c.state === "confirmed").length,
      pending: open.length,
      refused: chunks.filter((c) => c.state === "refused").length,
      bytesPending: open.reduce((s, c) => s + c.byteSize, 0),
      offline: state.offline,
      nextWakeAt: open.length ? (waits.length ? Math.min(...waits) : now) : null,
      lastError: state.lastError,
      halted: state.halted,
      unregistered: chunks.filter((c) => c.state === "captured").length,
      late: chunks.filter((c) => c.late).length,
      lateMs: chunks.filter((c) => c.late).reduce((s, c) => s + (c.tEndMs - c.tStartMs), 0),
      belowFloor: chunks.filter((c) => c.belowFloor).length,
      ...(st ? { stats: st.c.summary(now, { oldestOpenAt: oldest, lanes: this.lanes(recordingId) }) } : {}),
    };
  }

  /** The first seq missing below `upTo` in a track's local chunks (a hole), or null. */
  private firstMissing(chunks: ChunkMeta[], upTo: number): number | null {
    const have = new Set(chunks.map((c) => c.seq));
    for (let s = 0; s < upTo; s++) if (!have.has(s)) return s;
    return null;
  }

  /**
   * One track: the registration lane and the upload lanes, until nothing is in
   * flight and nothing is due. Register EARLY, upload when possible (revision
   * 2): a chunk only counts as evidence if its row reaches the server within
   * its capture time + a tolerance, so every captured chunk is registered as
   * soon as it can be - registering is one small call - and the uploads (the
   * big part) follow, oldest first, beside it.
   */
  private async track(rec: LocalRecording, track: TrackRole, state: PassState, uploadsUntil: number) {
    const key = `${rec.id}|${track}`;
    const inflight = new Map<number, Promise<void>>();
    const lane0: { reg: { seq: number; done: Promise<void> } | null; failure: unknown } = { reg: null, failure: undefined };
    const due = (c: ChunkMeta) => (c.nextAttemptAt ?? 0) <= this.now();
    const fail = (e: unknown) => { if (lane0.failure === undefined) lane0.failure = e ?? new Error("upload lane failed"); };
    try {
      for (;;) {
        if (state.offline || state.halted || lane0.failure !== undefined) break;
        const fresh = (await this.store.getRecording(rec.id)) ?? rec;
        const info = fresh.tracks.find((t) => t.track === track);
        if (info?.refusedFromSeq !== undefined) this.noteEnd(key, info.refusedFromSeq, info.refusedReason ?? "unknown");
        const end = this.ended.get(key);
        const chunks = (await this.store.listChunks(rec.id)).filter((c) => c.track === track).sort((a, b) => a.seq - b.seq);
        const open = chunks.filter((c) => c.state !== "confirmed" && c.state !== "refused");
        const busy = (seq: number) => inflight.has(seq) || lane0.reg?.seq === seq;
        // The track ended at end.seq: nothing from there counts. A chunk still on
        // its way finishes the call it is in (and starts no other); then it goes too.
        const beyond = end ? open.find((c) => c.seq >= end.seq && !busy(c.seq)) : undefined;
        if (beyond) { await this.refuse(fresh, beyond, end!.reason as ServerRefusal, false); continue; }

        // 1. Registration: its own lane, the lowest unregistered chunk (seq order keeps the server's rows contiguous).
        if (!lane0.reg) {
          const reg = open.find((c) => c.state === "captured");
          if (reg) {
            // C2 revision (M3): never register k+1 while k is missing locally. A
            // seq still held in memory waits; one that is gone is a hole, and the
            // track ends there, so the part before it can still complete.
            const missing = this.firstMissing(chunks, reg.seq);
            if (missing !== null && !this.o.isHeld?.(rec.id, track, missing)) {
              await this.endTrackAt(fresh, track, missing, "local_store_failed");
              this.o.onError?.(new RecorderError("local_store_failed", `Chunk ${missing} of the ${track} track was never stored on this laptop: the ${track} track ends there, the part before it is kept`), reg);
              continue;
            }
            if (missing === null && due(reg)) {
              const seq = reg.seq;
              const done = this.step(fresh, reg, state).then(() => undefined, fail).finally(() => { if (lane0.reg?.seq === seq) lane0.reg = null; });
              lane0.reg = { seq, done };
            }
          }
        }

        // 2. Upload lanes: the oldest registered chunks that are due, up to the lane limit.
        if (this.perf() < uploadsUntil) {
          const limit = this.laneLimit.get(key) ?? this.maxLanes;
          for (const c of open) {
            if (inflight.size >= limit) break;
            if ((c.state !== "registered" && c.state !== "uploaded") || busy(c.seq) || !due(c)) continue;
            if (end && c.seq >= end.seq) continue;
            const seq = c.seq;
            inflight.set(seq, this.lane(fresh, c, state, key).then(() => undefined, fail).finally(() => { inflight.delete(seq); }));
          }
        }

        // 3. Nothing in flight: this pass is over (a chunk backing off is the next pass's).
        if (!lane0.reg && !inflight.size) break;
        // Otherwise wait for a call to finish, or rescan for chunks cut meanwhile.
        await this.waitAny(rec.id, [lane0.reg?.done, ...inflight.values()]);
      }
    } finally {
      // What is in flight finishes (a call cannot be taken back); nothing new starts.
      await Promise.all([lane0.reg?.done, ...inflight.values()]);
    }
    if (lane0.failure !== undefined) throw lane0.failure;
  }

  /** One chunk through upload -> read-back -> confirm, looking again before every leg. */
  private async lane(rec: LocalRecording, c: ChunkMeta, state: PassState, key: string): Promise<void> {
    while (c.state === "registered" || c.state === "uploaded") {
      if (this.stopped(key, c.seq, state)) return;
      const tries = c.attempts;
      const moved = await this.step(rec, c, state, () => this.stopped(key, c.seq, state));
      // (step changed c.state; read it afresh, not as narrowed by the loop condition)
      if ((c.state as ChunkMeta["state"]) === "confirmed") {
        this.laneLimit.set(key, Math.min(this.maxLanes, (this.laneLimit.get(key) ?? this.maxLanes) + 1));
        return;
      }
      if (!moved) {
        // A failed try (it backs off): fewer at once for a while, one more back with each confirmed chunk.
        if (c.attempts > tries) this.laneLimit.set(key, Math.max(1, Math.floor((this.laneLimit.get(key) ?? this.maxLanes) / 2)));
        return;
      }
    }
  }

  /** No new leg: the recording halted, the network is gone, or the track ended at or below this chunk. */
  private stopped(key: string, seq: number, state: PassState): boolean {
    if (state.offline || state.halted) return true;
    const end = this.ended.get(key);
    return !!end && seq >= end.seq;
  }

  /** Resolves when any of `ps` settles, after `rescanMs`, or when run() is asked again. */
  private waitAny(recordingId: string, ps: (Promise<void> | undefined)[]): Promise<void> {
    return new Promise<void>((resolve) => {
      let set = this.wakers.get(recordingId);
      if (!set) { set = new Set(); this.wakers.set(recordingId, set); }
      const mine = set;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const done = () => {
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
        mine.delete(done);
        if (!mine.size && this.wakers.get(recordingId) === mine) this.wakers.delete(recordingId);
        resolve();
      };
      mine.add(done);
      timer = setTimeout(done, this.rescanMs);
      for (const p of ps) p?.then(done, done);
    });
  }

  private wake(recordingId: string) {
    for (const f of [...(this.wakers.get(recordingId) ?? [])]) f();
  }

  private collector(recordingId: string): UploadStatsCollector {
    let st = this.stats.get(recordingId);
    if (!st) { st = { c: new UploadStatsCollector(), savedVersion: 0, savedAt: -Infinity }; this.stats.set(recordingId, st); }
    return st.c;
  }

  /** A backend call, timed: its duration when it works, a failed try when it throws. */
  private async timed<T>(recordingId: string, step: UploadStep, fn: () => Promise<T>): Promise<T> {
    const t0 = this.perf();
    try {
      const v = await fn();
      this.collector(recordingId).sample(step, this.perf() - t0, this.now());
      return v;
    } catch (e) {
      this.collector(recordingId).error(step, toRecorderError(e).message, this.now());
      throw e;
    }
  }

  /**
   * Advance one chunk by one state. Returns false when it should wait.
   * `halt`, checked between the read-back and the confirm: true = stop there
   * (the chunk stays `uploaded`, no try is counted).
   */
  private async step(rec: LocalRecording, c: ChunkMeta, state: PassState, halt?: () => boolean): Promise<boolean> {
    try {
      if (c.state === "captured") {
        const windowMs = Date.parse(rec.captureClosesAt) - Date.parse(rec.startedAtServer!) + (rec.preStartMs ?? 0);
        // Ruling (a): the byte floor is no longer a local refusal - the server
        // stores a below-floor chunk and flags it - so it is not checked here.
        const v = checkChunkLocally(c.byteSize, c.tStartMs, c.tEndMs, {
          chunkMs: rec.chunkMs, minBytesPerSec: 0, clockToleranceMs: rec.clockToleranceMs, windowMs,
        });
        if (v.ok === false) {
          // (strict is off in this repo, so the union is not narrowed: read it explicitly.)
          const refusal = (v as { refusal: "span_too_long" | "below_byte_floor" | "after_window" | "bad_span" }).refusal;
          const r: ServerRefusal = refusal === "bad_span" ? "span_too_long" : refusal;
          await this.refuse(rec, c, r, true);
          // m9: a local refusal is reported like a server one.
          this.o.onError?.(new RecorderError("server_refused", `Chunk ${c.seq} of the ${c.track} track would be refused (${r}): the track ends there, its audio is kept here`, { refusal: r }), c);
          return true;
        }
        const r = await this.timed(rec.id, "register", () => callLimit(this.backend.registerChunk({ recording: rec.id, track: c.track, seq: c.seq, byteSize: c.byteSize, sha256: c.sha256, tStartMs: c.tStartMs, tEndMs: c.tEndMs }), this.callTimeoutMs));
        c.chunkId = r.chunk_id; c.storagePath = r.storage_path;
        if (!c.registeredAt) c.registeredAt = this.now();
        // The server's verdict when it gives one; otherwise our own estimate
        // (cut at createdAt, registered now) so the UI can warn either way.
        // (revision 2: late = registered more than late_after_ms after the chunk ENDS; createdAt is when it was cut, i.e. its end)
        c.late = typeof (r as any).late === "boolean" ? (r as any).late : c.registeredAt - c.createdAt > (rec.lateAfterMs ?? this.lateToleranceMs);
        if (typeof r.below_floor === "boolean") c.belowFloor = r.below_floor;
        c.state = r.confirmed ? "confirmed" : "registered";
        if (r.confirmed) { c.confirmedAt = this.now(); this.collector(rec.id).confirmed(c.confirmedAt, null); }
      } else if (c.state === "registered") {
        const bytes = await this.store.getBytes(c.recordingId, c.track, c.seq);
        if (!bytes) throw new RecorderError("internal", `the bytes of chunk ${c.track}/${c.seq} are missing locally`);
        await this.timed(rec.id, "upload", () => this.backend.upload(c.storagePath!, bytes, c.mime));
        c.state = "uploaded";
      } else if (c.state === "uploaded") {
        const back = await this.timed(rec.id, "readback", () => this.backend.download(c.storagePath!));
        const sha = await this.timed(rec.id, "hash", () => sha256Hex(back));
        if (sha !== c.sha256 || back.length !== c.byteSize) {
          // Never confirm what did not round-trip. The object cannot be
          // replaced (no UPDATE policy), so this chunk stays local and the
          // recording cannot complete: the UI must show it.
          this.collector(rec.id).error("readback", "What storage returned is not what was recorded", this.now());
          throw new RecorderError("server_refused", "What storage returned is not what was recorded: the local copy is kept", { refusal: "readback_mismatch" });
        }
        // The recording halted, the network went, or the track ended below this chunk meanwhile: no confirm.
        if (halt?.()) return false;
        await this.timed(rec.id, "confirm", async () => {
          if (!(await callLimit(this.backend.confirmChunk(c.chunkId!, sha), this.callTimeoutMs))) throw new RecorderError("server_refused", "The server did not confirm the chunk", { refusal: "not_in_storage", retryable: true });
        });
        c.state = "confirmed"; c.confirmedAt = this.now();
        this.collector(rec.id).confirmed(c.confirmedAt, c.registeredAt ? c.confirmedAt - c.registeredAt : null);
        // Critic 3 (M1): the BYTES must also be confirmed within late_after of
        // the chunk's end to count. The server's view decides; this mirrors it
        // so the UI can say "uploaded too late to count" for these minutes too.
        if (c.confirmedAt - c.createdAt > (rec.lateAfterMs ?? this.lateToleranceMs)) c.late = true;
      }
      c.attempts = 0; c.nextAttemptAt = undefined; c.lastError = undefined;
      await this.store.updateChunk(c);
      this.o.onChunk?.(c);
      return true;
    } catch (e) {
      const err = toRecorderError(e);
      state.lastError = err;
      this.o.onError?.(err, c);
      if (err.code === "offline") { state.offline = true; return false; }
      if (err.refusal && HALTING.includes(err.refusal)) { state.halted = err.refusal; return false; }
      if (err.refusal && TRACK_ENDING.includes(err.refusal)) { await this.refuse(rec, c, err.refusal, true); return true; }
      if (err.refusal === "not_in_storage" && c.state === "uploaded") c.state = "registered";
      if (err.refusal === "readback_mismatch") { c.state = "refused"; c.refusal = "readback_mismatch"; c.lastError = err.message; await this.store.updateChunk(c); this.o.onChunk?.(c); return true; }
      c.attempts += 1;
      c.lastError = err.message;
      c.nextAttemptAt = this.now() + backoffDelay(c.attempts, { maxMs: this.o.maxBackoffMs ?? 15000, random: this.random });
      await this.store.updateChunk(c);
      return false;
    }
  }

  /** Lower a track's end, here at once (the lanes read it before every leg). */
  private noteEnd(key: string, seq: number, reason: string) {
    const have = this.ended.get(key);
    if (!have || seq < have.seq) this.ended.set(key, { seq, reason });
  }

  /** The uploader's read-change-write of a recording row, one at a time. */
  private withRec<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.recWrites.then(fn);
    this.recWrites = p.then(() => undefined, () => undefined);
    return p;
  }

  /** End a track at `seq` (a hole): every chunk from there is not counted. Bytes are kept. */
  private async endTrackAt(rec: LocalRecording, track: TrackRole, seq: number, reason: string) {
    this.noteEnd(`${rec.id}|${track}`, seq, reason);
    await this.withRec(async () => {
      const fresh = (await this.store.getRecording(rec.id)) ?? rec;
      const t = fresh.tracks.find((x) => x.track === track);
      if (t && (t.refusedFromSeq === undefined || seq < t.refusedFromSeq)) {
        t.refusedFromSeq = seq; t.refusedReason = reason;
        if (!fresh.discontinuities.some((d) => d.kind === "local_store_failed" && d.track === track)) {
          const F = Math.round((rec.sampleRate * rec.chunkMs) / 1000);
          fresh.discontinuities.push({ t_ms: Math.floor((seq * F * 1000) / rec.sampleRate), kind: "local_store_failed", wall_gap_ms: rec.chunkMs, track });
        }
        fresh.updatedAt = this.now();
        await this.store.putRecording(fresh);
      }
    });
  }

  /** A permanent refusal: this chunk and every later one of the track are not counted. Bytes are kept. */
  private async refuse(rec: LocalRecording, c: ChunkMeta, refusal: ServerRefusal, markTrack: boolean) {
    if (markTrack) this.noteEnd(`${rec.id}|${c.track}`, c.seq, refusal);
    c.state = "refused"; c.refusal = refusal;
    await this.store.updateChunk(c);
    if (markTrack) {
      await this.withRec(async () => {
        const fresh = (await this.store.getRecording(rec.id)) ?? rec;
        const t = fresh.tracks.find((x) => x.track === c.track);
        if (t && (t.refusedFromSeq === undefined || c.seq < t.refusedFromSeq)) {
          t.refusedFromSeq = c.seq; t.refusedReason = refusal;
          fresh.updatedAt = this.now();
          await this.store.putRecording(fresh);
        }
      });
    }
    this.o.onChunk?.(c);
  }

  /**
   * The timings to the server (backend.saveUploadStats, optional): at most
   * once every `statsEveryMs`, and once more when a stopped recording has
   * nothing left to send (its last figures, before it completes and the row
   * closes). Only when something new was measured; a failure is ignored.
   */
  private async saveStats(recordingId: string, p: UploadProgress) {
    const st = this.stats.get(recordingId);
    if (!this.backend.saveUploadStats || !st || !p.stats || st.c.version === st.savedVersion) return;
    const now = this.now();
    const rec = await this.store.getRecording(recordingId);
    const last = p.pending === 0 && !!rec && (rec.phase === "stopped" || rec.phase === "finalized");
    if (!last && now - st.savedAt < this.statsEveryMs) return;
    st.savedVersion = st.c.version; st.savedAt = now;
    const stats = p.stats;
    const job = this.saving.then(() => this.backend.saveUploadStats!(recordingId, stats)).then(() => undefined, () => undefined);
    this.saving = job;
    if (!last) return;
    // The last figures go before the controller completes the row (a closed row takes no more); never wait long.
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([job, new Promise<void>((r) => { timer = setTimeout(r, 3000); })]);
    if (timer !== undefined) clearTimeout(timer);
  }
}
