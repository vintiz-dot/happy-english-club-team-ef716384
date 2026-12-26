/**
 * StudentDiagnosticTest (`/student/diagnostic`)
 * =============================================
 * Signed-in student portal runner for newly enrolled/created students taking
 * their initial adaptive CEFR diagnostic test.
 *
 * Uses the exact same `CatTestRunner` + `useDefenseProctoring` as Defend My Level,
 * backed by `cefr-diagnostic` (`student_*` actions). Never reveals answer keys,
 * ability estimates, or AI writing feedback — shows only factual question/word
 * counts until a teacher approves a starting level onto `cefr_assessments`.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  EYEBROW,
  Page,
  PageHeader,
  Section,
  SkeletonCard,
  Stat,
  StatRow,
  StatusBadge,
  Surface,
} from "@/components/aurelia";
import { CatTestRunner } from "@/components/cefr/CatTestRunner";
import { showSeal } from "@/components/fx/showSeal";
import { useAgeBand } from "@/hooks/useAgeBand";
import { useDefenseProctoring } from "@/hooks/useDefenseProctoring";
import { buildLiveStageLabel } from "@/lib/levelDefense/proctoring";
import { PageError } from "@/components/student/looking/PageError";
import { fill } from "@/lib/copy/student";
import { studentDefendCopy, type StudentDefendKey } from "@/lib/copy/studentDefend";
import { studentDiagnosticCopy, type StudentDiagnosticKey } from "@/lib/copy/studentDiagnostic";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, Loader2, Maximize2, ShieldAlert, ShieldCheck, Volume2 } from "lucide-react";

const FIT = "px-0 pt-0 sm:px-0 lg:px-0 lg:pt-2";

const sEn = (k: StudentDiagnosticKey, vars?: Record<string, string | number>) => fill(studentDiagnosticCopy[k].en, vars);
const sVi = (k: StudentDiagnosticKey, vars?: Record<string, string | number>) => fill(studentDiagnosticCopy[k].vi, vars);

function ViLine({ k, vars, show }: { k: StudentDiagnosticKey; vars?: Record<string, string | number>; show: boolean }) {
  if (!show) return null;
  return (
    <span lang="vi" className="block text-hec-small font-normal text-hec-ink-soft">
      {sVi(k, vars)}
    </span>
  );
}

const invokeDiagnostic = async (body: Record<string, unknown>) => {
  const { data: sess } = await supabase.auth.getSession();
  const exp = sess.session?.expires_at ?? 0;
  if (!sess.session || exp * 1000 < Date.now() + 60_000) {
    await supabase.auth.refreshSession();
  }
  const { data, error } = await supabase.functions.invoke("cefr-diagnostic", { body });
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

export default function StudentDiagnosticTest() {
  const { viBeneath } = useAgeBand();
  const qc = useQueryClient();
  const [writingWords, setWritingWords] = useState(0);

  const queryKey = ["cefr-diagnostic-own"];
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () => invokeDiagnostic({ action: "student_get_state" }),
  });

  const tests: any[] = data?.tests ?? [];
  const activeOrInvited = tests.find((t) => t.status === "in_progress" || t.status === "invited") ?? null;
  const completedTest = tests.find((t) => t.status === "submitted" || t.submitted) ?? null;
  const current = activeOrInvited ?? completedTest;
  const isActive = !!current && current.status === "in_progress";
  const approved: { level: string; assessed_at: string } | null = current?.approved_level ?? completedTest?.approved_level ?? null;

  const invokeRunner = (body: Record<string, unknown>) => {
    const act = String(body.action || "");
    if (act === "answer_item") {
      return invokeDiagnostic({
        action: "student_answer",
        test_id: body.test_id,
        item_id: body.item_id,
        answer: body.answer,
      });
    }
    if (act === "submit_writing") {
      return invokeDiagnostic({
        action: "student_submit_writing",
        test_id: body.test_id,
        answers: body.answers,
      });
    }
    if (act === "proctor_event") {
      return invokeDiagnostic({ ...body, action: "student_proctor" });
    }
    return invokeDiagnostic(body);
  };

  const startMutation = useMutation({
    mutationFn: (testId: string) => invokeDiagnostic({ action: "student_start", test_id: testId }),
    onSuccess: () => {
      toast.success(fill(studentDefendCopy["defend.toast.ready"].en), {
        description: viBeneath ? fill(studentDefendCopy["defend.toast.ready"].vi) : undefined,
      });
      void qc.invalidateQueries({ queryKey });
    },
    onError: (e: any) => {
      toast.error(fill(studentDefendCopy["defend.toast.startFailed"].en), {
        description: e?.message || fill(studentDefendCopy["defend.toast.tryAgain"].en),
      });
    },
  });

  const onFailed = (k: StudentDefendKey) => (e: unknown) => {
    console.error("Student diagnostic:", e);
    const missing = e && typeof e === "object" && "missing" in e ? Number((e as { missing: unknown }).missing) : 0;
    if (missing > 0) {
      toast.error(fill(studentDefendCopy["defend.toast.missing"].en, { n: missing }), {
        description: viBeneath ? fill(studentDefendCopy["defend.toast.missing"].vi, { n: missing }) : undefined,
      });
      return;
    }
    toast.error(fill(studentDefendCopy[k].en), {
      description: viBeneath
        ? `${fill(studentDefendCopy[k].vi)} · ${fill(studentDefendCopy["defend.toast.tryAgain"].vi)}`
        : fill(studentDefendCopy["defend.toast.tryAgain"].en),
    });
  };

  const liveStage = useMemo(
    () =>
      buildLiveStageLabel({
        engine: "cat",
        phase: current?.phase ?? "mcq",
        answered: current?.answered ?? 0,
        skill: current?.active_item?.skill ?? null,
        writingWords,
      }),
    [current?.phase, current?.answered, current?.active_item?.skill, writingWords],
  );

  const proctor = useDefenseProctoring({
    enabled: isActive,
    testId: current?.id ?? null,
    stage: liveStage,
    viBeneath,
    invoke: invokeRunner,
    functionName: "cefr-diagnostic",
    expectedPathname: "/student/diagnostic",
    transformPayload: (p) => ({ ...p, action: "student_proctor" }),
  });

  const notifyCompleted = () => {
    toast.success(sEn("diag.sentTitle"), {
      description: viBeneath ? sVi("diag.sentTitle") : undefined,
    });
    showSeal(studentDiagnosticCopy["diag.sealSent"].en);
    void qc.invalidateQueries({ queryKey });
    void qc.invalidateQueries({ queryKey: ["cefr-defense-own"] });
  };

  return (
    <Layout title={sEn("diag.title")}>
      <Page variant="reading" className={FIT}>
        <PageHeader
          title={
            <>
              {sEn("diag.title")}
              <ViLine k="diag.title" show={viBeneath} />
            </>
          }
          description={
            <>
              {sEn("diag.intro")}
              <ViLine k="diag.intro" show={viBeneath} />
            </>
          }
        />

        {isLoading ? (
          <div className="space-y-6">
            <SkeletonCard figure lines={2} label="Loading diagnostic check" />
          </div>
        ) : isError ? (
          <PageError
            as="h2"
            title={
              <>
                {sEn("diag.loadErrorTitle")}
                <ViLine k="diag.loadErrorTitle" show={viBeneath} />
              </>
            }
            body={
              <>
                {sEn("diag.loadErrorBody")}
                <ViLine k="diag.loadErrorBody" show={viBeneath} />
              </>
            }
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
            retryLabel="Try again"
            retryingLabel="Trying again…"
          />
        ) : !current ? (
          <EmptyState
            kind="none"
            as="h2"
            title={
              <>
                {sEn("diag.noneTitle")}
                <ViLine k="diag.noneTitle" show={viBeneath} />
              </>
            }
            body={
              <>
                {sEn("diag.noneBody")}
                <ViLine k="diag.noneBody" show={viBeneath} />
              </>
            }
          />
        ) : (
          <div className="space-y-6">
            {approved && (
              <Surface tone="raised" padding="lg" className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
                <span
                  aria-hidden
                  className={cn(
                    "relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-[3px] border-hec-brass bg-hec-surface px-2 text-center shadow-hec-1",
                  )}
                >
                  <span className="absolute inset-1.5 rounded-full border border-hec-brass/40" />
                  <span className="relative font-display text-hec-display font-medium text-hec-ink">{approved.level}</span>
                </span>
                <div className="min-w-0 space-y-1.5">
                  <p className={EYEBROW}>Approved starting level</p>
                  <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                    {sEn("diag.approvedTitle", { level: approved.level })}
                    <ViLine k="diag.approvedTitle" vars={{ level: approved.level }} show={viBeneath} />
                  </h2>
                  <p className="text-hec-body text-hec-ink-soft">
                    {sEn("diag.approvedBody", { level: approved.level })}
                    <ViLine k="diag.approvedBody" vars={{ level: approved.level }} show={viBeneath} />
                  </p>
                </div>
              </Surface>
            )}

            {current.status === "invited" && (
              <Surface tone="raised" padding="lg" className="space-y-5">
                {current.welcome_note && (
                  <p className="rounded-hec-md border border-hec-brass/40 bg-hec-sunken px-3.5 py-2.5 text-hec-body text-hec-ink">
                    {current.welcome_note}
                  </p>
                )}
                <div className="space-y-2 rounded-hec-md border border-hec-line bg-hec-surface p-4">
                  <p className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
                    <Volume2 className="h-4 w-4 text-hec-ink-soft" aria-hidden />
                    <span>{sEn("diag.howTitle")}</span>
                  </p>
                  <p className="text-hec-small text-hec-ink-soft">
                    {sEn(current.include_writing ? "diag.howWithWriting" : "diag.howNoWriting")}
                    <ViLine k={current.include_writing ? "diag.howWithWriting" : "diag.howNoWriting"} show={viBeneath} />
                  </p>
                </div>
                <Button
                  className="min-h-hec-target w-full gap-2 sm:w-auto"
                  disabled={startMutation.isPending}
                  onClick={() => startMutation.mutate(current.id)}
                >
                  {startMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      <span>{sEn("diag.starting")}</span>
                    </>
                  ) : (
                    <>
                      <span>{sEn("diag.start")}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </>
                  )}
                </Button>
              </Surface>
            )}

            {isActive && (
              <>
                <Surface tone="sunken" padding="sm" className="space-y-2 border border-hec-line-strong">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink" aria-hidden />
                      <div className="min-w-0 text-hec-small text-hec-ink">
                        <p className="font-medium">{sEn("diag.proctorLine")}</p>
                        <ViLine k="diag.proctorLine" show={viBeneath} />
                      </div>
                    </div>
                    {proctor.canFullscreen && !proctor.isFullscreen && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="shrink-0 gap-1.5"
                        onClick={() => { void proctor.enterFullscreen(); }}
                      >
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

                <CatTestRunner
                  test={current}
                  viBeneath={viBeneath}
                  invoke={invokeRunner}
                  onWritingWords={setWritingWords}
                  onTest={(nextTest) => {
                    qc.setQueryData(queryKey, (old: any) =>
                      old ? { ...old, tests: (old.tests || []).map((x: any) => (x.id === nextTest.id ? nextTest : x)) } : old,
                    );
                    if (nextTest.status === "submitted" || nextTest.submitted) {
                      notifyCompleted();
                    } else if (!nextTest.active_item && nextTest.phase === "mcq") {
                      void qc.invalidateQueries({ queryKey });
                    }
                  }}
                  onFailed={onFailed}
                  onSent={notifyCompleted}
                />
              </>
            )}

            {(current.status === "submitted" || current.submitted) && (
              <Section
                size="md"
                title={
                  <>
                    {sEn("diag.sentTitle")}
                    <ViLine k="diag.sentTitle" show={viBeneath} />
                  </>
                }
                description={
                  approved ? (
                    <StatusBadge tone="success" icon={CheckCircle2}>
                      {fill(studentDefendCopy["defend.reviewedBadge"].en)}
                    </StatusBadge>
                  ) : (
                    <>
                      {sEn("diag.sentBody")}
                      <ViLine k="diag.sentBody" show={viBeneath} />
                    </>
                  )
                }
              >
                {current.summary && (
                  <StatRow columns={2} phoneColumns={1}>
                    <Stat
                      label={
                        <>
                          {sEn("diag.answered")}
                          <ViLine k="diag.answered" show={viBeneath} />
                        </>
                      }
                      value={current.summary.answered ?? current.answered}
                    />
                    {current.include_writing && (
                      <Stat
                        label={
                          <>
                            {sEn("diag.words")}
                            <ViLine k="diag.words" show={viBeneath} />
                          </>
                        }
                        value={current.summary.words_written ?? 0}
                      />
                    )}
                  </StatRow>
                )}
              </Section>
            )}
          </div>
        )}
      </Page>
    </Layout>
  );
}
