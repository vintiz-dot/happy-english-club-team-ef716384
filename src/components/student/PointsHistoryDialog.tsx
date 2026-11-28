/**
 * Every award one child got, for their family (and staff): when, which
 * class, what for, how many points, and which tab it counts under.
 *
 * Read through `student_points_history` (20261117120000), which lets a
 * family see only their own children and a teacher only the rows of the
 * classes they teach. The period's dates come from the server too
 * (`leaderboard_period`), so a week here is the same Monday-to-Sunday as
 * on the boards.
 *
 * Aurelia FAM-HOME: above the list, "Points by week" draws the SAME rows the
 * list shows, summed per Monday-to-Sunday week (nothing else is read). It is
 * drawn only when the period spans two or more weeks and the list is
 * complete: when the server says the rows are truncated, a chart of them
 * would understate the period, so it is left out and the sentence says why.
 * A failed read is an ErrorState with Retry, never "No points".
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ChartFrame, chartTheme, EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";
import { DataReveal } from "@/components/fx/DataReveal";
import { PeriodPicker, THIS_MONTH } from "@/components/leaderboard/PeriodPicker";
import { BOARD_CATEGORIES } from "@/components/leaderboard/types";
import { BOARD_KEY_OF, periodKey, type PeriodChoice, type ServerCategory } from "@/lib/leaderboard/board";
import { familyCopy } from "@/lib/copy/family";
import { fill } from "@/lib/copy/student";
import { dayjs } from "@/lib/date";

interface HistoryRow {
  id: string;
  date: string;
  class_id: string;
  class_name: string;
  category: ServerCategory;
  points: number;
  note: string | null;
  homework_title: string | null;
}

const labelOf = (c: ServerCategory) =>
  BOARD_CATEGORIES.find((b) => b.key === BOARD_KEY_OF[c])?.label ?? "Points";

interface WeekBar {
  /** Monday of the week, "2026-11-16" */
  week: string;
  /** "16 Nov" */
  label: string;
  points: number;
}

/** The listed rows summed per Monday-to-Sunday week, oldest first. Presentation only: no figure is changed. */
function byWeek(rows: HistoryRow[]): WeekBar[] {
  const sums = new Map<string, number>();
  for (const r of rows) {
    const d = dayjs(String(r.date).slice(0, 10));
    if (!d.isValid()) continue;
    const monday = d.startOf("isoWeek").format("YYYY-MM-DD");
    sums.set(monday, (sums.get(monday) ?? 0) + (Number(r.points) || 0));
  }
  return [...sums.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([week, points]) => ({ week, label: dayjs(week).format("D MMM"), points }));
}

function weekSummary(bars: WeekBar[], periodLabel: string): string {
  const total = bars.reduce((s, b) => s + b.points, 0);
  const top = bars.reduce((best, b) => (b.points > best.points ? b : best), bars[0]);
  return `${total} points in ${periodLabel}, over ${bars.length} weeks with awards. The most in one week was ${top.points}, in the week of ${dayjs(top.week).format("D MMMM")}.`;
}

function WeeklyChart({ bars, periodLabel, id }: { bars: WeekBar[]; periodLabel: string; id: string }) {
  const t = chartTheme();
  return (
    <DataReveal id={id}>
      <ChartFrame
        title={familyCopy["points.chartTitle"].en}
        unit={familyCopy["points.chartUnit"].en}
        period={periodLabel}
        summary={weekSummary(bars, periodLabel)}
        height={180}
      >
        <BarChart data={bars} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid {...t.gridProps} />
          <XAxis dataKey="label" {...t.axisProps} />
          <YAxis allowDecimals={false} {...t.axisProps} />
          <Tooltip {...t.tooltipProps} formatter={(v) => [`${String(v)} points`, "Week"]} />
          <Bar dataKey="points" fill={t.series[0]} radius={[4, 4, 0, 0]} {...t.animationProps} />
        </BarChart>
      </ChartFrame>
    </DataReveal>
  );
}

