import * as React from "react";
import { cn } from "@/lib/utils";

/** How wide a page reads. */
export type PageVariant = "reading" | "workspace" | "wide" | "full";

const WIDTH: Record<PageVariant, string> = {
  /** prose, a child's report, a family letter: ~48rem */
  reading: "max-w-3xl",
  /** most portal pages: ~72rem */
  workspace: "max-w-6xl",
  /** dense staff screens, tables with many columns: 90rem */
  wide: "max-w-[90rem]",
  /** edge to edge inside the gutters (a timetable, a canvas) */
  full: "max-w-none",
};

export interface PageProps extends React.HTMLAttributes<HTMLElement> {
  /** Reading width. Default "workspace". */
  variant?: PageVariant;
  /**
   * The element. Default "div", because the app shell already renders `<main>`;
   * pass "main" only for a page that has no shell around it.
   */
  as?: "div" | "main" | "article";
  /**
   * The one entrance (fade and 8 px rise, `--hec-motion-page`), played when the
   * page mounts, never on re-render. Off under reduced motion and motion level
   * "off". Default true. To replay it on a route change, give the Page a `key`.
   */
  enter?: boolean;
}

/**
 * The frame of every Aurelia page: centred, a declared reading width, the
 * system's gutters (16 / 24 / 32 px) and its vertical rhythm between sections
 * (32 px, 48 px from `lg`). Put a `PageHeader` first and `Section`s after it.
 */
export const Page = React.forwardRef<HTMLElement, PageProps>(
  ({ variant = "workspace", as = "div", enter = true, className, children, ...rest }, ref) => {
    return React.createElement(
      as,
      {
        ref,
        className: cn(
          "mx-auto w-full min-w-0 space-y-8 px-4 pb-16 pt-6 sm:px-6 lg:space-y-12 lg:px-8 lg:pt-12",
          WIDTH[variant],
          enter && "hec-page-enter",
          className,
        ),
        ...rest,
      },
      children,
    );
  },
);
Page.displayName = "Page";
