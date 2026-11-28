import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useMonthSnapshots } from "@/hooks/useMonthlyFinanceSnapshots";
import { fetchBilledStudentIds } from "@/lib/finance/studentsInMonth";

interface CloseMonthDialogProps {
  open: boolean;
  month: string;
  onClose: () => void;
}

const BULK_CHUNK_SIZE = 200;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function CloseMonthDialog({ open, month, onClose }: CloseMonthDialogProps) {
  const queryClient = useQueryClient();
  const [closeReason, setCloseReason] = useState("");
  const [allowSupersede, setAllowSupersede] = useState(false);
  const [supersedeReason, setSupersedeReason] = useState("");

  const { data: existingSnapshots = [] } = useMonthSnapshots(month);

  const { data: targetStudentIds, isLoading: loadingTargets } = useQuery({
    queryKey: ["close-month-targets", month],
    enabled: open,
    // Month-aware roster: a student deactivated after this month was still
    // here during it, so they must be snapshotted too. Missing them here is
    // permanent — the frozen record is what audits read years later.
    queryFn: () => fetchBilledStudentIds(month),
  });

  const totalTargets = targetStudentIds?.length ?? 0;
  const alreadyClosedIds = new Set(existingSnapshots.map((s) => s.student_id));
  const newCloseCount = (targetStudentIds ?? []).filter((id) => !alreadyClosedIds.has(id)).length;
  const alreadyClosedCount = (targetStudentIds ?? []).filter((id) => alreadyClosedIds.has(id)).length;

  const closeMutation = useMutation({
    mutationFn: async () => {
      if (!targetStudentIds || targetStudentIds.length === 0) {
        throw new Error("No students with active enrollments for this month.");
      }
      if (allowSupersede && !supersedeReason.trim()) {
        throw new Error("A supersede reason is required when re-closing already-snapshotted months.");
      }

      // 1) Pull live tuition for every target student via the existing
      //    bulk edge function. Chunk to respect its 200-id input limit.
      const chunks = chunk(targetStudentIds, BULK_CHUNK_SIZE);
      const allResults: any[] = [];
      for (const ids of chunks) {
        const { data, error } = await supabase.functions.invoke("calculate-tuition-bulk", {
          body: { studentIds: ids, month },
        });
        if (error) throw error;
        if (data?.results) allResults.push(...data.results);
      }

      // 2) Persist via the snapshot edge function. Tuition logic is not
      //    re-touched here — we hand calculate-tuition-bulk's output through
      //    verbatim.
      const { data: snapResp, error: snapErr } = await supabase.functions.invoke(
        "snapshot-monthly-finance",
        {
          body: {
            month,
            results: allResults,
            closeReason: closeReason.trim() || undefined,
            supersedeReason: allowSupersede ? supersedeReason.trim() : undefined,
          },
        },
      );
      if (snapErr) throw snapErr;
      return snapResp as {
        insertedCount: number;
        supersededCount: number;
        skippedCount: number;
        failedCount: number;
      };
    },
    onSuccess: (res) => {
      toast.success(
        `Closed ${month}: ${res.insertedCount} new, ${res.supersededCount} superseded, ${res.skippedCount} skipped, ${res.failedCount} failed.`,
      );
      queryClient.invalidateQueries({ queryKey: ["monthly-snapshots"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-snapshot"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-snapshot-timeline"] });
      onClose();
      setCloseReason("");
      setAllowSupersede(false);
      setSupersedeReason("");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to close month");
    },
  });

  const willActuallyWrite = allowSupersede ? totalTargets : newCloseCount;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !closeMutation.isPending && onClose()}>
      {/* One column that may shrink (minmax(0,1fr)): a nowrap button or a long word can no
          longer widen the grid past the box and clip the counts (R1 M2). */}
      <DialogContent className="max-w-lg grid-cols-[minmax(0,1fr)]">
        <DialogHeader>
          <DialogTitle className="flex items-start gap-2 break-words">
            <Lock className="mt-1 h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0">Close tuition for {formatMonthLabel(month)}?</span>
          </DialogTitle>
          <DialogDescription className="break-words">
            Closing keeps a fixed copy of each billed student's tuition for {formatMonthLabel(month)},
            as the live tuition function reports it now: nothing is priced again and no earlier copy is
            overwritten. This closes tuition only; payroll is closed separately in Payroll.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-hec-small text-hec-ink">
          {loadingTargets ? (
            <div className="flex items-center gap-2 text-hec-ink-soft">
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              Counting targets…
            </div>
          ) : (
            <div className="space-y-2 rounded-hec-md border border-hec-line bg-hec-sunken p-4">
              {/* The same set the sentence above names (R2 m12); the count is unchanged. */}
              <Row label="Billed students" value={totalTargets} />
              <Row label="Already closed" value={alreadyClosedCount} hint="Skipped unless re-close is enabled" />
              <Row label="To be snapshotted" value={willActuallyWrite} bold />
            </div>
          )}
          {!loadingTargets && (
            <p className="break-words text-hec-small text-hec-ink-soft">
              {willActuallyWrite === 0
                ? alreadyClosedCount > 0
                  ? "Every student is already snapshotted. Tick \"Re-close anyway\" below to write a new version."
                  : "There is no student to snapshot for this month."
                : `Pressing "Close ${formatMonthLabel(month)}" saves the copy for the ${willActuallyWrite} student${willActuallyWrite === 1 ? "" : "s"} counted above.`}
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="close-reason" className="text-hec-small font-medium text-hec-ink">
              Close reason (optional)
            </Label>
            <Input
              id="close-reason"
              placeholder="e.g. Month-end audit close"
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              maxLength={500}
            />
          </div>

          {alreadyClosedCount > 0 && (
            <div className="space-y-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4">
              <div className="flex items-center gap-2 text-hec-small font-medium text-hec-warn">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {alreadyClosedCount} student{alreadyClosedCount === 1 ? "" : "s"} already snapshotted
              </div>
              <label className="flex min-h-hec-target cursor-pointer items-start gap-3 text-hec-small text-hec-ink">
                <Checkbox
                  checked={allowSupersede}
                  onCheckedChange={(v) => setAllowSupersede(!!v)}
                  className="mt-1"
                />
                <span>
                  Re-close anyway. Existing snapshots will be marked superseded (kept for audit) and a new
                  version written.
                </span>
              </label>
              {allowSupersede && (
                <div className="space-y-1">
                  <Label htmlFor="supersede-reason" className="text-hec-small font-medium text-hec-ink">
                    Supersede reason (required)
                  </Label>
                  <Input
                    id="supersede-reason"
                    placeholder="e.g. Late attendance correction for 3 students"
                    value={supersedeReason}
                    onChange={(e) => setSupersedeReason(e.target.value)}
                    maxLength={500}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="sm:flex-wrap">
          {/* Ivory: the safe way out is the secondary (outline) button; closing the
              month writes immutable snapshots, so it is the one red fill. The buttons
              stack full width below sm and wrap rather than clip above it. */}
          <Button
            variant="outline"
            autoFocus
            onClick={onClose}
            disabled={closeMutation.isPending}
            className="w-full whitespace-normal text-center sm:w-auto"
          >
            Keep the month open
          </Button>
          <Button
            variant="destructive"
            onClick={() => closeMutation.mutateAsync().catch(() => {})}
            disabled={
              closeMutation.isPending ||
              loadingTargets ||
              willActuallyWrite === 0 ||
              (allowSupersede && !supersedeReason.trim())
            }
            className="w-full gap-2 whitespace-normal text-center sm:w-auto"
          >
            {closeMutation.isPending ? (
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            {closeMutation.isPending ? "Closing..." : `Close ${formatMonthLabel(month)}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, hint, bold }: { label: string; value: number; hint?: string; bold?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${bold ? "border-t-2 border-hec-ink pt-3" : ""}`}>
      <div className="min-w-0">
        <div className={bold ? "font-semibold text-hec-ink" : "text-hec-ink-soft"}>{label}</div>
        {hint && <div className="text-hec-caption text-hec-ink-soft">{hint}</div>}
      </div>
      <div className={`shrink-0 whitespace-nowrap font-sans tabular-nums text-hec-ink ${bold ? "text-hec-h3 font-semibold" : ""}`}>{value}</div>
    </div>
  );
}

function formatMonthLabel(month: string): string {
  const d = new Date(`${month}-01`);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
