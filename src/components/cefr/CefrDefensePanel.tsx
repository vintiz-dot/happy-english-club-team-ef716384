/**
 * CefrDefensePanel — teacher/admin control panel for the Level Defense flow.
 *
 * Set the student's working CEFR level → audit it against the platform's
 * collected evidence (transcripts, errors, vocabulary, history) → or assign
 * an adaptive, CEFR-aligned defense test the student takes to prove it.
 * Everything runs through the cefr-defense edge function. A level the AI
 * arrives at (the audit's recommendation, the test's estimate) is a
 * staff-only draft until a teacher approves it in CefrDraftsCard; only then
 * is it on the growth chart and visible to the student and family.
 */
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ErrorState, StatusBadge } from "@/components/aurelia";
import { AssistantBadge, CaseBadge, dayLabel } from "@/components/cefr/levelDefenseLabels";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Loader2, Scale, FileQuestion, Sparkles, DoorOpen, ShieldAlert, ShieldCheck, Compass, Copy,
} from "lucide-react";
import {
  PROCTOR_EVENT_META,
  formatEventDetails,
  integrityLevelOf,
  type ProctorEventRecord,
} from "@/lib/levelDefense/proctoring";
import { DefensePortfolio } from "@/components/cefr/DefensePortfolio";
import { StandardizedTestsCard } from "@/components/cefr/StandardizedTestsCard";
import { CatResultCard } from "@/components/cefr/CatResultCard";

const SOURCE_KIND: Record<string, string> = {
  standardized: "Standardised test",
  teacher_level: "Teacher-approved level",
  defense_test: "Adaptive defence test",
  evidence_audit: "Assistant's evidence audit",
};

