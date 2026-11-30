import { useState, useEffect, useMemo, useCallback } from "react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import {
  Users, Check, Loader2, Wallet, ChevronRight, ChevronLeft,
  CheckCircle2, XCircle, ArrowRight, CircleHelp,
} from "lucide-react";
import { TextLink } from "@/components/aurelia";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatVND } from "@/lib/money";
import { dayjs, monthKey } from "@/lib/date";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { showSeal } from "@/components/fx/showSeal";

interface BatchFamilyPaymentModalProps {
  open: boolean;
  onClose: () => void;
}

interface Family {
  id: string;
  name: string;
  studentCount: number;
}

interface FamilyDebtInfo {
  familyId: string;
  familyName: string;
  totalDebt: number;
  siblings: { id: string; name: string; debt: number }[];
  loaded: boolean;
  error?: string;
}

interface FamilyPaymentEntry {
  familyId: string;
  amount: number;
  settled: boolean;
}

type Step = "select" | "configure" | "processing" | "results";
import { useTuitionMonthConfirmation } from "./TuitionMonthConfirmation";
import { useOwingBills } from "@/hooks/useOwingMonths";
import { earlierOwing, familyOldestOwingMonth, owingRowNote, type FamilyOwingMonth } from "@/lib/owingMonth";

import {
  FAMILY_PAYMENT_HOLD,
  FAMILY_PAYMENT_OUTCOME,
  FAMILY_PAYMENT_RETRY,
  afterLookup,
  afterResend,
  functionErrorBody,
  holdFamily,
  holdsAfter,
  isHeld,
  newRetryKey,
  readFamilyPaymentError,
  readGuard,
  recordedHref,
  releaseFamily,
  releaseMonth,
  retryKeyLookup,
  sessionGuardStorage,
  statusOfFunctionError,
  writeGuard,
  type FamilyPaymentOutcome,
} from "@/lib/familyPaymentGuard";

/** One family's payment as it was sent, its retry key included (A35). */
type SentPayment = Record<string, unknown> & { idempotencyKey: string; familyId: string; amount: number };

interface ProcessingResult {
  familyId: string;
  familyName: string;
  success: boolean;
  /**
   * What the press came to, in words (C2, R5 Major 5; C3 one reading for both
   * family dialogs, src/lib/familyPaymentGuard.ts): recorded (the function
   * answered yes), refused (a refusal that provably wrote nothing), already
   * (it answered that this payment was already recorded), or unknown (no
   * answer, or an answer that does not prove nothing was written: it may have
   * been recorded; Retry sends it again with its key, A35). Display only.
   */
  outcome: FamilyPaymentOutcome;
  amount: number;
  allocationsCount: number;
  error?: string;
  /** Recorded by a Retry that found it already in (A35): it went in once. */
  repeat?: boolean;
}

