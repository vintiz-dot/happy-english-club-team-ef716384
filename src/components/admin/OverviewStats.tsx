/**
 * Admin home > The school's figures: "Collected" on a band of its own, then
 * the four counts in one row of equal columns, each with its context in a few
 * words and a link to its list, the links on one baseline.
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
import { ErrorState, Money, Stat, StatRow, TextLink, type StatDirection } from "@/components/aurelia";
import { CountTo } from "@/components/fx";
import { cn } from "@/lib/utils";
import { useHanoiDayKey } from "@/components/admin/home/useHanoiDay";
import { readAllPages } from "@/components/admin/home/readAllPages";

/** Each figure is null when its own read failed. */
interface OverviewFigures {
  students: number | null;
  studentDelta: number | null;
  teachers: number | null;
  classes: number | null;
  upcomingSessions: number | null;
}

/**
 * The school's counts. Shared with nothing else; the key starts with the one the realtime listeners invalidate.
 *
 * Round 5 (R4-ADMIN-HOME, rulings A2 and A3): "today" is the Hanoi day the agenda uses (passed in, and in the key, so
 * "Lessons ahead from today on" moves at Hanoi midnight), and the open enrolments behind the Students count are read
 * in full, a page of 1000 at a time (readAllPages: same table, column and filter, ordered by id so the pages join; a
 * failed page makes the count "Unavailable", as a failed read did).
 */
