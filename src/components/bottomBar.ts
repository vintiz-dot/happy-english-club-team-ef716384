/**
 * The phone bottom bar's height as a CSS variable (Project Aurelia T11 round 2).
 *
 *   --hec-bottom-bar   on <html>: the height in px of the fixed bottom bar now on screen (student or family),
 *                      safe-area padding included; 0px when no bar is shown (from md, or another role).
 *
 * A page whose primary button must clear the bar pads with it, e.g.
 * `pb-[calc(var(--hec-bottom-bar,0px)+1rem)]`, or places a sticky action at `bottom: var(--hec-bottom-bar)`.
 * The shell's <main> already pads by it (Layout). The early band's bar is the tallest (72 px buttons with two
 * lines of label), which is why this is measured and not a constant.
 */
import { useEffect, type RefObject } from "react";

export const BOTTOM_BAR_VAR = "--hec-bottom-bar";

/** `shown` (optional): pass what decides whether the bar element is rendered, so the hook measures it again. */
export function useBottomBarHeight(ref: RefObject<HTMLElement | null>, shown: boolean = true): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof document === "undefined") return;
    const root = document.documentElement;
    const set = () => root.style.setProperty(BOTTOM_BAR_VAR, `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    window.addEventListener("resize", set);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", set);
      root.style.removeProperty(BOTTOM_BAR_VAR);
    };
  }, [ref, shown]);
}
