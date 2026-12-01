import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import type { ChunkRow } from "@/lib/lessonMonitor";
import type { GroupRow, VoiceAnswer } from "@/lib/lessonMonitorVoices";

// The lesson monitor pilot's tables and functions (20261117090000) are not in
// the generated types yet.
const db = supabase as any;

export interface PilotClass { class_id: string; class_name: string; enabled: boolean; starts_on: string | null; ends_on: string | null }
export interface ReportRow {
  id: string; session_id: string | null; recording_id: string; class_id: string; session_date: string; made_at: string;
  first_opened_at: string | null; reading_minutes: number | null; used_something: string | null; body?: unknown;
}
export interface LessonRow { session_id: string; class_id: string; class_name: string; lesson_date: string; start_time: string; words: string[]; structures: string[] }

/** The pilot classes this teacher teaches. Empty (not an error) before the migration is pasted. */
export function useMyPilotClasses(enabled = true) {
  return useQuery({
    queryKey: ["lesson-monitor", "classes"],
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<PilotClass[]> => {
      const { data, error } = await db.rpc("lesson_monitor_my_classes");
      if (error?.code === "PGRST202") return []; // A school without the pilot RPC has no pilot classes.
      if (error) throw error;
      return (data ?? []) as PilotClass[];
    },
  });
}

/** Reports the database lets this person read: only their own lessons' (RLS). */
export function useMyReports() {
  return useQuery({
    queryKey: ["lesson-monitor", "reports"],
    queryFn: async (): Promise<ReportRow[]> => {
      const { data, error } = await db.from("lesson_monitor_reports")
        .select("id, session_id, recording_id, class_id, session_date, made_at, first_opened_at, reading_minutes, used_something")
        .order("session_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ReportRow[];
    },
  });
}

export function useReport(id: string | null) {
  return useQuery({
    queryKey: ["lesson-monitor", "report", id],
    enabled: !!id,
    queryFn: async (): Promise<ReportRow | null> => {
      const { data, error } = await db.from("lesson_monitor_reports").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (data && !data.first_opened_at) await db.rpc("lesson_monitor_report_feedback", { p_report: id });
      return data as ReportRow | null;
    },
  });
}

/** The room track's chunks of the recording, to play a line's moment (authenticated download only). */
export function useRoomChunks(recordingId: string | null) {
  return useQuery({
    queryKey: ["lesson-monitor", "chunks", recordingId],
    enabled: !!recordingId,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<ChunkRow[]> => {
      const { data, error } = await db.from("class_recording_chunks")
        .select("storage_path, t_start_ms, t_end_ms").eq("recording_id", recordingId).eq("track", "room").order("seq");
      if (error) throw error;
      return (data ?? []) as ChunkRow[];
    },
  });
}

/** Whether the lesson's audio still exists. It is deleted 3 hours after the report is saved (20261125120000), so most
 *  reports have none: the screen then shows the times as plain text instead of play buttons that fail. */
export function useRecordingAudioGone(recordingId: string | null) {
  return useQuery({
    queryKey: ["lesson-monitor", "recording-status", recordingId],
    enabled: !!recordingId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await db.from("class_recordings").select("status").eq("id", recordingId).maybeSingle();
      if (error) return false; // unknown: keep the buttons, a failed play still says why
      return !data || data.status === "deleted";
    },
  });
}

export async function downloadChunk(path: string): Promise<Blob> {
  // R2 first (the recorder bucket is in R2_BUCKETS since 27 Nov 2026); a chunk recorded before the move is
  // still in Supabase, and files.download falls back to it.
  try {
    return await files.download("class-recorder-audio", path);
  } catch {
    throw new Error("The recording is no longer kept.");
  }
}

export function useMyLessons(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ["lesson-monitor", "lessons", from, to],
    enabled,
    queryFn: async (): Promise<LessonRow[]> => {
      const { data, error } = await db.rpc("lesson_monitor_my_lessons", { p_from: from, p_to: to });
      if (error) throw error;
      return (data ?? []) as LessonRow[];
    },
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["lesson-monitor"] });
}

