/**
 * Studio kit — the shared parts every classroom tool is built from.
 *
 * One card shape, one segmented control, one stepper, one primary button.
 * Before this, each tool invented its own: eleven different button sizes,
 * eleven gradients, eleven ideas of what a heading looked like. A teacher
 * scanning the panel mid-lesson had to re-learn each tile. Now the only
 * thing that changes between cards is the thing the tool actually does.
 *
 * Colour here is semantic, never decorative: a tone marks which tool you
 * are in, and saturated colour inside a card means the colour is carrying
 * information (a team, a rank, a traffic light).
 *
 * Ivory only (Project Aurelia, TCH-CLASSROOM). This file used to carry a second,
 * "studio" look behind `useIvory()` being false. That branch is unreachable:
 * every tool renders inside ClassroomToolsLauncher, which is mounted by Layout
 * and TeacherBooks, both under <IvoryScope>; ROLLOUT_COMPLETE is true and
 * OUTSIDE_ROUTES is empty, so `isIvoryRoute()` is true for every route; the only
 * `IvoryContext.Provider value={false}` in src is the print copy of the AI report
 * (AIReportDialog), which mounts no tool. See docs/project-aurelia/status/TCH-CLASSROOM.md.
 */
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { Minus, Plus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { toneClass, type StudioTone } from "./tokens";

// The one focus ring of the design system (DESIGN_SYSTEM s.10).
// The tones (tokens.ts) are the tools' own colours.
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/* ------------------------------------------------------------- tool card */

export interface ToolCardProps {
  icon: LucideIcon;
  tone: StudioTone;
  title: string;
  /** One line. If it needs two, the tool is doing too much. */
  description: string;
  /** Top-right slot — the projector button, a live badge, a count. */
  action?: ReactNode;
  /** Spans the full grid width. For tools that deal out results. */
  wide?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * The one frame of every tool: a title in the serif, one line saying what it does, the tool's own action at the top
 * right (projector button, switch), then the control. Closing is the panel's visible "Close" button (every tool sits
 * on the one panel; closing it never stops the timer, the noise meter or the music, which live in their contexts).
 * The frame is a labelled region so a screen reader can jump from tool to tool.
 */
export function ToolCard({
  icon: Icon,
  tone,
  title,
  description,
  action,
  wide,
  className,
  children,
}: ToolCardProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        "flex flex-col overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface p-4 text-hec-ink shadow-hec-1 sm:p-6",
        wide && "md:col-span-2 xl:col-span-3",
        className,
      )}
    >
      <header className="mb-4 flex flex-wrap items-start gap-3">
        <span
          className={cn(
            "grid h-11 w-11 shrink-0 place-items-center rounded-hec-md",
            toneClass(tone),
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
        </span>
        <div className="min-w-[8rem] flex-1">
          <h3 className="font-display text-hec-h2 font-medium text-hec-ink">{title}</h3>
          <p className="mt-1 text-hec-small text-hec-ink-soft">{description}</p>
        </div>
        {/* The action drops under the title when both do not fit (375 px). */}
        {action ? <div className="ml-auto shrink-0">{action}</div> : null}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/* ----------------------------------------------------------------- stage */

export function Stage({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "relative grid place-items-center overflow-hidden rounded-hec-md border border-hec-line bg-hec-sunken",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/* ------------------------------------------------------------- segmented */

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** Announced to screen readers when `label` is a glyph. */
  srLabel?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  disabled,
  size = "md",
  className,
  ariaLabel,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("grid w-full gap-1 rounded-hec-md border border-hec-line bg-hec-sunken p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={opt.srLabel}
            disabled={disabled}
            data-active={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "min-h-hec-target min-w-0 whitespace-normal break-words rounded-hec-sm font-medium text-hec-ink-soft transition-colors duration-hec-press ease-hec hover:bg-hec-raised hover:text-hec-ink data-[active=true]:bg-hec-action data-[active=true]:text-hec-on-action data-[active=true]:shadow-hec-1",
              FOCUS,
              size === "sm" ? "px-2 text-hec-caption" : "px-3 text-hec-small",
              disabled && "cursor-not-allowed opacity-50",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- stepper */

export function Stepper({
  label,
  value,
  onChange,
  min = 1,
  max = 999,
  step = 1,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div className="min-w-0">
      <span className="mb-2 block text-hec-small font-medium text-hec-ink">{label}</span>
      <div className="flex min-h-hec-target items-stretch rounded-hec-md border border-hec-line-strong bg-hec-raised">
        <button
          type="button"
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - step))}
          aria-label={`Decrease ${label}`}
          className={cn("grid min-h-hec-target w-11 shrink-0 place-items-center rounded-l-hec-md text-hec-ink-soft transition-colors duration-hec-press ease-hec hover:bg-hec-sunken hover:text-hec-ink disabled:opacity-30", FOCUS)}
        >
          <Minus className="h-4 w-4" />
        </button>
        <input
          type="number"
          inputMode="numeric"
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isFinite(next)) onChange(clamp(next));
          }}
          aria-label={label}
          className={cn("min-h-hec-target w-full min-w-11 bg-transparent text-center text-hec-body font-semibold tabular-nums text-hec-ink outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none", FOCUS)}
        />
        <button
          type="button"
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + step))}
          aria-label={`Increase ${label}`}
          className={cn("grid min-h-hec-target w-11 shrink-0 place-items-center rounded-r-hec-md text-hec-ink-soft transition-colors duration-hec-press ease-hec hover:bg-hec-sunken hover:text-hec-ink disabled:opacity-30", FOCUS)}
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- buttons */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: "sm" | "md" | "lg";
};

