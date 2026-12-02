/**
 * Admin home > Today: today's lessons in time order, with the teacher and the
 * register as the database holds it. A lesson in progress (by the Hanoi clock)
 * carries the LiveDot and a NowLine along its bottom edge.
 *
 * The read is unchanged; a failed read now throws instead of becoming an
 * empty day, and a failed register read says "marks unavailable" instead of 0.
 *
 * Each lesson says where it stands by the Hanoi clock and its own data:
 * before its start "Upcoming"; between start and end "In progress"; after its
 * end with no marks "Register not taken" (warn); with marks "n of m marked";
 * Held as the status says. A lesson that has not started never shows
 * "0 of n marked". A row whose register was not taken opens that lesson's
 * register (/schedule?session=<id>); every other row opens that
 * class's workspace.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useHanoiDayKey } from "@/components/admin/home/useHanoiDay";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, FOCUS, NAME, SkeletonRows, StatusBadge, TextLink } from "@/components/aurelia";
import { GROUP_CAPTION } from "@/components/admin/AdminAlerts";
import { LiveDot } from "@/components/fx/LiveDot";
import { NowLine, nowFraction } from "@/components/fx/NowLine";

export interface AgendaSession {
  id: string;
  /** The lesson's class, for the row's link to the class workspace. */
  classId: string;
  className: string;
  teacherName: string;
  startTime: string;
  endTime: string;
  status: string;
  attendance: { present: number; absent: number; excused: number; total: number } | null;
  enrolledCount: number;
  /** The register read failed: the marks are unknown, not zero. */
  marksUnavailable: boolean;
}

/** Today's lessons. Shared by the agenda and the home's header sentence (one query, one cache entry). */
export function useTodayAgenda() {
  // Today in Hanoi, the same clock that decides "in progress" below (was the device's day).
  // Held as state that changes only at Hanoi midnight: a home left open overnight moves to the
  // new day's lessons (new key, new read) without re-rendering anything every minute.
  const today = useHanoiDayKey();
  return useQuery({
    queryKey: ["today-agenda", today],
    queryFn: async () => {
      // Fetch sessions and all attendance for today's sessions in parallel
      const { data: sessionsData, error: sessionsError } = await supabase
        .from("sessions")
        .select("id, start_time, end_time, status, class_id, class:classes(name), teacher:teachers(full_name)")
        .eq("date", today)
        .in("status", ["Scheduled", "Held"])
        .order("start_time");
      if (sessionsError) throw sessionsError;

      const sessionIds = (sessionsData || []).map(s => s.id);
      const classIds = [...new Set((sessionsData || []).map(s => s.class_id))];

      // Parallel: attendance + enrolled counts
      const [attendanceRes, enrollmentsRes] = await Promise.all([
        sessionIds.length > 0
          ? supabase
              .from("attendance")
              .select("session_id, status")
              .in("session_id", sessionIds)
          : Promise.resolve({ data: [] }),
        classIds.length > 0
          ? supabase
              .from("enrollments")
              .select("class_id, student_id")
              .in("class_id", classIds)
              .or(`end_date.is.null,end_date.gte.${today}`)
              .lte("start_date", today)
          : Promise.resolve({ data: [] }),
      ]);
      const marksFailed = "error" in attendanceRes && !!attendanceRes.error;
      const enrolledFailed = "error" in enrollmentsRes && !!enrollmentsRes.error;

      // Count attendance per session
      const attendanceBySession: Record<string, { present: number; absent: number; excused: number; total: number }> = {};
      for (const a of attendanceRes.data || []) {
        if (!attendanceBySession[a.session_id]) attendanceBySession[a.session_id] = { present: 0, absent: 0, excused: 0, total: 0 };
        attendanceBySession[a.session_id].total++;
        if (a.status === "Present") attendanceBySession[a.session_id].present++;
        else if (a.status === "Absent") attendanceBySession[a.session_id].absent++;
        else if (a.status === "Excused") attendanceBySession[a.session_id].excused++;
      }

      // Count enrolled students per class
      const enrolledByClass: Record<string, number> = {};
      const seenEnrollments = new Set<string>();
      for (const e of enrollmentsRes.data || []) {
        const key = `${e.class_id}-${e.student_id}`;
        if (!seenEnrollments.has(key)) {
          seenEnrollments.add(key);
          enrolledByClass[e.class_id] = (enrolledByClass[e.class_id] || 0) + 1;
        }
      }

      const sessions: AgendaSession[] = (sessionsData || []).map((s: any) => ({
        id: s.id,
        classId: s.class_id,
        className: s.class?.name || "Class",
        teacherName: s.teacher?.full_name || "TBD",
        startTime: s.start_time?.slice(0, 5) || "",
        endTime: s.end_time?.slice(0, 5) || "",
        status: s.status,
        attendance: attendanceBySession[s.id] || null,
        enrolledCount: enrolledByClass[s.class_id] || 0,
        marksUnavailable: marksFailed || enrolledFailed,
      }));

      return { sessions };
    },
    staleTime: 2 * 60 * 1000,
  });
}

