/**
 * Region 5 of Admin > Voices: recording and processing health (Aurelia VOICE, 29 Nov 2026).
 * Source: the snapshot's age and its health part (engine, last run, per recent lesson the mic tracks, alignment
 * residual or rejection per mic, processing seconds), read by healthView / healthSummary / snapshotAge, plus the
 * existing nextSteps checklist. What the overview does not carry (failed or refused runs, swapped mics, missing
 * recordings) reads "Not reported", never as fine.
 */
import * as React from "react";
import { CircleCheck, CircleDashed } from "lucide-react";
import {
  EmptyState,
  RowItem,
  RowList,
  Section,
  StatusBadge,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
  type Tone,
} from "@/components/aurelia";
import { VOICE_RULES, healthSummary, healthView, nextSteps, snapshotAge, type HealthView, type Overview, type SectionDiagnostic } from "@/lib/voiceAdmin";
import { ANCHOR_CLASS, SectionFacts, anchorOf, count, day, when } from "./voiceKit";

interface HealthRow { key: string; label: string; state: { tone: Tone; word: string }; detail: React.ReactNode }

const NOT_REPORTED = { tone: "neutral" as Tone, word: "Not reported" };

function rows(o: Overview, now: Date): HealthRow[] {
  const age = snapshotAge(o, now);
  const s = healthSummary(o);
  const published = when(o.snapshot?.published_at);
  const out: HealthRow[] = [];

  out.push({
    key: "snapshot",
    label: "Figures from the lesson monitor",
    state: !o.snapshot
      ? { tone: "warn", word: "Not published yet" }
      : age.stale
        ? { tone: "warn", word: "Out of date" }
        : { tone: "neutral", word: "Published" },
    detail: o.snapshot
      ? `Published ${published ?? "at an unknown time"}, ${Math.round(age.hours ?? 0)} hours ago. Older than ${VOICE_RULES.staleHours} hours counts as out of date.`
      : "Nothing has been published, so the seconds of voice, the models' figures and the engine's health are unknown.",
  });

  out.push({
    key: "engine",
    label: "Speaker engine",
    state: s && s.engine ? { tone: "neutral", word: "Reported" } : NOT_REPORTED,
    detail: s && s.engine ? s.engine : "The latest figures name no engine.",
  });

  out.push({
    key: "last-run",
    label: "Last lesson processed",
    state: !s ? NOT_REPORTED : s.lastRun ? { tone: "neutral", word: "Reported" } : { tone: "neutral", word: "None yet" },
    detail: !s ? "Not in the latest figures." : s.lastRun ? when(s.lastRun) ?? s.lastRun : "The engine reports no lesson processed.",
  });

  out.push({
    key: "alignment",
    label: "Mic alignment",
    state: !s
      ? NOT_REPORTED
      : s.micChecks === 0
        ? { tone: "neutral", word: "No mic tracks reported" }
        : s.rejected + s.overLimit > 0
          ? { tone: "warn", word: "Some mics left out" }
          : { tone: "success", word: `All within ${VOICE_RULES.residualMsLimit} ms` },
    detail: !s
      ? "Not in the latest figures."
      : `${count(s.micChecks)} mic ${s.micChecks === 1 ? "track" : "tracks"} in the last ${count(s.lessons)} ${s.lessons === 1 ? "lesson" : "lessons"}: ${count(s.rejected)} rejected, ${count(s.overLimit)} lined up worse than ${VOICE_RULES.residualMsLimit} ms. A mic that is rejected or lines up worse is left out of that lesson.`,
  });

  out.push({
    key: "processing",
    label: "Processing time",
    state: s && s.lessons > 0 ? { tone: "neutral", word: "Reported" } : NOT_REPORTED,
    detail: s && s.lessons > 0 ? `${s.minutes} minutes in all for the last ${count(s.lessons)} ${s.lessons === 1 ? "lesson" : "lessons"}.` : "Not in the latest figures.",
  });

  out.push({ key: "failures", label: "Failed or refused runs", state: NOT_REPORTED, detail: "This page's data does not include the outcome of each processing run." });
  out.push({ key: "swaps", label: "Swapped mics", state: NOT_REPORTED, detail: "Found per lesson, in the lesson's own report; not in this page's data." });
  out.push({ key: "missing", label: "Missing recordings", state: NOT_REPORTED, detail: "This page's data does not list lessons that should have been recorded." });
  return out;
}

