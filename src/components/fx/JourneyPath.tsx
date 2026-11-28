/**
 * JourneyPath - an ordered path of steps with one ink line (Aurelia contract s.5).
 *
 * An `<ol>`: done steps carry an ink tick, the current step is a filled brass
 * node with a quiet ring (`aria-current="step"`), next and later steps are
 * outlined and numbered by position, or by the step's own `marker` (a level number) when it has one. The line from the first step to the current one draws once along
 * its path (`pathLength`, `motionDur.data`, `easeDraw`), segment by segment.
 *
 * Memory: with an `id`, the furthest point drawn is kept for the page load, so
 * a re-mount with the same steps is simply there, and advancing one step draws
 * only the new segment (and the new tick). Without an `id`, each mount draws
 * from the first step.
 *
 * `orientation="auto"` is vertical on a phone and horizontal from the `sm`
 * breakpoint, in CSS only (no resize listener). Titles wrap; never truncated.
 *
 * Motion level: "full" draws, and the current node's ring breathes slowly
 * (opacity only) while it holds a loop slot. "calm" draws, no breath. "off"
 * shows the final path at once. Each step's state is in words for a screen
 * reader ("Done", "Current step", "Next", "Later").
 */
import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { easeDraw, motionDur, useLoopSlot, useMotionLevel } from "./motion";

export type JourneyStepState = "done" | "current" | "next" | "later";

export interface JourneyStep {
  id: string;
  title: ReactNode;
  caption?: ReactNode;
  state: JourneyStepState;
  /**
   * What a next or later node shows inside it instead of its position in the list (a level number, a unit number).
   * Short: one to three characters. Unset: the position (1, 2, 3...), as before. Done nodes keep their tick and the
   * current node its brass fill whatever is set here.
   */
  marker?: string | number;
}

export interface JourneyPathProps {
  steps: JourneyStep[];
  /** "auto": vertical below `sm`, horizontal from `sm` */
  orientation?: "auto" | "horizontal" | "vertical";
  /** remembers how far the line was drawn, so a re-mount does not replay it */
  id?: string;
  /** a name for the list, e.g. "Unit 4 journey" */
  label?: string;
  /** words a screen reader hears for each state; defaults are English */
  stateWords?: Partial<Record<JourneyStepState, string>>;
  className?: string;
}

// ---------------------------------------------------------------- pure helpers (scripts/aureliaMotion.test.ts)

export interface JourneyProgress {
  /** the step the drawn line reaches (segments 0 .. lineEnd - 1 are drawn) */
  lineEnd: number;
  /** steps below this index are done and drawn; the current step's index, or the count of leading done steps */
  reach: number;
}

/** How far a journey has come. The current step wins; without one, the line ends on the last leading done step. */
export function journeyProgress(states: readonly JourneyStepState[]): JourneyProgress {
  const current = states.indexOf("current");
  if (current >= 0) return { lineEnd: current, reach: current };
  let done = 0;
  while (done < states.length && states[done] === "done") done++;
  return { lineEnd: Math.max(0, done - 1), reach: done };
}

/**
 * Delay and duration (seconds) for segment `index` when the line grows from
 * `fromEnd` to `toEnd` within `total` seconds: the new segments draw one after
 * another and share the time equally. A segment outside the new part gets 0/0.
 */
export function segmentTiming(index: number, fromEnd: number, toEnd: number, total: number): { delay: number; duration: number } {
  const count = toEnd - fromEnd;
  if (count <= 0 || index < fromEnd || index >= toEnd) return { delay: 0, duration: 0 };
  const each = total / count;
  return { delay: (index - fromEnd) * each, duration: each };
}

const remembered = new Map<string, JourneyProgress>();

/** Forget how far a journey was drawn (the showcase's replay button; tests). Without an id, forgets all. */
export function forgetJourney(id?: string) {
  if (id === undefined) remembered.clear();
  else remembered.delete(id);
}

// ---------------------------------------------------------------- layout classes per orientation

const LAYOUT = {
  vertical: {
    list: "flex flex-col",
    item: "relative flex min-w-0 flex-row items-start gap-3 pb-6 last:pb-0",
    connector: "absolute left-[13px] top-7 bottom-0 h-auto w-[2px]",
    lineV: "block",
    lineH: "hidden",
  },
  horizontal: {
    list: "flex flex-row",
    item: "relative flex min-w-0 flex-1 flex-col items-start gap-2 pb-0 pr-3 last:pr-0",
    connector: "absolute left-7 right-0 top-[13px] bottom-auto h-[2px] w-auto",
    lineV: "hidden",
    lineH: "block",
  },
  auto: {
    list: "flex flex-col sm:flex-row",
    item: "relative flex min-w-0 flex-row items-start gap-3 pb-6 last:pb-0 sm:flex-1 sm:flex-col sm:gap-2 sm:pb-0 sm:pr-3 sm:last:pr-0",
    connector:
      "absolute left-[13px] top-7 bottom-0 h-auto w-[2px] sm:left-7 sm:right-0 sm:top-[13px] sm:bottom-auto sm:h-[2px] sm:w-auto",
    lineV: "block sm:hidden",
    lineH: "hidden sm:block",
  },
} as const;

const DEFAULT_WORDS: Record<JourneyStepState, string> = {
  done: "Done",
  current: "Current step",
  next: "Next",
  later: "Later",
};

// ---------------------------------------------------------------- parts

