// What the engine needs from the server, and the adapter that does it with an
// INJECTED supabase-js client (the teacher's own session). The engine never
// imports the app's client, so tests pass a fake; and there is no service
// role anywhere on this path - every call is the teacher's, under RLS.
//
// The tables and functions are from supabase/migrations/20261112100000_class_recorder.sql.
// src/integrations/supabase/types.ts does not know them yet (the migration is
// not applied), hence the local types here (C1-architecture, assumption 6).

import type { RecorderFormat, ServerRecording, StopReason, TrackRole } from "./types";
import type { UploadStats } from "./uploadStats";
import { RecorderError, toRecorderError } from "./errors";

/**
 * The recorder's own private bucket - the ONE place its name is written in
 * the engine. (`class-recordings` already exists for transcript uploads; the
 * second review renamed the recorder's bucket.)
 */
export const BUCKET = "class-recorder-audio";

export interface ArmInput {
  /**
   * 8 Dec 2026 (Jupiter): the laptop chooses the recording's id, so it can
   * start recording before the server has answered and the row made later
   * carries the same id as the audio already on the laptop.
   */
  id?: string;
  session_id: string;
  format: RecorderFormat;
  chunk_ms: number;
  purpose?: "lesson" | "evaluation";
  device_profile_id?: string | null;
  client_info?: Record<string, unknown>;
}

export interface TrackRow {
  recording_id: string;
  track: TrackRole;
  device_label: string | null;
  device_hash: string | null;
  sample_rate: number;
  channel_count: 1;
  codec: string;
  bitrate: number | null;
  applied_settings: Record<string, unknown>;
}

/** `late`: revision 2 - the server registered it outside the capture-time tolerance (not evidence). */
export interface RegisterResult {
  chunk_id: string; storage_path: string; already_registered: boolean; confirmed: boolean; late?: boolean;
  /** Ruling (a): stored, but below the format's byte floor (silence): never evidence. */
  below_floor?: boolean;
}

export interface RecorderBackend {
  serverTime(): Promise<string>;
  arm(input: ArmInput): Promise<ServerRecording>;
  getRecording(id: string): Promise<ServerRecording | null>;
  start(id: string, clientStartedAt: string): Promise<ServerRecording>;
  ensureTrack(row: TrackRow): Promise<void>;
  registerChunk(a: { recording: string; track: TrackRole; seq: number; byteSize: number; sha256: string; tStartMs: number; tEndMs: number }): Promise<RegisterResult>;
  /** "already" = the object was there (a retry): success so far, go and confirm. */
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<"stored" | "already">;
  download(path: string): Promise<Uint8Array>;
  confirmChunk(chunkId: string, readbackSha256: string): Promise<boolean>;
  stop(id: string, reason: StopReason, clientEndedAt: string): Promise<ServerRecording>;
  setTrackCounts(id: string, track: TrackRole, c: { chunk_count: number; total_bytes: number; total_ms: number; padded_ms?: number }): Promise<void>;
  complete(id: string, manifestPath: string, manifestSha256: string): Promise<ServerRecording>;
  abandon(id: string, reason: string): Promise<ServerRecording>;
  /** "already" = a re-sent marker (same client_marker_id): a no-op. */
  insertMarker(row: { recording_id: string; client_marker_id: string; kind: string; t_ms: number; label: string | null; student_id: string | null }): Promise<"stored" | "already">;
  upsertDeviceProfile(row: Record<string, unknown>): Promise<{ id: string }>;
  sessionStatus(sessionId: string): Promise<string | null>;
  /**
   * C2 revision (B4): ask the injected client to refresh its session (an
   * expired JWT), so the call can be retried as the same teacher. Optional.
   */
  refreshAuth?(): Promise<boolean>;
  /** C2 round 3 (N-B1): the audio captured before the server stamped its start, stated once before any chunk. Optional. */
  setPreStart?(id: string, preStartMs: number): Promise<void>;
  /** C2 revision (m2): a reopened microphone's read-back settings onto its track row. Optional. */
  updateTrack?(id: string, track: TrackRole, patch: { applied_settings: Record<string, unknown> }): Promise<void>;
  /**
   * 22 Nov 2026 (teacher mic on the phone): what the server holds for one
   * track - whether its row exists, its stated chunk count, and how many
   * chunks are registered / still unconfirmed. Optional.
   */
  trackState?(id: string, track: TrackRole): Promise<TrackState>;
  /**
   * 1 Dec 2026: how long each leg of the chunk upload takes (uploadStats.ts),
   * into class_recordings.client_info.upload_stats, the row's other
   * client_info keys kept. The recording's teacher may update client_info
   * while the row is armed / recording / uploading (policy
   * class_recordings_update and the column grant, 20261112100000); a closed
   * row keeps its client_info (the update trigger). Optional; the uploader
   * calls it at most every 2 minutes and ignores its failures.
   */
  saveUploadStats?(id: string, stats: UploadStats): Promise<void>;
  /**
   * 8 Dec 2026 (Jupiter, laptop first): audio this laptop recorded while the
   * school server did not answer, sent after the lesson
   * (recorder_late_begin, 20261208200000). The server makes (or takes up) the
   * row with the laptop's id, already stopped, marked as sent late (never
   * evidence that the lesson ran), and describes its tracks; the usual chunk
   * upload and Finish follow. Optional.
   */
  lateBegin?(a: LateBeginInput): Promise<ServerRecording>;
}

