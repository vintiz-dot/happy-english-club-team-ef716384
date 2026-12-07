/**
 * Admin > Fix it: the reads and the buttons' calls. Everything is read and done as the signed-in admin through RLS
 * and the server's own functions; the decisions are in src/lib/ops/lessonHealth.ts (pure).
 */
import type { HealthInput, HealthMonitor, HealthRaw, HealthRecording, HealthRun, HealthTrack } from "@/lib/ops/lessonHealth";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

/** How far back the page looks (Hanoi days). */
export const FIX_IT_DAYS = 14;

/** The migration this page's new buttons need, named for the "paste this" note. */
export const LESSONS_MIGRATION = "20261208140000_ops_fix_it_lessons.sql";

const hanoiDay = (now: number, minusDays: number) => new Date(now + 7 * 3600_000 - minusDays * 86400_000).toISOString().slice(0, 10);

const err = (e: unknown) => {
  const o = e as { message?: string; details?: string; hint?: string } | null;
  return String(o?.message ?? e ?? "unknown error");
};

/** The server has no such function yet: its migration is not pasted. */
export function isMissingFunction(e: unknown): boolean {
  const o = e as { code?: string; message?: string } | null;
  return o?.code === "PGRST202" || /could not find the function|schema cache/i.test(String(o?.message ?? ""));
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
  const [cls, states, runs, tracks, raws] = await Promise.all([
    soft("class names", c.from("classes").select("id, name").in("id", classIds)),
    soft("report states", c.rpc("lesson_monitor_recording_states", { p_recordings: ids.slice(0, 100) })),
    soft("report runs", c.from("lesson_monitor_runs").select("recording_id, outcome, reason, at").in("recording_id", ids)),
    soft("mic tracks", c.from("class_recording_tracks").select("recording_id, track, import_state, import_updated_at")
      .in("recording_id", ids).in("track", ["mic1", "mic2", "mic3", "mic4"])),
    soft("Lark uploads", c.from("lark_raw_uploads").select("id, recording_id, transmitter, state, error, updated_at").in("recording_id", ids)),
  ]);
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
  for (const u of raws ?? []) (rawBy[String(u.recording_id)] ??= []).push({ id: String(u.id), transmitter: Number(u.transmitter), state: String(u.state), error: u.error ?? null, updatedAt: u.updated_at ?? null });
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

/** The migration's text, for "Copy SQL" (bundled only when asked for). */
export async function lessonsMigrationSql(): Promise<string> {
  const m = await import("../../../../supabase/migrations/20261208140000_ops_fix_it_lessons.sql?raw");
  return m.default;
}

export const SQL_EDITOR_URL = "https://supabase.com/dashboard/project/aswgmbefikhsnhogtryv/sql/new";
