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
 *
 * Round 3 (R2 Major 3): every visible string has its Vietnamese beneath or after it. The server's period label is
 * English ("November 2026", "Week of 23 Nov 2026"), so a Vietnamese line never carries it: the Vietnamese period is
 * built from the period's own dates, in numbers ("tháng 11/2026", "tuần 23/11/2026 - 29/11/2026"). Dates in the
 * list and on the chart are numeric. The period picker is the leaderboard's shared component (English labels; read-only
 * here), so a bilingual caption names it.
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
import { BOARD_KEY_OF, periodKey, type PeriodChoice, type ServerCategory } from "@/lib/leaderboard/board";
import { FamilyBi, biText } from "@/components/family/FamilyBi";
import { dayEn, dayVi, longEn, longVi, shortVi } from "@/components/family/familyDates";
import { familyCopy, type FamilyCopyKey } from "@/lib/copy/family";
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

/** The category's words, English and Vietnamese (the board's own labels, with a Vietnamese line). */
function categoryKey(c: ServerCategory): FamilyCopyKey {
  const k = BOARD_KEY_OF[c];
  switch (k) {
    case "homework":
      return "points.cat.homework";
    case "video":
      return "points.cat.video";
    case "participation":
      return "points.cat.participation";
    case "streak":
      return "points.cat.streak";
    case "reading_theory":
      return "points.cat.reading_theory";
    case "vocabulary_quiz":
      return "points.cat.vocabulary_quiz";
    default:
      return "points.cat.other";
  }
}

/**
 * The period for a Vietnamese line, from the period's dates only (never the server's English label):
 * month "tháng 11/2026", week "tuần 23/11/2026 - 29/11/2026", term "học kỳ 01/09/2026 - 20/12/2026",
 * all time "từ trước đến nay".
 */
function periodVi(kind: string, from: string, to: string): string {
  if (kind === "all") return "từ trước đến nay";
  if (kind === "month") {
    const parts = String(from).slice(0, 10).split("-");
    return parts.length === 3 ? `tháng ${parts[1]}/${parts[0]}` : `${longVi(from)} - ${longVi(to)}`;
  }
  const range = `${longVi(from)} - ${longVi(to)}`;
  if (kind === "week") return `tuần ${range}`;
  if (kind === "term") return `học kỳ ${range}`;
  return range;
}

interface WeekBar {
  /** Monday of the week, "2026-11-16" */
  week: string;
  /** "16/11": numbers read the same in both languages */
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
    .map(([week, points]) => ({ week, label: shortVi(week), points }));
}

function weekSummaryVars(bars: WeekBar[]) {
  const total = bars.reduce((s, b) => s + b.points, 0);
  const top = bars.reduce((best, b) => (b.points > best.points ? b : best), bars[0]);
  return { total, weeks: bars.length, top: top.points, topWeek: top.week };
}

