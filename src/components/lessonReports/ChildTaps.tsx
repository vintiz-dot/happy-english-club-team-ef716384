import { Check } from "lucide-react";
import { CHIPS, MAX_TAPS, cleanTaps, type Tap } from "@/lib/childPart";
import { cn } from "@/lib/utils";

/**
 * What the teacher saw one child do, one tap each (owner, 1 Jan 2027). The tapped chips write the family's sentences
 * (src/lib/childPart.ts); this only shows them and says what was tapped. The page owns the draft and the saving.
 */
const PILL = "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-hec-small disabled:opacity-50";
const ON = "border-hec-ink bg-hec-ink text-hec-paper";
const OFF = "border-hec-line text-hec-ink";

export function ChildTaps({ name, taps, targets, hasGoal, disabled = false, onChange }: {
  name: string;
  taps: Tap[];
  /** The lesson's words and structures, offered for the last chip tapped. */
  targets: string[];
  /** The child has a goal from the last report. */
  hasGoal: boolean;
  disabled?: boolean;
  onChange: (taps: Tap[]) => void;
}) {
  const now = cleanTaps(taps), full = now.length >= MAX_TAPS, last = now.filter((t) => t.chip !== "goal_met").at(-1);
  const toggle = (chip: string) => onChange(now.some((t) => t.chip === chip) ? now.filter((t) => t.chip !== chip) : cleanTaps([...now, { chip, target: "" }]));
  return (
    <div className="space-y-2">
      <div role="group" aria-label={`What ${name} did`} className="flex flex-wrap gap-2">
        {CHIPS.filter((c) => c.kind !== "goal" || hasGoal).map((c) => {
          const on = now.some((t) => t.chip === c.code);
          return (
            <button key={c.code} type="button" aria-pressed={on} disabled={disabled || (full && !on)} onClick={() => toggle(c.code)} className={cn(PILL, on ? ON : OFF)}>
              {on ? <Check aria-hidden="true" className="h-4 w-4" /> : null}{c.label}
            </button>
          );
        })}
      </div>
      {last && targets.length > 0 ? (
        <div role="group" aria-label={`With which words, ${name}`} className="flex flex-wrap gap-2">
          {targets.slice(0, 8).map((w) => {
            const on = last.target === w;
            return (
              <button key={w} type="button" aria-pressed={on} disabled={disabled} className={cn(PILL, on ? ON : OFF)}
                onClick={() => onChange(now.map((t) => (t.chip === last.chip ? { ...t, target: on ? "" : w } : t)))}>{w}</button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
