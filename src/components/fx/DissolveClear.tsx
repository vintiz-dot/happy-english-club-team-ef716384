/**
 * DissolveClearButton — smooth opacity + scale dissolve for input clear (`×`)
 * buttons rather than an abrupt mount/unmount cut.
 */
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ease, motionDur, useMotionLevel } from "./motion";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export interface DissolveClearButtonProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
  > {
  visible: boolean;
  label?: string;
}

export function DissolveClearButton({
  visible,
  label = "Clear",
  className,
  onClick,
  ...rest
}: DissolveClearButtonProps) {
  const level = useMotionLevel();
  const still = level === "off";

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.button
          key="clear-btn"
          type="button"
          aria-label={label}
          onClick={onClick}
          initial={still ? false : { opacity: 0, scale: 0.72 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={still ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.72 }}
          transition={still ? { duration: 0 } : { duration: motionDur.hover, ease }}
          className={cn(
            "inline-flex min-h-hec-target min-w-hec-target items-center justify-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover ease-hec hover:text-hec-ink",
            FOCUS,
            className,
          )}
          {...rest}
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </motion.button>
      ) : null}
    </AnimatePresence>
  );
}
