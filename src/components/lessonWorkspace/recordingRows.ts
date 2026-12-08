import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { recordedLessonState } from "@/lib/recordedLessonState";
import {
  canListenFor, lessonLifecycle, recordingRowState, reportDaysOf, reportReadableFor, type CallerTeacher, type RecordingRowState,
} from "@/lib/lessonWorkspace";

/**
 * The recorder's state of each lesson on the lesson reports list (Project Aurelia, LI-INTEGRATION), for the
 * lessons the signed-in person TEACHES (sessions.teacher_id is their teacher row). A TA's or an admin's
 * rows get nothing: the lesson monitor is the lesson's own teacher's.
 *
 * READS ONLY, as the caller, each one soft (a refused or missing read leaves the rows without a state and
 * sets `incomplete`, which the page says with Retry): the same tables and the same choice of recording as useLessonWorkspace (the recording
 * that has a monitor report wins, else the newest), read for all the lessons at once. The words are
 * lessonLifecycle's, through recordingRowState. Nothing is written.
 *
 * Also counts the lesson monitor reports with no lesson attached (session_id null: the lesson was deleted
 * after the report was made), which only the pilot reader lists.
 */
const db = supabase as any;

async function soft<T>(p: PromiseLike<{ data: T | null; error: any; count?: number | null }>): Promise<{ ok: boolean; data: T | null; count: number | null }> {
  try {
    const { data, error, count } = await p;
    return error ? { ok: false, data: null, count: null } : { ok: true, data, count: count ?? null };
  } catch {
    return { ok: false, data: null, count: null };
  }
}

export interface RecordingRows {
  /** Session id -> the recorder's line; a lesson without a readable recording has no entry. */
  bySession: Record<string, RecordingRowState>;
  /** Monitor reports this person can read that have no lesson attached; null when the read failed. */
  withoutLesson: number | null;
  /**
   * A read this needs failed (the caller's teacher rows, their lessons, the recordings, the reports or the
   * Lark tracks), so some rows may lack the recorder's line. The page says so with Retry; a missing line is
   * then never read as "not recorded" (LI r3, ruling 4).
   */
  incomplete: boolean;
}

