/**
 * StudentDefendLevel — the student's side of the CEFR Level Defense.
 *
 * Shows the level their teacher set and where things stand, and — when
 * a defense test is assigned — walks them through the adaptive multistage
 * test: three stages of CEFR-aligned questions (the difficulty adapts to how
 * they do), finishing with short writing tasks. Grading happens server-side
 * in the cefr-defense edge function; the student never sees answer keys.
 *
 * The child never sees what the AI made of the test (estimate, defended or
 * not, rationale) or the evidence audit: cefr-defense gives a child progress
 * only - "submitted, your teacher will review it" - and the level once a
 * teacher has approved one (approved_level). Nothing derived from an AI
 * reaches a child before a teacher approves.
 *
 * Aurelia STU-DOING: presentation only. The approved level is the hero; the facts (what the child did in the test,
 * the dates on record) are definition lists and a timeline; the evidence is the existing DefensePortfolio. The
 * conditions that offer "Start my defence" and the protections on every send (the 15 s / 180 s limits, answers kept
 * on the device) are exactly as they were. A failed read says so, with Retry; it is never "your teacher hasn't set a
 * level".
 */
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { motion } from "framer-motion";
import {
  EmptyState,
  ErrorState,
  Page,
  PageHeader,
  Section,
  SkeletonCard,
  Stat,
  StatRow,
  StatusBadge,
  Surface,
  Timeline,
  TimelineItem,
  EYEBROW,
} from "@/components/aurelia";
import { showSeal } from "@/components/fx/showSeal";
import { dur, ease, stagger, useMotionLevel } from "@/components/fx/motion";
import { pressClass } from "@/components/fx/Pressable";
import { Bi } from "@/components/student/band/Bi";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useCopy } from "@/lib/copy/useCopy";
import { fill } from "@/lib/copy/student";
import { studentDefendCopy, type StudentDefendKey } from "@/lib/copy/studentDefend";
import { DefensePortfolio, type PortfolioData } from "@/components/cefr/DefensePortfolio";
import { cn } from "@/lib/utils";
import { Loader2, ShieldCheck, PenLine, ArrowRight } from "lucide-react";

/** The shell's <main> already carries the gutters and the top padding (as the home's Pages do). */
const FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";

/** Reject when a promise has not settled in `ms`: a send must end, never spin. */
function within<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    p.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

const STUCK = "Couldn't reach the server. Your answers are saved on this device - reload the page (F5) and press the button again.";

const invokeDefense = async (body: Record<string, unknown>) => {
  // The sign-in token lasts an hour and a test can take longer. A renewal
  // that hangs (a sleeping tab, a dropped connection) used to leave the
  // button spinning with nothing sent (28 Nov 2026): check it first, bounded.
  const { data: sess } = await within(supabase.auth.getSession(), 15_000, STUCK);
  const exp = sess.session?.expires_at ?? 0;
  if (!sess.session || exp * 1000 < Date.now() + 60_000) {
    const { error: rErr } = await within(supabase.auth.refreshSession(), 15_000, STUCK);
    if (rErr) throw new Error("You were signed out. Your answers are saved on this device - sign in again and come back to this page.");
  }
  const { data, error } = await within(
    supabase.functions.invoke("cefr-defense", { body }),
    180_000,
    STUCK,
  );
  if (error) {
    let detail = error.message;
    try {
      const b = await (error as any).context?.json?.();
      if (b?.error) detail = b.error;
    } catch { /* keep default */ }
    throw new Error(detail);
  }
  if (data?.success === false) throw new Error(data.error || "request failed");
  return data;
};

const LEVEL_ORDER = ["Pre-A1", "A1", "A1+", "A2", "A2+", "B1", "B1+", "B2", "B2+", "C1", "C2"];
const levelRank = (l?: string | null) => (l ? LEVEL_ORDER.indexOf(l) : -1);

/** Where a level on record came from, in a child's words. */
const SOURCE_WORDS: Record<string, string> = {
  manual: "set by your teacher",
  level_defense_test: "from your defence test, checked by your teacher",
  student_report: "from your progress report, checked by your teacher",
  exam_report: "from your exam, checked by your teacher",
};

const shortDate = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

