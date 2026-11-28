/**
 * One child's mark in the register: a large button with an icon AND a word,
 * never colour alone. Presentational only: the register owns the state and
 * the save. No entrance, no draw-on: the new mark is simply there the moment
 * it is tapped (the teacher's repeated task gets nothing above 140 ms).
 */
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Check, Clock, CircleMinus, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

const MARK: Record<string, { icon: LucideIcon; tone: string }> = {
  Present: { icon: Check, tone: "border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf" },
  // Late is not offered by the register's cycle; a stored Late mark is shown as itself.
  Late: { icon: Clock, tone: "border-hec-warn/30 bg-hec-warn-tint text-hec-warn" },
  Absent: { icon: X, tone: "border-hec-danger/30 bg-hec-danger-tint text-hec-danger" },
  Excused: { icon: CircleMinus, tone: "border-hec-line bg-hec-sunken text-hec-ink-soft" },
};

/** The keys of a key press that matter to the register (a React or DOM keyboard event fits). */
export interface RegisterKeyPress {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

/** Ctrl, Alt or Meta held: the press belongs to the browser or the system (Ctrl+1 = first tab), never to the register. */
export function hasCommandModifier(e: RegisterKeyPress): boolean {
  return e.ctrlKey || e.altKey || e.metaKey;
}

/** The number keys the register understands. Only marks the register's own cycle offers. */
export function markForKey(e: RegisterKeyPress): "Present" | "Absent" | "Excused" | null {
  if (hasCommandModifier(e)) return null;
  if (e.key === "1") return "Present";
  if (e.key === "2") return "Absent";
  if (e.key === "3") return "Excused";
  return null;
}

/** Up / down arrow without Ctrl, Alt or Meta: +1 / -1; anything else: null. */
export function stepForKey(e: RegisterKeyPress): 1 | -1 | null {
  if (hasCommandModifier(e)) return null;
  if (e.key === "ArrowDown") return 1;
  if (e.key === "ArrowUp") return -1;
  return null;
}

/** Shown to everyone. */
export const REGISTER_TAP_HINT = "Tap a mark to change it.";
/** Shown only where there is a fine pointer (a keyboard is likely): the sheet hides it on phones. */
export const REGISTER_KEYS_HINT = "Keyboard: 1 Present, 2 Absent, 3 Excused; up and down arrows move between children.";

export interface MarkChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  status: string;
  /** The child's name, for the spoken label ("Present, Nguyễn An. Change mark"). */
  name: string;
  /** Read-only register: the chip still shows the mark but does not change. */
  readOnly?: boolean;
}

export const MarkChip = forwardRef<HTMLButtonElement, MarkChipProps>(function MarkChip(
  { status, name, readOnly = false, className, ...rest },
  ref,
) {
  const spec = MARK[status];
  const Icon = spec?.icon;
  return (
    <button
      ref={ref}
      type="button"
      aria-disabled={readOnly || undefined}
      aria-label={readOnly ? `${status || "No mark"}, ${name}` : `${status || "No mark"}, ${name}. Change mark`}
      data-register-chip=""
      className={cn(
        "inline-flex min-h-hec-target min-w-[7.5rem] shrink-0 items-center justify-center gap-2 rounded-full border px-4 text-hec-small font-semibold transition-colors duration-hec-1 ease-hec",
        FOCUS,
        spec?.tone ?? "border-hec-line bg-hec-sunken text-hec-ink-soft",
        readOnly && "cursor-not-allowed opacity-70",
        className,
      )}
      {...rest}
    >
      {Icon ? <Icon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={2.5} /> : null}
      <span>{status || "No mark"}</span>
    </button>
  );
});
