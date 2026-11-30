/**
 * A lesson's state, faded in ONCE when it changes (a register saved, a lesson starting, a register opening).
 * Never on a re-render with the same state, never on the first time this state is shown.
 *
 * With `memoryId` (the lesson's id) the last state shown is remembered for the tab, across mounts and pages
 * (module memory, like LivingRing): so a row that MOVES when its state changes (the attendance page's "Needs
 * you" row arriving in "Done today" after its save, which mounts it in another list) still fades in once,
 * because the state it last showed was another one (R4 Minor 8: that fade never played). A revisit with the
 * same state shows it at once. Without `memoryId` the state shown at mount counts as the last one.
 *
 * Motion budget (DESIGN_CONTRACT s.3, teacher: nothing above `tab` on a repeated task): opacity only,
 * `motionDur.tab` (200 ms) at Full, `motionDur.hover` (140 ms) at Calm, nothing at Off (which the OS
 * reduced-motion request forces). It never hides the state: the value is in the DOM from the first frame.
 * Presentational: it reads no data.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ease, motionDur, useMotionLevel } from "@/components/fx";
import { cn } from "@/lib/utils";

/** The last state shown per lesson in this tab (keys like "lesson:<id>"). Strings only, never a name. */
const lastShown = new Map<string, string>();

export function StateChange({
  stateKey,
  memoryId,
  children,
  className,
}: {
  /** What the state is, as a string ("held:open", "in_progress:shut"). A new value is a change. */
  stateKey: string;
  /** Remember the last shown state under this id across mounts (a lesson's id). */
  memoryId?: string;
  children: ReactNode;
  className?: string;
}) {
  const level = useMotionLevel();
  const firstKey = useRef(memoryId ? lastShown.get(memoryId) ?? stateKey : stateKey);
  // A change: the state differs from the one last shown (this tab's memory, or the one at mount).
  const changed = firstKey.current !== stateKey;
  useEffect(() => {
    if (!memoryId) return;
    lastShown.set(memoryId, stateKey);
  }, [memoryId, stateKey]);
  const duration = level === "calm" ? motionDur.hover : motionDur.tab;
  return (
    <motion.span
      // Keyed by the state, so a re-render with the same state does not replay; a new state mounts once.
      key={stateKey}
      className={cn("inline-flex max-w-full", className)}
      initial={changed && level !== "off" ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ duration, ease }}
    >
      {children}
    </motion.span>
  );
}