export function useRecordingRows(userId: string | null | undefined, sessionIds: string[], enabled: boolean) {
  const key = sessionIds.join(",");
  return useQuery({
    queryKey: ["lesson-workspace-rows", userId ?? null, key],
    enabled: enabled && !!userId,
    staleTime: 60_000,
    queryFn: async (): Promise<RecordingRows> => {
      // The report window (LI r3, ruling 3), readable by teachers (lesson_monitor_settings_read); a failed read
      // leaves it unknown, never 30.
      const [orphans, settings] = await Promise.all([
        soft<any[]>(db.from("lesson_monitor_reports").select("id", { count: "exact", head: true }).is("session_id", null)),
        soft<any>(db.from("lesson_monitor_settings").select("report_days").eq("id", 1).maybeSingle()),
      ]);
      const withoutLesson = orphans.ok ? orphans.count ?? 0 : null;
      const reportDays = reportDaysOf(settings);
      if (!sessionIds.length) return { bySession: {}, withoutLesson, incomplete: false };

      const t = await soft<any[]>(db.from("teachers").select("id, is_active").eq("user_id", userId));
      if (!t.ok) return { bySession: {}, withoutLesson, incomplete: true };
      const tIds = (t.data ?? []).map((r: any) => r.id);
      if (!tIds.length) return { bySession: {}, withoutLesson, incomplete: false };
      const callerTeachers: CallerTeacher[] = (t.data ?? []).map((r: any) => ({ id: String(r.id), active: r.is_active !== false }));
      // teacher_id and date only to decide whether this login could read the lesson's monitor report (ruling 2).
      const own = await soft<any[]>(db.from("sessions").select("id, teacher_id, date").in("id", sessionIds).in("teacher_id", tIds));
      if (!own.ok) return { bySession: {}, withoutLesson, incomplete: true };
      const ownRows = (own.data ?? []) as { id: string; teacher_id: string | null; date: string | null }[];
      const ownIds = ownRows.map((r) => r.id as string);
      const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
      if (!ownIds.length) return { bySession: {}, withoutLesson, incomplete: false };

      const [recs, reports] = await Promise.all([
        soft<any[]>(db.from("class_recordings")
          .select("id, session_id, status, scheduled_start, scheduled_end, started_at, abandon_reason, audio_deleted_at")
          .in("session_id", ownIds).eq("purpose", "lesson").neq("status", "armed")
          .order("started_at", { ascending: false })),
        // Readable by the lesson's own teacher only (RLS).
        soft<any[]>(db.from("lesson_monitor_reports").select("session_id, recording_id").in("session_id", ownIds)),
      ]);
      const recRows = recs.data ?? [];
      const reportRows = reports.data ?? [];
      const recIds = recRows.map((r: any) => r.id);
      const tracks = recIds.length
        ? await soft<any[]>(db.from("class_recording_tracks").select("recording_id, track, import_state, import_updated_at, expected_ms").in("recording_id", recIds))
        : { ok: true, data: [] as any[], count: null };
      // Confirmed parts of the mic tracks still importing (one read, only when there are any), so a dead import's row
      // reads "Stopped" with its figures rather than "In progress" (lessonLifecycle's larkProgress).
      const importingTracks = (tracks.data ?? []).filter((x: any) => x.import_state === "importing" && /^mic[1-8]$/.test(String(x.track)));
      const readAt = Date.now();
      const larkParts = importingTracks.length
        ? await soft<any[]>(db.from("class_recording_chunks").select("recording_id, track")
          .in("recording_id", [...new Set(importingTracks.map((x: any) => x.recording_id))])
          .in("track", ["mic1", "mic2", "mic3", "mic4", "mic5", "mic6", "mic7", "mic8"]).not("confirmed_at", "is", null))
        : { ok: true, data: [] as any[], count: null };

      const bySession: Record<string, RecordingRowState> = {};
      for (const sid of ownIds) {
        const mine = recRows.filter((r: any) => r.session_id === sid);
        const myReports = reportRows.filter((r: any) => r.session_id === sid);
        const reportRow = myReports.find((r: any) => mine.some((x: any) => x.id === r.recording_id)) ?? myReports[0] ?? null;
        const rec = (reportRow && mine.find((x: any) => x.id === reportRow.recording_id)) ?? mine[0] ?? null;
        if (!rec) continue;
        const audioDeleted = rec.status === "deleted" || !!rec.audio_deleted_at;
        const lessonS = rec.scheduled_start && rec.scheduled_end
          ? Math.round((Date.parse(rec.scheduled_end) - Date.parse(rec.scheduled_start)) / 1000) || null
          : null;
        const mic = (tracks.data ?? []).filter((x: any) => x.recording_id === rec.id && typeof x.track === "string" && /^mic[1-8]$/.test(x.track));
        const importingMics = mic.filter((x: any) => x.import_state === "importing");
        const stamps = importingMics.map((x: any) => Date.parse(x.import_updated_at ?? "")).filter((x: number) => Number.isFinite(x));
        const need = importingMics.reduce((a: number, x: any) => a + (Number(x.expected_ms) > 0 ? Math.ceil(Number(x.expected_ms) / 240000) : NaN), 0);
        const lark = mic.length
          ? {
            importing: importingMics.length, complete: mic.filter((x: any) => x.import_state === "complete").length,
            ...(importingMics.length ? {
              readAt, audioGone: audioDeleted,
              lastUpdateAt: stamps.length ? new Date(Math.max(...stamps)).toISOString() : null,
              partsDone: larkParts.ok && larkParts.data
                ? larkParts.data.filter((c: any) => c.recording_id === rec.id && importingMics.some((t: any) => t.track === c.track)).length : null,
              partsTotal: Number.isFinite(need) ? need : null,
            } : {}),
          }
          : null;
        const state = recordedLessonState({
          status: rec.status, abandonReason: rec.abandon_reason ?? null, audioDeleted,
          hasReport: !!reportRow, run: null, recordedS: null, lessonS,
        });
        const sess = ownRows.find((r) => r.id === sid);
        const facts = {
          isAdmin: false, callerTeachers, sessionTeacherId: sess?.teacher_id ?? null,
          classTeacherIds: null, classDefaultTeacherId: null, lessonDate: sess?.date ?? null, today, reportDays,
        };
        const life = lessonLifecycle({
          recording: state, recordingRead: "ok", recordedS: null, abandonReason: rec.abandon_reason ?? null, runReason: null,
          lark, draft: null, approvedAt: null, runsVisible: false,
          canListen: canListenFor(facts),
          // A failed report read is not "no report": then the list cannot say a transcript was never made.
          reportReadable: reports.ok ? reportReadableFor(facts) : "unknown",
          reportDays,
        });
        const row = recordingRowState(life);
        if (row) bySession[sid] = row;
      }
      return { bySession, withoutLesson, incomplete: !recs.ok || !reports.ok || !tracks.ok };
    },
  });
}
