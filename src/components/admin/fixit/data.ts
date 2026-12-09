/**
 * Admin > Fix it: the reads and the buttons' calls. Everything is read and done as the signed-in admin through RLS
 * and the server's own functions; the decisions are in src/lib/ops/lessonHealth.ts (pure).
 */
import type { FixLogRow, ServerCheckin, ServerUpdate, ServerUpdateAnswer, HealthInput, HealthMonitor, HealthRaw, HealthRecording, HealthRun, HealthTrack } from "@/lib/ops/lessonHealth";
import { assessDb, markersToAsk, type DbCheck } from "@/lib/ops/dbCheck";
import { files } from "@/lib/files";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

/** How far back the page looks (Hanoi days). */
export const FIX_IT_DAYS = 14;

/** The migrations this page's buttons need, for the "paste this" note, in paste order (server and schema need uploads). */
export type FixItMigration = "lessons" | "uploads" | "server" | "schema" | "devices";
export const MIGRATIONS: Record<FixItMigration, { file: string; adds: string; sql: () => Promise<string> }> = {
  lessons: {
    file: "20261208140000_ops_fix_it_lessons.sql",
    adds: "two functions, for the consent and refused-report buttons",
    sql: () => migrationSql("20261208140000_ops_fix_it_lessons.sql"),
  },
  uploads: {
    file: "20261208150000_ops_fix_it_uploads.sql",
    adds: "the Lark upload buttons and the history of presses",
    sql: () => migrationSql("20261208150000_ops_fix_it_uploads.sql"),
  },
  server: {
    file: "20261208160000_ops_server_checkin.sql",
    adds: "the lesson server's check-in and the button that hands a mic to it (paste after the uploads one)",
    sql: () => migrationSql("20261208160000_ops_server_checkin.sql"),
  },
  schema: {
    file: "20261208180000_ops_schema_check.sql",
    adds: "the database check, which lists any other update not pasted yet (paste after the uploads one)",
    sql: () => migrationSql("20261208180000_ops_schema_check.sql"),
  },
  devices: {
    file: "20261208190000_ops_device_checkin.sql",
    adds: "the classroom laptop's check-in, so this page can show which app version it runs",
    sql: () => migrationSql("20261208190000_ops_device_checkin.sql"),
  },
};
/** Which migration a button's function comes from (start now, make again and try again already exist). */
export const MIGRATION_OF: Partial<Record<string, FixItMigration>> = {
  consent: "lessons", retry_refused: "lessons", lark_tidy: "uploads", lark_resend: "uploads", lark_retry: "uploads",
  lark_hand_to_server: "server",
};

const hanoiDay = (now: number, minusDays: number) => new Date(now + 7 * 3600_000 - minusDays * 86400_000).toISOString().slice(0, 10);

const err = (e: unknown) => {
  const o = e as { message?: string; details?: string; hint?: string } | null;
  return String(o?.message ?? e ?? "unknown error");
};

/** The server has no such function or table yet: its migration is not pasted. */
export function isMissingFunction(e: unknown): boolean {
  const o = e as { code?: string; message?: string } | null;
  return o?.code === "PGRST202" || o?.code === "PGRST205" || o?.code === "42P01"
    || /could not find the (function|table)|schema cache/i.test(String(o?.message ?? ""));
}

export interface FixItRead extends Omit<HealthInput, "now"> {
  /** Reads that failed (the page says which; their part of the checks is left out). */
  failed: string[];
}

