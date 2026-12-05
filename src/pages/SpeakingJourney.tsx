import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import Layout from "@/components/Layout";
import {
  EmptyState, ErrorState, FOCUS, Page, PageHeader, Section, SkeletonRows, Stat, StatRow, StatusBadge,
} from "@/components/aurelia";
import { PeriodPicker } from "@/components/speakingJourney/PeriodPicker";
import { CONFIDENCE_TONE, JourneyDetail } from "@/components/speakingJourney/JourneyDetail";
import { HowCounted } from "@/components/speakingJourney/HowCounted";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  CONFIDENCE_WORDS, DIRECTION_WORDS, classView, hanoiToday, inRange, one, pct, periodRange, previousRange, talkTime,
  type JourneyRow, type PeriodKey,
} from "@/lib/speakingJourney";
import { cn } from "@/lib/utils";

/**
 * /teacher/speaking-journey - every child's spoken contribution across the recorded lessons of a chosen period
 * (owner, 5 Dec 2026). Reads `speaking_journey_lessons` as the caller: RLS gives a teacher their own classes and an
 * admin every class. The figures are added up by src/lib/speakingJourney.ts; this page only lays them out.
 *
 * The address keeps the choice (?period=, ?from=&to= for custom, ?class=, ?student=), so a link opens the same view.
 */
const db = supabase as any;
const PERIOD_KEYS: PeriodKey[] = ["1w", "4w", "2m", "3m", "custom"];

function must<T>(r: { data: T | null; error: any }): T | null {
  if (r.error) throw r.error;
  return r.data;
}

