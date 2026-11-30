import { Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { byChild, resultWords, rollCallResults, rollCallSummary, type RollCallResult } from "@/lib/voiceRollCall";

/**
 * "Voice roll call" on the lesson report: each child's parts as the lesson monitor found them (body.mics.enrol.
 * roll_call), with the teacher's answer to the child's voice group read from the same rows "Name the voices" shows.
 * Ready to confirm, or why not and what to do next time. Nothing for a lesson without a roll call.
 */
export interface GroupAnswer { group_key: string; answer: string | null; student_id: string | null }

export function withAnswers(results: RollCallResult[], rows: GroupAnswer[] | undefined): RollCallResult[] {
  const by = new Map((rows ?? []).map((r) => [r.group_key, r]));
  return results.map((r) => {
    const g = r.group ? by.get(r.group) : undefined;
    if (!g) return r;
    return { ...r, answer: g.answer, confirmed: g.answer === "child" && g.student_id === r.childId };
  });
}

export function RollCallResults({ body, rows, nameOf, headingAs = "h2" }: {
  body: unknown;
  rows: GroupAnswer[] | undefined;
  nameOf: (id: string) => string;
  headingAs?: HeadingLevel;
}) {
  const results = withAnswers(rollCallResults(body), rows);
  if (!results.length) return null;
  const kids = byChild(results);
  return (
    <Section title="Voice roll call" as={headingAs} size="md" divided={false} description={rollCallSummary(results)}>
      <ul className="divide-y divide-hec-line" aria-label="Each child's voice roll call">
        {kids.map((k) => (
          <li key={k.childId} className="space-y-2 py-3">
            <p className="text-hec-body font-semibold text-hec-ink">{nameOf(k.childId)}</p>
            <ul className="space-y-2">
              {k.parts.map((p, i) => {
                const w = resultWords(p, nameOf);
                return (
                  <li key={i} className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-hec-small text-hec-ink-soft">{p.part === "read" ? "Reading" : p.part === "talk" ? "Talking" : "Turn"}{p.seconds !== null ? `, ${Math.round(p.seconds)} s` : ""}</span>
                      <StatusBadge tone={w.tone}>{w.title}</StatusBadge>
                    </div>
                    <p className="text-hec-small text-hec-ink">{w.why}</p>
                    {w.next ? <p className="text-hec-small text-hec-ink-soft">{w.next}</p> : null}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </Section>
  );
}
