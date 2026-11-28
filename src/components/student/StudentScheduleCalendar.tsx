import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { buildMonthGrid, monthKey } from "@/lib/date";
import { MonthPicker } from "@/components/MonthPicker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Award, CalendarDays, CircleCheck, Clock, Flame, NotebookPen, Send, Star, type LucideIcon } from "lucide-react";
import { ChartFrame, ErrorState, SkeletonText, StatusBadge, chartTheme } from "@/components/aurelia";
import { DataReveal } from "@/components/fx";
import { LkText } from "@/components/student/looking/LkText";
import { BiText } from "@/components/student/walls/BiText";
import { useCopy } from "@/lib/copy/useCopy";
import type { CopyEntry } from "@/lib/copy/student";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { useAgeBand } from "@/hooks/useAgeBand";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

interface StudentScheduleCalendarProps {
  studentId: string;
}

export function StudentScheduleCalendar({ studentId }: StudentScheduleCalendarProps) {
  const { en } = useCopy();
  const { band } = useAgeBand();
  // G2: the early band sees no streak numbers (R1-STUDENT-PAGES minor 11).
  const early = band === "early";
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey());

  const startDate = dayjs(`${selectedMonth}-01`).startOf("month");
  const endDate = startDate.endOf("month");
  const today = dayjs().format("YYYY-MM-DD");

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-schedule-calendar", studentId, selectedMonth],
    queryFn: async () => {
      // STU-PAGES-R2 (ruling 3): the enrolment read and every sub-read stop on their error, so a failed read is the
      // ErrorState with Retry, never an empty month or a streak of 0. Same tables, filters and columns.
      const { data: enrollments, error: enrollmentsError } = await supabase
        .from("enrollments")
        .select("class_id, start_date, end_date")
        .eq("student_id", studentId);
      if (enrollmentsError) throw enrollmentsError;

      if (!enrollments?.length) return { byDate: {}, streak: 0, longestStreak: 0, xpTrend: [] };

      // Helper: was student enrolled in this class on this date?
      const wasEnrolled = (classId: string, date: string) =>
        enrollments.some(e =>
          e.class_id === classId &&
          e.start_date <= date &&
          (!e.end_date || e.end_date >= date)
        );

      const classIds = [...new Set(enrollments.map((e) => e.class_id))];
      const from = startDate.format("YYYY-MM-DD");
      const to = endDate.format("YYYY-MM-DD");

      const [sessionsRes, attendanceRes, pointsRes, homeworksRes, submissionsRes, streakSessionsRes, streakAttendanceRes] = await Promise.all([
        supabase
          .from("sessions")
          .select("id, date, start_time, end_time, status, class_id, class:classes(name), teacher:teachers(full_name, avatar_url)")
          .in("class_id", classIds)
          .gte("date", from)
          .lte("date", to)
          .in("status", ["Held", "Scheduled"]),
        supabase
          .from("attendance")
          .select("session_id, status")
          .eq("student_id", studentId)
          .eq("status", "Present"),
        supabase
          .from("point_transactions")
          .select("points, type, date")
          .eq("student_id", studentId)
          .gte("date", from)
          .lte("date", to),
        supabase
          .from("homeworks")
          .select("id, title, due_date, class_id, classes(name)")
          .in("class_id", classIds)
          .gte("due_date", from)
          .lte("due_date", to),
        supabase
          .from("homework_submissions")
          .select("id, homework_id, status, grade, submitted_at")
          .eq("student_id", studentId),
        // Streak: last 90 days
        supabase
          .from("sessions")
          .select("id, date, class_id")
          .in("class_id", classIds)
          .gte("date", dayjs().subtract(90, "day").format("YYYY-MM-DD"))
          .lte("date", dayjs().format("YYYY-MM-DD"))
          .in("status", ["Held", "Scheduled"]),
        supabase
          .from("attendance")
          .select("session_id, status")
          .eq("student_id", studentId)
          .eq("status", "Present"),
      ]);
      for (const res of [sessionsRes, attendanceRes, pointsRes, homeworksRes, submissionsRes, streakSessionsRes, streakAttendanceRes]) {
        if (res.error) throw res.error;
      }

      // Post-filter sessions and homeworks by enrollment dates
      const filteredSessions = (sessionsRes.data || []).filter(s => wasEnrolled(s.class_id, s.date));
      const filteredHomeworks = (homeworksRes.data || []).filter(hw => hw.due_date && wasEnrolled(hw.class_id, hw.due_date));
      const filteredStreakSessions = (streakSessionsRes.data || []).filter(s => wasEnrolled(s.class_id, s.date));

      const presentSet = new Set(attendanceRes.data?.map((a) => a.session_id) || []);
      const submissionMap = new Map((submissionsRes.data || []).map(s => [s.homework_id, s]));

      // Points by date
      const pointsByDate: Record<string, Array<{ points: number; category: string }>> = {};
      for (const pt of pointsRes.data || []) {
        if (!pointsByDate[pt.date]) pointsByDate[pt.date] = [];
        pointsByDate[pt.date].push({ points: pt.points, category: pt.type });
      }

      // Homeworks by due date
      const homeworksByDate: Record<string, Array<{ id: string; title: string; className: string; submission: any }>> = {};
      for (const hw of filteredHomeworks) {
        const d = hw.due_date;
        if (!d) continue;
        if (!homeworksByDate[d]) homeworksByDate[d] = [];
        homeworksByDate[d].push({
          id: hw.id,
          title: hw.title,
          className: (hw.classes as any)?.name || "Class",
          submission: submissionMap.get(hw.id) || null,
        });
      }

      // Build byDate
      type DayInfo = {
        sessions: Array<{ name: string; time: string; endTime: string; present: boolean; teacherName: string; teacherAvatar: string | null }>;
        points: Array<{ points: number; category: string }>;
        totalPoints: number;
        attendedCount: number;
        homeworks: Array<{ id: string; title: string; className: string; submission: any }>;
      };
      const byDate: Record<string, DayInfo> = {};

      for (const s of filteredSessions) {
        if (!byDate[s.date]) byDate[s.date] = { sessions: [], points: pointsByDate[s.date] || [], totalPoints: 0, attendedCount: 0, homeworks: homeworksByDate[s.date] || [] };
        const present = presentSet.has(s.id);
        if (present) byDate[s.date].attendedCount++;
        byDate[s.date].sessions.push({
          name: (s.class as any)?.name || "Class",
          time: s.start_time?.slice(0, 5) || "",
          endTime: s.end_time?.slice(0, 5) || "",
          present,
          teacherName: (s.teacher as any)?.full_name || "Teacher",
          teacherAvatar: (s.teacher as any)?.avatar_url || null,
        });
        byDate[s.date].totalPoints = (pointsByDate[s.date] || []).reduce((sum, p) => sum + p.points, 0);
      }

      // Also add homework-only days
      for (const [d, hws] of Object.entries(homeworksByDate)) {
        if (!byDate[d]) byDate[d] = { sessions: [], points: pointsByDate[d] || [], totalPoints: 0, attendedCount: 0, homeworks: hws };
        else if (byDate[d].homeworks.length === 0) byDate[d].homeworks = hws;
      }

      // Streak
      const streakPresentSet = new Set(streakAttendanceRes.data?.map((a) => a.session_id) || []);
      const streakByDate: Record<string, { total: number; present: number }> = {};
      for (const s of filteredStreakSessions) {
        if (!streakByDate[s.date]) streakByDate[s.date] = { total: 0, present: 0 };
        streakByDate[s.date].total++;
        if (streakPresentSet.has(s.id)) streakByDate[s.date].present++;
      }

      let streak = 0;
      let longestStreak = 0;
      let currentStreak = 0;
      const sortedDates = Object.keys(streakByDate).sort().reverse();
      for (const d of sortedDates) {
        const allPresent = streakByDate[d].present === streakByDate[d].total && streakByDate[d].total > 0;
        if (allPresent) {
          currentStreak++;
          longestStreak = Math.max(longestStreak, currentStreak);
          if (streak === 0) streak = currentStreak;
        } else {
          if (streak > 0) break;
          currentStreak = 0;
        }
      }

      // XP trend
      const daysInMonth = endDate.date();
      const xpTrend: Array<{ day: number; xp: number }> = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = startDate.date(d).format("YYYY-MM-DD");
        const dayXp = (pointsByDate[dateStr] || []).reduce((s, p) => s + p.points, 0);
        xpTrend.push({ day: d, xp: dayXp });
      }

      return { byDate, streak, longestStreak, xpTrend };
    },
    enabled: !!studentId,
    staleTime: 5 * 60 * 1000,
  });

  const calendarDays = useMemo(() => buildMonthGrid(selectedMonth), [selectedMonth]);

  const weekDayHeaders = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  const getDayBg = (day: string) => {
    const info = data?.byDate[day];
    const isFuture = dayjs(day).isAfter(dayjs(), "day");
    const isToday = day === today;

    if (!info || (!info.sessions.length && !info.homeworks.length)) return "bg-hec-sunken/50";

    if (isFuture || isToday) {
      if (info.homeworks.length > 0) return "bg-hec-warn-tint border-hec-warn/30";
      return "bg-hec-sunken border-hec-line";
    }

    // Past
    if (info.sessions.length > 0 && info.attendedCount === info.sessions.length) return "bg-hec-leaf-tint border-hec-leaf/30";
    if (info.sessions.length > 0 && info.attendedCount > 0) return "bg-hec-leaf-tint border-hec-leaf/30";
    if (info.sessions.length > 0) return "bg-hec-sunken";
    if (info.homeworks.length > 0) return "bg-hec-warn-tint border-hec-warn/30";
    return "bg-hec-sunken/50";
  };

  const monthLabel = startDate.format("MMMM YYYY");
  const xpTotal = (data?.xpTrend ?? []).reduce((s, d) => s + d.xp, 0);
  const xpDays = (data?.xpTrend ?? []).filter((d) => d.xp > 0).length;
  const t = chartTheme();

  const dayIcons = (day: string) => {
    const info = data?.byDate[day];
    const icons: Array<{ Icon: LucideIcon; word: string }> = [];
    if (!info) return icons;
    const isFuture = dayjs(day).isAfter(dayjs(), "day");
    if (!isFuture && info.attendedCount > 0) icons.push({ Icon: CircleCheck, word: P["sched.inClass"].en });
    if (!isFuture && info.totalPoints > 0) icons.push({ Icon: Star, word: P["sched.xp"].en });
    if (info.homeworks.length > 0) icons.push({ Icon: NotebookPen, word: P["sched.hwDue"].en });
    if (isFuture && info.sessions.length > 0) icons.push({ Icon: CalendarDays, word: P["sched.classComing"].en });
    return icons;
  };

  // Homework state in words, in ink: work not handed in is simply still to do, the homework list's own wording
  // (homeworkLook.ts calmState), past its date or not. Never red, never "late" (owner's ruling, STU-PAGES-R2 ruling 2).
  const hwLabel = (hw: { submission: any }): { entry: CopyEntry; extra?: string; Icon: LucideIcon; good: boolean } => {
    if (hw.submission?.status === "graded") return { entry: P["sched.hw.graded"], extra: hw.submission.grade ?? undefined, Icon: CircleCheck, good: true };
    if (hw.submission?.status === "submitted") return { entry: P["sched.hw.handed"], Icon: Send, good: false };
    if (hw.submission) return { entry: P["sched.hw.waiting"], Icon: Clock, good: false };
    return { entry: P["sched.hw.todo"], Icon: NotebookPen, good: false };
  };

  // The next class, from the lessons this month's read already holds (today's or later): the first thing a child
  // looks for on a schedule. Nothing is shown for a month with no class left; nothing is guessed beyond the month.
  const nextClass = (() => {
    if (!data?.byDate) return null;
    const nowTime = dayjs().format("HH:mm");
    const days = Object.keys(data.byDate).filter((d) => d >= today).sort();
    for (const d of days) {
      const list = [...data.byDate[d].sessions]
        .filter((s) => d > today || !s.endTime || s.endTime >= nowTime)
        .sort((a, b) => a.time.localeCompare(b.time));
      if (list.length) return { day: d, session: list[0] };
    }
    return null;
  })();
  const isThisMonth = selectedMonth === monthKey();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonText heading lines={1} label={en("lk.loading")} />
        <div className="grid grid-cols-7 gap-1" aria-hidden="true">
          {Array.from({ length: 35 }, (_, i) => (
            <span key={i} className="hec-skeleton block aspect-square min-h-hec-target rounded-hec-md bg-hec-sunken" />
          ))}
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <ErrorState
        title={<LkText k="lk.schedule.errorTitle" />}
        body={<LkText k="lk.loadFailedBody" />}
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Header (STU-PAGES-R2): the next class first, the month picker beside it. The class runs are small and
          secondary, and the early band sees no streak numbers at all (G2). */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          {isThisMonth ? (
            <>
              <p className="text-hec-caption font-medium text-hec-ink-soft"><BiText entry={P["sched.next"]} viClassName="text-hec-caption" /></p>
              {nextClass ? (
                <>
                  <p className="break-words font-display text-hec-h2 font-medium text-hec-ink">{nextClass.session.name}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-hec-small tabular-nums text-hec-ink-soft">
                    <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{dayjs(nextClass.day).format("dddd D MMMM")}</span>
                    {nextClass.session.time ? <span>· {nextClass.session.time}{nextClass.session.endTime ? ` – ${nextClass.session.endTime}` : ""}</span> : null}
                  </p>
                </>
              ) : (
                <p className="text-hec-body text-hec-ink-soft"><BiText entry={P["sched.noNext"]} /></p>
              )}
            </>
          ) : (
            <p className="font-display text-hec-h2 font-medium text-hec-ink">{monthLabel}</p>
          )}
        </div>
        <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
      </div>

      {!early && (
        <dl className="flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-hec-line pt-4">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-hec-ink-soft" aria-hidden="true" />
            <dt className="text-hec-small text-hec-ink-soft">{en("lk.schedule.streak")}</dt>
            <dd className="text-hec-body font-semibold tabular-nums text-hec-ink">{data?.streak || 0}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-hec-ink-soft" aria-hidden="true" />
            <dt className="text-hec-small text-hec-ink-soft">{en("lk.schedule.best")}</dt>
            <dd className="text-hec-body font-semibold tabular-nums text-hec-ink">{data?.longestStreak || 0}</dd>
          </div>
        </dl>
      )}

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-0">
        {weekDayHeaders.map((d) => (
          <div key={d} className="py-1.5 text-center text-hec-caption font-medium text-hec-ink-soft">
            {d}
          </div>
        ))}
        {calendarDays.map((day) => {
          const djDay = dayjs(day);
          const isCurrentMonth = djDay.format("YYYY-MM") === selectedMonth;
          const isToday = day === today;
          const isFuture = djDay.isAfter(dayjs(), "day");
          const info = data?.byDate[day];
          const hasContent = info && (info.sessions.length > 0 || info.homeworks.length > 0);
          const icons = dayIcons(day);

          const cellContent = (
            <div
              className={cn(
                "relative flex aspect-square min-h-hec-target flex-col items-center justify-center rounded-hec-md border border-transparent text-hec-caption transition-colors duration-hec-hover ease-hec",
                isCurrentMonth && getDayBg(day),
                isToday && "ring-2 ring-hec-brass ring-offset-1 ring-offset-hec-paper",
                hasContent && isCurrentMonth && "cursor-pointer hover:shadow-hec-2",
              )}
            >
              {isToday && (
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-hec-sm bg-hec-paper px-1 text-hec-caption font-medium text-hec-brass">
                  {P["sched.today"].en}
                </span>
              )}
              <span className={cn("text-hec-small font-semibold tabular-nums", isCurrentMonth ? "text-hec-ink" : "text-hec-ink-faint")}>
                {djDay.date()}
              </span>
              {icons.length > 0 && isCurrentMonth && (
                <span className="mt-0.5 flex gap-0.5 text-hec-ink-soft">
                  {icons.slice(0, 3).map(({ Icon, word }, i) => (
                    <span key={i}><Icon className="h-3 w-3" aria-hidden="true" /><span className="sr-only">{word}. </span></span>
                  ))}
                </span>
              )}
            </div>
          );

          if (!hasContent || !isCurrentMonth) {
            return <div key={day} className="p-0.5">{cellContent}</div>;
          }

          return (
            <Popover key={day}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={djDay.format("dddd D MMMM")}
                  className="w-full rounded-hec-md p-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                >
                  {cellContent}
                </button>
              </PopoverTrigger>
              <PopoverContent className="pointer-events-auto w-72 space-y-3 p-4 text-hec-small">
                <p className="font-display text-hec-h3 font-semibold text-hec-ink">{djDay.format("ddd, MMM D")}{isToday ? ` · ${P["sched.today"].en}` : ""}</p>

                {/* Sessions */}
                {info!.sessions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-hec-caption font-medium text-hec-ink-soft">
                      <BiText entry={isFuture ? P["sched.upcoming"] : P["sched.classes"]} viClassName="text-hec-caption" />
                    </p>
                    {info!.sessions.map((s, i) => (
                      <div key={i} className="space-y-1 rounded-hec-md border border-hec-line bg-hec-raised p-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="min-w-0 whitespace-normal break-words font-semibold text-hec-ink">{s.name}</span>
                          {!isFuture && (
                            s.present ? (
                              <StatusBadge tone="success" icon={CircleCheck}><BiText entry={P["sched.inClass"]} viClassName="text-hec-caption" /></StatusBadge>
                            ) : (
                              <span className="shrink-0 text-hec-caption text-hec-ink-soft"><BiText entry={P["sched.notMarked"]} viClassName="text-hec-caption" /></span>
                            )
                          )}
                        </div>
                        <p className="flex items-center gap-1.5 text-hec-caption tabular-nums text-hec-ink-soft">
                          <Clock className="h-3 w-3" aria-hidden="true" />{s.time} – {s.endTime}
                        </p>
                        {isFuture && (
                          <div className="flex flex-wrap items-center gap-2 text-hec-caption text-hec-ink">
                            <span>{s.teacherName}</span>
                            {isToday && <StatusBadge tone="neutral" icon={CalendarDays}>{P["sched.today"].en}</StatusBadge>}
                            {djDay.diff(dayjs(), "day") === 1 && <StatusBadge tone="neutral" icon={CalendarDays}>{P["sched.tomorrow"].en}</StatusBadge>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* XP (past only) */}
                {!isFuture && info!.totalPoints > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-hec-caption font-medium text-hec-ink-soft"><BiText entry={P["sched.xp"]} viClassName="text-hec-caption" /></p>
                    <div className="rounded-hec-md border border-hec-line bg-hec-raised p-2.5">
                      <p className="text-hec-h3 font-semibold tabular-nums text-hec-brass">+{info!.totalPoints} XP</p>
                      <div className="mt-1 space-y-0.5">
                        {info!.points.map((p, i) => (
                          <div key={i} className="flex justify-between text-hec-caption">
                            <span className="capitalize text-hec-ink-soft">{p.category.replace(/_/g, " ")}</span>
                            <span className="font-medium tabular-nums text-hec-ink">+{p.points}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Homework */}
                {info!.homeworks.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-hec-caption font-medium text-hec-ink-soft"><BiText entry={P["sched.hwDue"]} viClassName="text-hec-caption" /></p>
                    {info!.homeworks.map((hw) => {
                      const l = hwLabel(hw);
                      return (
                        <div key={hw.id} className="flex items-start justify-between gap-2 rounded-hec-md border border-hec-line bg-hec-raised p-2.5">
                          <div className="min-w-0">
                            <p className="whitespace-normal break-words text-hec-caption font-medium text-hec-ink">{hw.title}</p>
                            <p className="whitespace-normal break-words text-hec-caption text-hec-ink-soft">{hw.className}</p>
                          </div>
                          <span className={cn("inline-flex shrink-0 items-center gap-1 text-hec-caption font-medium", l.good ? "text-hec-leaf" : "text-hec-ink-soft")}>
                            <l.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            <BiText entry={l.entry} viClassName="text-hec-caption" />
                            {l.extra ? <span className="tabular-nums">{l.extra}</span> : null}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </PopoverContent>
            </Popover>
          );
        })}
      </div>

      {/* Legend: icon and word */}
      <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-hec-caption text-hec-ink-soft">
        <li className="flex items-start gap-1.5"><CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={P["sched.inClass"]} viClassName="text-hec-caption" /></li>
        <li className="flex items-start gap-1.5"><CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={P["sched.classComing"]} viClassName="text-hec-caption" /></li>
        <li className="flex items-start gap-1.5"><NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={P["sched.hwDue"]} viClassName="text-hec-caption" /></li>
        <li className="flex items-start gap-1.5"><Star className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={P["sched.xp"]} viClassName="text-hec-caption" /></li>
      </ul>

      {/* XP Trend Chart */}
      {data?.xpTrend && data.xpTrend.some((d) => d.xp > 0) && (
        <DataReveal id={`schedule-xp-${studentId}-${selectedMonth}`}>
          <ChartFrame
            title={en("lk.schedule.xpTitle")}
            unit="XP per day"
            period={monthLabel}
            height={192}
            summary={`${xpTotal} XP earned on ${xpDays} ${xpDays === 1 ? "day" : "days"} in ${monthLabel}.`}
            legend={[{ label: "XP earned that day", series: 1 }]}
          >
            {/* One bar per day (R1-STUDENT-PAGES minor 12): a smoothed line drew values between days that had none. */}
            <BarChart data={data.xpTrend} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid {...t.gridProps} />
              <XAxis dataKey="day" {...t.axisProps} />
              <YAxis {...t.axisProps} width={30} allowDecimals={false} />
              <Tooltip
                {...t.tooltipProps}
                formatter={(value: number) => [`${value} XP`, "Points"]}
                labelFormatter={(day) => `Day ${day}`}
              />
              <Bar dataKey="xp" fill={t.series[0]} radius={[3, 3, 0, 0]} {...t.animationProps} />
            </BarChart>
          </ChartFrame>
        </DataReveal>
      )}
    </div>
  );
}