/** The combined case cefr-defense weighs (staff only). */
export function DefenseCaseSummary({ theCase }: { theCase: any }) {
  if (!theCase) return null;
  return (
    <div className="rounded-hec-md border border-hec-line p-3 space-y-2 text-hec-small">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">The whole case (calculated)</p>
        {theCase.combined_level && (
          <CaseBadge defended={!!theCase.defended}>
            {theCase.defended ? `Case outcome: defended · ${theCase.combined_level}` : `Case outcome: not defended yet · ${theCase.combined_level}`}
          </CaseBadge>
        )}
      </div>
      <p className="text-hec-ink-soft">{theCase.summary}</p>
      <p className="text-hec-caption text-hec-ink-soft">
        The system works this out from the sources below. It is not an approved level: a teacher decides.
      </p>
      {(theCase.sources || []).length > 0 && (
        <table className="w-full text-hec-caption">
          <thead>
            <tr className="text-left text-hec-ink-soft">
              <th className="py-1 font-medium">Evidence</th><th className="font-medium">Level</th><th className="font-medium">Date</th><th className="text-right font-medium">Weight</th>
            </tr>
          </thead>
          <tbody>
            {theCase.sources.map((s: any, i: number) => (
              <tr key={i} className="border-t border-hec-line text-hec-ink">
                <td className="py-1">{SOURCE_KIND[s.kind] ?? s.kind}{s.kind === "standardized" ? `: ${s.label}` : ""}</td>
                <td className="font-semibold">{s.level}</td>
                <td className="whitespace-nowrap text-hec-ink-soft">{s.date ? dayLabel(String(s.date)) : "—"}</td>
                <td className="text-right">×{s.weight}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-hec-caption text-hec-ink-soft">
        A summary for staff. A level reaches the growth chart, the child and the family only when a teacher approves a draft below.
      </p>
    </div>
  );
}

const LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"];

const invokeDefense = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("cefr-defense", { body });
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

/**
 * cefr_level_claims.status, worded by who decided it (review R1 finding 7):
 * supported / partially_supported / not_supported are the assistant's
 * evidence audit (a staff-only draft); defended / not_defended are the
 * system's calculation from the whole case; neither is an approved level.
 */
const statusBadge = (status: string | null | undefined) => {
  switch (status) {
    case "supported":
      return <AssistantBadge>Assistant's audit: supports</AssistantBadge>;
    case "partially_supported":
      return <AssistantBadge>Assistant's audit: partly supports</AssistantBadge>;
    case "not_supported":
      return <AssistantBadge>Assistant's audit: does not support</AssistantBadge>;
    case "test_assigned":
      return <StatusBadge tone="neutral" icon={FileQuestion} className="whitespace-nowrap">Defence test assigned</StatusBadge>;
    case "defended":
      return <CaseBadge defended>Case outcome: defended</CaseBadge>;
    case "not_defended":
      return <CaseBadge defended={false}>Case outcome: not defended yet</CaseBadge>;
    default:
      return <StatusBadge tone="neutral" className="whitespace-nowrap">Not weighed yet</StatusBadge>;
  }
};

export function CefrDefensePanel({ studentId, classId }: { studentId: string; classId?: string | null }) {
  const queryClient = useQueryClient();
  const [level, setLevel] = useState<string>("");
  const k = {
        icon: "h-4 w-4 text-hec-ink-soft",
        level: "font-display text-hec-h1 font-medium text-hec-brass",
        audit: "gap-1.5",
        box: "rounded-hec-md border border-hec-line p-3 space-y-2 text-hec-small",
        label: "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft",
        muted: "text-hec-small text-hec-ink-soft",
        body: "text-hec-small text-hec-ink-soft",
        strong: "font-semibold text-hec-ink",
        draftBox: "rounded-hec-md border border-dashed border-hec-ink-faint p-3 space-y-2 text-hec-small",
        forBox: "rounded-hec-sm border border-hec-line bg-hec-sunken p-3",
        forTitle: "mb-1 text-hec-caption font-medium text-hec-ink",
        againstBox: "rounded-hec-sm border border-hec-line bg-hec-sunken p-3",
        againstTitle: "mb-1 text-hec-caption font-medium text-hec-ink",
        item: "text-hec-caption text-hec-ink-soft",
        wait: "flex items-center gap-1.5 text-hec-caption text-hec-ink-soft",
      };

  const { data: state, isLoading, error: stateError, refetch: refetchState, isFetching: stateFetching } = useQuery<any>({
    queryKey: ["cefr-defense", studentId],
    queryFn: () => invokeDefense({ action: "get_state", student_id: studentId }),
  });

  const { data: studentDiagData, refetch: refetchStudentDiag } = useQuery<any>({
    queryKey: ["cefr-diagnostics-staff", studentId],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("cefr-diagnostic", {
        body: { action: "staff_list", student_id: studentId },
      });
      if (error || data?.success === false) return null;
      return data;
    },
    retry: false,
  });

  const assignDiagnosticMutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("cefr-diagnostic", {
        body: {
          action: "staff_create",
          student_id: studentId,
          class_id: classId ?? null,
          access_mode: "both",
          include_writing: true,
        },
      });
      if (error) throw new Error(error.message);
      if (data?.success === false) throw new Error(data.error || "Could not open diagnostic");
      return data;
    },
    onSuccess: () => {
      toast.success("Diagnostic test opened — available in the student's portal and via shareable link");
      void refetchStudentDiag();
      queryClient.invalidateQueries({ queryKey: ["cefr-diagnostics-staff"] });
    },
    onError: (e: any) => toast.error("Couldn't open diagnostic", { description: e.message }),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["cefr-defense", studentId] });
    queryClient.invalidateQueries({ queryKey: ["cefr-growth", studentId] });
    queryClient.invalidateQueries({ queryKey: ["cefr-drafts"] });
    queryClient.invalidateQueries({ queryKey: ["level-defense-admin"] });
  };

  const setLevelMutation = useMutation({
    mutationFn: () =>
      invokeDefense({ action: "set_level", student_id: studentId, class_id: classId ?? null, level }),
    onSuccess: () => { toast.success(`Level set to ${level}`); refresh(); },
    onError: (e: any) => toast.error("Couldn't set level", { description: e.message }),
  });

  const evidenceMutation = useMutation({
    mutationFn: () => invokeDefense({ action: "mine_evidence", student_id: studentId }),
    onSuccess: (d) => { toast.success(`Assistant's evidence audit (staff-only draft): ${d.verdict?.verdict?.replaceAll("_", " ")}`); refresh(); },
    onError: (e: any) => toast.error("Evidence audit failed", { description: e.message }),
  });

  const testMutation = useMutation({
    mutationFn: () => invokeDefense({ action: "generate_test", student_id: studentId }),
    onSuccess: () => { toast.success("Defense test assigned — the student can take it from their portal"); refresh(); },
    onError: (e: any) => toast.error("Couldn't generate the test", { description: e.message }),
  });

  const [note, setNote] = useState<string | null>(null);
  const defenseMutation = useMutation({
    mutationFn: (open: boolean) =>
      invokeDefense({
        action: "set_defense", student_id: studentId, open,
        note: note ?? state?.defense?.note ?? null,
        ...(level ? { level } : {}),
      }),
    onSuccess: (_d, open) => { toast.success(open ? "Defence opened - the child can start the test" : "Defence closed"); setNote(null); refresh(); },
    onError: (e: any) => toast.error("Couldn't change the defence", { description: e.message }),
  });

  const claim = state?.claim;
  const verdict = claim?.evidence;
  const tests: any[] = state?.tests || [];
  const latestGraded = tests.find((t) => t.status === "graded");

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Scale className={k.icon} />
              Level defence
            </CardTitle>
            <CardDescription className="mt-1 text-hec-small">
              Declare a working level, record standardised results, audit everything the child has learnt - and let the child defend it in an adaptive test.
            </CardDescription>
          </div>
          {claim && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex flex-col">
                <span className="text-hec-caption text-hec-ink-soft">Level to defend (not approved)</span>
                <span className={k.level}>{claim.claimed_level}</span>
              </span>
              {statusBadge(claim.status)}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex items-center gap-2 py-2 text-hec-small text-hec-ink-soft">
            <Loader2 className="h-4 w-4 animate-spin" />Loading…
          </div>
        ) : stateError ? (
          // Without the child's state, a level or a defence set here could overwrite what exists:
          // the controls are not offered until it loads (review R2 M2).
          <ErrorState
            title="This child's level defence could not be loaded"
            body={`The level, the defence and the tests did not arrive, so nothing can be changed here yet. Nothing was changed. ${(stateError as Error).message ?? ""}`}
            onRetry={() => { void refetchState(); }}
            retrying={stateFetching}
          />
        ) : (
          <>
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger className="w-32 h-9">
                  <SelectValue placeholder={claim?.claimed_level || "Level…"} />
                </SelectTrigger>
                <SelectContent>
                  {LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button
                size="sm" variant="outline"
                disabled={!level || setLevelMutation.isPending}
                onClick={() => setLevelMutation.mutate()}
              >
                {setLevelMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Set level"}
              </Button>
              {claim && (
                <>
                  <Button
                    size="sm" className={k.audit}
                    disabled={evidenceMutation.isPending}
                    onClick={() => evidenceMutation.mutate()}
                  >
                    {evidenceMutation.isPending
                      ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Auditing…</>
                      : <><Sparkles className="h-3.5 w-3.5" />Audit all evidence</>}
                  </Button>
                  <Button
                    size="sm" variant="outline" className="gap-1.5"
                    disabled={testMutation.isPending}
                    onClick={() => testMutation.mutate()}
                  >
                    {testMutation.isPending
                      ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Building test…</>
                      : <><FileQuestion className="h-3.5 w-3.5" />Assign defense test</>}
                  </Button>
                </>
              )}
            </div>

            {/* New-student adaptive diagnostic shortcut when no level is claimed yet or a diagnostic exists */}
            {(!claim || (studentDiagData?.diagnostics?.length ?? 0) > 0) && (() => {
              const latestDiag = studentDiagData?.diagnostics?.[0] ?? null;
              const diagUrl = latestDiag?.invite_token && typeof window !== "undefined"
                ? `${window.location.origin}/diagnostic/${latestDiag.invite_token}`
                : null;
              return (
                <div className="rounded-hec-md border border-hec-line bg-hec-sunken/50 p-3 space-y-2 text-hec-small">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Compass className={k.icon} aria-hidden />
                      <div>
                        <p className="font-semibold text-hec-ink">New-student adaptive diagnostic</p>
                        <p className={k.item}>
                          {!latestDiag
                            ? "No prior level needed — starts near their age/grade and adapts across Pre-A1 to C1."
                            : latestDiag.approved_level
                              ? `Placed & approved at ${latestDiag.approved_level}.`
                              : latestDiag.status === "graded"
                                ? `Completed — measured ${latestDiag.result?.level_estimate ?? latestDiag.result?.receptive_level} (approve draft below or review placement in Diagnostics).`
                                : latestDiag.status === "submitted"
                                  ? "Submitted via link — open New-student diagnostics to band writing and approve placement."
                                  : latestDiag.status === "in_progress"
                                    ? `Under way (${latestDiag.answered ?? 0} questions answered).`
                                    : "Waiting for the student in their portal (/student/diagnostic) or via link."}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {diagUrl && latestDiag?.token_active && latestDiag.status !== "graded" && latestDiag.status !== "submitted" && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          onClick={() => {
                            void navigator.clipboard.writeText(diagUrl).then(
                              () => toast.success("Diagnostic link copied"),
                              () => toast.error("Could not copy link"),
                            );
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden />
                          Copy link
                        </Button>
                      )}
                      {(!latestDiag || latestDiag.status === "cancelled") && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          disabled={assignDiagnosticMutation.isPending}
                          onClick={() => assignDiagnosticMutation.mutate()}
                        >
                          {assignDiagnosticMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                          ) : (
                            <Compass className="h-3.5 w-3.5" aria-hidden />
                          )}
                          Open diagnostic test
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Let the child defend: they start the adaptive test themselves. */}
            <div className="rounded-hec-md border border-hec-line p-3 space-y-2">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <DoorOpen className={k.icon} />
                  <div>
                    <p className="text-hec-small font-semibold text-hec-ink">Let the child defend their level</p>
                    <p className={k.item}>
                      {state?.defense?.open
                        ? `Open since ${String(state.defense.opened_at || "").slice(0, 10)} - the child can start the test on Defend My Level.`
                        : claim ? "Closed. Open it and the child starts the adaptive test when ready (it closes again once they start)."
                          : "Choose the level to defend above, then open it."}
                    </p>
                  </div>
                </div>
                <Switch
                  checked={!!state?.defense?.open}
                  disabled={defenseMutation.isPending || (!claim && !level)}
                  onCheckedChange={(v) => defenseMutation.mutate(v)}
                  aria-label="Open the level defence for this child"
                />
              </div>
              <Input
                placeholder="A line for the child (optional), e.g. Defend A2 before the end of term"
                value={note ?? state?.defense?.note ?? ""}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                className="h-9"
              />
            </div>

            <DefenseCaseSummary theCase={state?.case} />

            <StandardizedTestsCard studentId={studentId} onChanged={refresh} />

            {state?.portfolio && (
              <div className="space-y-2">
                <p className={k.label}>Everything learnt at HEC</p>
                <DefensePortfolio portfolio={state.portfolio} />
              </div>
            )}

            {/* Evidence verdict */}
            {verdict && (
              <div className={k.draftBox}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className={k.label}>Assistant's evidence audit · staff only</p>
                  <p className={k.muted}>
                    {verdict.recommended_level ? <AssistantBadge>{`Assistant's draft: ${verdict.recommended_level}`}</AssistantBadge> : null}
                    {typeof verdict.confidence === "number" && ` ${Math.round(verdict.confidence * 100)}% confidence (the assistant's own)`}
                  </p>
                </div>
                <p className={k.body}>{verdict.rationale}</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {(verdict.evidence_for || []).length > 0 && (
                    <div className={k.forBox}>
                      <p className={k.forTitle}>Supports the level</p>
                      <ul className="space-y-1">
                        {verdict.evidence_for.map((e: any, i: number) => (
                          <li key={i} className={k.item}>• {e.point} <span className="opacity-60">({e.source})</span></li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(verdict.evidence_against || []).length > 0 && (
                    <div className={k.againstBox}>
                      <p className={k.againstTitle}>Challenges the level</p>
                      <ul className="space-y-1">
                        {verdict.evidence_against.map((e: any, i: number) => (
                          <li key={i} className={k.item}>• {e.point} <span className="opacity-60">({e.source})</span></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* The adaptive test's result (measured), else the staged test's (graded by the assistant) */}
            {latestGraded?.result?.engine === "cat" && <CatResultCard result={latestGraded.result} target={latestGraded.target_level} />}
            {latestGraded?.result && latestGraded.result.engine !== "cat" && (
              <div className={k.draftBox}>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={k.label}>Defence test, graded by the assistant · staff only</p>
                  {latestGraded.result.defended ? (
                    <AssistantBadge>{`Assistant's grading: reaches ${latestGraded.target_level}`}</AssistantBadge>
                  ) : (
                    <AssistantBadge>{`Assistant's estimate: ${latestGraded.result.level_estimate}`}</AssistantBadge>
                  )}
                </div>
                <p className={k.body}>{latestGraded.result.rationale}</p>
                {Array.isArray(latestGraded.result.next_steps) && latestGraded.result.next_steps.length > 0 && (
                  <ul className="space-y-0.5">
                    {latestGraded.result.next_steps.map((s: string, i: number) => (
                      <li key={i} className={k.item}>→ {s}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {tests.some((t) => t.status !== "graded") && (
              <p className={k.wait}>
                <FileQuestion className="h-3 w-3" />
                {(() => {
                  const t = tests.find((x) => x.status !== "graded");
                  if (t?.live_stage_label) {
                    return `Active test: ${t.live_stage_label}${t.live_focused === false ? " (window currently away)" : ""}.`;
                  }
                  return t?.engine === "cat"
                    ? `The adaptive test is under way: ${t.answered} answered${t.phase === "writing" ? ", now on the writing" : ""}.`
                    : 'A defense test is waiting for the student in their portal ("Defend my level").';
                })()}
              </p>
            )}

            {/* Staff-only Proctoring & Integrity Record for the latest test */}
            {tests[0] && (() => {
              const t = tests[0];
              const events: ProctorEventRecord[] = Array.isArray(t.proctor_events) ? t.proctor_events : [];
              const flags = events.filter((e) => PROCTOR_EVENT_META[e.event_type]?.countsAsFlag);
              const away = Number(t.proctor_away_count ?? 0);
              const pastes = Number(t.proctor_paste_count ?? 0);
              const totalFlags = Number(t.proctor_flag_count ?? flags.length);
              if (!events.length && totalFlags === 0 && !t.live_last_seen_at) return null;
              const integrity = integrityLevelOf({
                proctor_paste_count: pastes,
                proctor_away_count: away,
                proctor_flag_count: totalFlags,
                live_focused: t.live_focused,
                status: t.status,
              });
              return (
                <div className="rounded-hec-md border border-hec-line p-3 space-y-2 text-hec-small">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={k.label}>Proctoring & integrity log · staff only</p>
                    {integrity.level === "clear" ? (
                      <StatusBadge tone="success" icon={ShieldCheck}>Integrity: Clear</StatusBadge>
                    ) : integrity.level === "watch" ? (
                      <StatusBadge tone="brass" icon={ShieldAlert}>Watch ({totalFlags})</StatusBadge>
                    ) : (
                      <StatusBadge tone="danger" icon={ShieldAlert}>Needs check ({totalFlags})</StatusBadge>
                    )}
                  </div>
                  <p className="text-hec-caption text-hec-ink-soft tabular-nums">
                    Window left / minimized: <b className="text-hec-ink">{away}</b> · Paste attempts blocked: <b className="text-hec-ink">{pastes}</b>
                  </p>
                  {flags.length > 0 && (
                    <ul className="divide-y divide-hec-line rounded-hec-sm border border-hec-line bg-hec-sunken/70 px-2.5 py-1 text-hec-caption">
                      {flags.slice(0, 8).map((ev) => (
                        <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
                          <span className="text-hec-ink">
                            <b>{PROCTOR_EVENT_META[ev.event_type]?.shortLabel ?? ev.event_type}</b>
                            {formatEventDetails(ev) ? ` · ${formatEventDetails(ev)}` : ""}
                          </span>
                          <span className="tabular-nums text-hec-ink-soft">
                            {new Date(ev.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()}
          </>
        )}
      </CardContent>
    </Card>
  );
}
