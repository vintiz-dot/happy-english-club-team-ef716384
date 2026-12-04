import { useState, useEffect, useMemo, useRef } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Users, ArrowDown, Check, AlertCircle, Loader2, Wallet, ChevronDown, RotateCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { formatVND } from "@/lib/money";
import { dayjs, monthKey, todayKey } from "@/lib/date";
import { useTuitionMonthConfirmation } from "./TuitionMonthConfirmation";
import { showSeal } from "@/components/fx/showSeal";
import { ErrorState, StatusBadge, TextLink } from "@/components/aurelia";
import { FAMILY_BALANCES, FAMILY_BATCH_RUN, FAMILY_PAYMENT_BALANCE, joinNames } from "@/lib/copy/finance";
import { familyBalanceMove, familyBalanceSince, newReadPause, retryAfterSeconds, type BalanceRead } from "@/lib/familyBalanceRead";
import { readChildBalance, readChildBalances, useSecondsUntil, useWaitAnnouncement } from "./readFamilyBalances";
import { useAuth } from "@/hooks/useAuth";
import {
  PendingFamilyPaymentsPanel,
  REVEAL_HEADING_CLASS,
  invalidateAfterFamilyPayment,
  pendingHoldSentence,
  useDialogWarningFocus,
  useLeaveGuard,
  usePendingFamilyPayments,
} from "./PendingFamilyPayments";
import {
  FAMILY_PAYMENT_HOLD,
  FAMILY_PAYMENT_OUTCOME,
  FAMILY_PAYMENT_PENDING,
  FAMILY_PAYMENT_RETRY,
  FAMILY_PAYMENT_WAIT,
  FAMILY_PAYMENT_WAIT_WHEN,
  afterLookupAnswer,
  afterResend,
  familiesHeldByRuns,
  familiesWithKeptPayments,
  forgetInFlight,
  forgottenSinceSent,
  functionErrorBody,
  holdFamily,
  holdsAfter,
  isHeld,
  isWaitAnswer,
  monthsInWords,
  newRetryKey,
  readBatchRuns,
  readFamilyPaymentError,
  readGuard,
  readShownInFlight,
  recordedHref,
  releaseFamily,
  releaseMonth,
  rememberInFlight,
  retryKeyLookup,
  sessionGuardStorage,
  inFlightStorage,
  settlesInFlight,
  statusOfFunctionError,
  touchInFlight,
  waitSentence,
  waitUnlessStopped,
  writeGuard,
  type FamilyPaymentOutcome,
} from "@/lib/familyPaymentGuard";

/** How many times Retry's key lookup waits for the function's limit (10 a minute) before it says to wait (C9, R12-FINANCE Minor 4). */
const LOOKUP_MAX_WAITS = 3;

/** An amount inside a sentence, never broken between its digits and ₫ (money is never cut). */
const nbspVND = (n: number) => formatVND(n).replace(" ", "\u00A0");

/**
 * What the balance read again at Record came to, when it was not the balance shown (C10, R13-FINANCE Major 1): nothing was
 * sent. `was` / `now` are the family's debt as shown then and as read now (display only). Kept for its family and month.
 * C11 (R14-FINANCE Major 1): `way` is which way it moved (familyBalanceMove; null when that cannot be told): a fall holds the
 * family and month in this tab's guard until Recorded payments is checked; a rise or a change keeps Record off until the
 * person says they have checked the new balance (the box's button clears this). `by` is how much less the family owes now
 * and `amount` the amount the press was for (display only: "fell by exactly this payment's amount").
 */
interface BalanceCheck {
  familyId: string;
  month: string;
  verdict: "changed" | "unread";
  was: number | null;
  now: number | null;
  way: "fell" | "rose" | "moved" | null;
  by: number | null;
  amount: number;
}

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

/**
 * One child of the family and their balance as calculate-tuition answered it (C4, R7 Major 2).
 * `read` null = being read; `{ ok: false }` = could not be read: never a debt of 0.
 */
interface SiblingBalance {
  id: string;
  name: string;
  read: BalanceRead | null;
}

interface AllocationPreview {
  studentId: string;
  studentName: string;
  debt: number;
  applied: number;
  remaining: number;
  afterDebt: number;
}

/** Read children first, highest debt first (the function's own order); unread ones after, by name. */
function sortSiblings(list: SiblingBalance[]): SiblingBalance[] {
  return [...list].sort((a, b) => {
    const da = a.read?.ok ? a.read.debt : null;
    const db = b.read?.ok ? b.read.debt : null;
    if (da !== null && db !== null) return db - da;
    if (da !== null) return -1;
    if (db !== null) return 1;
    return a.name.localeCompare(b.name);
  });
}

const discountsOf = (read: BalanceRead | null): DiscountDetail[] =>
  read?.ok
    ? read.discounts.map((d: any) => ({ name: d?.name, type: d?.type, value: d?.value, amount: d?.amount, appliedToClass: d?.appliedToClass }))
    : [];

