import { useState, useEffect, useMemo, useCallback, useRef, useSyncExternalStore } from "react";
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
  CheckCircle2, XCircle, CircleHelp, RotateCw,
} from "lucide-react";
import { ErrorState, Money, StatusBadge, TextLink } from "@/components/aurelia";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatVND } from "@/lib/money";
import { dayjs, monthKey, todayKey } from "@/lib/date";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { showSeal } from "@/components/fx/showSeal";
import { FAMILY_BALANCES, FAMILY_BATCH_RUN, FINANCE_ACTIONS, joinNames } from "@/lib/copy/finance";
import { newReadPause, retryAfterSeconds, type BalanceRead } from "@/lib/familyBalanceRead";
import { readChildBalances, useSecondsUntil, useWaitAnnouncement } from "./readFamilyBalances";
import {
  PendingFamilyPaymentsPanel,
  REVEAL_HEADING_CLASS,
  invalidateAfterFamilyPayment,
  pendingHoldSentence,
  useDialogWarningFocus,
  useLeaveGuard,
  usePendingFamilyPayments,
} from "./PendingFamilyPayments";

interface BatchFamilyPaymentModalProps {
  open: boolean;
  onClose: () => void;
}

interface Family {
  id: string;
  name: string;
  studentCount: number;
}

/**
 * One selected family and each child's balance as calculate-tuition answered it (C4, R7
 * Major 2). A child whose `read` is not ok could not be read: the family has no total and
 * is not sent until it is read again, and it is listed with the reason, never skipped in silence.
 */
interface FamilyDebtInfo {
  familyId: string;
  familyName: string;
  siblings: { id: string; name: string; read: BalanceRead | null }[];
  /** The family's children could not be read at all. */
  childrenFailed: boolean;
  loaded: boolean;
}

type Step = "select" | "configure" | "processing" | "results";
import { useTuitionMonthConfirmation } from "./TuitionMonthConfirmation";
import { useOwingBills } from "@/hooks/useOwingMonths";
import { earlierOwing, familyOldestOwingMonth, owingRowNote, type FamilyOwingMonth } from "@/lib/owingMonth";

import {
  FAMILY_PAYMENT_HOLD,
  FAMILY_PAYMENT_OUTCOME,
  FAMILY_PAYMENT_PENDING,
  FAMILY_PAYMENT_RETRY,
  FAMILY_PAYMENT_WAIT,
  afterLookup,
  afterResend,
  batchDefaultMemo,
  currentBatchRun,
  endBatchRun,
  familiesHeldByRuns,
  familiesWithKeptPayments,
  endKeptBatchRun,
  forgetBatchRun,
  forgetInFlight,
  forgottenSinceSent,
  functionErrorBody,
  holdFamily,
  holdsAfter,
  isHeld,
  isWaitAnswer,
  keepBatchRun,
  keptMeanwhile,
  markBatchRunFamily,
  monthsInWords,
  newBatchRunRecord,
  newRetryKey,
  readAllInFlight,
  readBatchRuns,
  readFamilyPaymentError,
  readGuard,
  readShownInFlight,
  recordedHref,
  releaseFamily,
  releaseMonth,
  rememberInFlight,
  retryKeyLookup,
  runHeartbeatLapsed,
  runInOrder,
  sessionGuardStorage,
  inFlightStorage,
  settlesInFlight,
  startBatchRun,
  statusOfFunctionError,
  subscribeBatchRun,
  touchBatchRun,
  touchInFlight,
  updateBatchRun,
  waitUnlessStopped,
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
  /** A refusal that only asked to wait (429, C6 R9 Minor 8): said in amber, not as a fault. */
  wait?: boolean;
}

/** A selected family left out of Record, and why (C4: never skipped in silence). */
interface SkippedFamily {
  familyId: string;
  familyName: string;
  reason: string;
  /**
   * The reason as said on the Results step, where there is no row to press Read again on (C6,
   * R9 Minor 6). Absent: the same words.
   */
  resultReason?: string;
}

/** How many times one family's payment waits for the payment service's limit (10 a minute) before it is reported. */
const PAYMENT_MAX_WAITS = 3;

const amountIn = (amounts: Map<string, string>, familyId: string) => parseInt(amounts.get(familyId) || "0") || 0;

/** Every child read, with a figure: only then has the family a debt. */
const isFullyRead = (f: FamilyDebtInfo) => !f.childrenFailed && f.siblings.length > 0 && f.siblings.every((s) => s.read?.ok === true);
/** The family's debt, added up here from the balances the function answered; null while any could not be read. */
const debtOfFamily = (f: FamilyDebtInfo): number | null =>
  isFullyRead(f) ? f.siblings.reduce((sum, s) => sum + (s.read?.ok ? s.read.debt : 0), 0) : null;