export async function readFixIt(c: Client, now: number): Promise<FixItRead> {
  const from = hanoiDay(now, FIX_IT_DAYS);
  const { data, error } = await c.from("class_recordings")
    .select("id, class_id, session_date, status, abandon_reason, scheduled_end, ended_at, completed_at, audio_deleted_at, deletion_requested_at")
    .eq("purpose", "lesson").gte("session_date", from)
    .order("session_date", { ascending: false }).limit(100);
  if (error) throw new Error(err(error));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = data ?? [];
  const failed: string[] = [];
  const empty: FixItRead = { recordings: [], monitor: {}, runs: {}, tracks: {}, raws: {}, failed };
  if (!rows.length) return empty;
  const ids = rows.map((r) => String(r.id));
  const classIds = [...new Set(rows.map((r) => String(r.class_id)))];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const soft = async (what: string, p: PromiseLike<{ data: any[] | null; error: unknown }>): Promise<any[] | null> => {
    try {
      const r = await p;
      if (r.error) { failed.push(what); return null; }
      return r.data ?? [];
    } catch { failed.push(what); return null; }
  };
  const [cls, states, runs, tracks, raws, kept] = await Promise.all([
    soft("class names", c.from("classes").select("id, name").in("id", classIds)),
    soft("report states", c.rpc("lesson_monitor_recording_states", { p_recordings: ids.slice(0, 100) })),
    soft("report runs", c.from("lesson_monitor_runs").select("recording_id, outcome, reason, at").in("recording_id", ids)),
    soft("mic tracks", c.from("class_recording_tracks").select("recording_id, track, import_state, import_updated_at")
      .in("recording_id", ids).in("track", ["mic1", "mic2", "mic3", "mic4", "mic5", "mic6", "mic7", "mic8"])),
    soft("Lark uploads", c.from("lark_raw_uploads").select("id, recording_id, transmitter, state, error, updated_at").in("recording_id", ids)),
    // The whole-file uploads' files still kept ({recording}/{transmitter}/{file}); the server deletes them after
    // making a track, so there are few.
    soft("Lark files kept", c.from("file_objects").select("path, size_bytes").eq("bucket_id", "lark-raw").limit(2000)),
  ]);
  const keptBy = new Map<string, { n: number; bytes: number }>();
  for (const f of kept ?? []) {
    const [rec, tx] = String(f.path).split("/");
    const k = `${rec}/${tx}`;
    const was = keptBy.get(k) ?? { n: 0, bytes: 0 };
    keptBy.set(k, { n: was.n + 1, bytes: was.bytes + (Number(f.size_bytes) || 0) });
  }
  const name = new Map<string, string>((cls ?? []).map((x) => [String(x.id), String(x.name ?? "")]));
  const recordings: HealthRecording[] = rows.map((r) => ({
    id: String(r.id), className: name.get(String(r.class_id)) || "A class", sessionDate: String(r.session_date),
    status: String(r.status), abandonReason: r.abandon_reason ?? null, scheduledEnd: r.scheduled_end ?? null,
    endedAt: r.ended_at ?? null, completedAt: r.completed_at ?? null,
    audioDeletedAt: r.audio_deleted_at ?? null, deletionRequestedAt: r.deletion_requested_at ?? null,
  }));
  const monitor: Record<string, HealthMonitor> = {};
  for (const s of states ?? []) {
    monitor[String(s.recording_id)] = {
      holdUntil: s.hold_until ?? null, running: !!s.running, hasReport: !!s.has_report,
      reportMicTracks: Number(s.report_mic_tracks) || 0, micTracks: Number(s.mic_tracks) || 0,
      importing: !!s.importing, monitorOn: s.monitor_on !== false,
    };
  }
  const runBy: Record<string, HealthRun> = {};
  for (const x of runs ?? []) runBy[String(x.recording_id)] = { outcome: String(x.outcome), reason: x.reason ?? null, at: x.at ?? null };
  const trackBy: Record<string, HealthTrack[]> = {};
  for (const t of tracks ?? []) (trackBy[String(t.recording_id)] ??= []).push({ track: String(t.track), importState: t.import_state ?? null, importUpdatedAt: t.import_updated_at ?? null });
  const rawBy: Record<string, HealthRaw[]> = {};
  for (const u of raws ?? []) {
    const k = keptBy.get(`${u.recording_id}/${u.transmitter}`);
    (rawBy[String(u.recording_id)] ??= []).push({
      id: String(u.id), transmitter: Number(u.transmitter), state: String(u.state), error: u.error ?? null, updatedAt: u.updated_at ?? null,
      filesKept: k?.n ?? 0, bytesKept: k?.bytes ?? 0,
    });
  }
  return { recordings, monitor, runs: runBy, tracks: trackBy, raws: rawBy, failed };
}

/** lesson_monitor_start_now: `replace` deletes the old report and makes it again. */
export async function startNow(c: Client, recordingId: string, replace: boolean) {
  const { data, error } = await c.rpc("lesson_monitor_start_now", { p_recording: recordingId, p_replace_report: replace });
  if (error) throw error;
  return data as { ok?: boolean; reason?: string; replaced?: boolean } | null;
}

