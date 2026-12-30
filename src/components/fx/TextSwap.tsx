/**
 * TextSwap — smooth cross-fade + vertical slide morph on stateful button and
 * status labels (e.g. Save -> Saving… -> Saved, Copy -> Copied).
 *
 * Uses GPU-composited transform + opacity only (180ms), wrapped in an isolated
 * compositing group so outgoing and incoming labels never bleed.
 */
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, motionDur, useMotionLevel } from "./motion";

export interface TextSwapProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Stable key identifying the current state (e.g. "idle" | "saving" | "saved"). */
  stateKey: string;
  children: React.ReactNode;
  /** Announce changes politely to assistive tech (default false; caller can enable). */
  live?: boolean;
}

export function TextSwap({ stateKey, children, live = false, className, ...rest }: TextSwapProps) {
  const level = useMotionLevel();

  if (level === "off") {
    return (
      <span
        aria-live={live ? "polite" : undefined}
        className={cn("inline-flex items-center gap-2", className)}
        {...rest}
      >
        {children}
      </span>
    );
  }

  const calm = level === "calm";

  return (
    <span
      aria-live={live ? "polite" : undefined}
      className={cn("compositing-group relative inline-flex items-center overflow-hidden", className)}
      {...rest}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={stateKey}
          initial={calm ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={calm ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: motionDur.menu, ease }}
          className="inline-flex items-center gap-2"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
