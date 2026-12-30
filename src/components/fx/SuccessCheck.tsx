/**
 * SuccessCheck — animated SVG stroke-draw checkmark paired with a subtle
 * elastic scale pop for confirmation states.
 */
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { ease, easeDraw, motionDur, snappy, useMotionLevel } from "./motion";

export interface SuccessCheckProps {
  /** Whether the check is active/shown (default true). */
  show?: boolean;
  /** Diameter in px (default 24). */
  size?: number;
  /** Optional screen-reader announcement. */
  label?: string;
  /** Draw a circular tinted disc behind the stroke (default true). */
  disc?: boolean;
  /** Trigger light success haptic on mount/activation (default false). */
  haptic?: boolean;
  className?: string;
}

export function SuccessCheck({
  show = true,
  size = 24,
  label,
  disc = true,
  haptic = false,
  className,
}: SuccessCheckProps) {
  const level = useMotionLevel();
  const still = level === "off";
  const calm = level === "calm";

  React.useEffect(() => {
    if (show && haptic) haptics.success();
  }, [show, haptic]);

  if (!show) return null;

  return (
    <motion.span
      initial={still ? false : calm ? { opacity: 0 } : { opacity: 0, scale: 0.76 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={still ? { duration: 0 } : calm ? { duration: motionDur.menu, ease } : snappy}
      className={cn(
        "compositing-group inline-flex shrink-0 items-center justify-center text-hec-leaf",
        disc && "rounded-full border border-hec-leaf/30 bg-hec-leaf-tint shadow-hec-leaf",
        className,
      )}
      style={disc ? { width: size, height: size } : undefined}
    >
      <svg
        width={disc ? Math.round(size * 0.62) : size}
        height={disc ? Math.round(size * 0.62) : size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <motion.path
          d="M4.5 12.5L9.5 17.5L19.5 7"
          initial={still ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={still ? { duration: 0 } : { duration: motionDur.tab, delay: calm ? 0 : 0.04, ease: easeDraw }}
        />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </motion.span>
  );
}
