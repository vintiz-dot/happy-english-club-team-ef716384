/**
 * ShimmerText — subtle sweeping specular sheen across active processing labels
 * (loading/syncing status text or callout badges).
 *
 * Acquires a loop slot via `useLoopSlot` so at most two loops ever run on
 * screen at once and pauses automatically off-screen or in hidden tabs.
 */
import * as React from "react";
import { cn } from "@/lib/utils";
import { useLoopSlot } from "./motion";

export interface ShimmerTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Whether the sweeping sheen is active (default true). */
  active?: boolean;
}

export function ShimmerText({ active = true, className, children, ...rest }: ShimmerTextProps) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const loopAllowed = useLoopSlot(ref);

  return (
    <span
      ref={ref}
      className={cn(active && loopAllowed && "hec-shimmer-text", className)}
      {...rest}
    >
      {children}
    </span>
  );
}
