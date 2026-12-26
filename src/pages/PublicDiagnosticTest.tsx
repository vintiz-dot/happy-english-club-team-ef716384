/**
 * PublicDiagnosticTest (`/diagnostic/:token`)
 * ===========================================
 * Shareable 1-time link where a prospective or walk-in new student takes the
 * Rasch computer-adaptive diagnostic test before having an HEC student login.
 *
 * Reuses `CatTestRunner` and `useDefenseProctoring` directly against the
 * `cefr-diagnostic` edge function (`token_*` actions). Never displays or
 * receives answer keys, ability estimates, or AI scores.
 */
import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ErrorState,
  EYEBROW,
  NAME,
  Page,
  Section,
  SkeletonCard,
  Stat,
  StatRow,
  StatusBadge,
  Surface,
} from "@/components/aurelia";
import { CatTestRunner } from "@/components/cefr/CatTestRunner";
import { showSeal } from "@/components/fx/showSeal";
import { useDefenseProctoring } from "@/hooks/useDefenseProctoring";
import { buildLiveStageLabel } from "@/lib/levelDefense/proctoring";
import { fill } from "@/lib/copy/student";
import { studentDefendCopy, type StudentDefendKey } from "@/lib/copy/studentDefend";
import { studentDiagnosticCopy, type StudentDiagnosticKey } from "@/lib/copy/studentDiagnostic";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ArrowRight, CheckCircle2, Languages, Link2Off, Loader2, Maximize2, ShieldAlert, ShieldCheck, Volume2 } from "lucide-react";

const LINK_NOT_FOUND = "LINK_NOT_FOUND";

function statusOf(error: unknown): number | null {
  const ctx = (error as { context?: { status?: unknown } } | null)?.context;
  return ctx && typeof ctx.status === "number" ? ctx.status : null;
}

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

