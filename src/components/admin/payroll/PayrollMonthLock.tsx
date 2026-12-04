/**
 * Closing a payroll month, and what to do when a closed one moves.
 *
 * Closing snapshots what each member of staff is owed into payroll_lines,
 * books the cost into expenditures once, and marks the period locked. From
 * then on calculate-payroll reports the stored figures and the database
 * refuses to overwrite them.
 *
 * WHAT A LOCK DOES NOT DO. It does not freeze the month's sessions or its
 * attendance. Correcting attendance after the fact is ordinary work -
 * repair-attendance exists for it - and a lock that turned a routine
 * correction into an administrative appeal would be worked around rather
 * than used. So the inputs stay editable and the FIGURES stop moving. When
 * a correction lands on a closed month this panel shows the difference and
 * offers to carry it into the next open month as an adjustment, which is
 * the ordinary payroll answer: the record of what was actually paid stays
 * true, and the correction is paid when it was found.
 *
 * Reopening is the other route, and deliberately the less convenient one.
 * It is for "we closed the wrong month", not for "September turned out to
 * be 200,000 short" - reopening a month that has been paid rewrites the
 * record of what was paid. It needs a reason, and the reason is kept on
 * the period row as well as in audit_log.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Lock, LockOpen, TriangleAlert, ArrowRightLeft, CircleHelp } from "lucide-react";
import { toast } from "sonner";
import { dayjs, monthKey } from "@/lib/date";
import { ErrorState, StatusBadge } from "@/components/aurelia";
import { approvalErrorText, isApprovalRequired, payApprovalParams, type PayAdjustmentRow } from "@/lib/approvals";
import { requestApproval } from "@/components/admin/approvals/api";
import { PendingApprovalBadge } from "@/components/admin/approvals/PendingApprovalBadge";
import { payrollDrift, removedCostsText, removedLinesText } from "@/lib/payrollDrift";
import { functionErrorMessage } from "@/lib/functionError";
import { formatVND } from "@/lib/money";
import { ClosePayrollMonthDialog } from "@/components/admin/payroll/ClosePayrollMonthDialog";
import { PAYROLL_LOCK } from "@/lib/copy/payrollReports";

export interface LiveStaffTotal {
  id: string;
  staffType: "teacher" | "ta";
  name: string;
  /** What this month costs if recomputed right now. */
  totalEarned: number;
}

export interface PayrollMonthLockProps {
  month: string;
  live: LiveStaffTotal[];
  /** False while the live figures are loading (or failed): no drift is shown. */
  liveReady?: boolean;
  /**
   * False for a month outside this month and the five before it (C3, QA-ENGINEERING-3):
   * the panel reads it as before but offers no Close, Reopen or Carry, and says why.
   */
  writable?: boolean;
  /**
   * C11 (R14-FINANCE Minor 8): the lessons still scheduled in the month and their amount, added up from payroll's own answer
   * (each person's scheduledSessions and projectedEarnings); null or absent when not known. Said in the close dialog of a
   * month that has not ended. Display only: the close is unchanged.
   */
  stillScheduled?: { lessons: number; amount: number } | null;
}

const vnd = (n: number) => `${formatVND(Math.round(n))}`;
const signed = (n: number) => `${n > 0 ? "+" : ""}${vnd(n)}`;

/** The month a correction gets paid in: the later of next month and this one. */
function nextOpenMonth(lockedMonth: string): string {
  const after = dayjs(`${lockedMonth}-01`).add(1, "month").format("YYYY-MM");
  const now = dayjs().format("YYYY-MM");
  return after > now ? after : now;
}

