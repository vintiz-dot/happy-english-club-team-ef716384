import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import Layout from "@/components/Layout";
import { FileText } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useState, useMemo, useEffect, type ComponentProps } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { StudentProfileEdit } from "@/components/student/StudentProfileEdit";
import { useLoginChallenge } from "@/hooks/useLoginChallenge";

// New kid-friendly components
import { HowToEarnXP } from "@/components/student/HowToEarnXP";
import { BadgeShelf } from "@/components/student/home/BadgeShelf";
import { cardBadgeFor } from "@/components/student/AchievementBadges";
import { StudentScheduleCalendar } from "@/components/student/StudentScheduleCalendar";
import { CalendarSync } from "@/components/schedule/CalendarSync";
import { ProfileShareCard } from "@/components/student/ProfileShareCard";
import { InactiveStudentLanding } from "@/components/student/InactiveStudentLanding";
import { DemoDashboard } from "@/components/student/DemoDashboard";
import { MonitorStatusCard } from "@/components/student/MonitorStatusCard";
import { useStudentMonitorClasses } from "@/hooks/useClassMonitor";
import { StudentExamReportsTab } from "@/components/exam-reports/StudentExamReportsTab";
import { FROM_HOME, actionOrder, fetchStudentHomework, groupHomework, homeworkHref, nextAction, studentHomeworkKey, todoCount } from "@/lib/studentHomework";
import { CARD, CARD_TITLE } from "@/components/student/nova/ivory";
import { EmptyState, ErrorState, Page, Section, SkeletonCard, SkeletonText, Split, Surface } from "@/components/aurelia";
import { Bi } from "@/components/student/band/Bi";
import { studentCopy } from "@/lib/copy/student";
import { cn } from "@/lib/utils";
import { LookChoice } from "@/components/student/band/LookChoice";
import { GrownUps } from "@/components/student/home/GrownUps";
import { BandHome, HOME_PAGE_FIT, MeLinksGate, MovingUpGate, useEnterOnce } from "@/components/student/home/BandHome";
import { MeMore } from "@/components/student/home/MeMore";
import type { HomeData } from "@/components/student/home/types";
import { givenName } from "@/lib/givenName";
import { FamilyNoChildShown } from "@/components/family/FamilyNoChildShown";
import { FamilyBi } from "@/components/family/FamilyBi";
import { useRememberedChildShown } from "@/components/family/useRememberedChildShown";

// The page arrives once: the home's <Page> carries the one entrance (fade and 8 px rise), and the greeting's
// Welcome plays on the day's first arrival only (Aurelia STU-HOME).

/** The profile read, shaped like the home it stands in for: a greeting, the next thing and the progress column. */
function ProfileSkeleton() {
  // no entrance on the skeleton: the real page that replaces it plays the one entrance (R1 finding 11)
  return (
    <Page variant="workspace" enter={false} className={HOME_PAGE_FIT}>
      <SkeletonText heading lines={1} label={studentCopy["profile.loading"].en} className="max-w-md" />
      <Split
        phoneOrder="main-first"
        main={<SkeletonCard lines={3} className="min-h-[12rem]" />}
        aside={<SkeletonCard figure lines={2} />}
      />
    </Page>
  );
}

/** A tab's frame: its entrance plays once per child and tab per page load, not on every tab return. */
function TabPage({ tab, studentId, ...props }: { tab: string; studentId: string } & ComponentProps<typeof Page>) {
  const enter = useEnterOnce(`${tab}:${studentId}`);
  return <Page {...props} enter={enter} />;
}

import { useStudentPointsSummary } from "@/hooks/useClassBoard";
import { useAuth } from "@/hooks/useAuth";

