import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { nowBangkok } from "@/lib/date";
import Layout from "@/components/Layout";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  SkeletonCard,
  SkeletonText,
  TextLink,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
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

  if (!id) return null;

  const backToClasses = (
    <TextLink to="/admin?tab=classes" arrow>
      Back to Classes
    </TextLink>
  );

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

  return (
    <Layout title={classData.name}>
      <Page variant="workspace">
        {/* One breadcrumb: the shell's top bar draws it for this route (src/lib/breadcrumbs.ts). */}
        <PageHeader
          title={classData.name}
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
              // Archiving or deleting leaves nothing to show here.
              onDeleted={() => navigate("/admin?tab=classes")}
              onArchived={() => navigate("/admin?tab=classes")}
            />
          }
        />

        <UnderlineTabs label="Class sections" items={TAB_ITEMS} value={tab} onValueChange={handleTabChange}>
          <UnderlineTabsContent value="calendar">
            <ClassCalendar classId={id} />
          </UnderlineTabsContent>
          <UnderlineTabsContent value="enrollments">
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
