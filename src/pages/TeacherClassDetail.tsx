import { useState, useEffect, useLayoutEffect } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import GlobalCalendar from "@/components/schedule/GlobalCalendar";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ClipboardCheck, Mail, Trophy } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  Section,
  SkeletonRows,
  TextLink,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { BulkReportExport } from "@/components/reports/BulkReportExport";
import { CefrDraftsCard } from "@/components/cefr/CefrDraftsCard";
import { ClassLeaderboardShared } from "@/components/shared/ClassLeaderboardShared";
import { ManualPointsDialog } from "@/components/shared/ManualPointsDialog";
import { ClassLessonsBlock } from "@/components/teacher/ClassLessonsBlock";
import { SetMonitorControl } from "@/components/teacher/SetMonitorControl";
import { StudentNicknames, useRosterNicknames } from "@/components/teacher/StudentNicknames";
import { ClassEconomySettings } from "@/components/teacher/ClassEconomySettings";
import { ClassBoardSettings } from "@/components/leaderboard/ClassBoardSettings";
import { LiveEngagementHUD } from "@/components/teacher/LiveEngagementHUD";
import { coverWindow, isRosteredFor } from "@/lib/teacherAccess";
import { toast } from "sonner";
import { carry } from "@/components/fx/Carry";
import { dayjs, todayKey } from "@/lib/date";
import { gotNoAnswer, waitSignal } from "@/lib/classroomOutboxLive";
import { keepDeviceCopy, readDeviceCopy } from "@/lib/deviceCopy";
import { useTodayLessons } from "@/hooks/useTodayLessons";
import { pickFocus } from "@/components/teacher/day/lessonState";
import { registerHref } from "@/components/teacher/day/LessonActions";

/** The tab ids, as they appear in `?tab=`. Other pages (the dashboard's class rows) may link to any of them. */
export const CLASS_TAB_IDS = ["calendar", "roster", "leaderboard", "materials", "settings"] as const;
type ClassTabId = (typeof CLASS_TAB_IDS)[number];
const isClassTab = (v: string | null): v is ClassTabId => !!v && (CLASS_TAB_IDS as readonly string[]).includes(v);

/** The width of the tab strip's right-edge fade on a phone (2rem, the mask in listClassName below). */
const TAB_FADE_PX = 32;

/** A read inside the access check failed: the page cannot tell whether this teacher has access. */
class AccessCheckFailed extends Error {
  /** The read got no answer at all (a frozen server), not a refusal: the device's copy may stand in (below). */
  noAnswer = false;
}

function accessCheckFailed(e: { message: string }): AccessCheckFailed {
  const err = new AccessCheckFailed(e.message);
  err.noAnswer = gotNoAnswer(e);
  return err;
}

