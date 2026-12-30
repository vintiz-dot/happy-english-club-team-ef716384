import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Sparkles } from "lucide-react";
import { EmptyState, ErrorState, FOCUS, Section, SkeletonRows, StatusBadge, TextLink } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { PeriodPicker } from "@/components/speakingJourney/PeriodPicker";
import { JourneyDetail } from "@/components/speakingJourney/JourneyDetail";
import { HowCounted } from "@/components/speakingJourney/HowCounted";
import { FluencyChecks } from "@/components/speakingJourney/FluencyChecks";
import { supabase } from "@/integrations/supabase/client";
import { lessonDay } from "@/lib/lessonWorkspace";
import { readDecision } from "@/lib/lessonHighlights";
import {
  byMonth, draftsToApprove, kindCounts, needsYouLine, voiceGroupsToName,
  type DraftCard, type EvidenceRow,
} from "@/lib/learningJourney";
import {
  hanoiToday, inRange, periodRange, previousRange, talkTime, type JourneyRow, type PeriodKey, type Range,
} from "@/lib/speakingJourney";
import { cn } from "@/lib/utils";

/**
 * The Journey tab of a child's profile, for staff (owner, 7 Dec 2026, step 3). A teacher sees what their own classes
 * hold for a child they teach; an admin sees everything. The database decides that: speaking_journey_for_student and
 * learning_journey_evidence scope by the caller, and the highlight drafts are read under their staff-only policy.
 *
 * Three parts: what waits on staff for this child (highlights to approve, voice groups to name), their speaking with
 * where each second came from, and every verified piece of learning in the period, newest first.
 */
const db = supabase as any;

function must<T>(r: { data: T | null; error: any }): T | null {
  if (r.error) throw r.error;
  return r.data;
}

const notOnYet = (e: unknown) => /learning_journey_evidence|speaking_journey_for_student|schema cache|does not exist|42883|PGRST202/i
  .test(`${(e as any)?.code ?? ""} ${(e as any)?.message ?? ""}`);

