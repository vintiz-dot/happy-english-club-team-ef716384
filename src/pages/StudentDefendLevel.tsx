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
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { studentDiagnosticCopy } from "@/lib/copy/studentDiagnostic";
import { DefensePortfolio, type PortfolioData } from "@/components/cefr/DefensePortfolio";
import { CatTestRunner } from "@/components/cefr/CatTestRunner";
import { useDefenseProctoring } from "@/hooks/useDefenseProctoring";
import { buildLiveStageLabel } from "@/lib/levelDefense/proctoring";
import { cn } from "@/lib/utils";
import { Loader2, ShieldCheck, ShieldAlert, Maximize2, PenLine, ArrowRight } from "lucide-react";
import { PageError } from "@/components/student/looking/PageError";

/** The shell's <main> already carries the gutters and the top padding (as the home's Pages do). */
const FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";

/**
 * What kind of failure an error is, so the child's toast can say what to do (C2 STU, R5 m11): "stuck" (reload and
 * press again) and "signedOut" (sign in again); anything else is the server's own words, which only the console gets.
 */
type DefendFailure = "stuck" | "signedOut" | "notOpen" | "activeTest" | "preparing" | "graded";
const failure = (message: string, kind: DefendFailure) => Object.assign(new Error(message), { kind });

/**
 * C3 STU (R6 N4, code review): the cefr-defense refusals a child can meet (start_test 403 / 409, submit_stage 400),
 * matched on the function's own sentence, so each is said in the school's words with what to do. Any other answer
 * stays "check the internet and try again", and its words go to the console only.
 */
const REFUSALS: Record<string, DefendFailure> = {
  "Your teacher hasn't opened your Level Defence yet": "notOpen",
  "You already have a test to finish": "activeTest",
  "Your test is already being prepared": "preparing",
  "Already graded": "graded",
};
/** A refusal that pressing the same button again cannot change: no Try again for it. */
const FINAL_REFUSALS: ReadonlySet<unknown> = new Set<DefendFailure>(["notOpen", "activeTest", "preparing", "graded"]);
const kindOf = (e: unknown): unknown => (e && typeof e === "object" && "kind" in e ? (e as { kind: unknown }).kind : null);

/** Reject when a promise has not settled in `ms`: a send must end, never spin. */
function within<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(failure(message, "stuck")), ms);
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
    if (rErr) throw failure("You were signed out. Your answers are saved on this device - sign in again and come back to this page.", "signedOut");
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
    const refused = REFUSALS[detail];
    throw refused ? failure(detail, refused) : new Error(detail);
  }
  if (data?.success === false) {
    const refused = typeof data.error === "string" ? REFUSALS[data.error] : undefined;
    throw refused ? failure(data.error, refused) : new Error(data.error || "request failed");
  }
  return data;
};

const LEVEL_ORDER = ["Pre-A1", "A1", "A1+", "A2", "A2+", "B1", "B1+", "B2", "B2+", "C1", "C2"];
const levelRank = (l?: string | null) => (l ? LEVEL_ORDER.indexOf(l) : -1);

/** Where a level on record came from, in a child's words (STU-PAGES-R3: through the copy module, with Vietnamese). */
const SOURCE_KEY: Record<string, StudentDefendKey> = {
  manual: "defend.src.manual",
  level_defense_test: "defend.src.level_defense_test",
  diagnostic_test: "defend.src.diagnostic_test",
  student_report: "defend.src.student_report",
  exam_report: "defend.src.exam_report",
};

/** The English of a Defend line, placeholders filled. */
const dEn = (k: StudentDefendKey, vars?: Record<string, string | number>) => fill(studentDefendCopy[k].en, vars);
const dVi = (k: StudentDefendKey, vars?: Record<string, string | number>) => fill(studentDefendCopy[k].vi, vars);

const shortDate = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