function micWord(r: HealthView["lessons"][number]["residuals"][number]): string {
  if (r.rejected) return `${r.mic}: rejected (${r.rejected.replace(/_/g, " ")})`;
  if (r.ms === null) return `${r.mic}: not measured`;
  return `${r.mic}: ${r.ms.toFixed(1)} ms${r.bad ? `, worse than ${VOICE_RULES.residualMsLimit} ms` : ""}`;
}

function LessonTable({ h }: { h: HealthView }) {
  if (h.lessons.length === 0) {
    return <EmptyState kind="none" compact title="No lessons in the engine's report" body="Lessons appear here once the four-mic engine has processed one." />;
  }
  return (
    <>
      <div className="hidden sm:block">
        <Table caption="Recent lessons the engine processed">
          <Thead>
            <tr>
              <Th>Lesson</Th>
              <Th>Tracks</Th>
              <Th>Mics lined up</Th>
              <Th numeric>Processing</Th>
            </tr>
          </Thead>
          <Tbody>
            {h.lessons.map((l, i) => (
              <Tr key={`${l.date ?? "none"}-${i}`}>
                <Td>{day(l.date) ?? "Date not reported"}</Td>
                <Td>{l.tracks.length ? l.tracks.join(", ") : "None reported"}</Td>
                <Td>
                  {l.residuals.length === 0 ? (
                    "None reported"
                  ) : (
                    <ul className="space-y-1">
                      {l.residuals.map((r) => (
                        <li key={r.mic} className="flex flex-wrap items-center gap-2">
                          {r.bad ? <StatusBadge tone="warn">Left out</StatusBadge> : null}
                          <span className="tabular-nums">{micWord(r)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Td>
                <TdNum>{l.minutes} min</TdNum>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </div>
      <RowList className="sm:hidden">
        {h.lessons.map((l, i) => (
          <RowItem
            key={`${l.date ?? "none"}-${i}`}
            title={day(l.date) ?? "Date not reported"}
            trailing={`${l.minutes} min`}
            fields={[
              { label: "Tracks", value: l.tracks.length ? l.tracks.join(", ") : "None reported" },
              {
                label: "Mics lined up",
                value: l.residuals.length ? l.residuals.map((r) => (r.bad ? `${micWord(r)} (left out)` : micWord(r))).join("; ") : "None reported",
              },
            ]}
          />
        ))}
      </RowList>
    </>
  );
}

export function HealthSection({ o, diag }: { o: Overview; diag?: SectionDiagnostic }) {
  const list = rows(o, new Date());
  const h = healthView(o);
  const steps = nextSteps(o);
  return (
    <Section
      id={anchorOf("health")}
      tabIndex={-1}
      className={ANCHOR_CLASS}
      title="Recording and processing health"
      description="What the lesson monitor reported about its own runs. Anything it did not report reads as not reported, not as fine."
    >
      <SectionFacts d={diag} />
      <div className="space-y-10">
        <dl className="divide-y divide-hec-line border-y border-hec-line">
          {list.map((r) => (
            <div key={r.key} className="grid min-w-0 gap-2 py-4 sm:grid-cols-12 sm:gap-6">
              <dt className="text-hec-small font-medium text-hec-ink sm:col-span-4">{r.label}</dt>
              <dd className="sm:col-span-3">
                <StatusBadge tone={r.state.tone}>{r.state.word}</StatusBadge>
              </dd>
              <dd className="min-w-0 text-hec-small text-hec-ink-soft sm:col-span-5">{r.detail}</dd>
            </div>
          ))}
        </dl>

        {h ? (
          <div className="space-y-4">
            <h3 className="font-display text-hec-h2 font-medium text-hec-ink">Recent lessons, four-mic engine</h3>
            <LessonTable h={h} />
          </div>
        ) : null}

        <div className="space-y-4">
          <h3 className="font-display text-hec-h2 font-medium text-hec-ink">Setting it up, in order</h3>
          <ol className="space-y-3">
            {steps.map((s) => (
              <li key={s.text} className="flex min-w-0 items-start gap-3 text-hec-small">
                {s.done ? (
                  <CircleCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" />
                ) : (
                  <CircleDashed aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-faint" />
                )}
                <span className="min-w-0">
                  <span className="sr-only">{s.done ? "Done: " : "Not yet: "}</span>
                  <span className={s.done ? "text-hec-ink-soft" : "text-hec-ink"}>{s.text}</span>
                  <span aria-hidden="true" className="ml-2 text-hec-caption text-hec-ink-faint">{s.done ? "Done" : "Not yet"}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}
