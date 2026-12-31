import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Section, StatusBadge, TextLink, type HeadingLevel } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useNameVoiceGroup } from "@/hooks/useLessonMonitor";
import { useVoicePrintStatus } from "@/components/voiceRollCall/PrintStatusList";
import {
  byChild, hasLarkMicsInReport, partLabel, quickYes, READING_CONFIRMATIONS, resultWords, rollCallResults, rollCallSummary, withGroupRows,
  type GroupAnswer, type RollCallResult,
} from "@/lib/voiceRollCall";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/**
 * "Voice roll call" on the lesson report: each child's parts as the lesson monitor found them (body.mics.enrol.
 * roll_call), with the answer to the child's voice group read from the same rows "Name the voices" shows. A full
 * roll call reads "Ready to confirm", or why not and what to do next time. A daily reading (owner, 1 Dec 2026) reads
 * "Learned by itself" (with "Not <child>", which takes it back out) or "Waiting for you" with the reason and
 * "Yes, <child>" / "Not <child>"; a reading that may be another child or voice (sounds like another child, another
 * mic, two voices, models disagree, any reason this screen does not know) has no one-tap yes: the teacher listens and
 * answers under Name the voices. Nothing for a lesson without either. Staff only: the report is the lesson teacher's.
 *
 * The rows handed in carry a fixed list of columns; the reading's own columns (kind, answer_source, wait_reason,
 * 20261201170000) are read here with select("*"), and their absence (before the migration) reads as a teacher's
 * answer and no reason.
 */
export type { GroupAnswer } from "@/lib/voiceRollCall";

export function withAnswers(results: RollCallResult[], rows: GroupAnswer[] | undefined): RollCallResult[] {
  return withGroupRows(results, rows);
}

/** The report id the rows were read for: the prop, else the voice-groups query whose data these rows are. */
function useReportIdOf(reportId: string | null | undefined, rows: GroupAnswer[] | undefined): string | null {
  const qc = useQueryClient();
  return useMemo(() => {
    if (reportId) return reportId;
    if (!rows) return null;
    const hit = qc.getQueryCache().findAll({ queryKey: ["lesson-monitor", "voices"] }).find((q) => q.state.data === rows);
    const k = hit?.queryKey?.[2];
    return typeof k === "string" ? k : null;
  }, [reportId, rows, qc]);
}

interface ExtraRow extends GroupAnswer { class_id?: string | null }

