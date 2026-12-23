import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMyPilotClasses } from "@/hooks/useLessonMonitor";
import { recordedLessonState } from "@/lib/recordedLessonState";
import {
  canListenFor, classTeacherIdsOf, isStaffRole, lessonLifecycle, monitorOnFor, monitorView, reportDaysOf, reportReadableFor,
  type GroupRowIn, type Lifecycle, type LifecycleInput, type MonitorView, type Tri,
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
 * (the report feedback table): this hook writes nothing. The integration decides whether to call it.
 * The report row it reads carries the body and first_opened_at; the workspace shares that one read
 * (Aurelia C1 LI) instead of reading the body a second time.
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
  /** An admin who is not the lesson's own teacher: the database never lets the office read a monitor report. */
  | "not_own_teacher"
  /** No report row came back: none exists, or the caller is not the lesson's own teacher. */
  | "none_readable"
  /** The read of the report failed: say so, with Retry; never "not your report". */
  | "read_failed";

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
  /** What `lifecycle` was made from, so the class's monitor switch (read separately) can be applied (C5). */
  lifecycleInput?: LifecycleInput;
  /** "present" while the recording's audio exists, "deleted" after retention, "none" with no recording. */
  audio: "present" | "deleted" | "none";
  /**
   * The lesson monitor report as this one read returned it (`select("*")`), body included, so the workspace
   * reads the body ONCE (Aurelia C1 LI): useLessonMonitor.useReport runs only for the opened mark, while
   * `firstOpenedAt` is still null.
   */
  report: { id: string; recordingId: string; madeAt: string | null; body: unknown; firstOpenedAt: string | null } | null;
  monitor: MonitorView | null;
  monitorAccess: MonitorAccess;
  groups: GroupRowIn[];
  roster: { id: string; name: string }[];
  /** The caller's role is staff (admin or teacher) by the app's role check. */
  isStaff: boolean;
  isAdmin: boolean;
  /** May this login read the lesson's recordings (recorder_can_listen, mirrored by canListenFor)? */
  canListen: Tri;
  /** Could this login read the lesson monitor's report if one existed (reportReadableFor)? */
  reportReadable: Tri;
  /** The report window as read (lesson_monitor_settings.report_days), or null when it could not be read. */
  reportDays: number | null;
}

const EMPTY_LIFE: Lifecycle = lessonLifecycle({
  recording: null, recordingRead: "none", recordedS: null, lark: null, draft: null, approvedAt: null, runsVisible: false,
});

/** Today in Hanoi (UTC+7), as lesson_monitor__today and the lesson reports list read it. */
const hanoiToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * The report window alone (lesson_monitor_settings.report_days), for the lesson monitor's own page (Aurelia C4, R7 Major
 * 1): the same soft read the workspace makes below, so both pages say the same number of days. null when it could not
 * be read; the page then says no number. Reads only, as the caller.
 */
export function useMonitorReportDays(enabled = true) {
  return useQuery({
    queryKey: ["lesson-monitor-report-days"],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<number | null> =>
      reportDaysOf(await soft<any>(db.from("lesson_monitor_settings").select("report_days").eq("id", 1).maybeSingle())),
  });
}

