import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Loading placeholders shaped like the content they stand in for. A slow
 * opacity pulse (`.hec-skeleton` in index.css), no shimmer sweep; still under
 * reduced motion and motion level "off". Each wrapper is one `role="status"`
 * with a spoken label; the blocks themselves are hidden from screen readers.
 */
const BLOCK = "hec-skeleton block rounded-hec-sm bg-hec-sunken";

interface SkeletonBaseProps extends React.HTMLAttributes<HTMLDivElement> {
  /** What a screen reader hears. Default "Loading". */
  label?: string;
}

function Status({ label, className, children, ...rest }: SkeletonBaseProps & { children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" className={cn("min-w-0", className)} {...rest}>
      <span className="sr-only">{label ?? "Loading"}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

const TEXT_WIDTHS = ["w-full", "w-11/12", "w-4/5", "w-2/3", "w-3/4"];

export interface SkeletonTextProps extends SkeletonBaseProps {
  /** Number of lines. Default 3; the last one is shorter, as a paragraph's is. */
  lines?: number;
  /** Draw a heading bar above the lines. */
  heading?: boolean;
}

/** A heading and a paragraph. */
export function SkeletonText({ lines = 3, heading = false, label, className, ...rest }: SkeletonTextProps) {
  const count = Math.max(1, lines);
  return (
    <Status label={label} className={className} {...rest}>
      <div className="space-y-3">
        {heading ? <span className={cn(BLOCK, "h-6 w-1/2")} /> : null}
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className={cn(BLOCK, "h-4", i === count - 1 && count > 1 ? "w-3/5" : TEXT_WIDTHS[i % TEXT_WIDTHS.length])}
          />
        ))}
      </div>
    </Status>
  );
}

export interface SkeletonRowsProps extends SkeletonBaseProps {
  /** Number of rows. Default 5. */
  rows?: number;
  /** Draw a round avatar at the start of each row. */
  avatar?: boolean;
  /** Draw a right-aligned figure at the end of each row (an amount, a score). Default true. */
  figure?: boolean;
}

/** A list or a table body: rows under hairlines, a name line and a meta line each. */
export function SkeletonRows({ rows = 5, avatar = false, figure = true, label, className, ...rest }: SkeletonRowsProps) {
  return (
    <Status label={label} className={className} {...rest}>
      <div className="divide-y divide-hec-line">
        {Array.from({ length: Math.max(1, rows) }, (_, i) => (
          <div key={i} className="flex min-h-hec-target items-center gap-3 py-3">
            {avatar ? <span className={cn(BLOCK, "h-10 w-10 shrink-0 rounded-full")} /> : null}
            <div className="min-w-0 flex-1 space-y-2">
              <span className={cn(BLOCK, "h-4", i % 2 === 0 ? "w-1/2" : "w-2/5")} />
              <span className={cn(BLOCK, "h-3 w-1/3")} />
            </div>
            {figure ? <span className={cn(BLOCK, "h-4 w-20 shrink-0")} /> : null}
          </div>
        ))}
      </div>
    </Status>
  );
}

export interface SkeletonCardProps extends SkeletonBaseProps {
  /** Draw a figure block (for a Stat or a total). Default false. */
  figure?: boolean;
  /** Number of text lines. Default 2. */
  lines?: number;
}

/** A Surface-shaped placeholder: eyebrow, title, optional figure, lines. */
export function SkeletonCard({ figure = false, lines = 2, label, className, ...rest }: SkeletonCardProps) {
  return (
    <Status label={label} className={cn("rounded-hec-lg border border-hec-line bg-hec-surface p-4 sm:p-6", className)} {...rest}>
      <div className="space-y-3">
        <span className={cn(BLOCK, "h-3 w-24")} />
        <span className={cn(BLOCK, "h-6 w-3/5")} />
        {figure ? <span className={cn(BLOCK, "h-9 w-40")} /> : null}
        {Array.from({ length: Math.max(0, lines) }, (_, i) => (
          <span key={i} className={cn(BLOCK, "h-4", i === lines - 1 ? "w-2/3" : "w-full")} />
        ))}
      </div>
    </Status>
  );
}
