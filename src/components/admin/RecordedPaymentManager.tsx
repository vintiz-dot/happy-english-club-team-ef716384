import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { AlertTriangle, Edit2, Save, X, Undo2 } from "lucide-react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Loading } from "@/components/ui/loading";
import { useTuitionMonthConfirmation } from "./TuitionMonthConfirmation";
import { DIFFERENT_PAYMENT_LABEL, paymentKeys, receiptDateToday, recordPayment, waitingDuplicateMessage } from "@/lib/recordPayment";
import { formatVND } from "@/lib/money";
import { showSeal } from "@/components/fx/showSeal";
import { dayjs, monthKey } from "@/lib/date";
import { invoicePaidLabel, monthPayable } from "@/lib/invoiceStatus";
import { CHECK_INFO, type Finding } from "@/lib/finance/paymentChecks";
import { usePaymentChecks } from "@/hooks/usePaymentChecks";
import { PaymentChecksPanel, SEVERITY_BADGE } from "@/components/admin/finance/PaymentChecksPanel";
import { MonthMoneyTiles } from "@/components/admin/finance/MonthMoneyTiles";
import { fetchEnrolledStudentIds } from "@/lib/finance/studentsInMonth";
import { billShownInMonth } from "@/lib/finance/monthRoster";
import { ErrorState, RowList, RowItem, Table, Thead, Tbody, Th, Tr, Td, TdNum, TextLink } from "@/components/aurelia";
import { useMonthSnapshots } from "@/hooks/useMonthlyFinanceSnapshots";
import { RECORDED_TILE } from "@/lib/copy/finance";
import { invalidateAdminHomeAfterPayment } from "@/lib/paymentRefresh";

/**
 * True below Tailwind's `xl` (1280 px). The eight-column table needs that much
 * room for whole figures and names (R2 Major 3: at 1280 with the sidebar every
 * amount broke as "1.800.000 / ₫"), so below it the rows are the RowList.
 * Display only: a width, not data. Read on the first render, like useIsMobile.
 */
