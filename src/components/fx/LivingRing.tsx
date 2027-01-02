/**
 * LivingRing - a progress ring that remembers (Project Aurelia contract s.5).
 *
 * Ink drawn in Leaf while growing; Brass only when the caller says the thing
 * is `complete` (the ring never decides that for itself). The stroke starts at
 * twelve o'clock and runs clockwise.
 *
 * Memory: the last fraction shown for each `id` is kept in a module-level Map
 * for the page load. A re-mount with a new value draws from the old value to
 * the new one; a re-mount with the same value is simply there. The very first
 * mount of an `id` draws from 0, once. Without an `id` there is nothing to
 * remember, so every mount draws from 0 (prefer passing one).
 *
 * Motion level: "full" and "calm" draw (a draw is Ink, which calm keeps);
 * "off" shows the final ring at once. Nothing loops. The ring is a
 * `role="img"` with the caller's `label` (default "value of max"), so the
 * figure is always in words; `children` (the figure) sit in the centre.
 */
import { useEffect, useState, type ReactNode } from "react";
import { motion, type Transition } from "framer-motion";
import { cn } from "@/lib/utils";
import { easeDraw, motionDur, useMotionLevel } from "./motion";

// ---------------------------------------------------------------- pure helpers (scripts/aureliaMotion.test.ts)

/** value / max clamped to 0..1; 0 when max is not a positive number. */
export function ringFraction(value: number, max: number): number {
  if (!(max > 0) || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value / max));
}

/** Stroke width for a ring of `size` px: 4 px at 48, 8 px at 96, at most 14 px. */
export function ringStroke(size: number): number {
  return Math.max(3, Math.min(14, Math.round(size / 12)));
}

/**
 * Where a ring should start drawing from: the fraction this `id` last showed,
 * else 0. Returns `null` when there is nothing to draw (the start equals the
 * target), so the caller renders the final state with no animation.
 */
export function ringStart(memory: ReadonlyMap<string, number>, id: string | undefined, to: number): number | null {
  const from = id !== undefined && memory.has(id) ? (memory.get(id) as number) : 0;
  return Math.abs(from - to) < 0.0005 ? null : from;
}

const shown = new Map<string, number>();

/** Forget what a ring showed (the showcase's replay button; tests). Without an id, forgets every ring. */
export function forgetRing(id?: string) {
  if (id === undefined) shown.clear();
  else shown.delete(id);
}

// ---------------------------------------------------------------- component

export interface LivingRingProps {
  /** the figure the ring stands for; the caller's own number, never invented */
  value: number;
  max: number;
  /** remembers the last shown fraction under this key, so a re-mount draws from it */
  id?: string;
  /** px, 48 to 200 */
  size?: number;
  /** overrides the computed stroke width (px) */
  strokeWidth?: number;
  /** the caller decides completion: Brass only when this is true */
  complete?: boolean;
  /** what a screen reader hears; default "value of max" */
  label?: string;
  /** centred inside the ring: the figure */
  children?: ReactNode;
  className?: string;
}

export function LivingRing({
  value,
  max,
  id,
  size = 96,
  strokeWidth,
  complete = false,
  label,
  children,
  className,
}: LivingRingProps) {
  const level = useMotionLevel();
  const to = ringFraction(value, max);
  // decided once per mount: where this mount's first draw starts
  const [from] = useState<number | null>(() => ringStart(shown, id, to));

  useEffect(() => {
    if (id !== undefined) shown.set(id, to);
  }, [id, to]);

  const instant = level === "off";
  const sw = strokeWidth ?? ringStroke(size);
  const r = Math.max(1, (size - sw) / 2);
  const c = size / 2;
  const initial = instant || from === null ? false : { pathLength: from, opacity: from === 0 ? 0 : 1 };
  const transition: Transition = instant
    ? { duration: 0 }
    : {
        pathLength: { duration: motionDur.data, ease: easeDraw },
        opacity: { duration: motionDur.hover },
      };

  return (
    <span
      role="img"
      aria-label={label ?? `${value} of ${max}`}
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none" aria-hidden="true">
        {/* twelve o'clock, clockwise */}
        <g transform={`rotate(-90 ${c} ${c})`}>
          <circle cx={c} cy={c} r={r} strokeWidth={sw} className="stroke-hec-line" />
          <motion.circle
            cx={c}
            cy={c}
            r={r}
            strokeWidth={sw}
            strokeLinecap="round"
            className={complete ? "stroke-hec-brass" : "stroke-hec-leaf"}
            initial={initial}
            // a round cap would leave a dot at 0: the arc is hidden instead
            animate={{ pathLength: to, opacity: to === 0 ? 0 : 1 }}
            transition={transition}
          />
        </g>
      </svg>
      {children != null && (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-center tabular-nums text-hec-ink">
          {children}
        </span>
      )}
    </span>
  );
}
