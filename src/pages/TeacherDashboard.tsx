/**
 * The teacher's home: "what needs me today?" in three seconds.
 *
 * Order (Project Aurelia, TCH-DAILY): a short greeting; NOW / NEXT with its one
 * true action; the day as a timeline; NEEDS YOU beside it (from data this page
 * already reads); my classes; earnings, quietly, lower down; the week's
 * schedule and the class boards last.
 *
 * Every read says when it failed: a failed read is never "no lessons today"
 * or "0 to grade".
 *
 * C1 TCH-DAY: beside each register's roster action, what this device knows
 * about its save (saving, still saving, not saved, changes kept, saved at;
 * useRegisterNotes, no read). The hero lesson's quiet links carry its class to
 * its materials and its homework (teachers only: a teaching assistant sees what
 * they saw before). The words are lessonState's, the same as the attendance
 * page's and the register sheet's.
 *
 * C2 TCH: the hero's links carry the class (and the lesson where the page
 * takes it) to the roster, materials, homework to grade and, while the lesson
 * runs, the leaderboard (R5 Major 3); "N to grade" counts over the grading
 * list's own classes, video left out, as the list's "To grade" does (R5 Minor
 * 1); Edit profile is at the foot; a phone puts the name on its own line.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import Layout from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dayjs } from "@/lib/date";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DurationVarianceNotice } from "@/components/shared/DurationVarianceNotice";
import TeacherScheduleCalendar from "@/components/teacher/TeacherScheduleCalendar";
import { TeacherProfileEdit } from "@/components/teacher/TeacherProfileEdit";
import { ClassLeaderboardShared } from "@/components/shared/ClassLeaderboardShared";
import { ManualPointsDialog } from "@/components/shared/ManualPointsDialog";
import { VideoReviewQueue, useVideoQueue } from "@/components/video-homework/VideoReviewQueue";
import { teacherPayrollView } from "@/lib/teacherPayrollView";
import {
  FinancialPrivacyProvider,
  FinancialPrivacyToggle,
  PrivateValue,
  useFinancialPrivacy,
} from "@/components/teacher/FinancialPrivacy";
import {
  EmptyState,
  ErrorState,
  Money,
  Page,
  PageHeader,
  SkeletonRows,
  SkeletonText,
  Split,
  Stat,
  StatRow,
  TextLink,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { carry, useCarryNavigate } from "@/components/fx/Carry";
import { Seal } from "@/components/fx/Seal";
import { useTeacherClasses } from "@/hooks/useTeacherClasses";
import { DAY_LESSONS_KEY, useTodayLessons, type DayLesson } from "@/hooks/useTodayLessons";
import { NowNext, type LessonLink } from "@/components/teacher/day/NowNext";
import { heroLessonLinks } from "@/components/teacher/day/quietLinks";
import { DayTimeline } from "@/components/teacher/day/DayTimeline";
import { DaySection } from "@/components/teacher/day/DaySection";
import { useRegisterNotes } from "@/components/teacher/day/RegisterNote";
import {
  REGISTER_ACTIONS,
  REGISTER_WORDS,
  lessonState,
  pickFocus,
  registerWaiting,
  type LessonState,
} from "@/components/teacher/day/lessonState";
import { registerHref } from "@/components/teacher/day/LessonActions";
import { useGradingClassIds } from "@/components/teacher/HomeworkGradingClasses";

export default function TeacherDashboard() {
  return (
    <FinancialPrivacyProvider>
      <TeacherDashboardInner />
    </FinancialPrivacyProvider>
  );
}

// "Pending Grading" as it stood on the last visit, for the "All graded" Seal. A number only, never a name.
const pendingSeenKey = (userId: string | undefined) => `hec-pending-grading-seen:${userId ?? "signed-out"}`;
// The count's meaning changed on 30 Nov 2026 (C1 TCH-DAY: video work and graded rows are no longer in it). The
// key stays; its value now carries this mark, and a number saved before it is never compared with the new count,
// so "All graded" never celebrates a change of filter.
const PENDING_SEEN_FORMAT = "v2:";

function greetingFor(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const ROW_LINK =
  "group flex min-h-hec-target items-start gap-3 px-1 py-3 transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

function TeacherDashboardInner() {
  const { hidden: financialsHidden } = useFinancialPrivacy();
  const queryClient = useQueryClient();
  const currentMonth = dayjs().format("YYYY-MM");
  const [showEditProfile, setShowEditProfile] = useState(false);
  const { user } = useAuth();
  // Carry: the class name travels to the class page. Only the pressed element holds the view-transition
  // name (two elements with one name would cancel the transition), so it is set just before navigating.
  const carryNavigate = useCarryNavigate();
  const [carrying, setCarrying] = useState<string | null>(null);
  const carryLink = (key: string, to: string) => (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    flushSync(() => setCarrying(key));
    carryNavigate(to);
  };
  // A calm clock: every 30 seconds, no ticking seconds. It drives the countdown, the lesson states
  // and when the "Mark attendance" button opens (the register rule is to the minute).
  const [now, setNow] = useState(() => dayjs());
  useEffect(() => {
    const id = window.setInterval(() => setNow(dayjs()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const [tab, setTab] = useState("schedule");
  const [sealed, setSealed] = useState(false);
  const pendingBefore = useRef<number | null>(null);

  // The teacher (or TA) row: name for the greeting, id for payroll and the profile dialog.
  const { data: teacherProfile } = useQuery({
    queryKey: ["teacher-dashboard-profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;

      const { data: teacher } = await supabase
        .from("teachers")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      const { data: ta } = await supabase
        .from("teaching_assistants")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (teacher) return { ...teacher, staffType: "teacher" as const, taId: ta?.id ?? null };
      if (ta) return { ...ta, staffType: "teaching_assistant" as const, taId: ta.id };

      return null;
    },
  });

  const teacherId = teacherProfile?.id;
  const taId = teacherProfile?.taId ?? null;

  // Today's lessons (one shared hook; a failed read is an error, not an empty day).
  const today = useTodayLessons();
  const lessons = today.data ?? [];
  // This device's word on each register's save, beside its roster action (memory and the kept draft; no read).
  // A register that has closed (24 hours after its lesson) is not asked to save kept marks.
  const notes = useRegisterNotes(
    lessons.map((l) => l.id),
    (id) => {
      const l = lessons.find((x) => x.id === id);
      return !!l && lessonState(l, now).registerOpen;
    },
  );
  // The hero lesson's other places, carrying its class and, where the page takes it, the lesson (C2 TCH, R5 Major
  // 3): always four, the leaderboard in Resources' place while the lesson runs, so none stands alone on the card
  // (R10 N2). The links and their parameters are quietLinks.ts's (heroLessonLinks).
  // Teachers only, and only once the profile says so: a teaching assistant sees no new action.
  const lessonLinks =
    teacherProfile?.staffType === "teacher"
      ? (l: DayLesson, state: LessonState): LessonLink[] => heroLessonLinks(l, state.kind === "in_progress")
      : undefined;

  // The teacher's classes: one read (roster + current cover), shared with the class page's cache.
  const classesQuery = useTeacherClasses();
  const teacherClasses = classesQuery.data;

  // Can the class list be trusted as complete? Since 29 Nov 2026 fetchAccessibleClasses
  // (src/lib/teacherAccess.ts) THROWS on a failed read, so a failed roster or cover read is
  // `classesQuery.isError` (the branches below say so with Try again), not a shorter list (R2 N12: this
  // comment used to say the opposite). One gap remains that a successful read can still show: a lesson of
  // today that is not cancelled always falls inside the cover window (today-7 .. today+60, non-cancelled),
  // so its class must be in the list; if one is missing (for example the class was archived since), the
  // page says so and shows today's classes instead of "No classes yet".
  const todaysClasses = new Map<string, string>();
  for (const l of today.data ?? []) {
    if (l.status !== "Canceled" && l.class_id && !todaysClasses.has(l.class_id)) todaysClasses.set(l.class_id, l.class_name);
  }
  const listedIds = new Set((teacherClasses ?? []).map((c) => c.id));
  const missingToday = classesQuery.isSuccess
    ? [...todaysClasses.entries()].filter(([id]) => !listedIds.has(id)).map(([id, name]) => ({ id, name }))
    : [];
  const classListIncomplete = missingToday.length > 0;
  // What "My classes" shows: the list, plus today's classes it did not return (named as such).
  const shownClasses = [...(teacherClasses ?? []), ...missingToday].sort((a, b) => a.name.localeCompare(b.name));

  // Ungraded homework. Same two reads as before (homeworks by class, then a head count of submitted work).
  // C1 TCH-DAY (R1 m1, R2: the count included video work): it counts what the grading list offers to grade,
  // with the grading list's own filters (HomeworkGradingList's "To grade" read: handed in, `submitted_at`
  // set, and no grade or an empty one), and leaves out video homework (`homeworks.submission_type =
  // 'video'`, the list's isVideoWork), which is graded in the video review and counted below as videos to
  // review. C2 TCH (R5 Minor 1, QA-ENGINEERING-2 item 3): over the grading list's OWN classes too (its class
  // read, shared through HomeworkGradingClasses, one cached request), so "N to grade" here is the list's "To
  // grade N" (it counts written work only now as well). Same tables; the class source changed, nothing written.
  const gradingClasses = useGradingClassIds();
  const classIds = gradingClasses.data ?? [];
  const pendingQuery = useQuery({
    queryKey: ["teacher-pending-grading", user?.id, classIds.join(",")],
    enabled: !!user && gradingClasses.data !== undefined,
    queryFn: async () => {
      if (classIds.length === 0) return 0;

      // QA-ENGINEERING-3 Minor 3: one counted read joined to its homework, instead of every homework id of every
      // class the teacher ever taught (capped at 1,000 rows and sent back as a very long id list, so a long-serving
      // teacher saw an error or an undercount). Same tables and filters; the count is the server's.
      const { count, error: countError } = await supabase
        .from("homework_submissions")
        .select("id, homeworks!inner(class_id, submission_type)", { count: "exact", head: true })
        .in("homeworks.class_id", classIds)
        // Not video homework (NULL is ordinary homework: neq alone would drop it).
        .or("submission_type.is.null,submission_type.neq.video", { referencedTable: "homeworks" })
        .not("submitted_at", "is", null)
        .or("grade.is.null,grade.eq.");
      if (countError) throw countError;

      return count || 0;
    },
  });
  const pendingGrading = pendingQuery.data;

  // The video review queue is already read by VideoReviewQueue (same key, one request).
  const videoQueue = useVideoQueue();

  // "Pending Grading" went from above 0 to 0, while on screen or since the last visit: one Seal.
  useEffect(() => {
    if (pendingGrading === undefined) return;
    let before = pendingBefore.current;
    if (before === null) {
      try {
        const saved = window.localStorage.getItem(pendingSeenKey(user?.id));
        const n = saved !== null && saved.startsWith(PENDING_SEEN_FORMAT) ? Number(saved.slice(PENDING_SEEN_FORMAT.length)) : NaN;
        before = Number.isFinite(n) ? n : null;
      } catch {
        before = null;
      }
    }
    if (pendingGrading > 0) setSealed(false);
    else if (before !== null && before > 0) setSealed(true);
    pendingBefore.current = pendingGrading;
    try {
      window.localStorage.setItem(pendingSeenKey(user?.id), `${PENDING_SEEN_FORMAT}${pendingGrading}`);
    } catch {
      /* storage blocked: the Seal then plays only for a change seen on screen */
    }
  }, [pendingGrading, user?.id]);

  // This month's figures are calculate-payroll's, for the signed-in person
  // only (the function scopes a teacher or a TA by the JWT and ignores the
  // teacherId sent). Picked by id through teacherPayrollView, never [0]. When
  // the function did not answer - or a deploy older than TA-PAY answers a TA
  // with 403 - the figures say "figure unavailable" rather than 0.
  const { data: payrollView, isLoading: payrollLoading } = useQuery({
    queryKey: ["teacher-payroll", currentMonth, teacherId],
    enabled: !!teacherId,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("calculate-payroll", {
        body: { month: currentMonth, teacherId: teacherId! },
      });

      if (error) throw error;
      return teacherPayrollView(data, teacherId);
    },
  });
  // A TA the function answered for with no row had no paid lessons yet.
  const payrollKnown = !!payrollView && (payrollView.found || payrollView.answered);
  const unavailable = <span className="text-hec-body font-normal text-hec-ink-soft">Figure unavailable</span>;

  useEffect(() => {
    if (!teacherId && !taId) return;

    const refresh = () => {
      if (teacherId) queryClient.invalidateQueries({ queryKey: ["teacher-payroll", currentMonth, teacherId] });
      // A lesson marked, moved or cancelled elsewhere: today's and recent unmarked states follow (a reread, no write).
      queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
      queryClient.invalidateQueries({ queryKey: ["teacher-past-unmarked-registers"] });
    };

    const channel = supabase.channel('teacher-dashboard-sessions');
    if (teacherProfile?.staffType === "teacher" && teacherId) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sessions',
          filter: `teacher_id=eq.${teacherId}`,
        },
        refresh,
      );
    }
    if (taId) {
      channel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'session_participants',
          filter: `teaching_assistant_id=eq.${taId}`,
        },
        refresh,
      );
    }
    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [teacherId, taId, teacherProfile?.staffType, currentMonth]);

  const carryStyle = (key: string, classId: string | undefined) =>
    carrying === key && classId ? { viewTransitionName: carry(`class-${classId}`) } : undefined;

  const projectedCount = (payrollView?.heldSessions ?? 0) + (payrollView?.scheduledSessions ?? 0);
  const progressPercent = projectedCount
    ? Math.round((payrollView?.heldSessions ?? 0) / projectedCount * 100)
    : 0;

  // Past lessons in the last 14 days whose attendance register is still Scheduled (read-only).
  const todayIso = now.tz().format("YYYY-MM-DD");
  const windowStartIso = now.tz().subtract(14, "day").format("YYYY-MM-DD");
  const pastUnmarkedQuery = useQuery({
    queryKey: ["teacher-past-unmarked-registers", user?.id, teacherId ?? null, taId ?? null, todayIso],
    enabled: !!user && !!(teacherId || taId),
    queryFn: async (): Promise<Array<{ id: string; date: string; start_time: string; end_time: string; class_name: string }>> => {
      const byId = new Map<string, { id: string; date: string; start_time: string; end_time: string; class_name: string }>();
      if (teacherId) {
        const { data, error } = await supabase
          .from("sessions")
          .select("id, date, start_time, end_time, classes(name)")
          .eq("teacher_id", teacherId)
          .eq("status", "Scheduled")
          .gte("date", windowStartIso)
          .lt("date", todayIso)
          .order("date", { ascending: false })
          .order("start_time", { ascending: false });
        if (error) throw error;
        for (const r of (data ?? []) as any[]) {
          const cls = Array.isArray(r.classes) ? r.classes[0] : r.classes;
          byId.set(String(r.id), {
            id: String(r.id),
            date: String(r.date),
            start_time: String(r.start_time ?? ""),
            end_time: String(r.end_time ?? ""),
            class_name: String(cls?.name ?? "Class"),
          });
        }
      }
      if (taId) {
        const { data, error } = await supabase
          .from("session_participants")
          .select("sessions!inner(id, date, start_time, end_time, status, classes(name))")
          .eq("teaching_assistant_id", taId)
          .eq("sessions.status", "Scheduled")
          .gte("sessions.date", windowStartIso)
          .lt("sessions.date", todayIso);
        if (error) throw error;
        for (const row of (data ?? []) as any[]) {
          const s = Array.isArray(row.sessions) ? row.sessions[0] : row.sessions;
          if (!s?.id || byId.has(String(s.id))) continue;
          const cls = Array.isArray(s.classes) ? s.classes[0] : s.classes;
          byId.set(String(s.id), {
            id: String(s.id),
            date: String(s.date),
            start_time: String(s.start_time ?? ""),
            end_time: String(s.end_time ?? ""),
            class_name: String(cls?.name ?? "Class"),
          });
        }
      }
      return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date) || b.start_time.localeCompare(a.start_time));
    },
  });
  const pastWaiting = pastUnmarkedQuery.data ?? [];

  // Registers waiting today (from today's lessons, no new read): open by the one rule and not saved
  // (the lesson is not Held). The lesson in progress counts as soon as its register opens, so "Needs you"
  // never says nothing is waiting while the card above offers "Mark attendance".
  const withState = lessons.map((l) => ({ lesson: l, state: lessonState(l, now) }));
  // Finished ones first (they are late), then the one running now.
  const waiting = [
    ...withState.filter((x) => registerWaiting(x.state) && x.state.kind === "unmarked"),
    ...withState.filter((x) => registerWaiting(x.state) && x.state.kind !== "unmarked"),
  ];
  const totalWaitingRegisters = (today.isSuccess ? waiting.length : 0) + (pastUnmarkedQuery.isSuccess ? pastWaiting.length : 0);
  // The next register to open today, for the "nothing waiting yet" line.
  const nextToOpen = withState.find((x) => x.state.kind === "upcoming" || (x.state.kind === "in_progress" && !x.state.held && !x.state.registerOpen));
  const allCancelled = withState.length > 0 && withState.every((x) => x.state.kind === "cancelled");
  const allSaved = !allCancelled && withState.length > 0 && withState.every((x) => x.state.held || x.state.kind === "cancelled");
  const cancelledCount = lessons.filter((l) => l.status === "Canceled").length;
  const videoCount = videoQueue.data?.length ?? 0;

  const needsYouSummary: string[] = [];
  if (totalWaitingRegisters > 0) {
    needsYouSummary.push(`${totalWaitingRegisters} register${totalWaitingRegisters === 1 ? "" : "s"} waiting`);
  }
  if (pendingQuery.isSuccess && (pendingGrading ?? 0) > 0) {
    needsYouSummary.push(`${pendingGrading} to grade`);
  }
  if (!videoQueue.isLoading && !videoQueue.isError && videoCount > 0) {
    needsYouSummary.push(`${videoCount} video${videoCount === 1 ? "" : "s"} to review`);
  }

  const name: string | undefined = teacherProfile?.full_name || undefined;
  const hour = now.tz().hour();

  // "See them" (phones): scroll to Needs you AND move focus there, so a keyboard or screen reader follows.
  const goToNeedsYou = () => {
    const el = document.getElementById("needs-you");
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    el.focus({ preventScroll: true });
  };

  /* ------------------------------------------------------------ regions */

  // The NOW / NEXT card's lesson: the timeline marks it and leaves its buttons to the card.
  const focus = pickFocus(lessons, now);

  const dayRegion = today.isPending ? (
    <SkeletonRows rows={3} label="Loading today's lessons" />
  ) : today.isError ? (
    <ErrorState
      title="Today's lessons could not be loaded"
      body="This is not an empty day: the read failed. Nothing was changed."
      onRetry={() => void today.refetch()}
      retrying={today.isFetching}
    />
  ) : (
    <div className="space-y-8">
      <NowNext lessons={lessons} now={now} notes={notes} linksFor={lessonLinks} />
      {/* Phones: "Needs you" comes after the whole day, so its counts are said here, in one line, right
          after the card (the order stays now, the day, needs you). Only counts from reads that succeeded;
          nothing when there is nothing to report. The link moves focus to the list, not only the view. */}
      {needsYouSummary.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 border-l-2 border-hec-brass pl-3 text-hec-small text-hec-ink lg:hidden">
          <span className="tabular-nums">{`Needs you: ${needsYouSummary.join(" · ")}`}</span>
          <TextLink onClick={goToNeedsYou} arrow>
            See them
          </TextLink>
        </p>
      )}
      {/* The whole day. Left out when its only lesson is the one in the card above (it would be the same lesson twice).
          No date line: the page's eyebrow already says the date. */}
      {lessons.length > 0 && !(lessons.length === 1 && focus) && (
        <DaySection
          title="Today"
          divided={false}
          action={<TextLink to="/teacher/attendance" arrow>Open attendance</TextLink>}
        >
          <DayTimeline lessons={lessons} now={now} focusId={focus?.lesson.id ?? null} notes={notes} />
        </DaySection>
      )}
    </div>
  );

  const needsYou = (
    <DaySection title="Needs you" divided={false}>
      <ul className="divide-y divide-hec-line border-y border-hec-line">
        {/* Registers not marked today */}
        <li className="py-3">
          {today.isPending ? (
            <SkeletonText lines={1} label="Checking today's registers" />
          ) : today.isError ? (
            <p className="text-hec-small text-hec-danger">Registers: could not be checked (today's lessons did not load).</p>
          ) : waiting.length > 0 || pastWaiting.length > 0 ? (
            <div className="space-y-2">
              <p className="text-hec-body font-medium text-hec-ink tabular-nums">
                {waiting.length + pastWaiting.length} register{waiting.length + pastWaiting.length === 1 ? "" : "s"} waiting
              </p>
              {/* Each one by name, with its one action (the same link as the card and the timeline). */}
              <ul className="space-y-2">
                {waiting.map(({ lesson, state }) => (
                  <li key={lesson.id} className="space-y-0.5">
                    <p className="text-pretty text-hec-small text-hec-ink">
                      <span className="font-semibold [hyphens:none]">{lesson.class_name}</span>
                      <span className="text-hec-ink-soft">
                        {/* lessonState's words: "not marked" = nobody saved this register yet. */}
                        {state.kind === "unmarked"
                          ? `, finished ${lesson.end_time.slice(0, 5)}, ${REGISTER_WORDS.notMarked.toLowerCase()}`
                          : `, in progress, register open, ${REGISTER_WORDS.notMarked.toLowerCase()}`}
                        {/* This device's word on its save (saving, not saved, changes kept), when there is one. */}
                        {notes[lesson.id] ? ` · ${notes[lesson.id].word}` : ""}
                      </span>
                    </p>
                    {/* On a wide screen the day's rows beside this list (and the card above) hold the same link,
                        so it is not repeated here (R4 Minor 3: five "Mark attendance" for two registers). On a
                        phone this list comes after the day, so the link stays. */}
                    <TextLink to={registerHref(lesson.id)} arrow className="lg:hidden">
                      {notes[lesson.id]?.action ?? REGISTER_ACTIONS.mark}
                    </TextLink>
                  </li>
                ))}
                {pastWaiting.map((lesson) => (
                  <li key={lesson.id} className="space-y-0.5">
                    <p className="text-pretty text-hec-small text-hec-ink">
                      <span className="font-semibold [hyphens:none]">{lesson.class_name}</span>
                      <span className="text-hec-ink-soft">
                        {`, ${dayjs(lesson.date).format("D MMM")} (${lesson.start_time.slice(0, 5)}–${lesson.end_time.slice(0, 5)}), ${REGISTER_WORDS.notMarked.toLowerCase()}`}
                      </span>
                    </p>
                    <TextLink to={registerHref(lesson.id)} arrow>
                      {REGISTER_ACTIONS.mark}
                    </TextLink>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-hec-small text-hec-ink-soft">
                {lessons.length === 0 || allCancelled
                  ? "No registers today."
                  : allSaved
                    ? "No register is waiting: every lesson today is held."
                    : nextToOpen
                      ? `No register is waiting. The next opens at ${nextToOpen.state.opensAt}.`
                      : "No register is waiting."}
              </p>
              <TextLink to="/teacher/attendance" arrow>Open attendance</TextLink>
            </div>
          )}
        </li>

        {/* Ungraded homework */}
        <li className="py-3">
          {gradingClasses.isError ? (
            // The count is made from the grading classes; without them there is nothing to count (never a skeleton forever).
            <div className="space-y-1">
              <p className="text-hec-small text-hec-danger">Homework to grade: your classes did not load, so it could not be counted.</p>
              <TextLink onClick={() => void gradingClasses.refetch()}>
                {gradingClasses.isFetching ? "Trying again…" : "Try again"}
              </TextLink>
            </div>
          ) : pendingQuery.isPending || gradingClasses.isPending ? (
            <SkeletonText lines={1} label="Counting homework to grade" />
          ) : pendingQuery.isError ? (
            <div className="space-y-1">
              <p className="text-hec-small text-hec-danger">Homework to grade: the count could not be loaded.</p>
              <TextLink onClick={() => void pendingQuery.refetch()}>
                {pendingQuery.isFetching ? "Trying again…" : "Try again"}
              </TextLink>
            </div>
          ) : (pendingGrading ?? 0) > 0 ? (
            <div className="space-y-1">
              <p className="text-hec-body font-medium text-hec-ink tabular-nums">
                {pendingGrading} homework submission{pendingGrading === 1 ? "" : "s"} to grade
              </p>
              {/* TeacherAssignments reads ?tab=grade: this lands on its Grade tab, whose "To grade" counts the same
                  work over the same classes (the "may be incomplete" note went with the old class source). */}
              <TextLink to="/teacher/assignments?tab=grade" arrow>Grade homework</TextLink>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-hec-small text-hec-ink-soft">No homework waiting to be graded.</p>
              <Seal show={sealed} label="All graded" size={28} visibleLabel />
            </div>
          )}
        </li>

        {/* Video homework waiting for review */}
        <li className="py-3">
          {videoQueue.isLoading ? (
            <SkeletonText lines={1} label="Checking video homework" />
          ) : videoQueue.isError ? (
            <p className="text-hec-small text-hec-danger">Video homework: the review queue could not be loaded.</p>
          ) : videoCount > 0 ? (
            <p className="text-hec-body font-medium text-hec-ink tabular-nums">
              {videoCount} video{videoCount === 1 ? "" : "s"} in your review queue
            </p>
          ) : (
            <p className="text-hec-small text-hec-ink-soft">No video homework waiting for review.</p>
          )}
          <TextLink to="/teacher/videos" arrow>Video homework progress</TextLink>
        </li>

        {/* Lesson packs: print every child's quiz pack if the printer fails, and connect Zalo updates (teachers & TAs). */}
        <li className="py-3">
          <p className="text-hec-body font-medium text-hec-ink">Lesson packs &amp; Zalo updates</p>
          <p className="text-hec-small text-hec-ink-soft">Print all students' sheets on any printer, or connect your Zalo Bot.</p>
          <TextLink to="/lesson-packs" arrow>Open lesson packs</TextLink>
        </li>
      </ul>
      {/* The queue itself (it renders nothing when empty or failed; the line above says which). */}
      <div className="pt-4">
        <VideoReviewQueue />
      </div>
    </DaySection>
  );

  return (
    <Layout title="Home">
      {/* No entrance: a teacher opens this page many times a day (R4: as the attendance page). */}
      <Page variant="workspace" enter={false}>
        <PageHeader
          eyebrow={dayjs().tz().format("dddd D MMMM YYYY")}
          // A phone puts the name on its own line after the comma, so a person's name is not broken across two
          // lines by the balanced wrap ("Lê / Thị Hồng Nhung", R5 Minor 11). A name longer than the line still
          // wraps; it is never cut.
          title={
            name ? (
              <>
                {`${greetingFor(hour)},`}
                <br className="sm:hidden" />
                <span className="hidden sm:inline"> </span>
                {name}
              </>
            ) : (
              greetingFor(hour)
            )
          }
          meta={
            // Left out on a day with no lessons: the card below says "No lessons today" already.
            today.isSuccess && lessons.length > 0 ? (
              <span>
                {`${lessons.length} lesson${lessons.length === 1 ? "" : "s"} today`}
                {cancelledCount > 0 ? ` · ${cancelledCount} cancelled` : ""}
              </span>
            ) : undefined
          }
          // No header action: "Edit profile" floated between the title and the meta line at 1280 (R5 Minor 10). It
          // is not a task of the day, so it lives at the page's foot at every width.
        />

        <Split phoneOrder="main-first" asideLabel="Needs you" main={dayRegion} aside={<div id="needs-you" tabIndex={-1} className="scroll-mt-4 outline-none">{needsYou}</div>} />

        {/* My classes: compact rows, the class name never cut. */}
        <DaySection title="My classes">
          {classesQuery.isPending ? (
            <SkeletonRows rows={3} figure={false} label="Loading your classes" />
          ) : classesQuery.isError ? (
            <ErrorState
              title="Your classes could not be loaded"
              onRetry={() => void classesQuery.refetch()}
              retrying={classesQuery.isFetching}
            />
          ) : shownClasses.length === 0 ? (
            // Only when no lesson of today names a class either (otherwise those classes are listed below).
            <EmptyState
              compact
              title="No classes yet"
              body="A class appears here when you are its teacher or are covering one of its lessons."
            />
          ) : (
            <div className="space-y-3">
            {classListIncomplete && (
              // One short honest line, not an error box: the list loaded, but it missed a class of today.
              <p className="text-hec-small text-hec-ink-soft">
                This list may be incomplete: it missed a class you teach today.{" "}
                <TextLink onClick={() => void classesQuery.refetch()}>
                  {classesQuery.isFetching ? "Checking again…" : "Check again"}
                </TextLink>
              </p>
            )}
            <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
              {shownClasses.map((classData) => (
                <li key={classData.id} className="border-b border-hec-line">
                  <Link
                    to={`/teacher/classes/${classData.id}`}
                    onClick={carryLink(`class:${classData.id}`, `/teacher/classes/${classData.id}`)}
                    className={ROW_LINK}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        style={carryStyle(`class:${classData.id}`, classData.id)}
                        className="block min-w-0 whitespace-normal break-words text-balance text-hec-body font-semibold text-hec-ink [hyphens:none]"
                      >
                        {classData.name}
                      </span>
                      {/* One link to the class page (its tabs are linked from elsewhere with ?tab=, but this row is one plain link), so it says only that. */}
                      <span className="block text-hec-small text-hec-ink-soft">Open class</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-hec-ink-faint group-hover:text-hec-ink" />
                  </Link>
                </li>
              ))}
            </ul>
            </div>
          )}
        </DaySection>

        {/* Earnings: the same figures and the same privacy switch, quietly, lower down. Never animated. */}
        <DaySection
          title="Earnings"
          description="This month, from payroll."
          action={<FinancialPrivacyToggle />}
        >
          {payrollLoading && !!teacherId ? (
            <SkeletonText lines={2} label="Loading this month's figures" />
          ) : (
            <div className="space-y-4">
              <StatRow columns={3} phoneColumns={1}>
                <Stat
                  label="Your rate"
                  value={
                    <PrivateValue mask="•••• ₫">
                      {/* This month's rate as calculate-payroll reports it, not the staff row's:
                          the row is only today's and a dated change makes the two differ. */}
                      {payrollView?.rateVnd != null && payrollView.payBasis ? (
                        <Money amount={payrollView.rateVnd} />
                      ) : (
                        unavailable
                      )}
                    </PrivateValue>
                  }
                  unit={
                    payrollView?.rateVnd != null && payrollView.payBasis && !financialsHidden
                      ? `per ${payrollView.payBasis === "per_session" ? "session" : "hour"}`
                      : undefined
                  }
                />
                <Stat
                  label="Earned"
                  value={<PrivateValue>{payrollKnown && payrollView?.earned != null ? <Money amount={payrollView.earned} /> : unavailable}</PrivateValue>}
                  period="Lessons held this month"
                />
                <Stat
                  label="Projected"
                  value={<PrivateValue>{payrollKnown && payrollView?.projectedTotal != null ? <Money amount={payrollView.projectedTotal} /> : unavailable}</PrivateValue>}
                  period="Held and still to come"
                />
              </StatRow>
              {!financialsHidden && (
                <DurationVarianceNotice
                  count={payrollView?.discrepancyCount ?? 0}
                  varianceAmount={payrollView?.varianceAmount}
                />
              )}
              {payrollKnown && (
                <div className="max-w-md space-y-2">
                  <p className="text-hec-small tabular-nums text-hec-ink-soft">
                    {progressPercent}% of this month's lessons held so far
                  </p>
                  {/* Static: a money-adjacent figure never animates. */}
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progressPercent}
                    aria-label="Sessions held of those projected this month"
                    className="h-2 w-full overflow-hidden rounded-full bg-hec-sunken"
                  >
                    <div
                      className="h-full w-full origin-left rounded-full bg-hec-leaf"
                      style={{ transform: `scaleX(${progressPercent / 100})` }}
                    />
                  </div>
                </div>
              )}
              <TextLink to="/teacher/payroll" arrow>Open payroll</TextLink>
            </div>
          )}
        </DaySection>

        {/* The week and the class boards, last. A board mounts only when its tab is open. */}
        <DaySection title="This week and the class boards">
          <UnderlineTabs
            label="Schedule or class boards"
            value={tab}
            onValueChange={setTab}
            items={[
              { value: "schedule", label: "Schedule" },
              { value: "leaderboards", label: "Class boards" },
            ]}
          >
            <UnderlineTabsContent value="schedule">
              <TeacherScheduleCalendar />
            </UnderlineTabsContent>
            <UnderlineTabsContent value="leaderboards" className="space-y-8">
              {classesQuery.isPending ? (
                <SkeletonRows rows={3} figure={false} label="Loading your classes" />
              ) : classesQuery.isError ? (
                <ErrorState
                  title="Your classes could not be loaded"
                  onRetry={() => void classesQuery.refetch()}
                  retrying={classesQuery.isFetching}
                />
              ) : shownClasses.length > 0 ? (
                shownClasses.map((classData) => (
                  <section key={classData.id} aria-labelledby={`board-${classData.id}`} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3
                        id={`board-${classData.id}`}
                        className="min-w-0 whitespace-normal break-words text-hec-h3 font-semibold text-hec-ink [hyphens:none]"
                      >
                        {classData.name}
                      </h3>
                      <ManualPointsDialog classId={classData.id} isAdmin={false} />
                    </div>
                    <ClassLeaderboardShared classId={classData.id} canManagePoints />
                  </section>
                ))
              ) : (
                <EmptyState
                  compact
                  title="No classes yet"
                  body="A class board appears here when you are its teacher or are covering one of its lessons."
                />
              )}
            </UnderlineTabsContent>
          </UnderlineTabs>
        </DaySection>

        {/* The profile is not a task of the day, so it is at the page's foot (every width), not at the top. */}
        {teacherProfile && (
          <p>
            <TextLink onClick={() => setShowEditProfile(true)} arrow>Edit your profile</TextLink>
          </p>
        )}
      </Page>

      {/* Edit Profile Dialog */}
      {teacherProfile && (
        <Dialog open={showEditProfile} onOpenChange={setShowEditProfile}>
          <DialogContent className="max-w-4xl max-h-[85dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit Your Profile</DialogTitle>
            </DialogHeader>
            <TeacherProfileEdit teacherId={teacherProfile.id} />
          </DialogContent>
        </Dialog>
      )}
    </Layout>
  );
}
