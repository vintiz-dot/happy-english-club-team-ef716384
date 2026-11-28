/**
 * A lesson's state, faded in ONCE when it changes while the teacher is looking
 * (a register saved, a lesson starting, a register opening). Never on the first
 * render, never on a re-render with the same state, never on a revisit: the
 * state that was there when the component mounted is shown at once.
 *
 * Motion budget (DESIGN_CONTRACT s.3, teacher: nothing above `tab` on a
 * repeated task): opacity only, `motionDur.tab` (200 ms), and nothing at all
 * when the motion level is off (which the OS reduced-motion request forces).
 * Presentational: it reads no data.
 */
import { useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ease, motionDur, useMotionLevel } from "@/components/fx";
import { cn } from "@/lib/utils";

export function StateChange({
  stateKey,
  children,
  className,
}: {
  /** What the state is, as a string ("held", "in_progress:open"). A new value is a change. */
  stateKey: string;
  children: ReactNode;
  className?: string;
}) {
  const level = useMotionLevel();
  const firstKey = useRef(stateKey);
  // Once the state has moved away from the one shown at mount, each new state fades in once
  // (keyed below, so a re-render with the same key does not replay it).
  const changed = firstKey.current !== stateKey;
  return (
    <motion.span
      key={stateKey}
      className={cn("inline-flex max-w-full", className)}
      initial={changed && level !== "off" ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ duration: motionDur.tab, ease }}
    >
      {children}
    </motion.span>
  );
}