type ChildSummary = {
  stages: { stage: number | null; correct: number; total: number; writing_tasks: number; words_written: number }[];
  correct: number;
  total: number;
  words_written: number;
  submitted_at: string | null;
};

/** The Vietnamese draft beneath a key label, for the bands (and devices) that ask for it. */
function ViBeneath({ k, vars, show }: { k: StudentDefendKey; vars?: Record<string, string | number>; show: boolean }) {
  if (!show) return null;
  return (
    <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">
      {fill(studentDefendCopy[k].vi, vars)}
    </span>
  );
}

/** A level as a struck medal: a brass rim and an inner ring (the badge shelf's recipe), the level in the serif. */
function LevelMedal({ level, size = "lg" }: { level: string | null | undefined; size?: "md" | "lg" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full border-[3px] bg-hec-surface px-2 text-center shadow-hec-1",
        level ? "border-hec-brass" : "border-dashed border-hec-line-strong",
        size === "lg" ? "h-28 w-28" : "h-16 w-16 border-2",
      )}
    >
      {level && <span className="absolute inset-1.5 rounded-full border border-hec-brass/40" />}
      <span
        className={cn(
          "relative min-w-0 break-words font-display font-medium leading-tight",
          level ? "text-hec-ink" : "text-hec-ink-faint",
          size === "lg" ? "text-hec-display" : "text-hec-h2",
        )}
      >
        {level ?? "?"}
      </span>
    </span>
  );
}

