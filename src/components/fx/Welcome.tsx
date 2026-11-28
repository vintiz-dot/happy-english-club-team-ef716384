/**
 * Welcome - the day's first arrival on a landing page (Aurelia contract s.5).
 *
 * On the first arrival of the Hanoi day for this person and `scope`
 * (`useFirstArrival` from ./Arrive), the brand `mark` fades in and settles
 * from 0.96, then each headline line rises 8 px in order; the whole thing is
 * done within 600 ms. Every other visit that day, everything is simply there.
 *
 * `children` (the rest of the header: description, actions, the page) are
 * NEVER delayed, hidden or animated, and everything is interactive from the
 * first frame: no entrance sets `pointer-events: none`.
 *
 * Motion level: "full" as above; "calm" fades the mark and the lines together
 * with no rise, no scale and no order; "off" renders at once.
 *
 *   <Welcome scope="family-home" userId={user.id} mark={<img src="/logo.svg" alt="" />}
 *            lines={["Good morning,", "Lan"]}>
 *     <p>Two lessons this week.</p>
 *   </Welcome>
 */
import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useFirstArrival } from "./Arrive";
import { ease, useMotionLevel } from "./motion";

// ---------------------------------------------------------------- pure helper (scripts/aureliaMotion.test.ts)

export interface WelcomeBeat {
  delay: number;
  duration: number;
}

/** Each part's own entrance, seconds. */
export const WELCOME_ITEM = 0.24;
/** The whole sequence finishes within this, seconds. */
export const WELCOME_BUDGET = 0.6;

/**
 * The order of the first arrival: the mark at 0, then the lines one after
 * another, the gap shrinking so that the last line still finishes within
 * `budget`. With no mark the first line starts at 0.
 */
export function welcomeSequence(
  lineCount: number,
  hasMark: boolean,
  budget: number = WELCOME_BUDGET,
  item: number = WELCOME_ITEM,
): { mark: WelcomeBeat | null; lines: WelcomeBeat[] } {
  const n = Math.max(0, Math.floor(lineCount));
  const first = hasMark ? Math.min(0.12, Math.max(0, budget - item)) : 0;
  const lastLatest = Math.max(first, budget - item);
  const gap = n > 1 ? Math.min(0.08, (lastLatest - first) / (n - 1)) : 0;
  return {
    mark: hasMark ? { delay: 0, duration: item } : null,
    lines: Array.from({ length: n }, (_, i) => ({ delay: first + i * gap, duration: item })),
  };
}

// ---------------------------------------------------------------- component

export interface WelcomeProps {
  /** which page this is, for the once-a-day record (e.g. "family-home") */
  scope: string;
  /** the signed-in person; the record is per person and device */
  userId: string | null | undefined;
  /** the brand mark (decorative: give an <img> alt="") */
  mark?: ReactNode;
  /** the headline, one entry per line, read as one heading */
  lines: ReactNode[];
  /** heading level for the lines */
  as?: "h1" | "h2";
  /** classes for the heading; default: the display serif */
  headingClassName?: string;
  className?: string;
  /** the rest of the header: never delayed */
  children?: ReactNode;
}

export function Welcome({ scope, userId, mark, lines, as = "h1", headingClassName, className, children }: WelcomeProps) {
  const first = useFirstArrival(scope, userId);
  const level = useMotionLevel();
  const play = first && level !== "off";
  const calm = level === "calm";
  const seq = welcomeSequence(lines.length, mark != null);
  const Heading = as;

  return (
    <header className={cn("space-y-3", className)}>
      {mark != null && (
        <motion.div
          aria-hidden="true"
          className="inline-flex"
          initial={play ? (calm ? { opacity: 0 } : { opacity: 0, scale: 0.96 }) : false}
          animate={{ opacity: 1, scale: 1 }}
          transition={play && seq.mark ? { delay: calm ? 0 : seq.mark.delay, duration: seq.mark.duration, ease } : { duration: 0 }}
        >
          {mark}
        </motion.div>
      )}
      <Heading className={cn("break-words font-display text-hec-display font-medium text-hec-ink", headingClassName)}>
        {lines.map((line, i) => (
          <motion.span
            key={i}
            className="block"
            initial={play ? (calm ? { opacity: 0 } : { opacity: 0, y: 8 }) : false}
            animate={{ opacity: 1, y: 0 }}
            transition={play ? { delay: calm ? 0 : seq.lines[i].delay, duration: seq.lines[i].duration, ease } : { duration: 0 }}
          >
            {line}
            {/* a space for the heading's spoken text; collapsed at the end of a block line */}
            {i < lines.length - 1 ? " " : null}
          </motion.span>
        ))}
      </Heading>
      {children}
    </header>
  );
}
