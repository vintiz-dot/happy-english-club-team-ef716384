import * as React from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatVND } from "@/lib/money";

/** The two meanings colour may carry on an amount (DESIGN_SYSTEM s.14), each with its word. */
export type MoneyTone = "owed" | "paid";

export interface MoneyProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  /**
   * The amount in whole VND, exactly as the server gave it (calculate-tuition,
   * calculate-payroll, the bill). Formatted by `formatVND` from src/lib/money.ts,
   * unchanged: dot thousands, no decimals, " ₫", U+2212 for a minus.
   */
  amount: number | string | null | undefined;
  /** Put "+" on a positive amount (for changes and adjustments). */
  signed?: boolean;
  /** Shown for a missing amount. Default "—". Say "figure unavailable" in the sentence around it. */
  fallback?: string;
  /**
   * "owed" (danger: overdue or owed after a failure) or "paid" (leaf: fully
   * paid). Only with its word, which is shown beside the amount: never colour alone.
   */
  tone?: MoneyTone;
  /** The word for `tone`. Default "Owed" / "Paid". */
  toneLabel?: string;
}

const TONE: Record<MoneyTone, { text: string; icon: typeof CircleCheck; word: string }> = {
  owed: { text: "text-hec-danger", icon: CircleAlert, word: "Owed" },
  paid: { text: "text-hec-leaf", icon: CircleCheck, word: "Paid" },
};

/**
 * An amount of money. Sans, tabular digits, never wrapped, NEVER animated
 * (there is no count-up, and this component will not grow one). Size comes
 * from the parent or `className` (`text-hec-figure`, `text-hec-h1`).
 */
export const Money = React.forwardRef<HTMLSpanElement, MoneyProps>(
  ({ amount, signed = false, fallback, tone, toneLabel, className, ...rest }, ref) => {
    const text = formatVND(amount, { signed, fallback });
    if (!tone) {
      return (
        <span ref={ref} className={cn("whitespace-nowrap [font-family:var(--hec-font-sans)] tabular-nums", className)} {...rest}>
          {text}
        </span>
      );
    }
    const spec = TONE[tone];
    const Icon = spec.icon;
    return (
      <span
        ref={ref}
        className={cn("inline-flex flex-wrap items-baseline gap-x-2 [font-family:var(--hec-font-sans)]", spec.text, className)}
        {...rest}
      >
        <span className="whitespace-nowrap tabular-nums">{text}</span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-hec-small font-medium">
          <Icon aria-hidden="true" className="h-4 w-4 shrink-0 self-center" />
          {toneLabel ?? spec.word}
        </span>
      </span>
    );
  },
);
Money.displayName = "Money";
