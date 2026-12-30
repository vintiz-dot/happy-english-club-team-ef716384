/**
 * Tilt3D — subtle pointer/touch-tracked 3D perspective tilt with smooth spring
 * reset and specular glare highlight for featured cards and media previews.
 *
 * Uses Framer Motion values + springs directly on the DOM transform so pointer
 * movement causes zero React re-renders and runs on the compositor. Falls back
 * to a flat static wrapper in "calm" / "off" or reduced-motion modes.
 */
import * as React from "react";
import { motion, useMotionTemplate, useMotionValue, useSpring } from "framer-motion";
import { cn } from "@/lib/utils";
import { useMotionLevel } from "./motion";

export interface Tilt3DProps
  extends Omit<
    React.HTMLAttributes<HTMLDivElement>,
    "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
  > {
  /** Maximum tilt angle in degrees (default 4). Keep subtle so text stays crisp. */
  maxTilt?: number;
  /** CSS perspective distance in px (default 960). */
  perspective?: number;
  /** Show a subtle radial specular highlight tracking the pointer (default true). */
  glare?: boolean;
  disabled?: boolean;
}

const TILT_SPRING = { stiffness: 280, damping: 26, mass: 0.6 };

export const Tilt3D = React.forwardRef<HTMLDivElement, Tilt3DProps>(
  ({ maxTilt = 4, perspective = 960, glare = true, disabled = false, className, children, onPointerMove, onPointerLeave, onPointerCancel, ...rest }, ref) => {
    const level = useMotionLevel();
    const active = level === "full" && !disabled;

    const rawRx = useMotionValue(0);
    const rawRy = useMotionValue(0);
    const glareX = useMotionValue(50);
    const glareY = useMotionValue(50);
    const glareOpacity = useSpring(0, TILT_SPRING);

    const rotateX = useSpring(rawRx, TILT_SPRING);
    const rotateY = useSpring(rawRy, TILT_SPRING);
    const glareBg = useMotionTemplate`radial-gradient(280px circle at ${glareX}% ${glareY}%, hsl(var(--hec-raised) / 0.22), transparent 70%)`;

    const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerMove?.(e);
      if (!active) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      rawRx.set((0.5 - py) * 2 * maxTilt);
      rawRy.set((px - 0.5) * 2 * maxTilt);
      glareX.set(Math.round(px * 100));
      glareY.set(Math.round(py * 100));
      glareOpacity.set(1);
    };

    const reset = () => {
      rawRx.set(0);
      rawRy.set(0);
      glareOpacity.set(0);
    };

    const handleLeave = (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerLeave?.(e);
      reset();
    };

    const handleCancel = (e: React.PointerEvent<HTMLDivElement>) => {
      onPointerCancel?.(e);
      reset();
    };

    if (!active) {
      return (
        <div ref={ref} className={cn("relative", className)} {...rest}>
          {children}
        </div>
      );
    }

    return (
      <div style={{ perspective: `${perspective}px` }} className="compositing-group">
        <motion.div
          ref={ref}
          onPointerMove={handleMove}
          onPointerLeave={handleLeave}
          onPointerCancel={handleCancel}
          style={{
            rotateX,
            rotateY,
          }}
          className={cn("relative will-change-transform", className)}
          {...rest}
        >
          {children}
          {glare ? (
            <motion.span
              aria-hidden="true"
              style={{ background: glareBg, opacity: glareOpacity }}
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
            />
          ) : null}
        </motion.div>
      </div>
    );
  },
);
Tilt3D.displayName = "Tilt3D";