function WeeklyChart({
  bars,
  periodEn,
  periodViText,
  id,
}: {
  bars: WeekBar[];
  periodEn: string;
  periodViText: string;
  id: string;
}) {
  const t = chartTheme();
  const s = weekSummaryVars(bars);
  const summaryEn = fill(familyCopy["points.chartSummary"].en, {
    total: s.total,
    period: periodEn,
    weeks: s.weeks,
    top: s.top,
    week: longEn(s.topWeek),
  });
  const summaryVi = fill(familyCopy["points.chartSummary"].vi, {
    total: s.total,
    period: periodViText,
    weeks: s.weeks,
    top: s.top,
    week: longVi(s.topWeek),
  });
  const unitEn = familyCopy["points.chartUnit"].en;
  const unitVi = familyCopy["points.chartUnit"].vi;
  return (
    <DataReveal id={id}>
      <ChartFrame
        title={<FamilyBi k="points.chartTitle" inline />}
        unit={<FamilyBi k="points.chartUnit" inline />}
        period={
          <span>
            <span lang="vi">{periodViText}</span>
            <span className="text-hec-ink-faint"> · {periodEn}</span>
          </span>
        }
        summary={summaryEn}
        height={180}
      >
        <BarChart data={bars} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid {...t.gridProps} />
          <XAxis dataKey="label" {...t.axisProps} />
          <YAxis allowDecimals={false} {...t.axisProps} />
          <Tooltip
            {...t.tooltipProps}
            labelFormatter={(label) => `${familyCopy["points.week"].vi.replace("{date}", String(label))} · ${familyCopy["points.week"].en.replace("{date}", String(label))}`}
            formatter={(v) => [`${String(v)} ${unitVi} · ${String(v)} ${unitEn}`, ""]}
          />
          <Bar dataKey="points" fill={t.series[0]} radius={[4, 4, 0, 0]} {...t.animationProps} />
        </BarChart>
      </ChartFrame>
      {/* The spoken summary above is English; the same sentence for a Vietnamese reader, visible under the chart. */}
      <p lang="vi" className="mt-2 text-hec-caption text-hec-ink-soft">{summaryVi}</p>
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
      type Per = { kind?: string; from_date: string; to_date: string; label: string };
      const raw = per as unknown as Per[] | Per | null;
      const p = Array.isArray(raw) ? raw[0] ?? null : raw;
      if (!p) throw new Error("No such period");
      const { data: rows, error: rowsError } = await supabase.rpc("student_points_history" as never, {
        p_student: studentId, p_from: p.from_date, p_to: p.to_date,
      } as never);
      if (rowsError) throw rowsError;
      const h = rows as unknown as { rows: HistoryRow[]; total: number; count: number; truncated: boolean };
      return {
        label: p.label,
        // the period's dates, for the Vietnamese line (the label is the server's English)
        labelVi: periodVi(p.kind ?? period.kind, p.from_date, p.to_date),
        rows: h?.rows ?? [],
        total: Number(h?.total ?? 0),
        count: Number(h?.count ?? 0),
        truncated: !!h?.truncated,
      };
    },
  });

  const bars = data && !data.truncated ? byWeek(data.rows) : [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="whitespace-normal break-words text-balance font-display">
            <FamilyBi
              k="points.title"
              vars={{ name: studentName }}
              viClassName="font-sans text-hec-small"
            />
          </DialogTitle>
          <DialogDescription>
            <span lang="vi">{familyCopy["points.description"].vi}</span>
            <span className="block text-hec-caption">{familyCopy["points.description"].en}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <p className="text-hec-caption text-hec-ink-soft">
            <FamilyBi k="points.periodLabel" inline />
          </p>
          <PeriodPicker value={period} onChange={setPeriod} />
        </div>
        {isLoading ? (
          <SkeletonRows rows={5} label={biText("points.loading")} />
        ) : error ? (
          <ErrorState
            title={<FamilyBi k="points.failed" viClassName="text-hec-caption" />}
            body={<FamilyBi k="err.nothingChanged" viClassName="text-hec-caption" />}
            onRetry={() => refetch()}
            retrying={isFetching}
            retryLabel={biText("home.retry")}
            retryingLabel={biText("home.retrying")}
          />
        ) : (data?.rows ?? []).length === 0 ? (
          <EmptyState
            compact
            kind="none"
            title={
              data?.labelVi ? (
                <span lang="vi">{fill(familyCopy["points.none"].vi, { period: data.labelVi })}</span>
              ) : (
                <span lang="vi">{fill(familyCopy["points.none"].vi, { period: "giai đoạn này" })}</span>
              )
            }
            body={fill(familyCopy["points.none"].en, { period: data?.label ?? "this period" })}
          />
        ) : (
          <>
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              <FamilyBi
                k={data!.count === 1 ? "points.totalOne" : "points.total"}
                vars={{ period: data!.label, total: data!.total, count: data!.count }}
                viVars={{ period: data!.labelVi, total: data!.total, count: data!.count }}
                viClassName="text-hec-caption"
              />
              {data!.truncated ? (
                <FamilyBi
                  k="points.truncated"
                  vars={{ n: data!.rows.length }}
                  className="mt-1 block"
                  viClassName="text-hec-caption"
                />
              ) : null}
            </p>
            {bars.length >= 2 ? (
              <WeeklyChart
                bars={bars}
                periodEn={data!.label}
                periodViText={data!.labelVi}
                id={`points-week-${studentId}-${periodKey(period)}`}
              />
            ) : data!.truncated ? (
              <p className="text-hec-caption text-hec-ink-soft">
                <span lang="vi">{familyCopy["points.chartTruncated"].vi}</span>
                <span className="block">{familyCopy["points.chartTruncated"].en}</span>
              </p>
            ) : null}
            <ul className="divide-y divide-hec-line rounded-hec-md border border-hec-line">
              {data!.rows.map((r) => {
                const cat = familyCopy[categoryKey(r.category)];
                const day = String(r.date).slice(0, 10);
                return (
                  <li key={r.id} className="flex min-h-hec-target items-start gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-normal break-words text-hec-small text-hec-ink">
                        {r.homework_title || r.note || (
                          <>
                            <span lang="vi">{cat.vi}</span>
                            <span className="text-hec-ink-faint"> · {cat.en}</span>
                          </>
                        )}
                      </p>
                      <p className="text-hec-caption tabular-nums text-hec-ink-soft">
                        <time dateTime={day} lang="vi">{dayVi(day)}</time>
                        <span className="text-hec-ink-faint"> · {dayEn(day)}</span>
                        {" · "}
                        <span className="whitespace-normal break-words">{r.class_name}</span>
                        {" · "}
                        <span lang="vi">{cat.vi}</span>
                        <span className="text-hec-ink-faint"> · {cat.en}</span>
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-hec-small font-semibold tabular-nums ${r.points < 0 ? "text-hec-warn" : "text-hec-ink"}`}
                    >
                      {r.points > 0 ? `+${r.points}` : r.points}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
