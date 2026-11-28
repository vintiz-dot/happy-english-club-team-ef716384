import * as React from "react";
import { ResponsiveContainer } from "recharts";
import { cn } from "@/lib/utils";
import { EmptyState } from "./EmptyState";
import { NAME, type HeadingLevel } from "./shared";

/** A chart series colour by position (1 ink blue, 2 brass, 3 leaf, 4 clay, 5 slate). */
export type ChartSeries = 1 | 2 | 3 | 4 | 5;

const SWATCH: Record<ChartSeries, string> = {
  1: "bg-hec-chart-1",
  2: "bg-hec-chart-2",
  3: "bg-hec-chart-3",
  4: "bg-hec-chart-4",
  5: "bg-hec-chart-5",
};

const BORDER: Record<ChartSeries, string> = {
  1: "border-hec-chart-1",
  2: "border-hec-chart-2",
  3: "border-hec-chart-3",
  4: "border-hec-chart-4",
  5: "border-hec-chart-5",
};

/** One key of the legend. */
export interface ChartLegendItem {
  label: React.ReactNode;
  series: ChartSeries;
  /** Draw a dashed line swatch instead of a dot (a target, a projection). */
  dashed?: boolean;
}

export interface ChartFrameProps extends Omit<React.HTMLAttributes<HTMLElement>, "title" | "children"> {
  /** What the chart shows: "Attendance by week". */
  title: React.ReactNode;
  /** The unit of the values: "children", "lessons", "VND". */
  unit?: React.ReactNode;
  /** The period covered: "September to November 2026". */
  period?: React.ReactNode;
  /**
   * The sentence a screen reader hears INSTEAD of the drawing: the finding
   * with its numbers, e.g. "Attendance rose from 82% in September to 91% in
   * November." Required, and true to the data (never a made-up trend).
   */
  summary: string;
  /** The legend, under the title. Leave out for a single series. */
  legend?: ChartLegendItem[];
  /** True when there is nothing to draw: an EmptyState replaces the chart. */
  empty?: boolean;
  /** The empty state's title. Default "No figures for this period yet". */
  emptyTitle?: React.ReactNode;
  /** Height of the drawing in px. Default 240. */
  height?: number;
  /** The heading element. Default "h3". */
  as?: HeadingLevel;
  /** The recharts chart (`<BarChart>`, `<LineChart>` ...). It is put in a ResponsiveContainer for you. */
  children: React.ReactElement;
}

/**
 * The frame every chart sits in: title, unit and period, legend, the drawing
 * (hidden from screen readers) and the spoken summary. Colours come from
 * `chartTheme()`; never write a hex into a chart.
 */