export function SmartFamilyPaymentModal({ open, onClose }: SmartFamilyPaymentModalProps) {
  const [loading, setLoading] = useState(false);
  // Why the last press did not record, said inside the dialog as well as the toast (C1).
  // Display only: cleared on the next press and on close. `month` is the month the press
  // was sent for (not the form's month now); `outcome` is the one reading both family
  // dialogs make of the function's answer (src/lib/familyPaymentGuard.ts, C3).
  // `wait`: a refusal that only asked to wait (429, C6 R9 Minor 8): said in amber, never as a fault.
  // `gone` (C9, R12-FINANCE Minor 5): Retry found the payment checked and forgotten in another tab: said once, with the link.
  // `until` (C10, R13-FINANCE Minor 5): when a wait (Record's 429, or Retry's key lookup asked to wait) is over, from the
  // server's own time; Record or Retry waits for it and the box counts down to it.
  const [submitError, setSubmitError] = useState<{ message: string; month: string; outcome: Exclude<FamilyPaymentOutcome, "recorded">; wait?: boolean; gone?: boolean; until?: number } | null>(null);
  const waitAgainSeconds = useSecondsUntil(submitError?.until ?? 0);
  // Which wait the last countdown was for: Record's (a 429 on the payment) or Retry's (its key lookup). C11 (R14-FINANCE,
  // the accessibility nit): kept past the moment the error is cleared (closing the dialog clears it), so the end of
  // Record's wait is never said in Retry's words.
  const waitWasRecord = useRef(false);
  if (submitError?.until !== undefined) waitWasRecord.current = submitError.wait === true;
  // Said once when such a wait starts and once when it ends (the countdown itself is drawn aria-hidden).
  const waitAgainSaid = useWaitAnnouncement(
    waitAgainSeconds > 0,
    waitWasRecord.current ? FAMILY_PAYMENT_WAIT_WHEN.started : FAMILY_PAYMENT_RETRY.retryWaitStarted,
    waitWasRecord.current ? FAMILY_PAYMENT_WAIT_WHEN.ended : FAMILY_PAYMENT_RETRY.retryNow,
  );
  // C10 (R13-FINANCE Major 1): the balance read again at Record was not the one shown (or could not be read): nothing was sent.
  const [balanceCheck, setBalanceCheck] = useState<BalanceCheck | null>(null);
  // While Record reads the balance again (nothing is sent yet): the button says so.
  const [checkingBalance, setCheckingBalance] = useState(false);
  // One press at a time: set synchronously at the press, so a second press (Enter in a field) during the read sends nothing.
  const pressing = useRef(false);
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
  // One family and month settled (a Retry or a payment found in flight answered recorded or deleted).
  const releaseHold = (familyId: string, month: string) => setHolds((prev) => releaseFamily(prev, familyId, month));
  // The press with no clear answer, as it was sent (its key included), while this dialog
  // stays open: Retry sends exactly this again (A35). Memory only: the memo may hold a name.
  // The same payment is also kept in this tab's storage, without the memo, from BEFORE it
  // was sent (C4): a lost tab finds it again when a dialog opens (PendingFamilyPayments).
  // `kept` (C8, R11-FINANCE Major 2): whether the payment was kept in this browser when it was sent (storage
  // allowed it). Only then can a Retry tell that another tab has checked and forgotten it since.
  const [unclear, setUnclear] = useState<{ familyId: string; month: string; body: Record<string, unknown> & { idempotencyKey: string; amount: number }; kept: boolean } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [loadingBalances, setLoadingBalances] = useState(false);
  const [families, setFamilies] = useState<Family[]>([]);
  // The family list's read (C4, R7 Major 2): a failed read is said, never "none found".
  const [familiesState, setFamiliesState] = useState<"loading" | "ready" | "failed">("loading");
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>("");
  const [siblings, setSiblings] = useState<SiblingBalance[]>([]);
  // The family's children could not be read at all (the students read failed).
  const [childrenFailed, setChildrenFailed] = useState(false);
  // While calculate-tuition asks to wait (429), until when (display only).
  const [waitUntil, setWaitUntil] = useState(0);
  const waitSeconds = useSecondsUntil(waitUntil);
  // Said once when a wait starts and once when it ends, never each second (C5, R8 Minor 7).
  const waitSaid = useWaitAnnouncement(waitSeconds > 0, FAMILY_BALANCES.waitStarted, FAMILY_BALANCES.waitEnded);
  const pauseRef = useRef(newReadPause(setWaitUntil));
  // The signed-in admin (C5, R8 Major 1): a payment kept in flight is theirs, and only theirs are shown.
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Each family or month read gets a number; an answer to an older one is dropped.
  const balanceRun = useRef(0);
  // The receipt date starts as today in Hanoi (todayKey), never the UTC day: between 00:00 and 07:00
  // Hanoi the UTC day is yesterday, and on the 1st last month (C7, R10-FINANCE Minor 1). The default it
  // was last given, so a dialog opened on a later day moves it on unless the admin typed a date.
  const dateDefault = useRef(todayKey());

  const [formData, setFormData] = useState({
    amount: "",
    method: "Bank Transfer",
    occurredAt: dateDefault.current,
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

  /**
   * C9 (R12-FINANCE Minor 4): Retry's key lookup, paced on the function's limit like every payment (a 429 is answered
   * before anything is read: wait the server's time, then ask again; at most LOOKUP_MAX_WAITS times). A lookup writes
   * nothing and sends no payment. The wait is shown in the held box and said once at its start and end; it ends, sending
   * nothing more, when the dialog is closed or left. A 429 after every wait is thrown as it came (read as a wait).
   */
  const [lookupWaitUntil, setLookupWaitUntil] = useState(0);
  const lookupWaitSeconds = useSecondsUntil(lookupWaitUntil);
  const lookupWaitSaid = useWaitAnnouncement(lookupWaitSeconds > 0, FAMILY_PAYMENT_RETRY.lookupWaitStarted, FAMILY_PAYMENT_RETRY.lookupWaitEnded);
  const openNow = useRef(open);
  openNow.current = open;
  useEffect(() => {
    openNow.current = open;
    return () => { openNow.current = false; };
  }, [open]);
  const lookupWithPace = async (key: string) => {
    for (let waits = 0; ; waits++) {
      try {
        return await sendSmartFamilyPayment(retryKeyLookup(key));
      } catch (e: any) {
        if (e?.status !== 429 || waits >= LOOKUP_MAX_WAITS || !openNow.current) throw e;
        const seconds = retryAfterSeconds(429, e?.body ?? null) ?? 30;
        setLookupWaitUntil(Date.now() + seconds * 1000);
        const stopped = await waitUnlessStopped(seconds * 1000, () => !openNow.current);
        setLookupWaitUntil(0);
        if (stopped) throw e;
      }
    }
  };

  // The dialog's first focus: the warning at the top, else the title; never the month field
  // further down with the warning scrolled away above it (C6, R9 Major 1).
  const warningFocus = useDialogWarningFocus(open);

  // Payments sent before this page was left (C4, R7 Major 3): asked about with their own
  // keys each time the dialog opens; Send again uses the same key.
  const pending = usePendingFamilyPayments({
    open,
    userId,
    send: sendSmartFamilyPayment,
    nameOf: (id) => families.find((f) => f.id === id)?.name ?? null,
    onSettled: (entry) => releaseHold(entry.familyId, entry.month),
    queryClient,
  });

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
      // Opened on a later day than the form was last reset (a tab left open overnight): today's date,
      // unless the admin typed one. Display default only; what is sent is the field as shown.
      const was = dateDefault.current;
      const today = todayKey();
      dateDefault.current = today;
      setFormData((prev) => (prev.occurredAt === was ? { ...prev, occurredAt: today } : prev));
    }
  }, [open]);

  // Load sibling balances when family selected
  useEffect(() => {
    // C10 (R13-FINANCE Major 1): what the last press found about another family's or month's balance goes with it.
    setBalanceCheck(null);
    if (selectedFamilyId) {
      loadSiblingBalances();
    } else {
      balanceRun.current += 1;
      setSiblings([]);
      setChildrenFailed(false);
      setLoadingBalances(false);
    }
  }, [selectedFamilyId, formData.month]);

  const loadFamilies = async () => {
    setFamiliesState("loading");
    try {
      // Get families with 2+ active students
      const { data: studentsData, error } = await supabase
        .from("students")
        .select("family_id, families(id, name)")
        .eq("is_active", true)
        .not("family_id", "is", null);

      if (error || !studentsData) {
        setFamilies([]);
        setFamiliesState("failed");
        return;
      }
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
      setFamiliesState("ready");
    } catch {
      setFamilies([]);
      setFamiliesState("failed");
    }
  };

  const loadSiblingBalances = async () => {
    const run = ++balanceRun.current;
    const month = formData.month;
    // The previous family's or month's balances go at once: nothing (Settle All, the preview,
    // Record) may be worked out from them while the new ones are read (C4 review).
    setSiblings([]);
    setLoadingBalances(true);
    setChildrenFailed(false);
    try {
      const { data: studentsData, error } = await supabase
        .from("students")
        .select("id, full_name")
        .eq("family_id", selectedFamilyId)
        .eq("is_active", true)
        .order("full_name");
      if (run !== balanceRun.current) return;

      if (error) {
        setSiblings([]);
        setChildrenFailed(true);
        return;
      }
      if (!studentsData || studentsData.length === 0) {
        setSiblings([]);
        return;
      }

      // A few at a time, waiting when the tuition function asks to (C4, R7 Major 2). A
      // failed read stays a failed read: never a debt of 0.
      const reads = await readChildBalances(studentsData.map((s) => s.id), month, pauseRef.current);
      if (run !== balanceRun.current) return;
      setSiblings(sortSiblings(studentsData.map((s, i) => ({ id: s.id, name: s.full_name, read: reads[i] }))));
    } catch {
      if (run === balanceRun.current) {
        setSiblings([]);
        setChildrenFailed(true);
      }
    } finally {
      if (run === balanceRun.current) setLoadingBalances(false);
    }
  };

  /** Read one child's balance again (the row's Read again). */
  const rereadChild = async (id: string) => {
    const run = balanceRun.current;
    const month = formData.month;
    setSiblings((prev) => prev.map((s) => (s.id === id ? { ...s, read: null } : s)));
    const read = await readChildBalance(id, month, pauseRef.current);
    if (run !== balanceRun.current) return;
    setSiblings((prev) => sortSiblings(prev.map((s) => (s.id === id ? { ...s, read } : s))));
  };

  /**
   * C10 (R13-FINANCE Major 1): the family's children and each child's balance, read again exactly as they were read when
   * the family was chosen (the students read, then calculate-tuition through readChildBalances with the shared pause: the
   * same read, no new call), just before Record sends. Null when the children could not be read. Never throws.
   */
  const readFamilyAgain = async (familyId: string, month: string): Promise<SiblingBalance[] | null> => {
    // C11 (R14-FINANCE Minor 9): the waits the shared pause had taken before this read (see below).
    const waitsBefore = pauseRef.current.waits ?? 0;
    try {
      const { data, error } = await supabase
        .from("students")
        .select("id, full_name")
        .eq("family_id", familyId)
        .eq("is_active", true)
        .order("full_name");
      if (error || !data) return null;
      const reads = await readChildBalances(data.map((s) => s.id), month, pauseRef.current);
      // C11 (R14-FINANCE Minor 9): a read that had to wait (calculate-tuition's 30 a minute) left the children read before the
      // wait up to minutes older than the others, and a payment recorded for one of them in between was not seen. Read every
      // child once more, so the figures compared date from the same few seconds. Once only: a second wait is the server's to close.
      const settled = (pauseRef.current.waits ?? 0) > waitsBefore ? await readChildBalances(data.map((s) => s.id), month, pauseRef.current) : reads;
      return data.map((s, i) => ({ id: s.id, name: s.full_name, read: settled[i] ?? null }));
    } catch {
      return null;
    }
  };

  // Every child's balance read (C4): only then is there a family total, a preview or a Record.
  const unreadSiblings = siblings.filter((s) => !s.read?.ok);
  const failedSiblings = siblings.filter((s) => s.read !== null && !s.read.ok);
  const allRead = siblings.length > 0 && unreadSiblings.length === 0;
  const debtOf = (s: SiblingBalance): number => (s.read?.ok ? s.read.debt : 0);

  // Calculate allocation preview (only from balances that were read)
  const allocationPreview = useMemo((): AllocationPreview[] => {
    const amount = parseInt(formData.amount) || 0;
    if (amount <= 0 || siblings.length === 0 || !allRead) return [];

    const preview: AllocationPreview[] = [];
    let remaining = amount;

    for (const sibling of siblings) {
      const debt = debtOf(sibling);
      const applied = Math.min(debt, remaining);
      const afterDebt = debt - applied;

      preview.push({
        studentId: sibling.id,
        studentName: sibling.name,
        debt,
        applied,
        remaining: remaining - applied,
        afterDebt,
      });

      remaining -= applied;
    }

    return preview;
  }, [formData.amount, siblings, allRead]);

  // The family's debt, added up here from the balances the function answered: null while
  // any child's could not be read (never a smaller real-looking figure).
  const totalFamilyDebt: number | null = allRead ? siblings.reduce((sum, s) => sum + debtOf(s), 0) : null;
  const paymentAmount = parseInt(formData.amount) || 0;
  const leftoverAmount = totalFamilyDebt === null ? 0 : Math.max(0, paymentAmount - totalFamilyDebt);
  const totalApplied = totalFamilyDebt === null ? 0 : Math.min(paymentAmount, totalFamilyDebt);
  // A payment for the chosen family and month was sent before this page was left and is not settled yet (C4).
  const pendingHere = !!selectedFamilyId && pending.pendingFor(selectedFamilyId, formData.month);
  // The chosen family and month waits for Recorded to be checked (see `holds`), or for its payment in flight.
  const heldNow = !!selectedFamilyId && (isHeld(holds, selectedFamilyId, formData.month) || pendingHere);
  // The held press is the one still in memory (same family and month): Retry is offered (A35).
  const canRetry = heldNow && !!unclear && unclear.familyId === selectedFamilyId && unclear.month === formData.month;
  const selectedFamilyName = families.find((f) => f.id === selectedFamilyId)?.name ?? "This family";
  const formMonthLabel = dayjs(`${formData.month}-01`).format("MMMM YYYY");
  // Held only by a payment in flight, or by a kept Batch run (listed in the panel above): the panel is
  // where it is settled. Why, in words by who sent it (C6, R9 Minor 4).
  const heldOnlyByPending = pendingHere && !isHeld(holds, selectedFamilyId, formData.month);
  const pendingHold = heldOnlyByPending ? pending.holdOf(selectedFamilyId, formData.month) : null;
  // C9 (R12-FINANCE Minor 5): the last Retry for this month found the payment checked and forgotten in another tab.
  const goneHere = submitError?.gone === true && submitError.month === formData.month;
  // Opens Finance > Recorded for the month and counts as having looked for every family this
  // tab held for that month (the same rule as Batch Payment), and at every kept Batch run of that
  // month (C6); the dialog closes so the list shows. A payment kept in flight is NOT forgotten here
  // (C5, R8 Major 1): another tab may still be sending it. It goes when its own key is answered,
  // or by "I have checked" on it.
  const checkRecorded = (month: string) => {
    setHolds((prev) => releaseMonth(prev, month));
    pending.lookedAt(month);
    handleClose();
  };

  // Leaving the page while a payment is on its way asks first (C4, R7 Major 3).
  useLeaveGuard(loading || retrying || pending.sending);

  // The form as it is drawn now (C10): a press compares it with the form it was pressed with, after its balance read.
  const formNow = useRef(formData);
  formNow.current = formData;
  // C10 (R13-FINANCE Minor 5): the server asked Record to wait and its time is not over (Record is off until then); the same
  // for Retry after its key lookup was asked to wait (Retry is off until then).
  const recordWaiting = submitError?.wait === true && waitAgainSeconds > 0;
  const retryWaiting = submitError?.outcome === "unknown" && submitError.until !== undefined && waitAgainSeconds > 0;
  // C11 (R14-FINANCE Major 1): what the last press found about this family and month's balance (nothing was sent), if anything.
  const balanceHere = balanceCheck && balanceCheck.familyId === selectedFamilyId && balanceCheck.month === formData.month ? balanceCheck : null;
  // It fell: the family and month are held for it in this tab's guard, and Record stays off while this is shown even if
  // something else lifts that hold (a payment listed above settling): only the box's Recorded link, which closes the
  // dialog, ends it. The box under the form says why, so the held box under the Family select is not drawn a second time.
  const balanceFell = balanceHere !== null && balanceHere.way === "fell";
  // It rose, or the children changed: Record stays off until the person says they have checked the new balance (the box's
  // button). Their next press reads the balance again, against the figures now shown.
  const balanceLook = balanceHere !== null && balanceHere.verdict === "changed" && balanceHere.way !== "fell";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // C10 (R13-FINANCE Major 1): one press at a time; the balance is read again before the send (below).
    if (pressing.current) return;
    if (!tuitionMonth.confirmed) { toast.error("Confirm the tuition month before recording a payment"); return; }
    // C11 (R14-FINANCE Major 1): the balance fell at the last press: nothing is sent (the button is off too, Enter included).
    if (balanceFell) { toast.warning(FAMILY_PAYMENT_BALANCE.toastFell(selectedFamilyName, formMonthLabel)); return; }
    // Held: nothing is sent, also when Enter is pressed in a field (the button is off too).
    if (heldNow) { toast.warning(FAMILY_PAYMENT_HOLD.recordOff(selectedFamilyName, formMonthLabel)); return; }

    if (!selectedFamilyId) {
      toast.error("Please select a family");
      return;
    }

    // A child's balance could not be read: the amount and any leftover cannot be checked (C4).
    if (!allRead) { toast.warning(FAMILY_BALANCES.recordOff(joinNames(unreadSiblings.map((s) => s.name)))); return; }

    if (paymentAmount <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }
    // C10 (R13-FINANCE Minor 5): the server's wait is not over yet: nothing is sent (Record is off too, Enter included).
    if (recordWaiting) { toast.warning(FAMILY_PAYMENT_WAIT_WHEN.recordIn(waitAgainSeconds)); return; }
    // C11 (R14-FINANCE Major 1): the balance went up or the children changed at the last press: nothing is sent until the
    // person says they have checked the new balance (Record is off too, Enter included).
    if (balanceLook) { toast.warning(FAMILY_PAYMENT_BALANCE.lookFirst); return; }

    // Read the store again just before sending (C5, R8 Major 1): a payment for this family and
    // month kept since the dialog opened (another tab, or another admin at this desk, C6) holds it
    // too, as does a Batch run of this browser that sent it (C6). Shown above.
    // C8 (R11-FINANCE Major 1): a Batch run still going in another tab holds every family it has not answered yet.
    // C10: read here (before the balance read: nothing is read for a family already held) and again after it, below.
    const keptNow = familiesWithKeptPayments(readShownInFlight(inFlightStorage(), userId, Date.now()), [selectedFamilyId], formData.month).length > 0
      || familiesHeldByRuns(readBatchRuns(inFlightStorage(), Date.now()), [selectedFamilyId], formData.month, Date.now()).length > 0;
    if (keptNow) {
      toast.warning(FAMILY_PAYMENT_HOLD.recordOffListed);
      pending.reload();
      return;
    }

    pressing.current = true;
    setLoading(true);
    setCheckingBalance(true);
    setSubmitError(null);
    setUnclear(null);
    setBalanceCheck(null);
    // What this press is for, as pressed: the family and month (balanceRun counts each change of either), the form, and
    // the balances shown when the family was chosen.
    const pressedRun = balanceRun.current;
    const pressedForm = formData;
    const shown = siblings;
    // What was sent, kept for Retry when the answer is unclear.
    let sent: (Record<string, unknown> & { idempotencyKey: string; amount: number }) | null = null;
    // Whether this browser kept it before the send (C8): a Retry then checks it is still kept.
    let keptAtSend = false;
    try {
      // C10 (R13-FINANCE Major 1): the family's balance read again, as it was read when the family was chosen. A payment
      // recorded and answered meanwhile in another tab (or another browser) leaves no trace in this browser; its balance is
      // the trace. Read FIRST: it is the one wait before the send (C8's order, as Batch does it).
      const fresh = await readFamilyAgain(selectedFamilyId, formData.month);
      setCheckingBalance(false);

      // From here nothing waits until the payment is kept and sent: the stop, then the holds, then the balance, all at once.
      // Stop: the dialog went (nothing more is said), or the family, the month or the payment was changed during the read.
      if (!openNow.current) return;
      if (pressedRun !== balanceRun.current || formNow.current !== pressedForm) {
        toast.warning(FAMILY_PAYMENT_BALANCE.changedWhileReading);
        return;
      }
      // The holds read again (the read above took time): this tab's holds (Batch Payment may have held it), a payment kept
      // in flight since (another tab, another admin at this desk), a Batch run that has it.
      const heldMeanwhile = isHeld(readGuard(sessionGuardStorage()), selectedFamilyId, formData.month);
      const keptMeanwhile = familiesWithKeptPayments(readShownInFlight(inFlightStorage(), userId, Date.now()), [selectedFamilyId], formData.month).length > 0
        || familiesHeldByRuns(readBatchRuns(inFlightStorage(), Date.now()), [selectedFamilyId], formData.month, Date.now()).length > 0;
      if (heldMeanwhile || keptMeanwhile) {
        toast.warning(heldMeanwhile ? FAMILY_PAYMENT_HOLD.recordOff(selectedFamilyName, formMonthLabel) : FAMILY_PAYMENT_HOLD.recordOffListed);
        setHoldsState(readGuard(sessionGuardStorage()));
        pending.reload();
        return;
      }
      // The balance read again against the one shown (familyBalanceSince, Batch's rule): anything but the same children,
      // each with the same debt and credit, sends nothing. The amount typed and the payload are never changed here; the
      // balances shown become the ones just read, and the box below says what moved.
      // C11 (R14-FINANCE Major 1): and the next press must not simply send it. Which way it moved (familyBalanceMove): a FALL
      // (the family or any child owes less, or holds more credit: what a payment recorded elsewhere does) HOLDS the family
      // and month in this tab's guard exactly as a press with no answer does, until Recorded payments is checked (the box's
      // link); the holds kept in storage are added in, never dropped. A rise or a change of children: Record stays off until
      // the person says they have checked the new balance (balanceLook); their next press reads the balance again.
      const since = familyBalanceSince(shown, fresh);
      if (since.verdict !== "same") {
        const move = familyBalanceMove(shown, fresh);
        if (move?.way === "fell") setHolds((prev) => holdFamily(new Set([...prev, ...readGuard(sessionGuardStorage())]), selectedFamilyId, formData.month));
        // The balances shown become the ones just read when every child was read (or it fell: Record is off whatever is
        // shown). Not when one could not be read: the shown ones stay what the next press compares against, so a fall in a
        // child read only later is still found then.
        if (fresh && fresh.length > 0 && (since.verdict === "changed" || move?.way === "fell")) setSiblings(sortSiblings(fresh));
        setBalanceCheck({ familyId: selectedFamilyId, month: formData.month, verdict: since.verdict === "unread" ? "unread" : "changed", was: since.was, now: since.now, way: move?.way ?? null, by: move?.by ?? null, amount: paymentAmount });
        toast.warning(
          move?.way === "fell"
            ? (move.by === paymentAmount ? FAMILY_PAYMENT_BALANCE.toastExact(selectedFamilyName, formMonthLabel) : FAMILY_PAYMENT_BALANCE.toastFell(selectedFamilyName, formMonthLabel))
            : since.verdict === "unread" ? FAMILY_PAYMENT_BALANCE.toastUnread : FAMILY_PAYMENT_BALANCE.toastLook(selectedFamilyName),
        );
        return;
      }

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
      // Kept in this browser BEFORE it is sent (C4, R7 Major 3), owned by the admin sending it
      // (C5): a tab lost on the way still knows the payment and its key, and the next dialog
      // this admin opens asks about it first.
      keptAtSend = rememberInFlight(inFlightStorage(), payload, formData.memo.trim() ? "typed" : "none", Date.now(), userId) !== null;
      sent = payload;

      const data = await sendSmartFamilyPayment(payload);
      // A definite answer: no longer in flight.
      forgetInFlight(inFlightStorage(), payload.idempotencyKey);
      showRecorded(data);
    } catch (error: any) {
      console.error("Error posting smart family payment:", error);
      const message: string = error?.message || "No answer from the server";
      const sentFor = formData.month;
      const sentForLabel = dayjs(`${sentFor}-01`).format("MMMM YYYY");
      // One reading for both family dialogs (C3): a refusal that provably wrote nothing,
      // "already recorded", or no clear answer (it may have been recorded).
      const status: number | null = typeof error?.status === "number" ? error.status : null;
      const outcome = readFamilyPaymentError({ status, message });
      const wait = outcome === "refused" && isWaitAnswer(status);
      // C10 (R13-FINANCE Minor 5): a wait keeps the server's own time (retryAfter), so the box says when it ends.
      setSubmitError({ message, month: sentFor, outcome, wait, ...(wait ? { until: Date.now() + (retryAfterSeconds(429, error?.body ?? null) ?? 30) * 1000 } : {}) });
      if (wait) {
        // Only asked to wait (429): nothing was recorded, and the same payment can go in a minute (C6).
        // The function's sentence names the month as 2026-11: shown in words (C7, R10 Minor 7). Read as sent.
        // C9 (R12-FINANCE Minor 1): the limiter's raw sentence in front-desk words (waitSentence); any other stays the function's.
        toast.warning(`${FAMILY_PAYMENT_WAIT} ${waitSentence(message)}`);
      } else if (outcome === "refused") {
        toast.error(monthsInWords(message));
      } else {
        // Never red: it may have been recorded. The family and month is held until Recorded is checked.
        toast.warning(outcome === "already" ? FAMILY_PAYMENT_HOLD.toastAlready(sentForLabel) : FAMILY_PAYMENT_HOLD.toastUnknown(sentForLabel));
      }
      if (holdsAfter(outcome)) setHolds((prev) => holdFamily(prev, selectedFamilyId, sentFor));
      // Refused or already recorded is a definite answer; no answer keeps the payment in flight, with its key.
      if (sent && settlesInFlight(outcome)) forgetInFlight(inFlightStorage(), sent.idempotencyKey);
      // No clear answer: keep what was sent, with its key, for Retry while this dialog is open.
      if (outcome === "unknown" && sent) setUnclear({ familyId: selectedFamilyId, month: sentFor, body: sent, kept: keptAtSend });
    } finally {
      setLoading(false);
      setCheckingBalance(false);
      pressing.current = false;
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

    // Every list the payment changed, the admin home's balances included (C4).
    invalidateAfterFamilyPayment(queryClient);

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
    if (!unclear || retrying || loading || retryWaiting) return;
    const attempt = unclear;
    const key = attempt.body.idempotencyKey;
    const label = dayjs(`${attempt.month}-01`).format("MMMM YYYY");
    const settle = () => {
      releaseHold(attempt.familyId, attempt.month);
      forgetInFlight(inFlightStorage(), key);
      setUnclear(null);
    };
    /**
     * C8 (R11-FINANCE Major 2): the payment was kept when it was sent and its key is no longer kept: it was checked
     * and forgotten in another tab, where the family may have been recorded with a new amount since. Nothing is sent;
     * Retry goes from this dialog, and this tab's hold stays until Recorded payments is checked.
     */
    // C9 (R12-FINANCE Minor 5): `gone`, so the held box says what happened once, under the outcome, with the Recorded link
    // (not "check Recorded" again above it); the toast, which has no link, says to check Recorded once.
    const refuseForgotten = () => {
      setUnclear(null);
      setSubmitError({ message: FAMILY_PAYMENT_PENDING.forgottenElsewhere, month: attempt.month, outcome: "unknown", gone: true });
      toast.warning(FAMILY_PAYMENT_PENDING.forgottenElsewhereToast(label));
    };
    if (forgottenSinceSent(inFlightStorage(), key, attempt.kept)) { refuseForgotten(); return; }
    setRetrying(true);
    setSubmitError(null);
    try {
      let lookup: unknown = null;
      let lookupStatus: number | null = null;
      try {
        // C9 (R12-FINANCE Minor 4): paced (lookupWithPace): a 429 waits the server's time and asks again.
        lookup = await lookupWithPace(key);
      } catch (e: any) {
        lookup = e?.body ?? null;
        lookupStatus = typeof e?.status === "number" ? e.status : null;
      }
      const step = afterLookupAnswer(lookup, key, lookupStatus);
      if (step === "wait") {
        // C9 (R12-FINANCE Minor 4): still asked to wait after every paced wait: a wait (amber), with the server's time,
        // never "could not be confirmed". Nothing was sent; the hold, the key and Retry stay.
        // C10 (R13-FINANCE Minor 5): until when, so the held box counts down to "You can retry now" (Retry waits for it).
        const seconds = retryAfterSeconds(429, lookup) ?? 30;
        const words = FAMILY_PAYMENT_RETRY.lookupWait(seconds);
        setSubmitError({ message: words, month: attempt.month, outcome: "unknown", until: Date.now() + seconds * 1000 });
        toast.warning(`${words} ${FAMILY_PAYMENT_RETRY.retryIn(seconds)}`);
        return;
      }
      if (step === "not-confirmed") {
        setSubmitError({ message: FAMILY_PAYMENT_RETRY.notConfirmed(label), month: attempt.month, outcome: "unknown" });
        toast.warning(FAMILY_PAYMENT_RETRY.notConfirmed(label));
        return;
      }
      // "deleted" is answered by the payment's own send too, in the function's words.
      // Every tab now knows it was sent again (no "forget" offered for 10 minutes; C6 review).
      touchInFlight(inFlightStorage(), key, Date.now());
      // C8 (R11 Major 2): read the store again just before sending (the lookup above took time), after the touch so
      // a forget in another tab from now on is refused as "still on its way".
      if (forgottenSinceSent(inFlightStorage(), key, attempt.kept)) { refuseForgotten(); return; }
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
          toast.error(monthsInWords(message));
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
    dateDefault.current = todayKey();
    setFormData({
      amount: "",
      method: "Bank Transfer",
      occurredAt: dateDefault.current,
      memo: "",
      month: monthKey(),
      leftoverHandling: "credit_next_bill",
    });
  };

  const handleClose = () => {
    resetForm();
    setSubmitError(null);
    setBalanceCheck(null);
    // The kept payment and its key go with the dialog; a hold stays (Recorded is then the way to lift it).
    setUnclear(null);
    onClose();
  };

  const handleSettleAll = () => {
    if (totalFamilyDebt === null) return;
    setFormData(prev => ({ ...prev, amount: totalFamilyDebt.toString() }));
  };

  const failedNames = joinNames(failedSiblings.map((s) => s.name));

  return (
    <Dialog open={open} onOpenChange={() => { if (!loading && !retrying && !pending.sending) handleClose(); }}>
      {/* No scroll anchoring (C6, R9 Major 1): a warning inserted at the top must not push the view
          down to keep a field below in place. The first focus is the warning, else the title. */}
      <DialogContent
        className="max-w-3xl max-h-[90vh] overflow-y-auto grid-cols-[minmax(0,1fr)] [overflow-anchor:none]"
        onOpenAutoFocus={warningFocus.onOpenAutoFocus}
      >
        <DialogHeader>
          <DialogTitle ref={warningFocus.titleRef} tabIndex={-1} className={`flex items-center gap-2 ${REVEAL_HEADING_CLASS}`}>
            <Wallet className="h-5 w-5" aria-hidden="true" />
            {/* The same name as the button that opens it (R6 Minor 6). */}
            Record a family payment
          </DialogTitle>
          <DialogDescription>
            One payment for the family, put on each child's bill, highest debt first. The server decides the split.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Payments sent before this page was left, asked about first (C4, R7 Major 3). Its Recorded
              link is filled unless Record is live for another family (one filled primary, R9 Minor 9). */}
          <PendingFamilyPaymentsPanel
            pending={pending}
            onCheckRecorded={checkRecorded}
            revealRef={warningFocus.reveal}
            quietLink={(familyId, month) => !!selectedFamilyId && (familyId !== selectedFamilyId || month !== formData.month)}
          />

          {/* Family */}
          <div className="space-y-3">
            <Label htmlFor="smart-family-family">Family</Label>
            {familiesState === "failed" ? (
              <ErrorState
                title={FAMILY_BALANCES.familiesFailedTitle}
                body={FAMILY_BALANCES.familiesFailedBody}
                onRetry={() => void loadFamilies()}
              />
            ) : (
              <>
                <Select value={selectedFamilyId} onValueChange={setSelectedFamilyId} disabled={familiesState === "loading"}>
                  <SelectTrigger id="smart-family-family" className="min-h-hec-target">
                    <SelectValue placeholder={familiesState === "loading" ? FAMILY_BALANCES.familiesLoading : "Choose a family with two or more children"} />
                  </SelectTrigger>
                  <SelectContent>
                    {families.map((family) => (
                      <SelectItem key={family.id} value={family.id}>
                        {family.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {familiesState === "ready" && families.length === 0 && (
                  <p className="text-hec-small text-hec-ink-soft">{FAMILY_BALANCES.familiesNone}</p>
                )}
              </>
            )}

            {/* The chosen family and month is held (C3, R6 Major 2): an earlier press here or in
                Batch Payment got no clear answer. ONE panel says it (C4, R7 Minor 3: it was said
                four times): what happened, what to do, the function's own sentence, the Recorded
                link. Retry, when the press is still in memory, is the footer's primary. The
                amount stays on screen; Record stays off. A family held by something listed at the
                top says who sent it (R9 Minor 4). C7 (R10 Minor 3): straight under the Family select,
                before the two month fields, so it is in the first screen at 1280 under the panel
                (C6 put it under the month confirmation, still below the fold). It names the month.
                C11 (R14-FINANCE Major 1): a fall found at the last press holds the family too; then the balance box under the
                form says it, with the link, and this one is not drawn. A hold this dialog did not see made (a press before it was
                last closed, or Batch Payment) may be either kind, so its words name both (heldEither). */}
            {heldNow && !loading && !balanceFell && (
              <div id="smart-family-held-reason" role="status" data-family-held="" className="space-y-1 break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small">
                {heldOnlyByPending ? (
                  <p className="font-medium text-hec-warn">
                    {pendingHold ? pendingHoldSentence(pendingHold, selectedFamilyName, formMonthLabel) : FAMILY_PAYMENT_PENDING.holdsRecord(selectedFamilyName, formMonthLabel)}
                  </p>
                ) : (
                  <>
                    <p className="font-medium text-hec-warn">
                      {canRetry || (submitError !== null && submitError.outcome !== "refused" && submitError.month === formData.month)
                        ? FAMILY_PAYMENT_HOLD.held(formMonthLabel)
                        : FAMILY_PAYMENT_BALANCE.heldEither(formMonthLabel)}
                    </p>
                    {/* C9 (R12-FINANCE Minor 5): a Retry refused because another tab checked and forgot the payment says what
                        happened (below) and the link; "It cannot be sent again from here until you have checked Recorded
                        payments" would be the second "check Recorded" in this box. */}
                    {goneHere ? null : (
                      <p className="text-hec-ink-soft">{canRetry ? FAMILY_PAYMENT_HOLD.retryHow(formMonthLabel) : FAMILY_PAYMENT_HOLD.heldHow(formMonthLabel)}</p>
                    )}
                    {/* C10 (R13-FINANCE Minor 5): a lookup asked to wait (`until`) is said in amber, not as a grey caption. */}
                    {submitError && submitError.outcome !== "refused" ? (
                      <p className={submitError.until !== undefined ? "font-medium text-hec-warn" : "text-hec-caption text-hec-ink-soft"}>{monthsInWords(submitError.message)}</p>
                    ) : null}
                    {/* C9 (R12-FINANCE Minor 4): Retry's key lookup waiting for the server's time (the start and end are
                        said once, below; the countdown is not announced each second). */}
                    {retrying && lookupWaitSeconds > 0 ? (
                      <p aria-hidden="true" className="font-medium text-hec-warn tabular-nums">{FAMILY_PAYMENT_RETRY.lookupWaiting(lookupWaitSeconds)}</p>
                    ) : null}
                    {/* C10 (R13-FINANCE Minor 5): after the lookup was asked to wait, when Retry can go: counting down, then
                        "now" (Retry is off until then; the start and the end are said once, below). */}
                    {!retrying && submitError && submitError.outcome === "unknown" && submitError.until !== undefined ? (
                      <p id="smart-family-retry-when" className="font-medium text-hec-ink tabular-nums" data-family-retry-when="">
                        <span aria-hidden="true">{waitAgainSeconds > 0 ? FAMILY_PAYMENT_RETRY.retryIn(waitAgainSeconds) : FAMILY_PAYMENT_RETRY.retryNow}</span>
                        <span className="sr-only">{waitAgainSeconds > 0 ? FAMILY_PAYMENT_RETRY.retryWaitStarted : FAMILY_PAYMENT_RETRY.retryNow}</span>
                      </p>
                    ) : null}
                    <TextLink to={recordedHref(formData.month)} onClick={() => checkRecorded(formData.month)} arrow>
                      {FAMILY_PAYMENT_HOLD.link(formMonthLabel)}
                      <span className="sr-only"> ({selectedFamilyName})</span>
                    </TextLink>
                  </>
                )}
              </div>
            )}
          </div>

          {/* C9 (R12-FINANCE Minor 4): Retry's lookup wait, said once at its start and once at its end. */}
          <p role="status" className="sr-only">{lookupWaitSaid}</p>
          {/* C10 (R13-FINANCE Minor 5): the server's wait before Record (or Retry) can go again, said once at its start and end. */}
          <p role="status" className="sr-only">{waitAgainSaid}</p>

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

          {tuitionMonth.field}

          {/* Each child's balance */}
          {selectedFamilyId && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-hec-small font-medium text-hec-ink" id="smart-family-balances-label">Each child's balance, highest debt first</p>
                {loadingBalances && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
              </div>

              {/* The server asked to wait: said, never a silent gap (C4). A screen reader hears the
                  start and the end; the countdown itself is not announced each second (C5, R8 Minor 7). */}
              <p role="status" className="sr-only">{waitSaid}</p>
              {waitSeconds > 0 && (
                <p aria-hidden="true" className="text-hec-small text-hec-ink-soft">{FAMILY_BALANCES.waiting(waitSeconds)}</p>
              )}

              {childrenFailed ? (
                <ErrorState
                  title={FAMILY_BALANCES.childrenFailed}
                  onRetry={() => void loadSiblingBalances()}
                  retrying={loadingBalances}
                />
              ) : loadingBalances ? (
                <div className="border border-hec-line rounded-hec-md divide-y divide-hec-line" role="status" aria-label="Reading each child's balance">
                  {/* Two rows: every family listed here has two or more children (C5, R8 Minor 6). */}
                  {[1, 2].map((i) => (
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
                <ul aria-labelledby="smart-family-balances-label" className="border border-hec-line rounded-hec-md divide-y divide-hec-line">
                  {siblings.map((sibling, index) => {
                    const read = sibling.read;
                    // The failed form of the read, named so its reason and detail are typed (the app's tsconfig does not narrow `!read.ok`).
                    const failedRead = read !== null && !read.ok ? (read as Extract<BalanceRead, { ok: false }>) : null;
                    const discounts = discountsOf(read);
                    return (
                      <li key={sibling.id} className="p-3 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 flex-1 basis-48 items-start gap-3">
                            <div className="h-6 w-6 shrink-0 rounded-full bg-hec-sunken text-hec-ink-soft flex items-center justify-center text-hec-caption font-medium tabular-nums">
                              {index + 1}
                            </div>
                            <span className="min-w-0 whitespace-normal break-words hyphens-none text-balance text-hec-body font-medium text-hec-ink">{sibling.name}</span>
                          </div>
                          {read === null ? (
                            <span className="flex shrink-0 items-center gap-2 text-hec-small text-hec-ink-soft">
                              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                              {FAMILY_BALANCES.reading}
                            </span>
                          ) : read.ok ? (
                            read.debt > 0 ? (
                              <StatusBadge tone="neutral" className="whitespace-nowrap tabular-nums">Owes {formatVND(read.debt)}</StatusBadge>
                            ) : (
                              <StatusBadge tone="success" className="whitespace-nowrap">Settled</StatusBadge>
                            )
                          ) : (
                            <StatusBadge tone="warn" className="whitespace-nowrap">{FAMILY_BALANCES.notRead}</StatusBadge>
                          )}
                        </div>

                        {/* A balance that could not be read: why, and Read again for this child (C4). */}
                        {failedRead && (
                          <div className="ml-9 space-y-1 text-hec-small">
                            <p className="text-hec-ink-soft">{FAMILY_BALANCES.why[failedRead.reason]}</p>
                            {failedRead.detail ? <p className="break-words text-hec-caption text-hec-ink-soft">{failedRead.detail}</p> : null}
                            <Button type="button" variant="outline" size="sm" className="min-h-hec-target gap-2" onClick={() => void rereadChild(sibling.id)}>
                              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                              {FAMILY_BALANCES.readAgain}
                              <span className="sr-only"> ({sibling.name})</span>
                            </Button>
                          </div>
                        )}

                        {/* Discount breakdown */}
                        {read?.ok && (read.baseAmount ?? 0) > 0 && (
                          <div className="ml-9 text-hec-caption space-y-1">
                            <div className="flex flex-wrap gap-x-3 gap-y-1 text-hec-ink-soft tabular-nums">
                              <span className="whitespace-nowrap">Base: {formatVND(read.baseAmount ?? 0)}</span>
                              {(read.totalDiscount ?? 0) > 0 && (
                                <span className="whitespace-nowrap text-hec-ink-soft">Disc: -{formatVND(read.totalDiscount ?? 0)}</span>
                              )}
                              {read.totalAmount !== null && (
                                <span className="whitespace-nowrap font-medium text-hec-ink">Net: {formatVND(read.totalAmount)}</span>
                              )}
                            </div>

                            {discounts.length > 0 && (
                              <Collapsible>
                                <CollapsibleTrigger className="flex min-h-hec-target items-center gap-1 rounded-hec-sm text-hec-brass hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring">
                                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                                  <span>{discounts.length} discount{discounts.length > 1 ? 's' : ''} applied</span>
                                </CollapsibleTrigger>
                                <CollapsibleContent className="pt-1 space-y-0.5">
                                  {discounts.map((d, i) => (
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
                      </li>
                    );
                  })}
                </ul>
              )}

              {!childrenFailed && siblings.length > 0 && (
                <div className="flex items-baseline justify-between gap-4 text-hec-small">
                  <span className="min-w-0 text-hec-ink-soft">Family's debt, after discounts</span>
                  {totalFamilyDebt !== null ? (
                    <span className="shrink-0 whitespace-nowrap font-semibold text-hec-ink tabular-nums">{formatVND(totalFamilyDebt)}</span>
                  ) : failedSiblings.length > 0 ? (
                    // Never a smaller real-looking total (C4, R7 Major 2).
                    <span className="min-w-0 text-right font-medium text-hec-warn">{FAMILY_BALANCES.totalUnavailable(failedSiblings.length)}</span>
                  ) : (
                    <span className="shrink-0 text-hec-ink-soft">{FAMILY_BALANCES.reading}</span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Payment Details */}
          {siblings.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="smart-family-amount">Amount (VND)</Label>
                  <div className="flex gap-2">
                    <Input
                      id="smart-family-amount"
                      type="number"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      required
                      inputMode="numeric"
                      aria-describedby="smart-family-amount-help"
                      className="min-w-0 flex-1 text-hec-body tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSettleAll}
                      disabled={totalFamilyDebt === null}
                      className="min-h-hec-target"
                    >
                      Settle All
                    </Button>
                  </div>
                  <p id="smart-family-amount-help" className="text-hec-caption text-hec-ink-soft">
                    {totalFamilyDebt === null
                      ? `Whole đồng. ${FAMILY_BALANCES.settleAllOff}`
                      : "Whole đồng. \"Settle All\" fills in the family's debt shown above."}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="smart-family-method">Method</Label>
                  <Select
                    value={formData.method}
                    onValueChange={(v) => setFormData({ ...formData, method: v })}
                  >
                    <SelectTrigger id="smart-family-method" className="min-h-hec-target">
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
                  <Label htmlFor="smart-family-date">Receipt date</Label>
                  <Input
                    id="smart-family-date"
                    type="date"
                    value={formData.occurredAt}
                    onChange={(e) => setFormData({ ...formData, occurredAt: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="smart-family-memo">Memo (optional)</Label>
                  <Input
                    id="smart-family-memo"
                    value={formData.memo}
                    onChange={(e) => setFormData({ ...formData, memo: e.target.value })}
                    placeholder="Payment note"
                  />
                </div>
              </div>

              {/* Allocation Preview: only from balances that were all read (C4). */}
              {paymentAmount > 0 && !allRead && failedSiblings.length > 0 && (
                <p className="text-hec-small text-hec-warn">{FAMILY_BALANCES.previewOff}</p>
              )}
              {paymentAmount > 0 && allRead && (
                <Card className="bg-hec-sunken">
                  <CardContent className="pt-4 sm:pt-6 space-y-3">
                    <div className="flex items-center gap-2 text-hec-body font-medium text-hec-ink">
                      <Users className="h-4 w-4" aria-hidden="true" />
                      Payment allocation preview
                    </div>
                    <p className="text-hec-caption text-hec-ink-soft">
                      A preview worked out on this page from the debts above. The server decides the real split when you record the payment; the message afterwards says what it did.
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
                          <ArrowDown className="h-3 w-3 text-hec-ink-soft" aria-hidden="true" />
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

              {/* Leftover Handling. C11 (R14-FINANCE Minor 2): not beside the box that says the balance fell (that box says what
                  would become credit, and Record is off): two warnings of different weights stacked. */}
              {leftoverAmount > 0 && !balanceFell && (
                <Alert className={"rounded-hec-md border-hec-warn/30 bg-hec-warn-tint text-hec-ink [&>svg]:text-hec-warn"}>
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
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
                        It is recorded on {siblings[0]?.name ?? "the first child"}'s {formMonthLabel} bill (the child
                        listed first), and their next bill starts with it as credit.
                      </p>
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}

          {/* Why Record is off while a balance could not be read (C4), read with the button. */}
          {!heldNow && failedSiblings.length > 0 && (
            <p id="smart-family-unread-reason" className="text-hec-small text-hec-warn">
              {FAMILY_BALANCES.recordOff(failedNames)}
            </p>
          )}

          {/* C10 (R13-FINANCE Major 1): the balance read again at Record was not the one shown, or could not be read: nothing
              was sent. What moved (then / now, never cut from ₫), what may have moved it. The amount typed stays; the balances
              above are the ones just read.
              C11 (R14-FINANCE Major 1): by which way it moved. A fall: Record is off (the family and month are held) until
              Recorded payments is checked from the link here; a fall by exactly the amount pressed says first that it is very
              likely already recorded; a leftover the fall made is said here (the leftover box above is not drawn beside it). A
              rise or a change of children: the new balance with the amount as typed, and "I have checked the new balance",
              which turns Record back on (its next press reads the balance again, against the figures now shown). Could not be
              read again: the Recorded link, and the balances shown stay as they were at the press, so that Record's next press
              (which reads them again first) compares against them; C10's "Read the balances again" put a fresh read in their
              place, so a fall it brought in was never compared and the next press sent. Nothing here changes the amount. */}
          {balanceHere && !loading && (() => {
            const fell = balanceHere.way === "fell";
            const exact = fell && balanceHere.by !== null && balanceHere.amount > 0 && balanceHere.by === balanceHere.amount;
            const fellBetween = fell && balanceHere.was !== null && balanceHere.now !== null && balanceHere.now < balanceHere.was;
            const creditThen = balanceHere.was === null ? 0 : Math.max(0, balanceHere.amount - balanceHere.was);
            const creditNow = totalFamilyDebt === null ? 0 : Math.max(0, balanceHere.amount - totalFamilyDebt);
            const title = fell
              ? (exact ? FAMILY_PAYMENT_BALANCE.exactTitle : FAMILY_PAYMENT_BALANCE.fellTitle)
              : balanceHere.verdict === "unread"
                ? FAMILY_PAYMENT_BALANCE.unreadTitle
                : balanceHere.way === "rose" ? FAMILY_PAYMENT_BALANCE.roseTitle : FAMILY_PAYMENT_BALANCE.movedTitle;
            const body = fell
              ? (exact
                ? FAMILY_PAYMENT_BALANCE.exact(nbspVND(balanceHere.amount), formMonthLabel)
                : fellBetween
                  ? FAMILY_PAYMENT_BALANCE.fell(nbspVND(balanceHere.was ?? 0), nbspVND(balanceHere.now ?? 0), formMonthLabel)
                  : FAMILY_PAYMENT_BALANCE.fellChild(formMonthLabel))
              : balanceHere.verdict === "unread"
                ? FAMILY_PAYMENT_BALANCE.unread
                : balanceHere.way === "rose" && balanceHere.was !== null && balanceHere.now !== null
                  ? FAMILY_PAYMENT_BALANCE.rose(nbspVND(balanceHere.was), nbspVND(balanceHere.now), nbspVND(balanceHere.amount))
                  : FAMILY_PAYMENT_BALANCE.moved(nbspVND(balanceHere.amount));
            return (
              <div
                id="smart-family-balance-moved"
                role="alert"
                className="space-y-2 break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small"
                data-family-balance-moved=""
                data-family-balance-way={balanceHere.way ?? "unread"}
              >
                <p className="font-medium text-hec-warn">{title}</p>
                <p className="text-hec-ink">{body}</p>
                {fell && creditNow > creditThen ? <p className="text-hec-ink">{FAMILY_PAYMENT_BALANCE.creditNow(nbspVND(creditNow))}</p> : null}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {balanceLook ? (
                    <Button type="button" variant="outline" size="sm" className="min-h-hec-target whitespace-normal text-center" onClick={() => setBalanceCheck(null)} data-family-balance-looked="">
                      {FAMILY_PAYMENT_BALANCE.looked}
                    </Button>
                  ) : (
                    <TextLink to={recordedHref(formData.month)} onClick={() => checkRecorded(formData.month)} arrow>
                      {FAMILY_PAYMENT_HOLD.link(formMonthLabel)}
                      <span className="sr-only"> ({selectedFamilyName})</span>
                    </TextLink>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Only asked to wait (429, C6 R9 Minor 8): nothing was recorded; amber, not a fault. C9 (R12-FINANCE Minor 1): the
              limiter's raw "Rate limit exceeded. Please try again later." in front-desk words (waitSentence). */}
          {submitError && !loading && submitError.outcome === "refused" && submitError.wait && (
            <div role="alert" className="break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small" data-family-wait="">
              <p className="font-medium text-hec-warn">{FAMILY_PAYMENT_WAIT}</p>
              <p className="mt-1 text-hec-ink-soft">{waitSentence(submitError.message)}</p>
              {/* C10 (R13-FINANCE Minor 5): when Record can go again, from the server's own time: counting down, then "now"
                  (Record is off until then). Drawn aria-hidden: the start and the end are said once, above. */}
              {submitError.until !== undefined ? (
                <p id="smart-family-wait-when" className="mt-1 font-medium text-hec-ink tabular-nums" data-family-wait-when="">
                  <span aria-hidden="true">{waitAgainSeconds > 0 ? FAMILY_PAYMENT_WAIT_WHEN.recordIn(waitAgainSeconds) : FAMILY_PAYMENT_WAIT_WHEN.recordNow}</span>
                  {/* What Record's description reads (the countdown above is not read each second). */}
                  <span className="sr-only">{waitAgainSeconds > 0 ? FAMILY_PAYMENT_WAIT_WHEN.started : FAMILY_PAYMENT_WAIT_WHEN.recordNow}</span>
                </p>
              ) : null}
            </div>
          )}
          {/* A refusal that provably wrote nothing is red (C3); the press may be corrected and sent again. */}
          {submitError && !loading && submitError.outcome === "refused" && !submitError.wait && (
            <div role="alert" className="break-words rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small">
              <p className="font-medium text-hec-danger">{FAMILY_PAYMENT_OUTCOME.refused}</p>
              <p className="mt-1 text-hec-ink-soft">{monthsInWords(submitError.message)}</p>
            </div>
          )}
          {/* No answer or already recorded on a family that is not held (a hold was not kept): amber. */}
          {submitError && !loading && submitError.outcome !== "refused" && !heldNow && (
            <div role="alert" className="break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small">
              <p className="font-medium text-hec-warn">{FAMILY_PAYMENT_OUTCOME[submitError.outcome]}</p>
              <p className="mt-1 text-hec-ink-soft">{monthsInWords(submitError.message)}</p>
            </div>
          )}

          <DialogFooter className="sm:flex-wrap">
            <Button type="button" variant="outline" onClick={handleClose} disabled={loading || retrying || pending.sending} className="min-h-hec-target">
              Close without recording
            </Button>
            {/* A35: the held press is still in memory with its key, so the safe way on is to
                send that same payment again: the footer's primary (C4, R7 Minor 3). */}
            {canRetry && unclear && (
              <Button
                type="button"
                onClick={handleRetry}
                disabled={retrying || retryWaiting}
                aria-describedby={retryWaiting ? "smart-family-held-reason smart-family-retry-when" : "smart-family-held-reason"}
                className="min-h-hec-target whitespace-normal text-center"
              >
                {retrying && <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden="true" />}
                {retrying ? FAMILY_PAYMENT_RETRY.busy : FAMILY_PAYMENT_RETRY.button(formatVND(unclear.body.amount))}
              </Button>
            )}
            {!canRetry && (
              <Button
                type="submit"
                disabled={loading || siblings.length === 0 || !allRead || paymentAmount <= 0 || heldNow || recordWaiting || balanceFell || balanceLook}
                aria-describedby={balanceFell || balanceLook ? "smart-family-balance-moved" : heldNow ? "smart-family-held-reason" : failedSiblings.length > 0 ? "smart-family-unread-reason" : recordWaiting ? "smart-family-wait-when" : undefined}
                className="min-h-hec-target whitespace-normal text-center"
              >
                {loading && <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden="true" />}
                {/* C11 (R14-FINANCE Minor 5): no figure on a button that cannot be pressed (the house rule since C7): the
                    amount shows only while Record can send it. Each "off" says what turns it back on. */}
                {loading
                  // C10 (R13-FINANCE Major 1): first the balance is read again (nothing is sent yet), then the payment goes.
                  ? (checkingBalance ? FAMILY_PAYMENT_BALANCE.checking : "Recording...")
                  // C11 (R14-FINANCE Major 1): the balance fell at the last press: the box's Recorded link is the way on.
                  : balanceFell
                    ? FAMILY_PAYMENT_HOLD.recordOffButton
                    : heldNow
                      // By cause (C6, R9 Minor 1): Recorded lifts this tab's hold; a payment listed above is settled there.
                      ? (pendingHere ? FAMILY_PAYMENT_HOLD.recordOffListed : FAMILY_PAYMENT_HOLD.recordOffButton)
                      : balanceLook
                        ? FAMILY_PAYMENT_BALANCE.recordOffLook
                        : recordWaiting
                          ? FAMILY_PAYMENT_WAIT_WHEN.button
                          : failedSiblings.length > 0
                            ? FAMILY_BATCH_RUN.recordOff
                            : paymentAmount > 0 && allRead ? `Record ${formatVND(paymentAmount)}` : "Record payment"}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