type ChildSummary = {
  /** "cat": the adaptive test (questions answered and words; no score). */
  engine?: "cat";
  answered?: number;
  stages: { stage: number | null; correct: number; total: number; writing_tasks: number; words_written: number }[];
  correct: number | null;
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

/** STU-PAGES-R3 (M2): one Defend line, English first and its Vietnamese beneath for the bands that ask. */
function Say({ k, vars, show }: { k: StudentDefendKey; vars?: Record<string, string | number>; show: boolean }) {
  return (
    <>
      {dEn(k, vars)}
      <ViBeneath k={k} vars={vars} show={show} />
    </>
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
  const [catWritingWords, setCatWritingWords] = useState(0);

  const { data: state, isLoading, isError, isFetching, refetch } = useQuery<any>({
    queryKey: ["cefr-defense-own"],
    queryFn: () => invokeDefense({ action: "get_state" }),
  });

  const { data: diagState } = useQuery<any>({
    queryKey: ["cefr-diagnostic-own"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("cefr-diagnostic", {
        body: { action: "student_get_state" },
      });
      if (error || data?.success === false) return null;
      return data;
    },
    retry: false,
  });
  const pendingDiagnostic = (diagState?.tests || []).find(
    (t: any) => t.status === "invited" || t.status === "in_progress",
  );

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
  // STU-PAGES-R3 (m4): a claim the teacher has reviewed reads "reviewed", never "with your teacher".
  const heroStateKey: StudentDefendKey = activeTest
    ? "defend.heroTest"
    : defense?.open
      ? "defend.heroOpen"
      : claim?.status === "reviewed"
        ? "defend.heroReviewed"
        : gradedTest || claim?.status === "submitted"
          ? "defend.heroSent"
          : "defend.heroNotOpen";
  // The line under "Where your defence stands" / "Level you're defending", one key per claim status.
  const statusKey: StudentDefendKey =
    claim?.status === "reviewed" && approved ? "defend.st.reviewedLevel"
      : claim?.status === "reviewed" ? "defend.st.reviewed"
      : claim?.status === "set_by_teacher" && teacherLevel ? "defend.st.set"
      : claim?.status === "submitted" ? "defend.st.submitted"
      : claim?.status === "test_assigned" ? "defend.st.assigned"
      : "defend.st.prove";
  const statusVars = { level: (claim?.status === "set_by_teacher" ? teacherLevel?.level : approved?.level) ?? "" };
  // STU-PAGES-R3 (m3): with no level on record, the hero already says where the defence stands, so the section
  // under it is drawn only when it says something the hero does not (a level the teacher gave).
  const showStanding = !!currentLevel || statusKey === "defend.st.reviewedLevel" || statusKey === "defend.st.set";
  // The same condition the send button has always used for the last stage.
  const lastStage = activeTest?.current_stage === 3;

  // A toast in English with the Vietnamese beneath for the bands that ask (STU-PAGES-R3, M2).
  const viLine = (k: StudentDefendKey, vars?: Record<string, string | number>) =>
    viBeneath ? <span lang="vi" className="block">{dVi(k, vars)}</span> : null;
  // C2 STU (R5 m11): a failure never prints the server's message to the child (it goes to the console); the second
  // line says what to do, in the school's words.
  const toastBody = (k: StudentDefendKey, next?: StudentDefendKey, vars?: Record<string, string | number>) =>
    viBeneath || next ? (
      <>
        {viLine(k, vars)}
        {next ? <span className="block">{dEn(next)}</span> : null}
        {next ? viLine(next) : null}
      </>
    ) : undefined;
  /**
   * What to do after a failure, in the school's words: reload for a stuck send, sign in again, the function's own
   * refusals each with its next step, else try again.
   */
  const nextStep = (e: unknown): StudentDefendKey => {
    const kind = kindOf(e);
    return kind === "stuck"
      ? "defend.toast.stuck"
      : kind === "signedOut"
        ? "defend.toast.signedOut"
        : kind === "notOpen"
          ? "defend.fail.notOpen"
          : kind === "activeTest"
            ? "defend.fail.activeTest"
            : kind === "preparing"
              ? "defend.fail.preparing"
              : kind === "graded"
                ? "defend.fail.graded"
                : "defend.toast.tryAgain";
  };
  /** Try again is offered only when pressing again could work (not for a refusal the server will repeat). */
  const retryable = (e: unknown) => !FINAL_REFUSALS.has(kindOf(e));
  const missingOf = (e: unknown): number =>
    e && typeof e === "object" && "missing" in e ? Number((e as { missing: unknown }).missing) : 0;
  /**
   * C3 STU (R6 N4): the line under a failed start or send's ErrorState. It used to print the error's message, which
   * can be the server's own words (`invokeDefense` passes the function's `error` through); now the same next step the
   * toast gives, with the Vietnamese beneath for the bands that read it.
   */
  const failBody = (e: unknown) => {
    const missing = missingOf(e);
    const k: StudentDefendKey = missing > 0 ? "defend.toast.missing" : nextStep(e);
    const vars = missing > 0 ? { n: missing } : undefined;
    return (
      <>
        {dEn(k, vars)}
        {viLine(k, vars)}
      </>
    );
  };
  const failed = (k: StudentDefendKey) => (e: unknown) => {
    console.error("Defend My Level:", e);
    const missing = missingOf(e);
    if (missing > 0) {
      toast.error(dEn("defend.toast.missing", { n: missing }), { description: toastBody("defend.toast.missing", undefined, { n: missing }) });
      return;
    }
    toast.error(dEn(k), { description: toastBody(k, nextStep(e)) });
  };

  const startMutation = useMutation({
    mutationFn: () => invokeDefense({ action: "start_test" }),
    onSuccess: () => {
      toast.success(dEn("defend.toast.ready"), { description: toastBody("defend.toast.ready") });
      queryClient.invalidateQueries({ queryKey: ["cefr-defense-own"] });
    },
    onError: failed("defend.toast.startFailed"),
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!activeTest || !stage) throw new Error("No active test");
      const items = [...(stage.items || []), ...(stage.writing_tasks || [])];
      const missing = items.filter((it: any) => answers[it.id] === undefined || answers[it.id] === "");
      if (missing.length) throw Object.assign(new Error(`Please answer everything — ${missing.length} left`), { missing: missing.length });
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
        toast.success(dEn("defend.toast.sent"), { description: toastBody("defend.toast.sent") });
        showSeal(studentDefendCopy["defend.sealSent"].en);
      } else {
        toast.success(dEn("defend.toast.stageDone"), { description: toastBody("defend.toast.stageDone") });
      }
      queryClient.invalidateQueries({ queryKey: ["cefr-defense-own"] });
    },
    onError: failed("defend.toast.sendFailed"),
  });

  const answeredCount = stage
    ? [...(stage.items || []), ...(stage.writing_tasks || [])].filter(
        (it: any) => answers[it.id] !== undefined && answers[it.id] !== "",
      ).length
    : 0;
  const totalCount = stage ? (stage.items?.length || 0) + (stage.writing_tasks?.length || 0) : 0;

  const liveStage = useMemo(
    () =>
      activeTest?.engine === "cat"
        ? buildLiveStageLabel({
            engine: "cat",
            phase: activeTest.phase,
            answered: activeTest.answered,
            skill: activeTest.active_item?.skill ?? null,
            writingWords: catWritingWords,
          })
        : buildLiveStageLabel({
            engine: "staged",
            currentStage: activeTest?.current_stage ?? 1,
            totalStages: activeTest?.total_stages ?? 3,
            stageAnswered: answeredCount,
            stageTotal: totalCount,
          }),
    [
      activeTest?.engine,
      activeTest?.phase,
      activeTest?.answered,
      activeTest?.active_item?.skill,
      activeTest?.current_stage,
      activeTest?.total_stages,
      catWritingWords,
      answeredCount,
      totalCount,
    ],
  );

  const proctor = useDefenseProctoring({
    enabled: !!activeTest && activeTest.status !== "graded",
    testId: activeTest?.id ?? null,
    stage: liveStage,
    viBeneath,
    invoke: invokeDefense,
  });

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
    <Layout title={dEn("defend.title")}>
      <Page variant="reading" className={FIT}>
        <PageHeader
          title={
            <>
              {/* C3 STU (R6 N6): one name in sentence case, from the copy module like its Vietnamese */}
              {dEn("defend.title")}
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
          <PageError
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
            {pendingDiagnostic && (
              <Surface tone="sunken" padding="md" className="flex flex-col justify-between gap-4 border border-hec-brass/50 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <p className="text-hec-body font-semibold text-hec-ink">
                    {studentDiagnosticCopy["diag.bannerTitle"].en}
                    {viBeneath && (
                      <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">
                        {studentDiagnosticCopy["diag.bannerTitle"].vi}
                      </span>
                    )}
                  </p>
                  <p className="text-hec-small text-hec-ink-soft">
                    {studentDiagnosticCopy["diag.bannerBody"].en}
                    {viBeneath && (
                      <span lang="vi" className="block text-hec-caption text-hec-ink-soft">
                        {studentDiagnosticCopy["diag.bannerBody"].vi}
                      </span>
                    )}
                  </p>
                </div>
                <Button asChild className="min-h-hec-target shrink-0 gap-1.5">
                  <Link to="/student/diagnostic">
                    <span>{studentDiagnosticCopy["diag.bannerCta"].en}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </Button>
              </Surface>
            )}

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
                    {/* STU-PAGES-R3 (m3): the medal beside this already shows the level; the words stay for a
                        screen reader (the medal is aria-hidden), so the level is not printed twice. */}
                    <p className="sr-only">{currentLevel.level}</p>
                    <p className="text-hec-body text-hec-ink-soft">
                      <Say k={SOURCE_KEY[currentLevel.source] ?? "defend.src.other"} show={false} />
                      {shortDate(currentLevel.assessed_at) && <span className="tabular-nums">, {shortDate(currentLevel.assessed_at)}</span>}
                      <ViBeneath k={SOURCE_KEY[currentLevel.source] ?? "defend.src.other"} show={viBeneath} />
                    </p>
                  </>
                ) : claim ? (
                  <>
                    <p className={EYEBROW}>
                      {studentDefendCopy["defend.heroDefending"].en}
                      <ViBeneath k="defend.heroDefending" show={viBeneath} />
                    </p>
                    <p className="sr-only">{claim.claimed_level}</p>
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
                {/* The level being defended, and where it stands (STU-PAGES-R3: every line bilingual for the bands
                    that ask; drawn only when it adds to the hero, m3). */}
                {showStanding && (
                <Section
                  divided={false}
                  size="md"
                  title={currentLevel ? <Say k="defend.defendingLevel" vars={{ level: claim.claimed_level }} show={viBeneath} /> : (
                    <Say k="defend.standing" show={viBeneath} />
                  )}
                >
                  <div className="flex items-start gap-4">
                    {currentLevel ? <LevelMedal level={claim.claimed_level} size="md" /> : null}
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-hec-body text-hec-ink">
                        <Say k={statusKey} vars={statusVars} show={viBeneath} />
                      </p>
                      {claim.status === "reviewed" && (
                        <StatusBadge tone="success" icon={ShieldCheck}>
                          {dEn("defend.reviewedBadge")}
                          {viBeneath && <span lang="vi"> · {dVi("defend.reviewedBadge")}</span>}
                        </StatusBadge>
                      )}
                    </div>
                  </div>
                </Section>
                )}

                {/* Proctoring transparency banner while an active test is running */}
                {activeTest && (
                  <Surface tone="sunken" padding="sm" className="space-y-2 border border-hec-line-strong" data-defense-proctor-banner>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink" aria-hidden />
                        <div className="min-w-0 text-hec-small text-hec-ink">
                          <p className="font-medium">
                            Live teacher check-in is on — stay on this window and type your own answers.
                          </p>
                          {viBeneath && (
                            <p lang="vi" className="text-hec-caption text-hec-ink-soft">
                              Giáo viên đang theo dõi tiến độ làm bài — con hãy ở lại màn hình này và tự viết câu trả lời (không dán văn bản).
                            </p>
                          )}
                        </div>
                      </div>
                      {proctor.canFullscreen && !proctor.isFullscreen && (
                        <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => { void proctor.enterFullscreen(); }}>
                          <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                          Full screen
                        </Button>
                      )}
                    </div>
                    {proctor.lastNotice && (
                      <p role="alert" className="flex items-center gap-1.5 rounded-hec-sm border border-hec-danger/40 bg-hec-danger/10 px-2.5 py-1.5 text-hec-caption font-medium text-hec-danger">
                        <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>{proctor.lastNotice}</span>
                      </p>
                    )}
                  </Surface>
                )}

                {/* The adaptive test (one question at a time) */}
                {activeTest?.engine === "cat" && (
                  <CatTestRunner
                    test={activeTest}
                    viBeneath={viBeneath}
                    invoke={invokeDefense}
                    onWritingWords={setCatWritingWords}
                    onTest={(t) => {
                      queryClient.setQueryData(["cefr-defense-own"], (old: any) =>
                        old ? { ...old, tests: (old.tests || []).map((x: any) => (x.id === t.id ? t : x)) } : old);
                      // A crossed tap or a finished test: read the page again for the whole picture.
                      if (t.status === "graded" || (!t.active_item && t.phase === "mcq")) {
                        queryClient.invalidateQueries({ queryKey: ["cefr-defense-own"] });
                      }
                    }}
                    onFailed={failed}
                    onSent={() => {
                      toast.success(dEn("defend.toast.sent"), { description: toastBody("defend.toast.sent") });
                      showSeal(studentDefendCopy["defend.sealSent"].en);
                    }}
                  />
                )}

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
                        <Say k={lastStage ? "defend.howToLast" : "defend.howTo"} show={viBeneath} />
                      </p>
                    </div>

                    {(stage.items || []).map((it: any, i: number) => (
                      <motion.div
                        key={it.id}
                        initial={motionLevel === "off" ? false : { opacity: 0, ...(motionLevel === "full" ? { y: 8 } : {}) }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={motionLevel === "off" ? { duration: 0 } : { duration: dur.reveal, ease, delay: stagger(i) }}
                        className="select-none space-y-2 rounded-hec-md border border-hec-line p-3 sm:p-4"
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
                          <PenLine className="h-3 w-3" aria-hidden />
                          <span>
                            {dEn("defend.writing", { n: i + 1 })}
                            {viBeneath && <span lang="vi" className="block normal-case tracking-normal">{dVi("defend.writing", { n: i + 1 })}</span>}
                          </span>
                        </p>
                        <p className="text-hec-body font-medium text-hec-ink">{w.prompt}</p>
                        <Textarea
                          placeholder={viBeneath ? `${dEn("defend.writePlaceholder")} / ${dVi("defend.writePlaceholder")}` : dEn("defend.writePlaceholder")}
                          value={String(answers[w.id] ?? "")}
                          onChange={(e) => setAnswers((a) => ({ ...a, [w.id]: e.target.value }))}
                          className="min-h-[110px]"
                        />
                      </div>
                    ))}

                    {/* A send that failed says so in words; the answers are still here and the button sends again. */}
                    {submitMutation.isError && !submitMutation.isPending && (
                      <PageError
                        as="h3"
                        title={en("hwd.failTitle")}
                        body={failBody(submitMutation.error)}
                        onRetry={retryable(submitMutation.error) ? () => submitMutation.mutate() : undefined}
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
                          <span className="text-left"><Say k={lastStage ? "defend.sending" : "defend.preparingNext"} show={viBeneath} /></span></>
                      ) : (
                        <><span className="text-left">
                          <Say k={lastStage ? "defend.finish" : "defend.submitStage"} show={viBeneath} />
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></>
                      )}
                    </Button>
                    <span role="status" aria-live="polite" className="sr-only">
                      {submitMutation.isPending ? dEn(lastStage ? "defend.sending" : "defend.preparingNext") : ""}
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
                          ? <Say k="defend.res.defended" vars={{ level: claim.claimed_level }} show={viBeneath} />
                          : <Say k="defend.res.review" vars={{ level: approved.level }} show={viBeneath} />
                        : reviewedByTeacher
                          ? <Say k="defend.res.reviewed" show={viBeneath} />
                          : <Say k="defend.res.sent" show={viBeneath} />
                    }
                    description={
                      approved
                        ? defendedIt
                          ? <Say k="defend.res.defendedBody" vars={{ level: approved.level }} show={viBeneath} />
                          : <Say k="defend.res.notYetBody" vars={{ level: approved.level, claimed: claim.claimed_level }} show={viBeneath} />
                        : !reviewedByTeacher
                          ? <Say k="defend.res.waitingBody" show={viBeneath} />
                          : teacherLevel
                            ? <Say k="defend.res.setBody" vars={{ level: teacherLevel.level }} show={viBeneath} />
                            : <Say k="defend.res.lookedBody" show={viBeneath} />
                    }
                  >
                    {summary && summary.engine === "cat" ? (
                      // The adaptive test: how many questions and words, never how many were right (an adaptive
                      // test aims every child at questions they get right about half the time).
                      <StatRow columns={2} phoneColumns={1}>
                        <Stat label={<Say k="defend.cat.answered" show={viBeneath} />} value={summary.answered ?? summary.total} />
                        <Stat label={<Bi k="dfn.wordsWritten" />} value={summary.words_written} />
                      </StatRow>
                    ) : summary && (
                      <div className="space-y-6">
                        <StatRow columns={3} phoneColumns={1}>
                          <Stat label={<Bi k="dfn.questionsRight" />} value={`${summary.correct}/${summary.total}`} />
                          <Stat label={<Bi k="dfn.wordsWritten" />} value={summary.words_written} />
                          <Stat label={<Bi k="dfn.stagesDone" />} value={summary.stages.length} />
                        </StatRow>
                        <ul className="divide-y divide-hec-line">
                          {summary.stages.map((st, i) => (
                            <li key={i} className="flex min-h-hec-target flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-hec-small">
                              <span className="text-hec-ink"><Say k="defend.res.stage" vars={{ n: st.stage ?? i + 1 }} show={viBeneath} /></span>
                              <span className="text-right tabular-nums text-hec-ink-soft">
                                <span className="block"><Say k="defend.res.right" vars={{ n: st.correct, total: st.total }} show={viBeneath} /></span>
                                {st.writing_tasks > 0 && (
                                  <span className="block">
                                    <Say
                                      k={st.writing_tasks === 1 ? "defend.res.writingOne" : "defend.res.writing"}
                                      vars={{ n: st.writing_tasks, words: st.words_written }}
                                      show={viBeneath}
                                    />
                                  </span>
                                )}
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
                      <Say k="defend.openTitle" vars={{ level: claim.claimed_level }} show={viBeneath} />
                    </h2>
                    {defense.note && <p className="text-hec-body text-hec-ink">{defense.note}</p>}
                    <p className="text-hec-small text-hec-ink-soft">
                      The questions get harder or easier as you go, and at the end there are two small writing tasks.
                      Take your time - about 30 minutes.
                      <ViBeneath k="defend.openHelp" show={viBeneath} />
                    </p>
                    {startMutation.isError && !startMutation.isPending && (
                      <PageError
                        as="h3"
                        title={en("hwd.failTitle")}
                        body={failBody(startMutation.error)}
                        onRetry={retryable(startMutation.error) ? () => startMutation.mutate() : undefined}
                        retryLabel={en("hwd.retry")}
                      />
                    )}
                    <Button
                      className={cn("h-auto min-h-hec-target w-full gap-2 whitespace-normal", pressClass)}
                      disabled={startMutation.isPending}
                      onClick={() => startMutation.mutate()}
                    >
                      {startMutation.isPending
                        ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /><span className="text-left"><Say k="defend.preparing" show={viBeneath} /></span></>
                        : <><span className="text-left"><Say k="defend.start" show={viBeneath} /></span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></>}
                    </Button>
                    <span role="status" aria-live="polite" className="sr-only">{startMutation.isPending ? dEn("defend.preparing") : ""}</span>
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
                    title={<Say k="defend.evidence" show={viBeneath} />}
                    description={<Say k="defend.evidenceBody" show={viBeneath} />}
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
