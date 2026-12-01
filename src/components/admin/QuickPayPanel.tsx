import { useState, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { cashWarning, parseCash } from "@/lib/cashEntry";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getAvatarUrl } from "@/lib/avatars";
import { useLiveTuitionData } from "@/hooks/useLiveTuitionData";
import { useAuth } from "@/hooks/useAuth";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  Zap,
  CheckCircle2,
  CircleDollarSign,
  Loader2,
  Wallet,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useTuitionMonthConfirmation } from "./TuitionMonthConfirmation";
import { useOwingMonths } from "@/hooks/useOwingMonths";
import { earlierOwing, owingRowNote } from "@/lib/owingMonth";
import { labelForPayment, monthCharged } from "@/lib/invoiceStatus";
import { CHANGED_SINCE_LOADED } from "@/lib/recordedPaymentWrite";
import { DIFFERENT_PAYMENT_LABEL, paymentKeys, receiptDateToday, recordPayment, waitingDuplicateMessage, type PaymentAttempt } from "@/lib/recordPayment";
import { invalidateAdminHomeAfterPayment } from "@/lib/paymentRefresh";
import { formatVND } from "@/lib/money";
import { ErrorState, SkeletonRows } from "@/components/aurelia";
import { showSeal } from "@/components/fx/showSeal";
import { dayjs } from "@/lib/date";

interface QuickPayPanelProps {
  month: string;
}

/**
 * One child the last Record press did not confirm (display only):
 * "refused" record-payment answered no, nothing was recorded; "already" it was
 * refused as a duplicate, so an earlier try WAS recorded; "unknown" no answer,
 * so it may have been recorded (typing the same amount again reuses its key).
 */
interface RunOutcome {
  name: string;
  amount: number;
  kind: "refused" | "already" | "unknown";
  reason: string;
}
const OUTCOME_LEAD: Record<RunOutcome["kind"], string> = {
  refused: "Not recorded",
  already: "Already recorded by an earlier try, not again",
  unknown: "No answer, may have been recorded",
};

/**
 * QuickPay — one screen for the month's cash.
 *
 * Workflow:
 *   1. Select month (parent supplies it).
 *   2. See every student with outstanding > 0.
 *   3. Type the cash each family handed over. Nothing is pre-ticked or
 *      pre-filled: a child is recorded only once an amount is typed
 *      (src/lib/cashEntry.ts says why - the Nov 2026 tuition audit).
 *   4. Hit "Record N payments" — one batched mutation runs the set.
 */