export default function StudentDashboard() {
  // C8 FAM (R11-FAMILY Major 1): for a family login the remembered child is this page's child only once the shell's
  // list of children studying now holds him (useRememberedChildShown): a departed child's page (the Schedule, his exam
  // reports) is never read or drawn. Every read below takes this id, so none runs while it waits. A child's own login
  // and staff: the remembered child, as before.
  // C10 FAM (R13-FAMILY Minor 5): with no child, what to draw is the hook's `view` (childPageView), the one tested
  // decision Homework and the More pages take too, not a copy of its conditions here.
  const { studentId, view } = useRememberedChildShown();
  const { user, role } = useAuth();
  const [searchParams] = useSearchParams();
  const currentMonth = dayjs().format("YYYY-MM");
  const [showEditProfile, setShowEditProfile] = useState(false);
  // C1 STU-HW: a homework opened from the home goes to that exact homework on the homework page (a real URL), not a
  // dialog of the home's own: a reload or Back keeps it, and the hand-in's saved result lives there.
  const navigate = useNavigate();
  const [featuredBadgeId, setFeaturedBadgeId] = useState<string | null>(() => {
    try { return localStorage.getItem("featured_badge_id"); } catch { return null; }
  });
  const tabFromUrl = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState(tabFromUrl || "dashboard");

  // Sync tab with URL
  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab && (tab === "achievements" || tab === "schedule" || tab === "reports" || tab === "grownups")) {
      setActiveTab(tab);
    } else if (!tab) {
      setActiveTab("dashboard");
    }
  }, [searchParams]);

  // Login challenge hook for real streak data. Round 4 (R3 finding 2): its read's state too, so the streak figures,
  // the three streak badges and the profile card's streak wait for an answered read and say when it failed.
  const { streakData, streakLoading, streakFailed, streakRetrying, refetchStreak } = useLoginChallenge(studentId);
  const streakReady = !streakLoading && !streakFailed;

  const { data: monitorClasses } = useStudentMonitorClasses(studentId);
  const isMonitor = (monitorClasses?.length || 0) > 0;

  const {
    data: studentProfile,
    isLoading: profileLoading,
    isError: profileError,
    refetch: refetchProfile,
    isFetching: profileFetching,
  } = useQuery({
    queryKey: ["student-profile", studentId],
    queryFn: async () => {
      if (!studentId) return null;
      const { data } = await supabase
        .from("students")
        .select(`
          id, 
          full_name, 
          email, 
          phone, 
          date_of_birth,
          avatar_url,
          is_active,
          status_message,
          family:families(name),
          updated_at
        `)
        .eq("id", studentId)
        .single();
      return data;
    },
    enabled: !!studentId,
  });

  // Every point ever earned, the level and the per-class totals: the
  // server's (student_points_summary), so this card, the boards and the
  // analytics pop-up show one level. They used three formulas.
  const {
    data: pointsSummary,
    isLoading: pointsLoading,
    isError: pointsError,
    refetch: refetchPoints,
    isFetching: pointsFetching,
  } = useStudentPointsSummary(studentId);
  const totalPoints = pointsSummary?.all_time ?? 0;

  const { data: upcomingSessions } = useQuery({
    queryKey: ["student-upcoming-sessions", studentId],
    queryFn: async () => {
      if (!studentId) return [];

      const { data: enrollments } = await supabase
        .from("enrollments")
        .select("class_id")
        .eq("student_id", studentId)
        .is("end_date", null);

      const classIds = enrollments?.map(e => e.class_id) || [];

      const { data } = await supabase
        .from("sessions")
        .select(`
          id,
          date,
          start_time,
          end_time,
          status,
          classes!inner(name)
        `)
        .in("class_id", classIds)
        .gte("date", dayjs().format("YYYY-MM-DD"))
        .lte("date", dayjs().add(7, "days").format("YYYY-MM-DD"))
        .in("status", ["Scheduled", "Held"])
        .order("date", { ascending: true })
        .limit(5);

      return data || [];
    },
    enabled: !!studentId,
  });

  // ONE get_student_homeworks request for the home (round 4, R3 finding 5; it used to be sent twice, here and inside
  // the badges' read). The rpc's answer is read once, under a key BELOW the homework list's own key
  // (["student-assignments", id, "with-graded"]), so every invalidation of ["student-assignments"] or
  // ["student-assignments", id] (hand-in, grading, profile switch) refreshes it as before. From that one answer:
  //   the homework list  = fetchStudentHomework itself (src/lib/studentHomework.ts, unchanged), handed a client that
  //                        returns the same answer, so the list is built by the same code from the same data;
  //   the graded count   = the raw `submissions` with status "graded", exactly the filter the badges' read used.
  // The list is also written into the homework page's own cache entry (studentHomeworkKey), as this page's query did
  // before, so opening the homework page from here is still instant. Nothing about the rpc or its arguments changed.
  const queryClient = useQueryClient();
  const {
    data: homeworkRead,
    isError: homeworkError,
    refetch: refetchHomework,
    isFetching: homeworkFetching,
  } = useQuery({
    queryKey: [...studentHomeworkKey(studentId), "with-graded"],
    queryFn: async ({ signal }) => {
      // Round 5 (R4 finding 5): when this read started, so its list is written into the homework page's entry only
      // when nothing newer has landed there since (below).
      const startedAt = Date.now();
      let raw: any = null;
      // the real client, called as a method (keeps `this`), with its answer kept for the graded count
      const capture = {
        rpc: (fn: string, args: Record<string, unknown>) =>
          (supabase as any).rpc(fn, args).then((r: any) => {
            raw = r?.data ?? null;
            return r;
          }),
      };
      const list = await fetchStudentHomework(capture, studentId!);
      const submissions: any[] = raw?.submissions || [];
      const gradedCount = submissions.filter((s: any) => s.status === "graded").length;
      // Written only when this answer is still the newest: the read was not cancelled or superseded, and the homework
      // page's entry was last written BEFORE this read started. An older answer landing late (slow network, a hand-in
      // during a refetch) can no longer stamp that entry fresh with the pre-hand-in list (R4 finding 5).
      const pageEntryUpdatedAt = queryClient.getQueryState(studentHomeworkKey(studentId))?.dataUpdatedAt ?? 0;
      if (!signal?.aborted && pageEntryUpdatedAt < startedAt) {
        queryClient.setQueryData(studentHomeworkKey(studentId), list);
      }
      return { list, gradedCount };
    },
    enabled: !!studentId,
    staleTime: 2 * 60 * 1000,
  });
  const homeworkList = homeworkRead?.list;
  const homeworkGroups = useMemo(() => groupHomework(homeworkList ?? []), [homeworkList]);
  // Answered = the read succeeded with data. With no connection react-query PAUSES the read (isLoading is then
  // false, nothing errored): that is still "not answered", so the home shows the loading shape, never the finish line
  // (R1 finding 2). The query itself is unchanged.
  const homeworkReady = homeworkList !== undefined && homeworkList !== null && !homeworkError;
  const homeworkPending = !homeworkReady && !homeworkError;
  const homeworkTodo = homeworkReady ? todoCount(homeworkGroups) : 0;
  const nextHomework = useMemo(() => nextAction(homeworkGroups), [homeworkGroups]);
  /**
   * Things to do now, in the order the hero picks them (C2 STU, R5 m5): the late work OLDEST first, then what is
   * coming up, so "Also open" lists what "Next homework" opens after the hero, not the late work newest first.
   */
  const pendingHomework = useMemo(() => actionOrder(homeworkGroups), [homeworkGroups]);

  // Check enrollment status for inactive landing
  const { data: enrollmentStatus } = useQuery({
    queryKey: ["student-enrollment-status", studentId],
    queryFn: async () => {
      if (!studentId) return { hasActive: false, hasAny: false };
      const { data: allEnrollments } = await supabase
        .from("enrollments")
        .select("id, end_date")
        .eq("student_id", studentId);
      const rows = allEnrollments || [];
      return {
        hasActive: rows.some(e => e.end_date === null),
        hasAny: rows.length > 0,
      };
    },
    enabled: !!studentId,
  });

  const { data: enrolledClasses } = useQuery({
    queryKey: ["student-enrolled-classes", studentId],
    queryFn: async () => {
      if (!studentId) return [];

      const { data: enrollments } = await supabase
        .from("enrollments")
        .select(`
          id,
          class_id,
          classes(id, name, economy_mode, points_to_cash_rate)
        `)
        .eq("student_id", studentId)
        .is("end_date", null);

      return enrollments || [];
    },
    enabled: !!studentId,
  });

  // The badges' figures. Round 3 (R2 finding 4): a failed request is a FAILURE (thrown), not 0, so the badge shelf
  // shows its error with Retry instead of "not earned". The homework figure counts every GRADED submission of this
  // child, from every class they were ever in (the rpc's raw `submissions`, not the shaped list, which keeps only
  // current-class homework); the badge words say "marked" to match.
  // Round 4 (R3 finding 5): that count now comes from the ONE homework read above (`gradedCount`, same response, same
  // filter); this query keeps only the attendance count (same request as before). Unchanged key and shape.
  const {
    data: attendanceData,
    isError: attendanceError,
    refetch: refetchAttendance,
    isFetching: attendanceFetching,
  } = useQuery({
    queryKey: ["student-achievement-data", studentId],
    queryFn: async () => {
      if (!studentId) return { classesAttended: 0, perfectWeeks: 0 };

      // Count attended classes
      const { count: attendanceCount, error: attendanceReadError } = await supabase
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .eq("student_id", studentId)
        .eq("status", "Present");
      if (attendanceReadError) throw attendanceReadError;

      return {
        classesAttended: attendanceCount || 0,
        perfectWeeks: Math.floor((attendanceCount || 0) / 5), // Simplified calculation
      };
    },
    enabled: !!studentId,
  });
  // The badges read both: answered only when both answered; failed when either failed (as when they were one query).
  const achievementData =
    attendanceData !== undefined && homeworkRead !== undefined
      ? {
          homeworkCompleted: homeworkRead.gradedCount || 0,
          classesAttended: attendanceData.classesAttended,
          perfectWeeks: attendanceData.perfectWeeks,
        }
      : undefined;
  const achievementError = attendanceError || homeworkError;
  const achievementFetching = attendanceFetching || homeworkFetching;
  const refetchAchievement = async () => {
    if (attendanceError || attendanceData === undefined) await refetchAttendance();
    if (homeworkError) await refetchHomework();
  };

  // The placeholder below is NEVER shown as a figure: every place that prints the level or the points first checks
  // that the read answered (levelReady / pointsAnswered); loading is a skeleton, a failure says so (R1 finding 8).
  const levelInfo = pointsSummary?.hero ?? { level: 1, currentXp: 0, nextLevelXp: 100, progress: 0 };
  const pointsAnswered = pointsSummary !== undefined && !pointsError;
  const levelReady = !!pointsSummary?.hero && !pointsError;
  const achievementAnswered = achievementData !== undefined && !achievementError;

  // The day's challenges, each only as true as the page can know it (R1 finding 7, round 2):
  //  1 check-in: NO XP figure (round 4, R3 finding 1). useLoginChallenge.ts tries to insert a point_transactions row
  //    with type "engagement", which point_transactions_type_check refuses (migration 20261023090000), and the error
  //    is not read, so the point never reaches the child; daily_login_rewards.xp_awarded feeds no total. The check-in
  //    stays as today's thing to do that keeps the streak. Whether it should pay a point is the owner's decision.
  //  2 homework: NO award for it exists in src/ or supabase/ (grep "Homework Hero", "xp_awarded"), so no XP figure.
  //    Done only when the page's own homework list shows a hand-in dated today (Hanoi day). Shown only when the read
  //    answered and there is open work or a hand-in today: a child with no homework is not "done" with it.
  //  3 class: no award exists either. The page knows a lesson of the class was held today, not that this child was
  //    in it, so it is never marked done ("tracked: false") and only appears on a day with a lesson.
  const dynamicChallenges = useMemo(() => {
    const today = dayjs().tz();
    const handedInToday =
      homeworkReady &&
      (homeworkList ?? []).some((h: any) => {
        const at = h?.submission?.submitted_at;
        return !!at && dayjs(at).tz().isSame(today, "day");
      });
    const lessonToday = (upcomingSessions ?? []).find((s: any) => dayjs(s.date).isSame(dayjs(), "day"));

    // Round 5 (R4 finding 4): the check-in is drawn from the streak read, so it appears only once that read has
    // answered. While it is out, or after it failed, it is left out (never "not done" from the hook's zeros; the week
    // strip beside it already says when the streak could not be loaded), so "N of M done" counts only what is known.
    const list: any[] = streakReady
      ? [
          {
            id: "1",
            title: "Daily check-in",
            description: "Opening your homework page adds today's sticker",
            progress: streakData.hasCheckedHomeworkToday ? 1 : 0,
            target: 1,
            completed: !streakData.canClaimReward && streakData.hasCheckedHomeworkToday,
          },
        ]
      : [];
    // only while the homework read has answered AND there is something to finish or something handed in today
    if (homeworkReady && (homeworkTodo > 0 || handedInToday)) {
      list.push({
        id: "2",
        title: "Homework hero",
        description: "Hand in one piece of homework today",
        progress: handedInToday ? 1 : 0,
        target: 1,
        completed: handedInToday,
      });
    }
    if (lessonToday) {
      list.push({
        id: "3",
        title: "Class champion",
        description: "Come to a lesson",
        progress: 0,
        target: 1,
        completed: false,
        tracked: false,
        note: String(lessonToday.start_time ?? "").slice(0, 5) || null,
      });
    }
    return list;
  }, [homeworkReady, homeworkTodo, homeworkList, upcomingSessions, streakData, streakReady]);

  // localStorage can throw (blocked site data, some private windows): the choice then lives for this visit only.
  const onFeatureBadge = (id: string | null) => {
    setFeaturedBadgeId(id);
    try {
      if (id) localStorage.setItem("featured_badge_id", id);
      else localStorage.removeItem("featured_badge_id");
    } catch {
      /* not remembered on this device */
    }
  };

  // New student-role user with no student record at all → show DemoDashboard
  if (!studentId && view === "own" && role === "student") {
    const fallbackName = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Student";
    return (
      <Layout title="Dashboard">
        <DemoDashboard
          student={{ id: "", full_name: fallbackName, avatar_url: null }}
          studentId=""
        />
      </Layout>
    );
  }

  // No child chosen yet: while the shell is still restoring the choice, the home's shape; after that, say what to do.
  // C7 FAM (R10 Minor 1): a family login (or one whose role could not be read: the family rule) is addressed as the
  // parent, English with Vietnamese, and told what is true: the list failed, every child has left (the way to their
  // bills), nobody is linked, or choose at the top. The schedule tab is the family's "Schedule" in the menu.
  // C8 FAM (R11-FAMILY Major 1): a remembered child the list does not hold (every child has left, say) lands here too;
  // while it is not known yet whether the list holds him, the home's shape.
  if (!studentId) {
    const tab = searchParams.get("tab");
    return (
      <Layout title="Dashboard">
        <div data-hec-theme="ivory">
          {view !== "wait" ? (
            <Page variant="reading" className={HOME_PAGE_FIT}>
              {view === "family" ? (
                <FamilyNoChildShown page={tab === "schedule" ? "schedule" : tab === "reports" ? "examReports" : "child"} />
              ) : (
                <Surface padding="lg">
                  <h1 className="font-display text-hec-h1 font-medium text-hec-ink">
                    <Bi k="profile.pick" />
                  </h1>
                </Surface>
              )}
            </Page>
          ) : (
            <ProfileSkeleton />
          )}
        </div>
      </Layout>
    );
  }

  // The profile read: loading is the home's shape; a failed read (or one that came back empty) says so with Retry,
  // never an endless "Loading" (A5 STU-001). The query itself is unchanged.
  if (!studentProfile) {
    const failed = profileError || (!profileLoading && !profileFetching);
    return (
      <Layout title="Dashboard">
        <div data-hec-theme="ivory">
          {failed ? (
            <Page variant="reading" className={HOME_PAGE_FIT}>
              <ErrorState
                as="h1"
                title={<Bi k="profile.error" />}
                body={<Bi k="profile.errorBody" />}
                onRetry={() => {
                  void refetchProfile();
                }}
                retrying={profileFetching}
                retryLabel={studentCopy["next.retry"].en}
                retryingLabel={studentCopy["next.retrying"].en}
              />
            </Page>
          ) : (
            <ProfileSkeleton />
          )}
        </div>
      </Layout>
    );
  }

  // Show inactive/unenrolled landing page
  if (enrollmentStatus && !enrollmentStatus.hasActive) {
    // New students get a premium demo dashboard; returning students see the re-enrollment landing
    if (!enrollmentStatus.hasAny) {
      return (
        <Layout title="Dashboard">
          <DemoDashboard student={studentProfile} studentId={studentId} />
        </Layout>
      );
    }
    return (
      <Layout title="Dashboard">
        <InactiveStudentLanding
          student={studentProfile}
          isReturning={enrollmentStatus.hasAny}
          studentId={studentId}
        />
      </Layout>
    );
  }

  const home: HomeData = {
    studentId,
    fullName: studentProfile.full_name,
    firstName: givenName(studentProfile.full_name),
    avatarUrl: studentProfile.avatar_url,
    statusMessage: (studentProfile as any).status_message,
    level: levelInfo.level,
    levelReady: !!pointsSummary?.hero,
    levelError: pointsError && !pointsSummary?.hero,
    onRetryLevel: () => {
      void refetchPoints();
    },
    levelRetrying: pointsFetching,
    levelLoading: pointsLoading,
    levelAnswered: pointsAnswered,
    userId: user?.id ?? null,
    currentXp: levelInfo.currentXp,
    nextLevelXp: levelInfo.nextLevelXp,
    progress: levelInfo.progress,
    totalXp: totalPoints || 0,
    streak: streakData.currentStreak,
    longestStreak: streakData.longestStreak,
    weekActivity: streakData.weekActivity,
    streakReady,
    streakFailed,
    streakRetrying,
    onRetryStreak: () => {
      void refetchStreak();
    },
    homework: {
      loading: homeworkPending,
      error: homeworkError,
      fetching: homeworkFetching,
      ready: homeworkReady,
      todo: homeworkTodo,
      next: nextHomework,
      pending: pendingHomework,
      groups: homeworkGroups,
      all: homeworkList ?? [],
    },
    sessions: upcomingSessions ?? [],
    enrolledClasses: (enrolledClasses as any[]) ?? [],
    isMonitor,
    challenges: dynamicChallenges,
    achievement: {
      homeworkCompleted: achievementData?.homeworkCompleted || 0,
      perfectWeeks: achievementData?.perfectWeeks || 0,
      classesAttended: achievementData?.classesAttended || 0,
    },
    featuredBadgeId,
    onFeatureBadge,
    // the hero and "Also open" are real links (NextThing, HomeSections); the week path's stops come through here
    // FROM_HOME (C2 STU, R5 m1): the sheet's way back then says "Back to Home"
    onOpenHomework: (hw) => navigate(homeworkHref(hw.id), { state: FROM_HOME }),
    onRetryHomework: () => refetchHomework(),
    onEditProfile: () => setShowEditProfile(true),
    // Only from an answered points read (round 3, R2 finding 1): null while it is out or after it failed, so the class
    // wallet shows the figure's shape or "could not be loaded", never "Points 0". Answered with no row for the class
    // is a true 0 (the server has no points for it).
    classPoints: (classId) =>
      pointsAnswered ? Number(pointsSummary?.classes?.find((c) => c.class_id === classId)?.all_time ?? 0) : null,
    classPointsFailed: !!pointsError,
    achievementAnswered,
    achievementError: !!achievementError,
    achievementRetrying: achievementFetching,
    onRetryAchievement: () => {
      void refetchAchievement();
    },
  };

  // The shelf is drawn once the points and badge reads answered and the streak read is over (answered or failed: a
  // failed streak read leaves only the three streak badges unchecked, round 5, R4 finding 9).
  const shelfReady = pointsAnswered && achievementAnswered && !streakLoading;
  // The badge the card draws (round 5, R4 finding 3): the chosen one, only once the shelf is drawn and only if this
  // child earned it by the shelf's own rule (the choice is kept per device, not per child). With the streak unread, a
  // streak badge is not drawn (-1 days earns none).
  const cardBadge = shelfReady
    ? cardBadgeFor(featuredBadgeId, {
        totalXp: totalPoints || 0,
        homeworkCompleted: achievementData?.homeworkCompleted || 0,
        perfectAttendanceWeeks: achievementData?.perfectWeeks || 0,
        longestStreak: streakReady ? streakData.longestStreak : -1,
        classesAttended: achievementData?.classesAttended || 0,
      })
    : null;

  // The badge shelf's one retry: whichever of its three reads failed (all when all did).
  const retryBadges = () => {
    if (pointsError) void refetchPoints();
    if (achievementError) void refetchAchievement();
    if (streakFailed) void refetchStreak();
  };

  /** The points read for the Achievements tab: a skeleton while it is not answered, a failure with Retry, never 0. */
  const pointsFailed = (
    <ErrorState
      title={<Bi k="progress.error" />}
      onRetry={() => {
        void refetchPoints();
      }}
      retrying={pointsFetching}
      retryLabel={studentCopy["next.retry"].en}
      retryingLabel={studentCopy["next.retrying"].en}
    />
  );

  return (
    <Layout title="Dashboard">
      {/* "Ivory" design system scope (docs/DESIGN_SYSTEM.md). */}
      <div
        data-hec-theme="ivory"
        className="relative"
      >
      <MovingUpGate />

      {/* The paper: one calm, solid page colour behind the whole screen (no glow, no starfield). */}
      <div className="pointer-events-none fixed inset-0 z-0 bg-hec-paper" aria-hidden />

      <div className="relative z-10">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          {/* Dashboard Tab: the band's home, in its own Page frame */}
          <TabsContent value="dashboard" className="mt-0">
            <BandHome
              data={home}
              monitorClassNames={(monitorClasses ?? []).map((c) => c.className)}
              sheetOpen={showEditProfile}
            />
          </TabsContent>

          {/* Achievements Tab: the medallions, then the profile card beside the way XP is earned */}
          <TabsContent value="achievements" className="mt-0">
            <TabPage tab="achievements" studentId={studentId} variant="workspace" className={HOME_PAGE_FIT}>
              <MeLinksGate tab={activeTab} />
              <div className="space-y-3">
                {/* The medallions read the points AND the badges' own read: "not earned" only after both answered;
                    loading = medallion placeholders; failed = the reason with Retry; the h1 stays in every state
                    (round 3, R2 findings 4 and 10). Round 4 (R3 finding 2): and the streak read, which decides three
                    badges ("Getting Started", "Week Warrior", "Consistency King"). */}
                {/* Round 5 (R4 finding 9): a failed streak read no longer hides the whole shelf; the three streak
                    badges read "could not check" with their own Retry (streakFailed below). */}
                <BadgeShelf
                  headingAs="h1"
                  ready={shelfReady}
                  failed={!!pointsError || !!achievementError}
                  retrying={pointsFetching || achievementFetching}
                  onRetry={retryBadges}
                  streakFailed={streakFailed}
                  streakRetrying={streakRetrying}
                  onRetryStreak={() => {
                    void refetchStreak();
                  }}
                  totalXp={totalPoints || 0}
                  homeworkCompleted={achievementData?.homeworkCompleted || 0}
                  perfectAttendanceWeeks={achievementData?.perfectWeeks || 0}
                  currentStreak={streakData.currentStreak}
                  longestStreak={streakData.longestStreak}
                  classesAttended={achievementData?.classesAttended || 0}
                  featuredBadgeId={featuredBadgeId ?? undefined}
                  onFeatureBadge={onFeatureBadge}
                />
                {/* the tip is about earned badges: shown once the shelf is real */}
                {shelfReady && (
                  <p className="text-hec-small text-hec-ink-soft">
                    <Bi k="badges.featureHelp" />
                  </p>
                )}
              </div>

              {/* What left the home (UX audit, owner, 12 Dec 2026): the week, the challenges, the level journey and the
                  class, by band (none for early, whose home keeps its three doors) */}
              <MeMore data={home} />

              <Split
                phoneOrder="main-first"
                ratio="7-5"
                main={
                  <Section title={<Bi k="profile.card" />}>
                    {/* The card prints a level and XP: only the server's. Loading = its shape; failed = say so with
                        Retry; answered with no level row = the plain "after your first points" line. Never Level 1 / 0 XP
                        made up (R1 finding 8). */}
                    {levelReady ? (
                      <ProfileShareCard
                        name={studentProfile.full_name}
                        avatarUrl={studentProfile.avatar_url}
                        level={levelInfo.level}
                        totalXp={totalPoints || 0}
                        currentStreak={streakReady ? streakData.currentStreak : null}
                        streakFailed={streakFailed}
                        statusMessage={(studentProfile as any).status_message}
                        badge={cardBadge}
                      />
                    ) : pointsError ? (
                      pointsFailed
                    ) : pointsAnswered ? (
                      <EmptyState compact title={<Bi k="progress.none" />} body="" />
                    ) : (
                      <SkeletonCard figure lines={3} label={studentCopy["progress.loading"].en} className="min-h-[14rem]" />
                    )}
                  </Section>
                }
                aside={
                  // Round 5 (R4 finding 15): in the same Section frame as the card beside it, so both columns start
                  // on one hairline and the guide's top meets the card's heading row (it sat 32 px off it).
                  <Section aria-label="How to earn XP">
                    <Surface padding="md">
                      <HowToEarnXP />
                    </Surface>
                  </Section>
                }
              />
            </TabPage>
          </TabsContent>

          {/* Exam Reports Tab */}
          <TabsContent value="reports" className="mt-0">
            <TabPage tab="reports" studentId={studentId} variant="workspace" className={HOME_PAGE_FIT}>
              <MeLinksGate tab={activeTab} />
              <section className={cn(CARD, "space-y-4")}>
                <div className="mb-2 flex items-start gap-3">
                  <FileText className="mt-1.5 h-5 w-5 shrink-0 text-hec-ink-soft" aria-hidden />
                  <div className="min-w-0">
                    <h1 className={CARD_TITLE}>
                      {role === "family" ? <FamilyBi k="childPage.examReports.title" viClassName="font-sans" /> : "My Exam Reports"}
                    </h1>
                    <p className="text-hec-small text-hec-ink-soft">
                      {role === "family"
                        ? <FamilyBi k="childPage.examReports.sub" />
                        : "Reports posted by your teachers, to read online or download as PDF."}
                    </p>
                  </div>
                </div>
                <StudentExamReportsTab studentId={studentId} />
              </section>
            </TabPage>
          </TabsContent>

          {/* For grown-ups: tuition, the wallet and every other destination (the three younger bands keep money here) */}
          <TabsContent value="grownups" className="mt-0">
            <TabPage tab="grownups" studentId={studentId} variant="reading" className={HOME_PAGE_FIT}>
              <GrownUps studentId={studentId} />
            </TabPage>
          </TabsContent>

          {/* My Classes / Schedule Tab */}
          <TabsContent value="schedule" className="mt-0">
            <TabPage tab="schedule" studentId={studentId} variant="workspace" className={HOME_PAGE_FIT}>
              <MeLinksGate tab={activeTab} />
              {/* C2 STU (R5 m9): no box around the calendar's own surfaces and no hard-coded English heading: the
                  calendar draws the tab's PageHeader ("My classes", Vietnamese beneath for the bands that read it). */}
              <StudentScheduleCalendar studentId={studentId} withHeader />
              {/* Calendar sync (owner, 11 Dec 2026): the family's lessons and homework dates in the phone's own calendar. */}
              <div className="mt-6"><CalendarSync family /></div>
            </TabPage>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Profile Dialog: portalled under <body>, so it carries the scope itself. */}
      <Dialog open={showEditProfile} onOpenChange={setShowEditProfile}>
        <DialogContent
          data-hec-theme="ivory"
          className="max-h-[85dvh] max-w-4xl overflow-y-auto rounded-hec-lg border border-hec-line bg-hec-raised text-hec-ink shadow-hec-3"
        >
          <DialogHeader>
            <DialogTitle className={CARD_TITLE}>
              <Bi k="profile.edit" />
            </DialogTitle>
          </DialogHeader>
          <div>
            <StudentProfileEdit studentId={studentId} />
          </div>
          <LookChoice />
        </DialogContent>
      </Dialog>
      </div>
    </Layout>
  );
}
