/**
 * DataReveal and CountTo - data that arrives as you reach it (Aurelia contract s.5).
 *
 * DataReveal shows its children once, the first time at least 30 % of them is
 * in view (or 30 % of the viewport is filled by them, for a tall block):
 * opacity and a clip-path inset that opens from the bottom (default) or from
 * the left, over `motionDur.data`. Where IntersectionObserver is missing the
 * children are simply shown. With an `id`, a block already revealed this page
 * load is shown at once when it re-mounts. The children stay in the DOM and
 * readable by a screen reader the whole time, and nothing blocks input.
 *   full  opacity + clip   calm  opacity only   off  shown at once
 *
 * CountTo shows a figure moving from the value it last showed for the same
 * `id` (module memory, for the page load) to the new one. A first mount with
 * nothing remembered shows the figure at once, unless `from` is given (the
 * one sanctioned count from zero is AchievementReveal's xp, a figure the
 * caller already holds). There is deliberately no "money" kind: money is
 * never animated. A formatter whose output looks like money (₫, VND, a
 * standalone đ) is warned about in development and rendered plainly.
 *   full and calm  count over `motionDur.data`   off  the figure at once
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./AnimatedNumber";
import { easeDraw, motionDur, useMotionLevel } from "./motion";

// ---------------------------------------------------------------- pure helpers (scripts/aureliaMotion.test.ts)

export type RevealFrom = "bottom" | "left";

/** The clip-path a hidden block starts from. Percent units throughout, so framer-motion can interpolate it. */
export function revealClip(from: RevealFrom): string {
  return from === "left" ? "inset(0% 100% 0% 0%)" : "inset(100% 0% 0% 0%)";
}
export const REVEAL_OPEN = "inset(0% 0% 0% 0%)";

/** True when an intersection counts as "in view": 30 % of the block, or a block filling 30 % of the viewport. */
export function revealInView(ratio: number, visibleHeight: number, viewportHeight: number, threshold = 0.3): boolean {
  if (ratio >= threshold) return true;
  return viewportHeight > 0 && visibleHeight >= viewportHeight * threshold;
}

/** A formatted figure that reads as money. A standalone "đ" counts; the đ inside a word (điểm) does not. */
export function looksLikeMoney(text: string): boolean {
  return /₫|VND/i.test(text) || /(^|[\s\d.,])đ($|[\s.,)])/i.test(text);
}

/** Where a count starts: the remembered value for `id`, else `from`, else the value itself (no count). */
export function countStart(memory: ReadonlyMap<string, number>, id: string | undefined, value: number, from?: number): number {
  if (id !== undefined && memory.has(id)) return memory.get(id) as number;
  return from ?? value;
}

const revealed = new Set<string>();
const counted = new Map<string, number>();

/** Forget remembered reveals and counts (the showcase's replay button; tests). */
export function forgetDataReveal(id?: string) {
  if (id === undefined) {
    revealed.clear();
    counted.clear();
  } else {
    revealed.delete(id);
    counted.delete(id);
  }
}

// ---------------------------------------------------------------- DataReveal

export interface DataRevealProps {
  children: ReactNode;
  /** the edge the reveal opens from */
  from?: RevealFrom;
  /** remembers the reveal for the page load, so a re-mount is simply there */
  id?: string;
  className?: string;
}

export function DataReveal({ children, from = "bottom", id, className }: DataRevealProps) {
  const level = useMotionLevel();
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<boolean>(
    () => level === "off" || typeof IntersectionObserver === "undefined" || (id !== undefined && revealed.has(id)),
  );
  // whether this mount started hidden (only then is there an entrance)
  const [startedHidden] = useState(() => !shown);

  useEffect(() => {
    if (shown) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        const e = entries[entries.length - 1];
        if (!e || !e.isIntersecting) return;
        const viewport = e.rootBounds?.height ?? window.innerHeight;
        if (revealInView(e.intersectionRatio, e.intersectionRect.height, viewport)) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: [0, 0.1, 0.2, 0.3] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);

  useEffect(() => {
    if (shown && id !== undefined) revealed.add(id);
  }, [shown, id]);

  const animateIt = startedHidden && level !== "off";
  const withClip = level === "full";
  const hidden = withClip ? { opacity: 0, clipPath: revealClip(from) } : { opacity: 0 };
  const open = withClip ? { opacity: 1, clipPath: REVEAL_OPEN } : { opacity: 1 };

  return (
    <motion.div
      ref={ref}
      className={cn(className)}
      initial={animateIt ? hidden : false}
      animate={shown || !animateIt ? open : hidden}
      transition={animateIt ? { duration: motionDur.data, ease: easeDraw } : { duration: 0 }}
    >
      {children}
    </motion.div>
  );
}

// ---------------------------------------------------------------- CountTo

export type CountKind = "count" | "points" | "percent" | "duration";

const DEFAULT_FORMAT: Record<CountKind, (n: number) => string> = {
  count: (n) => Math.round(n).toLocaleString(),
  points: (n) => Math.round(n).toLocaleString(),
  percent: (n) => `${Math.round(n)}%`,
  /** minutes, unless the caller formats it */
  duration: (n) => `${Math.round(n)} min`,
};

export interface CountToProps {
  value: number;
  /** what the figure is; there is no money kind, on purpose */
  kind: CountKind;
  /** remembers the last shown value for the page load, so a re-mount counts from it */
  id?: string;
  /** where the first mount starts when nothing is remembered; omitted = the figure is simply there */
  from?: number;
  format?: (n: number) => string;
  /** seconds; default motionDur.data */
  duration?: number;
  className?: string;
}

export function CountTo({ value, kind, id, from, format, duration = motionDur.data, className }: CountToProps) {
  const level = useMotionLevel();
  const fmt = format ?? DEFAULT_FORMAT[kind];
  const [start] = useState(() => countStart(counted, id, value, from));
  const money = looksLikeMoney(fmt(value));

  useEffect(() => {
    if (id !== undefined) counted.set(id, value);
  }, [id, value]);

  useEffect(() => {
    if (money && import.meta.env?.DEV) {
      console.warn(`CountTo was given a money figure ("${fmt(value)}"). Money is never animated: render it with Money, plainly.`);
    }
  }, [money]); // eslint-disable-line react-hooks/exhaustive-deps

  if (money || level === "off") return <span className={cn("tabular-nums", className)}>{fmt(value)}</span>;
  // the moving figure is for the eye; a screen reader hears the final figure only
  return (
    <span className="whitespace-nowrap">
      <span aria-hidden="true">
        <AnimatedNumber value={value} startAt={start} duration={duration * 1000} format={fmt} className={className} />
      </span>
      <span className="sr-only">{fmt(value)}</span>
    </span>
  );
}
