/**
 * CatResultCard — what the adaptive Defend My Level test measured, for staff (owner, 5 Dec 2026).
 *
 * Two kinds of figure, worded apart:
 *   MEASURED   the questions: the level from the ability estimate, the band it
 *              lies in 95% of the time, the level probabilities, each skill
 *              (an indication: a few questions per skill), the route through
 *              the test. Arithmetic, not a model's opinion.
 *   ASSISTANT  the writing band (the model bands each task on the rubric; the
 *              band is the median, worked out in code) and the rationale.
 * The overall estimate is the measured level, capped at one above the writing
 * band. It is a draft until a teacher approves it, like every level here.
 *
 * Presentational only: it renders cefr-defense's `result` for an engine "cat" test.
 */
import { StatusBadge } from "@/components/aurelia";
import { AssistantBadge } from "@/components/cefr/levelDefenseLabels";
import { cn } from "@/lib/utils";

const LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"];
const SKILL_LABEL: Record<string, string> = { grammar: "Grammar", vocabulary: "Vocabulary", reading: "Reading", listening: "Listening" };
const CRITERION: Record<string, string> = { range: "Range", accuracy: "Accuracy", organisation: "Organisation", task: "Task" };
const STOP: Record<string, string> = {
  precise: "it reached the precision target",
  level_clear: "the level was clear",
  max_items: "it reached the 30-question limit",
  bank_exhausted: "the bank had no more questions to ask",
};

export function CatResultCard({ result, target }: { result: any; target?: string | null }) {
  if (!result || result.engine !== "cat") return null;
  const probs: Record<string, number> = result.level_probs ?? {};
  const [lo, hi] = Array.isArray(result.interval) ? result.interval : [result.receptive_level, result.receptive_level];
  const path: any[] = Array.isArray(result.path) ? result.path : [];
  const writing: any[] = Array.isArray(result.writing_assessment) ? result.writing_assessment : [];
  const box = "rounded-hec-md border border-hec-line p-3 space-y-2 text-hec-small";
  const label = "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft";

  return (
    <div className="space-y-3">
      <div className={box}>
        <div className="flex flex-wrap items-center gap-2">
          <p className={label}>Adaptive test · measured · staff only</p>
          <StatusBadge tone="neutral">{`Measured: ${result.receptive_level}${lo !== hi ? ` (likely ${lo}–${hi})` : ""}`}</StatusBadge>
          {result.writing_band ? <AssistantBadge>{`Assistant's writing band: ${result.writing_band}`}</AssistantBadge> : null}
        </div>
        <p className="text-hec-ink">
          Overall estimate <span className="font-semibold">{result.level_estimate}</span>
          {result.writing_capped ? ` (capped by the writing: the questions measured ${result.receptive_level})` : ""}
          {target ? (
            <>
              {" · "}
              {result.defended ? `reaches ${target}` : `below ${target}`}
            </>
          ) : null}
          {" · "}
          {Math.round((result.confidence ?? 0) * 100)}% sure of the measured level
        </p>
        <p className="text-hec-caption text-hec-ink-soft">
          {result.items_scored} scored questions ({result.correct} right{result.unscored ? `, plus ${result.unscored} unscored trial questions` : ""}); it stopped because {STOP[result.stop_reason] ?? "the questions ended"}.
          {" "}Ability {Number(result.theta).toFixed(2)} ± {Number(result.sem).toFixed(2)} logits.
        </p>
        {result.provisional ? (
          <p className="text-hec-caption text-hec-ink-soft">
            Provisional: most of these questions have not been answered by 30 children yet, so their difficulty is still the one their level gave them. Results firm up as the bank is measured.
          </p>
        ) : null}

        <div aria-label="How likely each level is" className="space-y-1 pt-1">
          {LEVELS.map((l) => {
            const p = probs[l] ?? 0;
            return (
              <div key={l} className="flex items-center gap-2">
                <span className={cn("w-12 shrink-0 text-hec-caption", l === result.receptive_level ? "font-semibold text-hec-ink" : "text-hec-ink-soft")}>{l}</span>
                <span className="h-2 flex-1 rounded-full bg-hec-sunken">
                  <span className="block h-2 rounded-full bg-hec-brass" style={{ width: `${Math.max(0, Math.min(100, p * 100))}%` }} />
                </span>
                <span className="w-10 shrink-0 text-right text-hec-caption tabular-nums text-hec-ink-soft">{Math.round(p * 100)}%</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className={box}>
        <p className={label}>Each skill (an indication: a few questions each)</p>
        <table className="w-full text-hec-caption">
          <thead>
            <tr className="text-left text-hec-ink-soft">
              <th className="py-1 font-medium">Skill</th><th className="font-medium">Right</th><th className="font-medium">About</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(result.by_skill ?? {}).map(([k, v]: [string, any]) => (
              <tr key={k} className="border-t border-hec-line text-hec-ink">
                <td className="py-1">{SKILL_LABEL[k] ?? k}</td>
                <td className="tabular-nums">{v.correct}/{v.answered}</td>
                <td>{v.level ?? "too few"}</td>
              </tr>
            ))}
            <tr className="border-t border-hec-line text-hec-ink">
              <td className="py-1">Writing</td><td>{writing.length} tasks</td><td>{result.writing_band ?? "not banded"} (assistant)</td>
            </tr>
          </tbody>
        </table>
        {path.length > 0 && (
          <div className="pt-1">
            <p className="text-hec-caption text-hec-ink-soft">The route: each question's level, filled when right, outlined when wrong, faded when unscored.</p>
            <div className="mt-1 flex flex-wrap items-end gap-1" aria-label="Route through the test">
              {path.map((p) => (
                <span
                  key={p.n}
                  title={`${p.n}. ${p.level} ${p.skill}: ${p.correct ? "right" : "wrong"}${p.scored ? "" : " (unscored)"}`}
                  className={cn(
                    "inline-block w-2.5 rounded-sm border border-hec-brass",
                    p.correct ? "bg-hec-brass" : "bg-transparent",
                    !p.scored && "opacity-40",
                  )}
                  style={{ height: `${8 + 6 * Math.max(0, LEVELS.indexOf(p.level))}px` }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {writing.length > 0 && (
        <div className="rounded-hec-md border border-dashed border-hec-ink-faint p-3 space-y-3 text-hec-small">
          <p className={label}>Writing, banded by the assistant · staff only</p>
          {writing.map((w) => (
            <div key={w.task_id} className="space-y-1">
              <p className="text-hec-ink"><span className="font-semibold">{w.band ?? "?"}</span> · {w.prompt}</p>
              <ul className="space-y-0.5">
                {Object.entries(w.criteria ?? {}).map(([k, c]: [string, any]) => (
                  <li key={k} className="text-hec-caption text-hec-ink-soft">
                    <span className="font-medium text-hec-ink">{CRITERION[k] ?? k} {c?.band ?? "?"}</span>: {c?.comment}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {result.rationale ? <p className="text-hec-ink-soft">{result.rationale}</p> : null}
          {Array.isArray(result.next_steps) && result.next_steps.length > 0 && (
            <ul className="space-y-0.5">
              {result.next_steps.map((s: string, i: number) => <li key={i} className="text-hec-caption text-hec-ink-soft">→ {s}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
