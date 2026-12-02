/**
 * "Points and rankings" on the student profile: one class's points for a month (or every class's together).
 *
 * C8 ADM (R11-ADMIN Major P8): brought onto the design system. It was the one legacy block of the profile: a spinner
 * while loading, Title Case ("Points Breakdown (This Class)", "Points Over Time"), shadcn cards inside the section, a
 * chart palette of its own, recharts' default 1.5 s draw-in on every mount and month change (under reduced motion and
 * motion Off too), and a failed read shown as "Total Points 0 / 0 transactions".
 * Now: the four states (a skeleton shaped like the figures and the chart; "No points in <month>"; an ErrorState with
 * Try again, never a 0; the figures), the month as `Stat`s (one per kind of point, not the first two), the running
 * total in `ChartFrame` with the chart tokens, drawn by day as a step (points arrive on a day, not between days), and
 * no recharts animation: the chart is revealed once as it comes into view (`DataReveal`, the fx rules: full a clip and
 * a fade, calm a fade, off at once), and a month change simply shows the new month. The "Points by type" bar chart is
 * gone: it drew the figures the Stats now give, one per kind.
 * The reads are as before (the same tables, filters and query keys, which the points dialogs invalidate). The wording
 * and the shaping are src/lib/pointsBreakdown.ts (pure, tested).
 */
import { useId, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartFrame, EmptyState, ErrorState, Stat, StatRow, TextLink, chartTheme } from "@/components/aurelia";
import { DataReveal } from "@/components/fx";
import { monthKey } from "@/lib/date";
import { cn } from "@/lib/utils";
import {
  entriesText,
  kindLabel,
  monthLabel,
  pickerMonths,
  pointsByKind,
  pointsText,
  pointsTotal,
  runningTotalByDay,
  runningTotalSummary,
  type PointRow,
} from "@/lib/pointsBreakdown";

interface PointsBreakdownChartProps {
  studentId: string;
  classId?: string;
}

/** The loading state: the figures' row and the chart's box under one spoken status (no spinner). */
function PointsSkeleton({ cells }: { cells: number }) {
  const block = "hec-skeleton block rounded-hec-sm bg-hec-sunken";
  return (
    <div role="status" aria-live="polite" className="min-w-0">
      <span className="sr-only">Loading points</span>
      <div aria-hidden="true" className="space-y-8">
        <div className={cn("grid grid-cols-2 gap-x-6 gap-y-8", cells >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
          {Array.from({ length: cells }, (_, i) => (
            <div key={i} className="space-y-2 border-t border-hec-line pt-4">
              <span className={cn(block, "h-3.5 w-20")} />
              <span className={cn(block, "h-8 w-16")} />
              <span className={cn(block, "h-3 w-14")} />
            </div>
          ))}
        </div>
        <div className="space-y-3">
          <span className={cn(block, "h-5 w-36")} />
          <span className={cn(block, "h-[220px] w-full")} />
        </div>
      </div>
    </div>
  );
}

export function PointsBreakdownChart({ studentId, classId }: PointsBreakdownChartProps) {
  const [selectedMonth, setSelectedMonth] = useState(() => monthKey()) /* the school's month (Hanoi), not UTC's: checkpoint 7 review */;
  const pickerId = useId();

  // The month's point rows (unchanged read; the points dialogs invalidate "point-breakdown").
  const {
    data: transactions,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["point-breakdown", studentId, classId, selectedMonth],
    queryFn: async () => {
      let query = supabase
        .from("point_transactions")
        .select("*")
        .eq("student_id", studentId)
        .eq("month", selectedMonth)
        .order("date", { ascending: true });

      if (classId) {
        query = query.eq("class_id", classId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
  });

  // The months that have points (unchanged read; "available-months").
  const {
    data: availableMonths,
    isError: monthsFailed,
    refetch: refetchMonths,
  } = useQuery({
    queryKey: ["available-months", studentId, classId],
    queryFn: async () => {
      let query = supabase
        .from("point_transactions")
        .select("month")
        .eq("student_id", studentId);

      if (classId) {
        query = query.eq("class_id", classId);
      }

      const { data, error } = await query;
      if (error) throw error;

      const uniqueMonths = [...new Set(data?.map(t => t.month))].sort().reverse();
      return uniqueMonths;
    },
  });

  const months = useMemo(() => pickerMonths(availableMonths ?? [], selectedMonth, monthKey()), [availableMonths, selectedMonth]);
  const rows: PointRow[] = useMemo(
    () => (transactions ?? []).map((t: any) => ({ points: Number(t.points) || 0, type: String(t.type ?? ""), date: String(t.date ?? "") })),
    [transactions],
  );
  const kinds = useMemo(() => pointsByKind(rows), [rows]);
  const series = useMemo(() => runningTotalByDay(rows), [rows]);
  const month = monthLabel(selectedMonth);
  const t = chartTheme();

  let body: ReactNode;
  if (isLoading) {
    body = <PointsSkeleton cells={3} />;
  } else if (isError) {
    // A failed read is said, never shown as "0 points".
    body = (
      <ErrorState
        as="h4"
        title="The points could not be loaded"
        body={`No total is shown for ${month} until they load.`}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (rows.length === 0) {
    body = (
      <EmptyState
        as="h4"
        kind="none"
        compact
        title={`No points in ${month}`}
        body={classId ? "No points were given in this class that month." : "No points were given in any class that month."}
      />
    );
  } else {
    const columns = Math.min(4, Math.max(2, kinds.length + 1)) as 2 | 3 | 4;
    body = (
      <div className="min-w-0 space-y-8">
        <StatRow columns={columns}>
          <Stat label="Total" value={pointsText(pointsTotal(rows))} unit="points" period={month} hint={entriesText(rows.length)} />
          {kinds.map((kind) => (
            <Stat
              key={kind.type}
              label={kindLabel(kind.type)}
              value={pointsText(kind.points)}
              unit="points"
              hint={entriesText(kind.count)}
            />
          ))}
        </StatRow>
        <DataReveal id={`points-running-total:${studentId}:${classId ?? "all"}`}>
          <ChartFrame
            as="h4"
            title="Running total"
            unit="points"
            period={month}
            summary={runningTotalSummary(series, month)}
            height={220}
          >
            <AreaChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid {...t.gridProps} />
              <XAxis dataKey="label" {...t.axisProps} />
              <YAxis allowDecimals={false} {...t.axisProps} />
              <Tooltip
                {...t.tooltipProps}
                formatter={(value) => [`${pointsText(Number(value))} points`, "Running total"]}
              />
              {/* No recharts animation: the reveal above is the chart's one entrance (fx rules). */}
              <Area
                type="stepAfter"
                dataKey="total"
                stroke={t.series[0]}
                strokeWidth={2}
                fill={t.series[0]}
                fillOpacity={0.12}
                dot={{ r: 3, fill: t.series[0], strokeWidth: 0 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartFrame>
        </DataReveal>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor={pickerId} className="text-hec-small font-medium text-hec-ink-soft">
          Month
        </label>
        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
          {/* Sized to its value, which stays on one line ("December / 2026" wrapped inside a 180 px box at 390). */}
          <SelectTrigger id={pickerId} className="w-auto min-w-[11rem] [&>span]:whitespace-nowrap">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {monthsFailed ? (
          <p role="status" className="flex flex-wrap items-center gap-x-2 text-hec-small text-hec-ink-soft">
            Other months could not be listed.
            <TextLink onClick={() => void refetchMonths()}>Try again</TextLink>
          </p>
        ) : null}
      </div>
      {body}
    </div>
  );
}
