/**
 * The schedule tab: the child's classes for a month, what the register says for each past lesson, homework due and
 * the points recorded that day.
 *
 * Aurelia STU-PAGES-R3:
 *   M3  the register is shown as it stands. ONE read of the child's own attendance rows (same table, same columns,
 *       the child's rows only, WITHOUT the old `status = 'Present'` filter; it replaces two identical Present-only
 *       reads, m11). Each past lesson draws its mark with its word and icon: In class, Came a little late, Absent
 *       (danger, with its word, the one red), Absent (excused). A lesson with no mark shows no mark. Nothing counts
 *       absences, nothing says a run was broken; the "classes in a row" figures are counted exactly as before (Present
 *       only).
 *   M4  no box: an optional `withHeader` draws the tab's own PageHeader (the dashboard wraps the tab in a card with
 *       its own heading today; that wrapper is the lead's to remove, see the status file). The next class comes
 *       first; from `sm` a day is a fixed 64 px tall instead of a square that grew to 150 px, so the month fits a
 *       laptop screen; from `lg` the class runs and the points chart sit beside the month (Split 8 + 4).
 *   m11 homework submissions are read for this month's homework only (`.in("homework_id", ...)`), not for all time.
 *   m15 a family sign-in reads about the chosen child ("Châu's classes", "Châu's next class").
 *
 * C2 STU (R5 M3, m10, 30 Nov 2026): on a phone (below sm, cells about 45 px) the day holds only its number and its
 * icons, so nothing spills out of it: "Absent" is no longer printed in the cell (it broke as "Absen" / "t" at 390 px);
 * the cell keeps the danger tint and the CircleAlert, and under the month one line per absent day says the word in
 * full ("Absent · Mon 16 Nov", Vietnamese beneath). From sm the 64 px cells print the word as before. "Today" is
 * drawn INSIDE its day (a brass ring inside the cell and a brass line under the number) instead of a label lifted
 * over the row above, and is said with the day's marks in the day button's name. Dates read "Mon 30 Nov" as
 * everywhere else, and "Today" / "Tomorrow" carry their Vietnamese.
 *
 * C3 STU (R6, 30 Nov 2026): those absent-day lines now sit ABOVE the month on a phone, so they are read without
 * scrolling past the grid (they were below the fold at 390 px). "Today", "Tomorrow", past and future are the school's
 * day (Hanoi, todayKey / nowBangkok), as the week strip and WeekPath already were, not the device's (N10).
 *
 * C4 STU (R7 S4, 1 Dec 2026): "Your next class" no longer answers "No more classes this month." when the next class
 * is in the first days of next month: once this month has no lesson left, one small read looks two weeks ahead (see
 * `ahead` below). The month's read is unchanged, and returns the enrolments it already read.
 */
import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { buildMonthGrid, monthKey, nowBangkok, todayKey } from "@/lib/date";
import { MonthPicker } from "@/components/MonthPicker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  Award,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  CircleDot,
  Clock,
  Flame,
  NotebookPen,
  Send,
  Star,
  type LucideIcon,
} from "lucide-react";
import { ChartFrame, PageHeader, SkeletonText, Split, StatusBadge, chartTheme, type Tone } from "@/components/aurelia";
import { DataReveal } from "@/components/fx";
import { LkText } from "@/components/student/looking/LkText";
import { BiText } from "@/components/student/walls/BiText";
import { useChildAudience } from "@/components/student/familyAudience";
import { useCopy } from "@/lib/copy/useCopy";
import type { CopyEntry } from "@/lib/copy/student";
import { studentPagesCopy as P } from "@/lib/copy/studentPages";
import { useAgeBand } from "@/hooks/useAgeBand";
import { viShortDate } from "@/components/student/home/dueWords";
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { PageError } from "@/components/student/looking/PageError";

interface StudentScheduleCalendarProps {
  studentId: string;
  /** Draw the tab's own page header (title and one sentence). For a caller that no longer frames the tab itself. */
  withHeader?: boolean;
}

/** A register mark as the attendance row stores it; anything else is treated as no mark. */
type Mark = "Present" | "Late" | "Absent" | "Excused";
const MARKS: Mark[] = ["Present", "Late", "Absent", "Excused"];
const asMark = (s: string | null | undefined): Mark | null => (s && (MARKS as string[]).includes(s) ? (s as Mark) : null);