export interface LateBeginInput {
  recording: string;
  session: string;
  format: RecorderFormat;
  chunkMs: number;
  /** Server time of the first recorded sample (ISO) and how long the audio is. */
  startedAt: string;
  durationMs: number;
  tracks: { track: TrackRole; device_label: string | null; device_hash: string | null; sample_rate: number }[];
  deviceProfileId: string | null;
  clientInfo: Record<string, unknown>;
}

export interface TrackState {
  exists: boolean; chunkCount: number | null; registered: number; unconfirmed: number;
  /** Over the registered chunks: their bytes, their audio, where the last one ends. */
  totalBytes: number; totalMs: number; lastEndMs: number;
}

// ---------------------------------------------------------------- supabase-js

/** The slice of supabase-js the adapter uses (so a fake can implement just this). */
export interface SupabaseLike {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: any; error: any }>;
  from(table: string): any;
  storage: { from(bucket: string): { upload(path: string, body: Blob | ArrayBuffer | Uint8Array, opts?: Record<string, unknown>): PromiseLike<{ data: any; error: any }>; download(path: string): PromiseLike<{ data: Blob | null; error: any }> } };
  /** supabase-js has it; used only to refresh an expired session (C2 revision B4). */
  auth?: { refreshSession?(): PromiseLike<{ data?: any; error: any }> } | any;
}

const REC_COLUMNS = "id,class_id,session_id,armed_session_id,session_date,scheduled_start,scheduled_end,capture_opens_at,capture_closes_at,status,format,chunk_ms,max_duration_ms,min_bytes_per_sec,clock_tolerance_ms,purpose,started_at,ended_at,stop_reason,stop_requested_at,stop_request_reason,late_after_ms,manifest_path,manifest_sha256,abandon_reason,pre_start_ms,started_by";

async function unwrap<T>(p: PromiseLike<{ data: T; error: any }>, what: string): Promise<T> {
  let r: { data: T; error: any };
  try { r = await p; } catch (e) { throw toRecorderError(e, what); }
  if (r.error) throw toRecorderError(r.error, what);
  return r.data;
}

const isDuplicate = (e: any) => e && (e.code === "23505" || /duplicate key/i.test(String(e.message ?? "")));
const isStorageDuplicate = (e: any) =>
  e && (String(e.statusCode ?? e.status ?? "") === "409" || /already (exists|there)|duplicate/i.test(String(e.message ?? e.error ?? "")));

/**
 * Where the recorder's files go. The app passes `files` from src/lib/files.ts
 * (the one store: Supabase Storage or, once the bucket is in R2_BUCKETS, the
 * private R2 bucket behind the hec-files Worker). This module imports nothing
 * of the app, so the engine's tests run without it: with no `files` the
 * injected client's own storage is used, exactly as before.
 * Subset of FileStore (src/lib/fileStore.ts).
 */
export interface RecorderFiles {
  upload(bucket: string, path: string, file: Blob, contentType?: string): Promise<unknown>;
  download(bucket: string, path: string): Promise<Blob>;
}

/**
 * The file store's errors are plain Errors with the Worker's sentences
 * ("Upload failed (502)", "Sign in again"): give them the codes the uploader
 * already acts on (offline / sign in again / try again), so a bad moment on
 * the Worker is retried like a bad moment on Supabase, never dropped.
 */
export function fromFileStore(e: unknown, what: string): RecorderError {
  const msg = String((e as any)?.message ?? e ?? "");
  if (/sign in again|please sign in/i.test(msg)) {
    return new RecorderError("not_signed_in", "Sign in again to keep uploading", { detail: msg, retryable: true });
  }
  // 10 Dec 2026: this read `(5dd)`, which never matched "Upload failed (502)" (the backslashes were lost), so a
  // gateway 5xx with no JSON body was not said as one: at read-back ("Could not open the file (502)") it was taken
  // for "not in storage" and the chunk was uploaded again; at upload it read as "no connection" (errors.ts
  // looksOffline). 408 and 429 are the Worker or Cloudflare asking to come back later: tried again too.
  if (/\((?:5\d\d|408|429)\)|could not check access|could not record the file|file service error|cut short/i.test(msg)) {
    return new RecorderError("server_unavailable", "The server did not answer properly: it is tried again", { detail: msg, retryable: true });
  }
  // A bare status with no words ("Upload failed (403)") came from in front of the Worker, which states its own
  // refusals in words. It is not "no connection" (it used to read as one: errors.ts looksOffline), and it is not a
  // refusal the school stated either, so it stays retryable: the phone track drops its queue only on a stated one.
  if (/^(?:upload failed|could not open the file) \(\d{3}\)$/i.test(msg.trim())) {
    return new RecorderError("server_refused", msg, { refusal: "unknown", retryable: true, detail: msg });
  }
  return toRecorderError(e, what);
}

