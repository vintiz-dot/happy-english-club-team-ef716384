import { Link, useLocation, useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { nowBangkok } from "@/lib/date";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  SkeletonCard,
  SkeletonText,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { BackLink } from "@/components/admin/profile/ProfileHeader";
import ClassCalendar from "@/components/admin/class/ClassCalendarEnhanced";
import ClassEnrollments from "@/components/admin/class/ClassEnrollments";
import ClassHomework from "@/components/admin/class/ClassHomework";
import ClassSettings from "@/components/admin/class/ClassSettings";
import { ClassBoardSettings } from "@/components/leaderboard/ClassBoardSettings";
import RecurringSessionsManager from "@/components/admin/class/RecurringSessionsManager";
import { ClassLeaderboardShared } from "@/components/shared/ClassLeaderboardShared";
import { ManualPointsDialog } from "@/components/shared/ManualPointsDialog";
import { ClassMonitorCard } from "@/components/admin/class/ClassMonitorCard";
import { ClassAdminActions } from "@/components/admin/class/ClassAdminActions";
import { parseWeeklySlots, type WeeklySlot } from "@/lib/classSchedule";
import { useTabParam } from "@/components/admin/profile/profileKit";
import { backState, classesDirectoryHref, readReturnTo, returnState } from "@/components/admin/class/returnPath";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Mon 17:30-19:00, Wed 17:30-19:00" from the class's own weekly slots (nothing is computed). */
function describeSlots(slots: WeeklySlot[]): string | null {
  if (slots.length === 0) return null;
  const sorted = [...slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  return sorted
    .map((s) => `${DAY_NAMES[s.dayOfWeek]} ${s.startTime.slice(0, 5)}-${s.endTime.slice(0, 5)}`)
    .join(", ");
}

const TAB_ITEMS = [
  { value: "calendar", label: "Calendar" },
  // "Enrolments", as the shell's breadcrumb and the rest of the admin say it.
  { value: "enrollments", label: "Enrolments" },
  { value: "homework", label: "Homework" },
  { value: "leaderboard", label: "Leaderboard" },
  { value: "settings", label: "Settings" },
];
const TAB_IDS = TAB_ITEMS.map((t) => t.value);

const ClassDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // Ruling 8 (Aurelia ADM r2): the same `?tab=` values as before; an unknown
  // one falls back to the calendar and is taken out of the address; a change
  // keeps every other parameter and replaces the history entry.
  const [tab, setTab] = useTabParam(TAB_IDS, "calendar");

  const {
    data: classData,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["class", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  // How many children are enrolled TODAY, by the dated rule a month's lists use (AGENTS.md "Who is in a
  // month's lists"): the enrolment has started and has not ended. Its own small read; it used to borrow
  // another component's cache, which two readers fill with different rows and which ignores dates.
  // Round 3 (ruling M1a): it counts CHILDREN, not enrolment rows. Same table, same dated filter; the
  // student ids come back and a child with two rows covering today is counted once. Enrolment changes
  // on the Enrolments tab invalidate ["class-enrolled-today", id] so it refreshes.
  const todayHanoi = nowBangkok().format("YYYY-MM-DD");
  const { data: enrolledNow } = useQuery<number>({
    queryKey: ["class-enrolled-today", id, todayHanoi],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("student_id")
        .eq("class_id", id!)
        .lte("start_date", todayHanoi)
        .or(`end_date.is.null,end_date.gte.${todayHanoi}`);
      if (error) throw error;
      const children = new Set<string>();
      for (const row of (data ?? []) as Array<{ student_id: string | null }>) {
        if (row.student_id) children.add(row.student_id);
      }
      return children.size;
    },
  });

  const handleTabChange = (value: string) => setTab(value);

  // The way back (Aurelia C1): to the page a link here said it came from (history state `returnTo`),
  // else to the Classes list as it was last left in this tab (its search kept), else the plain list.
  const location = useLocation();
  const cameFrom = readReturnTo(location.state);
  const directory = classesDirectoryHref();
  // Sentence case, as the profiles' "Back to students" (C2: one recipe, one case).
  const back = cameFrom ?? { href: directory, label: "classes" };

  if (!id) return null;

  // The profiles' way-back recipe (one for the record pages, C2 R5 Minor): a quiet 44 px link with an arrow icon.
  // The page it goes back to gets its own way back again (C3: the way back stacks, as on the profiles).
  const backToClasses = <BackLink to={back.href} label={`Back to ${back.label}`} state={backState(cameFrom)} />;

  // PostgREST answers PGRST116 when .single() finds no row.
  const notFound = isError && (error as { code?: string } | null)?.code === "PGRST116";

  if (isLoading) {
    return (
      <Layout>
        <Page variant="workspace">
          <div className="space-y-6">
            <SkeletonText heading lines={2} label="Loading the class" />
            <SkeletonCard lines={3} label="Loading the class sections" />
          </div>
        </Page>
      </Layout>
    );
  }

  if (notFound || (!isError && !classData)) {
    return (
      <Layout>
        <Page variant="workspace">
          <EmptyState
            kind="none"
            title="This class was not found"
            body="It may have been deleted, or the link is not right."
            action={backToClasses}
          />
        </Page>
      </Layout>
    );
  }

  if (isError || !classData) {
    return (
      <Layout>
        <Page variant="workspace">
          <ErrorState
            title="The class could not be loaded"
            body="Nothing was changed. Try again, or go back to the list of classes."
            onRetry={() => {
              refetch();
            }}
            retrying={isFetching}
          />
          <div>{backToClasses}</div>
        </Page>
      </Layout>
    );
  }

  const slotsText = describeSlots(parseWeeklySlots(classData.schedule_template));
  // This page as it is now (tab, month, view), for the pages it opens to come back to.
  const here = `${location.pathname}${location.search}`;

  return (
    <Layout title={classData.name}>
      {/* Room at the end for the floating tools button on a phone, as on the profiles (C3, R6 Minor). */}
      <Page variant="workspace" className="pb-24 sm:pb-16">
        {/* One breadcrumb: the shell's top bar draws it for this route (src/lib/breadcrumbs.ts). The
            visible way back sits above the title: to the list as it was left (search kept), not to a
            fresh one (Aurelia C1). */}
        <div className="space-y-2">
          <div>{backToClasses}</div>
          <PageHeader
            title={classData.name}
            // C2 (R5 Major P1): the actions under the facts, so a long class name has the full measure.
            actionsPlacement="below"
            meta={
              <>
                {slotsText ? <span>{slotsText}</span> : null}
                {typeof enrolledNow === "number" ? (
                  <span>
                    {enrolledNow} {enrolledNow === 1 ? "child" : "children"} enrolled today
                  </span>
                ) : null}
                {classData.curriculum ? <span>{classData.curriculum}</span> : null}
                {classData.age_range ? <span>Ages {classData.age_range}</span> : null}
              </>
            }
            actions={
              <ClassAdminActions
                classId={classData.id}
                classLabel={classData.name}
                stretch={false}
                // Archiving or deleting leaves nothing to show here: back to the list as it was left.
                onDeleted={() => navigate(directory)}
                onArchived={() => navigate(directory)}
              />
            }
          />
        </div>

        <UnderlineTabs label="Class sections" items={TAB_ITEMS} value={tab} onValueChange={handleTabChange}>
          <UnderlineTabsContent value="calendar">
            <ClassCalendar classId={id} />
          </UnderlineTabsContent>
          <UnderlineTabsContent value="enrollments" className="space-y-8">
            {/* Two jobs, kept apart (brief s.1): this tab is the class's roster; Enrolment changes is the
                school-wide workflow. The way there carries the way back to this tab. */}
            <div className="flex flex-col gap-3 border-b border-hec-line pb-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-prose text-hec-small text-hec-ink-soft">
                This tab is who is in <span className="font-medium text-hec-ink">{classData.name}</span> now: enrol
                children here, or change one child's enrolment from their row. To enrol one child with an
                enrolment discount or on chosen days, or to see and end enrolments across every class, use
                Enrolment changes.
              </p>
              {/* With this page's own way back, so Enrolment changes can hand it back (C3). */}
              <Button asChild variant="outline" className="min-h-hec-target w-full shrink-0 sm:w-auto">
                <Link to="/classes" state={returnState(here, classData.name, cameFrom)}>
                  Open Enrolment changes
                </Link>
              </Button>
            </div>
            <ClassEnrollments classId={id} />
          </UnderlineTabsContent>
          <UnderlineTabsContent value="homework">
            <ClassHomework classId={id} />
          </UnderlineTabsContent>
          <UnderlineTabsContent value="leaderboard" className="space-y-4">
            {/* One board for the whole app. The admin-only copy that used
                to live here read straight from student_points, so a child
                who had never been awarded anything was simply absent from
                their own class ranking. */}
            <div className="flex justify-end">
              <ManualPointsDialog classId={id} isAdmin />
            </div>
            <ClassLeaderboardShared classId={id} canManagePoints />
          </UnderlineTabsContent>
          <UnderlineTabsContent value="settings">
            <div className="grid gap-8 md:grid-cols-3">
              <div className="space-y-8 md:col-span-2">
                <ClassBoardSettings classId={id} />
                <ClassSettings classId={id} />
                <RecurringSessionsManager classId={id} />
              </div>
              <div>
                <ClassMonitorCard classId={id} />
              </div>
            </div>
          </UnderlineTabsContent>
        </UnderlineTabs>
      </Page>
    </Layout>
  );
};

export default ClassDetail;
