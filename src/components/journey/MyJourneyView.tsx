import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Flag, MessageCircleQuestion, Sparkles, Star, Trophy, Type } from "lucide-react";
import { EmptyState, ErrorState, Section, SkeletonRows } from "@/components/aurelia";
import { CountTo, reward, soft, useMotionLevel } from "@/components/fx";
import { PeriodPicker } from "@/components/speakingJourney/PeriodPicker";
import { JourneyDetail } from "@/components/speakingJourney/JourneyDetail";
import { HowCounted } from "@/components/speakingJourney/HowCounted";
import { supabase } from "@/integrations/supabase/client";
import { jw, type JourneyCopyKey } from "@/lib/copy/journey";
import { lessonDay } from "@/lib/lessonWorkspace";
import {
  byMonth, joinedOn, milestones, nextMilestones, reachedMilestones, type EvidenceRow, type Milestone, type MilestoneGroup,
} from "@/lib/learningJourney";
import {
  RULES, addDays, hanoiToday, inRange, periodRange, previousRange, summarize, talkTime,
  type JourneyRow, type PeriodKey, type Range,
} from "@/lib/speakingJourney";
import { cn } from "@/lib/utils";

/**
 * "My journey" (owner, 7 Dec 2026, step 4): one child's English over time, for the child's own login and for the
 * family. Read through speaking_journey_for_student and learning_journey_evidence, which ask can_view_student, so a
 * login sees only its own child. Everything here was checked by a person; the voice engine's own guesses never appear.
 * The child is compared only with their own past.
 *
 * Motion (apple-design, the Aurelia kit): figures count up from zero once, milestones settle in on a spring, progress
 * bars grow on a soft spring. The person's motion level decides it: "calm" keeps the counts and drops the springs,
 * "off" shows everything at once.
 */
const db = supabase as any;

function must<T>(r: { data: T | null; error: any }): T | null {
  if (r.error) throw r.error;
  return r.data;
}
const notOnYet = (e: unknown) => /learning_journey_evidence|speaking_journey_for_student|schema cache|does not exist|42883|PGRST202/i
  .test(`${(e as any)?.code ?? ""} ${(e as any)?.message ?? ""}`);

/** Bilingual text: Vietnamese first when `viFirst` is true (family), else English first. */
function Bi({
  k,
  vars,
  className,
  viClassName,
  viFirst = false,
}: {
  k: JourneyCopyKey;
  vars?: Record<string, string | number>;
  className?: string;
  viClassName?: string;
  viFirst?: boolean;
}) {
  const w = jw(k, vars);
  if (viFirst) {
    return (
      <span className={cn("block", className)}>
        <span lang="vi" className="block">{w.vi}</span>
        <span className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>{w.en}</span>
      </span>
    );
  }
  return (
    <span className={cn("block", className)}>
      <span className="block">{w.en}</span>
      <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>{w.vi}</span>
    </span>
  );
}

const GROUP_ICON: Record<MilestoneGroup, typeof Star> = {
  sentences: Type, words: Sparkles, questions: MessageCircleQuestion, level: Trophy, highlight: Star,
};

