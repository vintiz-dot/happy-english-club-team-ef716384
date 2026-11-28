import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { recordedLessonState } from "@/lib/recordedLessonState";
import {
  isStaffRole, lessonLifecycle, monitorView,
  type GroupRowIn, type Lifecycle, type MonitorView,
} from "@/lib/lessonWorkspace";

/**
 * Everything the lesson workspace shows for one lesson (Project Aurelia, LI-WORKSPACE).
 *
 * READS ONLY, as the signed-in person: RLS decides who sees what, and nothing here uses the service role.
 * Each source is optional and soft, exactly like useSessionClassReport: a table that is missing, a policy
 * that refuses, or a read that fails leaves its part empty and never fails the page. Only the lesson row
 * itself is required.
 *
 * Unlike useLessonMonitor.useReport, opening the workspace does NOT mark the report opened
 * (lesson_monitor_report_feedback): this hook writes nothing. The integration decides whether to call it.
 *
 * Who sees the monitor: lesson_monitor_reports is readable by the lesson's own teacher only. An admin, a TA
 * or a cover teacher reads no row, and the panels say so (monitorAccess) instead of "nothing recorded".
 */
const db = supabase as any;

/** A query whose table or policy is missing must not take the page down. */
async function soft<T>(p: PromiseLike<{ data: T | null; error: any }>): Promise<{ ok: boolean; data: T | null }> {
  try {
    const { data, error } = await p;
    return error ? { ok: false, data: null } : { ok: true, data };
  } catch {
    return { ok: false, data: null };
  }
}

export type MonitorAccess =
  /** The caller read the monitor report: the panels show it. */
  | "visible"
  /** An admin: the database never lets the office read a monitor report. */
  | "not_own_teacher"
  /** No report row came back: none exists, or the caller is not the lesson's own teacher. */
  | "none_readable";

export interface WorkspaceLesson {
  id: string;
  classId: string;
  className: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  status: string;
}

export interface WorkspaceRecording {
  id: string;
  status: string;
  audioDeleted: boolean;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  /** Seconds of confirmed teacher/room audio; null when the chunks could not be read. */
  recordedS: number | null;
}

export interface LessonWorkspaceData {
  lesson: WorkspaceLesson | null;
  recording: WorkspaceRecording | null;
  lifecycle: Lifecycle;
  /** "present" while the recording's audio exists, "deleted" after retention, "none" with no recording. */
  audio: "present" | "deleted" | "none";
  report: { id: string; recordingId: string; madeAt: string | null } | null;
  monitor: MonitorView | null;
  monitorAccess: MonitorAccess;
  groups: GroupRowIn[];
  roster: { id: string; name: string }[];
  /** The caller's role is staff (admin or teacher) by the app's role check. */
  isStaff: boolean;
  isAdmin: boolean;
}

const EMPTY_LIFE: Lifecycle = lessonLifecycle({
  recording: null, recordingRead: "none", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false,
});

