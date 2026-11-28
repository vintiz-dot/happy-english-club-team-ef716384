import * as React from "react";
import { cn } from "@/lib/utils";

/** Column proportions from `lg`: 8 + 4 (default) or 7 + 5 of twelve. */
export type SplitRatio = "8-4" | "7-5";

/**
 * Which column comes first below `lg`, where the two stack. Required: a
 * phone reads one column, and someone has to decide what a thumb meets first.
 */
export type SplitPhoneOrder = "main-first" | "aside-first";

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
  /** From `lg` the aside stays in view while the main column scrolls. */
  stickyAside?: boolean;
}

const MAIN_COLS: Record<SplitRatio, string> = {
  "8-4": "lg:col-span-8",
  "7-5": "lg:col-span-7",
};
const ASIDE_COLS: Record<SplitRatio, string> = {
  "8-4": "lg:col-span-4 lg:col-start-9",
  "7-5": "lg:col-span-5 lg:col-start-8",
};

/**
 * Two-column editorial grid. One column below `lg`, in `phoneOrder`; from
 * `lg`, main on the left and aside on the right whatever the phone order (the
 * columns are placed by grid position, not by `order`, so focus and reading
 * order follow the DOM).
 */
export const Split = React.forwardRef<HTMLDivElement, SplitProps>(
  ({ main, aside, phoneOrder, ratio = "8-4", asideLabel, stickyAside = false, className, ...rest }, ref) => {
    const mainEl = (
      <div key="main" className={cn("min-w-0 space-y-8 lg:col-start-1 lg:row-start-1", MAIN_COLS[ratio])}>
        {main}
      </div>
    );
    const asideEl = (
      <aside
        key="aside"
        aria-label={asideLabel}
        className={cn(
          "min-w-0 space-y-6 lg:row-start-1",
          ASIDE_COLS[ratio],
          stickyAside && "lg:sticky lg:top-24 lg:self-start",
        )}
      >
        {aside}
      </aside>
    );
    return (
      <div
        ref={ref}
        className={cn("grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12", className)}
        {...rest}
      >
        {phoneOrder === "aside-first" ? [asideEl, mainEl] : [mainEl, asideEl]}
      </div>
    );
  },
);
Split.displayName = "Split";
