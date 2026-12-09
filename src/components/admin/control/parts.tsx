/**
 * Admin > Control center: the small pieces both cards use. Presentational only: they take words and figures from
 * src/lib/ops/controlCenter.ts and never fetch.
 *
 * Motion (apple-design): a ring moves to its new value over the system's data duration with its no-overshoot curve,
 * from wherever it is drawn, so a reading that changes mid-move never jumps. Under reduced motion (or the app's motion
 * "off") the ivory scope makes that 0.01 s, so it simply shows the new value. Nothing else on the page moves.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { EYEBROW } from "@/components/aurelia";
import { SERVICE_WORDS, sparkPoints, type Gauge, type Level } from "@/lib/ops/controlCenter";

const STROKE: Record<Level, string> = {
  ok: "stroke-hec-chart-1",
  watch: "stroke-hec-warn",
  act: "stroke-hec-danger",
  wait: "stroke-hec-chart-1",
  unknown: "stroke-hec-chart-1",
};

/** One ring: how full, the figure in its middle, its name and one line under it. */
export function Ring({ gauge, size = 84 }: { gauge: Gauge; size?: number }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = gauge.value ?? 0;
  return (
    <figure className="flex min-w-0 flex-col items-center gap-2 text-center" role="img" aria-label={`${gauge.label}: ${gauge.figure}, ${gauge.sub}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-hec-chart-track" />
          {gauge.value != null && v > 0.005 ? (
            <circle
              cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke}
              strokeLinecap={v > 0.03 ? "round" : "butt"}
              strokeDasharray={c}
              strokeDashoffset={c * (1 - v)}
              className={cn(STROKE[gauge.level], "transition-[stroke-dashoffset,stroke] duration-hec-data ease-hec")}
            />
          ) : null}
        </svg>
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center px-2 text-hec-small font-semibold tabular-nums tracking-tight",
            gauge.level === "act" ? "text-hec-danger" : gauge.level === "watch" ? "text-hec-warn" : "text-hec-ink",
          )}
        >
          {gauge.figure}
        </span>
      </div>
      <figcaption className="min-w-0">
        <span className="block text-hec-small font-medium">{gauge.label}</span>
        <span className="block text-hec-caption text-hec-ink-soft">{gauge.sub}</span>
      </figcaption>
    </figure>
  );
}

/** Three rings side by side. */
export function Rings({ gauges }: { gauges: Gauge[] }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      {gauges.map((g) => <Ring key={g.key} gauge={g} />)}
    </div>
  );
}

/**
 * The last answers' times as a small line, newest at the right, and the newest figure beside it. One answer draws a
 * flat line at its height (the line grows from there); while the database is silent the figure says so, in red.
 */
export function Spark({ pings, label, slowMs, silent = false }: { pings: number[]; label: string; slowMs: number; silent?: boolean }) {
  const w = 240, h = 36;
  const pts = sparkPoints(pings.length === 1 ? [pings[0], pings[0]] : pings, w, h);
  const last = pings.length ? pings[pings.length - 1] : null;
  const slow = last != null && last >= slowMs;
  const lastPoint = pts ? pts.split(" ").pop()!.split(",").map(Number) : null;
  return (
    <div className="flex items-center gap-4">
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-hec-caption text-hec-ink-soft">{label}</p>
        <svg
          viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="block h-9 w-full overflow-visible"
          role="img" aria-label={silent ? `${label}: no answer now` : last == null ? `${label}: not measured yet` : `${label}: the last ${pings.length} answers, the newest in ${last} ms`}
        >
          <line x1="0" x2={w} y1={h - 1} y2={h - 1} className="stroke-hec-line" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          {pts ? (
            <polyline points={pts} fill="none" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
              className={cn(slow ? "stroke-hec-warn" : "stroke-hec-chart-1", silent && "opacity-40")} />
          ) : null}
          {lastPoint && !silent ? (
            <circle cx={lastPoint[0]} cy={lastPoint[1]} r={2.5} className={slow ? "fill-hec-warn" : "fill-hec-chart-1"} />
          ) : null}
        </svg>
      </div>
      <p className={cn("w-24 shrink-0 text-right text-hec-h3 font-semibold tabular-nums", silent ? "text-hec-danger" : slow ? "text-hec-warn" : "text-hec-ink")} aria-hidden="true">
        {silent ? "No answer" : last == null ? "–" : last >= 1000 ? `${(last / 1000).toFixed(1)} s` : `${last} ms`}
      </p>
    </div>
  );
}

/** Label on the left, its value on the right, hairlines between (like Settings > About). */
export function Facts({ rows, label }: { rows: { label: string; value: ReactNode }[]; label: string }) {
  return (
    <dl aria-label={label} className="divide-y divide-hec-line rounded-hec-md border border-hec-line">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5 text-hec-small">
          <dt className="text-hec-ink-soft">{r.label}</dt>
          <dd className="min-w-0 text-right font-medium">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const SERVICE_DOT: Record<string, { dot: string; word: string }> = {
  ACTIVE_HEALTHY: { dot: "bg-hec-leaf", word: "working" },
  COMING_UP: { dot: "bg-hec-warn", word: "starting" },
  UNHEALTHY: { dot: "bg-hec-danger", word: "not working" },
};

/** Supabase's own services, a dot each (like Apple's System Status page). */
export function Services({ list }: { list: { name: string; status: string }[] }) {
  return (
    <ul aria-label="Supabase's services" className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
      {list.map((s) => {
        const d = SERVICE_DOT[s.status] ?? { dot: "bg-hec-line-strong", word: "not known" };
        return (
          <li key={s.name} className="flex min-w-0 items-center gap-2 text-hec-small">
            <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", d.dot)} />
            <span className="truncate">{SERVICE_WORDS[s.name] ?? s.name}</span>
            <span className="sr-only">: {d.word}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** A titled group of controls (like a Settings list): rows with a hairline between them. */
export function Group({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className={cn(EYEBROW, "px-1")}>{title}</h3>
      <div className="divide-y divide-hec-line overflow-hidden rounded-hec-md border border-hec-line bg-hec-surface">{children}</div>
      {footer}
    </section>
  );
}

/** One control: what it does on the left, its button on the right (under it on a phone). */
export function ControlRow({ label, description, children }: { label: string; description: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-hec-small font-medium">{label}</p>
        <p className="text-hec-caption text-hec-ink-soft">{description}</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** A line under a group: how a press went, or what is happening now. */
export function NoteLine({ level, text }: { level: Level | "error"; text: string }) {
  const colour = level === "ok" ? "text-hec-leaf" : level === "act" || level === "error" ? "text-hec-danger" : level === "watch" ? "text-hec-warn" : "text-hec-ink-soft";
  return <p role="status" className={cn("px-1 text-hec-small font-medium", colour)}>{text}</p>;
}

/** The small square icon beside a card's name. */
export function CardIcon({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-hec-md bg-hec-sunken text-hec-ink">
      {children}
    </span>
  );
}