export function QuickPayPanel({ month }: QuickPayPanelProps) {
  const tuitionMonth = useTuitionMonthConfirmation(month);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: tuitionData, isLoading, refetch, isError: tuitionFailed, isFetching: tuitionFetching } = useLiveTuitionData(month);

  const [search, setSearch] = useState("");
  const [date, setDate] = useState(() => receiptDateToday());
  const [method, setMethod] = useState("Cash");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  // What the last press of Record did, child by child, kept on screen until the
  // next one (C1): the toasts fade, this does not. Display only; collected beside
  // the handler's own lists, and nothing in the save reads it.
  const [lastRun, setLastRun] = useState<{
    month: string;
    at: Date;
    recorded: Array<{ name: string; amount: number }>;
    notRecorded: Array<RunOutcome>;
  } | null>(null);
  // One key per student per attempt, kept outside this panel (paymentKeys in
  // src/lib/recordPayment.ts, review R-N2): a second click, or a retry after
  // no reply - even after the panel was closed and opened again - records
  // nothing more.

  // Only rows that owe money this month
  const unpaid = useMemo(() => {
    if (!tuitionData) return [];
    return tuitionData
      .filter((i) => {
        const outstanding = Math.max(0, (i.finalPayable ?? 0) - (i.recorded_payment ?? 0));
        return outstanding > 0;
      })
      .filter((i) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (i.students as any)?.full_name?.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const an = (a.students as any)?.full_name || "";
        const bn = (b.students as any)?.full_name || "";
        return an.localeCompare(bn);
      });
  }, [tuitionData, search]);

  const getOutstanding = (item: any) =>
    Math.max(0, (item.finalPayable ?? 0) - (item.recorded_payment ?? 0));

  // A child who still owes an EARLIER month is marked on their row (pattern D:
  // cash for February typed into March). The list is one month, so the note
  // says to switch the month; nothing is moved here.
  const owingByChild = useOwingMonths(useMemo(() => unpaid.map((i) => i.student_id), [unpaid]));

  // Only what was typed: an empty row is 0 and is not recorded.
  const getEntryAmount = (item: any) => parseCash(amounts[item.student_id]);

  const selectedRows = unpaid.filter((i) => getEntryAmount(i) > 0);
  const totalToCollect = selectedRows.reduce((sum, i) => sum + getEntryAmount(i), 0);


  const clearAll = () => setAmounts({});

  const handleRecord = async () => {
    if (!tuitionMonth.confirmed) { toast.error("Confirm the tuition month before recording payments"); return; }
    if (selectedRows.length === 0) {
      toast.error("Type the cash received for at least one student");
      return;
    }
    setSaving(true);
    setCompletedIds(new Set());

    let successCount = 0;
    let failCount = 0;
    const savedIds = new Set<string>();
    const conflicts: string[] = [];
    const refusals: string[] = [];
    const waitingDuplicates: Array<{ attempt: PaymentAttempt; name: string }> = [];
    const recordedAfter = new Map<string, number>();
    // Display only (lastRun): who was recorded and who was not, with the reason.
    const runRecorded: Array<{ name: string; amount: number }> = [];
    const runNotRecorded: Array<RunOutcome> = [];

    try {
      for (const item of selectedRows) {
        const enteredAmount = getEntryAmount(item);
        if (enteredAmount <= 0) continue;

        const alreadyPaid = (item as any).recorded_payment ?? 0;
        const invoiceId = String((item as any).id ?? "");
        const isPersistedInvoice = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(invoiceId);
        const name = (item.students as any)?.full_name || "a student";

        const attempt = { studentId: item.student_id, month, kind: "payment" as const, amount: enteredAmount };
        const waiting = paymentKeys.pending(attempt);  // an earlier try of exactly this got no answer (review N-2)
        try {
          // record-payment (D5 G-1): payment row, both ledger legs and the
          // bill together, against the figure this screen showed. It writes
          // the audit row and creates a missing bill through calculate-tuition.
          const saved = await recordPayment(supabase, {
            studentId: item.student_id,
            month,
            kind: "payment",
            amount: enteredAmount,
            method,
            occurredAt: date,
            memo: "Quick Pay",
            idempotencyKey: paymentKeys.keyFor(attempt),
            ...(isPersistedInvoice ? { expectedRecorded: alreadyPaid } : {}),
          });
          paymentKeys.settle(attempt, saved);
          if (!saved.ok) {
            if (saved.conflict) conflicts.push(name);
            else if (saved.duplicate && waiting) waitingDuplicates.push({ attempt, name });
            else refusals.push(`${name}: ${saved.message}`);
            // Three different outcomes, never one "not recorded": a refusal (nothing
            // recorded), a duplicate (an earlier try WAS recorded), no answer (unknown).
            runNotRecorded.push({
              name,
              amount: enteredAmount,
              kind: saved.duplicate ? "already" : saved.answered ? "refused" : "unknown",
              reason: saved.conflict
                ? CHANGED_SINCE_LOADED
                : saved.duplicate && waiting
                  ? waitingDuplicateMessage(attempt, name)
                  : saved.message,
            });
            failCount++;
            continue;
          }
          recordedAfter.set(item.student_id, saved.data!.recordedAfter);
          runRecorded.push({ name, amount: enteredAmount });

          successCount++;
          savedIds.add(item.student_id);
          setCompletedIds((prev) => new Set(prev).add(item.student_id));
        } catch (err) {
          console.error(`QuickPay failed for ${(item.students as any)?.full_name}:`, err);
          // An error with no answer to read: whether it was recorded is not known.
          runNotRecorded.push({ name, amount: enteredAmount, kind: "unknown", reason: (err as Error)?.message || "It did not work." });
          failCount++;
        }
      }

      // Optimistic patch + refresh
      queryClient.setQueryData(["admin-tuition-live", month], (old: any[] | undefined) => {
        if (!old) return old;
        return old.map((row) => {
          if (!savedIds.has(row.student_id)) return row; // only what was really saved
          // What the function says the bill now records.
          const newRecorded = recordedAfter.get(row.student_id);
          if (newRecorded === undefined) return row;
          const fp = row.finalPayable ?? 0;
          const debt = Math.max(0, fp - newRecorded);
          const credit = Math.max(0, newRecorded - fp);
          const status = labelForPayment(row.status, newRecorded, fp, monthCharged(row)) ?? row.status;
          return {
            ...row,
            recorded_payment: newRecorded,
            balance: debt > 0 ? debt : -credit,
            carry_out_debt: debt,
            carry_out_credit: credit,
            status,
          };
        });
      });
      queryClient.invalidateQueries({ queryKey: ["admin-tuition-live", month] });
      queryClient.invalidateQueries({ queryKey: ["finance-summary"] });
      // The admin home's balances and the Finance overview too (C5, R8-ADMIN H7).
      invalidateAdminHomeAfterPayment(queryClient);

      if (failCount === 0) {
        toast.success(`Recorded ${successCount} payment${successCount === 1 ? "" : "s"} totalling ${formatVND(totalToCollect)}`);
        showSeal("Recorded");
      } else {
        toast.warning(`${successCount} succeeded, ${failCount} failed`);
      }
      if (conflicts.length > 0) {
        // conflict: those bills changed since the list was loaded; nothing was written to them
        toast.error(`${conflicts.join(", ")}: ${CHANGED_SINCE_LOADED}`);
      }
      // Each refusal in the function's own words: nothing was recorded for them.
      for (const r of refusals) toast.error(r);
      // Identical to an earlier try that got no answer and was in fact recorded (review N-2):
      // say so plainly, and let the admin deliberately record genuinely different ones.
      for (const w of waitingDuplicates) {
        toast.error(waitingDuplicateMessage(w.attempt, w.name), {
          duration: 30_000,
          action: { label: DIFFERENT_PAYMENT_LABEL, onClick: () => paymentKeys.forget(w.attempt) },
        });
      }

      setLastRun({ month, at: new Date(), recorded: runRecorded, notRecorded: runNotRecorded });
      setAmounts({});
      tuitionMonth.reset();
      // Soft reset: leave checkmarks visible briefly so admin sees what landed
      setTimeout(() => {
        setCompletedIds(new Set());
        refetch();
      }, 1200);
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-6">
          <SkeletonRows rows={5} figure label="Loading this month's bills from calculate-tuition" />
        </CardContent>
      </Card>
    );
  }

  // The last press of Record, child by child: recorded only once record-payment said
  // yes; otherwise refused, already recorded by an earlier try, or no answer (unknown),
  // each with its reason. Typing the same amount again for a "no answer" child reuses
  // that entry's key, so it can be recorded at most once.
  const lastRunPanel = lastRun && lastRun.month === month && (lastRun.recorded.length > 0 || lastRun.notRecorded.length > 0) ? (
    <div
      role={lastRun.notRecorded.length > 0 ? "alert" : "status"}
      className={cn(
        "space-y-2 rounded-hec-md border p-3 text-left text-hec-small",
        lastRun.notRecorded.some((r) => r.kind === "refused")
          ? "border-hec-danger/30 bg-hec-danger-tint"
          : lastRun.notRecorded.length > 0
            ? "border-hec-warn/30 bg-hec-warn-tint"
            : "border-hec-line bg-hec-sunken",
      )}
    >
      <p className="font-medium text-hec-ink">
        Last save at <span className="tabular-nums">{dayjs(lastRun.at).tz().format("HH:mm")}</span>:{" "}
        {/* Each outcome counted under its own word (R5 m11): "already recorded by an
            earlier try" IS money recorded, so it is never counted as not confirmed. */}
        {[
          `${lastRun.recorded.length} recorded`,
          ...(["already", "refused", "unknown"] as const)
            .map((kind) => [kind, lastRun.notRecorded.filter((r) => r.kind === kind).length] as const)
            .filter(([, n]) => n > 0)
            .map(([kind, n]) =>
              kind === "already"
                ? `${n} already recorded by an earlier try`
                : kind === "refused"
                  ? `${n} not recorded`
                  : `${n} with no answer`,
            ),
        ].join(", ")}
      </p>
      {lastRun.recorded.length > 0 && (
        <ul className="space-y-0.5 text-hec-ink-soft">
          {lastRun.recorded.map((r, i) => (
            <li key={`ok-${i}`} className="flex flex-wrap items-baseline gap-x-2">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 self-center text-hec-leaf" aria-hidden="true" />
              <span className="min-w-0 break-words">Recorded: {r.name}</span>
              <span className="whitespace-nowrap tabular-nums text-hec-ink">{formatVND(r.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      {lastRun.notRecorded.length > 0 && (
        <ul className="space-y-1">
          {lastRun.notRecorded.map((r, i) => (
            <li key={`no-${i}`} className="break-words">
              <span className={cn("font-medium", r.kind === "refused" ? "text-hec-danger" : "text-hec-warn")}>
                {OUTCOME_LEAD[r.kind]}: {r.name}
              </span>{" "}
              <span className="whitespace-nowrap tabular-nums text-hec-ink">{formatVND(r.amount)}</span>
              <span className="block text-hec-ink-soft">{r.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;

  // A failed read is not "all caught up": without it nobody's debt is known.
  if (tuitionFailed && !tuitionData) {
    return (
      <ErrorState
        title="This month's bills could not be loaded"
        body="Nothing was recorded. Quick Pay needs the bills to know who still owes."
        onRetry={() => { void refetch(); }}
        retrying={tuitionFetching}
      />
    );
  }

  if (unpaid.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <CheckCircle2 className="h-12 w-12 mx-auto text-hec-leaf mb-3" />
          <p className="text-hec-h3 font-semibold text-hec-ink">All caught up</p>
          <p className="text-hec-small text-hec-ink-soft mt-1">
            No outstanding tuition for this month.
          </p>
          {lastRunPanel && <div className="mx-auto mt-6 max-w-prose">{lastRunPanel}</div>}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-hec-line">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-hec-brass" />
              Quick Pay
            </CardTitle>
            <CardDescription>
              Type the cash each family handed over. Rows left empty are not recorded.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 text-hec-small">
            <Wallet className="h-4 w-4 text-hec-ink-soft" />
            <span className="text-hec-ink-soft">Typed:</span>
            <span className="whitespace-nowrap font-sans font-semibold text-hec-body text-hec-ink tabular-nums">
              {formatVND(totalToCollect)}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4 sm:pt-6">
        {/* A re-read failed after an earlier one worked: the rows are the earlier answer (C1). */}
        {tuitionFailed && tuitionData && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small">
            <span className="min-w-0 text-hec-ink">
              The latest read of this month's bills failed: the rows below are from the read before, so a payment
              recorded since may be missing from them.
            </span>
            <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => { void refetch(); }} disabled={tuitionFetching}>
              {tuitionFetching ? "Reading again…" : "Retry"}
            </Button>
          </div>
        )}
        {lastRunPanel}
        {tuitionMonth.field}
        {/* Top controls */}
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="min-w-0 space-y-2">
            <Label htmlFor="quickpay-date" className="text-hec-small font-medium text-hec-ink">Payment date</Label>
            <Input
              id="quickpay-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className=""
            />
          </div>
          <div className="min-w-0 space-y-2">
            <Label className="text-hec-small font-medium text-hec-ink" htmlFor="quickpay-method">Method</Label>
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger id="quickpay-method" className="">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Cash">Cash</SelectItem>
                <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                <SelectItem value="Card">Card</SelectItem>
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 min-[400px]:col-span-2 space-y-2">
            <Label htmlFor="quickpay-search" className="text-hec-small font-medium text-hec-ink">Search</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-hec-ink-faint" aria-hidden="true" />
              <Input
                id="quickpay-search"
                type="search"
                placeholder="Filter by student name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </div>

        {/* Selection toolbar */}
        <div className="flex items-center justify-between gap-3 flex-wrap text-hec-small">
          <div className="flex items-center gap-3 text-hec-ink-soft">
            <span>
              <span className="font-semibold text-hec-ink tabular-nums">{selectedRows.length}</span> of{" "}
              {unpaid.length} with an amount
            </span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">
              Outstanding total:{" "}
              <span className="whitespace-nowrap font-semibold text-hec-ink tabular-nums">
                {formatVND(unpaid.reduce((s, i) => s + getOutstanding(i), 0))}
              </span>
            </span>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={clearAll} disabled={selectedRows.length === 0}>
              Clear amounts
            </Button>
          </div>
        </div>

        {/* List */}
        <div className="rounded-hec-lg border border-hec-line bg-hec-surface divide-y divide-hec-line max-h-[55vh] overflow-y-auto">
          {unpaid.map((item) => {
            const outstanding = getOutstanding(item);
            const entryAmount = getEntryAmount(item);
            const isSkipped = entryAmount <= 0;
            const isDone = completedIds.has(item.student_id);
            const isPartial = entryAmount > 0 && entryAmount < outstanding;
            const warning = cashWarning(entryAmount, outstanding);
            const studentName = (item.students as any)?.full_name || "Unknown";
            const earlier = earlierOwing(owingByChild.get(item.student_id), month);
            return (
              <div
                key={item.student_id}
                className={cn(
                  "flex flex-wrap items-center gap-3 px-4 py-3 transition-colors duration-hec-1 ease-hec",
                  isDone && "bg-hec-leaf-tint"
                )}
              >
                <Avatar className="h-11 w-11 shrink-0">
                  <AvatarImage src={getAvatarUrl((item.students as any)?.avatar_url) || undefined} />
                  <AvatarFallback className="bg-hec-sunken text-hec-caption text-hec-ink-soft">
                    {studentName.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 basis-40">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 whitespace-normal break-words hyphens-none text-balance text-hec-body font-medium text-hec-ink">{studentName}</p>
                    {isDone && (
                      <Badge className="shrink-0 border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf">
                        <CheckCircle2 className="h-3 w-3 mr-0.5" />
                        Recorded
                      </Badge>
                    )}
                    {isPartial && !isDone && (
                      <Badge variant="outline" className="shrink-0 border-hec-warn/30 bg-hec-warn-tint text-hec-warn">
                        Partial
                      </Badge>
                    )}
                  </div>
                  <p className="text-hec-small text-hec-ink-soft">
                    Outstanding:{" "}
                    <span className="whitespace-nowrap font-semibold text-hec-ink tabular-nums">
                      {formatVND(outstanding)}
                    </span>
                  </p>
                  {warning && !isDone && (
                    <p className="text-hec-caption text-hec-warn" role="status">{warning}</p>
                  )}
                  {earlier && !isDone && (
                    <p className="text-hec-caption text-hec-warn" role="status" data-owing-month={earlier.month}>{owingRowNote(earlier)}</p>
                  )}
                </div>
                <div className="ml-auto shrink-0 flex items-center gap-2">
                  <Input
                    type="text"
                    inputMode="numeric"
                    placeholder="Cash received"
                    value={amounts[item.student_id] ?? ""}
                    onChange={(e) =>
                      setAmounts((prev) => ({ ...prev, [item.student_id]: e.target.value }))
                    }
                    className={cn("w-36 text-right tabular-nums", isSkipped && "placeholder:text-hec-ink-faint")}
                    disabled={isDone || saving}
                    aria-label={`Cash received from ${studentName}`}
                  />
                  <span className="text-hec-caption text-hec-ink-soft hidden sm:inline">₫</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Submit */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-3 border-t-2 border-hec-ink">
          <div className="text-hec-small">
            <div className="text-hec-ink-soft">Will record</div>
            <div className="whitespace-nowrap font-sans text-hec-h1 font-semibold text-hec-ink tabular-nums">
              {formatVND(totalToCollect)}
            </div>
          </div>
          <Button
            onClick={handleRecord}
            disabled={saving || selectedRows.length === 0 || totalToCollect === 0}
            className="w-full sm:w-auto px-6 gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                Recording {selectedRows.length}…
              </>
            ) : (
              <>
                <CircleDollarSign className="h-4 w-4" aria-hidden="true" />
                Record {selectedRows.length} payment{selectedRows.length === 1 ? "" : "s"}
                {totalToCollect > 0 ? `, ${formatVND(totalToCollect)}` : ""}
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
