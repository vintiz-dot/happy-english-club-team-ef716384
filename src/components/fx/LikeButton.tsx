/**
 * LikeButton — tactile press compression (`scale(0.88)`), elastic rebound pop,
 * smooth fill transition, 6-dot micro-accent radial burst, tabular `NumberPop`
 * counter, and light native/mobile haptic on favorite/like/heart/bookmark toggles.
 */
import * as React from "react";
import { motion } from "framer-motion";
import { Heart, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/haptics";
import { NumberPop } from "./NumberPop";
import { ease, motionDur, snappy, useMotionLevel } from "./motion";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

const BURST_ANGLES = [0, 60, 120, 180, 240, 300].map((deg) => {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.round(Math.cos(rad) * 16), y: Math.round(Math.sin(rad) * 16) };
});

export interface LikeButtonProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "onToggle" | "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"
  > {
  liked: boolean;
  count?: number;
  onToggle: () => void;
  /** Accessible label for screen readers (e.g. "Heart this video"). */
  label: string;
  /** Optional override icon (defaults to Heart; can be Bookmark, Star, ThumbsUp). */
  icon?: LucideIcon;
}

export const LikeButton = React.forwardRef<HTMLButtonElement, LikeButtonProps>(
  ({ liked, count, onToggle, label, icon: Icon = Heart, disabled, className, ...rest }, ref) => {
    const level = useMotionLevel();
    const [burstKey, setBurstKey] = React.useState(0);
    const still = level === "off";
    const full = level === "full";

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      rest.onClick?.(e);
      if (disabled) return;
      haptics.tap();
      if (!liked && full) setBurstKey((k) => k + 1);
      onToggle();
    };

    return (
      <motion.button
        ref={ref}
        type="button"
        aria-pressed={liked}
        disabled={disabled}
        onClick={handleClick}
        whileTap={still || disabled ? undefined : { scale: 0.88 }}
        transition={snappy}
        className={cn(
          "compositing-group relative inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center gap-1.5 rounded-hec-md px-2.5 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-70",
          FOCUS,
          className,
        )}
        {...rest}
      >
        <span className="sr-only">{label}</span>
        <span className="relative inline-flex items-center justify-center">
          {full && burstKey > 0 && liked ? (
            <span key={burstKey} aria-hidden="true" className="pointer-events-none absolute inset-0">
              {BURST_ANGLES.map((pt, idx) => (
                <motion.span
                  key={idx}
                  initial={{ x: 0, y: 0, scale: 0.3, opacity: 0.95 }}
                  animate={{ x: pt.x, y: pt.y, scale: 0.9, opacity: 0 }}
                  transition={{ duration: motionDur.overlay, ease }}
                  className="absolute left-1/2 top-1/2 -ml-0.5 -mt-0.5 h-1.5 w-1.5 rounded-full bg-hec-brass"
                />
              ))}
            </span>
          ) : null}

          <motion.span
            key={liked ? "liked" : "unliked"}
            initial={still ? false : liked ? { scale: 0.72 } : { scale: 0.92 }}
            animate={still ? { scale: 1 } : liked ? { scale: [0.72, 1.2, 1] } : { scale: 1 }}
            transition={still ? { duration: 0 } : { duration: motionDur.overlay, ease }}
            className="inline-flex items-center justify-center"
          >
            <Icon
              aria-hidden="true"
              className={cn(
                "h-5 w-5 transition-colors duration-hec-hover ease-hec",
                liked ? "fill-current text-hec-brass" : "text-hec-ink-soft",
              )}
            />
          </motion.span>
        </span>

        {typeof count === "number" && count > 0 ? <NumberPop value={count} /> : null}
      </motion.button>
    );
  },
);
LikeButton.displayName = "LikeButton";