export function useLessonWorkspace(sessionId: string | undefined) {
  const { role, user } = useAuth() as any;
  const userId: string | null = user?.id ?? null;
  const isAdmin = role === "admin";
  const isStaff = isStaffRole(role);
  // The caller's own pilot classes: the same query (and cache) the workspace already reads for a teacher; an admin's is
  // not read, so for the office the switch stays unknown (C5).
  const pilotRows = useMyPilotClasses(role === "teacher").data;
  const withSwitch = useCallback((d: LessonWorkspaceData): LessonWorkspaceData => {
    const monitorOn = monitorOnFor(pilotRows, d.lesson?.classId, d.lesson?.date);
    return monitorOn === "no" && d.lifecycleInput ? { ...d, lifecycle: lessonLifecycle({ ...d.lifecycleInput, monitorOn }) } : d;
  }, [pilotRows]);
  return useQuery({
    queryKey: ["lesson-workspace", sessionId, role ?? null, userId],
    enabled: !!sessionId,
    staleTime: 60_000,
    // While a Lark import is unfinished, read again every minute: "Stopped" is judged against the time of the read, so an
    // open page would otherwise keep saying "In progress" after the import died (R12-LI-AUTH Minor 11).
    refetchInterval: (q) => ((q.state.data as LessonWorkspaceData | undefined)?.lifecycleInput?.lark?.importing ?? 0) > 0 ? 60_000 : false,
    queryFn: async (): Promise<LessonWorkspaceData> => {
      const { data: s, error } = await db.from("sessions")
        .select("id, class_id, date, start_time, end_time, status, teacher_id, classes(name)").eq("id", sessionId).maybeSingle();
      if (error) throw error;
      if (!s) {
        return {
          lesson: null, recording: null, lifecycle: EMPTY_LIFE, audio: "none", report: null, monitor: null,
          monitorAccess: isAdmin ? "not_own_teacher" : "none_readable", groups: [], roster: [], isStaff, isAdmin,
          canListen: isAdmin ? "yes" : "unknown", reportReadable: "unknown", reportDays: null,
        };
      }
      const sid = s.id as string;

      // Who this login is to the lesson (Project Aurelia LI r2, ruling 1): the caller's own teacher rows and the
      // class's standing teachers, read only to decide whether an EMPTY recordings or report read means "none"
      // or "not visible to you". Both soft: a failed read makes the answer "unknown", never "none".
      // The report window (LI r3, ruling 3): lesson_monitor_settings.report_days, readable by admins and
      // teachers (lesson_monitor_settings_read); a failed read leaves the window unknown, never 30.
      // All run in one batch with the lesson's own reads (none of them depends on another).
      const [mineT, cls, settings, recs, reports, draft, approved] = await Promise.all([
        userId
          ? soft<any[]>(db.from("teachers").select("id, is_active").eq("user_id", userId))
          : Promise.resolve({ ok: false, data: null }),
        s.class_id
          ? soft<any>(db.from("classes").select("default_teacher_id, schedule_template").eq("id", s.class_id).maybeSingle())
          : Promise.resolve({ ok: true, data: null }),
        soft<any>(db.from("lesson_monitor_settings").select("report_days").eq("id", 1).maybeSingle()),
        soft<any[]>(db.from("class_recordings")
          .select("id, status, scheduled_start, scheduled_end, started_at, abandon_reason, audio_deleted_at")
          .eq("session_id", sid).eq("purpose", "lesson").neq("status", "armed")
          .order("started_at", { ascending: false }).limit(5)),
        // Readable by the lesson's own teacher only (RLS). More than one when a lesson was recorded twice.
        soft<any[]>(db.from("lesson_monitor_reports").select("*").eq("session_id", sid).order("made_at", { ascending: false }).limit(5)),
        soft<any>(db.from("lesson_report_drafts").select("status, error, started_at").eq("session_id", sid).maybeSingle()),
        soft<any>(db.from("lesson_reports").select("approved_at").eq("session_id", sid).maybeSingle()),
      ]);
      const reportDays = reportDaysOf(settings);
      const facts = {
        isAdmin,
        callerTeachers: mineT.ok ? (mineT.data ?? []).map((t: any) => ({ id: String(t.id), active: t.is_active !== false })) : null,
        sessionTeacherId: (s.teacher_id as string | null) ?? null,
        classTeacherIds: cls.ok ? classTeacherIdsOf(cls.data) : null,
        classDefaultTeacherId: cls.ok && cls.data && typeof cls.data.default_teacher_id === "string" ? cls.data.default_teacher_id : null,
        lessonDate: (s.date as string | null) ?? null,
        today: hanoiToday(),
        reportDays,
      };
      const canListen = canListenFor(facts);

      const reportRows = reports.data ?? [];
      const recRows = recs.data ?? [];
      // The recording that has a report wins; else the newest one.
      const reportRow = reportRows.find((r) => recRows.some((x) => x.id === r.recording_id)) ?? reportRows[0] ?? null;
      const rec = (reportRow && recRows.find((x) => x.id === reportRow.recording_id)) ?? recRows[0] ?? null;

      let recording: WorkspaceRecording | null = null;
      let lark: LifecycleInput["lark"] = null;
      let run: { outcome: string; reason: string | null } | null = null;
      if (rec) {
        const [last, tracks, runs] = await Promise.all([
          // The LAST confirmed teacher/room chunk (a Lark mic's times are on its own clock), as RecordedInClass reads it.
          soft<any[]>(db.from("class_recording_chunks").select("t_end_ms").eq("recording_id", rec.id)
            .in("track", ["teacher", "room"]).not("confirmed_at", "is", null).order("t_end_ms", { ascending: false }).limit(1)),
          soft<any[]>(db.from("class_recording_tracks").select("track, import_state, import_updated_at, expected_ms").eq("recording_id", rec.id)),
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
        const mic = (tracks.data ?? []).filter((t: any) => typeof t.track === "string" && /^mic[1-8]$/.test(t.track));
        lark = mic.length
          ? { importing: mic.filter((t: any) => t.import_state === "importing").length, complete: mic.filter((t: any) => t.import_state === "complete").length }
          : null;
        // An unfinished import: when it last moved, and its confirmed parts (one read, only then), so a dead one reads
        // "Stopped" rather than "In progress" (lessonLifecycle's larkProgress).
        const importingMics = mic.filter((t: any) => t.import_state === "importing");
        if (lark && importingMics.length) {
          const parts = await soft<any[]>(db.from("class_recording_chunks").select("track").eq("recording_id", rec.id)
            .in("track", importingMics.map((t: any) => t.track)).not("confirmed_at", "is", null));
          const stamps = importingMics.map((t: any) => Date.parse(t.import_updated_at ?? "")).filter((x: number) => Number.isFinite(x));
          const need = importingMics.reduce((a: number, t: any) => a + (Number(t.expected_ms) > 0 ? Math.ceil(Number(t.expected_ms) / 240000) : NaN), 0);
          lark = {
            ...lark, readAt: Date.now(), audioGone: recording.audioDeleted,
            lastUpdateAt: stamps.length ? new Date(Math.max(...stamps)).toISOString() : null,
            partsDone: parts.ok && parts.data ? parts.data.length : null,
            partsTotal: Number.isFinite(need) ? need : null,
          };
        }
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
      // An empty report read says "no transcript" only when this login could read the report and the read worked.
      const reportReadable: Tri = reports.ok ? reportReadableFor(facts) : "unknown";
      const lifecycleInput: LifecycleInput = {
        recording: state,
        recordingRead: recording ? "ok" : recs.ok ? "none" : "unreadable",
        canListen,
        reportReadable,
        reportDays,
        recordedS: recording?.recordedS ?? null,
        abandonReason: rec?.abandon_reason ?? null,
        runReason: run?.reason ?? null,
        lark,
        draft: draftStatus === "building" || draftStatus === "ready" || draftStatus === "failed" ? draftStatus : null,
        draftError: typeof draft.data?.error === "string" ? draft.data.error : null,
        draftStartedAt: typeof draft.data?.started_at === "string" ? draft.data.started_at : null,
        approvedAt: approved.data?.approved_at ?? null,
        // A failed read is carried, never turned into "no draft" / "not approved" (LI r3, ruling 4).
        draftRead: draft.ok ? "ok" : "failed",
        approvalRead: approved.ok ? "ok" : "failed",
        runsVisible: isAdmin,
      };
      const lifecycle = lessonLifecycle(lifecycleInput);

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
        lifecycleInput,
        audio: !recording ? "none" : recording.audioDeleted ? "deleted" : "present",
        report: reportRow ? {
          id: reportRow.id, recordingId: reportRow.recording_id, madeAt: reportRow.made_at ?? null,
          body: reportRow.body ?? null, firstOpenedAt: reportRow.first_opened_at ?? null,
        } : null,
        monitor,
        // An admin who is the lesson's own teacher is not told "the office cannot" (R2 finding 5).
        monitorAccess: reportRow ? "visible" : !reports.ok ? "read_failed" : isAdmin && reportReadable !== "yes" ? "not_own_teacher" : "none_readable",
        groups,
        roster,
        isStaff,
        isAdmin,
        canListen,
        reportReadable,
        reportDays,
      };
    },
    // Aurelia C5 (R8 Minor 1): a class not switched on for the monitor that day (from the caller's own pilot classes, the
    // same cached read the workspace already makes for a teacher; nothing new is fetched) turns "waiting to be
    // transcribed" into "will not be", so the step, the header chip and the privacy line agree. Only "no" changes anything.
    select: pilotRows ? withSwitch : undefined,
  });
}