export async function retryRefused(c: Client, recordingId: string) {
  const { data, error } = await c.rpc("ops_retry_refused", { p_recording: recordingId });
  if (error) throw error;
  return data as { ok?: boolean; reason?: string; missing?: number } | null;
}

export interface ConsentGap { studentId: string; name: string; state: "missing" | "old_wording" | "withdrawn" }

export async function consentGaps(c: Client, recordingId: string): Promise<ConsentGap[]> {
  const { data, error } = await c.rpc("ops_consent_gaps", { p_recording: recordingId });
  if (error) throw error;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ((data ?? []) as any[]).map((x) => ({ studentId: String(x.student_id), name: String(x.full_name ?? "A child"), state: x.state }));
}

/** The existing admin function; only ever 'granted' from this page (a withdrawal deletes reports). */
export async function grantConsent(c: Client, studentId: string, note: string) {
  const { error } = await c.rpc("lesson_monitor_record_child_consent", { p_student: studentId, p_status: "granted", p_note: note });
  if (error) throw error;
}

type Answer = { ok?: boolean; reason?: string; missing?: number; was?: string; paths?: string[]; bytes?: number } | null;

const answer = ({ data, error }: { data: unknown; error: unknown }): Answer => {
  if (error) throw error;
  return data as Answer;
};
// Each call names its function in full, so the money-safety test (scripts/pgtest/money-write-paths.test.mjs) sees it.
export const larkTidy = async (c: Client, uploadId: string) => answer(await c.rpc("ops_lark_tidy", { p_upload: uploadId }));
export const larkResend = async (c: Client, uploadId: string) => answer(await c.rpc("ops_lark_resend", { p_upload: uploadId }));
export const larkRetry = async (c: Client, uploadId: string) => answer(await c.rpc("ops_lark_retry", { p_upload: uploadId }));
export const larkHandToServer = async (c: Client, uploadId: string) => answer(await c.rpc("ops_lark_hand_to_server", { p_upload: uploadId }));

const SERVER_COLUMNS = "last_seen, state, version, started_at, detail";
/** The row with the address it checked in from (20261208210000); without it while that update is not in yet. */
async function selectServer(c: Client) {
  const q = (cols: string) => c.from("ops_server_checkins").select(cols).eq("server", "lesson-monitor").limit(1);
  const first = await q(`${SERVER_COLUMNS}, addr`);
  return first.error && /addr/.test(String(first.error.message ?? "")) ? q(SERVER_COLUMNS) : first;
}

