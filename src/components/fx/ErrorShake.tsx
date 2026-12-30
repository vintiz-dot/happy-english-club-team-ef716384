/**
 * ErrorShake — crisp damped horizontal spring shake paired with error border
 * highlight and light error haptic on failed validation or rejected submissions.
 *
 * Under reduced motion / Motion Off, skips horizontal movement while preserving
 * the immediate visual border/alert state.
 */
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { ease, motionDur, useMotionLevel } from "./motion";

export interface ErrorShakeProps
  extends Omit<
    React.HTMLAttributes<HTMLDivElement>,
    "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
  > {
  /** Truthy error key or counter; shakes once whenever this transitions to a new truthy value. */
  active: boolean | string | number | null | undefined;
  /** Fire light error haptic on native/mobile (default true). */
  haptic?: boolean;
}

export const ErrorShake = React.forwardRef<HTMLDivElement, ErrorShakeProps>(
  ({ active, haptic = true, className, children, ...rest }, ref) => {
    const level = useMotionLevel();
    const [pulse, setPulse] = React.useState(0);
    const prevRef = React.useRef<ErrorShakeProps["active"]>(active);

    React.useEffect(() => {
      const wasActive = Boolean(prevRef.current);
      const isNowActive = Boolean(active);
      const changed = active !== prevRef.current;
      prevRef.current = active;
      if (isNowActive && (!wasActive || changed)) {
        setPulse((n) => n + 1);
        if (haptic) haptics.error();
      }
    }, [active, haptic]);

    if (level !== "full" || pulse === 0) {
      return (
        <div ref={ref} className={className} {...rest}>
          {children}
        </div>
      );
    }

    return (
      <motion.div
        ref={ref}
        key={pulse}
        initial={{ x: 0 }}
        animate={{ x: [0, -6, 5, -3.5, 2, -1, 0] }}
        transition={{ duration: motionDur.overlay, ease }}
        className={cn("will-change-transform", className)}
        {...rest}
      >
        {children}
      </motion.div>
    );
  },
);
ErrorShake.displayName = "ErrorShake";