export function RollCallResults({ body, rows, nameOf, headingAs = "h2", reportId }: {
  body: unknown;
  rows: GroupAnswer[] | undefined;
  nameOf: (id: string) => string;
  headingAs?: HeadingLevel;
  /** The lesson monitor report these rows belong to; found from the rows' own query when not given. */
  reportId?: string | null;
}) {
  const raw = useMemo(() => rollCallResults(body), [body]);
  const rid = useReportIdOf(reportId, rows);
  const [, setParams] = useSearchParams();
  const name = useNameVoiceGroup();

  // The reading columns, under the voice groups' own key so a saved answer refreshes them too.
  const extra = useQuery({
    queryKey: ["lesson-monitor", "voices", rid, "reading"],
    enabled: !!rid && raw.length > 0,
    retry: false,
    queryFn: async (): Promise<ExtraRow[] | null> => {
      const { data, error } = await db.from("lesson_monitor_voice_groups").select("*").eq("report_id", rid);
      if (error) return null;
      return (data ?? []) as ExtraRow[];
    },
  });
  const results = withGroupRows(raw, extra.data ?? rows);

  // "Reading 1 of 2": the child's confirmed readings so far (the class's status), read only when a reading waits for it.
  const classId = (extra.data ?? []).find((r) => typeof r.class_id === "string")?.class_id ?? null;
  const needsCount = results.some((r) => r.wait === "first_readings" && !r.answer);
  const status = useVoicePrintStatus(needsCount ? classId : null);
  const confirmedOf = (id: string) => status.data?.children.find((c) => c.id === id)?.reading?.confirmed ?? null;

  if (!results.length) {
    if (!hasLarkMicsInReport(body)) return null;
    return (
      <Section title="Voice roll call" as={headingAs} size="md" divided={false}
        action={<StatusBadge tone="warn">Not done in this lesson</StatusBadge>}
        description="No voice roll call was recorded in this lesson.">
        <div role="status" data-no-roll-call-notice=""
          className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink space-y-1">
          <p className="font-medium">Automatic child naming needs a voice roll call (or tapped speaking turns) in the lesson.</p>
          <p className="text-hec-ink-soft">
            At the start of the next lesson, open Voice roll call once every microphone is on and let each child read and speak for about 30 seconds on their own microphone.
          </p>
        </div>
      </Section>
    );
  }
  const kids = byChild(results);
  const hasScript = results.some((r) => r.part === "script");
  const hasRoll = results.some((r) => r.part === "read" || r.part === "talk");
  const title = hasScript && hasRoll ? "Voice roll call and daily reading" : hasScript ? "Daily voice reading" : "Voice roll call";

  const answer = (g: string, childId: string, kind: "yes" | "not", wasAuto: boolean, rollCall = false) => {
    if (!rid) return;
    const child = nameOf(childId);
    name.mutate(
      { reportId: rid, group: g, answer: kind === "yes" ? "child" : "unknown", childId: kind === "yes" ? childId : null },
      {
        onSuccess: () => {
          toast.success(kind === "yes" ? `Saved: ${child}.`
            : wasAuto && rollCall ? `Taken back out. ${child}'s voice waits for your yes the next ${READING_CONFIRMATIONS} times.`
            : wasAuto ? `Taken back out. ${child}'s next ${READING_CONFIRMATIONS} readings wait for you.` : `Saved: not ${child}.`);
        },
        onError: (e: unknown) => toast.error(`Not saved: ${e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)}`),
      },
    );
  };
  const listen = (g: string) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("view", "speakers");
      p.set("group", g);
      return p;
    }, { replace: false });
  };

  return (
    <Section title={title} as={headingAs} size="md" divided={false} description={rollCallSummary(results)}>
      <ul className="divide-y divide-hec-line" aria-label="Each child's voice roll call and reading">
        {kids.map((k) => {
          const child = nameOf(k.childId);
          // One answer per voice group: a full roll call's read and talk share one group; a reading has its own.
          const readingGroups = [...new Map(k.parts.filter((p) => p.part === "script" && p.outcome === "group" && p.group)
            .map((p): [string, RollCallResult] => [p.group as string, p])).values()];
          // A roll call that taught by itself (a clean one does since 10 Dec 2026) gets the same undo, once per group.
          const autoRollCalls = [...new Map(k.parts.filter((p) => p.part !== "script" && p.outcome === "group" && p.group && p.autoLearned)
            .map((p): [string, RollCallResult] => [p.group as string, p])).values()];
          const words = k.parts.map((p) => resultWords(p, nameOf, { childName: child, confirmedSoFar: confirmedOf(k.childId), onReport: true }));
          return (
            <li key={k.childId} className="space-y-2 py-3">
              <p className="text-hec-body font-semibold text-hec-ink">{child}</p>
              <ul className="space-y-2">
                {k.parts.map((p, i) => {
                  const w = words[i];
                  // What to do is said once per child, after the last part that says it (a full roll call's read and
                  // talk share one voice group, and so one sentence).
                  const next = w.next && !words.slice(i + 1).some((x) => x.next === w.next) ? w.next : null;
                  return (
                    <li key={i} className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-hec-small text-hec-ink-soft">{partLabel(p)}{p.seconds !== null ? `, ${Math.round(p.seconds)} s` : ""}</span>
                        <StatusBadge tone={w.tone}>{w.title}</StatusBadge>
                      </div>
                      <p className="text-hec-small text-hec-ink">{w.why}</p>
                      {next ? <p className="text-hec-small text-hec-ink-soft">{next}</p> : null}
                    </li>
                  );
                })}
              </ul>
              {rid ? autoRollCalls.map((p) => {
                const g = p.group as string;
                return (
                  <div key={g} className="flex flex-wrap items-center gap-2">
                    <TextLink className="min-w-hec-target justify-center" onClick={() => listen(g)}>Listen</TextLink>
                    <Button size="sm" variant="outline" disabled={name.isPending && name.variables?.group === g}
                      onClick={() => answer(g, k.childId, "not", true, true)}>
                      Not {child}
                    </Button>
                  </div>
                );
              }) : null}
              {rid ? readingGroups.map((p) => {
                const g = p.group as string;
                const pending = name.isPending && name.variables?.group === g;
                if (p.autoLearned) {
                  return (
                    <div key={g} className="flex flex-wrap items-center gap-2">
                      <TextLink className="min-w-hec-target justify-center" onClick={() => listen(g)}>Listen</TextLink>
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => answer(g, k.childId, "not", true)}>
                        Not {child}
                      </Button>
                    </div>
                  );
                }
                if (p.answer) return null;
                // A one-tap yes only where the engine found nothing pointing at another child or voice: a yes is a
                // confirmed sample that later readings are judged against. Otherwise the teacher listens and answers
                // under Name the voices. "Not" never teaches, so it is always here.
                const quick = quickYes(p);
                return (
                  <div key={g} className="flex flex-wrap items-center gap-2">
                    <TextLink className="min-w-hec-target justify-center" onClick={() => listen(g)}>{quick ? "Listen" : "Listen and answer"}</TextLink>
                    {quick ? (
                      <Button size="sm" variant="outline" disabled={pending} onClick={() => answer(g, k.childId, "yes", false)}>
                        Yes, {child}
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" disabled={pending} onClick={() => answer(g, k.childId, "not", false)}>
                      Not {child}
                    </Button>
                  </div>
                );
              }) : null}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
