/**
 * IconSwap — scale + opacity + subtle rotation morph whenever stateful icons
 * toggle (theme switch, play/pause, mute, copy/check, password visibility,
 * menu/close) instead of instant swaps.
 */
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, motionDur, snappy, useMotionLevel } from "./motion";

export interface IconSwapProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Key that changes when the icon state flips (e.g. "shown" | "hidden"). */
  stateKey: string | boolean;
  children: React.ReactNode;
}

export function IconSwap({ stateKey, children, className, ...rest }: IconSwapProps) {
  const level = useMotionLevel();
  const k = String(stateKey);

  if (level === "off") {
    return (
      <span className={cn("inline-flex shrink-0 items-center justify-center", className)} {...rest}>
        {children}
      </span>
    );
  }

  const calm = level === "calm";

  return (
    <span
      className={cn("compositing-group relative inline-flex shrink-0 items-center justify-center", className)}
      {...rest}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={k}
          initial={calm ? { opacity: 0 } : { opacity: 0, scale: 0.65, rotate: -28 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={calm ? { opacity: 0 } : { opacity: 0, scale: 0.65, rotate: 28 }}
          transition={calm ? { duration: motionDur.hover, ease } : snappy}
          className="inline-flex items-center justify-center"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
