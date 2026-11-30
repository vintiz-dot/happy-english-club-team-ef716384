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

/** Left / right arrow without Ctrl, Alt or Meta: the previous / next mark of the same child. */
export function sideStepForKey(e: RegisterKeyPress): 1 | -1 | null {
  if (hasCommandModifier(e)) return null;
  if (e.key === "ArrowRight") return 1;
  if (e.key === "ArrowLeft") return -1;
  return null;
}

/** Shown to everyone. */
export const REGISTER_TAP_HINT = "Tap Present, Absent or Excused beside each child.";
/** Shown only where there is a fine pointer (a keyboard is likely): the sheet hides it on phones. */
export const REGISTER_KEYS_HINT = "Keyboard: 1 Present, 2 Absent, 3 Excused; left and right change the mark; up and down move between children.";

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

/* ------------------------------------------------------------------ picker */

/** The marks the register offers, in key order (1, 2, 3). */
export const REGISTER_MARKS = ["Present", "Absent", "Excused"] as const;

export interface MarkPickerProps {
  /** The mark on screen now (may be a stored "Late", shown as its own option). */
  status: string;
  /** The child's name, for the group's label. */
  name: string;
  /** Read-only register: every option is shown, none can be chosen. */
  readOnly?: boolean;
  /** Marks this child cannot be given (proof they were in the lesson): shown, not choosable. */
  isLockedOut?: (mark: string) => boolean;
  /** A mark chosen by a tap or a key. The register decides (it respects the proof lock again). */
  onPick: (mark: string) => void;
  /** Up / down: move to the previous / next child (the register knows the order). */
  onStep?: (from: HTMLElement, step: 1 | -1) => void;
  /**
   * The teacher is on this child's marks (a tap or focus anywhere in the group). Presentational only:
   * the register uses it to show which row it is on and how many children are not looked at yet.
   * It never sets a mark.
   */
  onVisit?: () => void;
}

/**
 * One child's mark as a choice of three, side by side: every option shows its icon AND its word, and
 * the chosen one is unmistakable without colour (raised, outlined, bold, a check-style ring, and
 * aria-checked), not only tinted. A radio group with a roving tab stop: Tab reaches one option per
 * child, left / right change the mark, up / down move between children, 1 / 2 / 3 set it.
 * No animation beyond a 140 ms colour change: the new mark is there the moment it is tapped.
 */
export function MarkPicker({ status, name, readOnly = false, isLockedOut, onPick, onStep, onVisit }: MarkPickerProps) {
  const marks: string[] = status === "Late" ? ["Present", "Late", "Absent", "Excused"] : [...REGISTER_MARKS];
  const checkedIndex = marks.indexOf(status);
  const tabIndexAt = checkedIndex >= 0 ? checkedIndex : 0;

  const focusOption = (group: HTMLElement | null, index: number) => {
    const option = group?.querySelectorAll<HTMLElement>("[role='radio']")[index];
    if (option) option.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={`${name}: mark`}
      aria-readonly={readOnly || undefined}
      onFocus={onVisit}
      onPointerDown={onVisit}
      // Three marks side by side everywhere. Four (a stored Late) in a 2 x 2 grid below sm, so no word runs
      // into the next icon at 375 px (R3 review, Finding 8); one row of four from sm.
      // C2 TCH (R5 Major 2): below sm the picker is a compact segmented control on the child's own line (about
      // 200 px for three marks: each mark 44 px tall, its icon over its word), so the register shows one line per
      // child; equal columns, as wide as the widest word, so nothing is cut. From sm it is as it was.
      className={cn(
        "grid w-auto shrink-0 gap-0.5 rounded-hec-md border border-hec-line bg-hec-sunken p-0.5 sm:gap-1 sm:p-1",
        marks.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3",
      )}
    >
      {marks.map((mark, i) => {
        const spec = MARK[mark];
        const Icon = spec?.icon;
        const checked = i === checkedIndex;
        const locked = !checked && !!isLockedOut && isLockedOut(mark);
        const unavailable = readOnly || locked;
        return (
          <button
            key={mark}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={unavailable || undefined}
            tabIndex={i === tabIndexAt ? 0 : -1}
            // The register's arrow up / down finds the one tab stop of each child by this attribute.
            data-register-chip={i === tabIndexAt ? "" : undefined}
            onClick={() => {
              // A proof-locked option is passed on like the keyboard path does: the register refuses it again
              // (setMark), says the mark kept and shows the reason under the child (R3 review, Finding 5).
              // It stays aria-disabled and never becomes the mark. Read-only and the mark already chosen do nothing.
              if (readOnly || checked) return;
              onPick(mark);
            }}
            onKeyDown={(e) => {
              const group = e.currentTarget.parentElement;
              const direct = markForKey(e);
              if (direct) {
                e.preventDefault();
                if (!readOnly) {
                  onPick(direct);
                  // Focus follows the new mark, unless the register refuses it (proof lock): then it stays.
                  const at = marks.indexOf(direct);
                  if (at >= 0 && !(isLockedOut && isLockedOut(direct))) window.requestAnimationFrame(() => focusOption(group, at));
                }
                return;
              }
              const side = sideStepForKey(e);
              if (side) {
                e.preventDefault();
                if (readOnly) return;
                const at = (i + side + marks.length) % marks.length;
                onPick(marks[at]);
                if (!(isLockedOut && isLockedOut(marks[at]))) window.requestAnimationFrame(() => focusOption(group, at));
                return;
              }
              const step = stepForKey(e);
              if (step && onStep) {
                e.preventDefault();
                onStep(e.currentTarget, step);
              }
            }}
            className={cn(
              // Below sm: icon over word in caption size, at least 4rem wide (grows for a longer word, never cuts
              // it). From sm: icon beside word, as before. 44 px tall at every width.
              "inline-flex min-h-hec-target min-w-16 flex-col items-center justify-center gap-0.5 rounded-hec-sm border px-1 text-hec-caption leading-tight transition-colors duration-hec-1 ease-hec",
              "sm:min-w-0 sm:flex-row sm:gap-1.5 sm:px-3 sm:text-hec-small",
              FOCUS,
              checked
                ? cn("font-semibold shadow-hec-1 ring-1 ring-inset ring-current", spec?.tone ?? "border-hec-line-strong bg-hec-raised text-hec-ink")
                : "border-transparent bg-transparent font-normal text-hec-ink-soft",
              !checked && !unavailable && "hover:bg-hec-raised hover:text-hec-ink",
              !checked && unavailable && "cursor-not-allowed text-hec-ink-faint",
            )}
          >
            {Icon ? <Icon aria-hidden="true" className="h-4 w-4 shrink-0" strokeWidth={checked ? 2.75 : 2} /> : null}
            <span className="whitespace-nowrap">{mark}</span>
          </button>
        );
      })}
    </div>
  );
}
