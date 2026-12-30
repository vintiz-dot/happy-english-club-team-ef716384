/**
 * SkeletonReveal — layout-matched skeleton container that smoothly cross-fades
 * into loaded content inside an isolated compositing group with zero layout shift.
 */
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ease, motionDur, useMotionLevel } from "./motion";

export interface SkeletonRevealProps extends React.HTMLAttributes<HTMLDivElement> {
  ready: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
}

export function SkeletonReveal({ ready, skeleton, children, className, ...rest }: SkeletonRevealProps) {
  const level = useMotionLevel();
  const still = level === "off";

  if (still) {
    return (
      <div className={cn("min-w-0", className)} {...rest}>
        {ready ? children : skeleton}
      </div>
    );
  }

  return (
    <div className={cn("compositing-group relative min-w-0", className)} {...rest}>
      <AnimatePresence mode="wait" initial={false}>
        {ready ? (
          <motion.div
            key="ready"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: motionDur.menu, ease }}
            className="min-w-0"
          >
            {children}
          </motion.div>
        ) : (
          <motion.div
            key="skeleton"
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: motionDur.hover, ease }}
            className="min-w-0"
          >
            {skeleton}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
