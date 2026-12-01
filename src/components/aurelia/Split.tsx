import * as React from "react";
import { cn } from "@/lib/utils";

/** Column proportions once the two columns sit side by side: 8 + 4 (default) or 7 + 5 of twelve. */
export type SplitRatio = "8-4" | "7-5";

/**
 * Which column comes first while the two stack, below `stackBelow`. Required: a
 * phone reads one column, and someone has to decide what a thumb meets first.
 */
export type SplitPhoneOrder = "main-first" | "aside-first";

/**
 * The width from which the two columns sit side by side: `lg` (1024 px, the default) or `xl` (1280 px), for an
 * aside whose rows need more than a third of a 1024 px page (C4, R7-ADMIN Major H4: the admin home's Today column
 * was about 190 px at 1024 and broke a class name inside a word).
 */
export type SplitBreakpoint = "lg" | "xl";

export interface SplitProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** The column that carries the page's job. */
  main: React.ReactNode;
  /** Context, a summary, the next step. Rendered as `<aside>`. */
  aside: React.ReactNode;
  /** Required: what comes first on a phone. The DOM follows this order, so a screen reader hears the same. */
  phoneOrder: SplitPhoneOrder;
  /** Default "8-4". */
  ratio?: SplitRatio;
  /** Accessible name of the aside ("Summary", "This month"). */
  asideLabel?: string;
  /** Once side by side, the aside stays in view while the main column scrolls. */
  stickyAside?: boolean;
  /** Default "lg": side by side from 1024 px, one column below, as every page had it. */
  stackBelow?: SplitBreakpoint;
}

// Written out per breakpoint: Tailwind reads class names from the source text, so none is assembled at run time.
const GRID: Record<SplitBreakpoint, string> = {
  lg: "lg:grid-cols-12 lg:gap-12",
  xl: "xl:grid-cols-12 xl:gap-12",
};
const MAIN_PLACE: Record<SplitBreakpoint, string> = {
  lg: "lg:col-start-1 lg:row-start-1",
  xl: "xl:col-start-1 xl:row-start-1",
};
const ASIDE_PLACE: Record<SplitBreakpoint, string> = {
  lg: "lg:row-start-1",
  xl: "xl:row-start-1",
};
const MAIN_COLS: Record<SplitBreakpoint, Record<SplitRatio, string>> = {
  lg: { "8-4": "lg:col-span-8", "7-5": "lg:col-span-7" },
  xl: { "8-4": "xl:col-span-8", "7-5": "xl:col-span-7" },
};
const ASIDE_COLS: Record<SplitBreakpoint, Record<SplitRatio, string>> = {
  lg: { "8-4": "lg:col-span-4 lg:col-start-9", "7-5": "lg:col-span-5 lg:col-start-8" },
  xl: { "8-4": "xl:col-span-4 xl:col-start-9", "7-5": "xl:col-span-5 xl:col-start-8" },
};
const STICKY: Record<SplitBreakpoint, string> = {
  lg: "lg:sticky lg:top-24 lg:self-start",
  xl: "xl:sticky xl:top-24 xl:self-start",
};

/**
 * Two-column editorial grid. One column below `stackBelow` (default `lg`), in
 * `phoneOrder`; from there, main on the left and aside on the right whatever
 * the phone order (the columns are placed by grid position, not by `order`, so
 * focus and reading order follow the DOM).
 */
export const Split = React.forwardRef<HTMLDivElement, SplitProps>(
  (
    { main, aside, phoneOrder, ratio = "8-4", asideLabel, stickyAside = false, stackBelow = "lg", className, ...rest },
    ref,
  ) => {
    const mainEl = (
      <div key="main" className={cn("min-w-0 space-y-8", MAIN_PLACE[stackBelow], MAIN_COLS[stackBelow][ratio])}>
        {main}
      </div>
    );
    const asideEl = (
      <aside
        key="aside"
        aria-label={asideLabel}
        className={cn(
          "min-w-0 space-y-6",
          ASIDE_PLACE[stackBelow],
          ASIDE_COLS[stackBelow][ratio],
          stickyAside && STICKY[stackBelow],
        )}
      >
        {aside}
      </aside>
    );
    return (
      <div ref={ref} className={cn("grid min-w-0 grid-cols-1 gap-8", GRID[stackBelow], className)} {...rest}>
        {phoneOrder === "aside-first" ? [asideEl, mainEl] : [mainEl, asideEl]}
      </div>
    );
  },
);
Split.displayName = "Split";