function useOverviewFigures(day: string) {
  return useQuery({
    queryKey: ["overview-stats-real", day],
    queryFn: async (): Promise<OverviewFigures> => {
      // the Hanoi calendar day, "YYYY-MM-DD"; formatting it as a plain date names that day
      const now = dayjs(day);
      const lastMonthStart = now.subtract(1, "month").startOf("month").format("YYYY-MM-DD");
      const lastMonthEnd = now.subtract(1, "month").endOf("month").format("YYYY-MM-DD");

      const [
        activeStudentsRes,
        lastMonthStudentsRes,
        teachersRes,
        classesRes,
        upcomingRes,
      ] = await Promise.all([
        readAllPages<{ student_id: string }>((from, to) =>
          supabase
            .from("enrollments")
            .select("student_id")
            .or(`end_date.is.null,end_date.gte.${day}`)
            .order("id", { ascending: true })
            .range(from, to),
        ),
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
          .gte("date", day),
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

/**
 * The comparison says what it compares: children with a current or upcoming
 * enrolment now, against children enrolled on any day of last month. A
 * complete phrase that never wraps (short enough for the narrowest column),
 * or nothing at all when the data has no comparison.
 */
function studentComparison(delta: number | null, lastMonth: string): { text?: ReactNode; direction?: StatDirection } {
  if (delta === null) return {};
  let words: string;
  let direction: StatDirection;
  // At most "Down 12% on September" (21 characters): fits half a 375 px phone on one line.
  if (delta > 0) {
    words = `Up ${delta}% on ${lastMonth}`;
    direction = "up";
  } else if (delta < 0) {
    words = `Down ${Math.abs(delta)}% on ${lastMonth}`;
    direction = "down";
  } else {
    words = `Same as ${lastMonth}`;
    direction = "same";
  }
  return { text: <span className="whitespace-nowrap">{words}</span>, direction };
}

/*
 * Each count is a column of the same shape: label, figure, one short line of
 * context, then its link. The Stat fills its grid cell (grid items stretch)
 * and its last child, the link, is pushed to the bottom, so the four links
 * share one baseline however many lines the context above takes; the link's
 * words never wrap away from their arrow.
 *
 * The two smallest overrides that do it (the Stat primitive has no prop for
 * either yet; status file, Needs the lead: `actionAlign="bottom"` on Stat and
 * `nowrap` on TextLink would replace them).
 */
const COUNT_COLUMN = "h-full [&>:last-child]:mt-auto [&_a>span]:whitespace-nowrap";

/** A standalone TextLink whose words never wrap away from the arrow. */
const NOWRAP_LINK = "[&>span]:whitespace-nowrap";

/** Loading: the band, then four columns, shaped like what replaces them. Also the home's placeholder until this part is scrolled near. */
export function FiguresSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-8">
      <span className="sr-only">Loading the school's figures</span>
      <div aria-hidden="true" className="space-y-3 border-t border-hec-line pt-4">
        <span className="hec-skeleton block h-4 w-20 rounded-hec-sm bg-hec-sunken" />
        <span className="hec-skeleton block h-9 w-44 rounded-hec-sm bg-hec-sunken" />
        <span className="hec-skeleton block h-3 w-72 max-w-full rounded-hec-sm bg-hec-sunken" />
      </div>
      <div aria-hidden="true" className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-3 border-t border-hec-line pt-4">
            <span className="hec-skeleton block h-4 w-20 rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-9 w-12 rounded-hec-sm bg-hec-sunken" />
            <span className="hec-skeleton block h-3 w-28 max-w-full rounded-hec-sm bg-hec-sunken" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function OverviewStats() {
  const queryClient = useQueryClient();
  // Round 5 (A2): the Hanoi day the agenda uses, and its month for Collected, so the figures follow the same day as
  // the rest of the home and move at Hanoi midnight (they used the device's clock). The words are made FROM that key,
  // so the label always names the month whose bills are shown.
  const day = useHanoiDayKey();
  const currentMonth = day.slice(0, 7);
  const monthStart = dayjs(`${currentMonth}-01`);
  const monthLabel = monthStart.format("MMMM YYYY");
  const lastMonthName = monthStart.subtract(1, "month").format("MMMM");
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

  const { data: stats, isLoading, isError, isFetching, refetch } = useOverviewFigures(day);

  if (isLoading) return <FiguresSkeleton />;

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

  const comparison = studentComparison(stats.studentDelta, lastMonthName);
  const summary = finance.data;
  // A failed bills read comes back from the hook as zeros, so it is checked before anything is shown.
  const billsFailed = !!summary && summary.billsFailed === true;
  const nothingBilled =
    !!summary && !billsFailed && (summary.totalTuition || 0) === 0 && (summary.totalCollected || 0) === 0;

  let revenueValue: ReactNode;
  let revenueLine: ReactNode;
  if (finance.isLoading) {
    revenueValue = <Unavailable>Loading…</Unavailable>;
    revenueLine = `Reading ${monthLabel}'s bills…`;
  } else if (finance.isError || !summary || billsFailed) {
    revenueValue = <Unavailable />;
    revenueLine = `${monthLabel}'s bills could not be read, so nothing is shown.`;
  } else if (nothingBilled) {
    revenueValue = <Unavailable>Nothing billed yet</Unavailable>;
    revenueLine = `No bills are saved for ${monthLabel} yet.`;
  } else {
    revenueValue = <Money amount={summary.totalCollected} />;
    revenueLine = (
      <>
        Recorded on {monthLabel}'s bills: <span className="tabular-nums">{summary.collectionRate}%</span> of the{" "}
        <Money amount={summary.totalTuition} /> billed.
      </>
    );
  }

  /*
   * Collected first, on a band of its own (the only money figure; a VND amount
   * needs the width): the label and the amount, then ONE line beneath with its
   * month and the share of what was billed, and the link at the band's right
   * on that line's baseline, with no gap between the amount and the line.
   * Then the four counts in one row of four equal columns (two by two below
   * sm). No empty cell at any width.
   */
  // No reveal around this block (owner, 30 Nov 2026): it holds the Collected money figure, and a reveal that waits
  // for the block to scroll into view left the section looking empty. The counts still move with CountTo.
  return (
    <>
      <div className="space-y-8">
        <div className="min-w-0 border-t border-hec-line pt-4">
          {/* No period on the Stat, so it reserves no gap under the amount: the line follows at once. */}
          <Stat label="Collected" value={revenueValue} />
          {/*
            The line and the link share ONE baseline (flex, items-baseline). The link keeps its 44 px
            target, but from sm its box is pulled in by the 12 px the target adds above and below the
            text, so it does not push the line down away from the amount.
          */}
          <div className="mt-1 flex min-w-0 flex-col items-start gap-y-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-x-6">
            <p className="min-w-0 text-hec-small text-hec-ink-soft">{revenueLine}</p>
            <TextLink to="/admin?tab=finance" arrow className={cn(NOWRAP_LINK, "shrink-0 sm:-my-3")}>
              Open Finance
            </TextLink>
          </div>
        </div>

        <StatRow columns={4} phoneColumns={2} className="sm:grid-cols-4">
          <Stat
            className={COUNT_COLUMN}
            label="Students"
            value={<CountValue id="admin-home-students" value={stats.students} />}
            period="Enrolled now or upcoming"
            comparison={comparison.text}
            direction={comparison.direction}
            action={{ label: "See students", to: "/students" }}
          />
          <Stat
            className={COUNT_COLUMN}
            label="Teachers"
            value={<CountValue id="admin-home-teachers" value={stats.teachers} />}
            period="Marked active"
            action={{ label: "See teachers", to: "/teachers" }}
          />
          <Stat
            className={COUNT_COLUMN}
            label="Classes"
            value={<CountValue id="admin-home-classes" value={stats.classes} />}
            period="Marked active"
            action={{ label: "See classes", to: "/admin?tab=classes" }}
          />
          <Stat
            className={COUNT_COLUMN}
            label="Lessons ahead"
            value={<CountValue id="admin-home-upcoming" value={stats.upcomingSessions} />}
            period="Scheduled from today on"
            action={{ label: "See the schedule", to: "/schedule" }}
          />
        </StatRow>
      </div>
    </>
  );
}
