/**
 * CardStack — smooth depth separation, subtle angle/offset fan-out, and
 * elevation shift on stacked card components (such as flashcard review decks).
 *
 * Animates GPU-composited transform + opacity only inside an isolated
 * compositing group so backing layers never bleed or trigger layout reflow.
 */
import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { soft, useMotionLevel } from "./motion";

export interface CardStackProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Number of remaining cards behind the active top card (0..N). */
  depth: number;
  children: React.ReactNode;
}

export function CardStack({ depth, className, children, ...rest }: CardStackProps) {
  const level = useMotionLevel();
  const [hovered, setHovered] = React.useState(false);
  const layers = Math.min(2, Math.max(0, depth));
  const animated = level === "full";

  return (
    <div
      className={cn("compositing-group relative", layers > 0 && "pb-3", className)}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={() => setHovered(false)}
      {...rest}
    >
      {layers >= 2 ? (
        <motion.div
          aria-hidden="true"
          animate={
            animated
              ? {
                  y: hovered ? 14 : 9,
                  scale: hovered ? 0.965 : 0.955,
                  rotate: hovered ? 1.4 : 0.5,
                }
              : { y: 8, scale: 0.96, rotate: 0 }
          }
          transition={animated ? soft : { duration: 0 }}
          className="pointer-events-none absolute inset-x-2 inset-y-0 rounded-hec-lg border border-hec-line bg-hec-sunken/85 shadow-hec-1"
        />
      ) : null}

      {layers >= 1 ? (
        <motion.div
          aria-hidden="true"
          animate={
            animated
              ? {
                  y: hovered ? 7 : 4,
                  scale: hovered ? 0.985 : 0.98,
                  rotate: hovered ? -0.9 : -0.3,
                }
              : { y: 4, scale: 0.98, rotate: 0 }
          }
          transition={animated ? soft : { duration: 0 }}
          className="pointer-events-none absolute inset-x-1 inset-y-0 rounded-hec-lg border border-hec-line bg-hec-surface/95 shadow-hec-1"
        />
      ) : null}

      <motion.div
        animate={animated && hovered && layers > 0 ? { y: -2 } : { y: 0 }}
        transition={animated ? soft : { duration: 0 }}
        className="relative z-10"
      >
        {children}
      </motion.div>
    </div>
  );
}