export default function PublicDiagnosticTest() {
  const { token = "" } = useParams();
  const qc = useQueryClient();
  const [viBeneath, setViBeneath] = useState(true);
  const [writingWords, setWritingWords] = useState(0);

  const invokeToken = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("cefr-diagnostic", {
      body: { ...body, token },
    });
    if (error) {
      if (statusOf(error) === 404) throw new Error(LINK_NOT_FOUND);
      let detail = error.message;
      try {
        const b = await (error as any).context?.json?.();
        if (b?.error === LINK_NOT_FOUND) throw new Error(LINK_NOT_FOUND);
        if (b?.error) detail = b.error;
      } catch (inner) {
        if (inner instanceof Error && inner.message === LINK_NOT_FOUND) throw inner;
      }
      throw new Error(detail);
    }
    if (data?.success === false) {
      if (data.error === LINK_NOT_FOUND) throw new Error(LINK_NOT_FOUND);
      throw new Error(data.error || "request failed");
    }
    return data;
  };

  /** Adapter so CatTestRunner's `answer_item` and `submit_writing` calls work unchanged. */
  const invokeRunner = (body: Record<string, unknown>) => {
    const act = String(body.action || "");
    if (act === "answer_item") {
      return invokeToken({ action: "token_answer", item_id: body.item_id, answer: body.answer });
    }
    if (act === "submit_writing") {
      return invokeToken({ action: "token_submit_writing", answers: body.answers });
    }
    if (act === "proctor_event") {
      return invokeToken({ ...body, action: "token_proctor" });
    }
    return invokeToken(body);
  };

  const queryKey = ["public-diagnostic", token];
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () => invokeToken({ action: "token_get" }),
    retry: false,
    enabled: !!token,
  });

  const test = data?.test ?? null;
  const badLink = !token || (isError && error instanceof Error && error.message === LINK_NOT_FOUND);
  const isActive = !!test && test.status === "in_progress";
  const isDone = !!test && (test.status === "submitted" || test.submitted === true);

  const startMutation = useMutation({
    mutationFn: () => invokeToken({ action: "token_start" }),
    onSuccess: (d) => {
      if (d?.test) qc.setQueryData(queryKey, { success: true, test: d.test });
      else void qc.invalidateQueries({ queryKey });
    },
    onError: (e: any) => {
      toast.error(fill(studentDefendCopy["defend.toast.startFailed"].en), {
        description: e?.message || fill(studentDefendCopy["defend.toast.tryAgain"].en),
      });
    },
  });

  const onFailed = (k: StudentDefendKey) => (e: unknown) => {
    console.error("Diagnostic test:", e);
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
        phase: test?.phase ?? "mcq",
        answered: test?.answered ?? 0,
        skill: test?.active_item?.skill ?? null,
        writingWords,
      }),
    [test?.phase, test?.answered, test?.active_item?.skill, writingWords],
  );

  const proctor = useDefenseProctoring({
    enabled: isActive,
    testId: test?.id ?? null,
    stage: liveStage,
    viBeneath,
    invoke: invokeRunner,
    functionName: "cefr-diagnostic",
    allowAnonKeepalive: true,
    expectedPathname: `/diagnostic/${token}`,
    transformPayload: (p) => ({ ...p, action: "token_proctor", token }),
  });

  const notifyCompleted = () => {
    toast.success(sEn("diag.sentTitle"), {
      description: viBeneath ? sVi("diag.sentTitle") : undefined,
    });
    showSeal(studentDiagnosticCopy["diag.sealSent"].en);
  };

  return (
    <div className="min-h-screen bg-hec-paper text-hec-ink">
      <Page as="main" variant="reading" className="space-y-6 py-8">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hec-line pb-5">
          <div className="min-w-0 space-y-1.5">
            <p className={EYEBROW}>{sEn("diag.eyebrow")}</p>
            <h1 className={cn(NAME, "font-display text-hec-display font-medium text-hec-ink")}>
              {test?.candidate_name ? (
                <>
                  {sEn("diag.welcomeName", { name: test.candidate_name })}
                  <ViLine k="diag.welcomeName" vars={{ name: test.candidate_name }} show={viBeneath} />
                </>
              ) : (
                <>
                  {sEn("diag.title")}
                  <ViLine k="diag.title" show={viBeneath} />
                </>
              )}
            </h1>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-hec-target shrink-0 gap-1.5"
            aria-pressed={viBeneath}
            onClick={() => setViBeneath((v) => !v)}
          >
            <Languages className="h-4 w-4" aria-hidden />
            <span>{viBeneath ? "EN + Tiếng Việt" : "English only"}</span>
          </Button>
        </header>

        {isLoading && (
          <div className="space-y-4">
            <SkeletonCard lines={3} label="Loading diagnostic check" />
          </div>
        )}

        {badLink && !isLoading && (
          <Surface tone="plain" padding="lg">
            <div className="flex flex-col items-center gap-3 text-center">
              <span aria-hidden className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-hec-sunken text-hec-ink-soft">
                <Link2Off className="h-5 w-5" />
              </span>
              <h2 className="font-display text-hec-h2 font-medium text-hec-ink">
                {sEn("diag.badLinkTitle")}
                <ViLine k="diag.badLinkTitle" show={viBeneath} />
              </h2>
              <p className="max-w-lg text-hec-body text-hec-ink-soft">
                {sEn("diag.badLinkBody")}
                <ViLine k="diag.badLinkBody" show={viBeneath} />
              </p>
            </div>
          </Surface>
        )}

        {isError && !badLink && !isLoading && (
          <ErrorState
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
          />
        )}

        {test && test.status === "invited" && (
          <Surface tone="raised" padding="lg" className="space-y-5">
            <div className="space-y-2">
              <p className="text-hec-body text-hec-ink">
                {sEn("diag.intro")}
                <ViLine k="diag.intro" show={viBeneath} />
              </p>
              {test.welcome_note && (
                <p className="rounded-hec-md border border-hec-brass/40 bg-hec-sunken px-3.5 py-2.5 text-hec-body text-hec-ink">
                  {test.welcome_note}
                </p>
              )}
            </div>

            <div className="space-y-2 rounded-hec-md border border-hec-line bg-hec-surface p-4">
              <p className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
                <Volume2 className="h-4 w-4 text-hec-ink-soft" aria-hidden />
                <span>{sEn("diag.howTitle")}</span>
              </p>
              <p className="text-hec-small text-hec-ink-soft">
                {sEn(test.include_writing ? "diag.howWithWriting" : "diag.howNoWriting")}
                <ViLine k={test.include_writing ? "diag.howWithWriting" : "diag.howNoWriting"} show={viBeneath} />
              </p>
            </div>

            <Button
              className="min-h-hec-target w-full gap-2 sm:w-auto"
              disabled={startMutation.isPending}
              onClick={() => startMutation.mutate()}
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
              test={test}
              viBeneath={viBeneath}
              invoke={invokeRunner}
              onWritingWords={setWritingWords}
              onTest={(nextTest) => {
                qc.setQueryData(queryKey, { success: true, test: nextTest });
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

        {isDone && (
          <Surface tone="raised" padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-start gap-3">
              <StatusBadge tone="success" icon={CheckCircle2}>
                {studentDiagnosticCopy["diag.sealSent"].en}
              </StatusBadge>
            </div>
            <Section
              divided={false}
              size="md"
              title={
                <>
                  {sEn("diag.sentTitle")}
                  <ViLine k="diag.sentTitle" show={viBeneath} />
                </>
              }
              description={
                <>
                  {sEn("diag.sentBody")}
                  <ViLine k="diag.sentBody" show={viBeneath} />
                </>
              }
            >
              {test.summary && (
                <StatRow columns={2} phoneColumns={1}>
                  <Stat
                    label={
                      <>
                        {sEn("diag.answered")}
                        <ViLine k="diag.answered" show={viBeneath} />
                      </>
                    }
                    value={test.summary.answered ?? test.answered}
                  />
                  {test.include_writing && (
                    <Stat
                      label={
                        <>
                          {sEn("diag.words")}
                          <ViLine k="diag.words" show={viBeneath} />
                        </>
                      }
                      value={test.summary.words_written ?? 0}
                    />
                  )}
                </StatRow>
              )}
            </Section>
          </Surface>
        )}
      </Page>
    </div>
  );
}