export default function StudentDefendLevel() {
  const { viBeneath } = useAgeBand();
  const { en } = useCopy();
  const motionLevel = useMotionLevel();
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, number | string>>({});

  const { data: state, isLoading, isError, isFetching, refetch } = useQuery<any>({
    queryKey: ["cefr-defense-own"],
    queryFn: () => invokeDefense({ action: "get_state" }),
  });

  const claim = state?.claim;
  const tests: any[] = state?.tests || [];
  const activeTest = tests.find((t) => t.status !== "graded");
  const gradedTest = tests.find((t) => t.status === "graded");
  const approved: { level: string; assessed_at: string } | null = state?.approved_level ?? null;
  const teacherLevel: { level: string; assessed_at: string } | null = state?.teacher_level ?? null;
  // Only the statuses the reviewed function sends count as "a teacher acted".
  // Anything else - including the AI statuses an older cefr-defense still
  // sends (defended, not_supported, ...) - reads as "submitted, waiting".
  const reviewedByTeacher = claim?.status === "reviewed" || claim?.status === "set_by_teacher";
  const stage = activeTest?.active_stage;
  // Answers are kept on this device until the stage is sent, so a reload or
  // a lost connection never costs a child their writing.
  const draftKey = activeTest && stage ? `hec-defend-answers:${activeTest.id}:${activeTest.current_stage}` : null;
  useEffect(() => {
    if (!draftKey) return;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) setAnswers((a) => (Object.keys(a).length ? a : JSON.parse(saved)));
    } catch { /* nothing saved */ }
  }, [draftKey]);
  useEffect(() => {
    if (!draftKey || !Object.keys(answers).length) return;
    try { localStorage.setItem(draftKey, JSON.stringify(answers)); } catch { /* storage full or off */ }
  }, [draftKey, answers]);
  const defense: { open: boolean; note: string | null } | null = state?.defense ?? null;
  const portfolio: PortfolioData | null = state?.portfolio ?? null;
  const currentLevel: { level: string; assessed_at: string; source: string } | null = state?.current_level ?? null;
  const summary: ChildSummary | null = gradedTest?.summary ?? null;
  const defendedIt = !!approved && !!claim && levelRank(approved.level) >= levelRank(claim.claimed_level);
  // The hero's state line when a level is being defended and none is on record yet (STU-PAGES-R2 ruling 6).
  const heroStateKey: StudentDefendKey = activeTest
    ? "defend.heroTest"
    : defense?.open
      ? "defend.heroOpen"
      : gradedTest || claim?.status === "submitted"
        ? "defend.heroSent"
        : "defend.heroNotOpen";

  const startMutation = useMutation({
    mutationFn: () => invokeDefense({ action: "start_test" }),
    onSuccess: () => {
      toast.success("Your defence test is ready - good luck!");
      queryClient.invalidateQueries({ queryKey: ["cefr-defense-own"] });
    },
    onError: (e: any) => toast.error("Couldn't start the test", { description: e.message }),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!activeTest || !stage) throw new Error("No active test");
      const items = [...(stage.items || []), ...(stage.writing_tasks || [])];
      const missing = items.filter((it: any) => answers[it.id] === undefined || answers[it.id] === "");
      if (missing.length) throw new Error(`Please answer everything — ${missing.length} left`);
      return invokeDefense({
        action: "submit_stage",
        test_id: activeTest.id,
        answers: items.map((it: any) => ({ item_id: it.id, answer: answers[it.id] })),
      });
    },
    onSuccess: (d) => {
      if (draftKey) { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } }
      setAnswers({});
      if (d.test?.status === "graded") {
        toast.success("Test submitted! Your teacher will review it.");
        showSeal(studentDefendCopy["defend.sealSent"].en);
      } else {
        toast.success("Stage done. Next stage ready!");
      }
      queryClient.invalidateQueries({ queryKey: ["cefr-defense-own"] });
    },
    onError: (e: any) => toast.error("Couldn't submit", { description: e.message }),
  });

  const answeredCount = stage
    ? [...(stage.items || []), ...(stage.writing_tasks || [])].filter(
        (it: any) => answers[it.id] !== undefined && answers[it.id] !== "",
      ).length
    : 0;
  const totalCount = stage ? (stage.items?.length || 0) + (stage.writing_tasks?.length || 0) : 0;

  // What has happened, only from dates the page already holds (newest first).
  const happened: { at: string; node: React.ReactNode }[] = [];
  if (approved?.assessed_at && shortDate(approved.assessed_at)) {
    happened.push({
      at: approved.assessed_at,
      node: (
        <TimelineItem
          key="confirmed"
          date={shortDate(approved.assessed_at)}
          dateTime={approved.assessed_at}
          title={en("dfn.tl.confirmed", { level: approved.level })}
          tone="brass"
          as="h3"
        />
      ),
    });
  } else if (teacherLevel?.assessed_at && shortDate(teacherLevel.assessed_at)) {
    happened.push({
      at: teacherLevel.assessed_at,
      node: (
        <TimelineItem
          key="set"
          date={shortDate(teacherLevel.assessed_at)}
          dateTime={teacherLevel.assessed_at}
          title={en("dfn.tl.set", { level: teacherLevel.level })}
          tone="brass"
          as="h3"
        />
      ),
    });
  }
  if (summary?.submitted_at && shortDate(summary.submitted_at)) {
    happened.push({
      at: summary.submitted_at,
      node: (
        <TimelineItem
          key="sent"
          date={shortDate(summary.submitted_at)}
          dateTime={summary.submitted_at}
          title={en("dfn.tl.sent")}
          tone="neutral"
          as="h3"
        />
      ),
    });
  }
  happened.sort((a, b) => b.at.localeCompare(a.at));

  return (
    <Layout title="Defend My Level">
      <Page variant="reading" className={FIT}>
        <PageHeader
          title={
            <>
              Defend My Level
              <ViBeneath k="defend.title" show={viBeneath} />
            </>
          }
          description={
            <>
              Prove your English level in an adaptive challenge — the questions adjust to how well you do.
              <ViBeneath k="defend.intro" show={viBeneath} />
            </>
          }
        />

        {isLoading ? (
          <div className="space-y-6">
            <SkeletonCard figure lines={2} label={en("next.loading")} />
            <SkeletonCard lines={3} label={en("next.loading")} />
          </div>
        ) : isError ? (
          <ErrorState
            as="h2"
            title={<Bi k="dfn.error" />}
            body={<Bi k="rec.errorBody" />}
            onRetry={() => refetch()}
            retrying={isFetching}
            retryLabel={en("next.retry")}
            retryingLabel={en("next.retrying")}
          />
        ) : (
          <>
            {/* The hero: the level a teacher approved or set. STU-PAGES-R2 (ruling 6): with no level on record but a
                level being defended, the hero shows THAT level and whether the teacher has opened the defence, so it
                never says "no level" above "Level you're defending: B1". "Not recorded" only when there is neither.
                Fields already on the page only (claim, defense.open, the tests' status); never the case, the audit
                or a test estimate. */}
            <Surface tone="raised" padding="lg" className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
              <LevelMedal level={currentLevel?.level ?? claim?.claimed_level} />
              <div className="min-w-0 space-y-2">
                {currentLevel ? (
                  <>
                    <p className={EYEBROW}><Bi k="dfn.levelNow" /></p>
                    <p className="font-display text-hec-h1 font-medium text-hec-ink">{currentLevel.level}</p>
                    <p className="text-hec-body text-hec-ink-soft">
                      {SOURCE_WORDS[currentLevel.source] ?? "checked by your teacher"}
                      {shortDate(currentLevel.assessed_at) && <span className="tabular-nums">, {shortDate(currentLevel.assessed_at)}</span>}
                    </p>
                  </>
                ) : claim ? (
                  <>
                    <p className={EYEBROW}>
                      {studentDefendCopy["defend.heroDefending"].en}
                      <ViBeneath k="defend.heroDefending" show={viBeneath} />
                    </p>
                    <p className="font-display text-hec-h1 font-medium text-hec-ink">{claim.claimed_level}</p>
                    <p className="text-hec-body text-hec-ink-soft">
                      {studentDefendCopy["defend.heroSet"].en}
                      <ViBeneath k="defend.heroSet" show={viBeneath} />
                    </p>
                    <p className="text-hec-body text-hec-ink">
                      {studentDefendCopy[heroStateKey].en}
                      <ViBeneath k={heroStateKey} show={viBeneath} />
                    </p>
                  </>
                ) : (
                  <>
                    <p className={EYEBROW}><Bi k="dfn.levelNow" /></p>
                    <p className="text-hec-body text-hec-ink-soft"><Bi k="dfn.noLevel" /></p>
                  </>
                )}
              </div>
            </Surface>

            {!claim ? (
              <EmptyState kind="none" as="h2" title={<Bi k="dfn.noClaim" />} body={<></>} />
            ) : (
              <>
                {/* The level being defended, and where it stands */}
                <Section
                  divided={false}
                  size="md"
                  title={currentLevel ? <>Level you're defending: {claim.claimed_level}</> : (
                    <>{studentDefendCopy["defend.standing"].en}<ViBeneath k="defend.standing" show={viBeneath} /></>
                  )}
                >
                  <div className="flex items-start gap-4">
                    {currentLevel ? <LevelMedal level={claim.claimed_level} size="md" /> : null}
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-hec-body text-hec-ink">
                        {claim.status === "reviewed" && approved ? `Your teacher reviewed your test: your level is ${approved.level}.`
                          : claim.status === "reviewed" ? "Your teacher has reviewed your test."
                          : claim.status === "set_by_teacher" && teacherLevel ? `Your teacher set your level: ${teacherLevel.level}.`
                          : claim.status === "submitted" ? "Test submitted — your teacher will review it."
                          : claim.status === "test_assigned" ? "A defence test is waiting for you below."
                          : "Show what you can do to prove it."}
                      </p>
                      {claim.status === "reviewed" && (
                        <StatusBadge tone="success" icon={ShieldCheck}>Reviewed by your teacher</StatusBadge>
                      )}
                    </div>
                  </div>
                </Section>

                {/* Active test */}
                {activeTest && stage && (
                  <Surface padding="md" className="space-y-5">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                          Stage {activeTest.current_stage} of {activeTest.total_stages}
                          <ViBeneath k="defend.stage" vars={{ n: activeTest.current_stage, total: activeTest.total_stages }} show={viBeneath} />
                        </h2>
                        <p className="text-hec-small tabular-nums text-hec-ink-soft">
                          {answeredCount}/{totalCount} answered
                          <ViBeneath k="defend.answered" vars={{ n: answeredCount, total: totalCount }} show={viBeneath} />
                        </p>
                      </div>
                      <Progress value={(answeredCount / Math.max(totalCount, 1)) * 100} aria-label="Questions answered" className="h-1.5" />
                      <p className="text-hec-small text-hec-ink-soft">
                        Read carefully and answer every question. The next stage adapts to how you do here.
                      </p>
                    </div>

                    {(stage.items || []).map((it: any, i: number) => (
                      <motion.div
                        key={it.id}
                        initial={motionLevel === "off" ? false : { opacity: 0, ...(motionLevel === "full" ? { y: 8 } : {}) }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={motionLevel === "off" ? { duration: 0 } : { duration: dur.reveal, ease, delay: stagger(i) }}
                        className="space-y-2 rounded-hec-md border border-hec-line p-3 sm:p-4"
                      >
                        <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                          {i + 1} · {it.skill}
                        </p>
                        {it.passage && (
                          <p className="rounded-hec-sm bg-hec-sunken p-3 text-hec-small italic text-hec-ink">{it.passage}</p>
                        )}
                        <p className="text-hec-body font-medium text-hec-ink">{it.prompt}</p>
                        <RadioGroup
                          value={answers[it.id] !== undefined ? String(answers[it.id]) : undefined}
                          onValueChange={(v) => setAnswers((a) => ({ ...a, [it.id]: Number(v) }))}
                          className="space-y-1.5"
                        >
                          {(it.options || []).map((opt: string, oi: number) => (
                            <div key={oi} className="flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong px-3 py-2 transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken">
                              <RadioGroupItem value={String(oi)} id={`${it.id}-${oi}`} />
                              <Label htmlFor={`${it.id}-${oi}`} className="flex-1 cursor-pointer text-hec-body font-normal text-hec-ink">
                                {opt}
                              </Label>
                            </div>
                          ))}
                        </RadioGroup>
                      </motion.div>
                    ))}

                    {(stage.writing_tasks || []).map((w: any, i: number) => (
                      <div key={w.id} className="space-y-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3 sm:p-4">
                        <p className="flex items-center gap-1.5 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                          <PenLine className="h-3 w-3" aria-hidden />Writing {i + 1}
                        </p>
                        <p className="text-hec-body font-medium text-hec-ink">{w.prompt}</p>
                        <Textarea
                          placeholder="Write your answer in English…"
                          value={String(answers[w.id] ?? "")}
                          onChange={(e) => setAnswers((a) => ({ ...a, [w.id]: e.target.value }))}
                          className="min-h-[110px]"
                        />
                      </div>
                    ))}

                    {/* A send that failed says so in words; the answers are still here and the button sends again. */}
                    {submitMutation.isError && !submitMutation.isPending && (
                      <ErrorState
                        as="h3"
                        title={en("hwd.failTitle")}
                        body={(submitMutation.error as Error | null)?.message}
                        onRetry={() => submitMutation.mutate()}
                        retryLabel={en("hwd.retry")}
                      />
                    )}

                    <Button
                      className={cn("h-auto min-h-hec-target w-full gap-2 whitespace-normal", pressClass)}
                      disabled={submitMutation.isPending || answeredCount < totalCount}
                      onClick={() => submitMutation.mutate()}
                    >
                      {submitMutation.isPending ? (
                        <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                          {activeTest.current_stage === 3 ? "Sending your test…" : "Preparing the next stage…"}</>
                      ) : (
                        <><span className="text-left">
                          {activeTest.current_stage === 3 ? "Finish & send to my teacher" : "Submit stage"}
                          <ViBeneath k={activeTest.current_stage === 3 ? "defend.finish" : "defend.submitStage"} show={viBeneath} />
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></>
                      )}
                    </Button>
                    <span role="status" aria-live="polite" className="sr-only">
                      {submitMutation.isPending ? (activeTest.current_stage === 3 ? "Sending your test…" : "Preparing the next stage…") : ""}
                    </span>
                  </Surface>
                )}

                {/* After the test: what the child did (facts), then the level a teacher approved */}
                {!activeTest && gradedTest && (
                  <Section
                    size="md"
                    title={
                      approved
                        ? defendedIt
                          ? `You defended ${claim.claimed_level}`
                          : `Your teacher's review: ${approved.level}`
                        : reviewedByTeacher
                          ? "Reviewed by your teacher"
                          : "Test sent to your teacher"
                    }
                    description={
                      approved
                        ? defendedIt
                          ? `Your teacher looked at your test and everything you have done, and confirmed ${approved.level}.`
                          : `Your teacher looked at your test and everything you have done, and confirmed ${approved.level}. Keep going - you can defend ${claim.claimed_level} again later.`
                        : !reviewedByTeacher
                          ? "Your teacher now looks at your test together with all your evidence below. Your level shows at the top of this page once they have."
                          : teacherLevel
                            ? `Your teacher set your level: ${teacherLevel.level}.`
                            : "Your teacher has looked at your test."
                    }
                  >
                    {summary && (
                      <div className="space-y-6">
                        <StatRow columns={3} phoneColumns={1}>
                          <Stat label={<Bi k="dfn.questionsRight" />} value={`${summary.correct}/${summary.total}`} />
                          <Stat label={<Bi k="dfn.wordsWritten" />} value={summary.words_written} />
                          <Stat label={<Bi k="dfn.stagesDone" />} value={summary.stages.length} />
                        </StatRow>
                        <ul className="divide-y divide-hec-line">
                          {summary.stages.map((st, i) => (
                            <li key={i} className="flex min-h-hec-target flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-hec-small">
                              <span className="text-hec-ink">Stage {st.stage ?? i + 1}</span>
                              <span className="text-hec-ink-soft">
                                {st.correct} of {st.total} right
                                {st.writing_tasks > 0 && ` · ${st.writing_tasks} writing ${st.writing_tasks === 1 ? "task" : "tasks"}, ${st.words_written} words`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Section>
                )}

                {/* Open: the child starts the adaptive test themselves. */}
                {!activeTest && defense?.open && (
                  <Surface padding="lg" className="space-y-3 border-hec-brass/40">
                    <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                      You can defend {claim.claimed_level} now
                      <ViBeneath k="defend.openTitle" vars={{ level: claim.claimed_level }} show={viBeneath} />
                    </h2>
                    {defense.note && <p className="text-hec-body text-hec-ink">{defense.note}</p>}
                    <p className="text-hec-small text-hec-ink-soft">
                      Three short stages: the questions get harder or easier as you go, and the last stage has two small writing tasks.
                      Take your time - about 30 minutes.
                      <ViBeneath k="defend.openHelp" show={viBeneath} />
                    </p>
                    {startMutation.isError && !startMutation.isPending && (
                      <ErrorState
                        as="h3"
                        title={en("hwd.failTitle")}
                        body={(startMutation.error as Error | null)?.message}
                        onRetry={() => startMutation.mutate()}
                        retryLabel={en("hwd.retry")}
                      />
                    )}
                    <Button
                      className={cn("h-auto min-h-hec-target w-full gap-2 whitespace-normal", pressClass)}
                      disabled={startMutation.isPending}
                      onClick={() => startMutation.mutate()}
                    >
                      {startMutation.isPending
                        ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden />Preparing your test…</>
                        : <><span className="text-left">Start my defence<ViBeneath k="defend.start" show={viBeneath} /></span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></>}
                    </Button>
                    <span role="status" aria-live="polite" className="sr-only">{startMutation.isPending ? "Preparing your test…" : ""}</span>
                  </Surface>
                )}

                {!activeTest && !gradedTest && !defense?.open && (
                  <EmptyState kind="none" as="h2" compact title={<Bi k="dfn.noTest" />} body={<></>} />
                )}

                {/* What has happened, from the dates on record */}
                {happened.length > 0 && (
                  <Section size="md" title={<Bi k="dfn.happened" />}>
                    <Timeline>{happened.map((h) => h.node)}</Timeline>
                  </Section>
                )}

                {/* The evidence the child defends with: facts only. */}
                {portfolio && (
                  <Section
                    size="md"
                    title={
                      <>
                        My evidence
                        <ViBeneath k="defend.evidence" show={viBeneath} />
                      </>
                    }
                    description="Everything you have learnt and done at HEC, and your test certificates. Your teacher looks at all of it together with your defence test."
                  >
                    <DefensePortfolio portfolio={portfolio} compact />
                  </Section>
                )}
              </>
            )}
          </>
        )}
      </Page>
    </Layout>
  );
}
