/**
 * Admin home > The school's figures: one StatRow, each figure with its
 * period in words and a link to its list.
 *
 * The reads are unchanged. A figure whose read failed is "Unavailable", never
 * 0 (each count is judged on its own response). Counts move with CountTo from
 * the value shown last; the money figure is plain `Money`, never animated, and
 * comes from useFinanceSummary as before, with its "% collected of billed".
 */
import { useEffect, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dayjs } from "@/lib/date";
import { useFinanceSummary } from "@/hooks/useFinanceSummary";
import { ErrorState, Money, Stat, StatRow, type StatDirection } from "@/components/aurelia";
import { CountTo, DataReveal } from "@/components/fx";

/** Each figure is null when its own read failed. */
interface OverviewFigures {
  students: number | null;
  studentDelta: number | null;
  teachers: number | null;
  classes: number | null;
  upcomingSessions: number | null;
}

/** The school's counts. Shared with nothing else; the key is the one the realtime listeners invalidate. */
function useOverviewFigures() {
  return useQuery({
    queryKey: ["overview-stats-real"],
    queryFn: async (): Promise<OverviewFigures> => {
      const now = dayjs();
      const lastMonthStart = now.subtract(1, "month").startOf("month").format("YYYY-MM-DD");
      const lastMonthEnd = now.subtract(1, "month").endOf("month").format("YYYY-MM-DD");

      const [
        activeStudentsRes,
        lastMonthStudentsRes,
        teachersRes,
        classesRes,
        upcomingRes,
      ] = await Promise.all([
        supabase
          .from("enrollments")
          .select("student_id")
          .or(`end_date.is.null,end_date.gte.${now.format("YYYY-MM-DD")}`),
        supabase
          .from("enrollments")
          .select("student_id")
          .lte("start_date", lastMonthEnd)
          .or(`end_date.is.null,end_date.gte.${lastMonthStart}`),
        supabase.from("teachers").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("classes").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase
          .from("sessions")
          .select("id", { count: "exact", head: true })
          .eq("status", "Scheduled")
          .gte("date", now.format("YYYY-MM-DD")),
      ]);

      const activeStudents = activeStudentsRes.error
        ? null
        : new Set(activeStudentsRes.data?.map((e) => e.student_id) || []).size;
      const lastMonthStudents = lastMonthStudentsRes.error
        ? null
        : new Set(lastMonthStudentsRes.data?.map((e) => e.student_id) || []).size;

      // The comparison exists only when both months were read and last month had children.
      const studentDelta =
        activeStudents !== null && lastMonthStudents !== null && lastMonthStudents > 0
          ? Math.round(((activeStudents - lastMonthStudents) / lastMonthStudents) * 100)
          : null;

      return {
        students: activeStudents,
        studentDelta,
        teachers: teachersRes.error ? null : teachersRes.count || 0,
        classes: classesRes.error ? null : classesRes.count || 0,
        upcomingSessions: upcomingRes.error ? null : upcomingRes.count || 0,
      };
    },
  });
}

function Unavailable({ children = "Unavailable" }: { children?: string }) {
  return <span className="text-hec-body font-medium text-hec-ink-soft">{children}</span>;
}

/** A count that moves from the value shown last (never from 0 on a first visit), or "Unavailable". */
function CountValue({ id, value }: { id: string; value: number | null }) {
  if (value === null) return <Unavailable />;
  return <CountTo id={id} kind="count" value={value} />;
}

function studentComparison(delta: number | null): { text?: string; direction?: StatDirection } {
  if (delta === null) return {};
  if (delta > 0) return { text: `Up ${delta}% on last month`, direction: "up" };
  if (delta < 0) return { text: `Down ${Math.abs(delta)}% on last month`, direction: "down" };
  return { text: "Same as last month", direction: "same" };
}

export function OverviewStats() {
  const queryClient = useQueryClient();
  const currentMonth = dayjs().format("YYYY-MM");
  const monthName = dayjs().format("MMMM");
  const finance = useFinanceSummary(currentMonth);
  useEffect(() => {
    const channels = ["students", "enrollments", "sessions", "teachers"].map((table) =>
      supabase
        .channel(`overview-${table}-changes`)
        .on("postgres_changes", { event: "*", schema: "public", table }, () => {
          queryClient.invalidateQueries({ queryKey: ["overview-stats-real"] });
        })
        .subscribe()
    );
    return () => { channels.forEach((c) => supabase.removeChannel(c)); };
  }, [queryClient]);

  const { data: stats, isLoading, isError, isFetching, refetch } = useOverviewFigures();

  if (isLoading) {
    return (
      <div role="status" aria-live="polite" className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
        <span className="sr-only">Loading the school's figures</span>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} aria-hidden="true" className="space-y-3 border-t border-hec-line pt-4">
            <span className="hec-skeleton block h-4 w-24 rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-9 w-20 rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-3 w-28 rounded-hec-sm bg-hec-sunken" />
          </div>
        ))}
      </div>
    );
  }

  if (isError || !stats) {
    return (
      <ErrorState
        title="The school's figures could not be loaded"
        body="Students, teachers, classes and lessons were not counted. Nothing was changed."
        onRetry={() => { void refetch(); }}
        retrying={isFetching}
      />
    );
  }

  const comparison = studentComparison(stats.studentDelta);
  const summary = finance.data;
  const nothingBilled = !!summary && (summary.totalTuition || 0) === 0 && (summary.totalCollected || 0) === 0;

  let revenueValue: ReactNode;
  let revenueHint: ReactNode = undefined;
  if (finance.isLoading) {
    revenueValue = <Unavailable>Loading…</Unavailable>;
  } else if (finance.isError || !summary) {
    revenueValue = <Unavailable />;
    revenueHint = `${monthName}'s bills could not be read.`;
  } else if (nothingBilled) {
    revenueValue = <Unavailable>Nothing billed yet</Unavailable>;
    revenueHint = `No bills saved for ${monthName}, or they could not be read.`;
  } else {
    revenueValue = <Money amount={summary.totalCollected} />;
    revenueHint = (
      <>
        <span className="tabular-nums">{summary.collectionRate}%</span> collected of{" "}
        <Money amount={summary.totalTuition} /> billed
      </>
    );
  }

  return (
    <DataReveal id="admin-home-figures">
      <StatRow columns={3} phoneColumns={2}>
        <Stat
          label="Active students"
          value={<CountValue id="admin-home-students" value={stats.students} />}
          period="Enrolled now"
          comparison={comparison.text}
          direction={comparison.direction}
          action={{ label: "See students", to: "/students" }}
        />
        <Stat
          label="Active teachers"
          value={<CountValue id="admin-home-teachers" value={stats.teachers} />}
          period="Teaching staff now"
          action={{ label: "See teachers", to: "/teachers" }}
        />
        <Stat
          label="Active classes"
          value={<CountValue id="admin-home-classes" value={stats.classes} />}
          period="Running now"
          action={{ label: "See classes", to: "/admin?tab=classes" }}
        />
        <Stat
          label="Lessons scheduled"
          value={<CountValue id="admin-home-upcoming" value={stats.upcomingSessions} />}
          period="From today on"
          action={{ label: "Open the schedule", to: "/schedule" }}
        />
        <Stat
          className="col-span-2 sm:col-span-1"
          label="Collected"
          value={revenueValue}
          period={`This month, ${monthName}`}
          hint={revenueHint}
          action={{ label: "Open Finance", to: "/admin?tab=finance" }}
        />
      </StatRow>
    </DataReveal>
  );
}