const XL_BREAKPOINT = 1280;
function useBelowXl(): boolean {
  const [below, setBelow] = useState<boolean>(() =>
    typeof window === "undefined" ? false : window.innerWidth < XL_BREAKPOINT,
  );
  useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${XL_BREAKPOINT - 1}px)`);
    const onChange = () => setBelow(window.innerWidth < XL_BREAKPOINT);
    mql.addEventListener("change", onChange);
    onChange();
    return () => mql.removeEventListener("change", onChange);
  }, []);
  return below;
}

/** The bill's label as a badge: "unpaid" is the warning tone, as in every finance list (src/lib/tuitionStatus.tsx). */
function labelVariant(label: string): "success" | "warning" | "brass" | "secondary" {
  return label === "paid" ? "success" : label === "partial" || label === "issued" ? "warning" : label === "credit" ? "brass" : "secondary";
}

type RowFilter = "all" | "flagged" | "owing" | "partial" | "paid";

interface Invoice {
  id: string;
  student_id: string;
  month: string;
  recorded_payment: number | null;
  base_amount: number;
  discount_amount: number;
  total_amount: number;
  carry_in_debt: number | null;
  carry_in_credit: number | null;
  status: string;
  students: {
    full_name: string;
  };
}

interface EditingInvoice {
  id: string;
  newValue: string;
  reason: string;
}

export function RecordedPaymentManager({ period }: { period?: { value: string; onChange: (month: string) => void } }) {
  const queryClient = useQueryClient();
  // The list form below xl, the table from xl; only one is mounted, so the
  // edit form's fields (and the month confirmation) exist once.
  const isMobile = useBelowXl();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [localMonth, setLocalMonth] = useState(monthKey);
  const selectedMonth = period?.value ?? localMonth;
  const setSelectedMonth = period?.onChange ?? setLocalMonth;
  const [filter, setFilter] = useState<RowFilter>("all");
  const [search, setSearch] = useState("");
  const checks = usePaymentChecks(selectedMonth);
  // Whether the month has a closing copy (C3, R6 Major 1): the same cached read Finance's
  // header makes for its Close / Re-close label, so no new request. When it has one, the
  // tiles say they are today's figures and point at the Summary's closing copy. Words only.
  const monthCopy = useMonthSnapshots(selectedMonth);
  const hasClosingCopy = (monthCopy.data?.length ?? 0) > 0;
  const copySavedOn = hasClosingCopy
    ? dayjs((monthCopy.data ?? []).map((s) => s.closed_at).sort().pop()).format("D MMM YYYY")
    : null;
  const [loading, setLoading] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<EditingInvoice | null>(null);
  const [reversingInvoice, setReversingInvoice] = useState<{ id: string; currentValue: number } | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  // Why the last reversal did not go through, shown inside the dialog (R1 m3). Display only.
  const [reverseError, setReverseError] = useState<{ lead: string; detail?: string } | null>(null);
  // The same for a change made in the row's edit form (C1): said under the form, beside each
  // existing toast. Display only; the save and its compare-and-set are unchanged.
  const [editError, setEditError] = useState<{ lead: string; detail?: string; tone?: "warn" } | null>(null);
  // When the bills on screen were read (C1): the list is read once per month and on Re-check,
  // so the time says how fresh it is. Display only.
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  // Both suggest the oldest month this child still owes when it is earlier
  // than the one shown (pattern D: a February debt booked on March). "Use"
  // closes the row and opens that month; nothing is moved, and the admin
  // still confirms the month by hand.
  const studentOf = (invoiceId?: string) => invoices.find(i => i.id === invoiceId)?.student_id;
  const editStudent = studentOf(editingInvoice?.id);
  const reverseStudent = studentOf(reversingInvoice?.id);
  const editMonth = useTuitionMonthConfirmation(selectedMonth, !!editingInvoice, {
    studentIds: editStudent ? [editStudent] : [],
    onUseMonth: (m) => { setEditingInvoice(null); setSelectedMonth(m); },
  });
  const reverseMonth = useTuitionMonthConfirmation(selectedMonth, !!reversingInvoice, {
    studentIds: reverseStudent ? [reverseStudent] : [],
    onUseMonth: (m) => { setReversingInvoice(null); setReversalReason(""); setSelectedMonth(m); },
  });
  // Which ledger account the money went into or came out of: cash or bank.
  // Nothing is pre-selected: the admin chooses every time (a default would
  // book every unexamined edit to one account and skew the CASH/BANK split).
  // The edit form and the reversal dialog each have their own choice, and
  // both are cleared whenever one opens, so a choice never carries to another row.
  const [editMethod, setEditMethod] = useState("");
  const [reverseMethod, setReverseMethod] = useState("");
  // One key per bill (child + month) per attempt, kept outside this screen
  // (paymentKeys in src/lib/recordPayment.ts, review R-N2): a double click,
  // or a retry after no answer - even after leaving the screen and coming
  // back - records nothing more; another row never reuses it.
  const methodField = (id: string, value: string, onChange: (v: string) => void) => (
    <div className="space-y-1 text-left">
      <Label htmlFor={id} className="text-xs">Money in / out by (required)</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="min-h-hec-target w-full sm:w-56"><SelectValue placeholder="Choose cash or bank" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="Cash">Cash</SelectItem>
          <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
  const METHOD_REQUIRED = "Choose whether the money moved by cash or by bank transfer";

  useEffect(() => {
    loadInvoices();
  }, [selectedMonth]);

  // Set when the bills could not be read, so the table says so instead of
  // "No bills for this month". Display only; the read below is unchanged.
  const [loadFailed, setLoadFailed] = useState<string | null>(null);

  const loadInvoices = async () => {
    setLoading(true);
    setLoadFailed(null);
    try {
      const { data, error } = await supabase
        .from("invoices")
        .select(`
          *,
          students!inner(full_name)
        `)
        .eq("month", selectedMonth)
        .order("students(full_name)");

      if (error) throw error;
      // A child who left stays in their last month and is not listed in the
      // next one: an empty bill saved for a month they were not enrolled in
      // is left out. A bill holding a charge or a payment is always shown.
      const enrolled = await fetchEnrolledStudentIds(selectedMonth);
      setInvoices((data as Invoice[]).filter((bill) => billShownInMonth(bill, enrolled)));
      setLoadedAt(new Date());
    } catch (error: any) {
      toast.error(error.message);
      setLoadFailed(error?.message || "The bills could not be read");
    } finally {
      setLoading(false);
    }
  };

  const handleStartEdit = (invoice: Invoice) => {
    setEditMethod("");
    setEditError(null);
    setEditingInvoice({
      id: invoice.id,
      newValue: (invoice.recorded_payment || 0).toString(),
      reason: ""
    });
  };

  const handleCancelEdit = () => {
    setEditingInvoice(null);
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingInvoice) return;
    setEditError(null);
    if (!editMonth.confirmed) { toast.error("Confirm the tuition month before changing a payment"); setEditError({ lead: "Confirm the tuition month before changing a payment." }); return; }

    if (!editingInvoice.reason.trim()) {
      toast.error("Please provide a reason for this change");
      setEditError({ lead: "Write a reason for this change." });
      return;
    }
    if (!editMethod) { toast.error(METHOD_REQUIRED); setEditError({ lead: `${METHOD_REQUIRED}.` }); return; }

    setLoading(true);
    try {
      const newValue = parseInt(editingInvoice.newValue);
      if (!Number.isFinite(newValue) || newValue < 0) throw new Error("Enter the recorded payment as a whole number, 0 or more");

      // Get the current invoice to capture the old value
      const invoice = invoices.find(inv => inv.id === editingInvoice.id);
      if (!invoice) throw new Error("Invoice not found");

      // The month written is the month the admin confirmed, never another.
      if (invoice.month !== selectedMonth) throw new Error("This bill is not for the month shown; reload and try again");
      const oldValue = invoice.recorded_payment || 0;
      if (newValue === oldValue) { toast.info("The recorded payment is unchanged"); setEditingInvoice(null); return; }

      // The change is money in (a payment) or money back out (a correction),
      // recorded by record-payment in the payments list, the ledger and the
      // bill together (D5 G-1), against the figure this screen showed. It
      // labels the bill by the one rule and writes the audit row.
      const attempt = {
        studentId: invoice.student_id, month: selectedMonth,
        kind: newValue > oldValue ? "payment" as const : "correction" as const, amount: Math.abs(newValue - oldValue),
      };
      // An earlier try of exactly this change got no answer (review N-2).
      const waiting = paymentKeys.pending(attempt);
      const saved = await recordPayment(supabase, {
        studentId: invoice.student_id,
        month: selectedMonth,
        kind: attempt.kind,
        amount: attempt.amount,
        method: editMethod,
        occurredAt: receiptDateToday(),
        memo: `Recorded Payment Manager: ${editingInvoice.reason.trim()}`.slice(0, 500),
        idempotencyKey: paymentKeys.keyFor(attempt),
        expectedRecorded: oldValue,
      });
      paymentKeys.settle(attempt, saved);
      if (!saved.ok) {
        // Nothing was recorded (the function says why); reload the list so the admin sees the bill as it is.
        // A duplicate of an unanswered earlier try: said plainly, with the deliberate way out (review N-2).
        if (saved.duplicate && waiting) {
          toast.error(waitingDuplicateMessage(attempt, invoice.students?.full_name), {
            duration: 30_000,
            action: { label: DIFFERENT_PAYMENT_LABEL, onClick: () => paymentKeys.forget(attempt) },
          });
        } else {
          toast.error(saved.message);
        }
        // A duplicate: an earlier try WAS recorded, only this repeat was refused. Answered:
        // refused with the function's reason. No answer: the key is kept, so saving the
        // same change again records it at most once.
        setEditError({
          tone: saved.duplicate || !saved.answered ? "warn" : undefined,
          lead: saved.duplicate
            ? "Already recorded by an earlier try, so not recorded again."
            : saved.answered ? "Not recorded." : "No answer from the server.",
          detail: saved.duplicate && waiting ? waitingDuplicateMessage(attempt, invoice.students?.full_name) : saved.message,
        });
        loadInvoices();
        return;
      }

      toast.success("Recorded payment updated successfully");
      // only money coming in is "Recorded"; a correction back out gets no seal
      if (attempt.kind === "payment") showSeal("Recorded");
      setEditingInvoice(null);

      // Invalidate React Query caches
      queryClient.invalidateQueries({ queryKey: ["student-tuition", invoice.student_id, invoice.month] });
      queryClient.invalidateQueries({ queryKey: ["admin-tuition"] });
      queryClient.invalidateQueries({ queryKey: ["payment-checks", invoice.month] });
      // The admin home's balances and the Finance overview too (C5, R8-ADMIN H7).
      invalidateAdminHomeAfterPayment(queryClient);

      loadInvoices();
    } catch (error: any) {
      toast.error(error.message);
      setEditError({ lead: "It did not work.", detail: error?.message });
    } finally {
      setLoading(false);
    }
  };

  const handleReversePayment = async () => {
    // Display only: the same words as each toast below, kept inside the dialog (DS s.14).
    setReverseError(null);
    if (!reverseMonth.confirmed) { toast.error("Confirm the tuition month before reversing a payment"); setReverseError({ lead: "Confirm the tuition month before reversing a payment." }); return; }
    if (!reversingInvoice || !reversalReason.trim()) {
      toast.error("Please provide a reason for this reversal");
      setReverseError({ lead: "Write a reason for this reversal." });
      return;
    }
    if (!reverseMethod) { toast.error(METHOD_REQUIRED); setReverseError({ lead: `${METHOD_REQUIRED}.` }); return; }

    setLoading(true);
    try {
      const invoice = invoices.find(inv => inv.id === reversingInvoice.id);
      if (!invoice) throw new Error("Invoice not found");

      if (invoice.month !== selectedMonth) throw new Error("This bill is not for the month shown; reload and try again");
      const current = invoice.recorded_payment || 0;
      if (current <= 0) { toast.info("This bill records no payment to reverse"); setReversingInvoice(null); return; }

      // Back to 0: a correction of everything the bill records, through
      // record-payment (payments list, ledger and bill together, D5 G-1),
      // against the figure this screen showed.
      const attempt = { studentId: invoice.student_id, month: selectedMonth, kind: "correction" as const, amount: current };
      // An earlier try of exactly this change got no answer (review N-2).
      const waiting = paymentKeys.pending(attempt);
      const saved = await recordPayment(supabase, {
        studentId: invoice.student_id,
        month: selectedMonth,
        kind: "correction",
        amount: current,
        method: reverseMethod,
        occurredAt: receiptDateToday(),
        memo: `Reversal (Recorded Payment Manager): ${reversalReason.trim()}`.slice(0, 500),
        idempotencyKey: paymentKeys.keyFor(attempt),
        expectedRecorded: current,
      });
      paymentKeys.settle(attempt, saved);
      if (!saved.ok) {
        // Nothing was recorded (the function says why); reload the list so the admin sees the bill as it is.
        // A duplicate of an unanswered earlier try: said plainly, with the deliberate way out (review N-2).
        if (saved.duplicate && waiting) {
          toast.error(waitingDuplicateMessage(attempt, invoice.students?.full_name), {
            duration: 30_000,
            action: { label: DIFFERENT_PAYMENT_LABEL, onClick: () => paymentKeys.forget(attempt) },
          });
        } else {
          toast.error(saved.message);
        }
        setReverseError({
          lead: "It did not work.",
          detail: saved.duplicate && waiting
            ? waitingDuplicateMessage(attempt, invoice.students?.full_name)
            : saved.message,
        });
        loadInvoices();
        return;
      }

      toast.success("Recorded payment reversed successfully");
      setReversingInvoice(null);
      setReversalReason("");

      // Invalidate React Query caches
      queryClient.invalidateQueries({ queryKey: ["student-tuition", invoice.student_id, invoice.month] });
      queryClient.invalidateQueries({ queryKey: ["admin-tuition"] });
      queryClient.invalidateQueries({ queryKey: ["payment-checks", invoice.month] });
      // The admin home's balances and the Finance overview too (C5, R8-ADMIN H7).
      invalidateAdminHomeAfterPayment(queryClient);

      loadInvoices();
    } catch (error: any) {
      toast.error(error.message);
      setReverseError({ lead: "It did not work.", detail: error?.message });
    } finally {
      setLoading(false);
    }
  };

  const generateMonthOptions = () => {
    // Twelve months back, two ahead, in Hanoi's calendar (the old list was
    // built with toISOString and shifted a month in UTC+7).
    const now = dayjs().tz().startOf("month");
    const options: string[] = [];
    for (let i = -12; i <= 2; i++) options.push(now.add(i, "month").format("YYYY-MM"));
    if (!options.includes(selectedMonth)) options.push(selectedMonth);
    return options.sort().reverse();
  };
  const monthLabel = dayjs(`${selectedMonth}-01`).format("MMMM YYYY");

  // Each row's findings, by student: a bill's own checks and the checks on
  // that child's payments this month.
  const findingsByStudent = useMemo(() => {
    const m = new Map<string, Finding[]>();
    if (checks.data?.month !== selectedMonth) return m;
    for (const f of checks.data.checks.findings) {
      if (!f.studentId) continue;
      m.set(f.studentId, [...(m.get(f.studentId) ?? []), f]);
    }
    return m;
  }, [checks.data, selectedMonth]);

  // What the table may show: only bills of the month selected, and none at all
  // when that month's read failed (R1 M3: October's rows sat under November's
  // error). Display only; `invoices` and every handler that reads it are unchanged.
  const monthInvoices = useMemo(
    () => (loadFailed ? [] : invoices.filter((inv) => inv.month === selectedMonth)),
    [invoices, loadFailed, selectedMonth],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthInvoices.filter((inv) => {
      if (q && !inv.students.full_name.toLowerCase().includes(q)) return false;
      const label = inv.status === "credit" ? "credit" : invoicePaidLabel(inv);
      const flags = (findingsByStudent.get(inv.student_id) ?? []).filter((f) => f.severity !== "note");
      switch (filter) {
        case "flagged": return flags.length > 0;
        case "owing": return monthPayable(inv) - (inv.recorded_payment || 0) > 0;
        case "partial": return label === "partial";
        case "paid": return label === "paid";
        default: return true;
      }
    });
  }, [monthInvoices, search, filter, findingsByStudent]);
  const flaggedCount = monthInvoices.filter((inv) => (findingsByStudent.get(inv.student_id) ?? []).some((f) => f.severity !== "note")).length;

  // A change that did not record, said under the edit form (both forms). Display only.
  const editErrorPanel = editError && !loading ? (
    <div
      role="alert"
      className={`break-words rounded-hec-md border p-3 text-left text-hec-small ${editError.tone === "warn" ? "border-hec-warn/30 bg-hec-warn-tint" : "border-hec-danger/30 bg-hec-danger-tint"}`}
    >
      <p className={`font-medium ${editError.tone === "warn" ? "text-hec-warn" : "text-hec-danger"}`}>{editError.lead}</p>
      {editError.detail ? <p className="mt-1 text-hec-ink-soft">{editError.detail}</p> : null}
    </div>
  ) : null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          {/* No "$" icon on a VND screen (R6 "what it would take"). */}
          <CardTitle>Recorded payments</CardTitle>
          <CardDescription>
            What each bill records as paid this month, checked against its payments and the ledger. A correction goes through
            record-payment, which writes the payments list, the ledger and the bill together.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="recorded-payment-month">Month</Label>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger id="recorded-payment-month" className="w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {generateMonthOptions().map(month => (
                    <SelectItem key={month} value={month}>
                      {dayjs(month + "-01").format("MMMM YYYY")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
              {/* How fresh the list is: read once per month and on Re-check (C1). */}
              {!loadFailed && loadedAt && monthInvoices.length > 0 && (
                <span className="text-hec-caption tabular-nums text-hec-ink-soft">
                  Bills as read at {dayjs(loadedAt).tz().format("HH:mm")}
                </span>
              )}
              <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => { loadInvoices(); checks.refetch(); }} disabled={loading || checks.isFetching}>
                {checks.isFetching ? "Checking…" : "Re-check"}
              </Button>
            </div>
          </div>

          {/* A month with a closing copy: these are today's figures, not the copy (C3, R6
              Major 1), said once above the tiles, with the way to the copy. */}
          {checks.data?.month === selectedMonth && hasClosingCopy && (
            <p role="note" className="max-w-prose text-hec-small text-hec-ink-soft">
              {RECORDED_TILE.closedLine(monthLabel, copySavedOn)}{" "}
              <TextLink to={`/admin?tab=finance&sub=summary&month=${encodeURIComponent(selectedMonth)}`} arrow>
                {RECORDED_TILE.closedLink(monthLabel)}
              </TextLink>
            </p>
          )}
          {checks.data?.month === selectedMonth && monthCopy.isError && (
            <p role="note" className="max-w-prose text-hec-small text-hec-ink-soft">{RECORDED_TILE.closedUnknown(monthLabel)}</p>
          )}
          {/* A Re-check failed after an earlier read worked (C3, R6 Minor 4): the earlier
              totals stay, said to be old, with Retry; never shown as fresh. */}
          {checks.isError && checks.data?.month === selectedMonth && (
            <div role="alert" className="max-w-prose rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small">
              <p className="flex items-start gap-2 font-medium text-hec-warn">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  {RECORDED_TILE.staleTitle(checks.dataUpdatedAt ? dayjs(checks.dataUpdatedAt).tz().format("HH:mm") : null)}
                </span>
              </p>
              <p className="mt-1 text-hec-ink-soft">{RECORDED_TILE.staleBody}</p>
              <Button variant="outline" size="sm" className="mt-3 min-h-hec-target" onClick={() => { void checks.refetch(); }} disabled={checks.isFetching}>
                {checks.isFetching ? "Checking…" : "Retry"}
              </Button>
            </div>
          )}

          {checks.data?.month === selectedMonth ? (
            <>
              <MonthMoneyTiles totals={checks.data.totals} month={selectedMonth} closed={hasClosingCopy} />
              <PaymentChecksPanel
                checks={checks.data.checks}
                names={checks.data.names}
                monthLabel={monthLabel}
                onSelectStudent={(id) => { setFilter("all"); setSearch(checks.data?.names.get(id) ?? ""); }}
              />
            </>
          ) : checks.isError ? (
            <ErrorState
              title="The month's totals and checks could not be loaded"
              body={`Nothing was changed. ${(checks.error as Error)?.message ?? ""}`}
              onRetry={() => { void checks.refetch(); }}
              retrying={checks.isFetching}
            />
          ) : (
            <Loading size="sm" className="py-4" />
          )}

          {loadFailed && !loading ? (
            <ErrorState
              title={`The bills for ${monthLabel} could not be loaded`}
              body={`Nothing was changed. No bill is listed until the month loads, so this does not mean there are none. ${loadFailed}`}
              onRetry={() => { loadInvoices(); }}
              retrying={loading}
            />
          ) : null}

          {/* The table's own filters, just above it (C2, R5 Major 9): the month's figures
              come first, on a phone within the first screen. Same controls, same state. */}
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-2">
              <Label htmlFor="rpm-search">Student</Label>
              <Input id="rpm-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name" className="w-[200px]" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rpm-filter">Show</Label>
              <Select value={filter} onValueChange={(v) => setFilter(v as RowFilter)}>
                <SelectTrigger id="rpm-filter" className="w-[190px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All bills ({monthInvoices.length})</SelectItem>
                  <SelectItem value="flagged">Flagged ({flaggedCount})</SelectItem>
                  <SelectItem value="owing">Still owing</SelectItem>
                  <SelectItem value="partial">Partly paid</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Below xl (1280 px): the same rows as a list, each label above its value,
              with the same buttons and the same edit form. Only one of the two forms is
              mounted, so the edit fields exist once. Display only. */}
          {isMobile ? (
            loadFailed && !loading ? null : loading && monthInvoices.length === 0 ? (
              <Loading size="sm" className="py-6" />
            ) : rows.length === 0 ? (
              <p className="py-4 text-center text-hec-small text-hec-ink-soft">
                {monthInvoices.length === 0 ? `No bills for ${monthLabel}` : "No bills match this filter"}
              </p>
            ) : (
              <RowList aria-label={`Recorded payments, ${monthLabel}`}>
                {rows.map((invoice) => {
                  const isEditing = editingInvoice?.id === invoice.id;
                  const recordedPayment = invoice.recorded_payment || 0;
                  const payable = monthPayable(invoice);
                  const left = payable - recordedPayment;
                  const label = invoice.status === "credit" ? "credit" : invoicePaidLabel(invoice);
                  const flags = findingsByStudent.get(invoice.student_id) ?? [];
                  const name = invoice.students.full_name;
                  return (
                    <RowItem
                      key={invoice.id}
                      title={name}
                      trailing={
                        <Badge variant={labelVariant(label)}>
                          {label === "issued" ? "unpaid" : label}
                        </Badge>
                      }
                      fields={[
                        {
                          label: "Charged",
                          // The same base and carry lines the table shows under its figures (R2 m8).
                          value: (
                            <>
                              {formatVND(invoice.total_amount)}
                              {(invoice.discount_amount || 0) > 0 && (
                                <span className="block text-hec-caption text-hec-ink-soft">base {formatVND(invoice.base_amount)}</span>
                              )}
                            </>
                          ),
                          numeric: true,
                        },
                        {
                          label: "Payable",
                          value: (
                            <>
                              {formatVND(payable)}
                              {payable !== (invoice.total_amount || 0) && (
                                <span className="block text-hec-caption text-hec-ink-soft">
                                  {(invoice.carry_in_debt || 0) > 0 ? `+${formatVND(invoice.carry_in_debt)} debt ` : ""}
                                  {(invoice.carry_in_credit || 0) > 0 ? `−${formatVND(invoice.carry_in_credit)} credit` : ""}
                                </span>
                              )}
                            </>
                          ),
                          numeric: true,
                        },
                        { label: "Recorded", value: formatVND(recordedPayment), numeric: true },
                        { label: "Left to pay", value: left > 0 ? formatVND(left) : left < 0 ? `${formatVND(-left)} ahead` : "—", numeric: true },
                      ]}
                      actions={
                        <div className="w-full space-y-3">
                          <div className="flex flex-wrap gap-1">
                            {flags.length === 0 ? (
                              <span className="text-hec-caption text-hec-ink-soft">
                                {checks.data?.month === selectedMonth ? "Checks: OK" : "Checks: not loaded yet"}
                              </span>
                            ) : (
                              flags.map((f, i) => (
                                <Badge key={`${f.kind}-${i}`} variant={SEVERITY_BADGE[f.severity]} className="whitespace-normal">
                                  {CHECK_INFO[f.kind].title}
                                </Badge>
                              ))
                            )}
                          </div>
                          {isEditing ? (
                            <div className="space-y-3">
                              {editMonth.field}
                              {methodField("rpm-edit-method", editMethod, setEditMethod)}
                              <Input
                                type="number"
                                inputMode="numeric"
                                aria-label={`New recorded payment for ${name}, in đồng`}
                                value={editingInvoice.newValue}
                                onChange={(e) => setEditingInvoice({ ...editingInvoice, newValue: e.target.value })}
                                className="text-hec-body tabular-nums"
                              />
                              <Textarea
                                aria-label={`Reason for changing ${name}'s recorded payment (required)`}
                                placeholder="Reason for change (required)"
                                value={editingInvoice.reason}
                                onChange={(e) => setEditingInvoice({ ...editingInvoice, reason: e.target.value })}
                                className="text-hec-body"
                                rows={2}
                              />
                              {editErrorPanel}
                              <div className="flex flex-col-reverse gap-2">
                                <Button variant="outline" className="min-h-hec-target w-full" onClick={handleCancelEdit}>
                                  Close without saving
                                </Button>
                                <Button className="min-h-hec-target w-full" onClick={handleSaveEdit} disabled={loading}>
                                  {loading ? "Saving..." : "Save the recorded payment"}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              <Button variant="outline" className="min-h-hec-target gap-2" onClick={() => handleStartEdit(invoice)}>
                                <Edit2 className="h-4 w-4" aria-hidden="true" />
                                Change
                              </Button>
                              {recordedPayment > 0 && (
                                <Button
                                  variant="destructive-quiet"
                                  className="min-h-hec-target gap-2"
                                  onClick={() => {
                                    setReverseMethod("");
                                    setReverseError(null);
                                    setReversingInvoice({ id: invoice.id, currentValue: recordedPayment });
                                  }}
                                  aria-label={`Reverse the recorded payment of ${formatVND(recordedPayment)} for ${name}`}
                                >
                                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                                  Reverse
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      }
                    />
                  );
                })}
              </RowList>
            )
          ) : (
            // From xl: the Aurelia table parts. Figures sit in TdNum (right,
            // tabular, never wrapped, R2 Major 3); names wrap whole in Td.
            <Table caption={`Recorded payments, ${monthLabel}`}>
              <Thead>
                <Tr className="text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                  <Th className="align-bottom">Student</Th>
                  <Th numeric className="align-bottom">Charged</Th>
                  <Th numeric className="align-bottom">Payable</Th>
                  <Th numeric className="align-bottom">Recorded</Th>
                  <Th numeric className="align-bottom">Left to pay</Th>
                  <Th className="align-bottom">Status</Th>
                  <Th className="align-bottom">Checks</Th>
                  <Th numeric className="align-bottom pr-6">Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                {loadFailed && !loading ? (
                  <Tr>
                    <Td colSpan={8} className="text-center text-hec-ink-soft">
                      The bills for {monthLabel} could not be loaded (see above).
                    </Td>
                  </Tr>
                ) : loading && monthInvoices.length === 0 ? (
                  <Tr>
                    <Td colSpan={8} className="text-center text-hec-ink-soft">
                      <Loading size="sm" className="py-6" />
                    </Td>
                  </Tr>
                ) : rows.length === 0 ? (
                  <Tr>
                    <Td colSpan={8} className="text-center text-hec-ink-soft">
                      {monthInvoices.length === 0
                        ? `No bills for ${monthLabel}`
                        : "No bills match this filter"}
                    </Td>
                  </Tr>
                ) : (
                  rows.map((invoice) => {
                    const isEditing = editingInvoice?.id === invoice.id;
                    const recordedPayment = invoice.recorded_payment || 0;
                    const payable = monthPayable(invoice);
                    const left = payable - recordedPayment;
                    // The label by the one rule (src/lib/invoiceStatus.ts); an admin's credit stays.
                    const label = invoice.status === "credit" ? "credit" : invoicePaidLabel(invoice);
                    const flags = findingsByStudent.get(invoice.student_id) ?? [];
                    const hasError = flags.some((f) => f.severity === "error");

                    return (
                      <Tr key={invoice.id} className={hasError ? "bg-hec-danger-tint/40" : ""}>
                        <Td className="min-w-[10rem] font-medium">
                          {invoice.students.full_name}
                        </Td>
                        <TdNum>
                          {formatVND(invoice.total_amount)}
                          {(invoice.discount_amount || 0) > 0 && (
                            <div className="text-hec-caption text-hec-ink-soft">base {formatVND(invoice.base_amount)}</div>
                          )}
                        </TdNum>
                        <TdNum>
                          {formatVND(payable)}
                          {payable !== (invoice.total_amount || 0) && (
                            <div className="text-hec-caption text-hec-ink-soft">
                              {(invoice.carry_in_debt || 0) > 0 ? `+${formatVND(invoice.carry_in_debt)} debt ` : ""}
                              {(invoice.carry_in_credit || 0) > 0 ? `−${formatVND(invoice.carry_in_credit)} credit` : ""}
                            </div>
                          )}
                        </TdNum>
                        {/* Td, not TdNum: while editing the cell holds the month confirmation, whose words must wrap; the figure itself never does. */}
                        <Td className="text-right tabular-nums">
                          {isEditing ? (
                            <div className="space-y-2">
                              {editMonth.field}
                              {methodField("rpm-edit-method", editMethod, setEditMethod)}
                              <Input
                                type="number"
                                inputMode="numeric"
                                aria-label={`New recorded payment for ${invoice.students.full_name}, in đồng`}
                                value={editingInvoice.newValue}
                                onChange={(e) => setEditingInvoice({ 
                                  ...editingInvoice, 
                                  newValue: e.target.value 
                                })}
                                className="w-32 text-hec-body tabular-nums"
                              />
                              <Textarea
                                aria-label={`Reason for changing ${invoice.students.full_name}'s recorded payment (required)`}
                                placeholder="Reason for change (required)"
                                value={editingInvoice.reason}
                                onChange={(e) => setEditingInvoice({ 
                                  ...editingInvoice, 
                                  reason: e.target.value 
                                })}
                                className="text-xs"
                                rows={2}
                              />
                              {editErrorPanel}
                            </div>
                          ) : (
                            <span className={`whitespace-nowrap ${hasError ? "font-semibold text-hec-ink" : ""}`}>
                              {formatVND(recordedPayment)}
                            </span>
                          )}
                        </Td>
                        {/* Ink, not red or green: "left to pay" this month is not overdue, and "ahead" is not "fully paid" (DS s.14). */}
                        <TdNum className={left > 0 ? "text-hec-ink" : "text-hec-ink-soft"}>
                          {left > 0 ? formatVND(left) : left < 0 ? `${formatVND(-left)} ahead` : "—"}
                        </TdNum>
                        <Td>
                          <Badge variant={labelVariant(label)} className="whitespace-nowrap">
                            {label === "issued" ? "unpaid" : label}
                          </Badge>
                        </Td>
                        <Td>
                          <div className="flex max-w-[16rem] flex-wrap gap-1">
                            {flags.length === 0 ? (
                              <span className="text-xs text-hec-ink-soft">{checks.data?.month === selectedMonth ? "OK" : "…"}</span>
                            ) : (
                              flags.map((f, i) => (
                                <Badge key={`${f.kind}-${i}`} variant={SEVERITY_BADGE[f.severity]} title={f.detail} className="whitespace-nowrap">
                                  {CHECK_INFO[f.kind].title}
                                </Badge>
                              ))
                            )}
                          </div>
                        </Td>
                        <Td className="pr-6 text-right">
                          {isEditing ? (
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost" className="min-h-hec-target min-w-hec-target"
                                onClick={handleSaveEdit}
                                disabled={loading}
                                aria-label={loading ? "Saving..." : `Save the new recorded payment for ${invoice.students.full_name}`}
                              >
                                <Save className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost" className="min-h-hec-target min-w-hec-target"
                                onClick={handleCancelEdit}
                                aria-label={`Close the edit without saving, ${invoice.students.full_name}`}
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex gap-1 justify-end">
                              <Button
                                size="sm"
                                variant="ghost" className="min-h-hec-target min-w-hec-target"
                                onClick={() => handleStartEdit(invoice)}
                                aria-label={`Change the recorded payment for ${invoice.students.full_name}`}
                              >
                                <Edit2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                              {recordedPayment > 0 && (
                                <Button
                                  size="sm"
                                  variant="ghost" className="min-h-hec-target min-w-hec-target"
                                  onClick={() => {
                                    setReverseMethod("");
                                    setReverseError(null);
                                    setReversingInvoice({
                                      id: invoice.id,
                                      currentValue: recordedPayment
                                    });
                                  }}
                                  title="Reverse recorded payment"
                                  aria-label={`Reverse the recorded payment of ${formatVND(recordedPayment)} for ${invoice.students.full_name}`}
                                >
                                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                                </Button>
                              )}
                            </div>
                          )}
                        </Td>
                      </Tr>
                    );
                  })
                )}
              </Tbody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* The dialog stays open until record-payment answers: the reverse
          button is a plain Button (an AlertDialogAction closed it on click,
          before the answer), and it cannot be dismissed while the request
          runs. The handler itself closes it on success, as before. */}
      <AlertDialog
        open={!!reversingInvoice}
        onOpenChange={(open) => { if (!open && !loading) setReversingInvoice(null); }}
      >
        <AlertDialogContent className="grid-cols-[minmax(0,1fr)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              Reverse the recorded payment for{" "}
              {(invoices.find((i) => i.id === reversingInvoice?.id) as any)?.students?.full_name ?? "this student"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {monthLabel} tuition. The recorded payment of{" "}
              <span className="whitespace-nowrap font-medium tabular-nums text-hec-ink">
                {formatVND(invoices.find((i) => i.id === reversingInvoice?.id)?.recorded_payment ?? reversingInvoice?.currentValue)}
              </span>{" "}
              goes back to 0. A correction does not delete the payment; it is a new line that undoes it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
            <p className="font-medium text-hec-danger">What will change</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>The bill records 0 paid for {monthLabel}, so what was paid shows as owed again.</li>
              <li>A correction for the same amount is added to the payments list and the ledger, by the method you choose.</li>
            </ul>
          </div>
          <div className="space-y-3 py-2">
            {reverseMonth.field}
            {methodField("rpm-reverse-method", reverseMethod, setReverseMethod)}
            <div className="space-y-1">
              <Label htmlFor="rpm-reverse-reason">Reason for reversal (required)</Label>
              <Textarea
                id="rpm-reverse-reason"
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                placeholder="Explain why this recorded payment is being reversed (e.g., money returned to parents, accounting error)..."
                rows={3}
                className="text-hec-body"
                aria-describedby="rpm-reverse-requirements"
              />
              <p id="rpm-reverse-requirements" className="text-hec-caption text-hec-ink-soft">
                Confirm the month, choose cash or bank and write a reason before reversing.
              </p>
            </div>
          </div>
          {reverseError && !loading && (
            <div role="alert" className="break-words rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
              <p className="font-medium text-hec-danger">{reverseError.lead}</p>
              {reverseError.detail ? <p className="mt-1 text-hec-ink-soft">{reverseError.detail}</p> : null}
            </div>
          )}
          <AlertDialogFooter className="sm:flex-wrap">
            <AlertDialogCancel autoFocus disabled={loading} onClick={() => setReversalReason("")}>Keep the payment</AlertDialogCancel>
            <Button
              variant="destructive"
              className="w-full sm:w-auto"
              onClick={handleReversePayment}
              disabled={!reversalReason.trim() || !reverseMethod || loading}
            >
              {loading ? "Reversing..." : "Reverse the payment"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
