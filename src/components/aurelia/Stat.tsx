import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { TextLink } from "./TextLink";
import type { ActionSpec } from "./shared";

/** Which way a comparison went. Drawn as a small ink arrow; the WORDS carry the meaning. */
export type StatDirection = "up" | "down" | "same";

export interface StatProps extends React.HTMLAttributes<HTMLDivElement> {
  /** What is counted: "Children present", "Collected". */
  label: React.ReactNode;
  /**
   * The figure, ALREADY FORMATTED by the caller (a count, or `<Money amount={...} />`).
   * Stat never computes, rounds or animates it.
   */
  value: React.ReactNode;
  /** Unit after the figure when it is not part of it: "lessons", "%". */
  unit?: React.ReactNode;
  /** The period the figure covers: "November", "This term". */
  period?: React.ReactNode;
  /**
   * The comparison as a sentence with its direction word: "Up 3 on October".
   * Never colour alone, never invented: leave it out when the data has none.
   */
  comparison?: React.ReactNode;
  /** Draws an arrow beside `comparison`. The arrow is ink, not green or red. */
  direction?: StatDirection;
  /** A quiet note under everything: "Excludes free trial lessons". */
  hint?: React.ReactNode;
  /** One link to the detail behind the figure. */
  action?: ActionSpec;
}

/** Inside a StatRow a Stat is a `<dt>` / `<dd>` pair; alone it is a group of paragraphs. */
const InList = React.createContext(false);

const ARROW: Record<StatDirection, typeof Minus> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  same: Minus,
};

/**
 * One key figure, inline (not a big card): label, the number in the sans
 * figure size with tabular digits, then period, comparison, hint and a link.
 */
export const Stat = React.forwardRef<HTMLDivElement, StatProps>(
  ({ label, value, unit, period, comparison, direction, hint, action, className, ...rest }, ref) => {
    const inList = React.useContext(InList);
    const Label = inList ? "dt" : "p";
    const Value = inList ? "dd" : "p";
    const Extra = inList ? "dd" : "div";
    const Icon = direction ? ARROW[direction] : null;
    return (
      <div ref={ref} className={cn("flex min-w-0 flex-col gap-1", className)} {...rest}>
        <Label className="min-w-0 whitespace-normal break-words text-hec-small font-medium text-hec-ink-soft">
          {label}
        </Label>
        <Value className="flex flex-wrap items-baseline gap-x-2 text-hec-ink">
          <span className="whitespace-nowrap text-hec-figure font-semibold tabular-nums">{value}</span>
          {unit ? <span className="text-hec-small text-hec-ink-soft">{unit}</span> : null}
        </Value>
        {period || comparison ? (
          <Extra className="flex flex-wrap items-center gap-x-3 gap-y-1 text-hec-small text-hec-ink-soft">
            {period ? <span className="text-hec-ink-faint">{period}</span> : null}
            {comparison ? (
              <span className="inline-flex min-w-0 items-center gap-1 tabular-nums">
                {Icon ? <Icon aria-hidden="true" className="h-4 w-4 shrink-0" /> : null}
                <span className="min-w-0 whitespace-normal break-words">{comparison}</span>
              </span>
            ) : null}
          </Extra>
        ) : null}
        {hint ? <Extra className="text-hec-caption text-hec-ink-faint">{hint}</Extra> : null}
        {action ? (
          <Extra>
            <TextLink to={action.to} href={action.href} onClick={action.onClick} arrow>
              {action.label}
            </TextLink>
          </Extra>
        ) : null}
      </div>
    );
  },
);
Stat.displayName = "Stat";

export interface StatRowProps extends React.HTMLAttributes<HTMLDListElement> {
  /** Stats per row from `lg`. Default 4. */
  columns?: 2 | 3 | 4;
  /**
   * Stats per row on a phone. Default 2; use 1 when a value is money or long
   * (a VND amount does not fit half of a 375 px screen at the figure size).
   */
  phoneColumns?: 1 | 2;
}

const LG_COLS: Record<2 | 3 | 4, string> = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
};
const SM_COLS: Record<2 | 3 | 4, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2",
};

/**
 * A row of Stats as a description list, each one under a hairline: the
 * editorial way to show four figures without four boxes.
 */
export const StatRow = React.forwardRef<HTMLDListElement, StatRowProps>(
  ({ columns = 4, phoneColumns = 2, className, children, ...rest }, ref) => {
    return (
      <InList.Provider value={true}>
        <dl
          ref={ref}
          className={cn(
            "grid min-w-0 gap-x-6 gap-y-8",
            phoneColumns === 1 ? "grid-cols-1" : "grid-cols-2",
            SM_COLS[columns],
            LG_COLS[columns],
            "[&>*]:border-t [&>*]:border-hec-line [&>*]:pt-4",
            className,
          )}
          {...rest}
        >
          {children}
        </dl>
      </InList.Provider>
    );
  },
);
StatRow.displayName = "StatRow";