/** The lesson server's last check-in. `missing`: the server migration is not pasted yet. */
export async function readServer(c: Client): Promise<{ row: ServerCheckin | null; missing: boolean }> {
  const { data, error } = await selectServer(c);
  if (error) {
    if (isMissingFunction(error)) return { row: null, missing: true };
    throw new Error(err(error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r: any = (data ?? [])[0];
  return { row: r ? { lastSeen: String(r.last_seen), state: String(r.state), version: r.version ?? null, startedAt: r.started_at ?? null, detail: r.detail ?? {}, addr: r.addr ?? null } : null, missing: false };
}

/** The newest "Update the server" ask (20261208220000); null when there is none or its table is not there yet. */
export async function readServerUpdate(c: Client): Promise<ServerUpdate | null> {
  const { data, error } = await c.from("ops_server_updates").select("id, state, asked_at, taken_at, finished_at, note")
    .eq("server", "lesson-monitor").order("asked_at", { ascending: false }).limit(1);
  if (error) {
    if (isMissingFunction(error)) return null;
    throw new Error(err(error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r: any = (data ?? [])[0];
  return r ? { id: String(r.id), state: String(r.state), askedAt: String(r.asked_at), takenAt: r.taken_at ?? null, finishedAt: r.finished_at ?? null, note: r.note ?? null } : null;
}

/** "Update the server": an ask the server takes between lessons; refused (with a reason) while it is busy. */
export async function requestServerUpdate(c: Client): Promise<ServerUpdateAnswer> {
  const { data, error } = await c.rpc("ops_server_update_request", { p_server: "lesson-monitor" });
  if (error) {
    if (isMissingFunction(error)) return { ok: false, reason: "no_updater" };
    throw new Error(err(error));
  }
  return (data ?? { ok: false }) as ServerUpdateAnswer;
}

/**
 * Delete a tidied upload's files through the files Worker (op delete: an admin may in lark-raw), one at a time, then
 * count what is still recorded. Never throws: what is left is said and can be pressed again.
 */
export async function deleteKeptFiles(c: Client, paths: string[]): Promise<{ deleted: number; of: number }> {
  for (const p of paths) {
    try { await files.remove("lark-raw", [p]); } catch { /* counted below */ }
  }
  const { data, error } = await c.from("file_objects").select("path").eq("bucket_id", "lark-raw").in("path", paths);
  const left = error ? paths.length : (data ?? []).length;
  return { deleted: paths.length - left, of: paths.length };
}

/** Log a press of a button that already existed (best effort: a log that cannot be written never stops a fix). */
export async function noteFix(c: Client, action: string, recordingId: string | null, mic: number | null, answer: Record<string, unknown>) {
  try {
    await c.rpc("ops_fix_note", { p_action: action, p_recording: recordingId, p_mic: mic, p_answer: answer });
  } catch { /* the press itself already happened */ }
}

/** The last presses on this page. `missing`: the uploads migration is not pasted yet. */
export async function readFixLog(c: Client): Promise<{ rows: FixLogRow[]; missing: boolean }> {
  // The control center's own presses (restart the database, the lesson server's buttons) are listed on that page.
  const { data, error } = await c.from("ops_fix_log").select("at, action, recording_id, mic, ok, detail")
    .not("action", "in", "(db_restart,server_control,server_control_done)").order("at", { ascending: false }).limit(20);
  if (error) {
    if (isMissingFunction(error)) return { rows: [], missing: true };
    throw new Error(err(error));
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { rows: ((data ?? []) as any[]).map((r) => ({ at: String(r.at), action: String(r.action), recordingId: r.recording_id ?? null, mic: r.mic ?? null, ok: !!r.ok, detail: r.detail ?? {} })), missing: false };
}

export const SQL_EDITOR_URL = "https://supabase.com/dashboard/project/aswgmbefikhsnhogtryv/sql/new";

export interface DbCheckRead {
  check: DbCheck | null;
  /** ops_schema_check is not in the database yet (20261208180000 not pasted). */
  missing: boolean;
  /** The automatic deploy applies database updates (its record, ops_migration_ledger, is there). */
  auto?: boolean;
}

/**
 * The database check: Supabase's own list first, then one question per marker of every file that list does not
 * have. The manifest is loaded only here (its own chunk).
 */
export async function readDbCheck(c: Client): Promise<DbCheckRead> {
  const { files } = await import("virtual:hec-migration-check");
  const first = await c.rpc("ops_schema_check", { p_markers: [] });
  if (first.error) {
    if (isMissingFunction(first.error)) return { check: null, missing: true };
    throw new Error(err(first.error));
  }
  const recorded = new Set<string>(((first.data as { recorded?: string[] } | null)?.recorded ?? []).map(String));
  const { ask } = markersToAsk(files, recorded);
  let answers: (number | null)[] = [];
  if (ask.length) {
    const second = await c.rpc("ops_schema_check", { p_markers: ask });
    if (second.error) throw new Error(err(second.error));
    answers = ((second.data as { ok?: (number | null)[] } | null)?.ok ?? []);
    if (answers.length !== ask.length) throw new Error(`The database answered ${answers.length} of ${ask.length} questions; press Check again.`);
  }
  // The automatic deploy's record (20261208200000): when it is there, missing files are on their way.
  const ledger = await c.from("ops_migration_ledger").select("file", { count: "exact", head: true });
  return { check: assessDb(files, recorded, answers), missing: false, auto: !ledger.error };
}

/** One migration file's SQL, for Copy SQL. */
export async function migrationSql(file: string): Promise<string> {
  const { loadSql } = await import("virtual:hec-migration-check");
  const sql = await loadSql(file);
  if (sql == null) throw new Error(`${file} is not in this version of the app`);
  return sql;
}
