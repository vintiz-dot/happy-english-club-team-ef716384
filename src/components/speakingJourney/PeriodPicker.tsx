import { FOCUS } from "@/components/aurelia";
import { PERIODS, type PeriodKey, type Range } from "@/lib/speakingJourney";
import { cn } from "@/lib/utils";

/**
 * The period buttons of the speaking journey (1 week, 4 weeks, 2 months, 3 months, since joining, custom). Custom
 * shows two dates. "Since joining HEC" shows only when the page knows the day the child joined (sinceJoining).
 * Controlled: the page keeps the choice (in the address for the teacher's page).
 */
export function PeriodPicker({
  value, range, onChange, onCustom, bilingual = false, viFirst = false, sinceJoining,
}: {
  value: PeriodKey;
  range: Range;
  onChange: (k: PeriodKey) => void;
  onCustom: (r: Range) => void;
  bilingual?: boolean;
  viFirst?: boolean;
  /** The day the child joined (YYYY-MM-DD); without it there is no "Since joining HEC" button. */
  sinceJoining?: string | null;
}) {
  const periods = PERIODS.filter((p) => p.key !== "all" || !!sinceJoining);
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="text-hec-small font-medium text-hec-ink">
        {bilingual ? (viFirst ? "Khoảng thời gian · Period" : "Period · Khoảng thời gian") : "Period"}
      </legend>
      <div className="flex flex-wrap gap-2" role="group">
        {periods.map((p) => (
          <button key={p.key} type="button" aria-pressed={value === p.key} onClick={() => onChange(p.key)}
            className={cn(
              "inline-flex min-h-hec-target items-center rounded-hec-md border px-3 text-hec-small font-medium transition-colors duration-hec-hover ease-hec",
              value === p.key ? "border-hec-ink bg-hec-ink text-hec-surface" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
              FOCUS,
            )}>
            {bilingual && viFirst ? (
              <>
                <span lang="vi">{p.vi}</span>
                <span className="ml-1 opacity-80">· {p.label}</span>
              </>
            ) : (
              <>
                {p.label}{bilingual ? <span className="ml-1 opacity-80">· {p.vi}</span> : null}
              </>
            )}
          </button>
        ))}
      </div>
      {value === "custom" ? (
        <div className="flex flex-wrap gap-3">
          {(["from", "to"] as const).map((k) => (
            <label key={k} className="space-y-1">
              <span className="block text-hec-small text-hec-ink-soft">{k === "from" ? "From" : "To"}</span>
              <input type="date" value={range[k]} max={k === "from" ? range.to : undefined} min={k === "to" ? range.from : undefined}
                onChange={(e) => e.target.value && onCustom({ ...range, [k]: e.target.value })}
                className={cn("min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body text-hec-ink", FOCUS)} />
            </label>
          ))}
        </div>
      ) : null}
    </fieldset>
  );
}