export function PointsHistoryDialog({
  studentId,
  studentName,
  open,
  onOpenChange,
}: {
  studentId: string;
  studentName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [period, setPeriod] = useState<PeriodChoice>(THIS_MONTH);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["points-history", studentId, periodKey(period)],
    enabled: open && !!studentId,
    queryFn: async () => {
      const { data: per, error: perError } = await supabase.rpc("leaderboard_period" as never, {
        p_kind: period.kind, p_anchor: period.anchor,
      } as never);
      if (perError) throw perError;
      type Per = { from_date: string; to_date: string; label: string };
      const raw = per as unknown as Per[] | Per | null;
      const p = Array.isArray(raw) ? raw[0] ?? null : raw;
      if (!p) throw new Error("No such period");
      const { data: rows, error: rowsError } = await supabase.rpc("student_points_history" as never, {
        p_student: studentId, p_from: p.from_date, p_to: p.to_date,
      } as never);
      if (rowsError) throw rowsError;
      const h = rows as unknown as { rows: HistoryRow[]; total: number; count: number; truncated: boolean };
      return { label: p.label, rows: h?.rows ?? [], total: Number(h?.total ?? 0), count: Number(h?.count ?? 0), truncated: !!h?.truncated };
    },
  });

  const bars = data && !data.truncated ? byWeek(data.rows) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="whitespace-normal break-words text-balance font-display">
            {fill(familyCopy["points.title"].en, { name: studentName })}
          </DialogTitle>
          <DialogDescription>
            {familyCopy["points.description"].en}
            <span lang="vi" className="block text-hec-caption">{familyCopy["points.description"].vi}</span>
          </DialogDescription>
        </DialogHeader>
        <PeriodPicker value={period} onChange={setPeriod} />
        {isLoading ? (
          <SkeletonRows rows={5} label={familyCopy["points.loading"].en} />
        ) : error ? (
          <ErrorState
            title={familyCopy["points.failed"].en}
            body={<span lang="vi">{familyCopy["points.failed"].vi}</span>}
            onRetry={() => refetch()}
            retrying={isFetching}
            retryLabel={`${familyCopy["home.retry"].en} · ${familyCopy["home.retry"].vi}`}
            retryingLabel={`${familyCopy["home.retrying"].en} · ${familyCopy["home.retrying"].vi}`}
          />
        ) : (data?.rows ?? []).length === 0 ? (
          <EmptyState
            compact
            kind="none"
            title={fill(familyCopy["points.none"].en, { period: data?.label ?? "this period" })}
            body={<span lang="vi">{fill(familyCopy["points.none"].vi, { period: data?.label ?? "" })}</span>}
          />
        ) : (
          <>
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              {data!.label}: <span className="font-semibold text-hec-ink">{data!.total}</span> points from {data!.count} awards
              {data!.truncated ? ` (the newest ${data!.rows.length} are listed)` : ""}
            </p>
            {bars.length >= 2 ? (
              <WeeklyChart bars={bars} periodLabel={data!.label} id={`points-week-${studentId}-${periodKey(period)}`} />
            ) : data!.truncated ? (
              <p className="text-hec-caption text-hec-ink-soft">
                {familyCopy["points.chartTruncated"].en}
                <span lang="vi" className="block">{familyCopy["points.chartTruncated"].vi}</span>
              </p>
            ) : null}
            <ul className="divide-y divide-hec-line rounded-hec-md border border-hec-line">
              {data!.rows.map((r) => (
                <li key={r.id} className="flex min-h-hec-target items-start gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-normal break-words text-hec-small text-hec-ink">
                      {r.homework_title || r.note || labelOf(r.category)}
                    </p>
                    <p className="text-hec-caption tabular-nums text-hec-ink-soft">
                      {r.date} · <span className="whitespace-normal break-words">{r.class_name}</span> · {labelOf(r.category)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-hec-small font-semibold tabular-nums ${r.points < 0 ? "text-hec-warn" : "text-hec-ink"}`}
                  >
                    {r.points > 0 ? `+${r.points}` : r.points}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