export function useLessonWorkspace(sessionId: string | undefined) {
  const { role } = useAuth() as any;
  const isAdmin = role === "admin";
  const isStaff = isStaffRole(role);
  return useQuery({
    queryKey: ["lesson-workspace", sessionId, role ?? null],
    enabled: !!sessionId,
    staleTime: 60_000,
    queryFn: async (): Promise<LessonWorkspaceData> => {
      const { data: s, error } = await db.from("sessions")
        .select("id, class_id, date, start_time, end_time, status, classes(name)").eq("id", sessionId).maybeSingle();
      if (error) throw error;
      if (!s) {
        return {
          lesson: null, recording: null, lifecycle: EMPTY_LIFE, audio: "none", report: null, monitor: null,
          monitorAccess: isAdmin ? "not_own_teacher" : "none_readable", groups: [], roster: [], isStaff, isAdmin,
        };
      }
      const sid = s.id as string;

      const [recs, reports, draft, approved] = await Promise.all([
        soft<any[]>(db.from("class_recordings")
          .select("id, status, scheduled_start, scheduled_end, started_at, abandon_reason, audio_deleted_at")
          .eq("session_id", sid).eq("purpose", "lesson").neq("status", "armed")
          .order("started_at", { ascending: false }).limit(5)),
        // Readable by the lesson's own teacher only (RLS). More than one when a lesson was recorded twice.
        soft<any[]>(db.from("lesson_monitor_reports").select("*").eq("session_id", sid).order("made_at", { ascending: false }).limit(5)),
        soft<any>(db.from("lesson_report_drafts").select("status").eq("session_id", sid).maybeSingle()),
        soft<any>(db.from("lesson_reports").select("approved_at").eq("session_id", sid).maybeSingle()),
      ]);

      const reportRows = reports.data ?? [];
      const recRows = recs.data ?? [];
      // The recording that has a report wins; else the newest one.
      const reportRow = reportRows.find((r) => recRows.some((x) => x.id === r.recording_id)) ?? reportRows[0] ?? null;
      const rec = (reportRow && recRows.find((x) => x.id === reportRow.recording_id)) ?? recRows[0] ?? null;

      let recording: WorkspaceRecording | null = null;
      let lark: { importing: number; complete: number } | null = null;
      let run: { outcome: string; reason: string | null } | null = null;
      if (rec) {
        const [last, tracks, runs] = await Promise.all([
          // The LAST confirmed teacher/room chunk (a Lark mic's times are on its own clock), as RecordedInClass reads it.
          soft<any[]>(db.from("class_recording_chunks").select("t_end_ms").eq("recording_id", rec.id)
            .in("track", ["teacher", "room"]).not("confirmed_at", "is", null).order("t_end_ms", { ascending: false }).limit(1)),
          soft<any[]>(db.from("class_recording_tracks").select("track, import_state").eq("recording_id", rec.id)),
          // Admin only (RLS): for anyone else this comes back empty, which says nothing.
          isAdmin
            ? soft<any[]>(db.from("lesson_monitor_runs").select("outcome, reason").eq("recording_id", rec.id).limit(1))
            : Promise.resolve({ ok: false, data: null }),
        ]);
        const recordedS = last.ok ? (last.data && last.data[0] ? Math.round(Number(last.data[0].t_end_ms) / 1000) || 0 : 0) : null;
        recording = {
          id: rec.id, status: rec.status, audioDeleted: rec.status === "deleted" || !!rec.audio_deleted_at,
          scheduledStart: rec.scheduled_start ?? null, scheduledEnd: rec.scheduled_end ?? null, recordedS,
        };
        const mic = (tracks.data ?? []).filter((t: any) => typeof t.track === "string" && /^mic[1-4]$/.test(t.track));
        lark = mic.length
          ? { importing: mic.filter((t: any) => t.import_state === "importing").length, complete: mic.filter((t: any) => t.import_state === "complete").length }
          : null;
        run = runs.ok && runs.data && runs.data[0] ? { outcome: String(runs.data[0].outcome), reason: runs.data[0].reason ?? null } : null;
      }

      const lessonS = rec?.scheduled_start && rec?.scheduled_end
        ? Math.round((Date.parse(rec.scheduled_end) - Date.parse(rec.scheduled_start)) / 1000) || null
        : null;
      const hasReport = !!reportRow || run?.outcome === "report_made";
      const state = recording
        ? recordedLessonState({
          status: recording.status, abandonReason: rec.abandon_reason ?? null, audioDeleted: recording.audioDeleted,
          hasReport, run: run && run.outcome !== "report_made" ? run : null, recordedS: recording.recordedS, lessonS,
        })
        : null;
      const draftStatus = draft.data?.status;
      const lifecycle = lessonLifecycle({
        recording: state,
        recordingRead: recording ? "ok" : recs.ok ? "none" : "unreadable",
        recordedS: recording?.recordedS ?? null,
        abandonReason: rec?.abandon_reason ?? null,
        runReason: run?.reason ?? null,
        lark,
        draft: draftStatus === "building" || draftStatus === "ready" || draftStatus === "failed" ? draftStatus : null,
        approvedAt: approved.data?.approved_at ?? null,
        runsVisible: isAdmin,
      });

      // The monitor: only when the caller read the report row.
      let groups: GroupRowIn[] = [];
      let roster: { id: string; name: string }[] = [];
      let monitor: MonitorView | null = null;
      if (reportRow?.body) {
        const [g, r] = await Promise.all([
          soft<any[]>(db.from("lesson_monitor_voice_groups")
            .select("group_key, seconds, line_count, suggested_student, suggested_score, answer, student_id").eq("report_id", reportRow.id)),
          soft<any[]>(db.rpc("lesson_speaker_roster", { p_session: sid })),
        ]);
        groups = ((g.data ?? []) as GroupRowIn[]).map((x) => ({ ...x, seconds: Number(x.seconds) }));
        roster = ((r.data ?? []) as { student_id: string; full_name: string }[]).map((k) => ({ id: k.student_id, name: k.full_name }));
        const names = new Map(roster.map((k) => [k.id, k.name]));
        monitor = monitorView({ body: reportRow.body, groups, nameOf: (id) => names.get(id) ?? "a child" });
      }

      return {
        lesson: {
          id: sid, classId: s.class_id, className: s.classes?.name ?? "", date: s.date,
          startTime: s.start_time ?? null, endTime: s.end_time ?? null, status: s.status,
        },
        recording,
        lifecycle,
        audio: !recording ? "none" : recording.audioDeleted ? "deleted" : "present",
        report: reportRow ? { id: reportRow.id, recordingId: reportRow.recording_id, madeAt: reportRow.made_at ?? null } : null,
        monitor,
        monitorAccess: reportRow ? "visible" : isAdmin ? "not_own_teacher" : "none_readable",
        groups,
        roster,
        isStaff,
        isAdmin,
      };
    },
  });
}
