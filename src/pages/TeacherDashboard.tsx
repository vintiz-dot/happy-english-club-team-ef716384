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
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router-dom";
import { ChevronRight, Edit } from "lucide-react";
import Layout from "@/components/Layout";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { dayjs } from "@/lib/date";
import { Button } from "@/components/ui/button";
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
import { DayTimeline } from "@/components/teacher/day/DayTimeline";
import { DaySection } from "@/components/teacher/day/DaySection";
import { useRegisterNotes } from "@/components/teacher/day/RegisterNote";
import {
  REGISTER_ACTIONS,
  REGISTER_WORDS,
  lessonState,
  pickFocus,
  registerWaiting,
} from "@/components/teacher/day/lessonState";
import { registerHref } from "@/components/teacher/day/LessonActions";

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

      // Try teacher first
      const { data: teacher } = await supabase
        .from("teachers")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (teacher) return { ...teacher, staffType: "teacher" as const };

      // Try teaching assistant
      const { data: ta } = await supabase
        .from("teaching_assistants")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (ta) return { ...ta, staffType: "teaching_assistant" as const };

      return null;
    },
  });

  const teacherId = teacherProfile?.id;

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
  // The hero lesson's other places, carrying its class (query parameters those pages read: the class page's
  // ?tab=roster; the assignments page's ?tab=grade, with &class= for its filter once that page reads it, see
  // C1-TCH-DAY "Needs the lead"). Teachers only, and only once the profile says so: a teaching assistant sees
  // no new action. (No materials link: the class page's Materials tab only points to Resources, which has no
  // class filter.)
  const lessonLinks =
    teacherProfile?.staffType === "teacher"
      ? (l: DayLesson): LessonLink[] => [
          { label: "Class roster", to: `/teacher/classes/${l.class_id}?tab=roster` },
          { label: "Homework to grade", to: `/teacher/assignments?tab=grade&class=${l.class_id}` },
        ]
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

  // Ungraded homework across those classes. Same two reads as before (homeworks by class, then a head
  // count of submitted work); the class list now comes from the one class read instead of every
  // session the teacher ever had (that read was capped at 1000 rows and lost classes).
  // C1 TCH-DAY (R1 m1, R2: the count included video work): it counts what the grading list offers to grade,
  // with the grading list's own filters (HomeworkGradingList's "To grade" read: handed in, `submitted_at`
  // set, and no grade or an empty one), and leaves out video homework (`homeworks.submission_type =
  // 'video'`, the list's isVideoWork), which is graded in the video review and counted below as videos to
  // review. Same two tables; a filter changed, nothing written.
  const classIds = (teacherClasses ?? []).map((c) => c.id);
  const pendingQuery = useQuery({
    queryKey: ["teacher-pending-grading", user?.id, classIds.join(",")],
    enabled: !!user && teacherClasses !== undefined,
    queryFn: async () => {
      if (classIds.length === 0) return 0;

      const { data: homeworks, error: hwError } = await supabase
        .from("homeworks")
        .select("id")
        .in("class_id", classIds)
        // Not video homework (NULL is ordinary homework: neq alone would drop it).
        .or("submission_type.is.null,submission_type.neq.video");
      if (hwError) throw hwError;

      const homeworkIds = homeworks?.map((h) => h.id) || [];
      if (homeworkIds.length === 0) return 0;

      const { count, error: countError } = await supabase
        .from("homework_submissions")
        .select("*", { count: "exact", head: true })
        .in("homework_id", homeworkIds)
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
  const unavailable = <span className="text-hec-body font-normal text-hec-ink-soft">figure unavailable</span>;

  useEffect(() => {
    if (!teacherId) return;

    const channel = supabase
      .channel('teacher-dashboard-sessions')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'sessions',
          filter: `teacher_id=eq.${teacherId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["teacher-payroll", currentMonth, teacherId] });
          // A lesson marked, moved or cancelled elsewhere: today's states follow (a reread, no write).
          queryClient.invalidateQueries({ queryKey: [DAY_LESSONS_KEY] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [teacherId, currentMonth]);

  const carryStyle = (key: string, classId: string | undefined) =>
    carrying === key && classId ? { viewTransitionName: carry(`class-${classId}`) } : undefined;

  const projectedCount = (payrollView?.heldSessions ?? 0) + (payrollView?.scheduledSessions ?? 0);
  const progressPercent = projectedCount
    ? Math.round((payrollView?.heldSessions ?? 0) / projectedCount * 100)
    : 0;

  // Registers waiting today (from today's lessons, no new read): open by the one rule and not saved
  // (the lesson is not Held). The lesson in progress counts as soon as its register opens, so "Needs you"
  // never says nothing is waiting while the card above offers "Mark attendance".
  const withState = lessons.map((l) => ({ lesson: l, state: lessonState(l, now) }));
  // Finished ones first (they are late), then the one running now.
  const waiting = [
    ...withState.filter((x) => registerWaiting(x.state) && x.state.kind === "unmarked"),
    ...withState.filter((x) => registerWaiting(x.state) && x.state.kind !== "unmarked"),
  ];
  // The next register to open today, for the "nothing waiting yet" line.
  const nextToOpen = withState.find((x) => x.state.kind === "upcoming" || (x.state.kind === "in_progress" && !x.state.held && !x.state.registerOpen));
  const allCancelled = withState.length > 0 && withState.every((x) => x.state.kind === "cancelled");
  const allSaved = !allCancelled && withState.length > 0 && withState.every((x) => x.state.held || x.state.kind === "cancelled");
  const cancelledCount = lessons.filter((l) => l.status === "Canceled").length;
  const videoCount = videoQueue.data?.length ?? 0;

  const needsYouSummary: string[] = [];
  if (today.isSuccess && waiting.length > 0) {
    needsYouSummary.push(`${waiting.length} register${waiting.length === 1 ? "" : "s"} waiting`);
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
          ) : waiting.length > 0 ? (
            <div className="space-y-2">
              <p className="text-hec-body font-medium text-hec-ink tabular-nums">
                {waiting.length} register{waiting.length === 1 ? "" : "s"} waiting
              </p>
              {/* Each one by name, with its one action (the same link as the card and the timeline). */}
              <ul className="space-y-2">
                {waiting.map(({ lesson, state }) => (
                  <li key={lesson.id} className="space-y-0.5">
                    <p className="text-hec-small text-hec-ink">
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
          {classesQuery.isError ? (
            // The count is made from the class list; without it there is nothing to count (never a skeleton forever).
            <div className="space-y-1">
              <p className="text-hec-small text-hec-danger">Homework to grade: your classes did not load, so it could not be counted.</p>
              <TextLink onClick={() => void classesQuery.refetch()}>
                {classesQuery.isFetching ? "Trying again…" : "Try again"}
              </TextLink>
            </div>
          ) : pendingQuery.isPending || classesQuery.isPending ? (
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
              {classListIncomplete && (
                <p className="text-hec-small text-hec-ink-soft">Counted in the classes that loaded; the list may be incomplete.</p>
              )}
              {/* TeacherAssignments reads ?tab=grade: this lands on its Grade tab. */}
              <TextLink to="/teacher/assignments?tab=grade" arrow>Grade homework</TextLink>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3">
                <p className="text-hec-small text-hec-ink-soft">No homework waiting to be graded.</p>
                {/* No Seal on a count that may be incomplete. */}
                <Seal show={sealed && !classListIncomplete} label="All graded" size={28} visibleLabel />
              </div>
              {classListIncomplete && (
                <p className="text-hec-small text-hec-ink-soft">Counted in the classes that loaded; the list may be incomplete.</p>
              )}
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
          title={name ? `${greetingFor(hour)}, ${name}` : greetingFor(hour)}
          meta={
            // Left out on a day with no lessons: the card below says "No lessons today" already.
            today.isSuccess && lessons.length > 0 ? (
              <span>
                {`${lessons.length} lesson${lessons.length === 1 ? "" : "s"} today`}
                {cancelledCount > 0 ? ` · ${cancelledCount} cancelled` : ""}
              </span>
            ) : undefined
          }
          actions={
            teacherProfile ? (
              // Quiet: the page's one filled button is the lesson's, and this is not a task of the day.
              // From sm only: on a phone it would take a full-width row above the lesson (it is at the page's foot there).
              <Button variant="ghost" className="hidden sm:inline-flex" onClick={() => setShowEditProfile(true)}>
                <Edit aria-hidden="true" />
                Edit profile
              </Button>
            ) : undefined
          }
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
                      {/* One link to the class page (its tabs are not deep-linkable yet), so it says only that. */}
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
                  value={<PrivateValue>{payrollKnown ? <Money amount={payrollView?.earned ?? 0} /> : unavailable}</PrivateValue>}
                  period="Lessons held this month"
                />
                <Stat
                  label="Projected"
                  value={<PrivateValue>{payrollKnown ? <Money amount={payrollView?.projectedTotal ?? 0} /> : unavailable}</PrivateValue>}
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

        {/* Phones: the profile is not a task of the day, so it is not at the top pushing the lesson down. */}
        {teacherProfile && (
          <p className="sm:hidden">
            <TextLink onClick={() => setShowEditProfile(true)}>Edit your profile</TextLink>
          </p>
        )}
      </Page>

      {/* Edit Profile Dialog */}
      {teacherProfile && (
        <Dialog open={showEditProfile} onOpenChange={setShowEditProfile}>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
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