export default function SpeakingJourney() {
  const { role } = useAuth() as any;
  const isAdmin = role === "admin";
  const [params, setParams] = useSearchParams();
  const periodParam = params.get("period") as PeriodKey | null;
  const period: PeriodKey = periodParam && PERIOD_KEYS.includes(periodParam) ? periodParam : "4w";
  const today = hanoiToday();
  const range = periodRange(period, today, { from: params.get("from") ?? undefined, to: params.get("to") ?? undefined });
  const before = previousRange(range);
  const cls = params.get("class") ?? "";
  const studentId = params.get("student") ?? "";

  const set = (patch: Record<string, string | null>) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
      return p;
    }, { replace: true });

  const data = useQuery({
    queryKey: ["speaking-journey", before.from, range.to],
    queryFn: async () => {
      const rows = (must(await db.from("speaking_journey_lessons").select("*")
        .gte("session_date", before.from).lte("session_date", range.to)
        .order("session_date", { ascending: true }).limit(20000)) ?? []) as JourneyRow[];
      const classIds = [...new Set(rows.map((r) => r.class_id))];
      const studentIds = [...new Set(rows.map((r) => r.student_id).filter(Boolean))] as string[];
      const classes: any[] = classIds.length ? (must<any[]>(await db.from("classes").select("id, name").in("id", classIds)) ?? []) : [];
      const students: any[] = studentIds.length ? (must<any[]>(await db.from("students").select("id, full_name").in("id", studentIds)) ?? []) : [];
      return {
        rows,
        classNames: new Map<string, string>(classes.map((c: any) => [c.id, c.name ?? "A class"])),
        studentNames: new Map<string, string>(students.map((s: any) => [s.id, s.full_name ?? "A child"])),
      };
    },
  });

  const rows = data.data?.rows ?? [];
  const classIds = useMemo(() => [...new Set(rows.filter((r) => inRange(r, range)).map((r) => r.class_id))], [rows, range.from, range.to]);
  const effectiveClass = cls && classIds.includes(cls) ? cls : classIds.length === 1 ? classIds[0] : cls;
  const classRows = useMemo(() => (effectiveClass ? rows.filter((r) => r.class_id === effectiveClass) : rows), [rows, effectiveClass]);
  const view = useMemo(() => classView(classRows, range), [classRows, range.from, range.to]);
  const nameOf = (id: string) => data.data?.studentNames.get(id) ?? "A child";
  const classNameOf = (id: string) => data.data?.classNames.get(id) ?? "A class";
  const children = [...view.children].sort((a, b) => nameOf(a.studentId).localeCompare(nameOf(b.studentId)));
  const selected = studentId ? children.find((c) => c.studentId === studentId) : undefined;
  const missingTable = data.error && /speaking_journey_lessons|schema cache|does not exist/i.test(String((data.error as any)?.message ?? ""));
  const notHeard = children.filter((c) => c.notHeardYet);

  return (
    <Layout title="Speaking journey">
      <Page variant="workspace">
        <PageHeader
          eyebrow={isAdmin ? undefined : "Class notes and reports"}
          title="Speaking journey"
          description="How much each child speaks in class, lesson by lesson, over the period you choose. Only speech a person tied to the child is counted, and every figure says how sure it is."
        />

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <PeriodPicker value={period} range={range}
            onChange={(k) => set(k === "custom" ? { period: k, from: range.from, to: range.to } : { period: k, from: null, to: null })}
            onCustom={(r) => set({ period: "custom", from: r.from, to: r.to })} />
          {classIds.length > 1 ? (
            <label className="min-w-0 space-y-2">
              <span className="block text-hec-small font-medium text-hec-ink">Class</span>
              <select value={effectiveClass} onChange={(e) => set({ class: e.target.value || null, student: null })}
                className={cn("min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body text-hec-ink sm:w-64", FOCUS)}>
                <option value="">Every class</option>
                {classIds.map((c) => <option key={c} value={c}>{classNameOf(c)}</option>)}
              </select>
            </label>
          ) : null}
        </div>

        {data.isLoading ? (
          <SkeletonRows rows={6} label="Loading the speaking journey" />
        ) : missingTable ? (
          <EmptyState kind="processing" title="The speaking journey is not switched on yet"
            body="The database change that keeps each lesson's speaking figures has not been applied. Once it is, every lesson monitor report still saved is counted at once." />
        ) : data.error ? (
          <ErrorState title="The speaking journey could not be loaded" body="Nothing was changed." onRetry={() => void data.refetch()} retrying={data.isFetching} />
        ) : children.length === 0 ? (
          <EmptyState kind="none" title="No recorded lessons in this period"
            body="A lesson appears here once the lesson monitor has made its report. Choose a longer period to see earlier lessons." />
        ) : (
          <>
            <Section title={effectiveClass ? classNameOf(effectiveClass) : "Every class"} as="h2" divided={false}
              description={`${view.coverage.lessons} recorded lesson${view.coverage.lessons === 1 ? "" : "s"} in this period.`}>
              <div className="mb-6 flex flex-wrap items-center gap-2">
                <StatusBadge tone={CONFIDENCE_TONE[view.confidence]}>{CONFIDENCE_WORDS[view.confidence].label}</StatusBadge>
                <span className="text-hec-small text-hec-ink-soft">{CONFIDENCE_WORDS[view.confidence].meaning}</span>
              </div>
              <StatRow columns={4}>
                <Stat label="Speech tied to a child" value={pct(view.coverage.share)}
                  hint={`${talkTime(view.coverage.attributedSeconds)} of ${talkTime(view.coverage.childSeconds)} of children's speech`} />
                <Stat label="Voice groups answered" value={`${view.coverage.groupsAnswered} of ${view.coverage.groups}`}
                  hint="Naming groups on each lesson report raises coverage for every child" />
                <Stat label="Typical talk time a lesson" value={talkTime(view.medianSecondsPerLesson)} hint="The median child" />
                <Stat label="Most-heard quarter of the class" value={pct(view.topQuarterShare)}
                  hint={view.topQuarterShare === null ? "Shown from 4 children" : "Share of all the talk time tied to children"} />
              </StatRow>
              {notHeard.length ? (
                <p className="mt-6 text-hec-body text-hec-ink">
                  <strong>Not heard yet:</strong> {notHeard.map((c) => nameOf(c.studentId)).join(", ")}. Present in lessons where
                  much of the speech was tied to children, with none tied to them. Worth a look on those lessons' reports: they
                  may be in an unnamed voice group.
                </p>
              ) : null}
            </Section>

            <Section title="Children" as="h2">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[48rem] text-left text-hec-small">
                  <caption className="sr-only">Each child's speaking in the period. Choose a child to see their journey.</caption>
                  <thead className="text-hec-ink-soft">
                    <tr className="border-b border-hec-line">
                      <th scope="col" className="py-2 pr-3 font-medium">Child</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Lessons</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Talk time a lesson</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Turns a lesson</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Words per turn</th>
                      <th scope="col" className="py-2 pr-3 text-right font-medium">Questions</th>
                      <th scope="col" className="py-2 pr-3 font-medium">Against the period before</th>
                      <th scope="col" className="py-2 font-medium">How sure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hec-line text-hec-ink">
                    {children.map((c) => (
                      <tr key={c.studentId} className={cn(c.studentId === studentId && "bg-hec-sunken")}>
                        <td className="py-2 pr-3">
                          <button type="button" onClick={() => set({ student: c.studentId === studentId ? null : c.studentId })}
                            aria-pressed={c.studentId === studentId}
                            className={cn("min-h-hec-target text-left font-medium text-hec-ink underline-offset-4 hover:underline", FOCUS)}>
                            {nameOf(c.studentId)}
                          </button>
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">{c.now.lessonsObserved}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{talkTime(c.now.secondsPerLesson)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{one(c.now.turnsPerLesson)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{one(c.now.wordsPerTurn)}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">{c.now.questions}</td>
                        <td className="py-2 pr-3 text-hec-ink-soft">{c.comparison ? DIRECTION_WORDS[c.comparison.direction].label : "Not enough to compare"}</td>
                        <td className="py-2">
                          <StatusBadge tone={CONFIDENCE_TONE[c.now.confidence]} nowrap>{CONFIDENCE_WORDS[c.now.confidence].label}</StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            {selected ? (
              <Section title={`${nameOf(selected.studentId)}'s journey`} as="h2">
                <JourneyDetail
                  key={selected.studentId}
                  rows={classRows.filter((r) => r.student_id === selected.studentId && inRange(r, range))}
                  beforeRows={classRows.filter((r) => r.student_id === selected.studentId && inRange(r, before))}
                  range={range} audience="staff" classNameOf={effectiveClass ? undefined : classNameOf} />
              </Section>
            ) : (
              <p className="text-hec-small text-hec-ink-soft">Choose a child's name to see their journey lesson by lesson.</p>
            )}
          </>
        )}

        <HowCounted />
      </Page>
    </Layout>
  );
}