/** Re-reads the clock once a minute, so "in progress" starts and ends on time. */
function useMinuteClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

type LessonPhase = "before" | "live" | "after";

/** Where the Hanoi clock is against the lesson's own times. Without times, nothing is claimed about the clock. */
function phaseOf(s: AgendaSession, now: Date): LessonPhase | null {
  if (!s.startTime || !s.endTime) return null;
  const f = nowFraction(s.startTime, s.endTime, now);
  if (f >= 1) return "after";
  if (f > 0) return "live";
  return "before";
}

/** How many marks the register holds for this lesson (0 when none were read). */
const marksTaken = (s: AgendaSession) => s.attendance?.total ?? 0;

/**
 * The register as given: "n of m marked", then present and absent. Shown only
 * once there are marks; a lesson with none says so through its state instead.
 */
function marksLine(s: AgendaSession): string | null {
  if (s.marksUnavailable) return "Marks unavailable";
  const n = marksTaken(s);
  if (n === 0 || !s.attendance) return null;
  const parts: string[] = [];
  parts.push(s.enrolledCount > 0 ? `${n} of ${s.enrolledCount} marked` : `${n} marked`);
  parts.push(`${s.attendance.present} present${s.attendance.absent > 0 ? `, ${s.attendance.absent} absent` : ""}`);
  return parts.join(" · ");
}

/**
 * The lesson's state, in words (also the row's accessible name). A lesson
 * without both times makes no claim about the clock: it is not "Upcoming"
 * all day. It says only what the database says (Held, Cancelled), or nothing.
 */
function stateWords(s: AgendaSession, phase: LessonPhase | null): string | null {
  if (s.status === "Cancelled") return "Cancelled";
  if (phase === null) return s.status === "Held" ? "Held" : null;
  const unmarked = !s.marksUnavailable && marksTaken(s) === 0;
  if (phase === "live") return "In progress";
  if (phase === "after" && unmarked) return s.status === "Held" ? "Held, register not taken" : "Register not taken";
  if (s.status === "Held") return "Held";
  if (phase === "after") return "Ended";
  return "Upcoming";
}

/** The one actionable state: the lesson has ended, it is not cancelled, and the register holds no marks. */
function registerNotTaken(s: AgendaSession, phase: LessonPhase | null): boolean {
  return phase === "after" && s.status !== "Cancelled" && !s.marksUnavailable && marksTaken(s) === 0;
}

function StateBadge({ s, phase }: { s: AgendaSession; phase: LessonPhase | null }) {
  if (s.status === "Cancelled") return <StatusBadge tone="neutral">Cancelled</StatusBadge>;
  if (phase === null) return s.status === "Held" ? <StatusBadge tone="success">Held</StatusBadge> : null;
  const unmarked = !s.marksUnavailable && marksTaken(s) === 0;
  if (phase === "live") {
    return (
      <span className="inline-flex items-center gap-2 text-hec-caption font-medium text-hec-brass">
        <LiveDot />
        In progress
      </span>
    );
  }
  if (phase === "after" && unmarked) {
    return (
      <>
        {s.status === "Held" ? <StatusBadge tone="success">Held</StatusBadge> : null}
        <StatusBadge tone="warn">Register not taken</StatusBadge>
      </>
    );
  }
  if (s.status === "Held") return <StatusBadge tone="success">Held</StatusBadge>;
  if (phase === "after") return <StatusBadge tone="neutral">Ended</StatusBadge>;
  return <StatusBadge tone="neutral">Upcoming</StatusBadge>;
}

/*
 * The same row rhythm as the decision list (py-3, cells on the first
 * baseline), so the first lesson sits level with the first decision:
 *   time in a fixed tabular column | class, teacher, state (wraps, never cut) | chevron.
 *
 * C4 (R7-ADMIN Major H4): that needs the list to be at least 20rem wide. The list is a size container and its
 * rows ask IT, not the window, how wide it is: narrower (the Today column at 1280 px is about 290 px), the time
 * sits on its own line above the class, so the class, the teacher and the state take the row's whole width
 * ("(Mon/W" / "ed)" broke inside a word in a 190 px column, and "Register not taken" became a three-line circle).
 * C10 (R13-ADMIN Minor H10): the side-by-side row needs 26rem (416 px), not 20rem. At 1280 the 7-5 split's Today
 * column is about 360 px: over 20rem, so the 5.5rem time column stayed beside a name column of about 240 px and a long
 * class name ran over three lines. Now the time sits above the name there, as on a phone, and the name has the row's
 * whole width (about 330 px: two lines); 1440 (about 425 px) keeps the time beside the name.
 * Written out in full for each cell: Tailwind reads class names from the source text.
 */
