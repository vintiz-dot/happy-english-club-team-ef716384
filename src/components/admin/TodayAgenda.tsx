/**
 * Admin home > Today: today's lessons in time order, with the teacher and the
 * register as the database holds it. A lesson in progress (by the Hanoi clock)
 * carries the LiveDot and a NowLine along its bottom edge.
 *
 * The read is unchanged; a failed read now throws instead of becoming an
 * empty day, and a failed register read says "marks unavailable" instead of 0.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, NAME, SkeletonRows, StatusBadge, TextLink } from "@/components/aurelia";
import { LiveDot } from "@/components/fx/LiveDot";
import { NowLine, nowFraction } from "@/components/fx/NowLine";

export interface AgendaSession {
  id: string;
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
  const today = dayjs().format("YYYY-MM-DD");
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

/** The register as given: marked of enrolled, then present and absent. */
function marksLine(s: AgendaSession): string | null {
  if (s.marksUnavailable) return "Marks unavailable";
  const parts: string[] = [];
  if (s.enrolledCount > 0) parts.push(`${s.attendance?.total || 0} of ${s.enrolledCount} marked`);
  if (s.attendance) {
    parts.push(`${s.attendance.present} present${s.attendance.absent > 0 ? `, ${s.attendance.absent} absent` : ""}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function TodayAgenda() {
  const { data, isLoading, isError, isFetching, refetch } = useTodayAgenda();
  const now = useMinuteClock();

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

  return (
    <ol aria-label="Today's lessons, by start time" className="min-w-0 divide-y divide-hec-line border-y border-hec-line">
      {sessions.map((s) => {
        const fraction = s.startTime && s.endTime ? nowFraction(s.startTime, s.endTime, now) : 0;
        const live = fraction > 0 && fraction < 1;
        const marks = marksLine(s);
        return (
          <li key={s.id} className="relative flex min-w-0 items-start gap-4 py-4">
            <p className="shrink-0 whitespace-nowrap pt-0.5 text-hec-small tabular-nums text-hec-ink-soft">
              <time>{s.startTime}</time>–<time>{s.endTime}</time>
            </p>
            <div className="min-w-0 flex-1 space-y-1">
              <p className={cn(NAME, "text-hec-body font-medium text-hec-ink")}>{s.className}</p>
              <p className={cn(NAME, "text-hec-small text-hec-ink-soft")}>{s.teacherName}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                {live ? (
                  <span className="inline-flex items-center gap-2 text-hec-caption font-medium text-hec-brass">
                    <LiveDot />
                    In progress
                  </span>
                ) : s.status === "Held" ? (
                  <StatusBadge tone="success">Done</StatusBadge>
                ) : s.status === "Scheduled" ? (
                  <StatusBadge tone="neutral">Upcoming</StatusBadge>
                ) : null}
                {marks && (
                  <span className="text-hec-caption tabular-nums text-hec-ink-soft">{marks}</span>
                )}
              </div>
            </div>
            {live && <NowLine start={s.startTime} end={s.endTime} />}
          </li>
        );
      })}
    </ol>
  );
}