export function BatchFamilyPaymentModal({ open, onClose }: BatchFamilyPaymentModalProps) {
  const [step, setStep] = useState<Step>("select");
  const [families, setFamilies] = useState<Family[]>([]);
  const [selectedFamilyIds, setSelectedFamilyIds] = useState<Set<string>>(new Set());
  const [familyDebts, setFamilyDebts] = useState<Map<string, FamilyDebtInfo>>(new Map());
  const [loadingFamilies, setLoadingFamilies] = useState(false);
  const [loadingDebts, setLoadingDebts] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [results, setResults] = useState<ProcessingResult[]>([]);
  // The month the last run was sent for (the results' links open it).
  const [resultsMonth, setResultsMonth] = useState(() => monthKey());
  // Families whose last press (here or in Record a family payment) got no clear
  // answer, by family and month: the shared guard (src/lib/familyPaymentGuard.ts, C3).
  // Kept for the browser tab and read again each time the dialog opens: such a family
  // cannot be sent again until the admin has opened Finance > Recorded for that month
  // from a dialog's link. A `disabled`, never a change to what is sent. Display state only.
  const [unconfirmed, setUnconfirmedState] = useState<Set<string>>(() => readGuard(sessionGuardStorage()));
  const setUnconfirmed = (update: (prev: Set<string>) => Set<string>) =>
    setUnconfirmedState((prev) => {
      const next = update(prev);
      writeGuard(sessionGuardStorage(), next);
      return next;
    });
  // Recorded lists every bill of the month, so opening it counts as having looked
  // for every no-answer family of that month at once.
  const lookedAt = (month: string) => setUnconfirmed((prev) => releaseMonth(prev, month));
  // The payments of the last run that got no clear answer, as they were sent (keys
  // included), by family, while this dialog stays open: Retry sends exactly these
  // again (A35). Memory only: a memo holds the family's name.
  const [unclearSent, setUnclearSent] = useState<Map<string, SentPayment>>(new Map());
  const [retrying, setRetrying] = useState(false);
  // What the last Retry could not do, in words (display only).
  const [retryNote, setRetryNote] = useState<string | null>(null);

  // The one call to smart-family-payment: each payment, its Retry and the key lookup. The
  // function's own sentence, not "non-2xx status code"; the HTTP status and the answer's
  // body (its key flags) ride along for the readings below (display only).
  const sendSmartFamilyPayment = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("smart-family-payment", { body });
    if (error) throw Object.assign(new Error(await functionErrorMessage(error)), { status: statusOfFunctionError(error), body: await functionErrorBody(error) });
    return data;
  };

  const [sharedSettings, setSharedSettings] = useState({
    method: "Bank Transfer",
    occurredAt: new Date().toISOString().slice(0, 10),
    memo: "",
    month: monthKey(),
  });

  // Per-family amount overrides (familyId -> amount string)
  const tuitionMonth = useTuitionMonthConfirmation(sharedSettings.month, open);
  const [familyAmounts, setFamilyAmounts] = useState<Map<string, string>>(new Map());

  const queryClient = useQueryClient();

  // Load families on open
  useEffect(() => {
    if (open) {
      loadFamilies();
      // Record a family payment may have held a family since this dialog last read the holds.
      setUnconfirmedState(readGuard(sessionGuardStorage()));
      setStep("select");
      setSelectedFamilyIds(new Set());
      setFamilyDebts(new Map());
      setFamilyAmounts(new Map());
      setResults([]);
      setUnclearSent(new Map());
      setRetryNote(null);
    }
  }, [open]);

  const loadFamilies = async () => {
    setLoadingFamilies(true);
    try {
      const { data: studentsData } = await supabase
        .from("students")
        .select("family_id, families(id, name)")
        .eq("is_active", true)
        .not("family_id", "is", null);

      if (studentsData) {
        const familyCounts = new Map<string, { count: number; name: string }>();
        studentsData.forEach((s: any) => {
          if (s.family_id && s.families) {
            const existing = familyCounts.get(s.family_id);
            if (existing) existing.count++;
            else familyCounts.set(s.family_id, { count: 1, name: s.families.name });
          }
        });

        const eligible: Family[] = [];
        familyCounts.forEach((value, key) => {
          if (value.count >= 2) {
            eligible.push({ id: key, name: value.name, studentCount: value.count });
          }
        });

        setFamilies(eligible.sort((a, b) => a.name.localeCompare(b.name)));
      }
    } finally {
      setLoadingFamilies(false);
    }
  };

  const toggleFamily = (familyId: string) => {
    setSelectedFamilyIds(prev => {
      const next = new Set(prev);
      if (next.has(familyId)) next.delete(familyId);
      else next.add(familyId);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedFamilyIds(new Set(families.map(f => f.id)));
  };

  const deselectAll = () => {
    setSelectedFamilyIds(new Set());
  };

  // Load debts for selected families when moving to configure step
  const loadDebtsForSelected = useCallback(async () => {
    setLoadingDebts(true);
    const newDebts = new Map<string, FamilyDebtInfo>();
    const newAmounts = new Map<string, string>();

    const promises = Array.from(selectedFamilyIds).map(async (familyId) => {
      const family = families.find(f => f.id === familyId);
      if (!family) return;

      try {
        // Get students
        const { data: students } = await supabase
          .from("students")
          .select("id, full_name")
          .eq("family_id", familyId)
          .eq("is_active", true)
          .order("full_name");

        if (!students || students.length === 0) {
          newDebts.set(familyId, {
            familyId, familyName: family.name, totalDebt: 0,
            siblings: [], loaded: true,
          });
          return;
        }

        // Parallel fetch balances
        const balances = await Promise.all(
          students.map(async (s) => {
            try {
              const { data } = await supabase.functions.invoke("calculate-tuition", {
                body: { studentId: s.id, month: sharedSettings.month },
              });
              return {
                id: s.id,
                name: s.full_name,
                debt: data?.carry?.carryOutDebt ?? 0,
              };
            } catch {
              return { id: s.id, name: s.full_name, debt: 0 };
            }
          })
        );

        balances.sort((a, b) => b.debt - a.debt);
        const totalDebt = balances.reduce((sum, b) => sum + b.debt, 0);

        newDebts.set(familyId, {
          familyId, familyName: family.name, totalDebt,
          siblings: balances, loaded: true,
        });

        // Default amount = total debt
        newAmounts.set(familyId, totalDebt > 0 ? totalDebt.toString() : "0");
      } catch (e: any) {
        newDebts.set(familyId, {
          familyId, familyName: family.name, totalDebt: 0,
          siblings: [], loaded: true, error: e.message,
        });
      }
    });

    await Promise.all(promises);
    setFamilyDebts(newDebts);
    setFamilyAmounts(newAmounts);
    setLoadingDebts(false);
  }, [selectedFamilyIds, families, sharedSettings.month]);

  const goToConfigure = async () => {
    setStep("configure");
    await loadDebtsForSelected();
  };

  // Computed totals
  const selectedFamiliesWithDebt = useMemo(() => {
    return Array.from(selectedFamilyIds)
      .map(id => familyDebts.get(id))
      .filter((d): d is FamilyDebtInfo => !!d && d.loaded);
  }, [selectedFamilyIds, familyDebts]);

  // A family that still owes an EARLIER month is marked on its row (pattern D).
  // One month is recorded for every family here, so the note says to switch.
  const { data: owingBills } = useOwingBills(
    useMemo(() => selectedFamiliesWithDebt.flatMap(f => f.siblings.map(s => s.id)), [selectedFamiliesWithDebt]),
    open && step === "configure",
  );
  const earlierFor = (family: FamilyDebtInfo): FamilyOwingMonth | null => {
    if (!owingBills) return null;
    const bills = Object.fromEntries(family.siblings.map(s => [s.id, owingBills[s.id] ?? []]));
    return earlierOwing(familyOldestOwingMonth(bills), sharedSettings.month);
  };

  const grandTotalDebt = useMemo(() =>
    selectedFamiliesWithDebt.reduce((sum, f) => sum + f.totalDebt, 0),
    [selectedFamiliesWithDebt]
  );

  const grandTotalPayment = useMemo(() =>
    selectedFamiliesWithDebt.reduce((sum, f) => {
      const amt = parseInt(familyAmounts.get(f.familyId) || "0") || 0;
      return sum + amt;
    }, 0),
    [selectedFamiliesWithDebt, familyAmounts]
  );

  const settleAllFamilies = () => {
    const newAmounts = new Map(familyAmounts);
    for (const f of selectedFamiliesWithDebt) {
      newAmounts.set(f.familyId, f.totalDebt.toString());
    }
    setFamilyAmounts(newAmounts);
  };

  // Process all payments
  const processAllPayments = async () => {
    if (!tuitionMonth.confirmed) { toast.error("Confirm the tuition month before recording payments"); return; }
    setProcessing(true);
    setStep("processing");
    setProcessingProgress(0);

    const toProcess = selectedFamiliesWithDebt.filter(f => {
      const amt = parseInt(familyAmounts.get(f.familyId) || "0") || 0;
      return amt > 0;
    });

    const newResults: ProcessingResult[] = [];
    const newUnclear = new Map<string, SentPayment>();
    setRetryNote(null);
    let completed = 0;

    for (const family of toProcess) {
      const amount = parseInt(familyAmounts.get(family.familyId) || "0") || 0;
      let sent: SentPayment | null = null;

      try {
        const body = {
          familyId: family.familyId,
          amount,
          method: sharedSettings.method,
          occurredAt: new Date(sharedSettings.occurredAt).toISOString(),
          memo: sharedSettings.memo || `Batch payment – ${family.familyName}`,
          month: sharedSettings.month,
          // Only when the extra-credit line was shown (OVERPAYMENT).
          leftoverHandling: amount > family.totalDebt ? "credit_next_bill" : undefined,
          // One key per family's payment (A35): the function records it as the payment's
          // id, so this payment sent again (Retry) is never a second one.
          idempotencyKey: newRetryKey(),
        };
        sent = body;
        const data = await sendSmartFamilyPayment(body);

        newResults.push({
          familyId: family.familyId,
          familyName: family.familyName,
          success: true,
          outcome: "recorded",
          amount,
          allocationsCount: data?.allocations?.length || 0,
        });
      } catch (e: any) {
        const message: string = e?.message || "No answer from the server";
        const status: number | null = typeof e?.status === "number" ? e.status : null;
        // The one reading both family dialogs make (C3, QA-ENGINEERING-3): refused
        // only for a refusal that provably wrote nothing. A deploy from before the
        // retry key also answers 400 when its own database call failed in transport,
        // possibly after the payment committed; that answer is "unknown" (it may have
        // been recorded).
        const outcome = readFamilyPaymentError({ status, message });
        newResults.push({
          familyId: family.familyId,
          familyName: family.familyName,
          success: false,
          outcome,
          amount,
          allocationsCount: 0,
          error: message,
        });
        // No clear answer: kept, with its key, for Retry while this dialog is open.
        if (outcome === "unknown" && sent) newUnclear.set(family.familyId, sent);
      }

      completed++;
      setProcessingProgress(Math.round((completed / toProcess.length) * 100));
    }

    setUnclearSent(newUnclear);
    setResults(newResults);
    setResultsMonth(sharedSettings.month);
    // Every press with no clear answer (or "already recorded") waits for the admin to
    // look before it can be sent again, from here or from Record a family payment.
    const toHold = newResults.filter((r) => holdsAfter(r.outcome));
    if (toHold.length > 0) {
      setUnconfirmed((prev) =>
        toHold.reduce((acc, r) => holdFamily(acc, r.familyId, sharedSettings.month), new Set(prev)),
      );
    }
    setProcessing(false);
    setStep("results");
    // every family's payment was recorded (the function answered yes for each)
    if (newResults.length > 0 && newResults.every(r => r.success)) showSeal("Recorded");

    // Invalidate queries
    queryClient.invalidateQueries({ queryKey: ["admin-tuition"] });
    queryClient.invalidateQueries({ queryKey: ["admin-tuition-live"] });
    queryClient.invalidateQueries({ queryKey: ["payments"] });
    queryClient.invalidateQueries({ queryKey: ["family-payment-activity"] });
  };

  /**
   * Retry (A35): every payment of the last run with no clear answer, sent again exactly as
   * it was, each with its own key. First one lookup: only a function that says it records a
   * key once gets the payments again (an older deploy refuses the lookup and records
   * nothing). A family's hold is lifted only when its answer settles the first press:
   * recorded, or recorded and deleted since. Anything else keeps the hold and the key.
   */
  const retryUnclear = async () => {
    const pending = results.filter((r) => r.outcome === "unknown" && unclearSent.has(r.familyId));
    if (pending.length === 0 || retrying || processing) return;
    const month = resultsMonth;
    const label = dayjs(`${month}-01`).format("MMMM YYYY");
    setRetrying(true);
    setRetryNote(null);
    try {
      const firstKey = unclearSent.get(pending[0].familyId)!.idempotencyKey;
      let lookup: unknown = null;
      try {
        lookup = await sendSmartFamilyPayment(retryKeyLookup(firstKey));
      } catch (e: any) {
        lookup = e?.body ?? null;
      }
      // "deleted" still says the function keys payments; that family's own send answers it.
      if (afterLookup(lookup, firstKey) === "not-confirmed") {
        setRetryNote(FAMILY_PAYMENT_RETRY.notConfirmed(label));
        return;
      }
      const updates = new Map<string, Partial<ProcessingResult>>();
      const settled: string[] = [];
      for (const r of pending) {
        const sent = unclearSent.get(r.familyId)!;
        try {
          const data = await sendSmartFamilyPayment(sent);
          if (afterResend({ data }, sent.idempotencyKey) === "recorded") {
            updates.set(r.familyId, { success: true, outcome: "recorded", allocationsCount: data?.allocations?.length || 0, error: undefined, repeat: data?.repeat === true });
            settled.push(r.familyId);
          } else {
            updates.set(r.familyId, { error: FAMILY_PAYMENT_RETRY.stillUnclear(label) });
          }
        } catch (e: any) {
          const message: string = e?.message || "No answer from the server";
          if (afterResend({ errorBody: e?.body }, sent.idempotencyKey) === "deleted") {
            // Recorded under this key and deleted since: nothing outstanding; a new press is a new payment.
            updates.set(r.familyId, { outcome: "refused", error: message });
            settled.push(r.familyId);
          } else {
            updates.set(r.familyId, { error: `${FAMILY_PAYMENT_RETRY.stillUnclear(label)} (${message})` });
          }
        }
      }
      setResults((prev) => prev.map((r) => (updates.has(r.familyId) ? { ...r, ...updates.get(r.familyId) } : r)));
      if (settled.length > 0) {
        setUnconfirmed((prev) => settled.reduce((acc, id) => releaseFamily(acc, id, month), new Set(prev)));
        setUnclearSent((prev) => {
          const next = new Map(prev);
          settled.forEach((id) => next.delete(id));
          return next;
        });
        queryClient.invalidateQueries({ queryKey: ["admin-tuition"] });
        queryClient.invalidateQueries({ queryKey: ["admin-tuition-live"] });
        queryClient.invalidateQueries({ queryKey: ["payments"] });
        queryClient.invalidateQueries({ queryKey: ["family-payment-activity"] });
      }
    } finally {
      setRetrying(false);
    }
  };

  const handleClose = () => {
    if (processing || retrying) return; // prevent close during processing
    onClose();
  };

  const successCount = results.filter(r => r.success).length;
  const refusedCount = results.filter(r => r.outcome === "refused").length;
  const noAnswerCount = results.filter(r => r.outcome === "unknown").length;
  // "Already recorded": the function says this payment is in the books and nothing more was recorded.
  const alreadyCount = results.filter(r => r.outcome === "already").length;
  // No-answer payments still in memory with their keys: Retry can send them (A35).
  const retryableCount = results.filter(r => r.outcome === "unknown" && unclearSent.has(r.familyId)).length;
  const totalProcessed = results.reduce((s, r) => s + (r.success ? r.amount : 0), 0);
  const resultsMonthLabel = dayjs(`${resultsMonth}-01`).format("MMMM YYYY");

  // Selected families that cannot be sent again until the admin has looked at Recorded
  // (an earlier press for this month got no answer). Record stays off while any is to be sent.
  const waitingToBeChecked = selectedFamiliesWithDebt.filter(
    (f) => isHeld(unconfirmed, f.familyId, sharedSettings.month)
      && (parseInt(familyAmounts.get(f.familyId) || "0") || 0) > 0,
  );
  const monthLabel = dayjs(`${sharedSettings.month}-01`).format("MMMM YYYY");
  // Opens Finance > Recorded for the month and counts as having looked (for every
  // no-answer family of that month); the dialog closes so the list is visible.
  const checkRecorded = (month: string) => {
    lookedAt(month);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={() => { if (!processing) handleClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col grid-cols-[minmax(0,1fr)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Batch Family Payment
          </DialogTitle>
          <DialogDescription>
            {step === "select" && "Select families to process payments for"}
            {step === "configure" && "Review debts and configure payment amounts"}
            {step === "processing" && "Processing payments..."}
            {step === "results" && "Payment results"}
          </DialogDescription>
        </DialogHeader>

        {/* Step indicators */}
        <div className="flex flex-wrap items-center gap-2 text-hec-caption text-hec-ink-soft">
          {["select", "configure", "processing", "results"].map((s, i) => (
            <div key={s} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3" />}
              <span className={(step === s ? "font-semibold text-hec-ink" : "")} aria-current={step === s ? "step" : undefined}>
                {s === "select" ? "Select" : s === "configure" ? "Configure" : s === "processing" ? "Process" : "Results"}
              </span>
            </div>
          ))}
        </div>

        <Separator />

        <ScrollArea className="flex-1 pr-4" style={{ minHeight: 0 }}>
          {/* STEP 1: SELECT FAMILIES */}
          {step === "select" && (
            <div className="space-y-4 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Families with 2+ students ({families.length})</Label>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={selectAll}>
                    Select All
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={deselectAll}>
                    Clear
                  </Button>
                </div>
              </div>

              {loadingFamilies ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 motion-safe:animate-spin" />
                </div>
              ) : (
                <div className="border border-hec-line rounded-hec-md divide-y divide-hec-line max-h-[35vh] overflow-y-auto pb-1">
                  {families.map(family => (
                    <label
                      key={family.id}
                      className="flex min-h-hec-target items-start gap-3 px-3 py-3 hover:bg-hec-sunken/60 cursor-pointer transition-colors duration-hec-1 ease-hec"
                    >
                      <Checkbox
                        checked={selectedFamilyIds.has(family.id)}
                        onCheckedChange={() => toggleFamily(family.id)}
                        className="mt-1 shrink-0"
                      />
                      <span className="min-w-0 flex-1 whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink">{family.name}</span>
                      <Badge variant="secondary" className="shrink-0 tabular-nums">{family.studentCount} students</Badge>
                    </label>
                  ))}
                </div>
              )}

              {/* Shared settings */}
              <div className="space-y-3 pt-2">
                <Label className="text-hec-small font-semibold text-hec-ink">Payment Settings</Label>
                {tuitionMonth.field}
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
                  <div className="min-w-0 space-y-2">
                    <Label className="text-hec-small font-medium text-hec-ink" htmlFor="batch-family-month">Tuition month</Label>
                    <Input
                      id="batch-family-month"
                      type="month"
                      value={sharedSettings.month}
                      onChange={e => setSharedSettings(p => ({ ...p, month: e.target.value }))}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label className="text-hec-small font-medium text-hec-ink" htmlFor="batch-family-method">Method</Label>
                    <Select
                      value={sharedSettings.method}
                      onValueChange={v => setSharedSettings(p => ({ ...p, method: v }))}
                    >
                      <SelectTrigger id="batch-family-method"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Cash">Cash</SelectItem>
                        <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                        <SelectItem value="Card">Card</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label className="text-hec-small font-medium text-hec-ink" htmlFor="batch-family-date">Date</Label>
                    <Input
                      id="batch-family-date"
                      type="date"
                      value={sharedSettings.occurredAt}
                      onChange={e => setSharedSettings(p => ({ ...p, occurredAt: e.target.value }))}
                    />
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label className="text-hec-small font-medium text-hec-ink" htmlFor="batch-family-memo">Memo (optional)</Label>
                    <Input
                      id="batch-family-memo"
                      value={sharedSettings.memo}
                      onChange={e => setSharedSettings(p => ({ ...p, memo: e.target.value }))}
                      placeholder="Batch payment note"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: CONFIGURE AMOUNTS */}
          {step === "configure" && (
            <div className="space-y-4 py-2">
              {loadingDebts ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3">
                  <Loader2 className="h-6 w-6 motion-safe:animate-spin" />
                  <p className="text-hec-small text-hec-ink-soft">
                    Loading balances for {selectedFamilyIds.size} families...
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label>Family Debts & Payment Amounts</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={settleAllFamilies}
                      aria-describedby="batch-family-fill-note"
                    >
                      <Wallet className="h-3.5 w-3.5 mr-1.5" />
                      Fill in each family's debt
                    </Button>
                  </div>
                  {/* What the button fills, truthfully: a sum made on this page, not a bill (C1). */}
                  <p id="batch-family-fill-note" className="text-hec-caption text-hec-ink-soft">
                    Each family's debt is its children's debts for this month, added up here on this page. Check every
                    amount before recording: nothing is saved until you press Record.
                  </p>

                  <div className="border border-hec-line rounded-hec-md divide-y divide-hec-line">
                    {selectedFamiliesWithDebt.map(family => {
                      const amountStr = familyAmounts.get(family.familyId) || "0";
                      const amount = parseInt(amountStr) || 0;
                      const isFullSettle = amount >= family.totalDebt && family.totalDebt > 0;
                      const earlier = earlierFor(family);

                      return (
                        <div key={family.familyId} className="p-3 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <span className="whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink">{family.familyName}</span>
                              <span className="text-hec-caption text-hec-ink-soft ml-2 whitespace-nowrap tabular-nums">
                                {family.siblings.length} students
                              </span>
                            </div>
                            <Badge variant="secondary" className="shrink-0 whitespace-nowrap tabular-nums">
                              {family.totalDebt > 0 ? `Debt: ${formatVND(family.totalDebt)}` : "No debt"}
                            </Badge>
                          </div>

                          {/* Siblings preview */}
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-hec-caption text-hec-ink-soft tabular-nums ml-1">
                            {family.siblings.map(s => (
                              <span key={s.id}>
                                {s.name}: {s.debt > 0 ? formatVND(s.debt) : "✓"}
                              </span>
                            ))}
                          </div>

                          {earlier && (
                            <p className="text-hec-caption text-hec-warn" role="status" data-owing-month={earlier.month}>{owingRowNote(earlier)}</p>
                          )}

                          {/* An earlier press for this family and month (here or in Record a family
                              payment) got no clear answer (C2, R5 Major 5; C3 shared guard). */}
                          {isHeld(unconfirmed, family.familyId, sharedSettings.month) && (
                            <div role="status" className="space-y-1 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-2 text-hec-caption">
                              <p className="font-medium text-hec-warn">{FAMILY_PAYMENT_HOLD.held(monthLabel)}</p>
                              <p className="text-hec-ink-soft">{FAMILY_PAYMENT_HOLD.heldHow(monthLabel)}</p>
                              <TextLink
                                to={recordedHref(sharedSettings.month)}
                                onClick={() => checkRecorded(sharedSettings.month)}
                                arrow
                              >
                                {FAMILY_PAYMENT_HOLD.link(monthLabel)}
                                <span className="sr-only"> ({family.familyName})</span>
                              </TextLink>
                            </div>
                          )}

                          {/* Amount input */}
                          {family.totalDebt > 0 && (
                            <div className="flex items-center gap-2">
                              <Input
                                type="number"
                                value={amountStr}
                                onChange={e => {
                                  const next = new Map(familyAmounts);
                                  next.set(family.familyId, e.target.value);
                                  setFamilyAmounts(next);
                                }}
                                className="min-w-0 tabular-nums"
                                aria-label={`Payment amount for ${family.familyName}`}
                              />
                              <Button
                                type="button" variant="ghost" size="sm"
                                className="shrink-0"
                                onClick={() => {
                                  const next = new Map(familyAmounts);
                                  next.set(family.familyId, family.totalDebt.toString());
                                  setFamilyAmounts(next);
                                }}
                              >
                                Settle
                              </Button>
                              {isFullSettle && <Check className="h-4 w-4 text-hec-leaf shrink-0" aria-label="Settles the full debt" />}
                            </div>
                          )}
                          {family.totalDebt > 0 && amount > family.totalDebt && (
                            <p className="text-hec-caption text-hec-ink tabular-nums">
                              The extra <span className="whitespace-nowrap">{formatVND(amount - family.totalDebt)}</span> will show as credit on{" "}
                              {family.siblings[0]?.name ?? "the first child"}'s next bill.
                            </p>
                          )}

                          {family.error && (
                            <p className="text-hec-caption text-hec-danger">{family.error}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Grand totals */}
                  <Card>
                    <CardContent className="pt-4 sm:pt-6 space-y-2">
                      <div className="flex items-baseline justify-between gap-4 text-hec-small">
                        <span className="min-w-0 text-hec-ink-soft">Total Debt Across Families</span>
                        <span className="shrink-0 whitespace-nowrap font-semibold text-hec-ink tabular-nums">{formatVND(grandTotalDebt)}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 text-hec-small">
                        <span className="min-w-0 text-hec-ink-soft">Total Payment Amount</span>
                        <span className="shrink-0 whitespace-nowrap font-semibold text-hec-ink tabular-nums">{formatVND(grandTotalPayment)}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 text-hec-small">
                        <span className="min-w-0 text-hec-ink-soft">Families to Process</span>
                        <span className="shrink-0 font-semibold text-hec-ink tabular-nums">
                          {selectedFamiliesWithDebt.filter(f => (parseInt(familyAmounts.get(f.familyId) || "0") || 0) > 0).length}
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Why Record is off, in words (a `disabled` only; what is sent is unchanged). */}
                  {waitingToBeChecked.length > 0 && (
                    <p className="text-hec-small text-hec-warn" role="status">
                      Record is off: {waitingToBeChecked.map((f) => f.familyName).join(", ")}{" "}
                      {waitingToBeChecked.length === 1 ? "has" : "have"} a payment for {monthLabel} that got no answer.
                      Check Recorded payments from {waitingToBeChecked.length === 1 ? "its row" : "their rows"}, or set{" "}
                      {waitingToBeChecked.length === 1 ? "its amount" : "their amounts"} to 0.
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* STEP 3: PROCESSING */}
          {step === "processing" && (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <Loader2 className="h-8 w-8 motion-safe:animate-spin text-hec-brass" />
              <div className="text-center space-y-1">
                <p className="text-hec-body font-medium text-hec-ink">Processing payments...</p>
                <p className="text-hec-small text-hec-ink-soft">
                  Please don't close this dialog
                </p>
              </div>
              <Progress value={processingProgress} className="w-full max-w-64" aria-label="Payments processed" />
              <p className="text-hec-small text-hec-ink-soft tabular-nums">{processingProgress}%</p>
            </div>
          )}

          {/* STEP 4: RESULTS */}
          {step === "results" && (
            <div className="space-y-4 py-2">
              {/* Summary: three outcomes, each with its word (C2, R5 Major 5). A press with
                  no answer is never counted as failed: it may have been recorded. */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card>
                  <CardContent className="pt-4 sm:pt-6 text-center">
                    <p className="font-sans text-hec-h1 font-semibold text-hec-leaf tabular-nums">{successCount}</p>
                    <p className="text-hec-caption text-hec-ink-soft">Recorded</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4 sm:pt-6 text-center">
                    <p className="font-sans text-hec-h1 font-semibold text-hec-danger tabular-nums">{refusedCount}</p>
                    <p className="text-hec-caption text-hec-ink-soft">Not recorded</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4 sm:pt-6 text-center">
                    <p className="font-sans text-hec-h1 font-semibold text-hec-warn tabular-nums">{noAnswerCount}</p>
                    <p className="text-hec-caption text-hec-ink-soft">No answer</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4 sm:pt-6 text-center">
                    <p className="whitespace-nowrap font-sans text-hec-h1 font-semibold text-hec-ink tabular-nums">{formatVND(totalProcessed)}</p>
                    <p className="text-hec-caption text-hec-ink-soft">Recorded in all</p>
                  </CardContent>
                </Card>
              </div>
              {noAnswerCount > 0 && (
                <p role="alert" className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
                  {noAnswerCount === 1 ? "One payment" : `${noAnswerCount} payments`} got no answer and may have been
                  recorded. Check each family's payments for {resultsMonthLabel} in Finance &gt; Recorded before
                  sending {noAnswerCount === 1 ? "it" : "them"} again: if a payment is there, do not enter it again.
                  This dialog will not send {noAnswerCount === 1 ? "that family" : "those families"} for{" "}
                  {resultsMonthLabel} again until you have opened Recorded from {noAnswerCount === 1 ? "its row" : "their rows"}
                  {retryableCount > 0 ? ", or a Retry below has settled it" : ""}.
                </p>
              )}
              {/* A35: the payments with no answer are still in memory with their keys, so they can be sent again safely. */}
              {retryableCount > 0 && (
                <div className="space-y-2">
                  <Button type="button" variant="outline" onClick={retryUnclear} disabled={retrying} className="whitespace-normal text-center">
                    {retrying && <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden="true" />}
                    {retrying ? FAMILY_PAYMENT_RETRY.busy : FAMILY_PAYMENT_RETRY.batchButton(retryableCount)}
                  </Button>
                  <p className="text-hec-caption text-hec-ink-soft">{FAMILY_PAYMENT_HOLD.retryHow(resultsMonthLabel)}</p>
                </div>
              )}
              {retryNote && (
                <p role="alert" className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">{retryNote}</p>
              )}
              {alreadyCount > 0 && (
                <p role="alert" className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
                  {alreadyCount === 1 ? "One payment was" : `${alreadyCount} payments were`} answered "already recorded":
                  nothing more was recorded by this press, and the earlier one is in Finance &gt; Recorded for{" "}
                  {resultsMonthLabel}. Not counted in "Recorded in all". This dialog will not send{" "}
                  {alreadyCount === 1 ? "that family" : "those families"} for {resultsMonthLabel} again until you have
                  opened Recorded from {alreadyCount === 1 ? "its row" : "their rows"}.
                </p>
              )}

              {/* Per-family results */}
              <div className="border border-hec-line rounded-hec-md divide-y divide-hec-line">
                {results.map(r => (
                  <div key={r.familyId} className="flex items-start gap-3 p-3">
                    {r.outcome === "recorded" ? (
                      <CheckCircle2 className="h-5 w-5 text-hec-leaf shrink-0" aria-hidden="true" />
                    ) : r.outcome === "refused" ? (
                      <XCircle className="h-5 w-5 text-hec-danger shrink-0" aria-hidden="true" />
                    ) : (
                      <CircleHelp className="h-5 w-5 text-hec-warn shrink-0" aria-hidden="true" />
                    )}
                    <div className="flex-1 min-w-0">
                      <span className="whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink">{r.familyName}</span>
                      {r.outcome === "recorded" ? (
                        <p className="text-hec-caption text-hec-ink-soft tabular-nums">
                          Recorded: <span className="whitespace-nowrap">{formatVND(r.amount)}</span> applied to {r.allocationsCount} students
                          {r.repeat ? `. ${FAMILY_PAYMENT_RETRY.recordedOnce}` : ""}
                        </p>
                      ) : r.outcome === "refused" ? (
                        <>
                          <p className="text-hec-caption font-medium text-hec-danger">{FAMILY_PAYMENT_OUTCOME.refused}</p>
                          <p className="text-hec-caption text-hec-ink-soft">{r.error}</p>
                        </>
                      ) : (
                        <>
                          <p className="text-hec-caption font-medium text-hec-warn">
                            {r.outcome === "already" ? FAMILY_PAYMENT_OUTCOME.already : FAMILY_PAYMENT_OUTCOME.unknown}
                          </p>
                          {r.error ? <p className="text-hec-caption text-hec-ink-soft">{r.error}</p> : null}
                          <TextLink to={recordedHref(resultsMonth)} onClick={() => checkRecorded(resultsMonth)} arrow>
                            {FAMILY_PAYMENT_HOLD.link(resultsMonthLabel)}
                            <span className="sr-only"> ({r.familyName})</span>
                          </TextLink>
                        </>
                      )}
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-hec-small font-medium text-hec-ink tabular-nums">{formatVND(r.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ScrollArea>

        <Separator />

        <DialogFooter className="gap-2 sm:flex-wrap">
          {step === "select" && (
            <>
              <Button variant="outline" onClick={handleClose}>Close without recording</Button>
              <Button
                onClick={goToConfigure}
                disabled={selectedFamilyIds.size === 0}
              >
                Next
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </>
          )}
          {step === "configure" && (
            <>
              <Button variant="outline" onClick={() => setStep("select")}>
                <ChevronLeft className="h-4 w-4 mr-1" />
                Back
              </Button>
              <Button
                onClick={processAllPayments}
                disabled={loadingDebts || grandTotalPayment <= 0 || waitingToBeChecked.length > 0}
              >
                <Wallet className="h-4 w-4 mr-1.5" />
                <span className="tabular-nums">Record <span className="whitespace-nowrap">{formatVND(grandTotalPayment)}</span></span>
              </Button>
            </>
          )}
          {step === "results" && (
            <Button onClick={handleClose}>
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