export function StudentJourneyTab({
  studentId, studentName, joined, canNameVoices,
}: {
  studentId: string;
  studentName: string;
  /** The day the child joined (YYYY-MM-DD), for "Since joining HEC". */
  joined: string | null;
  /** A teacher names voice groups on the lesson monitor's page (teachers only). */
  canNameVoices: boolean;
}) {
  const qc = useQueryClient();
  const [period, setPeriod] = useState<PeriodKey>("2m");
  const [custom, setCustom] = useState<Range | undefined>(undefined);
  const today = hanoiToday();
  const range = periodRange(period, today, period === "all" ? { from: joined ?? undefined } : custom);
  const before = previousRange(range);
  // "Since joining" has nothing before it worth comparing, and doubling it could pass the database's longest period.
  const readFrom = period === "all" ? range.from : before.from;
  const given = studentName.trim().split(/\s+/).pop() || studentName;

  const speaking = useQuery({
    queryKey: ["student-journey", "speaking", studentId, readFrom, range.to],
    queryFn: async () =>
      (must(await db.rpc("speaking_journey_for_student", { p_student: studentId, p_from: readFrom, p_to: range.to })) ?? []) as JourneyRow[],
  });
  const evidence = useQuery({
    queryKey: ["student-journey", "evidence", studentId, range.from, range.to],
    queryFn: async () =>
      (must(await db.rpc("learning_journey_evidence", { p_student: studentId, p_from: range.from, p_to: range.to })) ?? []) as EvidenceRow[],
  });
  const drafts = useQuery({
    queryKey: ["student-journey", "drafts", studentId],
    queryFn: async () => {
      const r = await db.from("lesson_highlight_cards")
        .select("id, session_id, class_id, quote_en, quote_vi, tag, tag_word, source, status, session:sessions(date)")
        .eq("student_id", studentId).eq("status", "draft").limit(50);
      if (r.error) return [] as DraftCard[]; // no highlights here yet: nothing waits
      return (r.data ?? []) as DraftCard[];
    },
  });

  const rows = speaking.data ?? [];
  const nowRows = useMemo(() => rows.filter((r) => inRange(r, range)), [rows, range.from, range.to]);
  const beforeRows = useMemo(() => (period === "all" ? [] : rows.filter((r) => inRange(r, before))), [rows, period, before.from, before.to]);
  const voiceLessons = useMemo(() => voiceGroupsToName(nowRows), [nowRows]);
  const draftViews = useMemo(() => draftsToApprove(drafts.data ?? []), [drafts.data]);
  const groups = useMemo(() => byMonth(evidence.data ?? []), [evidence.data]);
  const counts = useMemo(() => kindCounts(evidence.data ?? []), [evidence.data]);

  const classIds = useMemo(() => [...new Set([
    ...rows.map((r) => r.class_id), ...(evidence.data ?? []).map((e) => e.class_id), ...draftViews.map((d) => d.classId),
  ].filter(Boolean))] as string[], [rows, evidence.data, draftViews]);
  const classes = useQuery({
    queryKey: ["student-journey", "classes", classIds.join(",")],
    enabled: classIds.length > 0,
    queryFn: async () => (must<any[]>(await db.from("classes").select("id, name").in("id", classIds)) ?? []),
  });
  const classNameOf = (id: string | null) => (id ? classes.data?.find((c: any) => c.id === id)?.name ?? "A class" : "");

  // Approve one draft with a tap. The row says "Approved" at once; the database has the last word.
  const [done, setDone] = useState<Record<string, "approved" | "refused" | "failed" | "busy">>({});
  const approve = async (id: string, sessionId: string) => {
    setDone((d) => ({ ...d, [id]: "busy" }));
    try {
      const r = await db.rpc("lesson_highlights_decide", { p_session: sessionId, p_approve: [id], p_remove: [] });
      if (r.error) throw r.error;
      const res = readDecision(r.data);
      setDone((d) => ({ ...d, [id]: res.approved > 0 ? "approved" : "refused" }));
      void qc.invalidateQueries({ queryKey: ["student-journey", "evidence", studentId] });
    } catch {
      setDone((d) => ({ ...d, [id]: "failed" }));
    }
  };

  const waitingDrafts = draftViews.filter((d) => done[d.id] !== "approved" && done[d.id] !== "refused").length;
  const openGroups = voiceLessons.reduce((a, l) => a + l.open, 0);
  const needsYou = needsYouLine(waitingDrafts, voiceLessons.length, openGroups);
  const switchedOff = notOnYet(speaking.error) || notOnYet(evidence.error);

  return (
    <div className="space-y-10">
      <PeriodPicker value={period} range={range} sinceJoining={joined}
        onChange={(k) => { setPeriod(k); if (k === "custom") setCustom(range); }}
        onCustom={(r) => setCustom(r)} />

      {draftViews.length || voiceLessons.length ? (
        <Section as="h2" title="Needs you" description={needsYou ?? "All done. Thank you."}>
          <div className="space-y-6">
            {draftViews.length ? (
              <ul className="space-y-3" aria-label="Highlights waiting for a teacher">
                {draftViews.map((d) => {
                  const state = done[d.id];
                  return (
                    <li key={d.id}
                      className={cn("rounded-hec-md border border-hec-line bg-hec-raised p-4 transition-opacity duration-hec-hover ease-hec motion-reduce:transition-none",
                        state === "approved" && "opacity-70")}>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-1">
                          <p className="text-hec-small text-hec-ink-soft">
                            {d.date ? lessonDay(d.date) : "A lesson"}{d.classId ? ` · ${classNameOf(d.classId)}` : ""} · {d.tag.en}
                          </p>
                          <blockquote className="hang-quote text-hec-body font-medium text-hec-ink">"{d.quote}"</blockquote>
                          {d.quoteVi ? <p className="text-hec-small text-hec-ink-soft">{d.quoteVi}</p> : null}
                          <p className="text-hec-small text-hec-ink-soft">Found from {d.source}.</p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {state === "approved" ? (
                            <StatusBadge tone="success"><Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />Approved</StatusBadge>
                          ) : state === "refused" ? (
                            <StatusBadge tone="warn">Can't be shown (family said no or the child left)</StatusBadge>
                          ) : (
                            <Button size="sm" onClick={() => void approve(d.id, d.sessionId)} disabled={state === "busy"}
                              className="active:scale-[0.97] motion-reduce:active:scale-100">
                              {state === "busy" ? "Approving..." : "Approve"}
                            </Button>
                          )}
                          <TextLink to={`/teacher/lesson-highlights/${d.sessionId}`}>Whole lesson</TextLink>
                        </div>
                      </div>
                      {state === "failed" ? (
                        <p role="alert" className="mt-2 text-hec-small text-hec-danger">That didn't go through. Nothing changed; try again.</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {voiceLessons.length ? (
              <div className="space-y-2">
                <p className="text-hec-body text-hec-ink">
                  {given} was in these lessons and some voices there have no name yet. Naming them can add to what's counted for {given}.
                </p>
                <ul className="divide-y divide-hec-line rounded-hec-md border border-hec-line">
                  {voiceLessons.map((l) => (
                    <li key={l.reportId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-hec-small">
                      <span className="text-hec-ink">{lessonDay(l.date)} · {classNameOf(l.classId)}</span>
                      <span className="flex items-center gap-3">
                        <span className="tabular-nums text-hec-ink-soft">{l.open} to name</span>
                        {canNameVoices ? (
                          <Link to={`/teacher/lesson-reports?report=${l.reportId}`}
                            className={cn("min-h-hec-target inline-flex items-center font-medium text-hec-ink underline underline-offset-4", FOCUS)}>
                            Name voices
                          </Link>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </Section>
      ) : null}

      {switchedOff ? (
        <EmptyState kind="processing" title="The learning journey isn't switched on yet"
          body="The database change for it hasn't been applied. Once it is, everything already recorded shows here." />
      ) : (
        <>
          <Section as="h2" title="Speaking"
            description="Only what a teacher tied to this child: a voice group they named, a tap, or a Lark mic where they seated the child alone.">
            {speaking.isLoading ? (
              <SkeletonRows rows={4} label="Loading speaking" />
            ) : speaking.error ? (
              <ErrorState title="Speaking couldn't be loaded" body="Nothing was changed." onRetry={() => void speaking.refetch()} retrying={speaking.isFetching} />
            ) : nowRows.length === 0 ? (
              <EmptyState kind="none" compact title="No recorded lessons in this period"
                body="A lesson shows here once it has been recorded and its report made. Try a longer period." />
            ) : (
              <div className="space-y-4">
                <SourceLine rows={nowRows} />
                <JourneyDetail audience="staff" range={range} rows={nowRows} beforeRows={beforeRows}
                  classNameOf={new Set(nowRows.map((r) => r.class_id)).size > 1 ? (id) => classNameOf(id) : undefined} />
              </div>
            )}
          </Section>

          <FluencyChecks studentId={studentId} nameOf={() => given} />

          <Section as="h2" title="Everything checked by a teacher"
            description="Homework, videos, class work, scores, words, levels, tests, reports and highlights. Only what a person marked, approved or recorded; AI drafts never appear here.">
            {evidence.isLoading ? (
              <SkeletonRows rows={5} label="Loading the journey" />
            ) : evidence.error ? (
              <ErrorState title="The journey couldn't be loaded" body="Nothing was changed." onRetry={() => void evidence.refetch()} retrying={evidence.isFetching} />
            ) : groups.length === 0 ? (
              <EmptyState kind="none" compact title="Nothing checked in this period"
                body="Graded homework, approved videos and the rest show here as teachers check them." />
            ) : (
              <div className="space-y-8">
                <p className="text-hec-small text-hec-ink-soft">{counts.map((c) => `${c.count} ${c.label.en.toLowerCase()}`).join(" · ")}</p>
                {groups.map((g) => (
                  <div key={g.key} className="space-y-3">
                    <h3 className="text-hec-small font-semibold uppercase tracking-wide text-hec-ink-soft">{g.label}</h3>
                    <ol className="space-y-2">
                      {g.items.map((it) => (
                        <li key={it.key} className="grid grid-cols-[5.5rem_1fr] gap-3 rounded-hec-md border border-hec-line bg-hec-raised px-4 py-3">
                          <span className="pt-0.5 text-hec-small tabular-nums text-hec-ink-soft">{lessonDay(it.date).replace(/\s\d{4}$/, "")}</span>
                          <div className="min-w-0 space-y-1">
                            <p className="text-hec-body text-hec-ink">
                              <span className="font-medium">{it.title}</span>
                              <span className="text-hec-ink-soft"> · {it.kindLabel.en}{it.classId ? ` · ${classNameOf(it.classId)}` : ""}</span>
                            </p>
                            {it.quote ? (
                              <p className="flex gap-2 text-hec-body text-hec-ink">
                                <Sparkles className="mt-1 h-4 w-4 shrink-0 text-hec-brass" aria-hidden="true" />
                                <span>"{it.quote}"{it.quoteVi ? <span className="block text-hec-small text-hec-ink-soft">{it.quoteVi}</span> : null}</span>
                              </p>
                            ) : null}
                            {it.facts.length ? <p className="text-hec-small text-hec-ink">{it.facts.join(" · ")}</p> : null}
                            {it.note ? <p className="whitespace-pre-line text-hec-small text-hec-ink-soft">{it.note}</p> : null}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </>
      )}

      <HowCounted />
    </div>
  );
}

/** Where the period's seconds came from, by source. */
function SourceLine({ rows }: { rows: JourneyRow[] }) {
  const sum = (k: "named_s" | "tapped_s" | "seat_s") => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const parts = [
    { label: "named by a teacher", s: sum("named_s") },
    { label: "tapped in class", s: sum("tapped_s") },
    { label: "seated alone at a mic", s: sum("seat_s") },
  ].filter((p) => p.s > 0);
  if (!parts.length) return null;
  return (
    <p className="text-hec-small text-hec-ink-soft">
      Where it came from: {parts.map((p) => `${talkTime(p.s)} ${p.label}`).join(", ")}.
    </p>
  );
}