export const ActionButton = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, size = "lg", ...rest }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          // The primary button of DESIGN_SYSTEM s.15: ink, no lift, no spring. A press answers in 100 ms.
          "inline-flex min-h-hec-target w-full items-center justify-center gap-2 rounded-hec-md bg-hec-action font-medium text-hec-on-action shadow-hec-1 transition-colors duration-hec-press ease-hec hover:bg-hec-action/90 active:bg-hec-action/80 disabled:cursor-not-allowed disabled:opacity-50",
          FOCUS,
          size === "sm" && "px-4 text-hec-small",
          size === "md" && "px-6 text-hec-body",
          size === "lg" && "min-h-12 px-6 text-hec-body",
          className,
        )}
        {...rest}
      />
    );
  },
);
ActionButton.displayName = "ActionButton";

export const QuietButton = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, size = "sm", ...rest }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        className={cn(
          // The secondary button of DESIGN_SYSTEM s.15 (a 3:1 control edge).
          "inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised font-medium text-hec-ink transition-colors duration-hec-press ease-hec hover:bg-hec-sunken active:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-50",
          FOCUS,
          size === "sm" && "px-3 text-hec-small",
          size === "md" && "px-4 text-hec-small",
          size === "lg" && "min-h-12 px-6 text-hec-body",
          className,
        )}
        {...rest}
      />
    );
  },
);
QuietButton.displayName = "QuietButton";

/* ---------------------------------------------------------------- slider */

export function StudioSlider({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  format,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-16 shrink-0 text-hec-caption font-medium text-hec-ink-soft">{label}</span>
      <SliderPrimitive.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
        aria-label={label}
        className="relative flex min-h-hec-target w-full flex-1 touch-none select-none items-center"
      >
        <SliderPrimitive.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-hec-sunken">
          <SliderPrimitive.Range className="absolute h-full rounded-full bg-hec-brass" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label={label}
          className={cn(
            // A 44 px target; the visible knob (24 px) is drawn by ::before.
            "relative grid h-11 w-11 cursor-grab place-items-center rounded-full before:block before:h-6 before:w-6 before:rounded-full before:border-2 before:border-hec-brass before:bg-hec-raised before:shadow-hec-1 before:content-['']",
            FOCUS,
          )}
        />
      </SliderPrimitive.Root>
      <span className="w-10 shrink-0 text-right text-hec-caption font-semibold tabular-nums text-hec-ink">
        {format ? format(value) : value}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------- footnote */

/** The "ideas" line at the bottom of a card. Quiet by design. */
export function Hint({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-hec-caption text-hec-ink-soft">{children}</p>;
}
