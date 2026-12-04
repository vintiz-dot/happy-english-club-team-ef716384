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
import { useId, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartFrame, EmptyState, ErrorState, Stat, StatRow, TextLink, chartTheme } from "@/components/aurelia";
import { DataReveal } from "@/components/fx";
import { monthKey, todayKey } from "@/lib/date";
import { cn } from "@/lib/utils";
import {
  chartAxis,
  chartLastDay,
  chartPoints,
  entriesText,
  kindLabel,
  monthDayLabel,
  monthLabel,
  outsideNote,
  pickerMonths,
  pointsByKind,
  pointsText,
  pointsTotal,
  runningTotalByDay,
  runningTotalSummary,
  splitByMonth,
  statColumns,
  totalSpans,
  type PointRow,
} from "@/lib/pointsBreakdown";

/**
 * The chart frame's width in px, read before paint and kept up to date (C11, R14-ADMIN Minor P13): the axis is the
 * month's first half on a narrow frame early in the month (`chartAxis`). 0 until measured, which draws the whole month.
 */
function useFrameWidth(): [(node: HTMLElement | null) => void, number] {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!node) return;
    const read = () => {
      const next = Math.round(node.getBoundingClientRect().width);
      setWidth((was) => (was === next ? was : next));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [setNode, width];
}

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
  const [frameRef, frameWidth] = useFrameWidth();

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
  // C11 (R14-ADMIN Minor P14): the line is drawn from the rows dated in the month, in date order; rows dated outside
  // it are in the figures and start the line (never drawn at a day of this month they were not given on), and a
  // quiet line under the chart says so.
  const split = useMemo(() => splitByMonth(rows, selectedMonth), [rows, selectedMonth]);
  const series = useMemo(() => runningTotalByDay(split.inside, split.outsidePoints), [split]);
  // C9 (R12-ADMIN Minor P9): drawn on the month's days, not as equally spaced categories. C10 (R13-ADMIN Minor P11):
  // the axis is the whole month and a day is an interval, so the line runs to the END of the last day drawn (today, or
  // the month's end) and the last day's step is filled at the total, points given today included; today is labelled.
  // C11 (R14-ADMIN Minor P13): on a narrow frame, the month's first half until the 15th (`chartAxis`).
  const today = todayKey();
  const lastDay = chartLastDay(selectedMonth, today, series);
  const drawn = useMemo(
    () => chartPoints(series, lastDay, { month: selectedMonth, opening: split.outsidePoints }),
    [series, lastDay, selectedMonth, split.outsidePoints],
  );
  const axis = chartAxis(selectedMonth, lastDay, frameWidth);
  const todayDay = today.slice(0, 7) === selectedMonth ? Number(today.slice(8, 10)) : null;
  const tickLabel = (d: number) => (d === todayDay ? "Today" : monthDayLabel(selectedMonth, d));
  const month = monthLabel(selectedMonth);
  const outside = outsideNote(split.outsideCount, split.outsidePoints, month);
  const t = chartTheme();

  let body: ReactNode;
  if (isLoading) {
    body = <PointsSkeleton cells={3} />;
  } else if (isError) {
    // A failed read is said, never shown as "0 points". C9 (P9): its Try again reads the months list again too, so one
    // failure has one retry (the months line is not shown beside it).
    body = (
      <ErrorState
        as="h4"
        title="The points could not be loaded"
        body={`No total is shown for ${month} until they load.`}
        onRetry={() => {
          void refetch();
          if (monthsFailed) void refetchMonths();
        }}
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
    // C9 (P9): never a figure alone on a last row (five figures are three and two, not four and one). C10 (R13-ADMIN
    // Minor P11): where the row is two figures wide (a phone; `sm` to `lg` for 2 or 4 columns) and the count is odd,
    // Total takes the first row by itself: five are 1 + 2 + 2 on a phone ("Penalty −2" stood alone at 390).
    const columns = statColumns(kinds.length + 1);
    const spans = totalSpans(kinds.length + 1, columns);
    body = (
      <div className="min-w-0 space-y-8">
        <StatRow
          columns={columns}
          className={cn(
            spans.phone && "max-sm:[&>*:first-child]:col-span-2",
            spans.small && "sm:max-lg:[&>*:first-child]:col-span-2",
          )}
        >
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
        <div className="min-w-0 space-y-2">
          <DataReveal id={`points-running-total:${studentId}:${classId ?? "all"}`}>
            {/* C9 (R12-ADMIN Minor P9): "Running total" is a step below the class's name over this block (an h3 in
                the h2 size on the profile), so the three are not one size: the frame's title in the h3 size. */}
            <ChartFrame
              ref={frameRef}
              as="h4"
              title="Running total"
              unit="points"
              period={month}
              summary={series.length > 0 ? runningTotalSummary(series, month) : outside}
              height={220}
              className="[&_h4]:text-hec-h3"
            >
              <AreaChart data={drawn} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
                <CartesianGrid {...t.gridProps} />
                <XAxis
                  type="number"
                  dataKey="d"
                  domain={axis.domain}
                  ticks={axis.ticks}
                  allowDecimals={false}
                  tickFormatter={tickLabel}
                  {...t.axisProps}
                />
                <YAxis allowDecimals={false} {...t.axisProps} />
                <Tooltip
                  {...t.tooltipProps}
                  // The closing point is the END of the last day drawn: it is named as that day, never the day after.
                  labelFormatter={(d) => monthDayLabel(selectedMonth, Math.min(Number(d), lastDay))}
                  formatter={(value) => [`${pointsText(Number(value))} points`, "Running total"]}
                />
                {/* No recharts animation: the reveal above is the chart's one entrance (fx rules). A dot marks a day
                    with points; the 1st and the end of the last day drawn carry the total as it stood, with no dot. */}
                <Area
                  type="stepAfter"
                  dataKey="total"
                  stroke={t.series[0]}
                  strokeWidth={2}
                  fill={t.series[0]}
                  fillOpacity={0.12}
                  dot={(props: { cx?: number; cy?: number; index?: number; payload?: { entry?: boolean } }) =>
                    props.payload?.entry && props.cx != null && props.cy != null ? (
                      <circle key={`dot-${props.index}`} cx={props.cx} cy={props.cy} r={3} fill={t.series[0]} />
                    ) : (
                      <g key={`dot-${props.index}`} />
                    )
                  }
                  isAnimationActive={false}
                />
              </AreaChart>
            </ChartFrame>
          </DataReveal>
          {/* C11 (P14): rows of the month dated outside it, said once under the chart, close to it. */}
          {outside ? <p className="text-pretty text-hec-small text-hec-ink-soft">{outside}</p> : null}
        </div>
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
        {monthsFailed && !isError ? (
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