function CurrentNode() {
  const ref = useRef<HTMLSpanElement>(null);
  const breathing = useLoopSlot(ref);
  return (
    <span ref={ref} aria-hidden="true" className="relative flex h-7 w-7 shrink-0 items-center justify-center">
      {/* the quiet ring: still, or a slow opacity breath while it holds a loop slot */}
      <motion.span
        className="absolute -inset-1 rounded-full border-2 border-hec-brass/40"
        animate={breathing ? { opacity: [0.45, 1, 0.45] } : { opacity: 1 }}
        transition={breathing ? { duration: 3.2, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}
      />
      <span className="h-7 w-7 rounded-full bg-hec-brass-fill shadow-hec-1" />
    </span>
  );
}

function DoneNode({ animateTick, delay, instant }: { animateTick: boolean; delay: number; instant: boolean }) {
  const draw = animateTick && !instant;
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-hec-ink bg-hec-surface text-hec-ink"
    >
      <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <motion.path
          d="M5 12.5l4.5 4.5L19 7.5"
          initial={draw ? { pathLength: 0, opacity: 0 } : false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={draw ? { delay, duration: motionDur.tab, ease: easeDraw } : { duration: 0 }}
        />
      </svg>
    </span>
  );
}

function OpenNode({ number, later }: { number: string | number; later: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-hec-surface text-hec-caption tabular-nums",
        later ? "border border-hec-line text-hec-ink-soft" : "border-2 border-hec-line-strong text-hec-ink",
      )}
    >
      {number}
    </span>
  );
}

// ---------------------------------------------------------------- component

export function JourneyPath({ steps, orientation = "auto", id, label, stateWords, className }: JourneyPathProps) {
  const level = useMotionLevel();
  const instant = level === "off";
  const layout = LAYOUT[orientation];
  const words = { ...DEFAULT_WORDS, ...stateWords };
  const progress = journeyProgress(steps.map((s) => s.state));

  // where this mount started (from memory), and where the line stood at the last commit
  const mountBase = useRef<JourneyProgress | null>(null);
  if (mountBase.current === null) {
    mountBase.current = (id !== undefined && remembered.get(id)) || { lineEnd: 0, reach: 0 };
  }
  const base = mountBase.current as JourneyProgress;
  const lastCommitted = useRef<JourneyProgress>(base);

  useEffect(() => {
    lastCommitted.current = progress;
    if (id !== undefined) remembered.set(id, progress);
  }, [id, progress.lineEnd, progress.reach]); // eslint-disable-line react-hooks/exhaustive-deps

  const fromEnd = Math.min(lastCommitted.current.lineEnd, progress.lineEnd);

  return (
    <ol aria-label={label} className={cn(layout.list, className)}>
      {steps.map((step, i) => {
        const isLast = i === steps.length - 1;
        const drawn = i < progress.lineEnd;
        const timing = segmentTiming(i, fromEnd, progress.lineEnd, motionDur.data);
        // a segment already drawn when this mount began starts drawn; a new one starts empty
        const segmentInitial = instant || i < base.lineEnd ? false : { pathLength: 0 };
        const segmentTransition = instant ? { duration: 0 } : { delay: timing.delay, duration: timing.duration || motionDur.tab, ease: easeDraw };
        // a tick is new when the step was not yet done where this mount began
        const tickIsNew = i >= base.reach;
        // and it draws when the line arrives at its node (the end of the segment before it, if that one is new)
        const arrival = i === 0 ? null : segmentTiming(i - 1, fromEnd, progress.lineEnd, motionDur.data);
        const tickAt = arrival ? arrival.delay + arrival.duration : 0;
        return (
          <li key={step.id} aria-current={step.state === "current" ? "step" : undefined} className={layout.item}>
            {!isLast && (
              <span aria-hidden="true" className={cn("pointer-events-none", layout.connector)}>
                {/* vertical form */}
                <svg className={cn("absolute inset-0 h-full w-full overflow-visible", layout.lineV)} fill="none">
                  <line x1="50%" y1="0" x2="50%" y2="100%" strokeWidth={2} className="stroke-hec-line" />
                  <motion.line
                    x1="50%"
                    y1="0"
                    x2="50%"
                    y2="100%"
                    strokeWidth={2}
                    className="stroke-hec-ink"
                    initial={segmentInitial}
                    animate={{ pathLength: drawn ? 1 : 0, opacity: drawn ? 1 : 0 }}
                    transition={segmentTransition}
                  />
                </svg>
                {/* horizontal form */}
                <svg className={cn("absolute inset-0 h-full w-full overflow-visible", layout.lineH)} fill="none">
                  <line x1="0" y1="50%" x2="100%" y2="50%" strokeWidth={2} className="stroke-hec-line" />
                  <motion.line
                    x1="0"
                    y1="50%"
                    x2="100%"
                    y2="50%"
                    strokeWidth={2}
                    className="stroke-hec-ink"
                    initial={segmentInitial}
                    animate={{ pathLength: drawn ? 1 : 0, opacity: drawn ? 1 : 0 }}
                    transition={segmentTransition}
                  />
                </svg>
              </span>
            )}
            {step.state === "done" ? (
              <DoneNode animateTick={tickIsNew} delay={tickAt} instant={instant} />
            ) : step.state === "current" ? (
              <CurrentNode />
            ) : (
              <OpenNode number={step.marker ?? i + 1} later={step.state === "later"} />
            )}
            <span className="min-w-0 pt-0.5">
              <span className="sr-only">{`${words[step.state]}: `}</span>
              <span
                className={cn(
                  "block break-words text-hec-small font-medium",
                  step.state === "later" ? "text-hec-ink-soft" : "text-hec-ink",
                )}
              >
                {step.title}
              </span>
              {step.caption != null && <span className="mt-0.5 block break-words text-hec-caption text-hec-ink-soft">{step.caption}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
