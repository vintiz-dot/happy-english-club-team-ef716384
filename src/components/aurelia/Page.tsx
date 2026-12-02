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

/*
 * C10 lead (R13-TEACHER N5): the shell's section strip (Layout, `.hec-strip-col`) lines up with the page under it,
 * whatever width or padding the page asks for (a reading page passing `max-w-4xl`, a page with `px-0`). The OUTERMOST
 * mounted Page measures its content column (its box less its padding) against <main>'s content box and publishes it
 * on <html>: `--hec-strip-left`, `--hec-strip-width` and `data-hec-page-fit`. Measured again when the page or <main>
 * changes size; withdrawn when the last Page leaves. Reads only; nothing is drawn by it.
 */
const mountedPages = new Set<HTMLElement>();
function publishPageColumn(): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const all = [...mountedPages].filter((p) => p.isConnected && !!p.closest("main"));
  const outer = all.find((p) => !all.some((q) => q !== p && q.contains(p)));
  const main = outer?.closest("main");
  const clear = () => {
    root.removeAttribute("data-hec-page-fit");
    root.style.removeProperty("--hec-strip-left");
    root.style.removeProperty("--hec-strip-width");
  };
  if (!outer || !main) return clear();
  const pr = outer.getBoundingClientRect();
  const pcs = getComputedStyle(outer);
  const mr = main.getBoundingClientRect();
  const mcs = getComputedStyle(main);
  const padL = parseFloat(pcs.paddingLeft) || 0;
  const padR = parseFloat(pcs.paddingRight) || 0;
  const width = pr.width - padL - padR;
  const left = pr.left + padL - (mr.left + (parseFloat(mcs.paddingLeft) || 0));
  if (!(width > 0) || !Number.isFinite(left)) return clear();
  root.style.setProperty("--hec-strip-left", `${Math.max(0, Math.round(left))}px`);
  root.style.setProperty("--hec-strip-width", `${Math.round(width)}px`);
  root.setAttribute("data-hec-page-fit", "");
}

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
    const own = React.useRef<HTMLElement | null>(null);
    const setRef = React.useCallback(
      (node: HTMLElement | null) => {
        own.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) (ref as React.MutableRefObject<HTMLElement | null>).current = node;
      },
      [ref],
    );
    React.useLayoutEffect(() => {
      const el = own.current;
      if (!el || typeof window === "undefined") return;
      mountedPages.add(el);
      publishPageColumn();
      const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => publishPageColumn()) : null;
      ro?.observe(el);
      const main = el.closest("main");
      if (main) ro?.observe(main);
      window.addEventListener("resize", publishPageColumn);
      return () => {
        ro?.disconnect();
        window.removeEventListener("resize", publishPageColumn);
        mountedPages.delete(el);
        publishPageColumn();
      };
    }, [variant, className]);
    return React.createElement(
      as,
      {
        ref: setRef,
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