/** Word, short word, icon and tone of each mark. Absent is the one red; Late is calm (the child was in class). */
const MARK_LOOK: Record<Mark, { entry: CopyEntry; short: CopyEntry; Icon: LucideIcon; tone: Tone }> = {
  Present: { entry: P["sched.inClass"], short: P["sched.inClass"], Icon: CircleCheck, tone: "success" },
  Late: { entry: P["sched.mark.late"], short: P["sched.cell.late"], Icon: Clock, tone: "neutral" },
  Absent: { entry: P["sched.mark.absent"], short: P["sched.mark.absent"], Icon: CircleAlert, tone: "danger" },
  Excused: { entry: P["sched.mark.excused"], short: P["sched.cell.excused"], Icon: CircleDot, tone: "neutral" },
};
/** The order a day's marks are drawn in when it had more than one lesson. */
const MARK_ORDER: Mark[] = ["Absent", "Late", "Excused", "Present"];

/** One of the child's enrolments, as the month read selects it. */
type EnrolmentSpan = { class_id: string; start_date: string; end_date: string | null };
/** How far the next class is looked for once this month has no lesson left (C4 STU, R7 S4). */
const LOOK_AHEAD_DAYS = 14;

export function StudentScheduleCalendar({ studentId, withHeader = false }: StudentScheduleCalendarProps) {
  const { en } = useCopy();
  const { band, viBeneath } = useAgeBand();
  const { family, childName } = useChildAudience();
  // G2: the early band sees no streak numbers (R1-STUDENT-PAGES minor 11).
  const early = band === "early";
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey());

  const startDate = dayjs(`${selectedMonth}-01`).startOf("month");
  const endDate = startDate.endOf("month");
  // C3 STU (R6 N10): the school's day (Hanoi), as the week strip and WeekPath use, not the device's. Every "is it
  // past / today / future" below compares these YYYY-MM-DD strings. (The 90-day read keeps its own range.)
  const today = todayKey();
  const tomorrow = nowBangkok().add(1, "day").format("YYYY-MM-DD");

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["student-schedule-calendar", studentId, selectedMonth],
    queryFn: async () => {
      // STU-PAGES-R2 (ruling 3): the enrolment read and every sub-read stop on their error, so a failed read is the
      // ErrorState with Retry, never an empty month or a streak of 0.
      const { data: enrollments, error: enrollmentsError } = await supabase
        .from("enrollments")
        .select("class_id, start_date, end_date")
        .eq("student_id", studentId);
      if (enrollmentsError) throw enrollmentsError;

      if (!enrollments?.length) return { byDate: {}, streak: 0, longestStreak: 0, xpTrend: [], enrollments: [] as EnrolmentSpan[] };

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

      const [sessionsRes, attendanceRes, pointsRes, homeworksRes, streakSessionsRes] = await Promise.all([
        supabase
          .from("sessions")
          .select("id, date, start_time, end_time, status, class_id, class:classes(name), teacher:teachers(full_name, avatar_url)")
          .in("class_id", classIds)
          .gte("date", from)
          .lte("date", to)
          .in("status", ["Held", "Scheduled"]),
        // STU-PAGES-R3 (M3, m11): ONE read of the child's own marks, every status (was two identical reads filtered
        // to status = 'Present'). The month's lessons and the 90-day run both use it.
        supabase
          .from("attendance")
          .select("session_id, status")
          .eq("student_id", studentId),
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
        // Streak: last 90 days
        supabase
          .from("sessions")
          .select("id, date, class_id")
          .in("class_id", classIds)
          .gte("date", dayjs().subtract(90, "day").format("YYYY-MM-DD"))
          .lte("date", dayjs().format("YYYY-MM-DD"))
          .in("status", ["Held", "Scheduled"]),
      ]);
      for (const res of [sessionsRes, attendanceRes, pointsRes, homeworksRes, streakSessionsRes]) {
        if (res.error) throw res.error;
      }

      // STU-PAGES-R3 (m11): the child's hand-ins for THIS month's homework only (was every submission ever made).
      // Same table, columns and student filter; only the homework ids the month needs.
      const monthHomeworkIds = (homeworksRes.data || []).map((hw) => hw.id);
      let submissions: any[] = [];
      if (monthHomeworkIds.length > 0) {
        const { data: subs, error: subsError } = await supabase
          .from("homework_submissions")
          .select("id, homework_id, status, grade, submitted_at")
          .eq("student_id", studentId)
          .in("homework_id", monthHomeworkIds);
        if (subsError) throw subsError;
        submissions = subs || [];
      }

      // Post-filter sessions and homeworks by enrollment dates
      const filteredSessions = (sessionsRes.data || []).filter(s => wasEnrolled(s.class_id, s.date));
      const filteredHomeworks = (homeworksRes.data || []).filter(hw => hw.due_date && wasEnrolled(hw.class_id, hw.due_date));
      const filteredStreakSessions = (streakSessionsRes.data || []).filter(s => wasEnrolled(s.class_id, s.date));

      // The register as it stands, per lesson. `presentSet` keeps the old meaning (Present only) for the runs.
      const markBySession = new Map<string, Mark>();
      for (const a of attendanceRes.data || []) {
        const m = asMark(a.status);
        if (m) markBySession.set(a.session_id, m);
      }
      const presentSet = new Set((attendanceRes.data || []).filter((a) => a.status === "Present").map((a) => a.session_id));
      const submissionMap = new Map(submissions.map((s) => [s.homework_id, s]));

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
        sessions: Array<{ name: string; time: string; endTime: string; mark: Mark | null; teacherName: string; teacherAvatar: string | null }>;
        points: Array<{ points: number; category: string }>;
        totalPoints: number;
        marks: Mark[];
        homeworks: Array<{ id: string; title: string; className: string; submission: any }>;
      };
      const byDate: Record<string, DayInfo> = {};

      for (const s of filteredSessions) {
        if (!byDate[s.date]) byDate[s.date] = { sessions: [], points: pointsByDate[s.date] || [], totalPoints: 0, marks: [], homeworks: homeworksByDate[s.date] || [] };
        const mark = markBySession.get(s.id) ?? null;
        if (mark && !byDate[s.date].marks.includes(mark)) byDate[s.date].marks.push(mark);
        byDate[s.date].sessions.push({
          name: (s.class as any)?.name || "Class",
          time: s.start_time?.slice(0, 5) || "",
          endTime: s.end_time?.slice(0, 5) || "",
          mark,
          teacherName: (s.teacher as any)?.full_name || "Teacher",
          teacherAvatar: (s.teacher as any)?.avatar_url || null,
        });
        byDate[s.date].totalPoints = (pointsByDate[s.date] || []).reduce((sum, p) => sum + p.points, 0);
      }
      for (const info of Object.values(byDate)) {
        info.marks.sort((a, b) => MARK_ORDER.indexOf(a) - MARK_ORDER.indexOf(b));
      }

      // Also add homework-only days
      for (const [d, hws] of Object.entries(homeworksByDate)) {
        if (!byDate[d]) byDate[d] = { sessions: [], points: pointsByDate[d] || [], totalPoints: 0, marks: [], homeworks: hws };
        else if (byDate[d].homeworks.length === 0) byDate[d].homeworks = hws;
      }

      // Streak (counted exactly as before: a day counts when every lesson that day is marked Present)
      const streakByDate: Record<string, { total: number; present: number }> = {};
      for (const s of filteredStreakSessions) {
        if (!streakByDate[s.date]) streakByDate[s.date] = { total: 0, present: 0 };
        streakByDate[s.date].total++;
        if (presentSet.has(s.id)) streakByDate[s.date].present++;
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

      // the enrolments read above, kept so the next-class look-ahead below needs no second enrolment read (C4 STU)
      return { byDate, streak, longestStreak, xpTrend, enrollments: enrollments as EnrolmentSpan[] };
    },
    enabled: !!studentId,
    staleTime: 5 * 60 * 1000,
  });

  const calendarDays = useMemo(() => buildMonthGrid(selectedMonth), [selectedMonth]);

  const weekDayHeaders = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // Has the lesson's day begun? A mark can be made on the day itself, so today's marks are drawn too.
  const markShown = (day: string) => day <= today;

  const getDayBg = (day: string) => {
    const info = data?.byDate[day];
    const isFuture = day > today;
    const isToday = day === today;

    if (!info || (!info.sessions.length && !info.homeworks.length)) return "bg-hec-sunken/50";

    // The register first, on the day itself and after: Absent is the one red; in class (or a little late) is leaf.
    if (!isFuture && info.marks.length > 0) {
      if (info.marks.includes("Absent")) return "bg-hec-danger-tint border-hec-danger/30";
      if (info.marks.includes("Present") || info.marks.includes("Late")) return "bg-hec-leaf-tint border-hec-leaf/30";
      return "bg-hec-sunken border-hec-line";
    }

    if (isFuture || isToday) {
      if (info.homeworks.length > 0) return "bg-hec-warn-tint border-hec-warn/30";
      return "bg-hec-sunken border-hec-line";
    }

    // Past, with no mark: no mark is shown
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
    const isFuture = day > today;
    if (markShown(day)) for (const m of info.marks) icons.push({ Icon: MARK_LOOK[m].Icon, word: MARK_LOOK[m].entry.en });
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
  // looks for on a schedule. C4 STU (R7 S4): when this month has no lesson left, the look-ahead below reads the next
  // two weeks; nothing is guessed.
  const nextInMonth = (() => {
    if (!data?.byDate) return null;
    const nowTime = nowBangkok().format("HH:mm");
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

  // C4 STU (R7 S4): after the month's last lesson the page said "No more classes this month." while the next class was
  // two days away in the next month (the month's read stops at its end). Then ONE small read looks for it: the child's
  // lessons from the day after this month to two weeks from today, with the month read's columns and filters and its
  // enrolment rule. An empty answer says "No class is planned in the next two weeks."; a failed one keeps the month's
  // own sentence (which is still true). The month read and every write are unchanged.
  const lookAheadTo = nowBangkok().add(LOOK_AHEAD_DAYS, "day").format("YYYY-MM-DD");
  const lookAheadFrom = endDate.add(1, "day").format("YYYY-MM-DD");
  const spans = data?.enrollments ?? [];
  const lookAhead = isThisMonth && !!data && !nextInMonth && spans.length > 0 && lookAheadFrom <= lookAheadTo;
  // the enrolments are in the key, so a new class or a transfer (the month read refetched) is looked for again
  const spansKey = spans.map((e) => `${e.class_id}:${e.start_date}:${e.end_date ?? ""}`).join(",");
  const ahead = useQuery({
    queryKey: ["student-next-class", studentId, lookAheadFrom, lookAheadTo, spansKey],
    enabled: lookAhead,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const classIds = [...new Set(spans.map((e) => e.class_id))];
      const { data: rows, error } = await supabase
        .from("sessions")
        .select("id, date, start_time, end_time, status, class_id, class:classes(name), teacher:teachers(full_name, avatar_url)")
        .in("class_id", classIds)
        .gte("date", lookAheadFrom)
        .lte("date", lookAheadTo)
        .in("status", ["Held", "Scheduled"])
        .order("date")
        .order("start_time");
      if (error) throw error;
      const enrolled = (s: { class_id: string; date: string }) =>
        spans.some((e) => e.class_id === s.class_id && e.start_date <= s.date && (!e.end_date || e.end_date >= s.date));
      const first = (rows || []).find(enrolled);
      if (!first) return null;
      return {
        day: first.date as string,
        session: {
          name: (first.class as any)?.name || "Class",
          time: first.start_time?.slice(0, 5) || "",
          endTime: first.end_time?.slice(0, 5) || "",
        },
      };
    },
  });
  const nextClass = nextInMonth ?? (lookAhead ? ahead.data ?? null : null);
  /** what to say when no next class is shown: still looking, nothing in two weeks, or this month's own sentence */
  const noNext: "loading" | "soon" | "month" = !lookAhead
    ? "month"
    : ahead.isLoading
      ? "loading"
      : ahead.isSuccess
        ? "soon"
        : "month";

  // M3: the absent days of the month shown, said in full under the grid on a phone (the cells are too small for
  // the word). From the same marks the cells draw; nothing is counted or summed.
  const absentDays = data?.byDate
    ? Object.keys(data.byDate)
        .filter((d) => d.slice(0, 7) === selectedMonth && markShown(d) && data.byDate[d].marks.includes("Absent"))
        .sort()
    : [];
  const viOn = viBeneath || family;

  // m15: a family sign-in reads about the chosen child, by name when the shell's list has it.
  const nextEntry: CopyEntry = !family ? P["sched.next"] : childName ? P["sched.nextFamily"] : P["sched.nextNoName"];
  const titleEntry: CopyEntry = !family ? P["sched.title"] : childName ? P["sched.titleFamily"] : P["sched.titleFamilyNoName"];
  const subEntry: CopyEntry = family ? P["sched.subFamily"] : P["sched.sub"];
  const nameVars = childName ? { name: childName } : undefined;

  // M4: the tab's own header, when the caller asks for it (no card, no icon heading).
  const header = withHeader ? (
    <PageHeader
      title={<BiText entry={titleEntry} vars={nameVars} always={family} />}
      description={<BiText entry={subEntry} always={family} />}
    />
  ) : null;

  if (isLoading) {
    return (
      <div className="space-y-6">
        {header}
        <SkeletonText heading lines={1} label={en("lk.loading")} />
        <div className="grid max-w-3xl grid-cols-7 gap-1" aria-hidden="true">
          {Array.from({ length: 35 }, (_, i) => (
            <span key={i} className="hec-skeleton block aspect-square min-h-hec-target rounded-hec-md bg-hec-sunken sm:aspect-auto sm:h-16" />
          ))}
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <div className="space-y-6">
        {header}
        <PageError
          title={<LkText k="lk.schedule.errorTitle" />}
          body={<LkText k="lk.loadFailedBody" />}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      </div>
    );
  }

  // The next class (or the month's name for another month), with the month picker beside it.
  const nextRow = (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1">
        {isThisMonth ? (
          <>
            <p className="text-hec-caption font-medium text-hec-ink-soft">
              <BiText entry={nextEntry} vars={nameVars} always={family} viClassName="text-hec-caption" />
            </p>
            {nextClass ? (
              <>
                <h2 className="break-words font-display text-hec-h2 font-medium text-hec-ink">{nextClass.session.name}</h2>
                <p className="flex flex-wrap items-center gap-x-2 text-hec-small tabular-nums text-hec-ink-soft">
                  <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{dayjs(nextClass.day).format("dddd D MMMM")}</span>
                  {nextClass.session.time ? <span>· {nextClass.session.time}{nextClass.session.endTime ? ` – ${nextClass.session.endTime}` : ""}</span> : null}
                </p>
              </>
            ) : noNext === "loading" ? (
              <SkeletonText lines={1} label={P["sched.nextLoading"].en} className="max-w-xs" />
            ) : (
              <p className="text-hec-body text-hec-ink-soft">
                <BiText entry={noNext === "soon" ? P["sched.noNextSoon"] : P["sched.noNext"]} always={family} />
              </p>
            )}
          </>
        ) : (
          <h2 className="font-display text-hec-h2 font-medium text-hec-ink">{monthLabel}</h2>
        )}
      </div>
      <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
    </div>
  );

  const month = (
    <div className="space-y-4">
      {/* M3, C3 STU (R6): on a phone the absent days are said in full ABOVE the month, where they are seen without
          scrolling past the grid (the cells are too small for the word; each still has the tint and the icon) */}
      {absentDays.length > 0 && (
        <ul className="space-y-1.5 sm:hidden" aria-label={P["sched.mark.absent"].en}>
          {absentDays.map((d) => (
            <li key={d} className="flex items-start gap-2 text-hec-small">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-hec-danger" aria-hidden="true" />
              <span className="min-w-0 break-words">
                <span className="tabular-nums text-hec-ink">
                  <span className="font-medium text-hec-danger">{P["sched.mark.absent"].en}</span> · {dayjs(d).format("ddd D MMM")}
                </span>
                {viOn && (
                  <span lang="vi" className="block text-hec-caption tabular-nums text-hec-ink-soft">
                    {P["sched.mark.absent"].vi} · {viShortDate(d)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Calendar Grid. On a phone a day is a square of at least 44 px; from sm a fixed 64 px tall, so the month is
          read at a glance instead of filling the screen (M4). */}
      <div className="grid grid-cols-7 gap-0" aria-label={`${P["sched.monthLabel"].en}, ${monthLabel}`} role="group">
        {weekDayHeaders.map((d) => (
          <div key={d} className="py-1.5 text-center text-hec-caption font-medium text-hec-ink-soft" aria-hidden="true">
            {d}
          </div>
        ))}
        {calendarDays.map((day) => {
          const djDay = dayjs(day);
          const isCurrentMonth = djDay.format("YYYY-MM") === selectedMonth;
          const isToday = day === today;
          const isFuture = day > today;
          const info = data?.byDate[day];
          const hasContent = info && (info.sessions.length > 0 || info.homeworks.length > 0);
          const icons = dayIcons(day);
          // One mark that day: its short word is printed in the day from sm, where there is room. On a phone the
          // icon (with its word for a screen reader) stays, and an absent day is said in full under the grid (M3).
          const oneMark = isCurrentMonth && info && markShown(day) && info.marks.length === 1 ? info.marks[0] : null;
          // the day button's name: the date, "Today", and what the day shows (its own text is not read: it has a name)
          const dayName = [
            djDay.format("dddd D MMMM"),
            isToday ? P["sched.today"].en : null,
            ...(isCurrentMonth ? icons.map((i) => i.word) : []),
          ]
            .filter(Boolean)
            .join(". ");

          const cellContent = (
            <div
              className={cn(
                "relative flex aspect-square min-h-hec-target min-w-0 flex-col items-center justify-center overflow-hidden rounded-hec-md border border-transparent text-hec-caption transition-colors duration-hec-hover ease-hec sm:aspect-auto sm:h-16",
                isCurrentMonth && getDayBg(day),
                // inside the cell, so it never reaches the days beside it or the row above
                isToday && "ring-2 ring-inset ring-hec-brass",
                hasContent && isCurrentMonth && "cursor-pointer hover:shadow-hec-2",
              )}
            >
              <span
                className={cn(
                  "text-hec-small font-semibold tabular-nums",
                  isCurrentMonth ? "text-hec-ink" : "text-hec-ink-faint",
                  isToday && "border-b-2 border-hec-brass",
                )}
              >
                {djDay.date()}
              </span>
              {isToday && (
                <span className="sr-only">
                  {P["sched.today"].en}
                  {viOn ? <span lang="vi"> ({P["sched.today"].vi})</span> : null}.{" "}
                </span>
              )}
              {icons.length > 0 && isCurrentMonth && (
                <span className={cn("mt-0.5 flex gap-0.5", oneMark === "Absent" ? "text-hec-danger" : "text-hec-ink-soft")}>
                  {icons.slice(0, 3).map(({ Icon, word }, i) => (
                    <span key={i}><Icon className="h-3 w-3" aria-hidden="true" /><span className="sr-only">{word}. </span></span>
                  ))}
                </span>
              )}
              {oneMark && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "max-w-full break-words px-0.5 text-center text-hec-caption leading-tight",
                    "hidden sm:block",
                    oneMark === "Absent" ? "font-medium text-hec-danger" : "text-hec-ink-soft",
                  )}
                >
                  {MARK_LOOK[oneMark].short.en}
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
                  aria-label={dayName}
                  className="w-full rounded-hec-md p-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
                >
                  {cellContent}
                </button>
              </PopoverTrigger>
              <PopoverContent className="pointer-events-auto w-72 space-y-3 p-4 text-hec-small">
                <p className="font-display text-hec-h3 font-semibold text-hec-ink">
                  {djDay.format("ddd D MMM")}
                  {isToday ? (
                    <>
                      {" · "}
                      <BiText entry={P["sched.today"]} always={family} viClassName="text-hec-caption" />
                    </>
                  ) : null}
                </p>

                {/* Sessions, each with what the register says (no mark: nothing is said) */}
                {info!.sessions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-hec-caption font-medium text-hec-ink-soft">
                      <BiText entry={isFuture ? P["sched.upcoming"] : P["sched.classes"]} always={family} viClassName="text-hec-caption" />
                    </p>
                    {info!.sessions.map((s, i) => {
                      const look = s.mark && markShown(day) ? MARK_LOOK[s.mark] : null;
                      return (
                        <div key={i} className="space-y-1 rounded-hec-md border border-hec-line bg-hec-raised p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="min-w-0 whitespace-normal break-words font-semibold text-hec-ink">{s.name}</span>
                            {look && (
                              <StatusBadge tone={look.tone} icon={look.Icon}>
                                <BiText entry={look.entry} always={family} viClassName="text-hec-caption" />
                              </StatusBadge>
                            )}
                          </div>
                          <p className="flex items-center gap-1.5 text-hec-caption tabular-nums text-hec-ink-soft">
                            <Clock className="h-3 w-3" aria-hidden="true" />{s.time} – {s.endTime}
                          </p>
                          {isFuture && (
                            <div className="flex flex-wrap items-center gap-2 text-hec-caption text-hec-ink">
                              <span>{s.teacherName}</span>
                              {day === tomorrow && (
                                <StatusBadge tone="neutral" icon={CalendarDays}>
                                  <BiText entry={P["sched.tomorrow"]} always={family} viClassName="text-hec-caption" />
                                </StatusBadge>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Points recorded that day (past only): the sum of the child's point_transactions rows */}
                {!isFuture && info!.totalPoints > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-hec-caption font-medium text-hec-ink-soft"><BiText entry={P["sched.xp"]} always={family} viClassName="text-hec-caption" /></p>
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
                    <p className="text-hec-caption font-medium text-hec-ink-soft"><BiText entry={P["sched.hwDue"]} always={family} viClassName="text-hec-caption" /></p>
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
                            <BiText entry={l.entry} always={family} viClassName="text-hec-caption" />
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

      {/* Legend: icon and word for everything a day can show. Absent is red here too, with its word. */}
      <ul className="flex flex-wrap items-start gap-x-5 gap-y-2 text-hec-caption text-hec-ink-soft">
        {(["Present", "Late", "Absent", "Excused"] as Mark[]).map((m) => {
          const look = MARK_LOOK[m];
          return (
            <li key={m} className="flex items-start gap-1.5">
              <look.Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", m === "Absent" && "text-hec-danger")} aria-hidden="true" />
              <BiText entry={look.entry} always={family} viClassName="text-hec-caption" />
            </li>
          );
        })}
        <li className="flex items-start gap-1.5"><CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={P["sched.classComing"]} always={family} viClassName="text-hec-caption" /></li>
        <li className="flex items-start gap-1.5"><NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={P["sched.hwDue"]} always={family} viClassName="text-hec-caption" /></li>
        <li className="flex items-start gap-1.5"><Star className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /><BiText entry={P["sched.xp"]} always={family} viClassName="text-hec-caption" /></li>
      </ul>
    </div>
  );

  // Beside the month from lg: the class runs (not for the early band, G2) and the points chart.
  const runs = !early ? (
    <dl className="grid grid-cols-2 gap-4 border-t border-hec-line pt-4 lg:border-t-0 lg:pt-0">
      <div className="space-y-1">
        <dt className="flex items-center gap-1.5 text-hec-small text-hec-ink-soft">
          <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
          <LkText k="lk.schedule.streak" always={family} viClassName="text-hec-caption" />
        </dt>
        <dd className="text-hec-h3 font-semibold tabular-nums text-hec-ink">{data?.streak || 0}</dd>
      </div>
      <div className="space-y-1">
        <dt className="flex items-center gap-1.5 text-hec-small text-hec-ink-soft">
          <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
          <LkText k="lk.schedule.best" always={family} viClassName="text-hec-caption" />
        </dt>
        <dd className="text-hec-h3 font-semibold tabular-nums text-hec-ink">{data?.longestStreak || 0}</dd>
      </div>
    </dl>
  ) : null;

  const chart = data?.xpTrend && data.xpTrend.some((d) => d.xp > 0) ? (
    <DataReveal id={`schedule-xp-${studentId}-${selectedMonth}`}>
      <ChartFrame
        title={<LkText k="lk.schedule.xpTitle" always={family} viClassName="text-hec-caption" />}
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
  ) : null;

  return (
    <div className="space-y-8">
      {header}
      {/* The next class first, in every width */}
      {nextRow}
      {runs || chart ? (
        <Split phoneOrder="main-first" ratio="8-4" main={month} aside={<>{runs}{chart}</>} />
      ) : (
        <div className="max-w-3xl">{month}</div>
      )}
    </div>
  );
}