export default function TeacherClassDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: ClassTabId = isClassTab(tabParam) ? tabParam : "calendar";
  const setActiveTab = (next: string) => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        params.set("tab", next);
        return params;
      },
      { replace: true },
    );
  };
  const queryClient = useQueryClient();
  const { user, role } = useAuth();
  const [accessAsk, setAccessAsk] = useState<"idle" | "sending" | "sent">("idle");

  // The tab strip's right-edge fade says "more this way" only while there IS more (R2 N10): it lifts once
  // the strip is scrolled to its end or fits. Presentation only; reads the strip's own scroll position.
  const [tabsWrap, setTabsWrap] = useState<HTMLDivElement | null>(null);
  const [tabsMore, setTabsMore] = useState(true);
  useEffect(() => {
    const list = tabsWrap?.querySelector<HTMLElement>('[role="tablist"]');
    if (!list) return;
    const update = () => setTabsMore(list.scrollLeft + list.clientWidth < list.scrollWidth - 1);
    update();
    list.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      list.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [tabsWrap]);

  // The selected tab is brought clear of that fade, not only inside the strip's box (UnderlineTabs' own reveal runs
  // first, as a child's layout effect): at 390 "Materials" sat under the fade and read as the dimmest tab (R10 N9).
  // Phone only, where the fade is drawn; it moves the strip's own scroll, never focus or the page, and no animation.
  // R13 N4: and again whenever the strip or any tab changes size. The Roster count arrives after the tabs and widens
  // Roster, which pushed Materials back under the fade with nothing to run this step again; a font arriving or the
  // window narrowing did the same. A ResizeObserver on the list and every tab (as UnderlineTabs keeps its underline).
  useLayoutEffect(() => {
    const list = tabsWrap?.querySelector<HTMLElement>('[role="tablist"]');
    if (!list) return;
    const clearOfFade = () => {
      const tab = list.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
      if (!tab) return;
      if (typeof window.matchMedia === "function" && window.matchMedia("(min-width: 640px)").matches) return;
      const over = tab.getBoundingClientRect().right - (list.getBoundingClientRect().right - TAB_FADE_PX);
      const left = list.scrollWidth - list.clientWidth - list.scrollLeft;
      if (over > 0 && left > 0) list.scrollLeft += Math.min(over, left);
    };
    clearOfFade();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", clearOfFade);
      return () => window.removeEventListener("resize", clearOfFade);
    }
    const observer = new ResizeObserver(clearOfFade);
    observer.observe(list);
    list.querySelectorAll<HTMLElement>('[role="tab"]').forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, [tabsWrap, activeTab]);

  // "Contact Admin": one notification in every admin's bell, worded by the
  // server (request_class_access, 20261122140000).
  const contactAdmin = async () => {
    if (!id || accessAsk !== "idle") return;
    setAccessAsk("sending");
    const { data, error } = await (supabase.rpc as any)("request_class_access", { p_class_id: id });
    if (error) {
      setAccessAsk("idle");
      const missing = error.code === "PGRST202" || error.code === "42883";
      toast.error(missing
        ? "Access requests are not switched on yet. Please ask the office directly."
        : `Could not send the request: ${error.message}`);
      return;
    }
    setAccessAsk("sent");
    toast.success(data?.status === "already_sent"
      ? "You already asked for this class today. An administrator will look at it."
      : "Request sent. An administrator will check your access to this class.");
  };

  // Real-time subscription for enrollment changes
  useEffect(() => {
    const channel = supabase
      .channel(`teacher-class-enrollments-${id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'enrollments',
          filter: `class_id=eq.${id}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["teacher-class-roster", id] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, queryClient]);

  const {
    data: classData,
    isLoading: classLoading,
    isError: classFailed,
    error: classError,
    refetch: refetchClass,
    isFetching: classFetching,
  } = useQuery({
    queryKey: ["teacher-class", id, user?.id],
    enabled: !!user,
    // 9 Dec 2026, "Classroom works offline": today's answer is kept on this device, and a reload while the server
    // gives no answer at all (a frozen server, not a refusal) opens the class from that copy, so the live strip
    // and its popover still work; their taps are kept on this device until the server answers.
    queryFn: async () => {
      if (!user) return null;
      const copyName = `class-page:${id}`;
      try {
        const read = await readClassPage();
        keepDeviceCopy(copyName, user.id, todayKey(), read);
        return read;
      } catch (e) {
        const noAnswer = e instanceof AccessCheckFailed ? e.noAnswer : gotNoAnswer(e);
        const copy = noAnswer ? readDeviceCopy<{ id: string; name: string } | null>(copyName, user.id, todayKey()) : null;
        if (!copy || !copy.data) throw e;
        return copy.data;
      }
    },
  });

  async function readClassPage(): Promise<{ id: string; name: string } | null> {
      if (!user) return null;
      // Each read waits at most 10 s (a frozen server otherwise holds the page on "Loading" for minutes).
      const sig = waitSignal(10_000);

      // Try teacher first
      const { data: teacher, error: teacherError } = await supabase
        .from("teachers")
        .select("id")
        .eq("user_id", user.id)
        .abortSignal(sig)
        .maybeSingle();
      // Every access-check read throws on failure (R2 ruling M4): a failed read is
      // "we could not check", never "no access".
      if (teacherError) throw accessCheckFailed(teacherError);

      let hasAccess = false;
      const window = coverWindow();

      if (teacher) {
        // On the roster: permanent, and true even before any session exists.
        const { data: cls, error: clsError } = await supabase
          .from("classes")
          .select("default_teacher_id, schedule_template")
          .eq("id", id!)
          .abortSignal(sig)
        .maybeSingle();
        if (clsError) throw accessCheckFailed(clsError);
        hasAccess = !!cls && isRosteredFor(cls, teacher.id);

        if (!hasAccess) {
          // Otherwise covering it, which lapses. Previously this asked only
          // "any session ever", so one cover lesson opened this console - the
          // full class monitor, attendance and point awards - permanently.
          const { data: sessions, error: sessionsError } = await supabase
            .from("sessions")
            .select("id")
            .eq("class_id", id)
            .eq("teacher_id", teacher.id)
            .neq("status", "Canceled")
            .gte("date", window.from)
            .lte("date", window.to)
            .limit(1)
            .abortSignal(sig);
          if (sessionsError) throw accessCheckFailed(sessionsError);
          hasAccess = !!(sessions && sessions.length > 0);
        }
      } else {
        // Try TA
        const { data: ta, error: taError } = await supabase
          .from("teaching_assistants")
          .select("id")
          .eq("user_id", user.id)
          .abortSignal(sig)
        .maybeSingle();
        if (taError) throw accessCheckFailed(taError);

        if (ta) {
          // Same window as the teacher branch and as is_teacher_of_class.
          const { data: sp, error: spError } = await supabase
            .from("session_participants")
            .select("id, sessions!inner(class_id, date, status)")
            .eq("teaching_assistant_id", ta.id)
            .eq("participant_type", "teaching_assistant")
            .eq("sessions.class_id", id!)
            .neq("sessions.status", "Canceled")
            .gte("sessions.date", window.from)
            .lte("sessions.date", window.to)
            .limit(1)
            .abortSignal(sig);
          if (spError) throw accessCheckFailed(spError);
          hasAccess = !!(sp && sp.length > 0);
        }
      }

      if (!hasAccess) return null;

      const { data: classInfo, error } = await supabase
        .from("classes")
        .select("id, name")
        .eq("id", id)
        .abortSignal(sig)
        .single();

      if (error) throw error;
      return classInfo;
  }


  const { data: roster = [], isLoading: rosterLoading, isError: rosterFailed, refetch: refetchRoster, isFetching: rosterFetching } = useQuery({
    queryKey: ["teacher-class-roster", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(`
          student_id,
          students!inner(id, full_name, is_active)
        `)
        .eq("class_id", id)
        .is("end_date", null);

      if (error) throw error;

      return (data || [])
        .map((e: any) => e.students)
        .filter((s: any) => s.is_active);
    },
    enabled: !!classData,
  });

  // Class nicknames on the roster (owner, 9 Dec 2026): extra names the app recognises; the official name stays.
  const nicknames = useRosterNicknames(id ?? "", roster.map((s: any) => s.id));

  // This class's lesson of today, for "Open attendance" (C2 TCH, R5 Major 3): the teacher's day read, the same
  // hook and cache entry the home and the attendance page use (usually already read, so no new request). The
  // one lesson the day is about, as the home picks it (in progress, else still to mark, else next, else the
  // last held), and only while its register can be opened (registerWindow's rule): the attendance page then opens
  // that register (`?session=`, the name it reads). Otherwise (none, not open yet, closed, or a failed read): the
  // plain attendance page, as before.
  const today = useTodayLessons();
  const todaysFocus = pickFocus((today.data ?? []).filter((l) => l.class_id === id), dayjs());
  const attendanceTo = todaysFocus && todaysFocus.state.registerOpen ? registerHref(todaysFocus.lesson.id) : "/teacher/attendance";
  // The class this page is about, in the parameter the other pages read (`?class=`, readPageContext).
  const classParam = id ? encodeURIComponent(id) : "";
  // The Materials tab's links, in three lists named as the menu names their pages (Teaching materials, Assignments
  // with Class notes, Student work; R10 N8). R6 Minor 9 added Smart upload and the Vocabulary audit, which read ?class=.
  const materialGroups: Array<{ id: string; title: string; links: Array<{ label: string; to: string }> }> = [
    {
      id: "teach",
      title: "Teaching materials",
      links: [
        { label: "Lesson decks", to: `/teacher/books?view=decks&class=${classParam}` },
        { label: "Class book", to: `/teacher/books?view=book&class=${classParam}` },
        { label: "Resources", to: `/teacher/resources?class=${classParam}` },
        { label: "Language support", to: "/teacher/language-support" },
      ],
    },
    {
      id: "homework",
      title: "Homework and notes",
      links: [
        { label: "Assignments", to: `/teacher/assignments?tab=grade&class=${classParam}` },
        { label: "Journal", to: `/teacher/journal?class=${classParam}` },
      ],
    },
    {
      id: "work",
      title: "Student work",
      links: [
        { label: "Smart upload", to: `/teacher/smart-upload?class=${classParam}` },
        { label: "Vocabulary audit", to: `/teacher/vocabulary-audit?class=${classParam}` },
      ],
    },
  ];

  // While the class loads, the dashboard has already told us its name (its "My Classes" read is in the cache; nothing
  // is requested): the title is on screen from the first frame, which is what lets a Carry from the dashboard card land.
  const cachedName = (() => {
    for (const [, rows] of queryClient.getQueriesData<any[]>({ queryKey: ["teacher-active-classes"] })) {
      const hit = Array.isArray(rows) ? rows.find((c) => c?.id === id) : null;
      if (hit?.name) return hit.name as string;
    }
    return null;
  })();

  if (classLoading) {
    return (
      <Layout title="Class">
        <Page variant="workspace" enter={false}>
          {/* The dashboard already told us the name: it is on screen from the first frame, which lets the Carry land. */}
          <PageHeader
            title={
              cachedName ? (
                <span className="block" style={{ viewTransitionName: carry(`class-${id}`) }}>{cachedName}</span>
              ) : (
                "Class"
              )
            }
          />
          <SkeletonRows rows={5} label="Loading class" />
        </Page>
      </Layout>
    );
  }

  if (classFailed) {
    // A failed access check is said as such, with Retry only: no "No access", no "Contact admin" (R2 ruling M4).
    const accessUnknown = classError instanceof AccessCheckFailed;
    return (
      <Layout title="Class">
        <Page variant="workspace" enter={false}>
          <PageHeader title={cachedName ?? "Class"} />
          <ErrorState
            title={accessUnknown ? "We could not check your access to this class" : "The class could not be loaded"}
            body="Nothing was changed. Check your connection and try again."
            onRetry={() => { void refetchClass(); }}
            retrying={classFetching}
          />
        </Page>
      </Layout>
    );
  }

  if (!classData) {
    return (
      <Layout title="No access">
        <Page variant="reading" enter={false}>
          <EmptyState
            kind="forbidden"
            title="No access to this class"
            body="You are not assigned to teach this class. If you think this is a mistake, ask the office to check."
            action={
              <div className="flex flex-wrap justify-center gap-3">
                <Button asChild variant="outline" className="min-h-hec-target">
                  <Link to={role === "admin" ? "/admin?tab=classes" : "/teacher/dashboard"}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to my classes
                  </Link>
                </Button>
                {/* Only after the access reads succeeded and found none (R2 ruling M4). */}
                <Button variant="outline" className="min-h-hec-target" onClick={contactAdmin} disabled={accessAsk !== "idle"}>
                  <Mail className="h-4 w-4 mr-2" />
                  {accessAsk === "sending" ? "Sending..." : accessAsk === "sent" ? "Request sent" : "Ask the office for access"}
                </Button>
              </div>
            }
          />
        </Page>
      </Layout>
    );
  }

  return (
    <Layout title={classData.name}>
      {/* No entrance (here and in the loading, failed and no-access states): a teacher opens a class page many
          times a day, and the teacher budget is 200 ms (R5 Minor 7). */}
      <Page variant="workspace" enter={false}>
        {/* The class name as the page's title (one per screen, never cut off, it wraps). It carries the name from the
            dashboard's class card: the same view-transition name as the card's title (Carry, brief B6). */}
        <PageHeader
          title={<span className="block" style={{ viewTransitionName: carry(`class-${id}`) }}>{classData.name}</span>}
          meta={
            rosterLoading ? undefined : rosterFailed ? (
              <span>Number of children unavailable</span>
            ) : (
              <span className="tabular-nums">
                {roster.length} {roster.length === 1 ? "child" : "children"} enrolled
              </span>
            )
          }
          actions={
            <>
              {/* The one primary action of a class page: giving points (the same dialog as before, moved up from the
                  Leaderboard tab so it is one tap from every tab). */}
              <ManualPointsDialog
                classId={id!}
                isAdmin={false}
                trigger={
                  <Button className="min-h-hec-target gap-2">
                    <Trophy className="h-4 w-4" aria-hidden="true" />
                    Give points
                  </Button>
                }
              />
              <Button asChild variant="outline" className="min-h-hec-target gap-2">
                {/* Today's register of this class when one is open (R5 Major 3), else the attendance page. */}
                <Link to={attendanceTo}>
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  Open attendance
                </Link>
              </Button>
            </>
          }
        />

        {/* Real-time engagement telemetry — always visible during class */}
        <LiveEngagementHUD classId={id!} />

        <div ref={setTabsWrap} className="min-w-0">
        <UnderlineTabs
          label="Class views"
          value={activeTab}
          onValueChange={setActiveTab}
          // On a phone the strip scrolls: the right edge fades so the cut-off tab reads as "more this way" (R1 m7),
          // and only while there is more (R2 N10). A fixed 2rem fade (TAB_FADE_PX), not the last fifth of the strip,
          // so the selected tab can be scrolled clear of it (R10 N9).
          listClassName={tabsMore ? "[mask-image:linear-gradient(to_right,black_calc(100%_-_2rem),transparent)] sm:[mask-image:none]" : undefined}
          items={[
            { value: "calendar", label: "Calendar" },
            { value: "roster", label: "Roster", count: rosterLoading || rosterFailed ? undefined : roster.length },
            {
              value: "leaderboard",
              // Shorter below sm, so more of the strip fits at 375 px.
              label: (
                <>
                  <span className="sm:hidden">Board</span>
                  <span className="hidden sm:inline">Leaderboard</span>
                </>
              ),
            },
            { value: "materials", label: "Materials" },
            { value: "settings", label: "Settings" },
          ]}
        >
          <UnderlineTabsContent value="calendar">
            {/* The shared calendar carries its own prev/next/Today and view
                switcher. It also fetches the dates on screen rather than a fixed
                month, and adds per-class colours and the duration-mismatch flag. */}
            {/* C3 (teacher R6 Major 3): one class, so no Class or Teacher filter and no length chip; the register
                chip is the header's "Open attendance" already; the rest folds behind "Filters". The grid opens at
                today's lesson, else the class's next one this week, on the first screen. */}
            {/* C4 (R7 Major 3): the next lessons with their times, as rows, first on the screen at 1280 and 390; the
                week grid's narrow blocks drop the time to fit, so the time is said here. */}
            <ClassLessonsBlock classId={id!} />
            <GlobalCalendar role="teacher" classId={id!} singleClass showRegisterChip={false} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="roster" className="space-y-8">
            <Section title="Children in this class" description="Everyone currently enrolled. Add the nicknames children answer to in class: the app recognises them, and feedback and reports still use the official name." divided={false}>
              <div className="space-y-6">
                <SetMonitorControl classId={id!} roster={roster} />
                {rosterLoading ? (
                  <SkeletonRows rows={4} avatar label="Loading the roster" />
                ) : rosterFailed ? (
                  <ErrorState
                    title="The roster could not be loaded"
                    body="Nothing was changed."
                    onRetry={() => { void refetchRoster(); }}
                    retrying={rosterFetching}
                  />
                ) : roster.length === 0 ? (
                  <EmptyState kind="none" compact title="No children enrolled" body="Children appear here once they are enrolled in this class." />
                ) : (
                  <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {roster.map((student: any) => (
                      <li key={student.id} className="min-w-0 whitespace-normal break-words hyphens-none rounded-hec-md border border-hec-line bg-hec-surface px-3 py-3 text-hec-body text-hec-ink">
                        {student.full_name}
                        <StudentNicknames
                          classId={id!}
                          studentId={student.id}
                          officialName={student.full_name}
                          nicknames={nicknames.data?.get(student.id) ?? []}
                          unavailable={nicknames.isError || nicknames.isLoading}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Section>

            {/* Class is fixed here, so the picker is hidden and the roster
                loads straight away. */}
            <BulkReportExport classId={id!} />
            {/* The reports' CEFR levels (and level checks) wait here for the
                teacher; nothing reaches a family before approval. */}
            <CefrDraftsCard classId={id!} />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="leaderboard">
            <ClassLeaderboardShared classId={id!} canManagePoints />
          </UnderlineTabsContent>

          <UnderlineTabsContent value="materials" className="space-y-6">
            {/* A hub of links, not an empty page (R10 N8: it wore the empty state's inbox, named the seven pages in a
                sentence and then listed them again in three unnamed centred rows). Now one clause, then three named
                lists, left-aligned like the rest of the class page, under the menu's own section names. Every link
                but Language support opens its page on THIS class (`?class=`, the parameter those pages read; R5 Major
                3); that page reads no class, so the clause says so (R9 N2). */}
            <p className="text-pretty text-hec-body text-hec-ink-soft">
              Each opens on this class, except Language support, where you choose the class.
            </p>
            <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-3">
              {materialGroups.map((group) => (
                <section key={group.id} aria-labelledby={`materials-${group.id}`} className="min-w-0 space-y-1">
                  {/* h2: the tab panel sits under the page's h1 (the other tabs' sections are h2 too). */}
                  <h2 id={`materials-${group.id}`} className="font-sans text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                    {group.title}
                  </h2>
                  <ul>
                    {group.links.map((link) => (
                      <li key={link.label}>
                        <TextLink to={link.to} arrow>{link.label}</TextLink>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </UnderlineTabsContent>

          <UnderlineTabsContent value="settings" className="space-y-4">
            {/* Reachable only once the roster/cover access check above has
                passed, so a teacher never sees another class's settings. */}
            <ClassBoardSettings classId={id!} />
            <ClassEconomySettings classId={id!} />
          </UnderlineTabsContent>
        </UnderlineTabs>
        </div>
      </Page>
    </Layout>
  );
}