export const ChartFrame = React.forwardRef<HTMLElement, ChartFrameProps>(
  (
    {
      title,
      unit,
      period,
      summary,
      legend,
      empty = false,
      emptyTitle = "No figures for this period yet",
      height = 240,
      as = "h3",
      className,
      children,
      ...rest
    },
    ref,
  ) => {
    const titleId = React.useId();
    const meta = [unit, period].filter(Boolean);
    return (
      <figure ref={ref} aria-labelledby={titleId} className={cn("m-0 min-w-0 space-y-4", className)} {...rest}>
        <div className="space-y-1">
          {React.createElement(
            as,
            { id: titleId, className: cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink") },
            title,
          )}
          {meta.length > 0 ? (
            <p className="flex flex-wrap gap-x-2 text-hec-small text-hec-ink-soft">
              {meta.map((m, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? <span aria-hidden="true">·</span> : null}
                  <span>{m}</span>
                </React.Fragment>
              ))}
            </p>
          ) : null}
        </div>
        {legend && legend.length > 0 && !empty ? (
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-hec-small text-hec-ink-soft" aria-label="Legend">
            {legend.map((item, i) => (
              <li key={i} className="inline-flex min-w-0 items-center gap-2">
                {item.dashed ? (
                  <span
                    aria-hidden="true"
                    className={cn("w-4 shrink-0 border-t-2 border-dashed", BORDER[item.series])}
                  />
                ) : (
                  <span aria-hidden="true" className={cn("h-3 w-3 shrink-0 rounded-full", SWATCH[item.series])} />
                )}
                <span className="min-w-0 whitespace-normal break-words">{item.label}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {empty ? (
          <EmptyState kind="none" compact title={emptyTitle} body={summary} />
        ) : (
          <>
            <div aria-hidden="true" className="w-full min-w-0" style={{ height }}>
              <ResponsiveContainer width="100%" height="100%">
                {children}
              </ResponsiveContainer>
            </div>
            <figcaption className="sr-only">{summary}</figcaption>
          </>
        )}
      </figure>
    );
  },
);
ChartFrame.displayName = "ChartFrame";

// ---------------------------------------------------------------- chartTheme

/** What `chartTheme()` hands to recharts props. Every colour is an `hsl(var(--hec-*))` string. */
export interface AureliaChartTheme {
  /** The five series, in order: ink blue, brass, leaf, clay, slate. */
  series: [string, string, string, string, string];
  grid: string;
  axis: string;
  track: string;
  ink: string;
  inkSoft: string;
  surface: string;
  /** Spread on `<XAxis>` / `<YAxis>`: quiet ticks, no axis line, no tick marks. */
  axisProps: {
    stroke: string;
    tick: { fill: string; fontSize: number };
    tickLine: false;
    axisLine: false;
    tickMargin: number;
  };
  /** Spread on `<CartesianGrid>`: horizontal hairlines only. */
  gridProps: { stroke: string; vertical: false; strokeDasharray: string };
  /** Spread on `<Tooltip>`: the raised surface, a hairline, ink text, a sunken cursor. */
  tooltipProps: {
    contentStyle: React.CSSProperties;
    labelStyle: React.CSSProperties;
    itemStyle: React.CSSProperties;
    cursor: { fill: string; stroke: string };
  };
  /** Spread on each series (`<Bar>`, `<Line>`, `<Area>`): the `data` duration, off when motion is off. */
  animationProps: {
    isAnimationActive: boolean;
    animationDuration: number;
    animationEasing: "ease-out";
  };
}

function motionIsOff(): boolean {
  if (typeof window === "undefined") return true;
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
  } catch {
    /* no matchMedia: fall through */
  }
  return document.documentElement.getAttribute("data-hec-motion") === "off";
}

/**
 * The token colours for recharts, read at call time as `hsl(var(--hec-chart-1))`
 * strings, so the browser resolves them in the chart's own theme (light or
 * dark) and a theme switch needs no re-render. Call it in render.
 *
 *   const t = chartTheme();
 *   <BarChart data={rows}>
 *     <CartesianGrid {...t.gridProps} />
 *     <XAxis dataKey="week" {...t.axisProps} />
 *     <YAxis {...t.axisProps} />
 *     <Tooltip {...t.tooltipProps} />
 *     <Bar dataKey="present" fill={t.series[0]} radius={[4, 4, 0, 0]} {...t.animationProps} />
 *   </BarChart>
 *
 * Money is never animated: pass `{ animate: false }` for a chart of amounts.
 */
export function chartTheme(options: { animate?: boolean } = {}): AureliaChartTheme {
  const v = (name: string) => `hsl(var(--hec-${name}))`;
  const animate = options.animate !== false && !motionIsOff();
  return {
    series: [v("chart-1"), v("chart-2"), v("chart-3"), v("chart-4"), v("chart-5")],
    grid: v("chart-grid"),
    axis: v("chart-axis"),
    track: v("chart-track"),
    ink: v("ink"),
    inkSoft: v("ink-soft"),
    surface: v("surface"),
    axisProps: {
      stroke: v("chart-axis"),
      tick: { fill: v("chart-axis"), fontSize: 13 },
      tickLine: false,
      axisLine: false,
      tickMargin: 8,
    },
    gridProps: { stroke: v("chart-grid"), vertical: false, strokeDasharray: "0" },
    tooltipProps: {
      contentStyle: {
        background: v("raised"),
        border: `1px solid ${v("line")}`,
        borderRadius: "var(--hec-radius-md)",
        boxShadow: "var(--hec-shadow-2)",
        color: v("ink"),
        fontSize: 14,
        padding: "8px 12px",
      },
      labelStyle: { color: v("ink"), fontWeight: 600, marginBottom: 4 },
      itemStyle: { color: v("ink-soft"), fontVariantNumeric: "tabular-nums" },
      cursor: { fill: v("chart-track"), stroke: v("chart-grid") },
    },
    animationProps: {
      isAnimationActive: animate,
      animationDuration: 560,
      animationEasing: "ease-out",
    },
  };
}