/**
 * `uploadStats`: give the backend saveUploadStats. By default it is on where
 * the app builds the backend (createRecorder always passes the file store)
 * and off for a backend made from a client alone, as the engine's tests do:
 * they count and fail class_recordings updates to test the Stop, and a stats
 * write would be one of them.
 */
export function supabaseBackend(client: SupabaseLike, opts: { files?: RecorderFiles; uploadStats?: boolean; fallbackReadMs?: number } = {}): RecorderBackend {
  const files = opts.files;
  const fallbackReadMs = Math.max(1, opts.fallbackReadMs ?? 180_000);
  const rec = () => client.from("class_recordings");
  const backend: RecorderBackend = {
    async serverTime() { return String(await unwrap(client.rpc("recorder_server_time"), "server time")); },
    async arm(input) {
      return unwrap(rec().insert({ purpose: "lesson", client_info: {}, ...input }).select(REC_COLUMNS).single(), "arm");
    },
    async lateBegin(a) {
      await unwrap(client.rpc("recorder_late_begin", {
        p_recording: a.recording, p_session: a.session, p_format: a.format, p_chunk_ms: a.chunkMs,
        p_started_at: a.startedAt, p_duration_ms: Math.round(a.durationMs), p_tracks: a.tracks,
        p_device_profile: a.deviceProfileId, p_client_info: a.clientInfo,
      }), "send late");
      const row = await unwrap(rec().select(REC_COLUMNS).eq("id", a.recording).maybeSingle(), "read recording");
      if (!row) throw new RecorderError("server_unavailable", "The server did not return the recording it made", { retryable: true });
      return row as ServerRecording;
    },
    async getRecording(id) {
      return unwrap(rec().select(REC_COLUMNS).eq("id", id).maybeSingle(), "read recording");
    },
    async start(id, clientStartedAt) {
      return unwrap(rec().update({ status: "recording", client_started_at: clientStartedAt }).eq("id", id).select(REC_COLUMNS).single(), "start");
    },
    async ensureTrack(row) {
      let r: { error: any };
      try { r = await client.from("class_recording_tracks").insert(row); } catch (e) { throw toRecorderError(e, "track"); }
      if (r.error && !isDuplicate(r.error)) throw toRecorderError(r.error, "track");
    },
    async registerChunk(a) {
      return unwrap(client.rpc("recorder_register_chunk", {
        p_recording: a.recording, p_track: a.track, p_seq: a.seq, p_byte_size: a.byteSize,
        p_sha256: a.sha256, p_t_start_ms: a.tStartMs, p_t_end_ms: a.tEndMs,
      }), "register chunk");
    },
    async upload(path, bytes, contentType) {
      let r: { data: any; error: any };
      const body = new Blob([bytes as BlobPart], { type: contentType });
      if (files) {
        // R2 (or Supabase, by bucket) through the one file store. It never
        // overwrites: a path already there answers "already there" (409).
        try { await files.upload(BUCKET, path, body, contentType); }
        catch (e) {
          if (isStorageDuplicate(e)) return "already";
          throw fromFileStore(e, "upload");
        }
        return "stored";
      }
      try { r = await client.storage.from(BUCKET).upload(path, body, { upsert: false, contentType, cacheControl: "no-store" }); }
      catch (e) { throw toRecorderError(e, "upload"); }
      if (r.error) {
        if (isStorageDuplicate(r.error)) return "already";
        throw toRecorderError(r.error, "upload");
      }
      return "stored";
    },
    async download(path) {
      if (files) {
        let blob: Blob | null = null;
        let first: unknown = null;
        try { blob = await files.download(BUCKET, path); } catch (e) { first = e; }
        if (!blob) {
          // A chunk uploaded before the bucket moved to R2 is still in Supabase.
          // 10 Dec 2026: with the file store's own read limit (3 min). supabase-js has none, and this read runs
          // exactly when the file service failed: a hung one held its upload lane, and the pass, for good.
          let timer: ReturnType<typeof setTimeout> | undefined;
          const late = new Promise<null>((r) => { timer = setTimeout(() => r(null), fallbackReadMs); });
          try {
            const r = await Promise.race([client.storage.from(BUCKET).download(path), late]);
            if (r && !r.error && r.data) blob = r.data;
          } catch { /* keep the first error */ }
          finally { if (timer !== undefined) clearTimeout(timer); }
        }
        if (!blob) {
          const err = fromFileStore(first ?? new Error("File not found"), "read back");
          if (err.code === "server_refused" && (!err.refusal || err.refusal === "unknown")) {
            throw new RecorderError("server_refused", "Storage returned nothing", { refusal: "not_in_storage", retryable: true });
          }
          throw err;
        }
        return new Uint8Array(await blob.arrayBuffer());
      }
      const blob = await unwrap(client.storage.from(BUCKET).download(path), "read back");
      if (!blob) throw new RecorderError("server_refused", "Storage returned nothing", { refusal: "not_in_storage", retryable: true });
      return new Uint8Array(await blob.arrayBuffer());
    },
    async confirmChunk(chunkId, sha) {
      return (await unwrap(client.rpc("recorder_confirm_chunk", { p_chunk: chunkId, p_readback_sha256: sha }), "confirm")) === true;
    },
    async stop(id, reason, clientEndedAt) {
      return unwrap(rec().update({ status: "uploading", stop_reason: reason, client_ended_at: clientEndedAt }).eq("id", id).select(REC_COLUMNS).single(), "stop");
    },
    async setTrackCounts(id, track, c) {
      await unwrap(client.from("class_recording_tracks").update(c).eq("recording_id", id).eq("track", track), "track counts");
    },
    async complete(id, manifestPath, sha) {
      return unwrap(rec().update({ status: "complete", manifest_path: manifestPath, manifest_sha256: sha }).eq("id", id).select(REC_COLUMNS).single(), "complete");
    },
    async abandon(id, reason) {
      return unwrap(rec().update({ status: "abandoned", abandon_reason: reason }).eq("id", id).select(REC_COLUMNS).single(), "abandon");
    },
    async insertMarker(row) {
      let r: { error: any };
      try { r = await client.from("class_recording_markers").insert(row); } catch (e) { throw toRecorderError(e, "marker"); }
      if (r.error) { if (isDuplicate(r.error)) return "already"; throw toRecorderError(r.error, "marker"); }
      return "stored";
    },
    async upsertDeviceProfile(row) {
      // Plain UNIQUE (user_id, install_id): a valid ON CONFLICT target.
      return unwrap(client.from("recorder_device_profiles").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "user_id,install_id" }).select("id").single(), "device profile");
    },
    async sessionStatus(sessionId) {
      const r = await unwrap(client.from("sessions").select("status").eq("id", sessionId).maybeSingle(), "session");
      return (r as any)?.status ?? null;
    },
    async refreshAuth() {
      const auth = (client as any).auth;
      if (!auth || typeof auth.refreshSession !== "function") return false;
      try { const r = await auth.refreshSession(); return !r?.error; } catch { return false; }
    },
    async setPreStart(id, preStartMs) {
      await unwrap(rec().update({ pre_start_ms: preStartMs }).eq("id", id).select("id").single(), "pre-start");
    },
    async trackState(id, track) {
      const row = await unwrap(client.from("class_recording_tracks").select("chunk_count").eq("recording_id", id).eq("track", track).maybeSingle(), "track state");
      const chunks = await unwrap(client.from("class_recording_chunks").select("confirmed_at,byte_size,t_start_ms,t_end_ms").eq("recording_id", id).eq("track", track), "track chunks");
      const list = (chunks as any[]) ?? [];
      return {
        exists: !!row, chunkCount: (row as any)?.chunk_count ?? null,
        registered: list.length, unconfirmed: list.filter((c) => !c.confirmed_at).length,
        totalBytes: list.reduce((n, c) => n + Number(c.byte_size ?? 0), 0),
        totalMs: list.reduce((n, c) => n + Number(c.t_end_ms ?? 0) - Number(c.t_start_ms ?? 0), 0),
        lastEndMs: list.reduce((m, c) => Math.max(m, Number(c.t_end_ms ?? 0)), 0),
      };
    },
    async updateTrack(id, track, patch) {
      await unwrap(client.from("class_recording_tracks").update(patch).eq("recording_id", id).eq("track", track), "track settings");
    },
  };
  if (opts.uploadStats ?? !!files) {
    backend.saveUploadStats = async (id, stats) => {
      const row = await unwrap(rec().select("client_info").eq("id", id).maybeSingle(), "upload stats");
      // A row this teacher cannot read is not written: client_info is never rebuilt from nothing.
      if (!row) return;
      const info = (row as any).client_info;
      const keep = info && typeof info === "object" && !Array.isArray(info) ? info : {};
      await unwrap(rec().update({ client_info: { ...keep, upload_stats: stats } }).eq("id", id).select("id").maybeSingle(), "upload stats");
    };
  }
  return backend;
}
