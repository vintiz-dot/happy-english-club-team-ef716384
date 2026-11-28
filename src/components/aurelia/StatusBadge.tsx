import * as React from "react";
import { Award, CircleAlert, CircleCheck, CircleDot, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TONE_PANEL, TONE_TEXT, type Tone } from "./shared";

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /**
   * neutral (a plain state), success (paid, present, done), warn (due soon,
   * check this), danger (overdue, failed, cancelled), brass (a level, a rank, a
   * reward; never a warning). Default "neutral".
   */
  tone?: Tone;
  /** The word. Required: a state is never colour alone. */
  children: React.ReactNode;
  /** Replace the tone's own icon. Pass `null` only where the word stands entirely alone by design. */
  icon?: LucideIcon | null;
}

const ICON: Record<Tone, LucideIcon> = {
  neutral: CircleDot,
  success: CircleCheck,
  warn: TriangleAlert,
  danger: CircleAlert,
  brass: Award,
};

/**
 * A state label: icon + word, always. A label, not a button: no hover, no
 * focus. Never wraps a name; put the name beside it.
 */
export const StatusBadge = React.forwardRef<HTMLSpanElement, StatusBadgeProps>(
  ({ tone = "neutral", icon, className, children, ...rest }, ref) => {
    const Icon = icon === null ? null : icon ?? ICON[tone];
    return (
      <span
        ref={ref}
        className={cn(
          "inline-flex max-w-full shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-hec-caption font-medium",
          TONE_PANEL[tone],
          TONE_TEXT[tone],
          className,
        )}
        {...rest}
      >
        {Icon ? <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : null}
        <span className="min-w-0">{children}</span>
      </span>
    );
  },
);
StatusBadge.displayName = "StatusBadge";