const ROW_LINK = cn(
  "relative -mx-2 grid min-h-hec-target min-w-0 grid-cols-[minmax(0,1fr)_1rem] items-baseline gap-x-3 gap-y-1 rounded-hec-md px-2 py-3",
  "[@container(min-width:26rem)]:grid-cols-[5.5rem_minmax(0,1fr)_1rem] [@container(min-width:26rem)]:gap-y-0",
  "transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60 active:bg-hec-sunken",
  FOCUS,
);
const ROW_TIME = "col-start-1 row-start-1";
const ROW_BODY =
  "col-start-1 row-start-2 [@container(min-width:26rem)]:col-start-2 [@container(min-width:26rem)]:row-start-1";
const ROW_CHEVRON = "col-start-2 row-start-1 [@container(min-width:26rem)]:col-start-3";

export function TodayAgenda() {
  const { data, isLoading, isError, isFetching, refetch } = useTodayAgenda();

  if (isLoading) return <SkeletonRows rows={3} figure={false} label="Loading today's lessons" />;

  if (isError) {
    return (
      <ErrorState
        title="Today's lessons could not be loaded"
        body="This is not an empty day: the timetable did not answer. Nothing was changed."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  const sessions = data?.sessions || [];

  if (sessions.length === 0) {
    return (
      <EmptyState
        compact
        title="No lessons today"
        body="Nothing is scheduled or held on the timetable for today."
        action={<TextLink to="/schedule" arrow>Open the schedule</TextLink>}
      />
    );
  }

  return <AgendaList sessions={sessions} />;
}

/**
 * The list itself: the one part that follows the clock. The minute clock
 * lives here, so its tick re-renders these rows only (each live row's NowLine
 * keeps its own 30-second tick), never the agenda's read or the home.
 */
function AgendaList({ sessions }: { sessions: AgendaSession[] }) {
  const now = useMinuteClock();
  return (
    <div className="min-w-0">
      {/* Same caption line as the first group under "Needs a decision", so both columns start on one rule. */}
      <h3 className={GROUP_CAPTION}>
        Lessons
        <span className="tabular-nums text-hec-ink-faint">{sessions.length}</span>
      </h3>
      {/* A size container: each row lays itself out by the list's own width (ROW_LINK). */}
      <ol
        aria-label="Today's lessons, by start time"
        className="mt-2 min-w-0 divide-y divide-hec-line border-y border-hec-line [container-type:inline-size]"
      >
        {sessions.map((s) => {
          const phase = phaseOf(s, now);
          const live = phase === "live";
          const marks = marksLine(s);
          const words = stateWords(s, phase);
          const timeWords =
            s.startTime && s.endTime ? `${s.startTime}–${s.endTime}` : s.startTime ? `From ${s.startTime}` : "Time not set";
          // A lesson whose register was not taken opens that lesson's register on the admin's Schedule
          // (the page opens its sheet from ?session=; the teacher's attendance page lists only the
          // signed-in teacher's own lessons); every other row opens the class workspace.
          const toRegister = registerNotTaken(s, phase);
          const target = toRegister ? `/schedule?session=${s.id}` : `/admin/classes/${s.classId}`;
          const name = `${s.className}, ${timeWords}, ${s.teacherName}.${words ? ` ${words}` : ""}${marks ? `, ${marks}` : ""}. ${toRegister ? "Open the register" : "Open the class"}`;
          // The state line only when there is something to say (a lesson without times may have nothing).
          const hasState = words !== null || marks !== null;
          return (
            <li key={s.id} className="min-w-0">
              <Link to={target} aria-label={name} className={ROW_LINK}>
                <span className={cn(ROW_TIME, "whitespace-nowrap text-hec-small tabular-nums text-hec-ink-soft")}>
                  {s.startTime && s.endTime ? (
                    <>
                      <time>{s.startTime}</time>–<time>{s.endTime}</time>
                    </>
                  ) : s.startTime ? (
                    <time>{s.startTime}</time>
                  ) : (
                    <span className="text-hec-ink-faint">Time not set</span>
                  )}
                </span>
                <span className={cn(ROW_BODY, "block min-w-0")}>
                  <span className={cn(NAME, "block text-hec-body font-medium text-hec-ink")}>{s.className}</span>
                  <span className={cn(NAME, "mt-0.5 block text-hec-small text-hec-ink-soft")}>{s.teacherName}</span>
                  {hasState ? (
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <StateBadge s={s} phase={phase} />
                      {marks && (
                        <span className="text-hec-caption tabular-nums text-hec-ink-soft">{marks}</span>
                      )}
                    </span>
                  ) : null}
                </span>
                <span className={cn(ROW_CHEVRON, "flex justify-end")}>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-hec-ink-soft" />
                </span>
                {live && <NowLine start={s.startTime} end={s.endTime} />}
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="mt-2">
        <TextLink to="/schedule" arrow className="[&>span]:whitespace-nowrap">Open the schedule</TextLink>
      </p>
    </div>
  );
}
