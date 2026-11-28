/**
 * Presentational parts of the tuition statement (src/pages/Tuition.tsx and the admin's per-student tab).
 * They take figures that are ALREADY FORMATTED by the caller and print them; nothing is worked out here.
 */
import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonCard, SkeletonRows } from "@/components/aurelia";
import { TuitionBi } from "./TuitionCopy";

/** One line of the statement: label left (wraps), amount right (never wraps, never cut). DS s.14 money row. */
export function TuitionLine({
  label,
  value,
  detail,
  strong = false,
}: {
  label: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  strong?: boolean;
}) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", strong && "border-t border-hec-line pt-3")}>
      <dt className={cn("min-w-0 text-hec-ink-soft", strong && "font-medium text-hec-ink")}>
        {label}
        {detail}
      </dt>
      <dd className={cn("shrink-0 whitespace-nowrap text-right tabular-nums text-hec-ink", strong && "font-semibold")}>{value}</dd>
    </div>
  );
}

/** Loading, shaped like the statement: the total block, then its lines. One spoken label. */
export function TuitionStatementSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-6">
      <SkeletonCard figure lines={1} label={label} />
      <SkeletonRows rows={4} label={label} aria-hidden="true" />
    </div>
  );
}

/** The family discount is still being worked out: a warning panel in words, never a number (DS s.14). */
/**
 * `children`: anything else the family must know while the discount is open
 * (the page passes "the bill can be downloaded once..."), folded into this
 * one panel instead of a section of its own (R2 m9). The title is the
 * panel's heading (it was a plain paragraph).
 */
export function UnresolvedPanel({ monthLabel, viMonthLabel, children }: { monthLabel: string; viMonthLabel?: string; children?: ReactNode }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-hec-lg border border-hec-warn/30 bg-hec-warn-tint p-4 sm:p-6">
      <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-hec-warn" />
      <div className="min-w-0 space-y-2">
        <h2 className="text-hec-body font-semibold text-hec-ink">
          <TuitionBi
            k="tuition.unresolved.title"
            vars={{ month: monthLabel }}
            viVars={viMonthLabel ? { month: viMonthLabel } : undefined}
          />
        </h2>
        <p className="text-hec-small text-hec-ink-soft">
          <TuitionBi k="tuition.unresolved.body" />
        </p>
        {children}
      </div>
    </div>
  );
}
