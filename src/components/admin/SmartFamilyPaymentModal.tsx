import { useState, useEffect, useMemo } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Users, ArrowDown, Check, AlertCircle, Loader2, Wallet, ChevronDown, ChevronUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatVND } from "@/lib/money";
import { dayjs, monthKey } from "@/lib/date";
import { useTuitionMonthConfirmation } from "./TuitionMonthConfirmation";
import { showSeal } from "@/components/fx/showSeal";
import { TextLink } from "@/components/aurelia";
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

interface SmartFamilyPaymentModalProps {
  open: boolean;
  onClose: () => void;
}

interface Family {
  id: string;
  name: string;
}

interface DiscountDetail {
  name: string;
  type: "percent" | "amount";
  value: number;
  amount: number;
  appliedToClass?: string;
}

interface SiblingBalance {
  id: string;
  name: string;
  debt: number;
  credit: number;
  baseAmount: number;
  totalDiscount: number;
  totalAmount: number; // post-discount current month charges
  discounts: DiscountDetail[];
}

interface AllocationPreview {
  studentId: string;
  studentName: string;
  debt: number;
  applied: number;
  remaining: number;
  afterDebt: number;
}

export function SmartFamilyPaymentModal({ open, onClose }: SmartFamilyPaymentModalProps) {
  const [loading, setLoading] = useState(false);
  // Why the last press did not record, said inside the dialog as well as the toast (C1).
  // Display only: cleared on the next press and on close. `month` is the month the press
  // was sent for (not the form's month now); `outcome` is the one reading both family
  // dialogs make of the function's answer (src/lib/familyPaymentGuard.ts, C3).
  const [submitError, setSubmitError] = useState<{ message: string; month: string; outcome: Exclude<FamilyPaymentOutcome, "recorded"> } | null>(null);
  // Families and months whose last press (here or in Batch Payment) got no clear answer
  // (C3, R6 Major 2): a new press could record the family's money twice. Record stays
  // off for such a family and month until Recorded payments was opened for it from a
  // dialog's link, or a Retry with the payment's own key settled it (A35). Kept for the
  // browser tab; read again each time the dialog opens.
  const [holds, setHoldsState] = useState<Set<string>>(() => readGuard(sessionGuardStorage()));
  const setHolds = (update: (prev: Set<string>) => Set<string>) =>
    setHoldsState((prev) => {
      const next = update(prev);
      writeGuard(sessionGuardStorage(), next);
      return next;
    });
  // The press with no clear answer, as it was sent (its key included), while this dialog
  // stays open: Retry sends exactly this again (A35). Memory only: the memo may hold a name.
  const [unclear, setUnclear] = useState<{ familyId: string; month: string; body: Record<string, unknown> & { idempotencyKey: string; amount: number } } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [families, setFamilies] = useState<Family[]>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>("");
  const [siblings, setSiblings] = useState<SiblingBalance[]>([]);
  
  const [formData, setFormData] = useState({
    amount: "",
    method: "Bank Transfer",
    occurredAt: new Date().toISOString().slice(0, 10),
    memo: "",
    month: monthKey(),
    // The one thing done with money beyond what the family owes: it goes on
    // the first child's bill and shows as credit on their next bill
    // (OVERPAYMENT; voluntary contributions were removed, D-23).
    leftoverHandling: "credit_next_bill" as const,
  });

  const queryClient = useQueryClient();

  // The one call to smart-family-payment: a payment, its Retry and the key lookup. The
  // function's own sentence, not "non-2xx status code"; the HTTP status and the answer's
  // body (its key flags) ride along for the readings below (display only).
  const sendSmartFamilyPayment = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("smart-family-payment", { body });
    if (error) throw Object.assign(new Error(await functionErrorMessage(error)), { status: statusOfFunctionError(error), body: await functionErrorBody(error) });
    return data;
  };

  const tuitionMonth = useTuitionMonthConfirmation(formData.month, open, {
    // The oldest month the family still owes (pattern D). Picking it changes the
    // month, which resets the confirmation: the admin still confirms by hand.
    studentIds: siblings.map(s => s.id),
    onUseMonth: (m) => setFormData(prev => ({ ...prev, month: m })),
  });

  // Load families with multiple students
  useEffect(() => {
    if (open) {
      loadFamilies();
      // Batch Payment may have held a family since this dialog last read the holds.
      setHoldsState(readGuard(sessionGuardStorage()));
    }
  }, [open]);

  // Load sibling balances when family selected
  useEffect(() => {
    if (selectedFamilyId) {
      loadSiblingBalances();
    } else {
      setSiblings([]);
    }
  }, [selectedFamilyId, formData.month]);

  const loadFamilies = async () => {
    // Get families with 2+ active students
    const { data: studentsData } = await supabase
      .from("students")
      .select("family_id, families(id, name)")
      .eq("is_active", true)
      .not("family_id", "is", null);

    if (studentsData) {
      // Count students per family
      const familyCounts = new Map<string, { count: number; name: string }>();
      studentsData.forEach((s: any) => {
        if (s.family_id && s.families) {
          const existing = familyCounts.get(s.family_id);
          if (existing) {
            existing.count++;
          } else {
            familyCounts.set(s.family_id, { count: 1, name: s.families.name });
          }
        }
      });

      // Filter to families with 2+ students
      const eligibleFamilies: Family[] = [];
      familyCounts.forEach((value, key) => {
        if (value.count >= 2) {
          eligibleFamilies.push({ id: key, name: value.name });
        }
      });

      setFamilies(eligibleFamilies.sort((a, b) => a.name.localeCompare(b.name)));
    }
  };

  const loadSiblingBalances = async () => {
    setLoadingBalances(true);
    try {
      const { data: studentsData } = await supabase
        .from("students")
        .select("id, full_name")
        .eq("family_id", selectedFamilyId)
        .eq("is_active", true)
        .order("full_name");

      if (!studentsData || studentsData.length === 0) {
        setSiblings([]);
        return;
      }

      // Parallel fetch - all siblings at once
      const balancePromises = studentsData.map(async (student) => {
        try {
          const { data } = await supabase.functions.invoke("calculate-tuition", {
            body: { studentId: student.id, month: formData.month }
          });
          return {
            id: student.id,
            name: student.full_name,
            debt: data?.carry?.carryOutDebt ?? 0,
            credit: data?.carry?.carryOutCredit ?? 0,
            baseAmount: data?.baseAmount ?? 0,
            totalDiscount: data?.totalDiscount ?? 0,
            totalAmount: data?.totalAmount ?? 0,
            discounts: (data?.discounts ?? []).map((d: any) => ({
              name: d.name,
              type: d.type,
              value: d.value,
              amount: d.amount,
              appliedToClass: d.appliedToClass,
            })),
          };
        } catch (e) {
          console.error(`Failed to fetch balance for ${student.id}:`, e);
          return {
            id: student.id,
            name: student.full_name,
            debt: 0,
            credit: 0,
            baseAmount: 0,
            totalDiscount: 0,
            totalAmount: 0,
            discounts: [],
          };
        }
      });

      const balances = await Promise.all(balancePromises);
      
      // Sort by debt descending
      balances.sort((a, b) => b.debt - a.debt);
      setSiblings(balances);
    } finally {
      setLoadingBalances(false);
    }
  };

  // Calculate allocation preview
  const allocationPreview = useMemo((): AllocationPreview[] => {
    const amount = parseInt(formData.amount) || 0;
    if (amount <= 0 || siblings.length === 0) return [];

    const preview: AllocationPreview[] = [];
    let remaining = amount;

    for (const sibling of siblings) {
      const applied = Math.min(sibling.debt, remaining);
      const afterDebt = sibling.debt - applied;
      
      preview.push({
        studentId: sibling.id,
        studentName: sibling.name,
        debt: sibling.debt,
        applied,
        remaining: remaining - applied,
        afterDebt,
      });

      remaining -= applied;
    }

    return preview;
  }, [formData.amount, siblings]);

  const totalFamilyDebt = siblings.reduce((sum, s) => sum + s.debt, 0);
  const paymentAmount = parseInt(formData.amount) || 0;
  const leftoverAmount = Math.max(0, paymentAmount - totalFamilyDebt);
  const totalApplied = Math.min(paymentAmount, totalFamilyDebt);
  // The chosen family and month waits for Recorded to be checked (see `holds`).
  const heldNow = !!selectedFamilyId && isHeld(holds, selectedFamilyId, formData.month);
  // The held press is the one still in memory (same family and month): Retry is offered (A35).
  const canRetry = heldNow && !!unclear && unclear.familyId === selectedFamilyId && unclear.month === formData.month;
  const selectedFamilyName = families.find((f) => f.id === selectedFamilyId)?.name ?? "This family";
  const formMonthLabel = dayjs(`${formData.month}-01`).format("MMMM YYYY");
  // Opens Finance > Recorded for the month and counts as having looked for every held
  // family of that month (the same rule as Batch Payment); the dialog closes so the list shows.
  const checkRecorded = (month: string) => {
    setHolds((prev) => releaseMonth(prev, month));
    handleClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tuitionMonth.confirmed) { toast.error("Confirm the tuition month before recording a payment"); return; }
    // Held: nothing is sent, also when Enter is pressed in a field (the button is off too).
    if (heldNow) { toast.warning(FAMILY_PAYMENT_HOLD.recordOff(selectedFamilyName, formMonthLabel)); return; }

    if (!selectedFamilyId) {
      toast.error("Please select a family");
      return;
    }

    if (paymentAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    setLoading(true);
    setSubmitError(null);
    setUnclear(null);
    // What was sent, kept for Retry when the answer is unclear.
    let sent: (Record<string, unknown> & { idempotencyKey: string; amount: number }) | null = null;
    try {
      const payload = {
        familyId: selectedFamilyId,
        amount: paymentAmount,
        method: formData.method,
        occurredAt: new Date(formData.occurredAt).toISOString(),
        memo: formData.memo,
        month: formData.month,
        leftoverHandling: leftoverAmount > 0 ? formData.leftoverHandling : undefined,
        // One key per payment (A35): the function records it as the payment's id, so this
        // payment sent again (Retry) is never a second one.
        idempotencyKey: newRetryKey(),
      };
      sent = payload;

      showRecorded(await sendSmartFamilyPayment(payload));
    } catch (error: any) {
      console.error("Error posting smart family payment:", error);
      const message: string = error?.message || "No answer from the server";
      const sentFor = formData.month;
      const sentForLabel = dayjs(`${sentFor}-01`).format("MMMM YYYY");
      // One reading for both family dialogs (C3): a refusal that provably wrote nothing,
      // "already recorded", or no clear answer (it may have been recorded).
      const outcome = readFamilyPaymentError({ status: typeof error?.status === "number" ? error.status : null, message });
      setSubmitError({ message, month: sentFor, outcome });
      if (outcome === "refused") {
        toast.error(message);
      } else {
        // Never red: it may have been recorded. The family and month is held until Recorded is checked.
        toast.warning(outcome === "already" ? FAMILY_PAYMENT_HOLD.toastAlready(sentForLabel) : FAMILY_PAYMENT_HOLD.toastUnknown(sentForLabel));
      }
      if (holdsAfter(outcome)) setHolds((prev) => holdFamily(prev, selectedFamilyId, sentFor));
      // No clear answer: keep what was sent, with its key, for Retry while this dialog is open.
      if (outcome === "unknown" && sent) setUnclear({ familyId: selectedFamilyId, month: sentFor, body: sent });
    } finally {
      setLoading(false);
    }
  };

  /** A recorded answer (a first press, or a Retry): the toast, the Seal, fresh lists, the dialog closes. */
  const showRecorded = (data: any) => {
    toast.success(`Family payment recorded on ${data?.allocations?.length || 0} children's bills`
      + (data?.leftover?.type === "credit_next_bill"
        ? `; ${formatVND(Number(data.leftover.amount) || 0)} will show as credit on ${data.leftover.studentName ?? "the first child"}'s next bill`
        : "")
      + (data?.repeat === true ? `. ${FAMILY_PAYMENT_RETRY.recordedOnce}` : ""));
    // the function answered without an error: one Seal for the family payment
    showSeal("Recorded");

    // Invalidate queries
    queryClient.invalidateQueries({ queryKey: ["admin-tuition"] });
    queryClient.invalidateQueries({ queryKey: ["admin-tuition-live"] });
    queryClient.invalidateQueries({ queryKey: ["payments"] });
    queryClient.invalidateQueries({ queryKey: ["family-payment-activity"] });

    onClose();
    resetForm();
  };

  /**
   * Retry (A35): the press with no clear answer, sent again exactly as it was, with its
   * key. First the lookup: only a function that says it records a key once gets the
   * payment again (an older deploy refuses the lookup and records nothing). The hold is
   * lifted only when the answer settles the first press: recorded, or recorded and
   * deleted since. Anything else keeps the hold and the key.
   */
  const handleRetry = async () => {
    if (!unclear || retrying || loading) return;
    const attempt = unclear;
    const key = attempt.body.idempotencyKey;
    const label = dayjs(`${attempt.month}-01`).format("MMMM YYYY");
    const settle = () => {
      setHolds((prev) => releaseFamily(prev, attempt.familyId, attempt.month));
      setUnclear(null);
    };
    setRetrying(true);
    setSubmitError(null);
    try {
      let lookup: unknown = null;
      try {
        lookup = await sendSmartFamilyPayment(retryKeyLookup(key));
      } catch (e: any) {
        lookup = e?.body ?? null;
      }
      const step = afterLookup(lookup, key);
      if (step === "not-confirmed") {
        setSubmitError({ message: FAMILY_PAYMENT_RETRY.notConfirmed(label), month: attempt.month, outcome: "unknown" });
        toast.warning(FAMILY_PAYMENT_RETRY.notConfirmed(label));
        return;
      }
      // "deleted" is answered by the payment's own send too, in the function's words.
      try {
        const data = await sendSmartFamilyPayment(attempt.body);
        if (afterResend({ data }, key) === "recorded") {
          settle();
          showRecorded(data);
          return;
        }
        // A yes that does not name this key: not proof it went in once. The hold stays.
        setSubmitError({ message: FAMILY_PAYMENT_RETRY.stillUnclear(label), month: attempt.month, outcome: "unknown" });
        toast.warning(FAMILY_PAYMENT_RETRY.stillUnclear(label));
      } catch (e: any) {
        const message: string = e?.message || "No answer from the server";
        if (afterResend({ errorBody: e?.body }, key) === "deleted") {
          // Recorded under this key and deleted since: nothing outstanding; a new press is a new payment.
          settle();
          setSubmitError({ message, month: attempt.month, outcome: "refused" });
          toast.error(message);
          return;
        }
        setSubmitError({ message: `${FAMILY_PAYMENT_RETRY.stillUnclear(label)} (${message})`, month: attempt.month, outcome: "unknown" });
        toast.warning(FAMILY_PAYMENT_RETRY.stillUnclear(label));
      }
    } finally {
      setRetrying(false);
    }
  };

  const resetForm = () => {
    setSelectedFamilyId("");
    setSiblings([]);
    setFormData({
      amount: "",
      method: "Bank Transfer",
      occurredAt: new Date().toISOString().slice(0, 10),
      memo: "",
      month: monthKey(),
      leftoverHandling: "credit_next_bill",
    });
  };

  const handleClose = () => {
    resetForm();
    setSubmitError(null);
    // The kept payment and its key go with the dialog; a hold stays (Recorded is then the way to lift it).
    setUnclear(null);
    onClose();
  };

  const handleSettleAll = () => {
    setFormData(prev => ({ ...prev, amount: totalFamilyDebt.toString() }));
  };

  return (
    <Dialog open={open} onOpenChange={() => { if (!loading && !retrying) handleClose(); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto grid-cols-[minmax(0,1fr)]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" aria-hidden="true" />
            {/* The same name as the button that opens it (R6 Minor 6). */}
            Record a family payment
          </DialogTitle>
          <DialogDescription>
            Automatically distribute payment across siblings with waterfall allocation
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Family Selection */}
          <div className="space-y-3">
            <Label htmlFor="smart-family-family">Select Family</Label>
            <Select value={selectedFamilyId} onValueChange={setSelectedFamilyId}>
              <SelectTrigger id="smart-family-family">
                <SelectValue placeholder="Choose a family with siblings..." />
              </SelectTrigger>
              <SelectContent>
                {families.map((family) => (
                  <SelectItem key={family.id} value={family.id}>
                    {family.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {families.length === 0 && (
              <p className="text-hec-small text-hec-ink-soft">
                No families with multiple active students found
              </p>
            )}
          </div>

          {/* Month Selection */}
          <div className="space-y-2">
            <Label htmlFor="smart-family-month">Tuition month</Label>
            <Input
              id="smart-family-month"
              type="month"
              value={formData.month}
              onChange={(e) => setFormData({ ...formData, month: e.target.value })}
            />
          </div>

          {/* Sibling Balances */}
          {tuitionMonth.field}
          {selectedFamilyId && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>Sibling Balances (Sorted by Debt)</Label>
                {loadingBalances && <Loader2 className="h-4 w-4 motion-safe:animate-spin" />}
              </div>
              
              {loadingBalances ? (
                <div className="border border-hec-line rounded-hec-md divide-y divide-hec-line">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center justify-between p-3">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-6 w-6 rounded-full" />
                        <Skeleton className="h-4 w-32" />
                      </div>
                      <Skeleton className="h-5 w-24" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border border-hec-line rounded-hec-md divide-y divide-hec-line">
                  {siblings.map((sibling, index) => (
                    <div key={sibling.id} className="p-3 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <div className="h-6 w-6 shrink-0 rounded-full bg-hec-sunken text-hec-ink-soft flex items-center justify-center text-hec-caption font-medium tabular-nums">
                            {index + 1}
                          </div>
                          <span className="min-w-0 whitespace-normal break-words hyphens-none text-balance text-hec-body font-medium text-hec-ink">{sibling.name}</span>
                        </div>
                        <Badge variant="secondary" className={(sibling.debt > 0 ? "shrink-0 whitespace-nowrap tabular-nums" : "shrink-0 whitespace-nowrap border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf")}>
                          {sibling.debt > 0 ? `Owes ${formatVND(sibling.debt)}` : "Settled"}
                        </Badge>
                      </div>

                      {/* Discount breakdown */}
                      {sibling.baseAmount > 0 && (
                        <div className="ml-9 text-hec-caption space-y-1">
                          <div className="flex flex-wrap gap-x-3 gap-y-1 text-hec-ink-soft tabular-nums">
                            <span className="whitespace-nowrap">Base: {formatVND(sibling.baseAmount)}</span>
                            {sibling.totalDiscount > 0 && (
                              <span className="whitespace-nowrap text-hec-ink-soft">Disc: -{formatVND(sibling.totalDiscount)}</span>
                            )}
                            <span className="whitespace-nowrap font-medium text-hec-ink">Net: {formatVND(sibling.totalAmount)}</span>
                          </div>

                          {sibling.discounts.length > 0 && (
                            <Collapsible>
                              <CollapsibleTrigger className="flex min-h-hec-target items-center gap-1 rounded-hec-sm text-hec-brass hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                                <ChevronDown className="h-3 w-3" />
                                <span>{sibling.discounts.length} discount{sibling.discounts.length > 1 ? 's' : ''} applied</span>
                              </CollapsibleTrigger>
                              <CollapsibleContent className="pt-1 space-y-0.5">
                                {sibling.discounts.map((d, i) => (
                                  <div key={i} className="flex items-baseline justify-between gap-4 text-hec-ink-soft">
                                    <span className="min-w-0 whitespace-normal break-words">
                                      {d.name}
                                      {d.type === 'percent' ? ` (${d.value}%)` : ''}
                                      {d.appliedToClass ? ` · ${d.appliedToClass}` : ''}
                                    </span>
                                    <span className="shrink-0 whitespace-nowrap text-hec-ink tabular-nums">-{formatVND(d.amount)}</span>
                                  </div>
                                ))}
                              </CollapsibleContent>
                            </Collapsible>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              
              <div className="flex items-baseline justify-between gap-4 text-hec-small">
                <span className="min-w-0 text-hec-ink-soft">Total Family Debt (post-discount):</span>
                <span className="shrink-0 whitespace-nowrap font-semibold text-hec-ink tabular-nums">{formatVND(totalFamilyDebt)}</span>
              </div>
            </div>
          )}

          {/* Payment Details */}
          {siblings.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="amount">Payment Amount (VND) *</Label>
                  <div className="flex gap-2">
                    <Input
                      id="amount"
                      type="number"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      required
                      inputMode="numeric"
                      aria-describedby="smart-family-amount-help"
                      className="min-w-0 flex-1 text-hec-body tabular-nums"
                    />
                    <Button type="button" variant="outline" size="sm" onClick={handleSettleAll}>
                      Settle All
                    </Button>
                  </div>
                  <p id="smart-family-amount-help" className="text-hec-caption text-hec-ink-soft">
                    Whole đồng. "Settle All" fills in the family's debt shown above.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="method">Payment Method</Label>
                  <Select
                    value={formData.method}
                    onValueChange={(v) => setFormData({ ...formData, method: v })}
                  >
                    <SelectTrigger id="method">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                      <SelectItem value="Card">Card</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="date">Date</Label>
                  <Input
                    id="date"
                    type="date"
                    value={formData.occurredAt}
                    onChange={(e) => setFormData({ ...formData, occurredAt: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="memo">Memo (Optional)</Label>
                  <Input
                    id="memo"
                    value={formData.memo}
                    onChange={(e) => setFormData({ ...formData, memo: e.target.value })}
                    placeholder="Payment note"
                  />
                </div>
              </div>

              {/* Allocation Preview */}
              {paymentAmount > 0 && (
                <Card className="bg-hec-sunken">
                  <CardContent className="pt-4 sm:pt-6 space-y-3">
                    <div className="flex items-center gap-2 text-hec-body font-medium text-hec-ink">
                      <Users className="h-4 w-4" />
                      Payment allocation preview
                    </div>
                    <p className="text-hec-caption text-hec-ink-soft">
                      A preview worked out on this page from the debts above. smart-family-payment decides the real split when you record the payment; the message afterwards says what it did.
                    </p>

                    <div className="space-y-2">
                      {allocationPreview.map((alloc, index) => (
                        <div key={alloc.studentId} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-hec-small text-hec-ink">
                          <div className="h-6 w-6 shrink-0 rounded-full bg-hec-surface border border-hec-line text-hec-ink-soft flex items-center justify-center text-hec-caption tabular-nums">
                            {index + 1}
                          </div>
                          <span className="min-w-0 flex-1 basis-32 whitespace-normal break-words hyphens-none font-medium">{alloc.studentName}</span>
                          <span className="whitespace-nowrap text-hec-ink-soft tabular-nums">
                            (debt: {formatVND(alloc.debt)})
                          </span>
                          <ArrowDown className="h-3 w-3 text-hec-ink-soft" />
                          <span className={(alloc.applied > 0 ? "whitespace-nowrap font-medium text-hec-ink tabular-nums" : "text-hec-ink-soft")}>
                            {alloc.applied > 0 ? `Apply: ${formatVND(alloc.applied)}` : "—"}
                          </span>
                          {alloc.afterDebt === 0 && alloc.applied > 0 && (
                            <Check className="h-4 w-4 text-hec-leaf" aria-label="Settled in full" />
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="flex items-baseline justify-between gap-4 pt-3 border-t-2 border-hec-ink text-hec-body text-hec-ink">
                      <span className="min-w-0 font-semibold">Total applied (preview):</span>
                      <span className="shrink-0 whitespace-nowrap font-sans text-hec-h3 font-semibold text-hec-ink tabular-nums">{formatVND(totalApplied)}</span>
                    </div>

                    {leftoverAmount > 0 && (
                      <div className="flex items-baseline justify-between gap-4 text-hec-small text-hec-ink">
                        <span className="min-w-0 text-hec-warn font-medium">Leftover:</span>
                        <span className="shrink-0 whitespace-nowrap font-medium text-hec-ink tabular-nums">{formatVND(leftoverAmount)}</span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Leftover Handling */}
              {leftoverAmount > 0 && (
                <Alert className={"rounded-hec-md border-hec-warn/30 bg-hec-warn-tint text-hec-ink [&>svg]:text-hec-warn"}>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    <div className="space-y-3">
                      <p className="font-medium tabular-nums">
                        Leftover amount: <span className="whitespace-nowrap">{formatVND(leftoverAmount)}</span>
                      </p>
                      <p className="text-hec-small text-hec-ink">
                        The extra <span className="whitespace-nowrap">{formatVND(leftoverAmount)}</span> will show as credit on{" "}
                        {siblings[0]?.name ?? "the first child"}'s next bill.
                      </p>
                      <p className="text-hec-small text-hec-ink-soft">
                        It is recorded on {siblings[0]?.name ?? "the first child"}'s {formData.month} bill (the child
                        listed first), and their next bill starts with it as credit.
                      </p>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}

          {/* What the last press came to, in the one reading both family dialogs make (C3):
              refused (provably nothing written) is red; no answer and already recorded are amber,
              and the family and month is then held (the panel below). */}
          {submitError && !loading && (
            submitError.outcome === "refused" ? (
              <div role="alert" className="break-words rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
                <p className="font-medium text-hec-danger">{FAMILY_PAYMENT_OUTCOME.refused}</p>
                <p className="mt-1 text-hec-ink-soft">{submitError.message}</p>
              </div>
            ) : (
              <div role="alert" className="break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small">
                <p className="font-medium text-hec-warn">{FAMILY_PAYMENT_OUTCOME[submitError.outcome]}</p>
                <p className="mt-1 text-hec-ink-soft">{submitError.message}</p>
              </div>
            )
          )}

          {/* The chosen family and month is held (C3, R6 Major 2): an earlier press here or in
              Batch Payment got no clear answer. The amount stays on screen; Record stays off
              until Recorded payments for the month was opened from this link. */}
          {heldNow && !loading && (
            <div role="status" className="space-y-1 break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small">
              <p className="font-medium text-hec-warn">{FAMILY_PAYMENT_HOLD.held(formMonthLabel)}</p>
              <p className="text-hec-ink-soft">{canRetry ? FAMILY_PAYMENT_HOLD.retryHow(formMonthLabel) : FAMILY_PAYMENT_HOLD.heldHow(formMonthLabel)}</p>
              {/* A35: the press is still in memory with its key, so it can be sent again safely. */}
              {canRetry && unclear && (
                <Button type="button" variant="outline" size="sm" onClick={handleRetry} disabled={retrying} className="whitespace-normal text-center">
                  {retrying && <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden="true" />}
                  {retrying ? FAMILY_PAYMENT_RETRY.busy : FAMILY_PAYMENT_RETRY.button(formatVND(unclear.body.amount))}
                </Button>
              )}
              <TextLink to={recordedHref(formData.month)} onClick={() => checkRecorded(formData.month)} arrow>
                {FAMILY_PAYMENT_HOLD.link(formMonthLabel)}
                <span className="sr-only"> ({selectedFamilyName})</span>
              </TextLink>
            </div>
          )}

          {/* Why Record is off, in words, read with the button (aria-describedby). */}
          {heldNow && !loading && (
            <p id="smart-family-held-reason" className="text-hec-small text-hec-warn" role="status">
              {FAMILY_PAYMENT_HOLD.recordOff(selectedFamilyName, formMonthLabel)}
            </p>
          )}

          <DialogFooter className="sm:flex-wrap">
            <Button type="button" variant="outline" onClick={handleClose} disabled={loading || retrying}>
              Close without recording
            </Button>
            <Button
              type="submit"
              disabled={loading || siblings.length === 0 || paymentAmount <= 0 || heldNow}
              aria-describedby={heldNow ? "smart-family-held-reason" : undefined}
              className="whitespace-normal text-center"
            >
              {loading && <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden="true" />}
              {loading
                ? "Recording..."
                : heldNow
                  ? FAMILY_PAYMENT_HOLD.recordOffButton
                  : paymentAmount > 0 ? `Record ${formatVND(paymentAmount)}` : "Record payment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