export function PayrollMonthLock({ month, live, liveReady = true, writable = true, stillScheduled = null }: PayrollMonthLockProps) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [showReopen, setShowReopen] = useState(false);
  // The close confirmation (DESIGN_SYSTEM s.14): open, and the refusal of
  // the last attempt shown inside it. Presentation state only.
  const [confirmClose, setConfirmClose] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const { data: period, isSuccess: periodRead, isError: periodFailed, refetch: refetchPeriod, isFetching: periodFetching } = useQuery({
    queryKey: ["payroll-period", month],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_periods")
        .select("month, status, locked_at, locked_by, reopened_at, reopen_reason")
        .eq("month", month)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const locked = period?.status === "locked";

  const { data: lines = [], isSuccess: linesRead, isError: linesFailed, refetch: refetchLines, isFetching: linesFetching } = useQuery({
    queryKey: ["payroll-lines", month],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_lines")
        .select("teacher_id, assistant_id, staff_name, total_amount_vnd")
        .eq("month", month);
      if (error) throw error;
      return data ?? [];
    },
    enabled: locked,
  });

  const { data: carried = [], isSuccess: carriedRead, isError: carriedFailed, refetch: refetchCarried, isFetching: carriedFetching } = useQuery({
    queryKey: ["payroll-adjustments-from", month],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_adjustments")
        .select("teacher_id, assistant_id, amount_vnd, month, teachers(full_name), teaching_assistants(full_name)")
        .eq("origin_month", month);
      if (error) throw error;
      // The name, for a person who has a carry but no line or live row.
      return (data ?? []).map((a) => ({
        teacher_id: a.teacher_id,
        assistant_id: a.assistant_id,
        amount_vnd: a.amount_vnd,
        month: a.month,
        staff_name: a.teachers?.full_name ?? (a.teaching_assistants?.full_name ? `${a.teaching_assistants.full_name} (TA)` : null),
      }));
    },
    enabled: locked,
  });

  // What has moved since the month was closed, per person. Anything already
  // carried is netted off, so a difference does not keep being offered
  // after it has been dealt with. Someone with a line who is no longer in
  // the live figures earns nothing now and shows as minus what they were
  // paid (@/lib/payrollDrift).
  const drift = useMemo(
    () => payrollDrift(locked, liveReady, live, lines, carried),
    [locked, liveReady, lines, carried, live],
  );

  const invalidate = () => {
    for (const k of ["payroll-period", "payroll-period-status", "payroll-lines", "payroll-adjustments-from", "admin-payroll", "expenditures", "finance-summary", "finance-overview", "class-finance"]) {
      queryClient.invalidateQueries({ queryKey: [k] });
    }
  };

  const act = useMutation({
    mutationFn: async (vars: { action: "close" | "reopen"; reason?: string }) => {
      const { data, error } = await supabase.functions.invoke("close-payroll-month", {
        body: { month, action: vars.action, reason: vars.reason },
      });
      // A refusal's own sentence (who has a carried correction, which guard
      // refused, "Nothing was changed") reaches the admin, not "non-2xx".
      if (error) throw new Error(await functionErrorMessage(error, "Could not update the period"));
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data, vars) => {
      // A re-close that took people off the month says who, and stays up
      // until dismissed: it is a correction to what the month pays.
      const removed = vars.action === "close"
        ? [removedLinesText(data?.removedLines, vnd), removedCostsText(data?.removedCosts, vnd)].filter(Boolean).join(" ")
        : "";
      toast.success(
        vars.action === "close"
          ? `${dayjs(`${month}-01`).format("MMMM YYYY")} closed — ${data.lines} line${data.lines === 1 ? "" : "s"}, ${vnd(data.totalAmountVnd)}`
          : `${dayjs(`${month}-01`).format("MMMM YYYY")} reopened`,
        removed ? { description: removed, duration: Infinity } : undefined,
      );
      setReason("");
      setShowReopen(false);
      invalidate();
    },
    // A refused close can name people and what to do: long enough to read.
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Could not update the period", { duration: 20000 }),
  });

  // D4 step 4: the rows a refused carry would have inserted, waiting to be sent for approval
  const [needsApproval, setNeedsApproval] = useState<PayAdjustmentRow[] | null>(null);
  const [approvalSent, setApprovalSent] = useState(false);
  const carry = useMutation({
    mutationFn: async () => {
      const target = nextOpenMonth(month);
      const rows = drift.map((d) => ({
        month: target,
        origin_month: month,
        teacher_id: d.staffType === "teacher" ? d.id : null,
        assistant_id: d.staffType === "ta" ? d.id : null,
        amount_vnd: d.delta,
        reason: `Correction to ${dayjs(`${month}-01`).format("MMM YYYY")} found after close`,
      }));
      const { error } = await supabase.from("payroll_adjustments").insert(rows);
      if (error) {
        // D4 step 4: with approval switched on, carrying pay forward needs a
        // second administrator (HC060). Nothing was inserted; offer the request.
        if (isApprovalRequired(String((error as any).code ?? ""), (error as any).details)) {
          setNeedsApproval(rows);
          return null;
        }
        throw error;
      }
      return target;
    },
    onSuccess: (target) => {
      if (!target) return;
      toast.success(`Carried into ${dayjs(`${target}-01`).format("MMMM YYYY")}`);
      invalidate();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Could not carry the correction"),
  });

  const askApproval = useMutation({
    mutationFn: async () => {
      if (!needsApproval) return null;
      const r = await requestApproval("money", "carry_payroll_adjustments", payApprovalParams(needsApproval), null);
      if ("error" in r) throw new Error(approvalErrorText(r.error.code, r.error.detail));
      return r.data;
    },
    onSuccess: () => {
      setApprovalSent(true);
      toast.success("Sent for approval: the correction is carried when another administrator approves it.");
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Could not send it for approval"),
  });

  const earned = live.reduce((n, s) => n + s.totalEarned, 0);
  const label = dayjs(`${month}-01`).format("MMMM YYYY");
  // C11 (R14-FINANCE Minor 8): the current month (Hanoi), named where "this month" read as the month on screen; and whether
  // the month on screen has not ended yet (Close is still offered for it, said plainly; the close rule is unchanged).
  const currentMonth = monthKey();
  const currentLabel = dayjs(`${currentMonth}-01`).format("MMMM YYYY");
  const notEnded = month >= currentMonth;
  const correctionLabel = dayjs(`${nextOpenMonth(month)}-01`).format("MMMM YYYY");

  // The month's state, in words, and what each one allows. Unknown (the
  // period read failed, or failed again over an older answer) is never drawn
  // as Open: Close, Reopen and Carry all wait until it is known. The reads
  // themselves are unchanged; only what is offered depends on them.
  const periodState: "checking" | "unknown" | "open" | "closed" = periodRead
    ? (locked ? "closed" : "open")
    : periodFailed ? "unknown" : "checking";
  const isOpen = periodState === "open";
  const isClosed = periodState === "closed";
  // The drift (and the Carry that inserts it) needs BOTH what was paid and
  // what was already carried. Before this, a failed or loading payroll_lines
  // read was an empty list, so every person showed as moved by their whole
  // pay and Carry offered to pay it again.
  const driftReady = isClosed && liveReady && linesRead && carriedRead;
  const driftFailed = isClosed && (linesFailed || carriedFailed);
  const badge =
    periodState === "closed" ? { tone: "neutral" as const, icon: Lock, word: "Closed" }
    : periodState === "open" ? { tone: "neutral" as const, icon: LockOpen, word: "Open" }
    : periodState === "unknown" ? { tone: "warn" as const, icon: CircleHelp, word: "Not known" }
    : { tone: "neutral" as const, icon: CircleHelp, word: "Checking" };
  const StateIcon = badge.icon;

  return (
    <div className="rounded-hec-lg border border-hec-line bg-hec-surface p-4 space-y-3" aria-label={`Month close for ${label}`} role="region">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StateIcon className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
          <span className="text-hec-small font-medium text-hec-ink">{label}</span>
          <StatusBadge tone={badge.tone} icon={badge.icon}>{badge.word}</StatusBadge>
          {isClosed && period?.locked_at && (
            <span className="text-hec-caption text-hec-ink-soft">
              closed {dayjs(period.locked_at).format("D MMM YYYY")}
            </span>
          )}
          {periodRead && period?.reopened_at && (
            <span className="text-hec-caption text-hec-ink-soft">
              · reopened {dayjs(period.reopened_at).format("D MMM YYYY")}
              {period.reopen_reason ? `: ${period.reopen_reason}` : ""}
            </span>
          )}
        </div>

        {isClosed && writable && (
          <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => setShowReopen((v) => !v)} disabled={act.isPending}>
            <LockOpen className="mr-2 h-4 w-4" aria-hidden="true" />
            Reopen
          </Button>
        )}
      </div>

      {periodState === "checking" && (
        <p className="text-hec-small text-hec-ink-soft" role="status">{PAYROLL_LOCK.periodChecking(label)}</p>
      )}

      {periodState === "unknown" && (
        <ErrorState
          title={`Could not check whether ${label} is closed`}
          body={PAYROLL_LOCK.periodUnknown(label)}
          onRetry={() => { void refetchPeriod(); }}
          retrying={periodFetching}
          retryLabel="Check again"
          retryingLabel="Checking…"
        />
      )}

      {/* A month outside the six (C3, QA-ENGINEERING-3): read as before, nothing offered, said why. */}
      {!writable && (isOpen || isClosed) && (
        <p className="max-w-prose text-hec-small text-hec-ink-soft" role="note">{PAYROLL_LOCK.readOnly(label, currentLabel)}</p>
      )}

      {/* What closing does is read BEFORE the button, and the button only
          opens the confirmation: the close itself runs on its confirm. */}
      {isOpen && writable && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-prose space-y-1">
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              Closing records <span className="whitespace-nowrap">{vnd(earned)}</span> against {live.filter((s) => s.totalEarned > 0).length}{" "}
              {live.filter((s) => s.totalEarned > 0).length === 1 ? "member" : "members"} of staff,
              books it to expenditures once, and stops these figures changing. Sessions and attendance stay editable.
            </p>
            {earned <= 0 && (
              <p className="text-hec-small font-medium text-hec-ink">{PAYROLL_LOCK.nothingEarned(label)}</p>
            )}
            {earned > 0 && notEnded && (
              <p className="text-hec-small font-medium text-hec-warn" data-payroll-not-ended-panel="">{PAYROLL_LOCK.notEndedPanel(label)}</p>
            )}
          </div>
          <Button
            size="sm"
            variant="outline"
            className="min-h-hec-target w-full shrink-0 sm:w-auto"
            onClick={() => { setCloseError(null); setConfirmClose(true); }}
            disabled={act.isPending || earned <= 0}
          >
            <Lock className="mr-2 h-4 w-4" aria-hidden="true" />
            {act.isPending ? "Closing…" : `Close ${label}…`}
          </Button>
        </div>
      )}

      {isOpen && writable && (
        <ClosePayrollMonthDialog
          open={confirmClose}
          onOpenChange={setConfirmClose}
          monthLabel={label}
          amountText={vnd(earned)}
          staffCount={live.filter((s) => s.totalEarned > 0).length}
          correctionMonthLabel={correctionLabel}
          notEnded={notEnded}
          stillScheduled={stillScheduled ? { lessons: stillScheduled.lessons, amountText: vnd(stillScheduled.amount) } : null}
          busy={act.isPending}
          error={closeError}
          onConfirm={() => {
            setCloseError(null);
            act.mutateAsync({ action: "close" })
              .then(() => setConfirmClose(false))
              .catch((e: unknown) => setCloseError(e instanceof Error ? e.message : "Could not update the period"));
          }}
        />
      )}

      {showReopen && isClosed && writable && (
        <div className="space-y-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3">
          <p className="flex items-start gap-2 text-hec-small font-semibold text-hec-ink">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
            Reopening rewrites the record of what was paid.
          </p>
          <p className="text-hec-small text-hec-ink-soft">
            If the month has already gone out, carry the difference into a later month instead — the button below
            does that. Reopen is for a month closed by mistake.
          </p>
          <div>
            <Label htmlFor={`reopen-${month}`} className="text-hec-small font-medium text-hec-ink">Reason (required)</Label>
            <Input
              id={`reopen-${month}`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={PAYROLL_LOCK.reopenExample}
            />
          </div>
          <Button
            size="sm"
            variant="destructive"
            className="min-h-hec-target"
            disabled={reason.trim().length < 3 || act.isPending}
            onClick={() => act.mutateAsync({ action: "reopen", reason: reason.trim() }).catch(() => {})}
          >
            Reopen {label}
          </Button>
        </div>
      )}

      {/* One sentence on what the comparison below is, read before it. */}
      {isClosed && (
        <p className="max-w-prose text-hec-small text-hec-ink-soft">{PAYROLL_LOCK.driftExplained(label)}</p>
      )}

      {driftFailed && (
        <ErrorState
          title={PAYROLL_LOCK.linesFailedTitle}
          body={PAYROLL_LOCK.linesFailed(label)}
          onRetry={() => {
            if (linesFailed) void refetchLines();
            if (carriedFailed) void refetchCarried();
          }}
          retrying={linesFetching || carriedFetching}
          retryLabel="Read it again"
          retryingLabel="Reading…"
        />
      )}

      {isClosed && !driftFailed && !driftReady && (
        <p className="text-hec-small text-hec-ink-soft" role="status">{PAYROLL_LOCK.linesChecking(label)}</p>
      )}

      {driftReady && drift.length > 0 && (
        <div className="space-y-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3">
          <p className="flex items-start gap-2 text-hec-small font-semibold text-hec-ink">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
            {drift.length} figure{drift.length === 1 ? " has" : "s have"} moved since this month was closed.
          </p>
          <div className="space-y-0.5">
            {drift.map((d) => (
              <p key={d.id} className="text-hec-small tabular-nums text-hec-ink">
                <span className="font-medium">{d.name}</span> — paid at the close <span className="whitespace-nowrap">{vnd(d.paid)}</span>, worked out today <span className="whitespace-nowrap">{vnd(d.totalEarned)}</span>
                {d.carriedOnly
                  ? " (no line and no lessons in this month; only a carried correction remains)"
                  : d.noLongerEarns ? " (no longer earns in this month)" : ""}
                {" "}(<span className="font-medium"><span className="whitespace-nowrap">{signed(d.delta)}</span></span>)
              </p>
            ))}
          </div>
          {/* C11 (R14-FINANCE Minor 8): it said "The difference is paid in ..." before anything was carried. */}
          <p className="text-hec-small text-hec-ink-soft">
            {PAYROLL_LOCK.keeps(label)}
            {writable ? ` ${PAYROLL_LOCK.carryTo(correctionLabel)}` : ""}
          </p>
          {!writable ? (
            // Read-only month (C3): the difference is shown, not carried from here. The note at the
            // top already says why; it is not said a second time (C5, R7 Minor 6).
            <p className="text-hec-small text-hec-ink-soft">{PAYROLL_LOCK.readOnlyCarry}</p>
          ) : needsApproval ? (
            <div className="space-y-2" role="status">
              <p className="text-hec-small text-hec-ink">
                Carrying pay forward needs a second administrator. Nothing was carried.
              </p>
              {approvalSent ? (
                <p className="text-hec-small text-hec-ink-soft">Sent. It is carried when another administrator approves it.</p>
              ) : (
                <Button size="sm" variant="outline" className="min-h-hec-target" disabled={askApproval.isPending} onClick={() => askApproval.mutateAsync().catch(() => {})}>
                  {askApproval.isPending ? "Sending…" : "Send for approval"}
                </Button>
              )}
            </div>
          ) : (
            <Button size="sm" variant="outline" className="min-h-hec-target" disabled={carry.isPending} onClick={() => carry.mutateAsync().catch(() => {})}>
              <ArrowRightLeft className="mr-2 h-4 w-4" aria-hidden="true" />
              {/* The month in full, as everywhere else on this screen (C7, R10 Minor 9; the button's label only, not the reason it writes). */}
              {carry.isPending ? "Carrying…" : `Carry into ${dayjs(`${nextOpenMonth(month)}-01`).format("MMMM YYYY")}`}
            </Button>
          )}
        </div>
      )}

      {isClosed && <PendingApprovalBadge />}

      {driftReady && drift.length === 0 && (
        <p className="text-hec-small text-hec-ink-soft">
          Nothing has moved since the close: what payroll works out today, shown below, matches what each person was paid.
        </p>
      )}
    </div>
  );
}