export function MyJourneyView({ studentId, audience, givenName }: {
  studentId: string;
  audience: "child" | "family";
  givenName: string;
}) {
  const level = useMotionLevel();
  const springs = level === "full";
  const today = hanoiToday();
  const [period, setPeriod] = useState<PeriodKey>("2m");
  const [custom, setCustom] = useState<Range | undefined>(undefined);

  // The day the child joined: everything since then is read once and cut to the period here.
  const joinedQ = useQuery({
    queryKey: ["my-journey", "joined", studentId],
    queryFn: async () => {
      const [s, e] = await Promise.all([
        db.from("students").select("created_at").eq("id", studentId).maybeSingle(),
        db.from("enrollments").select("start_date").eq("student_id", studentId),
      ]);
      return joinedOn(((e.data ?? []) as any[]).map((x) => x.start_date), s.data?.created_at ?? null);
    },
  });
  const joined = joinedQ.data ?? null;
  const whole = periodRange("all", today, { from: joined ?? addDays(today, -RULES.maxAllDays) });

  const speaking = useQuery({
    queryKey: ["my-journey", "speaking", studentId, whole.from, whole.to],
    enabled: !joinedQ.isLoading,
    queryFn: async () => (must(await db.rpc("speaking_journey_for_student", { p_student: studentId, p_from: whole.from, p_to: whole.to })) ?? []) as JourneyRow[],
  });
  const evidence = useQuery({
    queryKey: ["my-journey", "evidence", studentId, whole.from, whole.to],
    enabled: !joinedQ.isLoading,
    queryFn: async () => (must(await db.rpc("learning_journey_evidence", { p_student: studentId, p_from: whole.from, p_to: whole.to })) ?? []) as EvidenceRow[],
  });

  const range = periodRange(period, today, period === "all" ? { from: joined ?? undefined } : custom);
  const before = previousRange(range);
  const allRows = speaking.data ?? [];
  const allEvidence = evidence.data ?? [];
  const rows = useMemo(() => allRows.filter((r) => inRange(r, range)), [allRows, range.from, range.to]);
  const beforeRows = useMemo(() => (period === "all" ? [] : allRows.filter((r) => inRange(r, before))), [allRows, period, before.from, before.to]);
  const items = useMemo(() => allEvidence.filter((e) => e.item_date >= range.from && e.item_date <= range.to), [allEvidence, range.from, range.to]);
  const itemsBefore = useMemo(() => (period === "all" ? [] : allEvidence.filter((e) => e.item_date >= before.from && e.item_date <= before.to)),
    [allEvidence, period, before.from, before.to]);

  const now = useMemo(() => summarize(rows), [rows]);
  const prev = useMemo(() => summarize(beforeRows), [beforeRows]);
  const hasSentences = allRows.some((r) => r.sentences !== undefined && r.sentences !== null);
  const newWords = (xs: EvidenceRow[]) => xs.filter((e) => e.kind === "words").reduce((a, e) => a + (Number((e.detail as any)?.count) || 0), 0);
  const words = newWords(items), wordsBefore = newWords(itemsBefore);
  const ms = useMemo(() => milestones(allRows, allEvidence), [allRows, allEvidence]);
  const reached = reachedMilestones(ms);
  const next = nextMilestones(ms);
  const highlights = items.filter((e) => e.kind === "highlight" && (e.detail as any)?.quote);
  const groups = useMemo(() => byMonth(items.filter((e) => e.kind !== "highlight")), [items]);
  const atLeast = now.confidence === "low" || now.confidence === "none";

  const viFirst = audience === "family";
  const loading = joinedQ.isLoading || speaking.isLoading || evidence.isLoading;
  if (notOnYet(speaking.error) || notOnYet(evidence.error)) {
    return <EmptyState kind="processing" title={<Bi k="notOn" viFirst={viFirst} />} body={<Bi k="notOnBody" viFirst={viFirst} />} />;
  }
  if (speaking.error || evidence.error) {
    return (
      <ErrorState
        title={viFirst ? <Bi k="failed" viFirst /> : jw("failed").en}
        body={viFirst ? <Bi k="failedBody" viFirst viClassName="text-hec-caption" /> : jw("failedBody").en}
        onRetry={() => { void speaking.refetch(); void evidence.refetch(); }}
        retrying={speaking.isFetching || evidence.isFetching}
      />
    );
  }

  // Compared only with the child's own period before; a child is told only of growth or the same, a family all three.
  const cmp = (nowN: number, beforeN: number): JourneyCopyKey | null => {
    if (period === "all" || (nowN === 0 && beforeN === 0)) return null;
    if (nowN > beforeN) return "cmp.more";
    if (nowN === beforeN) return "cmp.same";
    return audience === "family" ? "cmp.fewer" : null;
  };

  const stats: { key: string; label: JourneyCopyKey; value: number; format?: (n: number) => string; note?: JourneyCopyKey | null; diff?: number }[] = [
    { key: "speaking", label: "stat.speaking", value: now.seconds, format: (n) => talkTime(n) },
    ...(hasSentences ? [{ key: "sentences", label: "stat.sentences" as JourneyCopyKey, value: now.sentences,
      note: cmp(now.sentences, prev.sentences), diff: Math.abs(now.sentences - prev.sentences) }] : []),
    { key: "words", label: "stat.words", value: words, note: cmp(words, wordsBefore), diff: Math.abs(words - wordsBefore) },
    { key: "lessons", label: "stat.lessons", value: now.lessonsObserved },
  ];

  return (
    <div className="space-y-12">
      <PeriodPicker bilingual viFirst={viFirst} value={period} range={range} sinceJoining={joined}
        onChange={(k) => { setPeriod(k); if (k === "custom") setCustom(range); }}
        onCustom={(r) => setCustom(r)} />

      {loading ? (
        <SkeletonRows rows={4} label={viFirst ? `${jw("loading").vi} · ${jw("loading").en}` : jw("loading").en} />
      ) : (
        <>
          {/* The period in four figures, each counting up once. */}
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map((s, i) => (
              <motion.div key={s.key}
                initial={springs ? { opacity: 0, y: 12 } : false} animate={{ opacity: 1, y: 0 }}
                transition={springs ? { ...soft, delay: i * 0.05 } : { duration: 0 }}
                className="rounded-hec-lg border border-hec-line bg-hec-raised p-4">
                <dt className="text-hec-small font-medium text-hec-ink"><Bi k={s.label} viFirst={viFirst} /></dt>
                <dd className="mt-3 text-hec-h2 font-semibold tracking-tight tabular-nums text-hec-ink">
                  <CountTo value={s.value} kind="count" from={0} format={s.format} id={`journey:${studentId}:${s.key}:${range.from}`} />
                </dd>
                {s.note ? <p className="mt-1 text-hec-small text-hec-ink-soft"><Bi k={s.note} vars={{ n: s.diff ?? 0 }} viFirst={viFirst} viClassName="text-hec-caption" /></p> : null}
              </motion.div>
            ))}
          </dl>
          {atLeast && now.lessonsObserved > 0 ? (
            <p className="-mt-8 text-hec-small text-hec-ink-soft"><Bi k="stat.atLeast" viFirst={viFirst} viClassName="text-hec-caption" /></p>
          ) : null}

          <Section as="h2" title={<Bi k="milestones.title" viFirst={viFirst} />}>
            <div className="space-y-8">
              {reached.length ? (
                <ul className="flex flex-wrap gap-3" aria-label={viFirst ? `${jw("milestones.title").vi} · ${jw("milestones.title").en}` : jw("milestones.title").en}>
                  {reached.map((m, i) => <Reached key={m.id} m={m} index={i} springs={springs} viFirst={viFirst} />)}
                </ul>
              ) : (
                <p className="text-hec-body text-hec-ink-soft"><Bi k="milestones.none" viFirst={viFirst} /></p>
              )}
              {next.length ? (
                <div className="space-y-3">
                  <h3 className="text-hec-small font-semibold text-hec-ink"><Bi k="milestones.next" viFirst={viFirst} /></h3>
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {next.map((m) => <Ahead key={m.id} m={m} springs={springs} animate={level !== "off"} viFirst={viFirst} />)}
                  </ul>
                </div>
              ) : null}
            </div>
          </Section>

          {highlights.length ? (
            <Section as="h2" title={<Bi k={audience === "child" ? "words.title.child" : "words.title.family"} vars={{ name: givenName }} viFirst={viFirst} />}
              description={<Bi k="words.body" viFirst={viFirst} />}>
              <ul className="grid gap-3 sm:grid-cols-2">
                {highlights.map((h, i) => (
                  <motion.li key={`${h.item_date}:${i}`}
                    initial={springs ? { opacity: 0, scale: 0.96 } : false} animate={{ opacity: 1, scale: 1 }}
                    transition={springs ? { ...reward, delay: Math.min(i, 6) * 0.04 } : { duration: 0 }}
                    className="rounded-hec-lg border border-hec-brass/40 bg-hec-raised p-4">
                    <p className="text-hec-small text-hec-ink-soft">{lessonDay(h.item_date)}</p>
                    {viFirst && (h.detail as any).quote_vi ? (
                      <>
                        <blockquote lang="vi" className="hang-quote mt-1 text-hec-h3 font-medium leading-snug tracking-tight text-hec-ink">{String((h.detail as any).quote_vi)}</blockquote>
                        <p className="hang-quote mt-1 text-hec-small text-hec-ink-soft">"{String((h.detail as any).quote)}"</p>
                      </>
                    ) : (
                      <>
                        <blockquote className="hang-quote mt-1 text-hec-h3 font-medium leading-snug tracking-tight text-hec-ink">"{String((h.detail as any).quote)}"</blockquote>
                        {(h.detail as any).quote_vi ? <p lang="vi" className="mt-1 text-hec-small text-hec-ink-soft">{String((h.detail as any).quote_vi)}</p> : null}
                      </>
                    )}
                  </motion.li>
                ))}
              </ul>
            </Section>
          ) : null}

          <Section as="h2" title={<Bi k="speaking.title" viFirst={viFirst} />}>
            {rows.length === 0 ? (
              <EmptyState kind="none" compact title={<Bi k="speaking.none" viFirst={viFirst} />} body={<Bi k="speaking.noneBody" viFirst={viFirst} />} />
            ) : (
              <JourneyDetail audience="family" viFirst={viFirst} range={range} rows={rows} beforeRows={beforeRows} />
            )}
          </Section>

          <Section as="h2" title={<Bi k="checked.title" viFirst={viFirst} />}>
            {groups.length === 0 ? (
              <EmptyState kind="none" compact title={<Bi k="checked.none" viFirst={viFirst} />} body={<Bi k="checked.noneBody" viFirst={viFirst} />} />
            ) : (
              <div className="space-y-8">
                {groups.map((g) => (
                  <div key={g.key} className="space-y-3">
                    <h3 className="text-hec-small font-semibold uppercase tracking-wide text-hec-ink-soft">{g.label}</h3>
                    <ol className="space-y-2">
                      {g.items.map((it) => (
                        <li key={it.key} className="grid grid-cols-[4.5rem_1fr] gap-3 rounded-hec-md border border-hec-line bg-hec-raised px-4 py-3">
                          <span className="pt-0.5 text-hec-small tabular-nums text-hec-ink-soft">{lessonDay(it.date).replace(/\s\d{4}$/, "")}</span>
                          <div className="min-w-0 space-y-1">
                            <p className="text-hec-body text-hec-ink">
                              <span className="font-medium">{it.title}</span>
                              {viFirst ? (
                                <>
                                  <span lang="vi" className="text-hec-ink-soft"> · {it.kindLabel.vi}</span>
                                  <span className="block text-hec-small text-hec-ink-soft">{it.kindLabel.en}</span>
                                </>
                              ) : (
                                <>
                                  <span className="text-hec-ink-soft"> · {it.kindLabel.en}</span>
                                  <span lang="vi" className="block text-hec-small text-hec-ink-soft">{it.kindLabel.vi}</span>
                                </>
                              )}
                            </p>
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

      <HowCounted title={viFirst ? `${jw("howCounted").vi} · ${jw("howCounted").en}` : `${jw("howCounted").en} · ${jw("howCounted").vi}`} />
    </div>
  );
}

function Reached({ m, index, springs, viFirst = false }: { m: Milestone; index: number; springs: boolean; viFirst?: boolean }) {
  const Icon = GROUP_ICON[m.group] ?? Flag;
  const reachedWord = jw("milestones.reachedOn", { date: lessonDay(m.reached!) });
  return (
    <motion.li
      initial={springs ? { opacity: 0, scale: 0.8, y: 6 } : false} animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={springs ? { ...reward, delay: Math.min(index, 8) * 0.05 } : { duration: 0 }}
      className="flex min-w-[12rem] max-w-full items-start gap-3 rounded-hec-lg border border-hec-brass/40 bg-hec-raised px-4 py-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-hec-brass/15 text-hec-brass">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        {viFirst ? (
          <>
            <span lang="vi" className="block text-hec-body font-medium text-hec-ink">{m.vi}</span>
            <span className="block text-hec-small text-hec-ink-soft">{m.en}</span>
            <span className="mt-1 block text-hec-caption text-hec-ink-soft">
              <span lang="vi">{reachedWord.vi}</span> · {reachedWord.en}
            </span>
          </>
        ) : (
          <>
            <span className="block text-hec-body font-medium text-hec-ink">{m.en}</span>
            <span lang="vi" className="block text-hec-small text-hec-ink-soft">{m.vi}</span>
            <span className="mt-1 block text-hec-caption text-hec-ink-soft">{reachedWord.en}</span>
          </>
        )}
      </span>
    </motion.li>
  );
}

function Ahead({ m, springs, animate, viFirst = false }: { m: Milestone; springs: boolean; animate: boolean; viFirst?: boolean }) {
  const Icon = GROUP_ICON[m.group] ?? Flag;
  const share = m.need > 0 ? Math.min(1, m.have / m.need) : 0;
  const words = jw("milestones.progress", { have: m.have, need: m.need });
  return (
    <li className="rounded-hec-lg border border-hec-line bg-hec-raised px-4 py-3">
      <div className="flex items-start gap-3">
        <Icon className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {viFirst ? (
            <>
              <p lang="vi" className="text-hec-body text-hec-ink">{m.vi}</p>
              <p className="text-hec-small text-hec-ink-soft">{m.en}</p>
            </>
          ) : (
            <>
              <p className="text-hec-body text-hec-ink">{m.en}</p>
              <p lang="vi" className="text-hec-small text-hec-ink-soft">{m.vi}</p>
            </>
          )}
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-hec-sunken" role="progressbar"
            aria-valuemin={0} aria-valuemax={m.need} aria-valuenow={m.have} aria-label={viFirst ? `${m.vi}: ${words.vi}` : `${m.en}: ${words.en}`}>
            <motion.div className="h-full origin-left rounded-full bg-hec-brass"
              initial={animate ? { scaleX: 0 } : false} animate={{ scaleX: share }}
              transition={springs ? soft : animate ? { duration: 0.24 } : { duration: 0 }} />
          </div>
          <p className="mt-1 text-hec-caption tabular-nums text-hec-ink-soft">
            {viFirst ? <><span lang="vi">{words.vi}</span> · {words.en}</> : words.en}
          </p>
        </div>
      </div>
    </li>
  );
}