export function BatchFamilyPaymentModal({ open, onClose }: BatchFamilyPaymentModalProps) {
  const [step, setStep] = useState<Step>("select");
  const [families, setFamilies] = useState<Family[]>([]);
  // The family list's read (C4, R7 Major 2): a failed read is said, never "(0)".
  const [familiesFailed, setFamiliesFailed] = useState(false);
  const [selectedFamilyIds, setSelectedFamilyIds] = useState<Set<string>>(new Set());
  const [familyDebts, setFamilyDebts] = useState<Map<string, FamilyDebtInfo>>(new Map());
  const [loadingFamilies, setLoadingFamilies] = useState(false);
  const [loadingDebts, setLoadingDebts] = useState(false);
  // Balances read so far, and until when calculate-tuition asked to wait (display only).
  const [readProgress, setReadProgress] = useState({ done: 0, total: 0 });
  const [waitUntil, setWaitUntil] = useState(0);
  const waitSeconds = useSecondsUntil(waitUntil);
  // Said once when a wait starts and once when it ends, never each second (C5, R8 Minor 7).
  const waitSaid = useWaitAnnouncement(waitSeconds > 0, FAMILY_BALANCES.waitStarted, FAMILY_BALANCES.waitEnded);
  const pauseRef = useRef(newReadPause(setWaitUntil));
  // Each read of the selection gets a number; an answer to an older one is dropped.
  const debtRun = useRef(0);
  const [processing, setProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  // The payment service asked to wait (429) before the next family (C4, R7 Minor 4): shown, never a silent drop.
  const [payWait, setPayWait] = useState<{ until: number; family: string } | null>(null);
  const payWaitSeconds = useSecondsUntil(payWait?.until ?? 0);
  const payWaitSaid = useWaitAnnouncement(
    !!payWait && payWaitSeconds > 0,
    FAMILY_BALANCES.paymentWaitStarted(payWait?.family ?? "the next family"),
    FAMILY_BALANCES.paymentWaitEnded,
  );
  // The signed-in admin (C5, R8 Major 1): each payment kept in flight is theirs.
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // C5 (R8 Major 2): the run going in this tab, if any (a dialog opened again while an earlier
  // run still finishes sees it), and the stop flag of the run THIS dialog started. Closing or
  // leaving the dialog sets it; the loop then stops before the next family. One flag per run,
  // so reopening the dialog never un-stops a run that was told to stop.
  const tabRun = useSyncExternalStore(subscribeBatchRun, currentBatchRun, currentBatchRun);
  const runStop = useRef<{ stopped: boolean } | null>(null);
  const stopOwnRun = () => {
    if (runStop.current && !runStop.current.stopped) {
      runStop.current.stopped = true;
      updateBatchRun({ stopping: true });
    }
  };
  // A run of an earlier opening of this dialog (or of another one in this tab) is still finishing.
  const earlierRunGoing = !!tabRun && !processing;
  const [results, setResults] = useState<ProcessingResult[]>([]);
  // The selected families the last run did not send, with the reason (C4).
  const [skippedAtRun, setSkippedAtRun] = useState<SkippedFamily[]>([]);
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
  // Families settled for a month (a Retry, or a payment found in flight, answered recorded or deleted).
  const releaseHolds = (familyIds: string[], month: string) =>
    setUnconfirmed((prev) => familyIds.reduce((acc, id) => releaseFamily(acc, id, month), new Set(prev)));
  // Recorded lists every bill of the month, so opening it counts as having looked for every
  // no-answer family this tab held for that month at once, and at every kept Batch run of that
  // month (C6). A payment kept in flight is NOT forgotten here (C5, R8 Major 1): another tab may
  // still be sending it; it goes when its own key is answered, or by "I have checked" on it.
  const lookedAt = (month: string) => {
    setUnconfirmed((prev) => releaseMonth(prev, month));
    pending.lookedAt(month);
  };
  /**
   * Hold one family and month at once, in storage as well as on screen (C5, R8 Major 2): a run
   * cut short by Back still leaves the hold for each family whose answer was unclear. Storage is
   * written straight away (the component may be gone before React renders again); the screen's set
   * is built from the one it replaces, so with storage refused each hold is kept, not replaced by
   * the next (C6, R9 Minor 9).
   */
  const holdNow = (familyId: string, month: string) => {
    const storage = sessionGuardStorage();
    writeGuard(storage, holdFamily(readGuard(storage), familyId, month));
    setUnconfirmedState((prev) => holdFamily(prev, familyId, month));
  };
  // The payments of the last run that got no clear answer, as they were sent (keys
  // included), by family, while this dialog stays open: Retry sends exactly these
  // again (A35). Memory only: a memo holds the family's name. Each is also kept in this
  // tab's storage, without the memo, from BEFORE it was sent (C4, R7 Major 3).
  const [unclearSent, setUnclearSent] = useState<Map<string, SentPayment>>(new Map());
  // The families of `unclearSent` whose payment this browser kept before it was sent (C8, R11-FINANCE Major 2):
  // only for those can a Retry tell that another tab has checked and forgotten the payment since. Kept apart from
  // the body, which is sent as it was.
  const [unclearKept, setUnclearKept] = useState<Set<string>>(new Set());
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

  /**
   * One family's payment, waiting when the payment service says "too many" (429: refused
   * before anything is read, so the SAME body, key included, is sent again; C4, R7 Minor 4).
   * Any other answer is the family's answer. `key`: the payment's retry key. Every send after
   * a wait is a new send of it, recorded on its kept entry first (C7, R10-FINANCE Minor 5), so
   * "forget" is never offered in another tab while that send may still be on its way.
   */
  const sendWithPace = async (call: () => Promise<any>, familyName: string, shouldStop: () => boolean = () => false, key?: string) => {
    for (let waits = 0; ; waits++) {
      if (waits > 0 && key) touchInFlight(inFlightStorage(), key, Date.now());
      try {
        return await call();
      } catch (e: any) {
        if (e?.status !== 429 || waits >= PAYMENT_MAX_WAITS) throw e;
        const seconds = retryAfterSeconds(429, e?.body ?? null) ?? 30;
        setPayWait({ until: Date.now() + seconds * 1000, family: familyName });
        // The dialog closed during the wait (C5, R8 Major 2): nothing is sent again; the 429
        // itself is the answer (refused before anything was read, so nothing was recorded).
        const stopped = await waitUnlessStopped(seconds * 1000, shouldStop);
        setPayWait(null);
        if (stopped) throw e;
      }
    }
  };

  // The receipt date starts as today in Hanoi (todayKey), never the UTC day: between 00:00 and 07:00
  // Hanoi the UTC day is yesterday, and on the 1st last month (C7, R10-FINANCE Minor 1). The default it
  // was last given, so a dialog opened on a later day moves it on unless the admin typed a date.
  const dateDefault = useRef(todayKey());
  const [sharedSettings, setSharedSettings] = useState({
    method: "Bank Transfer",
    occurredAt: dateDefault.current,
    memo: "",
    month: monthKey(),
  });

  // Per-family amount overrides (familyId -> amount string)
  const tuitionMonth = useTuitionMonthConfirmation(sharedSettings.month, open);
  const [familyAmounts, setFamilyAmounts] = useState<Map<string, string>>(new Map());

  const queryClient = useQueryClient();

  // Payments sent before this page was left (C4, R7 Major 3): asked about with their own
  // keys each time the dialog opens; Send again uses the same key.
  const pending = usePendingFamilyPayments({
    open,
    userId,
    send: sendSmartFamilyPayment,
    nameOf: (id) => families.find((f) => f.id === id)?.name ?? null,
    onSettled: (entry) => releaseHolds([entry.familyId], entry.month),
    queryClient,
  });
  // The dialog's first focus: the warning at the top (a run still finishing, a payment kept), else
  // the title; never the month field with the warnings scrolled away above it (C6, R9 Major 1).
  const warningFocus = useDialogWarningFocus(open);

  // Closed while a run is going (the parent closed it), or unmounted (Back, a route change): the
  // run stops before the next family (C5, R8 Major 2). The family on its way keeps its in-flight
  // entry until its answer comes, and that answer is still written to storage.
  useEffect(() => {
    if (!open) stopOwnRun();
  }, [open]);
  useEffect(() => () => stopOwnRun(), []);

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
      setSkippedAtRun([]);
      setUnclearSent(new Map());
      setUnclearKept(new Set());
      setRetryNote(null);
      // Opened on a later day (a tab left open overnight): today's date, unless the admin typed one.
      const was = dateDefault.current;
      const today = todayKey();
      dateDefault.current = today;
      setSharedSettings((prev) => (prev.occurredAt === was ? { ...prev, occurredAt: today } : prev));
    }
  }, [open]);

  const loadFamilies = async () => {
    setLoadingFamilies(true);
    setFamiliesFailed(false);
    try {
      const { data: studentsData, error } = await supabase
        .from("students")
        .select("family_id, families(id, name)")
        .eq("is_active", true)
        .not("family_id", "is", null);

      if (error || !studentsData) {
        setFamilies([]);
        setFamiliesFailed(true);
        return;
      }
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
    } catch {
      setFamilies([]);
      setFamiliesFailed(true);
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

  /** One family's children (a read of names only), or null when that read failed. */
  const readChildren = async (familyId: string): Promise<{ id: string; full_name: string }[] | null> => {
    try {
      const { data, error } = await supabase
        .from("students")
        .select("id, full_name")
        .eq("family_id", familyId)
        .eq("is_active", true)
        .order("full_name");
      return error || !data ? null : data;
    } catch {
      return null;
    }
  };

  /** A family's info from its children and their reads, highest debt first, unread ones after. */
  const familyInfo = (family: { id: string; name: string }, children: { id: string; full_name: string }[] | null, reads: BalanceRead[]): FamilyDebtInfo => {
    const siblings = (children ?? []).map((s, i) => ({ id: s.id, name: s.full_name, read: reads[i] ?? null }));
    siblings.sort((a, b) => {
      const da = a.read?.ok ? a.read.debt : null;
      const db = b.read?.ok ? b.read.debt : null;
      if (da !== null && db !== null) return db - da;
      if (da !== null) return -1;
      if (db !== null) return 1;
      return a.name.localeCompare(b.name);
    });
    return { familyId: family.id, familyName: family.name, siblings, childrenFailed: children === null, loaded: true };
  };

  // Load debts for selected families when moving to configure step. Children's balances are
  // read a few at a time, waiting when calculate-tuition asks to (C4, R7 Major 2): it allows
  // 30 a minute, and a dozen families used to trip it. A failed read is never a debt of 0.
  const loadDebtsForSelected = useCallback(async () => {
    const run = ++debtRun.current;
    setLoadingDebts(true);
    setReadProgress({ done: 0, total: 0 });
    const chosen = families.filter((f) => selectedFamilyIds.has(f.id));
    const month = sharedSettings.month;

    const childrenOf = await Promise.all(chosen.map((f) => readChildren(f.id)));
    if (run !== debtRun.current) return;
    const allChildren = childrenOf.flatMap((c) => c ?? []);
    setReadProgress({ done: 0, total: allChildren.length });
    let done = 0;
    const reads = await readChildBalances(allChildren.map((c) => c.id), month, pauseRef.current, () => {
      done += 1;
      if (run === debtRun.current) setReadProgress({ done, total: allChildren.length });
    });
    if (run !== debtRun.current) return;

    const newDebts = new Map<string, FamilyDebtInfo>();
    const newAmounts = new Map<string, string>();
    let at = 0;
    chosen.forEach((family, i) => {
      const children = childrenOf[i];
      const own = reads.slice(at, at + (children?.length ?? 0));
      at += children?.length ?? 0;
      const info = familyInfo(family, children, own);
      newDebts.set(family.id, info);
      // Default amount = the family's debt, only when every child was read (C4): an unread
      // family starts empty, never at a smaller real-looking figure.
      const debt = debtOfFamily(info);
      newAmounts.set(family.id, debt === null ? "" : debt > 0 ? debt.toString() : "0");
    });

    setFamilyDebts(newDebts);
    setFamilyAmounts(newAmounts);
    setLoadingDebts(false);
  }, [selectedFamilyIds, families, sharedSettings.month]);

  /** Read one family again (its children, then every child's balance): its row's Read again. */
  const rereadFamily = async (familyId: string) => {
    const run = debtRun.current;
    const family = families.find((f) => f.id === familyId);
    if (!family) return;
    setFamilyDebts((prev) => {
      const next = new Map(prev);
      const was = next.get(familyId);
      if (was) next.set(familyId, { ...was, childrenFailed: false, siblings: was.siblings.map((s) => ({ ...s, read: null })) });
      return next;
    });
    const children = await readChildren(familyId);
    const reads = children ? await readChildBalances(children.map((c) => c.id), sharedSettings.month, pauseRef.current) : [];
    if (run !== debtRun.current) return;
    const info = familyInfo(family, children, reads);
    setFamilyDebts((prev) => new Map(prev).set(familyId, info));
    const debt = debtOfFamily(info);
    // Fill the amount only when the admin had none in the field (never over a typed amount).
    setFamilyAmounts((prev) => {
      const next = new Map(prev);
      if (!(prev.get(familyId) ?? "").trim() && debt !== null) next.set(familyId, debt > 0 ? debt.toString() : "0");
      return next;
    });
  };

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

  // Who is sent and who is not, with the reason (C4): only a family whose every child was
  // read and whose amount is above 0. The rest are listed, never left out in silence.
  const { toSend, skipped } = useMemo(() => {
    const send: FamilyDebtInfo[] = [];
    const skip: SkippedFamily[] = [];
    for (const f of selectedFamiliesWithDebt) {
      const unread = f.siblings.filter((s) => !s.read?.ok).map((s) => s.name);
      const reason = f.childrenFailed
        ? FAMILY_BALANCES.skipChildrenFailed
        : f.siblings.length === 0
          ? FAMILY_BALANCES.skipNoChildren
          : unread.length > 0
            ? FAMILY_BALANCES.skipUnread(joinNames(unread))
            : amountIn(familyAmounts, f.familyId) <= 0
              ? FAMILY_BALANCES.skipZero
              : null;
      // On Results there is no row to press Read again on (C6, R9 Minor 6).
      const resultReason = f.childrenFailed
        ? FAMILY_BALANCES.skipChildrenFailedAtResults
        : f.siblings.length > 0 && unread.length > 0
          ? FAMILY_BALANCES.skipUnreadAtResults(joinNames(unread))
          : undefined;
      if (reason) skip.push({ familyId: f.familyId, familyName: f.familyName, reason, ...(resultReason ? { resultReason } : {}) });
      else send.push(f);
    }
    return { toSend: send, skipped: skip };
  }, [selectedFamiliesWithDebt, familyAmounts]);

  const notFullyRead = selectedFamiliesWithDebt.filter((f) => !isFullyRead(f) && !(f.siblings.length === 0 && !f.childrenFailed));
  // The debt across the selected families, added up here: withheld while any is not fully read.
  const grandTotalDebt = useMemo(() =>
    notFullyRead.length > 0 ? null : selectedFamiliesWithDebt.reduce((sum, f) => sum + (debtOfFamily(f) ?? 0), 0),
    [selectedFamiliesWithDebt, notFullyRead.length]
  );

  // What Record sends: the families to send only.
  const grandTotalPayment = useMemo(() =>
    toSend.reduce((sum, f) => sum + amountIn(familyAmounts, f.familyId), 0),
    [toSend, familyAmounts]
  );

  const settleAllFamilies = () => {
    const newAmounts = new Map(familyAmounts);
    for (const f of selectedFamiliesWithDebt) {
      const debt = debtOfFamily(f);
      // Only a family whose every child was read (C4); an unread one keeps what it has.
      if (debt !== null) newAmounts.set(f.familyId, debt.toString());
    }
    setFamilyAmounts(newAmounts);
  };

  // Leaving the page while a payment is on its way asks first (C4, R7 Major 3).
  useLeaveGuard(processing || retrying || pending.sending);

  // Process all payments
  const processAllPayments = async () => {
    if (!tuitionMonth.confirmed) { toast.error("Confirm the tuition month before recording payments"); return; }
    const runMonth = sharedSettings.month;
    const runMonthLabel = dayjs(`${runMonth}-01`).format("MMMM YYYY");
    // Every family whose every child was read and whose amount is above 0 (C4); the
    // others are listed with the reason in the results, as they were before Record.
    const toProcess = toSend;
    // C5 (R8 Major 2): a family with a payment kept in flight (another tab, or another admin at this
    // desk, C6) is not sent: the store is read again here, now; and C6: nor one a kept Batch run sent.
    const ids = toProcess.map((f) => f.familyId);
    // C8 (R11-FINANCE Major 1): a run still going in another tab holds every family it has not answered yet.
    const kept = [...new Set([
      ...familiesWithKeptPayments(readShownInFlight(inFlightStorage(), userId, Date.now()), ids, runMonth),
      ...familiesHeldByRuns(readBatchRuns(inFlightStorage(), Date.now()), ids, runMonth, Date.now()),
    ])];
    if (kept.length > 0) {
      const names = toProcess.filter((f) => kept.includes(f.familyId)).map((f) => f.familyName);
      toast.warning(FAMILY_BATCH_RUN.keptFound(joinNames(names), names.length, runMonthLabel));
      pending.reload();
      return;
    }
    // One run at a time in this tab (C5, R8 Major 2): an earlier run still finishing keeps this one from starting.
    const runId = newRetryKey();
    if (!startBatchRun(runMonth, toProcess.map((f) => f.familyId), runId)) {
      toast.warning(FAMILY_BATCH_RUN.stillGoing);
      return;
    }
    // C6 (R8 Major 2 / R9 Minor 5): the run itself is kept in this browser before its first family is
    // sent, and each family's answer is added as it comes, so a run cut short (closed, Back, a closed
    // tab) is listed the next time a family dialog opens. No name and no memo: ids, amounts, answers.
    const runStore = inFlightStorage();
    keepBatchRun(runStore, newBatchRunRecord(runId, userId, runMonth, toProcess.map((f) => ({ familyId: f.familyId, amount: amountIn(familyAmounts, f.familyId) })), Date.now()), Date.now());
    const stop = { stopped: false };
    runStop.current = stop;
    // The loop came to its end on its own terms (not an unexpected throw): with the dialog still open,
    // its results are shown, and the kept record of the run can go.
    let ranToEnd = false;
    // C8 (R11-FINANCE Major 1): while this run goes, other tabs hold every family it has not answered yet, for as
    // long as they hear from it (BATCH_RUN_ALIVE_MS). When this page was paused longer than that (a frozen tab, a
    // sleeping laptop), another tab may have stopped holding them and recorded one by hand: the run then sends no
    // further family. `lastBeat`: when this run last said it is going (its start, each heartbeat, each family's mark).
    let lastBeat = Date.now();
    let lapsed = false;
    const beat = () => {
      const t = Date.now();
      if (runHeartbeatLapsed(lastBeat, t)) lapsed = true;
      lastBeat = t;
    };
    const runLapsed = () => {
      if (!lapsed && runHeartbeatLapsed(lastBeat, Date.now())) lapsed = true;
      return lapsed;
    };
    // While it goes, the run says so every 30 s, so no other tab clears its record (C6 review); a closed
    // tab stops saying so, and two minutes later the record can be cleared. C8: once lapsed it stops saying
    // so (it sends nothing more), so other tabs see it end.
    const heartbeat = window.setInterval(() => {
      beat();
      if (!lapsed) touchBatchRun(runStore, runId, lastBeat);
    }, 30_000);
    // Families left out mid-run because something held them by the time the run reached them (C8).
    const skippedMid: SkippedFamily[] = [];
    setProcessing(true);
    setStep("processing");
    setProcessingProgress(0);
    // In the Results' own words: no "press Read again on its row" where there is no row (R9 Minor 6).
    setSkippedAtRun(skipped.map((s) => ({ ...s, reason: s.resultReason ?? s.reason })));

    const newResults: ProcessingResult[] = [];
    const newUnclear = new Map<string, SentPayment>();
    // The families whose payment this browser kept before sending it (C8, R11 Major 2).
    const keptSent = new Set<string>();
    setRetryNote(null);
    let completed = 0;
    // Stopped before every family was sent (the dialog was closed or left): never a Seal then.
    let stoppedEarly = false;

    try {
      // One family after another; the run stops before the next family once the dialog is
      // closed or left (stop.stopped). The family on its way finishes: its answer is its own.
      const run = await runInOrder(toProcess, async (family) => {
        const amount = amountIn(familyAmounts, family.familyId);
        const familyDebt = debtOfFamily(family) ?? 0;
        let sent: SentPayment | null = null;

        // C8 (R11-FINANCE Major 1): the holds read again before EACH family, not only before the first. A run paced
        // by the function's limit takes minutes; meanwhile another tab (or another admin at this desk) may have
        // started a payment for a family this run has not reached, or another run may hold it. Then nothing is sent
        // for it, and the Results say why. Its line in the kept run says "Not recorded: nothing was written for it"
        // (refused: this run provably wrote nothing), so no other tab reads it as about to be sent; what holds it is
        // the payment or run found here, listed in its own right.
        const checkedAt = Date.now();
        if (keptMeanwhile(readAllInFlight(inFlightStorage()), readBatchRuns(runStore, checkedAt), runId, family.familyId, runMonth, checkedAt, readGuard(sessionGuardStorage()))) {
          beat();
          markBatchRunFamily(runStore, runId, family.familyId, "refused", Date.now());
          skippedMid.push({ familyId: family.familyId, familyName: family.familyName, reason: FAMILY_BATCH_RUN.keptMidRun });
          completed++;
          updateBatchRun({ done: completed });
          setProcessingProgress(Math.round((completed / toProcess.length) * 100));
          return;
        }

        try {
          const body = {
            familyId: family.familyId,
            amount,
            method: sharedSettings.method,
            occurredAt: new Date(sharedSettings.occurredAt).toISOString(),
            memo: sharedSettings.memo || batchDefaultMemo(family.familyName),
            month: sharedSettings.month,
            // Only when the extra-credit line was shown (OVERPAYMENT).
            leftoverHandling: amount > familyDebt ? "credit_next_bill" : undefined,
            // One key per family's payment (A35): the function records it as the payment's
            // id, so this payment sent again (Retry) is never a second one.
            idempotencyKey: newRetryKey(),
          };
          // Kept in this browser BEFORE it is sent (C4, R7 Major 3), owned by this admin (C5):
          // a tab lost mid-run still knows each payment on its way and its key; the next dialog
          // asks about it first.
          // Whether this browser kept it (C8): only then can a later Retry tell it was forgotten in another tab.
          const keptAtSend = rememberInFlight(inFlightStorage(), body, sharedSettings.memo.trim() ? "typed" : "batch-default", Date.now(), userId) !== null;
          if (keptAtSend) keptSent.add(family.familyId);
          sent = body;
          // With the payment's key (C7, R10 Minor 2): a dialog that finds the same payment kept in flight lists
          // it once, and its answer there reaches the run's line too.
          beat();
          markBatchRunFamily(runStore, runId, family.familyId, "sending", Date.now(), body.idempotencyKey);
          const data = await sendWithPace(() => sendSmartFamilyPayment(body), family.familyName, () => stop.stopped, body.idempotencyKey);
          // A definite answer: no longer in flight.
          forgetInFlight(inFlightStorage(), body.idempotencyKey);
          beat();
          markBatchRunFamily(runStore, runId, family.familyId, "recorded", Date.now());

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
            wait: outcome === "refused" && isWaitAnswer(status),
          });
          // Kept with the run (C6). A family never sent (a throw before the send) stays "queued".
          if (sent) {
            beat();
            markBatchRunFamily(runStore, runId, family.familyId, outcome, Date.now());
          }
          // Refused or already recorded is a definite answer; no answer keeps it in flight, with its key.
          if (sent && settlesInFlight(outcome)) forgetInFlight(inFlightStorage(), sent.idempotencyKey);
          // No clear answer: kept, with its key, for Retry while this dialog is open.
          if (outcome === "unknown" && sent) newUnclear.set(family.familyId, sent);
          // Every press with no clear answer (or "already recorded") waits for the admin to look
          // before it can be sent again, from here or from Record a family payment. Written at
          // once (C5), so a run cut short still leaves it.
          if (holdsAfter(outcome)) holdNow(family.familyId, runMonth);
        }

        completed++;
        updateBatchRun({ done: completed });
        setProcessingProgress(Math.round((completed / toProcess.length) * 100));
        // C8: stops before the next family once the dialog is closed or left, or once this page was paused too long.
      }, () => stop.stopped || runLapsed());

      // Families left out mid-run (C8), each with why: never in silence.
      if (skippedMid.length > 0) setSkippedAtRun((prev) => [...prev, ...skippedMid]);
      // Stopped early: the families not reached are listed as not sent, with the reason (never in silence).
      stoppedEarly = run.stopped;
      if (run.stopped) {
        const reached = new Set([...newResults.map((r) => r.familyId), ...skippedMid.map((s) => s.familyId)]);
        setSkippedAtRun((prev) => [
          ...prev,
          ...toProcess.filter((f) => !reached.has(f.familyId)).map((f) => ({
            familyId: f.familyId,
            familyName: f.familyName,
            // C8: a run stopped because its page was paused says so (the dialog was not closed or left).
            reason: lapsed && !stop.stopped ? FAMILY_BATCH_RUN.pausedMidRun : FAMILY_BATCH_RUN.notReached,
          })),
        ]);
      }
      ranToEnd = true;
    } finally {
      // Its results are shown here (the dialog was never closed or left): the kept record goes. A run
      // whose dialog was closed or left keeps it, marked ended, listed the next time a family dialog opens (C6).
      // C8: so does a run stopped because its page was paused (other tabs may have acted on it meanwhile).
      window.clearInterval(heartbeat);
      if (ranToEnd && !stop.stopped && !lapsed) forgetBatchRun(runStore, runId, Date.now(), true);
      else endKeptBatchRun(runStore, runId, Date.now());
      endBatchRun();
      if (runStop.current === stop) runStop.current = null;
    }

    setUnclearSent(newUnclear);
    setUnclearKept(new Set([...keptSent].filter((id) => newUnclear.has(id))));
    setResults(newResults);
    setResultsMonth(runMonth);
    setProcessing(false);
    setStep("results");
    // every family's payment was recorded (the function answered yes for each), and none was left
    // unsent by a stop (C5 review: the Seal is global and would show on the page the admin moved to),
    // nor left out mid-run because something held it (C8: that is for the admin to look at, not a success)
    if (!stoppedEarly && skippedMid.length === 0 && newResults.length > 0 && newResults.every(r => r.success)) showSeal("Recorded");

    // Every list the payments changed, the admin home's balances included (C4).
    invalidateAfterFamilyPayment(queryClient);
  };

  /**
   * Retry (A35): every payment of the last run with no clear answer, sent again exactly as
   * it was, each with its own key. First one lookup: only a function that says it records a
   * key once gets the payments again (an older deploy refuses the lookup and records
   * nothing). A family's hold is lifted only when its answer settles the first press:
   * recorded, or recorded and deleted since. Anything else keeps the hold and the key.
   */
  const retryUnclear = async () => {
    const waiting = results.filter((r) => r.outcome === "unknown" && unclearSent.has(r.familyId));
    if (waiting.length === 0 || retrying || processing) return;
    const month = resultsMonth;
    const label = dayjs(`${month}-01`).format("MMMM YYYY");
    // C8 (R11-FINANCE Major 2): a payment kept when it was sent whose key is no longer kept was checked and forgotten
    // in another tab, where the family may have been recorded with a new amount since: it is not sent again. Its
    // Retry goes and its hold stays (Recorded payments lifts it); its line says why.
    const forgotten = (familyId: string) =>
      forgottenSinceSent(inFlightStorage(), unclearSent.get(familyId)?.idempotencyKey ?? "", unclearKept.has(familyId));
    const goneIds: string[] = [];
    const dropGone = (ids: string[]) => {
      if (ids.length === 0) return;
      setResults((prev) => prev.map((r) => (ids.includes(r.familyId) ? { ...r, error: FAMILY_PAYMENT_PENDING.forgottenElsewhere } : r)));
      setUnclearSent((prev) => {
        const next = new Map(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      setUnclearKept((prev) => new Set([...prev].filter((id) => !ids.includes(id))));
      toast.warning(FAMILY_PAYMENT_PENDING.forgottenElsewhere);
    };
    // Read before anything is sent, the lookup included.
    const pendingResults = waiting.filter((r) => {
      if (!forgotten(r.familyId)) return true;
      goneIds.push(r.familyId);
      return false;
    });
    if (pendingResults.length === 0) {
      dropGone(goneIds);
      return;
    }
    setRetrying(true);
    setRetryNote(null);
    try {
      const firstKey = unclearSent.get(pendingResults[0].familyId)!.idempotencyKey;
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
      // Stops before the next family once the dialog is closed or left (C5, R8 Major 2).
      const stop = { stopped: false };
      runStop.current = stop;
      for (const r of pendingResults) {
        if (stop.stopped) break;
        const sent = unclearSent.get(r.familyId)!;
        // Every tab now knows it was sent again (no "forget" offered for 10 minutes; C6 review).
        touchInFlight(inFlightStorage(), sent.idempotencyKey, Date.now());
        // C8 (R11 Major 2): read the store again just before sending this one (the lookup and the families before it
        // took time), after the touch so a forget in another tab from now on is refused as "still on its way".
        if (forgotten(r.familyId)) {
          goneIds.push(r.familyId);
          continue;
        }
        try {
          // Paced on the payment limit like the first run (C4 review): a 429 is refused before
          // anything is read, so the same body, key included, goes again after the wait.
          const data = await sendWithPace(() => sendSmartFamilyPayment(sent), r.familyName, () => stop.stopped, sent.idempotencyKey);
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
        releaseHolds(settled, month);
        settled.forEach((id) => forgetInFlight(inFlightStorage(), unclearSent.get(id)?.idempotencyKey ?? ""));
        setUnclearSent((prev) => {
          const next = new Map(prev);
          settled.forEach((id) => next.delete(id));
          return next;
        });
        invalidateAfterFamilyPayment(queryClient);
      }
    } finally {
      if (runStop.current?.stopped === false) runStop.current = null;
      setRetrying(false);
      // The ones forgotten in another tab (C8), found before the lookup or just before their own send.
      dropGone(goneIds);
    }
  };

  const handleClose = () => {
    if (processing || retrying || pending.sending) return; // prevent close during processing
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

  // Families to send that cannot be sent again until the admin has looked at Recorded
  // (an earlier press for this month got no answer), or whose payment sent before this
  // page was left is not settled yet (C4). Record stays off while any is to be sent: no run
  // starts while a family in it is held or has a payment kept in flight (C5, R8 Major 2).
  const waitingToBeChecked = toSend.filter(
    (f) => isHeld(unconfirmed, f.familyId, sharedSettings.month) || pending.pendingFor(f.familyId, sharedSettings.month),
  );
  // The same families, by why (C5, R8 Minor 5): a tab hold has its link on the row; a payment
  // kept in flight is checked in the panel at the top.
  const heldList = waitingToBeChecked.filter((f) => isHeld(unconfirmed, f.familyId, sharedSettings.month)).map((f) => f.familyName);
  // Held by something listed at the top, by which (C8, R11-FINANCE Minor 7 and Major 1): a family a run RECORDED is
  // named apart (what to do is check Recorded), and so is one a run still going will send; the rest (a payment kept
  // in flight, a run's payment with no answer seen) is "listed at the top".
  const listedHolds = waitingToBeChecked
    .filter((f) => !isHeld(unconfirmed, f.familyId, sharedSettings.month) && pending.pendingFor(f.familyId, sharedSettings.month))
    .map((f) => ({ name: f.familyName, kind: pending.holdOf(f.familyId, sharedSettings.month)?.kind }));
  const recordedByRunList = listedHolds.filter((h) => h.kind === "batch-run-recorded").map((h) => h.name);
  const goingRunList = listedHolds.filter((h) => h.kind === "batch-run-going").map((h) => h.name);
  const pendingList = listedHolds.filter((h) => h.kind !== "batch-run-recorded" && h.kind !== "batch-run-going").map((h) => h.name);
  const heldNames = joinNames(heldList);
  const pendingNames = joinNames(pendingList);
  const recordedByRunNames = joinNames(recordedByRunList);
  const goingRunNames = joinNames(goingRunList);
  const monthLabel = dayjs(`${sharedSettings.month}-01`).format("MMMM YYYY");
  // Opens Finance > Recorded for the month and counts as having looked (for every
  // no-answer family of that month); the dialog closes so the list is visible.
  const checkRecorded = (month: string) => {
    lookedAt(month);
    onClose();
  };
  // The footer's Record is live (the same test as its `disabled`, below).
  const recordLive = !(loadingDebts || grandTotalPayment <= 0 || waitingToBeChecked.length > 0 || earlierRunGoing);
  // Why Record is off, said beside it (C6, R9 Major 1: a run still finishing used to say it only at the top).
  const recordOffSaid = step === "configure" && !loadingDebts && (waitingToBeChecked.length > 0 || earlierRunGoing);

  const skippedList = (list: SkippedFamily[], id: string) => (
    <section aria-labelledby={id} className="space-y-2 rounded-hec-md border border-hec-line bg-hec-sunken p-3 text-hec-small">
      <h3 id={id} className="font-medium text-hec-ink">{FAMILY_BALANCES.skippedTitle(list.length)}</h3>
      <p className="text-hec-ink-soft">{FAMILY_BALANCES.skippedIntro}</p>
      <ul className="space-y-1">
        {list.map((s) => (
          <li key={s.familyId} className="break-words text-hec-ink">
            <span className="whitespace-normal hyphens-none font-medium">{s.familyName}</span>
            {`: ${s.reason}`}
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <Dialog open={open} onOpenChange={() => { if (!processing) handleClose(); }}>
      <DialogContent
        className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col grid-cols-[minmax(0,1fr)]"
        onOpenAutoFocus={warningFocus.onOpenAutoFocus}
        data-step={step}
      >
        <DialogHeader>
          <DialogTitle ref={warningFocus.titleRef} tabIndex={-1} className={`flex items-center gap-2 ${REVEAL_HEADING_CLASS}`}>
            <Users className="h-5 w-5" aria-hidden="true" />
            {/* The same name as the button that opens it (C4, R7 Minor 9). */}
            {FINANCE_ACTIONS.batch}
          </DialogTitle>
          <DialogDescription>
            {step === "select" && "Choose the families to record a payment for"}
            {step === "configure" && "Check each family's debt and the amount to record"}
            {step === "processing" && "Recording the payments, one family at a time"}
            {step === "results" && "What each payment came to"}
          </DialogDescription>
        </DialogHeader>

        {/* Step indicators */}
        <div className="flex flex-wrap items-center gap-2 text-hec-caption text-hec-ink-soft">
          {["select", "configure", "processing", "results"].map((s, i) => (
            <div key={s} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3" aria-hidden="true" />}
              <span className={(step === s ? "font-semibold text-hec-ink" : "")} aria-current={step === s ? "step" : undefined}>
                {s === "select" ? "Select" : s === "configure" ? "Configure" : s === "processing" ? "Process" : "Results"}
              </span>
            </div>
          ))}
        </div>

        <Separator />

        {/* No scroll anchoring in the scrolled part (C6, R9 Major 1): a warning inserted at the top must
            not push the view down to keep a field below in place. */}
        <ScrollArea className="flex-1 pr-4 [&>[data-radix-scroll-area-viewport]]:[overflow-anchor:none]" style={{ minHeight: 0 }}>
          {/* A run started by an earlier opening of this dialog is still finishing in this tab (C5,
              R8 Major 2): no new run until it ends. Its heading takes the first focus (C6, R9 Major 1). */}
          {(step === "select" || step === "configure") && earlierRunGoing && tabRun && (
            <div className="py-2">
              <div role="status" className="space-y-1 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small" data-batch-run-going="">
                <h3
                  id="batch-family-run-going-title"
                  ref={warningFocus.reveal}
                  tabIndex={-1}
                  data-reveal-heading=""
                  className={`flex items-center gap-2 font-medium text-hec-warn ${REVEAL_HEADING_CLASS}`}
                >
                  <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
                  <span className="min-w-0">{FAMILY_BATCH_RUN.earlierTitle}</span>
                </h3>
                <p className="text-hec-ink-soft">{FAMILY_BATCH_RUN.earlierBody(tabRun.done, tabRun.familyIds.length, tabRun.stopping)}</p>
              </div>
            </div>
          )}

          {/* Payments sent with no confirmed answer, and runs whose results were not seen, asked about
              first (C4, R7 Major 3; C5; C6). The Recorded link is filled only while the footer's own
              primary (Next, Record) is off: one filled primary (R9 Minor 9). */}
          {(step === "select" || step === "configure") && pending.shown && (
            <div className="py-2">
              <PendingFamilyPaymentsPanel
                pending={pending}
                onCheckRecorded={checkRecorded}
                revealRef={warningFocus.reveal}
                quietLink={() => (step === "select" ? selectedFamilyIds.size > 0 : recordLive)}
              />
            </div>
          )}

          {/* STEP 1: SELECT FAMILIES */}
          {step === "select" && (
            <div className="space-y-4 py-2">
              {familiesFailed ? (
                <ErrorState
                  title={FAMILY_BALANCES.familiesFailedTitle}
                  body={FAMILY_BALANCES.familiesFailedBody}
                  onRetry={() => void loadFamilies()}
                  retrying={loadingFamilies}
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-hec-small font-medium text-hec-ink" id="batch-family-list-label">
                      {loadingFamilies ? FAMILY_BALANCES.familiesLoading : `Families with two or more children (${families.length})`}
                    </p>
                    <div className="flex gap-2">
                      <Button type="button" variant="ghost" size="sm" className="min-h-hec-target" onClick={selectAll} disabled={loadingFamilies || families.length === 0}>
                        Select all
                      </Button>
                      <Button type="button" variant="ghost" size="sm" className="min-h-hec-target" onClick={deselectAll} disabled={selectedFamilyIds.size === 0}>
                        Clear
                      </Button>
                    </div>
                  </div>

                  {loadingFamilies ? (
                    <div className="flex items-center justify-center py-8" role="status" aria-label={FAMILY_BALANCES.familiesLoading}>
                      <Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
                    </div>
                  ) : families.length === 0 ? (
                    <p className="text-hec-small text-hec-ink-soft">{FAMILY_BALANCES.familiesNone}</p>
                  ) : (
                    <div role="group" aria-labelledby="batch-family-list-label" className="border border-hec-line rounded-hec-md divide-y divide-hec-line max-h-[35vh] overflow-y-auto pb-1">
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
                          <Badge variant="secondary" className="shrink-0 tabular-nums">{family.studentCount} children</Badge>
                        </label>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* Shared settings */}
              <div className="space-y-3 pt-2">
                <p className="text-hec-small font-semibold text-hec-ink">Payment details</p>
                {/* The month first, its confirmation directly under it: the same order as Record a
                    family payment (C5, R8 Minor 6). */}
                <div className="min-w-0 space-y-2 min-[400px]:max-w-[50%] min-[400px]:pr-1.5">
                  <Label className="text-hec-small font-medium text-hec-ink" htmlFor="batch-family-month">Tuition month</Label>
                  <Input
                    id="batch-family-month"
                    type="month"
                    value={sharedSettings.month}
                    onChange={e => setSharedSettings(p => ({ ...p, month: e.target.value }))}
                  />
                </div>
                {tuitionMonth.field}
                <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
                  <div className="min-w-0 space-y-2">
                    <Label className="text-hec-small font-medium text-hec-ink" htmlFor="batch-family-method">Method</Label>
                    <Select
                      value={sharedSettings.method}
                      onValueChange={v => setSharedSettings(p => ({ ...p, method: v }))}
                    >
                      <SelectTrigger id="batch-family-method" className="min-h-hec-target"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Cash">Cash</SelectItem>
                        <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                        <SelectItem value="Card">Card</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-0 space-y-2">
                    <Label className="text-hec-small font-medium text-hec-ink" htmlFor="batch-family-date">Receipt date</Label>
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

          {/* One live region for the balance reads' wait (C5, R8 Minor 7): its start and its end. */}
          <p role="status" className="sr-only">{step === "configure" ? waitSaid : ""}</p>

          {/* STEP 2: CONFIGURE AMOUNTS */}
          {step === "configure" && (
            <div className="space-y-4 py-2">
              {loadingDebts ? (
                <div className="flex flex-col items-center justify-center py-12 gap-3" role="status">
                  <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-hidden="true" />
                  <p className="text-hec-small text-hec-ink-soft tabular-nums">
                    {readProgress.total > 0
                      ? FAMILY_BALANCES.progress(readProgress.done, readProgress.total)
                      : `Loading the children of ${selectedFamilyIds.size} ${selectedFamilyIds.size === 1 ? "family" : "families"}…`}
                  </p>
                  {/* The server asked to wait: said, and nothing is dropped (C4). The countdown is
                      not announced each second (C5, R8 Minor 7): the start and end are, below. */}
                  {waitSeconds > 0 && (
                    <p aria-hidden="true" className="max-w-prose text-center text-hec-small font-medium text-hec-warn">{FAMILY_BALANCES.waiting(waitSeconds)}</p>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-hec-small font-medium text-hec-ink">Each family's debt and the amount to record</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={settleAllFamilies}
                      aria-describedby="batch-family-fill-note"
                      className="min-h-hec-target"
                    >
                      <Wallet className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                      Fill in each family's debt
                    </Button>
                  </div>
                  {/* What the button fills, truthfully: a sum made on this page, not a bill (C1). */}
                  <p id="batch-family-fill-note" className="text-hec-caption text-hec-ink-soft">
                    Each family's debt is its children's debts for this month, added up here on this page. Check every
                    amount before recording: nothing is saved until you press Record.
                    {notFullyRead.length > 0 ? ` ${FAMILY_BALANCES.fillNote}` : ""}
                  </p>
                  {waitSeconds > 0 && (
                    <p aria-hidden="true" className="text-hec-small text-hec-warn">{FAMILY_BALANCES.waiting(waitSeconds)}</p>
                  )}

                  <div className="border border-hec-line rounded-hec-md divide-y divide-hec-line">
                    {selectedFamiliesWithDebt.map(family => {
                      const amountStr = familyAmounts.get(family.familyId) ?? "";
                      const amount = parseInt(amountStr) || 0;
                      const familyDebt = debtOfFamily(family);
                      const reading = family.siblings.some((s) => s.read === null);
                      const failed = family.childrenFailed || family.siblings.some((s) => s.read !== null && !s.read.ok);
                      const isFullSettle = familyDebt !== null && amount >= familyDebt && familyDebt > 0;
                      const earlier = earlierFor(family);
                      const heldHere = isHeld(unconfirmed, family.familyId, sharedSettings.month);
                      const pendingHere = pending.pendingFor(family.familyId, sharedSettings.month);

                      return (
                        <div key={family.familyId} className="p-3 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 basis-48">
                              <span className="whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink">{family.familyName}</span>
                              <span className="text-hec-caption text-hec-ink-soft ml-2 whitespace-nowrap tabular-nums">
                                {family.siblings.length} {family.siblings.length === 1 ? "child" : "children"}
                              </span>
                            </div>
                            {reading ? (
                              <span className="flex shrink-0 items-center gap-2 text-hec-small text-hec-ink-soft">
                                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                                {FAMILY_BALANCES.reading}
                              </span>
                            ) : familyDebt !== null ? (
                              <StatusBadge tone={familyDebt > 0 ? "neutral" : "success"} className="whitespace-nowrap tabular-nums">
                                {familyDebt > 0 ? `Debt: ${formatVND(familyDebt)}` : "No debt"}
                              </StatusBadge>
                            ) : failed ? (
                              <StatusBadge tone="warn" className="whitespace-nowrap">{FAMILY_BALANCES.notRead}</StatusBadge>
                            ) : null}
                          </div>

                          {/* Each child: the function's figure, or "could not be read" (C4), never a tick for a failed read. */}
                          {family.childrenFailed ? (
                            <p className="text-hec-caption text-hec-warn">{FAMILY_BALANCES.childrenFailed}</p>
                          ) : (
                            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-hec-caption text-hec-ink-soft tabular-nums ml-1">
                              {family.siblings.map(s => (
                                <li key={s.id} className={s.read !== null && !s.read.ok ? "text-hec-warn" : undefined}>
                                  {s.read === null
                                    ? `${s.name}: ${FAMILY_BALANCES.reading}`
                                    : s.read.ok
                                      ? `${s.name}: ${s.read.debt > 0 ? formatVND(s.read.debt) : "settled"}`
                                      : FAMILY_BALANCES.childNotRead(s.name)}
                                </li>
                              ))}
                            </ul>
                          )}
                          {failed && !reading && (
                            <Button type="button" variant="outline" size="sm" className="min-h-hec-target gap-2" onClick={() => void rereadFamily(family.familyId)}>
                              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                              {FAMILY_BALANCES.readAgain}
                              <span className="sr-only"> ({family.familyName})</span>
                            </Button>
                          )}

                          {earlier && (
                            <p className="text-hec-caption text-hec-warn" role="status" data-owing-month={earlier.month}>{owingRowNote(earlier)}</p>
                          )}

                          {/* An earlier press for this family and month (here or in Record a family
                              payment) got no clear answer (C2, R5 Major 5; C3 shared guard). */}
                          {heldHere && (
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
                          {/* Its payment sent before this page was left is listed above (C4); by who sent it (C6, R9 Minor 4). */}
                          {!heldHere && pendingHere && (
                            <p role="status" className="text-hec-caption text-hec-warn">
                              {(() => {
                                const hold = pending.holdOf(family.familyId, sharedSettings.month);
                                return hold ? pendingHoldSentence(hold, family.familyName, monthLabel) : FAMILY_PAYMENT_PENDING.holdsRecord(family.familyName, monthLabel);
                              })()}
                            </p>
                          )}

                          {/* Amount input: kept for a family not fully read (it is not sent until read). */}
                          {(familyDebt === null ? family.siblings.length > 0 || family.childrenFailed : familyDebt > 0) && (
                            <div className="space-y-1">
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
                                  aria-describedby={amountStr.trim() !== "" ? `batch-family-amount-echo-${family.familyId}` : undefined}
                                />
                                <Button
                                  type="button" variant="ghost" size="sm"
                                  className="min-h-hec-target shrink-0"
                                  disabled={familyDebt === null}
                                  onClick={() => {
                                    if (familyDebt === null) return;
                                    const next = new Map(familyAmounts);
                                    next.set(family.familyId, familyDebt.toString());
                                    setFamilyAmounts(next);
                                  }}
                                >
                                  Settle
                                  <span className="sr-only"> ({family.familyName})</span>
                                </Button>
                                {isFullSettle && <Check className="h-4 w-4 text-hec-leaf shrink-0" aria-label="Settles the full debt" />}
                              </div>
                              {/* The amount as it will be sent, grouped (C7, R10 Minor 8): the field shows "1000000", so a
                                  missing or extra zero is seen here, not only in the footer's total. Display only: the
                                  same parse as Record's (amountIn). */}
                              {amountStr.trim() !== "" && (
                                <p id={`batch-family-amount-echo-${family.familyId}`} className="text-hec-caption text-hec-ink-soft">
                                  {"= "}<Money amount={amountIn(familyAmounts, family.familyId)} />
                                </p>
                              )}
                            </div>
                          )}
                          {familyDebt !== null && familyDebt > 0 && amount > familyDebt && (
                            <p className="text-hec-caption text-hec-ink tabular-nums">
                              The extra <span className="whitespace-nowrap">{formatVND(amount - familyDebt)}</span> will show as credit on{" "}
                              {family.siblings[0]?.name ?? "the first child"}'s next bill.
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Grand totals */}
                  <Card>
                    <CardContent className="pt-4 sm:pt-6 space-y-2">
                      <div className="flex items-baseline justify-between gap-4 text-hec-small">
                        <span className="min-w-0 text-hec-ink-soft">Total debt across families</span>
                        {grandTotalDebt !== null ? (
                          <span className="shrink-0 whitespace-nowrap font-semibold text-hec-ink tabular-nums">{formatVND(grandTotalDebt)}</span>
                        ) : (
                          // Never a smaller real-looking total (C4, R7 Major 2).
                          <span className="min-w-0 text-right font-medium text-hec-warn">{FAMILY_BALANCES.totalsUnavailable(notFullyRead.length)}</span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between gap-4 text-hec-small">
                        <span className="min-w-0 text-hec-ink-soft">Total to record</span>
                        <span className="shrink-0 whitespace-nowrap font-semibold text-hec-ink tabular-nums">{formatVND(grandTotalPayment)}</span>
                      </div>
                      <div className="flex items-baseline justify-between gap-4 text-hec-small">
                        <span className="min-w-0 text-hec-ink-soft">Families to send</span>
                        <span className="shrink-0 font-semibold text-hec-ink tabular-nums">{toSend.length}</span>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Every selected family that will not be sent, with the reason (C4). */}
                  {skipped.length > 0 && skippedList(skipped, "batch-family-skipped-title")}
                </>
              )}
            </div>
          )}

          {/* STEP 3: PROCESSING */}
          {step === "processing" && (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <Loader2 className="h-8 w-8 motion-safe:animate-spin text-hec-brass" aria-hidden="true" />
              <div className="text-center space-y-1">
                <p className="text-hec-body font-medium text-hec-ink">Recording the payments…</p>
                <p className="text-hec-small text-hec-ink-soft">{FAMILY_BATCH_RUN.processing}</p>
              </div>
              <Progress value={processingProgress} className="w-full max-w-64" aria-label="Payments processed" />
              <p className="text-hec-small text-hec-ink-soft tabular-nums">{processingProgress}%</p>
              {/* The payment service asked to wait (C4, R7 Minor 4): the same payment goes again after.
                  The countdown is not announced each second (C5, R8 Minor 7). */}
              {payWait && payWaitSeconds > 0 && (
                <p aria-hidden="true" className="max-w-prose text-center text-hec-small font-medium text-hec-warn">
                  {FAMILY_BALANCES.paymentWaiting(payWaitSeconds, payWait.family)}
                </p>
              )}
            </div>
          )}
          {/* One live region for the payment wait (processing and a Retry): its start and its end. */}
          <p role="status" className="sr-only">{step === "processing" || step === "results" ? payWaitSaid : ""}</p>

          {/* STEP 4: RESULTS */}
          {step === "results" && (
            <div className="space-y-4 py-2">
              {/* Summary: three outcomes, each with its word (C2, R5 Major 5). A press with
                  no answer is never counted as failed: it may have been recorded. A count of 0 is
                  drawn in ink, its colour only when there is something to see (C5, R8 Major 4). */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {([
                  { label: "Recorded", count: successCount, tone: "text-hec-leaf" },
                  { label: "Not recorded", count: refusedCount, tone: "text-hec-danger" },
                  { label: "No answer", count: noAnswerCount, tone: "text-hec-warn" },
                ] as const).map((tile) => (
                  <Card key={tile.label}>
                    <CardContent className="p-3 text-center sm:p-4">
                      <p className={`font-sans text-hec-h1 font-semibold tabular-nums ${tile.count > 0 ? tile.tone : "text-hec-ink"}`}>{tile.count}</p>
                      <p className="text-hec-caption text-hec-ink-soft">{tile.label}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {/* The total the admin checks against the bank statement, on its own full-width row so
                  an eight-digit figure is never cut (C5, R8 Major 4). */}
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-hec-md border border-hec-line bg-hec-surface px-4 py-3" data-batch-total="">
                <span className="text-hec-small font-medium text-hec-ink-soft">{FAMILY_BATCH_RUN.recordedInAll}</span>
                <Money amount={totalProcessed} className="text-hec-h3 font-semibold text-hec-ink" />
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
                  <Button type="button" onClick={retryUnclear} disabled={retrying} className="min-h-hec-target whitespace-normal text-center">
                    {retrying && <Loader2 className="h-4 w-4 mr-2 motion-safe:animate-spin" aria-hidden="true" />}
                    {retrying ? FAMILY_PAYMENT_RETRY.busy : FAMILY_PAYMENT_RETRY.batchButton(retryableCount)}
                  </Button>
                  <p className="text-hec-caption text-hec-ink-soft">{FAMILY_PAYMENT_HOLD.retryHow(resultsMonthLabel)}</p>
                  {/* A Retry paced on the payment limit says so while it waits (C4). */}
                  {retrying && payWait && payWaitSeconds > 0 && (
                    <p role="status" className="text-hec-small font-medium text-hec-warn">
                      {FAMILY_BALANCES.paymentWaiting(payWaitSeconds, payWait.family)}
                    </p>
                  )}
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
                      <XCircle className={`h-5 w-5 shrink-0 ${r.wait ? "text-hec-warn" : "text-hec-danger"}`} aria-hidden="true" />
                    ) : (
                      <CircleHelp className="h-5 w-5 text-hec-warn shrink-0" aria-hidden="true" />
                    )}
                    <div className="flex-1 min-w-0">
                      <span className="whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink">{r.familyName}</span>
                      {r.outcome === "recorded" ? (
                        <p className="text-hec-caption text-hec-ink-soft tabular-nums">
                          Recorded: <span className="whitespace-nowrap">{formatVND(r.amount)}</span> applied to {r.allocationsCount} children
                          {r.repeat ? `. ${FAMILY_PAYMENT_RETRY.recordedOnce}` : ""}
                        </p>
                      ) : r.outcome === "refused" ? (
                        <>
                          {/* Only asked to wait (429, C6 R9 Minor 8): nothing was recorded; amber, not a fault. */}
                          <p className={`text-hec-caption font-medium ${r.wait ? "text-hec-warn" : "text-hec-danger"}`}>
                            {r.wait ? FAMILY_PAYMENT_WAIT : FAMILY_PAYMENT_OUTCOME.refused}
                          </p>
                          {/* The function's own sentence, its months in words ("for November 2026", C7 R10 Minor 7). */}
                          <p className="text-hec-caption text-hec-ink-soft">{monthsInWords(r.error)}</p>
                        </>
                      ) : (
                        <>
                          <p className="text-hec-caption font-medium text-hec-warn">
                            {r.outcome === "already" ? FAMILY_PAYMENT_OUTCOME.already : FAMILY_PAYMENT_OUTCOME.unknown}
                          </p>
                          {r.error ? <p className="text-hec-caption text-hec-ink-soft">{monthsInWords(r.error)}</p> : null}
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

              {/* The selected families this run did not send, with the reason (C4). */}
              {skippedAtRun.length > 0 && skippedList(skippedAtRun, "batch-family-skipped-run-title")}
            </div>
          )}
        </ScrollArea>

        <Separator />

        {/* Why Record is off, in words, right above Record and outside the scrolled list, so it is in view
            whatever the list's length (C7, R10-FINANCE Minor 3; it sat after the totals and the skipped
            families, below the fold at 1280). A `disabled` only: what is sent is unchanged. C5 (R8 Minor 5):
            a tab hold points to its row's link; a payment kept in flight to the panel at the top. */}
        {recordOffSaid && (
          <div id="batch-family-record-off" className="space-y-1 break-words text-hec-small" role="status" data-batch-held="">
            {/* One lead and one line per cause (C8, R11-FINANCE Minor 4: "Record is off" was said three times, twice
                in the reasons and once on the button). */}
            <p className="font-medium text-hec-warn">{FAMILY_BATCH_RUN.recordOffLead}</p>
            <ul className="space-y-1 text-hec-ink">
              {/* A run still finishing in this tab, said here beside Record too (C6, R9 Major 1). */}
              {earlierRunGoing ? <li>{FAMILY_BATCH_RUN.recordOffRunGoing}</li> : null}
              {heldNames ? <li>{FAMILY_BATCH_RUN.recordOffHeld(heldNames, heldList.length, monthLabel)}</li> : null}
              {goingRunNames ? <li>{FAMILY_BATCH_RUN.recordOffRunElsewhere(goingRunNames, goingRunList.length, monthLabel)}</li> : null}
              {recordedByRunNames ? <li>{FAMILY_BATCH_RUN.recordOffRecordedByRun(recordedByRunNames, recordedByRunList.length, monthLabel)}</li> : null}
              {pendingNames ? <li>{FAMILY_BATCH_RUN.recordOffPending(pendingNames, pendingList.length, monthLabel)}</li> : null}
            </ul>
          </div>
        )}

        <DialogFooter className="gap-2 sm:flex-wrap">
          {step === "select" && (
            <>
              <Button variant="outline" className="min-h-hec-target" onClick={handleClose}>Close without recording</Button>
              <Button
                className="min-h-hec-target"
                onClick={goToConfigure}
                disabled={selectedFamilyIds.size === 0}
              >
                Next
                <ChevronRight className="h-4 w-4 ml-1" aria-hidden="true" />
              </Button>
            </>
          )}
          {step === "configure" && (
            <>
              <Button variant="outline" className="min-h-hec-target" onClick={() => setStep("select")}>
                <ChevronLeft className="h-4 w-4 mr-1" aria-hidden="true" />
                Back
              </Button>
              {/* No figure until every balance is read, then how many families and how much, and how
                  many are left out (C5, R8 Minor 3). Off while a run still finishes in this tab (Major 2). */}
              <Button
                className="min-h-hec-target whitespace-normal text-center"
                onClick={processAllPayments}
                disabled={loadingDebts || grandTotalPayment <= 0 || waitingToBeChecked.length > 0 || earlierRunGoing}
                aria-describedby={recordOffSaid ? "batch-family-record-off" : undefined}
              >
                <Wallet className="h-4 w-4 mr-1.5 shrink-0" aria-hidden="true" />
                {loadingDebts ? (
                  FAMILY_BATCH_RUN.recordReading
                ) : recordOffSaid ? (
                  // Off for a hold or a run: no figure on a button that cannot be pressed (C7, R10 Minor 3).
                  FAMILY_BATCH_RUN.recordOff
                ) : (
                  <span className="tabular-nums">
                    {FAMILY_BATCH_RUN.recordFamilies(toSend.length)}{" · "}<Money amount={grandTotalPayment} />
                    {skipped.length > 0 ? <>{" "}<span className="whitespace-nowrap">{FAMILY_BATCH_RUN.notSent(skipped.length)}</span></> : null}
                  </span>
                )}
              </Button>
            </>
          )}
          {step === "results" && (
            <Button className="min-h-hec-target" onClick={handleClose}>
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
