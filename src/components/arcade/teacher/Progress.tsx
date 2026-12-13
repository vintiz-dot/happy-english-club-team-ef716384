/**
 * "Each child, for you only" on the teachers' Games page (research review, 11 Dec 2026, Phase 1: make individual
 * progress visible to teachers without public rankings). Every child of the class in A to Z order, never by
 * score, with their own answers from the class games of the last four weeks and their home missions, and the
 * questions they have not yet got right first time. Nothing here is ever shown on the class screen or to a child.
 *
 * Above it, the class's right-first-time rate against the 70-85 % the review aims for, so "Easier" and "Harder"
 * follow the class's answers (lib/arcade/record.ts classRate).
 */
import { useState } from "react";
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import { classRate, SPACING, type ChildRecord, type PlayRecord } from "@/lib/arcade/record";
import { historyPacing } from "@/lib/arcade/phase2";
import { arcadeRetentionReport, quietChildrenTurnsReport } from "@/lib/arcade/phase4Report";
import type { Question } from "@/lib/arcade/types";

export interface ProgressProps {
  className: string;
  records: ChildRecord[];
  history: PlayRecord[];
  /** question text by "setId|questionId", where the set could be read */
  questionOf: (setId: string, q: string) => Question | undefined;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

export function ProgressPanel(p: ProgressProps) {
  const [open, setOpen] = useState<string | null>(null);
  const rate = classRate(p.history);
  const pace = historyPacing(p.history);
  const retention = arcadeRetentionReport(p.history);
  const quiet = quietChildrenTurnsReport(
    p.records.map((r) => ({ id: r.id, name: r.name })),
    p.history,
  );
  const anyone = p.records.some((r) => r.turns > 0 || r.missions.games > 0);
  return (
    <section className="space-y-3" aria-labelledby="arcade-progress-title">
      <h2 id="arcade-progress-title" className="font-display text-hec-h3 font-medium text-hec-ink">Each child in {p.className}: for you only</h2>
      <p className="text-hec-small text-hec-ink-soft">
        In A to Z order, never ranked. The class screen shows crews only. From the class games of the last four weeks and the home missions.
      </p>
      {rate && (
        <p className="text-hec-small text-hec-ink" data-arcade-rate>
          The class got {pct(rate.rate)} of its last {rate.n} questions right first time. The aim is {pct(SPACING.low)} to {pct(SPACING.high)}: hard enough to think, easy enough to succeed.
          {rate.advice === "easier" ? " Try “Easier” next game, or a set with more tap and picture questions." : rate.advice === "harder" ? " Try “Harder” next game, or a set with more say, fix and build questions." : " The level is about right."}
        </p>
      )}
      {pace && (
        <p className="text-hec-small text-hec-ink-soft" data-arcade-pace>
          {pace.line}
        </p>
      )}
      {anyone && (
        <div className="rounded-hec-md border border-hec-line bg-hec-sunken/50 p-3 space-y-1 text-hec-small" data-arcade-phase4>
          <p className="font-medium text-hec-ink">Week-later retention &amp; quiet children&apos;s turns</p>
          <p className="text-hec-ink-soft">{retention.summaryLine}</p>
          <p className="text-hec-ink-soft">{quiet.summaryLine}</p>
        </div>
      )}
      {!anyone ? (
        <p className="text-hec-small text-hec-ink-soft">Nothing yet: each child's answers are kept from the next class game on.</p>
      ) : (
        <ul className="divide-y divide-hec-line border-y border-hec-line text-hec-small text-hec-ink">
          {p.records.map((r) => {
            const shown = open === r.id;
            const over = r.toGoOver.map((x) => p.questionOf(x.setId, x.q)).filter((q): q is Question => !!q);
            return (
              <li key={r.id} className="py-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="min-w-0 basis-40 font-medium">{r.name}</span>
                  <span className="basis-56">{r.turns ? `Class games: ${r.firstTry} of ${r.turns} right first time${r.helped ? `, ${r.helped} with help` : ""}` : "No class-game turn yet"}</span>
                  <span className="basis-48 text-hec-ink-soft">{r.missions.games ? `Home: ${r.missions.games} game${r.missions.games === 1 ? "" : "s"}, ${r.missions.right} of ${r.missions.asked} right` : "No home mission yet"}</span>
                  {over.length > 0 && (
                    <button type="button" className={BUTTON_QUIET} aria-expanded={shown} onClick={() => setOpen(shown ? null : r.id)}>
                      {over.length} to go over
                    </button>
                  )}
                </div>
                {shown && over.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-6 text-hec-ink-soft">
                    {over.slice(0, 8).map((q, i) => <li key={i}>{q.q}{q.answer ? ` (${q.answer})` : ""}</li>)}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
