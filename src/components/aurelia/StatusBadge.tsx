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
  /**
   * Keep the label on one line (true) or let it wrap inside the pill (false). Default: one line for a short
   * plain-text label (18 characters or fewer), so in a narrow row the whole badge moves to its own line instead
   * of breaking into a tall pill ("Register / not / taken", C4 R7-ADMIN Major H4); a longer or composed label (a
   * sentence, a list of classes, a name) may still wrap, so it never runs out of a narrow card.
   */
  nowrap?: boolean;
}

const ICON: Record<Tone, LucideIcon> = {
  neutral: CircleDot,
  success: CircleCheck,
  warn: TriangleAlert,
  danger: CircleAlert,
  brass: Award,
};

/**
 * A state word longer than this may wrap. "Register not taken" is 18: about 170 px with its icon and padding, so a
 * label kept whole fits any row or aside it sits in (the narrowest, a third of a 1024 px page, is about 190 px).
 * Longer labels keep wrapping as before, so no other screen's badge can now run out of a narrow card.
 */
const SHORT_LABEL = 18;

/** The label as plain text when it is plain text (a string, a number, or a list of them); else null. */
function plainText(node: React.ReactNode): string | null {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node) && node.every((part) => typeof part === "string" || typeof part === "number")) {
    return node.join("");
  }
  return null;
}

/**
 * A state label: icon + word, always. A label, not a button: no hover, no
 * focus. Never wraps a name; put the name beside it. A short label never wraps
 * inside its pill (see `nowrap`).
 */
export const StatusBadge = React.forwardRef<HTMLSpanElement, StatusBadgeProps>(
  ({ tone = "neutral", icon, nowrap, className, children, ...rest }, ref) => {
    const Icon = icon === null ? null : icon ?? ICON[tone];
    const text = plainText(children);
    const whole = nowrap ?? (text !== null && text.trim().length <= SHORT_LABEL);
    return (
      <span
        ref={ref}
        className={cn(
          // A whole label keeps its pill whole too (no max-width that would let the words spill out of it).
          "inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-hec-caption",
          tone === "neutral" ? "font-medium" : "font-semibold",
          tone === "brass" && "bg-hec-brass/10",
          whole ? "max-w-none" : "max-w-full",
          TONE_PANEL[tone],
          TONE_TEXT[tone],
          className,
        )}
        {...rest}
      >
        {Icon ? <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : null}
        <span className={cn("min-w-0", whole && "whitespace-nowrap")}>{children}</span>
      </span>
    );
  },
);
StatusBadge.displayName = "StatusBadge";