export function useFeedback() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (v: { id: string; minutes: number | null; used: string | null }) => {
      const { error } = await db.rpc("lesson_monitor_report_feedback", { p_report: v.id, p_minutes: v.minutes, p_used: v.used });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

export function useDeleteReport() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.rpc("lesson_monitor_delete_report", { p_report: id });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

export function useSetTargets() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (v: { sessionId: string; words: string[]; structures: string[] }) => {
      const { error } = await db.rpc("lesson_monitor_set_targets", { p_session: v.sessionId, p_words: v.words, p_structures: v.structures });
      if (error) throw error;
    },
    onSuccess: done,
  });
}

/** The empty lists handed back for a failed read (still `[]` to every caller; see `readFailed`). */
const FAILED_VOICE_READS = new WeakSet<GroupRow[]>();

/**
 * True when `rows` is the `[]` useVoiceGroups handed back for a FAILED read, not a report with no groups
 * (Project Aurelia LI r2): a screen can then offer Retry (the query's `refetch`) instead of "no voices".
 */
export function voiceGroupsReadFailed(rows: GroupRow[] | null | undefined): boolean {
  return !!rows && FAILED_VOICE_READS.has(rows);
}

/** A voice group row with the daily reading's columns (20261201170000); absent before that migration is pasted. */
export type VoiceGroupRow = GroupRow & { kind?: string | null; answer_source?: string | null; wait_reason?: string | null };

/**
 * A report's voice groups and the teacher's answers (20261124120000). Empty before that migration is pasted.
 * The result is unchanged for every caller (`data` is `[]` when the read fails); voiceGroupsReadFailed(data)
 * tells the two apart. Structural sharing is off so a failed `[]` is never swapped for an earlier, successful
 * `[]` (or the other way round).
 *
 * The rows also carry kind, answer_source and wait_reason (20261201170000), so "Name the voices" can tell a reading
 * from an ordinary voice group. A database without them refuses the whole read (42703), so the read falls back to
 * the columns every database has: the list never goes blank for want of that migration.
 */
export function useVoiceGroups(reportId: string | null) {
  return useQuery({
    queryKey: ["lesson-monitor", "voices", reportId],
    enabled: !!reportId,
    retry: false,
    structuralSharing: false,
    queryFn: async (): Promise<VoiceGroupRow[]> => {
      let { data, error } = await db.from("lesson_monitor_voice_groups")
        .select("group_key, seconds, line_count, suggested_student, suggested_score, answer, student_id, kind, answer_source, wait_reason")
        .eq("report_id", reportId);
      if (error) {
        ({ data, error } = await db.from("lesson_monitor_voice_groups")
          .select("group_key, seconds, line_count, suggested_student, suggested_score, answer, student_id")
          .eq("report_id", reportId));
      }
      if (error) {
        const none: VoiceGroupRow[] = [];
        FAILED_VOICE_READS.add(none);
        return none;
      }
      return ((data ?? []) as VoiceGroupRow[]).map((r) => ({ ...r, seconds: Number(r.seconds) }));
    },
  });
}

/** The children of the lesson, for naming voices (staff of the lesson only). */
export function useLessonRoster(sessionId: string | null) {
  return useQuery({
    queryKey: ["lesson-monitor", "roster", sessionId],
    enabled: !!sessionId,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async (): Promise<{ id: string; name: string }[]> => {
      const { data, error } = await db.rpc("lesson_speaker_roster", { p_session: sessionId });
      if (error) return [];
      return ((data ?? []) as { student_id: string; full_name: string }[]).map((k) => ({ id: k.student_id, name: k.full_name }));
    },
  });
}

export function useNameVoiceGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { reportId: string; group: string; answer: VoiceAnswer | null; childId?: string | null }) => {
      const { error } = await db.rpc("lesson_monitor_name_voice_group", {
        p_report: v.reportId, p_group: v.group, p_answer: v.answer, p_student: v.answer === "child" ? v.childId ?? null : null,
      });
      if (error) throw error;
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["lesson-monitor", "voices", v.reportId] }),
  });
}

/** The kill switch: a teacher of the class may always stop it. */
export function useStopPilot() {
  const done = useInvalidate();
  return useMutation({
    mutationFn: async (classId: string) => {
      const { error } = await db.rpc("lesson_monitor_set_class", { p_class: classId, p_enabled: false, p_consent_note: "stopped by the teacher" });
      if (error) throw error;
    },
    onSuccess: done,
  });
}
