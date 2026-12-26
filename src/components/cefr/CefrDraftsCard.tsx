/**
 * CefrDraftsCard - CEFR levels an AI suggested, waiting for a teacher.
 *
 * generate-student-report (the AI progress report) and cefr-defense (the
 * evidence audit and the level-defence test) no longer write a level onto
 * the growth chart. They leave a staff-only draft in cefr_assessment_drafts
 * (migration 20261117151000); nothing reaches the child or the family until
 * a teacher approves it here (approve_cefr_draft, optionally with a level of
 * their own) or discards it. The database checks who may decide: an admin,
 * or staff of the draft's class / of a class the child is in. Deleting an
 * approved point from the chart puts its draft back here, re-approvable.
 *
 * Shown on a student's page (studentId) and on a class page (classId).
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ErrorState, StatusBadge } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { givenName } from "@/lib/givenName";
import { AssistantBadge, dayLabel } from "@/components/cefr/levelDefenseLabels";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Sparkles, XCircle } from "lucide-react";

const LEVELS = ["Pre-A1", "A1", "A1+", "A2", "A2+", "B1", "B1+", "B2", "B2+", "C1", "C2"];

const SOURCE_LABEL: Record<string, string> = {
  ai_report: "From the AI progress report",
  level_defense_evidence: "From the assistant's evidence audit",
  level_defense_test: "From the level defence test, graded by the assistant",
  diagnostic_test: "From the new-student adaptive diagnostic test",
};

interface DraftRow {
  id: string;
  student_id: string;
  class_id: string | null;
  source: string;
  level: string;
  confidence: number | null;
  evidence: string | null;
  assessed_at: string;
  held_row: unknown | null;
  history: Array<{ event: string }> | null;
  students?: { full_name: string | null } | null;
}

interface Props {
  studentId?: string;
  classId?: string;
}

const rpcError = (error: any) => new Error(error?.message || "request failed");

export function CefrDraftsCard({ studentId, classId }: Props) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<Record<string, string>>({});
  /** The draft whose approval is waiting for the teacher's confirmation. */
  const [confirm, setConfirm] = useState<DraftRow | null>(null);
  const key = ["cefr-drafts", studentId ?? null, classId ?? null];

  const { data: drafts = [], isLoading, error, refetch, isFetching } = useQuery<DraftRow[]>({
    queryKey: key,
    enabled: !!(studentId || classId),
    queryFn: async () => {
      let q = (supabase as any)
        .from("cefr_assessment_drafts")
        .select("id, student_id, class_id, source, level, confidence, evidence, assessed_at, held_row, history, students(full_name)")
        .eq("status", "draft")
        .order("created_at", { ascending: false })
        .limit(50);
      if (studentId) q = q.eq("student_id", studentId);
      if (classId) q = q.eq("class_id", classId);
      const { data, error } = await q;
      if (error) throw rpcError(error);
      return (data || []) as DraftRow[];
    },
  });

  const refresh = (sid: string) => {
    queryClient.invalidateQueries({ queryKey: ["cefr-drafts"] });
    queryClient.invalidateQueries({ queryKey: ["cefr-growth", sid] });
    queryClient.invalidateQueries({ queryKey: ["cefr-defense", sid] });
    queryClient.invalidateQueries({ queryKey: ["level-defense-admin"] });
    queryClient.invalidateQueries({ queryKey: ["cefr-diagnostics-staff"] });
  };

  const approve = useMutation({
    mutationFn: async (d: DraftRow) => {
      const level = chosen[d.id] ?? d.level;
      const { error } = await (supabase as any).rpc("approve_cefr_draft", { p_draft: d.id, p_level: level });
      if (error) throw rpcError(error);
      return { d, level };
    },
    onSuccess: ({ d, level }) => {
      toast.success(`Approved ${level} - now on the growth chart, and visible to the student and family`);
      refresh(d.student_id);
    },
    // No toast on failure: approve runs only from the dialog, which keeps the failure in words
    // (review R2 m4: it used to be said twice).
  });

  const discard = useMutation({
    mutationFn: async (d: DraftRow) => {
      const { error } = await (supabase as any).rpc("discard_cefr_draft", { p_draft: d.id });
      if (error) throw rpcError(error);
      return d;
    },
    onSuccess: (d) => {
      toast.success("Discarded - nothing was shared");
      refresh(d.student_id);
    },
    // Discard runs only from its confirmation, which stays open and says a failure in words.
  });
  /** The draft whose discard is waiting for the teacher's confirmation (review R2 m4). */
  const [confirmDiscard, setConfirmDiscard] = useState<DraftRow | null>(null);

  // Keep the card mounted while either confirmation dialog is still open/closing
  // so Radix DismissableLayer / FocusScope never unmounts mid-transition.
  if (!isLoading && !error && drafts.length === 0 && !confirm && !confirmDiscard) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-hec-ink-soft" aria-hidden />
          Assistant's level drafts, waiting for a teacher
        </CardTitle>
        <CardDescription className="text-hec-small">
          Drafted by the assistant (AI) for staff only. None of these is on the growth chart or shown to the child or the family until a teacher approves it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <Loader2 className="h-4 w-4 animate-spin text-hec-ink-soft" aria-label="Loading" />}
        {error && (
          <ErrorState
            title="The level drafts could not be loaded"
            body={`This is not an empty list: the drafts did not arrive. Nothing was changed. ${(error as Error).message}`}
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        )}
        {drafts.map((d) => {
          const busy = (approve.isPending && approve.variables?.id === d.id) || (discard.isPending && discard.variables?.id === d.id);
          const level = chosen[d.id] ?? d.level;
          return (
            <div key={d.id} className="rounded-hec-md border border-dashed border-hec-ink-faint bg-hec-surface p-3 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-hec-small">
                {!studentId && <span className="font-medium text-hec-ink">{d.students?.full_name ?? "Student"}</span>}
                <span className="text-hec-ink-soft">{SOURCE_LABEL[d.source] ?? d.source}</span>
                <span className="whitespace-nowrap text-hec-ink-soft">· {dayLabel(d.assessed_at)}</span>
                {d.held_row || (d.history ?? []).some((h) => h.event === "unpublished")
                  ? <StatusBadge tone="neutral" className="whitespace-nowrap">Taken off the chart until approved</StatusBadge> : null}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-hec-small text-hec-ink">
                <AssistantBadge>{`Assistant's draft: ${d.level}`}</AssistantBadge>
                {typeof d.confidence === "number" && <span className="text-hec-ink-soft">confidence {Math.round(d.confidence * 100)}% (the assistant's own)</span>}
              </div>
              {d.evidence && <p className="text-hec-small text-hec-ink-soft whitespace-pre-wrap break-words">{d.evidence}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <Select value={level} onValueChange={(v) => setChosen((c) => ({ ...c, [d.id]: v }))}>
                  <SelectTrigger className="min-h-hec-target w-48" aria-label="Level to approve"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {LEVELS.map((l) => (
                      <SelectItem key={l} value={l}>{l}{l === d.level ? " (assistant's draft)" : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" className="min-h-hec-target" disabled={busy} onClick={() => { approve.reset(); setConfirm(d); }}>
                  <CheckCircle2 className="h-4 w-4 mr-1" aria-hidden />Approve {level}…
                </Button>
                <Button size="sm" variant="outline" className="min-h-hec-target" disabled={busy} onClick={() => { discard.reset(); setConfirmDiscard(d); }}>
                  <XCircle className="h-4 w-4 mr-1" aria-hidden />Discard
                </Button>
              </div>
            </div>
          );
        })}
      </CardContent>

      {/* Approving publishes: the level goes on the growth chart, and the child and the family can see it
          (approve_cefr_draft inserts it into cefr_assessments, dated as the draft). So it is asked first. */}
      <AlertDialog
        open={!!confirm}
        onOpenChange={(o) => { if (!o && !approve.isPending) setConfirm(null); }}
      >
        <AlertDialogContent>
          {confirm ? (() => {
            const fullName = confirm.students?.full_name?.trim() || "this child";
            const given = givenName(confirm.students?.full_name) || "this child";
            const lvl = chosen[confirm.id] ?? confirm.level;
            const failed = approve.isError && approve.variables?.id === confirm.id;
            return (
              <>
                <AlertDialogHeader>
                  <AlertDialogTitle className="break-words">{`Approve Level ${lvl} for ${fullName}?`}</AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-2 break-words text-hec-small text-hec-ink-soft">
                      <p>{`${fullName} and their family will see Level ${lvl} on their pages. The growth chart will show it, dated ${dayLabel(confirm.assessed_at)}.`}</p>
                      {lvl !== confirm.level ? (
                        <p>{`The assistant drafted ${confirm.level}; ${lvl} is recorded as your choice.`}</p>
                      ) : null}
                      <p>The draft leaves this list. If the point is deleted from the growth chart later, the draft comes back here.</p>
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                {failed ? (
                  <p role="alert" className="break-words rounded-hec-sm border border-hec-danger/30 bg-hec-danger-tint px-3 py-2 text-hec-small text-hec-danger">
                    {`It was not approved: ${(approve.error as Error)?.message || "the request failed"}. Nothing was shared.`}
                  </p>
                ) : null}
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={approve.isPending}>Not yet</AlertDialogCancel>
                  <Button
                    className="w-full sm:w-auto"
                    disabled={approve.isPending}
                    onClick={() => approve.mutate(confirm, { onSuccess: () => setConfirm(null) })}
                  >
                    {approve.isPending ? "Approving…" : `Approve ${lvl} for ${given}`}
                  </Button>
                </AlertDialogFooter>
              </>
            );
          })() : null}
        </AlertDialogContent>
      </AlertDialog>

      <ConfirmDestructiveDialog
        open={!!confirmDiscard}
        onOpenChange={(o) => { if (!o) setConfirmDiscard(null); }}
        title={
          confirmDiscard
            ? `Discard the assistant's ${confirmDiscard.level} draft for ${confirmDiscard.students?.full_name?.trim() || "this child"}?`
            : "Discard this draft?"
        }
        description="Discarding shares nothing: the child and the family do not see a draft. The draft leaves this list and cannot be brought back from this screen."
        keepLabel="Keep the draft"
        actionLabel="Discard the draft"
        busyLabel="Discarding…"
        onConfirm={() => (confirmDiscard ? discard.mutateAsync(confirmDiscard) : undefined)}
      />
    </Card>
  );
}
