/**
 * Payments sent with no confirmed answer (Project Aurelia C4, R7-FINANCE Major 3; C5, R8-FINANCE
 * Major 1; C6, R9-FINANCE), shared by both family payment dialogs: Record a family payment and
 * Batch Payment.
 *
 * Each payment is written to this browser's storage BEFORE it is sent (familyPaymentGuard
 * `rememberInFlight`, owned by the admin who sent it) and forgotten only when its own key is
 * resolved or when someone says "I have checked: forget this". One still there when a dialog
 * opens was on its way when the page was closed, reloaded or left (or is still on its way in
 * another tab): its answer was not seen. This hook reads every entry kept in this browser
 * (C6: another admin's too, R9 Minor 4), asks the function about each one with its own key
 * (`retryKeyLookup`, which writes nothing), and the panel says what came back, the server's own
 * line always first (C6, R9 Minor 2):
 * - recorded / recorded and deleted since: said so; the entry and the family's hold go;
 * - the sender's own entry, sent under 30 minutes ago, not recorded or "could not say": the primary
 *   action is to check Recorded payments; "Send again" (the SAME payment with the SAME key, which
 *   the function records at most once) is the second choice, with the truth that a payment entered
 *   another way since would not be detected. Once no send of it can still be on its way (10
 *   minutes), a "not recorded" may be forgotten, so a corrected amount can be recorded (R9 Minor 1);
 * - older than that, another admin's, or written before entries had an owner: when it was sent (and
 *   by another admin), no Send again, Recorded payments and, once 10 minutes have passed, "I have
 *   checked: forget this";
 * - anything else (no answer, an older function that does not confirm keys): nothing is sent, the
 *   family stays held, Ask again and Recorded payments.
 * Every entry not settled holds Record for its family and month, whoever sent it.
 *
 * C6 (R8 Major 2 / R9 Minor 5): a Batch Payment run whose results were not seen (keepBatchRun) is
 * listed too, family by family, and every family it sent holds Record for that month until
 * Recorded payments for the month is opened from a dialog's link or someone clears the list.
 *
 * C6 (R9 Major 1): `useDialogWarningFocus` gives both dialogs their first focus (the first warning
 * at the top, else the title, never a field further down) and moves focus to a warning that appears
 * later, scrolling it into view, unless the person is already using a field.
 *
 * C8 (R11-FINANCE Majors 1 and 2): a kept run still going holds every family it has not answered yet,
 * queued included, and its family lines say "not sent yet" / "on its way now" until it has ended; and a
 * payment listed here whose key another tab has since forgotten is "gone" (marked when that tab writes,
 * and again at Send again's press): nothing is sent again from here.
 *
 * The dialog passes its own `send` (its one call to smart-family-payment), so a dialog
 * still has exactly one invoke of the function. Nothing here decides an amount.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import type { QueryClient } from "@tanstack/react-query";
import { ArrowUp, CheckCircle2, CircleHelp, Clock, Loader2, RotateCw, Send, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FOCUS } from "@/components/aurelia";
import { showSeal } from "@/components/fx/showSeal";
import { supabase } from "@/integrations/supabase/client";
import { retryAfterSeconds } from "@/lib/familyBalanceRead";
import { formatVND } from "@/lib/money";
import { dayjs } from "@/lib/date";
import {
  BATCH_RUN_ALIVE_MS,
  FAMILY_PAYMENT_BATCH_RUN_STORE,
  FAMILY_PAYMENT_HOLD,
  FAMILY_PAYMENT_IN_FLIGHT_STORE,
  FAMILY_PAYMENT_LEFT_RUN,
  FAMILY_PAYMENT_PENDING,
  FAMILY_PAYMENT_RETRY,
  IN_FLIGHT_SEND_AGAIN_MS,
  IN_FLIGHT_SETTLED_MS,
  afterResend,
  answerRunFamilyByKey,
  batchDefaultMemo,
  currentBatchRun,
  familiesHeldByRuns,
  forgetBatchRun,
  forgetBatchRunsOfMonth,
  forgetInFlight,
  forgottenSinceSent,
  isLiveBatchRun,
  isYoungInFlight,
  lastSendOf,
  mayForgetInFlight,
  monthsInWords,
  readAllInFlight,
  readBatchRuns,
  readPendingLookup,
  readShownInFlight,
  recordedHref,
  resendBody,
  retryKeyLookup,
  runBeatAhead,
  runFamiliesAwaiting,
  runGoingNow,
  runHoldOf,
  inFlightStorage,
  subscribeBatchRun,
  touchInFlight,
  whoseInFlight,
  type InFlightOwner,
  type InFlightPayment,
  type KeptBatchRun,
  type KeptRunLife,
  type PendingLookup,
} from "@/lib/familyPaymentGuard";

/**
 * Every list a family payment changes, read again after one is recorded: the tuition lists,
 * the payments, the family activity, the Summary, and the admin home's "Balances to check"
 * (AdminAlerts `useBalancesToCheck`, key ["admin-balances-to-check", day]; C4, R7-ADMIN carried item).
 */
export function invalidateAfterFamilyPayment(queryClient: QueryClient): void {
  for (const key of ["admin-tuition", "admin-tuition-live", "payments", "family-payment-activity", "finance-overview", "admin-balances-to-check"]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}

/**
 * While a payment is on its way, leaving the page asks first (the browser's own prompt).
 * The hold written before the send covers a leave anyway; this only makes a leave less likely.
 */
export function useLeaveGuard(active: boolean): void {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers need a value; every current one shows its own words.
      event.returnValue = FAMILY_PAYMENT_PENDING.leaveWarning;
      return FAMILY_PAYMENT_PENDING.leaveWarning;
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [active]);
}

// ------------------------------------------------------------------ first focus and reveal (R9 Major 1)

/** A control the person may be using: a warning that appears later never takes focus from it. */
const IN_USE = 'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="checkbox"], [role="option"], [data-reveal-heading]';

/** Scroll every scrolled box between `el` and its dialog (the dialog included) back to its top, so a warning drawn at the top is in view. */
function scrollToTopWithin(el: HTMLElement): void {
  const dialog = el.closest('[role="dialog"]');
  for (let box: HTMLElement | null = el.parentElement; box; box = box.parentElement) {
    if (box.scrollTop > 0) box.scrollTop = 0;
    if (box === dialog) break;
  }
}

function focusAtTop(el: HTMLElement | null | undefined): void {
  if (!el) return;
  scrollToTopWithin(el);
  el.focus({ preventScroll: true });
}

/**
 * The first focus of a family payment dialog, and the reveal of a warning drawn at its top (C6,
 * R9-FINANCE Major 1: focus used to land on the Tuition month field, the first enabled field while
 * the family list loads, and the warning inserted above it was scrolled out of view).
 * - `onOpenAutoFocus` (on DialogContent): the first warning heading at the top (`data-reveal-heading`),
 *   else the dialog's title (`titleRef`, `tabIndex={-1}`), at the top of the dialog.
 * - `reveal` (a callback ref on a warning's heading): when a warning appears after the dialog opened
 *   (a lookup, a store read again before sending), it is scrolled into view and focused, unless the
 *   person is using a field or another warning already has focus.
 * Radix keeps returning focus to the button that opened the dialog: nothing is focused before its
 * own open step, which is this `onOpenAutoFocus`.
 */
export function useDialogWarningFocus(open: boolean) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The dialog's own first focus has happened (Radix calls onOpenAutoFocus once its focus scope is up).
  const opened = useRef(false);
  useEffect(() => {
    if (!open) opened.current = false;
  }, [open]);
  const onOpenAutoFocus = useCallback((event: Event) => {
    event.preventDefault();
    opened.current = true;
    const title = titleRef.current;
    const dialog = title?.closest('[role="dialog"]') ?? null;
    focusAtTop(dialog?.querySelector<HTMLElement>("[data-reveal-heading]") ?? title);
  }, []);
  const reveal = useCallback((el: HTMLElement | null) => {
    if (!el || !opened.current || typeof document === "undefined") return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== el && active.matches(IN_USE)) return;
    focusAtTop(el);
  }, []);
  return { titleRef, onOpenAutoFocus, reveal };
}

/** A heading the dialog may focus: a visible ring only when reached by keyboard. */
export const REVEAL_HEADING_CLASS = `rounded-hec-sm outline-none ${FOCUS}`;

// ------------------------------------------------------------------------------------- the hook

/**
 * "gone" (C8, R11-FINANCE Major 2): the payment's key is no longer kept in this browser: it was checked and
 * forgotten (or answered) in another tab since this panel read it. Nothing is offered but Recorded payments: no
 * Send again, no forget. It still holds Record here (it is not settled) until Recorded is checked or the
 * dialog is opened again, which reads the store afresh.
 */
type ItemState = PendingLookup | "asking" | "sending" | "gone";

export interface PendingItem {
  entry: InFlightPayment;
  state: ItemState;
  /** What the last Send again or Ask again could not do (the function's sentence included). */
  note: string | null;
  /** A Send again answered that the first press had recorded it (repeat). */
  recordedOnce: boolean;
}

/**
 * Why Record is off for a family and month because of something listed at the top (C6). `at` "14:52" when a payment says when.
 * C8 (R11-FINANCE Major 1 and Minor 7): a run's hold says which: "batch-run-going" (a run still going has it and no answer
 * for it yet), "batch-run-recorded" (a run recorded it; check Recorded), "batch-run" (a run sent it, no answer seen).
 * C9 (R12-FINANCE Minor 6): "batch-run-unsure" (a run whose heartbeat is dated too far ahead has it with no answer, and
 * whether that run is still going cannot be told: check Recorded).
 */
export interface PendingHold {
  kind: "sent-by-you" | "sent-by-other" | "sent-earlier" | "batch-run" | "batch-run-going" | "batch-run-recorded" | "batch-run-unsure";
  at: string;
}

/** Settled: the entry is gone and the family's hold can go too. */
const settled = (s: ItemState) => s === "recorded" || s === "deleted";

export interface PendingFamilyPayments {
  items: PendingItem[];
  /** Batch Payment runs whose results were not seen (C6). */
  runs: KeptBatchRun[];
  /** The run going in this tab now, if any (its record is listed, without "clear"). */
  liveRunId: string | null;
  /** That run was told to stop (its dialog was closed or left): the families it has not reached will not be sent (C8). */
  liveRunStopping: boolean;
  /** Something is listed: the panel is drawn. */
  shown: boolean;
  /** A payment for this family and month is listed and not settled, or a kept run sent one: Record stays off for it. */
  pendingFor: (familyId: string, month: string) => boolean;
  /** The same, with why (who sent it, when): the dialogs' sentence near Record. */
  holdOf: (familyId: string, month: string) => PendingHold | null;
  /** A Send again is on its way (the leave guard covers it). */
  sending: boolean;
  sendAgain: (key: string) => Promise<void>;
  askAgain: (key: string) => Promise<void>;
  /**
   * "I have checked: forget this" / "It was not recorded: forget it": forgets this one entry by its own
   * key, and its family's hold for the month. Reads the store again first (a Send again in another tab
   * since restarts the 10 minutes), and for the sender's young entry asks the server again: only a
   * fresh "not recorded" is forgotten (C6 review).
   */
  forget: (key: string) => Promise<void>;
  /** Whether Send again may be offered for this entry now: the signed-in admin sent it, under 30 minutes ago. */
  young: (entry: InFlightPayment) => boolean;
  /** Whose the entry is, to the signed-in admin. */
  whose: (entry: InFlightPayment) => InFlightOwner;
  /** Whether a kept run was started by another admin than the one signed in. */
  byOtherAdmin: (run: KeptBatchRun) => boolean;
  /** Whether a kept run is still going in some tab (it cannot be cleared then; C6 review). */
  isLive: (run: KeptBatchRun) => boolean;
  /**
   * C9 (R12-FINANCE Minor 6): a kept run, not going, whose heartbeat is dated too far ahead to be trusted (runBeatAhead):
   * whether it is still going cannot be told. It may be cleared once checked; until then every family it has not
   * answered holds Record.
   */
  isUnsure: (run: KeptBatchRun) => boolean;
  /** Whether "forget" may be offered for this item now (mayForgetInFlight). */
  mayForget: (item: PendingItem) => boolean;
  /** The family's name for the panel ("A family" when it could not be read). */
  nameOf: (familyId: string) => string;
  /** Read the store again and ask about what is there (a dialog found an entry written by another tab since it opened). */
  reload: () => void;
  /** Recorded payments for `month` was opened from a dialog's link: the kept runs of that month count as looked at. */
  lookedAt: (month: string) => void;
  /** "I have checked: clear this list" on one kept run. */
  clearRun: (runId: string) => void;
}

/** How many times one lookup or Send again waits for the function's limit (10 a minute) before it is reported. */
const PENDING_MAX_WAITS = 3;

const liveRunIdNow = () => currentBatchRun()?.runId ?? null;
/** This tab's run was told to stop (its dialog was closed or left): it sends no family it has not reached (C8). */
const liveRunStoppingNow = () => currentBatchRun()?.stopping === true;

/**
 * Every payment kept in flight in this browser, asked about once each time `open` becomes true
 * (and again when the signed-in admin changes), and the kept Batch Payment runs. `send` is the
 * dialog's call to smart-family-payment (throws with `.status` and `.body` on an error answer);
 * `nameOf` gives the family's name from the dialog's own list; `onSettled` lifts the dialog's hold
 * for that family and month. The family names of the payments found are also read here, by id
 * (the dialogs list only families with two or more active children).
 */
export function usePendingFamilyPayments({
  open,
  userId,
  send,
  nameOf,
  onSettled,
  queryClient,
}: {
  open: boolean;
  /** The signed-in admin: their own young entries are offered Send again. Null while signing in: nothing is read. */
  userId: string | null;
  send: (body: Record<string, unknown>) => Promise<any>;
  nameOf: (familyId: string) => string | null;
  onSettled: (entry: InFlightPayment) => void;
  queryClient: QueryClient;
}): PendingFamilyPayments {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [runs, setRuns] = useState<KeptBatchRun[]>([]);
  // The names of the families with a payment in flight, read by id when the dialog opens.
  const [names, setNames] = useState<Map<string, string>>(new Map());
  // The clock the 10- and 30-minute marks are read against; moved on while an entry is that young.
  const [now, setNow] = useState(() => Date.now());
  // Moved on by `reload`: the store is read again while the dialog stays open.
  const [reloadTick, setReloadTick] = useState(0);
  const liveRunId = useSyncExternalStore(subscribeBatchRun, liveRunIdNow, liveRunIdNow);
  const liveRunStopping = useSyncExternalStore(subscribeBatchRun, liveRunStoppingNow, liveRunStoppingNow);
  // The latest callbacks, so the lookups started on open use the dialog's current ones.
  const latest = useRef({ send, nameOf, onSettled });
  latest.current = { send, nameOf, onSettled };
  const run = useRef(0);
  // Keys with a lookup or a Send again on its way: a second press does nothing (C4 review).
  const busyKeys = useRef(new Set<string>());

  const patch = useCallback((key: string, next: Partial<PendingItem>) => {
    setItems((prev) => prev.map((it) => (it.entry.key === key ? { ...it, ...next } : it)));
  }, []);

  /** The family's name, or null when neither the dialog's list nor the read by id has it. */
  const knownName = useCallback(
    (familyId: string): string | null => names.get(familyId) ?? latest.current.nameOf(familyId),
    [names],
  );
  const shownName = useCallback((familyId: string) => knownName(familyId) ?? "A family", [knownName]);

  const readRuns = useCallback(() => {
    setRuns(userId ? readBatchRuns(inFlightStorage(), Date.now()) : []);
  }, [userId]);

  /**
   * The payment's own key was answered recorded, or recorded and deleted since: its entry goes, and the
   * dialog's hold for it. C7 (R10-FINANCE Minor 2): a kept Batch run that sent this same payment (same key)
   * and never saw its answer says "Recorded" too, so a reopened dialog does not read "it may have been
   * recorded" for a payment the server confirmed. Recorded and deleted since: the run's line is left as it
   * is (it was recorded; nothing outstanding is shown above while this dialog is open).
   */
  const settle = useCallback((entry: InFlightPayment, state: ItemState) => {
    forgetInFlight(inFlightStorage(), entry.key);
    if (state === "recorded" && answerRunFamilyByKey(inFlightStorage(), entry.key, "recorded", Date.now())) readRuns();
    latest.current.onSettled(entry);
    invalidateAfterFamilyPayment(queryClient);
  }, [queryClient, readRuns]);

  /** The panel's clock and the item both learn that the same payment was sent again now (C6 review; C7). */
  const touchSent = useCallback((key: string, at: number) => {
    touchInFlight(inFlightStorage(), key, at);
    setItems((prev) => prev.map((it) => (it.entry.key === key ? { ...it, entry: { ...it.entry, lastSentAt: at } } : it)));
  }, []);

  /**
   * One call, waiting when the function says "too many" (429: answered before anything is
   * read or written) and trying again, with the wait said on the item. Any other answer is
   * the call's own; a 429 after every wait is thrown as it came. `resend`: the call SENDS the
   * payment (Send again), so every attempt after a wait is a new send of the same key and is
   * recorded as such first (C7, R10-FINANCE Minor 5: the 10 minutes before "forget" run from
   * the last send that really went). A lookup writes nothing and records nothing.
   */
  const paced = useCallback(async <T,>(call: () => Promise<T>, key: string, token: number, resend = false): Promise<T> => {
    for (let waits = 0; ; waits++) {
      if (resend && waits > 0) touchSent(key, Date.now());
      try {
        return await call();
      } catch (e: any) {
        if (e?.status !== 429 || waits >= PENDING_MAX_WAITS || token !== run.current) throw e;
        const seconds = retryAfterSeconds(429, e?.body ?? null) ?? 30;
        patch(key, { note: FAMILY_PAYMENT_PENDING.waiting(seconds) });
        await new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));
        if (token !== run.current) throw e;
        patch(key, { note: null });
      }
    }
  }, [patch, touchSent]);

  /** One lookup with the key: writes nothing on any deploy. */
  const ask = useCallback(async (entry: InFlightPayment, token: number) => {
    let body: unknown = null;
    try {
      body = await paced(() => latest.current.send(retryKeyLookup(entry.key)), entry.key, token);
    } catch (e: any) {
      body = e?.body ?? null;
    }
    if (token !== run.current) return;
    const answer = readPendingLookup(body, entry.key);
    // C8 (R11-FINANCE Major 2): the server's "recorded" / "deleted" settles it whatever the store says; any other
    // answer about a key no longer kept here (forgotten or answered in another tab meanwhile) is "gone".
    const state: ItemState = !settled(answer) && forgottenSinceSent(inFlightStorage(), entry.key, true) ? "gone" : answer;
    patch(entry.key, { state, note: null });
    if (settled(state)) settle(entry, state);
  }, [patch, settle, paced]);

  /**
   * C8 (R11-FINANCE Major 2): another tab changed the payments kept in this browser. A payment listed here whose
   * key is no longer kept was checked and forgotten (or answered) there: it is marked "gone" on its own, so this
   * tab no longer offers Send again for it. One being asked about or sent here is left to that call, which reads
   * the store itself. It still holds Record here.
   */
  const markGone = useCallback(() => {
    const storage = inFlightStorage();
    setItems((prev) => prev.map((it) => (
      (it.state === "not-recorded" || it.state === "unknown" || it.state === "not-confirmed")
        && !busyKeys.current.has(it.entry.key) && forgottenSinceSent(storage, it.entry.key, true)
        ? { ...it, state: "gone" as const, note: null }
        : it
    )));
  }, []);

  // On open: read every entry kept in this browser and ask about each, one after another (each
  // lookup spends one of the function's 10 calls a minute; a 429 waits, never "not confirmed").
  // Entries older than 3 days are not read. Read before the dialog's first paint (a layout
  // effect), so the panel is there when the dialog is first seen (C6, R9 Major 1 and Major 3).
  useLayoutEffect(() => {
    if (!open) return;
    const token = ++run.current;
    const at = Date.now();
    setNow(at);
    const found = readShownInFlight(inFlightStorage(), userId, at).sort((a, b) => a.sentAt - b.sentAt);
    const keptRuns = userId ? readBatchRuns(inFlightStorage(), at) : [];
    setItems(found.map((entry) => ({ entry, state: "asking", note: null, recordedOnce: false })));
    setRuns(keptRuns);
    const ids = [...new Set([...found.map((e) => e.familyId), ...keptRuns.flatMap((r) => r.families.map((f) => f.familyId))])];
    if (ids.length > 0) {
      // Names by id, for the words and for Batch's default memo on a Send again (a read only).
      void (async () => {
        try {
          const { data, error } = await supabase.from("families").select("id, name").in("id", ids);
          if (token !== run.current || error || !data) return;
          setNames(new Map((data as { id: string; name: string | null }[]).filter((f) => !!f.name).map((f) => [f.id, f.name as string])));
        } catch {
          // names stay the dialog's own; a missing one reads "A family"
        }
      })();
    }
    void (async () => {
      for (const entry of found) {
        if (token !== run.current) return;
        busyKeys.current.add(entry.key);
        try {
          await ask(entry, token);
        } finally {
          busyKeys.current.delete(entry.key);
        }
      }
    })();
    return () => {
      // A later open (or close) makes answers to this round stale.
      run.current += 1;
    };
  }, [open, userId, ask, reloadTick]);

  // While open, a kept run is read again when this tab's run moves on or another tab writes one
  // (each family's answer is added as it comes). C8 (R11-FINANCE Major 2): a change to the payments kept
  // in flight, made in another tab, marks a listed payment whose key went "gone" (markGone).
  useEffect(() => {
    if (!open) return;
    const unsubscribe = subscribeBatchRun(readRuns);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === FAMILY_PAYMENT_BATCH_RUN_STORE) readRuns();
      if (event.key === null || event.key === FAMILY_PAYMENT_IN_FLIGHT_STORE) markGone();
    };
    if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
    return () => {
      unsubscribe();
      if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
    };
  }, [open, readRuns, markGone]);

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  // While an entry not settled is under 30 minutes old and the dialog is open, the clock moves on, so
  // it turns aged (no Send again) at 30 minutes and may be forgotten at 10, without a reopen.
  // C9 (R12-FINANCE Minor 6): a run whose heartbeat is dated ahead becomes live again as the clock catches up: the clock
  // moves on for it too, so its words and its "clear" follow.
  const anyChanging = items.some((it) => !settled(it.state) && now - lastSendOf(it.entry) <= IN_FLIGHT_SEND_AGAIN_MS + 60_000)
    || runs.some((r) => isLiveBatchRun(r, now) || runBeatAhead(r, now));
  useEffect(() => {
    if (!open || !anyChanging) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [open, anyChanging]);

  const whose = useCallback((entry: InFlightPayment) => whoseInFlight(entry, userId), [userId]);
  const byOtherAdmin = useCallback((r: KeptBatchRun) => !!r.userId && r.userId !== userId, [userId]);
  // C8: this tab's own run counts as going too, whatever its heartbeat (runGoingNow); an ended run never does.
  const isLive = useCallback((r: KeptBatchRun) => runGoingNow(r, now), [now]);
  const isUnsure = useCallback((r: KeptBatchRun) => !runGoingNow(r, now) && runBeatAhead(r, now), [now]);
  const young = useCallback((entry: InFlightPayment) => whoseInFlight(entry, userId) === "mine" && isYoungInFlight(entry, now), [userId, now]);
  // A payment forgotten in another tab ("gone", C8) is never forgotten from here: it is already gone from the store.
  const mayForget = useCallback(
    (item: PendingItem) => (item.state === "gone" ? false : mayForgetInFlight(item.entry, item.state, userId, now)),
    [userId, now],
  );

  const askAgain = useCallback(async (key: string) => {
    const item = items.find((it) => it.entry.key === key);
    if (!item || item.state === "asking" || item.state === "sending" || busyKeys.current.has(key)) return;
    busyKeys.current.add(key);
    try {
      patch(key, { state: "asking", note: null });
      await ask(item.entry, run.current);
    } finally {
      busyKeys.current.delete(key);
    }
  }, [items, patch, ask]);

  /**
   * "I have checked: forget this" (C5), or "It was not recorded: forget it" (C6, R9 Minor 1): this
   * entry, by its own key, is forgotten in this browser, and its family's hold for the month is
   * lifted. Nothing is sent and nothing else is forgotten.
   */
  const forget = useCallback(async (key: string) => {
    const item = items.find((it) => it.entry.key === key);
    // "gone" (C8): already forgotten in another tab; nothing to forget here.
    if (!item || item.state === "asking" || item.state === "sending" || item.state === "gone" || busyKeys.current.has(key)) return;
    // The entry as the store has it now: a Send again or Retry in another tab since restarts the 10 minutes (C6 review).
    const stored = () => readAllInFlight(inFlightStorage()).find((e) => e.key === item.entry.key) ?? item.entry;
    // Never while it may still be on its way (10 minutes from its last send), and the sender's own young
    // entry only once the server said "not recorded" under its key (C6; C5 review: a young one may still
    // be on its way in another tab, and forgetting it would let a second payment through).
    if (!mayForgetInFlight(stored(), item.state, userId, Date.now())) {
      patch(key, { note: FAMILY_PAYMENT_PENDING.stillOnItsWay });
      return;
    }
    const ownYoung = whoseInFlight(item.entry, userId) === "mine" && isYoungInFlight(item.entry, Date.now());
    // C7 (R10-FINANCE Minor 2): a kept Batch run that sent this same payment (same key) and never saw its
    // answer takes the answer given here, so the server is asked again at the press for it too.
    const runAwaits = runFamiliesAwaiting(readBatchRuns(inFlightStorage(), Date.now()), item.entry.key).length > 0;
    /** The answer on screen may be minutes old: the server's answer now (writes nothing). */
    const askNow = async (): Promise<PendingLookup> => {
      busyKeys.current.add(key);
      try {
        patch(key, { state: "asking", note: null });
        let body: unknown = null;
        try {
          body = await paced(() => latest.current.send(retryKeyLookup(item.entry.key)), key, run.current);
        } catch (e: any) {
          body = e?.body ?? null;
        }
        const state = readPendingLookup(body, item.entry.key);
        patch(key, { state, note: null });
        return state;
      } finally {
        busyKeys.current.delete(key);
      }
    };
    const fresh: PendingLookup | null = ownYoung || runAwaits ? await askNow() : null;
    if (fresh !== null) {
      if (settled(fresh)) {
        settle(item.entry, fresh);
        return;
      }
      // The sender's young entry: only a fresh "not recorded" is forgotten.
      if (ownYoung && fresh !== "not-recorded") return;
      if (!mayForgetInFlight(stored(), fresh, userId, Date.now())) {
        patch(key, { note: FAMILY_PAYMENT_PENDING.stillOnItsWay });
        return;
      }
    }
    forgetInFlight(inFlightStorage(), item.entry.key);
    // The run's family that sent it: "not recorded" only on the server's answer at this press, 10 minutes or
    // more after its last send (mayForgetInFlight above), so it never reached the bills and holds nothing more.
    if (fresh === "not-recorded") answerRunFamilyByKey(inFlightStorage(), item.entry.key, "refused", Date.now());
    latest.current.onSettled(item.entry);
    setItems((prev) => prev.filter((it) => it.entry.key !== key));
    readRuns();
    // Said truly: another payment or a kept run may still hold the family (C6 review); the runs as kept now.
    const stillHeld = items.some((it) => it.entry.key !== key && it.entry.familyId === item.entry.familyId && it.entry.month === item.entry.month && !settled(it.state))
      || familiesHeldByRuns(userId ? readBatchRuns(inFlightStorage(), Date.now()) : runs, [item.entry.familyId], item.entry.month, Date.now()).length > 0;
    toast(stillHeld ? FAMILY_PAYMENT_PENDING.forgottenStillHeld : FAMILY_PAYMENT_PENDING.forgotten);
  }, [items, runs, userId, patch, paced, settle, readRuns]);

  /** The same payment, with its own key: recorded at most once by a function that keys payments. The sender's young entries only. */
  const sendAgain = useCallback(async (key: string) => {
    const item = items.find((it) => it.entry.key === key);
    if (!item || (item.state !== "not-recorded" && item.state !== "unknown")) return;
    if (busyKeys.current.has(key)) return;
    // Only the admin who sent it (C5; C6 shows another admin's entries, never with Send again).
    if (whoseInFlight(item.entry, userId) !== "mine") return;
    // Past the window (C5, R8 Major 1): the money may have been entered another way since.
    if (!isYoungInFlight(item.entry, Date.now())) {
      setNow(Date.now());
      patch(key, { note: FAMILY_PAYMENT_PENDING.tooOld });
      return;
    }
    busyKeys.current.add(key);
    const before = item.state;
    const entry = item.entry;
    const label = dayjs(`${entry.month}-01`).format("MMMM YYYY");
    // Batch's default memo is made again only from a name that is known; otherwise none.
    const family = knownName(entry.familyId);
    const memo = entry.memo === "batch-default" && family ? batchDefaultMemo(family) : "";
    const token = run.current;
    // Every tab now knows it was sent again (no "forget" for 10 minutes from now; C6 review), this panel too.
    const resentAt = Date.now();
    touchInFlight(inFlightStorage(), entry.key, resentAt);
    // C8 (R11-FINANCE Major 2): the store read again just before sending (after the touch, so a forget in another
    // tab from now on is refused as "still on its way"). Its key is no longer kept: it was checked and forgotten in
    // another tab, and the family may have been recorded with a new amount since. Nothing is sent; the payment stays
    // listed as "gone", holding Record here, with Recorded payments as the way on.
    if (forgottenSinceSent(inFlightStorage(), entry.key, true)) {
      busyKeys.current.delete(key);
      patch(key, { state: "gone", note: null });
      // C9 (R12-FINANCE Minor 5): the item says what happened once, above its Recorded link; the toast says to check once.
      toast.warning(FAMILY_PAYMENT_PENDING.forgottenElsewhereToast(label));
      return;
    }
    patch(key, { state: "sending", note: null, entry: { ...entry, lastSentAt: resentAt } });
    try {
      // `true`: a send again after a 429 wait is a send too, and records itself first (C7, R10 Minor 5).
      const data = await paced(() => latest.current.send(resendBody(entry, memo) as unknown as Record<string, unknown>), key, token, true);
      if (token !== run.current) return;
      if (afterResend({ data }, entry.key) === "recorded") {
        patch(key, { state: "recorded", recordedOnce: data?.repeat === true, note: null });
        settle(entry, "recorded");
        toast.success(`Family payment recorded for ${family ?? "the family"}, ${label}`
          + (data?.repeat === true ? `. ${FAMILY_PAYMENT_RETRY.recordedOnce}` : ""));
        showSeal("Recorded");
        return;
      }
      patch(key, { state: before, note: FAMILY_PAYMENT_RETRY.stillUnclear(label) });
    } catch (e: any) {
      if (token !== run.current) return;
      if (afterResend({ errorBody: e?.body }, entry.key) === "deleted") {
        patch(key, { state: "deleted", note: e?.message ?? null });
        settle(entry, "deleted");
        return;
      }
      patch(key, { state: before, note: `${FAMILY_PAYMENT_RETRY.stillUnclear(label)} (${e?.message || "No answer from the server"})` });
    } finally {
      busyKeys.current.delete(key);
    }
  }, [items, patch, settle, paced, knownName, userId]);

  // C8 (R11-FINANCE Major 1): a run still going holds every family it has not answered yet, queued included;
  // `now` (moved on every 15 s while a run is live) decides whether a run is still going.
  const pendingFor = useCallback(
    (familyId: string, month: string) =>
      items.some((it) => it.entry.familyId === familyId && it.entry.month === month && !settled(it.state))
        || familiesHeldByRuns(runs, [familyId], month, now).length > 0,
    [items, runs, now],
  );

  const holdOf = useCallback((familyId: string, month: string): PendingHold | null => {
    const it = items.find((x) => x.entry.familyId === familyId && x.entry.month === month && !settled(x.state));
    if (it) {
      const w = whoseInFlight(it.entry, userId);
      return { kind: w === "mine" ? "sent-by-you" : w === "other" ? "sent-by-other" : "sent-earlier", at: sentTime(it.entry.sentAt) ?? "" };
    }
    // By which run hold (C8): about to be sent by a run still going, recorded by a run, or sent with no answer seen.
    const byRun = runHoldOf(runs, familyId, month, now);
    return byRun === "going" ? { kind: "batch-run-going", at: "" }
      : byRun === "recorded" ? { kind: "batch-run-recorded", at: "" }
        // C9 (R12-FINANCE Minor 6): a run whose heartbeat is dated too far ahead: whether it is still going cannot be told.
        : byRun === "unsure" ? { kind: "batch-run-unsure", at: "" }
          : byRun === "sent" ? { kind: "batch-run", at: "" }
            : null;
  }, [items, runs, userId, now]);

  const lookedAt = useCallback((month: string) => {
    // A run still going keeps its record (C6 review): read back what is left.
    forgetBatchRunsOfMonth(inFlightStorage(), month, Date.now());
    readRuns();
  }, [readRuns]);

  const clearRun = useCallback((runId: string) => {
    // Refused for a run still going in some tab (C6 review): its later answers would have nowhere to go.
    if (forgetBatchRun(inFlightStorage(), runId, Date.now())) toast(FAMILY_PAYMENT_LEFT_RUN.cleared);
    readRuns();
  }, [readRuns]);

  return {
    items,
    runs,
    liveRunId,
    liveRunStopping,
    shown: items.length > 0 || runs.length > 0,
    pendingFor,
    holdOf,
    sending: items.some((it) => it.state === "sending"),
    sendAgain,
    askAgain,
    forget,
    young,
    whose,
    byOtherAdmin,
    isLive,
    isUnsure,
    mayForget,
    nameOf: shownName,
    reload,
    lookedAt,
    clearRun,
  };
}

/** The id of an item's text, for a Record button's aria-describedby. */
export const pendingItemId = (key: string) => `family-payment-pending-${key}`;

/** "16:42" today, else "16:42, 30 Nov 2026" (Hanoi time). */
const sentTime = (sentAt: number): string | null => {
  const t = dayjs(sentAt);
  if (!t.isValid()) return null;
  const at = t.tz();
  return at.format("YYYY-MM-DD") === dayjs().tz().format("YYYY-MM-DD") ? at.format("HH:mm") : `${at.format("HH:mm")}, ${at.format("D MMM YYYY")}`;
};
/** Always with the date: "16:42, 30 Nov 2026" (an aged entry says both). */
const sentTimeAndDate = (sentAt: number): string => {
  const at = dayjs(sentAt).tz();
  return `${at.format("HH:mm")}, ${at.format("D MMM YYYY")}`;
};

/** How long the window is, in words, for the panel's intro under an aged entry ("30 minutes"). */
const WINDOW_WORDS = `${Math.round(IN_FLIGHT_SEND_AGAIN_MS / 60_000)} minutes`;

/** The sentence near Record for a family held by something listed at the top (C6: by who sent it). */
export function pendingHoldSentence(hold: PendingHold, family: string, month: string): string {
  switch (hold.kind) {
    case "sent-by-other": return FAMILY_PAYMENT_PENDING.holdsRecordOther(family, month, hold.at);
    case "sent-earlier": return FAMILY_PAYMENT_PENDING.holdsRecordEarlier(family, month, hold.at);
    case "batch-run": return FAMILY_PAYMENT_PENDING.holdsRecordRun(family, month);
    case "batch-run-going": return FAMILY_PAYMENT_PENDING.holdsRecordRunGoing(family, month);
    case "batch-run-recorded": return FAMILY_PAYMENT_PENDING.holdsRecordRunRecorded(family, month);
    case "batch-run-unsure": return FAMILY_PAYMENT_PENDING.holdsRecordRunUnsure(family, month);
    default: return FAMILY_PAYMENT_PENDING.holdsRecord(family, month);
  }
}

// ------------------------------------------------------------------------------------- the panel

/**
 * The panel: every payment found in flight, each with its state in words (each state line is its
 * own polite live region, C5 R8 Minor 7) and the actions that state allows; then any Batch Payment
 * run whose results were not seen (C6). Checking Recorded payments is always the first action; Send
 * again is a second choice, only for the sender's young entry. Drawn by both dialogs above their
 * first step. On a phone the payments come before the panel's general sentence (C6, R9 Major 1: the
 * family, the amount, the month and the server's answer before any action).
 */
export function PendingFamilyPaymentsPanel({
  pending,
  onCheckRecorded,
  revealRef,
  quietLink,
}: {
  pending: PendingFamilyPayments;
  /** The Recorded link: the dialog lifts this tab's holds for the month and closes (an entry in flight stays). */
  onCheckRecorded: (month: string) => void;
  /** The dialog's `reveal` (useDialogWarningFocus): the first heading drawn gets it. */
  revealRef?: (el: HTMLElement | null) => void;
  /**
   * Whether the Recorded link for this family and month is drawn as an outline button, because the
   * dialog's own primary action (Record, Next) is live for something else: one filled primary per
   * dialog (C6, R9 Minor 9).
   */
  quietLink?: (familyId: string, month: string) => boolean;
}) {
  if (!pending.shown) return null;
  const anyOpen = pending.items.some((it) => !settled(it.state));
  const hasItems = pending.items.length > 0;
  // One filled "Check Recorded payments for <Month>" per month in the panel (C8, R11-FINANCE Minor 4: two identical
  // filled buttons, the payments' and the run's, read as two different actions): the first one drawn for a month is
  // filled (unless the dialog's own primary is live, `quietLink`), every later one for that month is an outline.
  const firstLinkOf = new Map<string, string>();
  for (const it of pending.items) {
    if (!settled(it.state) && it.state !== "sending" && !firstLinkOf.has(it.entry.month)) firstLinkOf.set(it.entry.month, it.entry.key);
  }
  for (const r of pending.runs) if (!firstLinkOf.has(r.month)) firstLinkOf.set(r.month, r.runId);
  return (
    <div className="flex flex-col gap-3">
      {hasItems && (
        <section
          aria-labelledby="family-payment-pending-title"
          data-family-payment-pending=""
          data-settled={anyOpen ? undefined : ""}
          className={`flex flex-col gap-3 break-words rounded-hec-md border p-3 text-hec-small ${anyOpen ? "border-hec-warn/30 bg-hec-warn-tint" : "border-hec-line bg-hec-sunken"}`}
        >
          {/* Settled ones only (every payment answered): a neutral frame and "Checked" (C6, R9 Minor 3). */}
          <h3
            id="family-payment-pending-title"
            ref={revealRef}
            tabIndex={-1}
            data-reveal-heading=""
            className={`font-medium ${anyOpen ? "text-hec-warn" : "text-hec-ink"} ${REVEAL_HEADING_CLASS}`}
          >
            {anyOpen ? FAMILY_PAYMENT_PENDING.title : FAMILY_PAYMENT_PENDING.settledTitle}
          </h3>
          {/* After the payments on a phone, before them from sm up. */}
          {anyOpen && <p className="order-last text-hec-ink-soft sm:order-none">{FAMILY_PAYMENT_PENDING.intro}</p>}
          <ul className="space-y-3">
            {pending.items.map((it) => (
              <PendingItemRow
                key={it.entry.key}
                it={it}
                pending={pending}
                onCheckRecorded={onCheckRecorded}
                quietLink={quietLink}
                firstOfMonth={firstLinkOf.get(it.entry.month) === it.entry.key}
              />
            ))}
          </ul>
        </section>
      )}
      {pending.runs.map((run, i) => (
        <LeftRunSection
          key={run.runId}
          run={run}
          pending={pending}
          onCheckRecorded={onCheckRecorded}
          headingRef={!hasItems && i === 0 ? revealRef : undefined}
          quietLink={quietLink}
          firstOfMonth={firstLinkOf.get(run.month) === run.runId}
        />
      ))}
    </div>
  );
}

function PendingItemRow({
  it,
  pending,
  onCheckRecorded,
  quietLink,
  firstOfMonth = true,
}: {
  it: PendingItem;
  pending: PendingFamilyPayments;
  onCheckRecorded: (month: string) => void;
  quietLink?: (familyId: string, month: string) => boolean;
  /** The first Recorded link drawn for this month in the panel (C8, R11 Minor 4): only it may be filled. */
  firstOfMonth?: boolean;
}) {
  const { entry } = it;
  const family = pending.nameOf(entry.familyId);
  const month = dayjs(`${entry.month}-01`).format("MMMM YYYY");
  const amount = formatVND(entry.amount);
  const busy = it.state === "asking" || it.state === "sending";
  const done = settled(it.state);
  // Forgotten (or answered) in another tab since this panel read it (C8, R11 Major 2): Recorded payments only.
  const gone = it.state === "gone";
  const whose = pending.whose(entry);
  const young = pending.young(entry);
  // Not settled and past the window, another admin's, or written before owners: the aged form.
  const aged = !done && !gone && !young && it.state !== "sending";
  const canForget = !busy && !done && !gone && pending.mayForget(it);
  const at = sentTime(entry.sentAt);
  // "forget this one" only when the button is there; else from when (C6 review).
  const forgetWords = canForget
    ? FAMILY_PAYMENT_PENDING.checkThenForget(family, month)
    : FAMILY_PAYMENT_PENDING.checkThenForgetFrom(family, month, sentTime(lastSendOf(entry) + IN_FLIGHT_SETTLED_MS) ?? "");
  // The server's own line first, whatever the age (C6, R9 Minor 2).
  const answer = it.state === "not-recorded"
    ? FAMILY_PAYMENT_PENDING.notRecorded
    : it.state === "unknown"
      ? FAMILY_PAYMENT_PENDING.unknown
      : FAMILY_PAYMENT_PENDING.notConfirmedShort;
  const words: string[] = it.state === "asking"
    ? [FAMILY_PAYMENT_PENDING.asking]
    : it.state === "sending"
      ? [FAMILY_PAYMENT_PENDING.sending]
      : it.state === "recorded"
        ? [`${FAMILY_PAYMENT_PENDING.recorded}${it.recordedOnce ? ` ${FAMILY_PAYMENT_RETRY.recordedOnce}` : ""}`]
        : it.state === "deleted"
          ? [FAMILY_PAYMENT_PENDING.deleted]
          : gone
            ? [FAMILY_PAYMENT_PENDING.forgottenElsewhere]
          : aged && whose === "other"
            ? [answer, FAMILY_PAYMENT_PENDING.sentByOther(at ?? sentTimeAndDate(entry.sentAt)), FAMILY_PAYMENT_PENDING.otherHow, forgetWords]
            : aged && whose === "ownerless"
              // Written before owners: not "too long ago" (it may be minutes old), only why there is no Send again (R9 Minor 2).
              ? [answer, FAMILY_PAYMENT_PENDING.aged(sentTimeAndDate(entry.sentAt)), FAMILY_PAYMENT_PENDING.ownerless(WINDOW_WORDS), forgetWords]
              : aged
                ? [answer, FAMILY_PAYMENT_PENDING.aged(sentTimeAndDate(entry.sentAt)), FAMILY_PAYMENT_PENDING.agedHow(family, month)]
                : it.state === "not-recorded"
                  ? [FAMILY_PAYMENT_PENDING.notRecorded, FAMILY_PAYMENT_PENDING.sendAgainTruth(month), ...(canForget ? [FAMILY_PAYMENT_PENDING.notRecordedSettled] : [])]
                  : it.state === "unknown"
                    ? [FAMILY_PAYMENT_PENDING.unknown, FAMILY_PAYMENT_PENDING.sendAgainTruth(month)]
                    : [FAMILY_PAYMENT_PENDING.notConfirmed(month)];
  const canSendAgain = young && (it.state === "not-recorded" || it.state === "unknown" || it.state === "sending");
  const quiet = (quietLink?.(entry.familyId, entry.month) ?? false) || !firstOfMonth;
  return (
    <li className="space-y-2 rounded-hec-sm border border-hec-line bg-hec-surface p-3" data-pending-state={aged ? (whose === "mine" ? "aged" : whose) : it.state}>
      {/* FAMILY_PAYMENT_PENDING.line, with the amount kept on one line. An aged entry says its time and date below. */}
      <p className="font-medium text-hec-ink">
        <span className="whitespace-normal break-words hyphens-none">{family}</span>
        {": "}
        <span className="whitespace-nowrap tabular-nums">{amount}</span>
        {` for ${month}`}
        {at && !aged ? `, sent at ${at}` : ""}
      </p>
      {/* Each item's state is its own live region (C5, R8 Minor 7): the section around the buttons is not. */}
      <div id={pendingItemId(entry.key)} role="status" className="flex items-start gap-2 text-hec-ink">
        {busy ? (
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 motion-safe:animate-spin text-hec-ink-soft" aria-hidden="true" />
        ) : it.state === "recorded" ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" aria-hidden="true" />
        ) : (
          <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
        )}
        <div className="min-w-0 space-y-1">
          {words.map((w, i) => (
            <p key={i} className={i === 0 ? undefined : "text-hec-ink-soft"}>{w}</p>
          ))}
          {/* A function's sentence may name the month as 2026-11: shown in words (C7, R10 Minor 7). */}
          {it.note ? <p className="text-hec-ink-soft">{monthsInWords(it.note)}</p> : null}
        </div>
      </div>
      {canSendAgain && entry.memo === "typed" ? (
        <p className="text-hec-ink-soft">{FAMILY_PAYMENT_PENDING.memoDropped}</p>
      ) : null}
      {!done && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {/* The first action, always: look at Recorded payments (C5, R8 Major 1). */}
          {it.state !== "sending" && (
            <Button asChild variant={quiet ? "outline" : "default"} className="min-h-hec-target gap-2 whitespace-normal text-center">
              <Link to={recordedHref(entry.month)} onClick={() => onCheckRecorded(entry.month)}>
                {FAMILY_PAYMENT_HOLD.link(month)}
                <span className="sr-only"> ({family})</span>
              </Link>
            </Button>
          )}
          {/* A second choice, only for the sender and under 30 minutes: the same payment with its own key. */}
          {canSendAgain && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void pending.sendAgain(entry.key)}
              disabled={busy}
              className="min-h-hec-target gap-2 whitespace-normal text-center"
            >
              {it.state === "sending" ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {it.state === "sending" ? FAMILY_PAYMENT_PENDING.sending : FAMILY_PAYMENT_PENDING.sendAgain(amount)}
              <span className="sr-only"> ({family}, {month})</span>
            </Button>
          )}
          {it.state === "not-confirmed" && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void pending.askAgain(entry.key)}
              className="min-h-hec-target gap-2"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              {FAMILY_PAYMENT_PENDING.askAgain}
              <span className="sr-only"> ({family}, {month})</span>
            </Button>
          )}
          {/* Only once no send of it can still be on its way (10 minutes, mayForgetInFlight): aged, another
              admin's, ownerless; or the sender's young entry the server says was not recorded (R9 Minor 1). */}
          {!busy && canForget && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => void pending.forget(entry.key)}
              className="min-h-hec-target whitespace-normal text-center"
            >
              {young ? FAMILY_PAYMENT_PENDING.forgetNotRecorded : FAMILY_PAYMENT_PENDING.forget}
              <span className="sr-only"> ({family}, {month})</span>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** A Batch Payment run whose results were not seen (C6): each family and what its payment came to. */
function LeftRunSection({
  run,
  pending,
  onCheckRecorded,
  headingRef,
  quietLink,
  firstOfMonth = true,
}: {
  run: KeptBatchRun;
  pending: PendingFamilyPayments;
  onCheckRecorded: (month: string) => void;
  headingRef?: (el: HTMLElement | null) => void;
  quietLink?: (familyId: string, month: string) => boolean;
  /** The first Recorded link drawn for this month in the panel (C8, R11 Minor 4): only it may be filled. */
  firstOfMonth?: boolean;
}) {
  const month = dayjs(`${run.month}-01`).format("MMMM YYYY");
  const at = sentTime(run.startedAt) ?? sentTimeAndDate(run.startedAt);
  // Still going: in this tab, or in another (heard from within 2 minutes; C6 review). Never cleared then.
  const liveHere = pending.liveRunId === run.runId;
  const live = liveHere || pending.isLive(run);
  // C9 (R12-FINANCE Minor 6): its heartbeat is dated too far ahead (the clock was moved back): whether it is still going
  // cannot be told. Not live (so it can be cleared once checked), and every family it has not answered still holds.
  const unsure = !live && pending.isUnsure(run);
  // C7 (R10 Minor 4): the words say only what is known: ended, going here, or heard from elsewhere lately.
  const life: KeptRunLife = liveHere ? "here" : live ? "elsewhere" : unsure ? "unsure" : "ended";
  // C10 (R13-FINANCE Minor 6): when the families it has not sent are let go by themselves (its heartbeat + 2 minutes, C8's
  // rule for a silent run), so the words do not promise "until Recorded is checked" alone.
  const over = unsure && typeof run.aliveAt === "number" ? sentTime(run.aliveAt + BATCH_RUN_ALIVE_MS) ?? undefined : undefined;
  const byOther = pending.byOtherAdmin(run);
  const titleId = `family-payment-left-run-${run.runId}`;
  const quiet = run.families.every((f) => quietLink?.(f.familyId, run.month) ?? false) || !firstOfMonth;
  // C7 (R10 Minor 2): a payment the run sent that is also kept in flight is listed once, above, with the
  // server's answer; the run's line points there instead of giving a second, older answer.
  const listedKeys = new Set(pending.items.map((it) => it.entry.key));
  return (
    <section
      aria-labelledby={titleId}
      data-family-payment-left-run=""
      className="flex flex-col gap-3 break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small"
    >
      <h3 id={titleId} ref={headingRef} tabIndex={-1} data-reveal-heading="" className={`font-medium text-hec-warn ${REVEAL_HEADING_CLASS}`}>
        {FAMILY_PAYMENT_LEFT_RUN.title}
      </h3>
      {/* On a phone the list comes first, then this intro, then the buttons (C11, R14-FINANCE Minor 6: the intro, which says
          when the families are let go, sat below the buttons); in that order from `sm` up as written. */}
      <p className="order-2 text-hec-ink-soft sm:order-none">
        {FAMILY_PAYMENT_LEFT_RUN.intro(month, at, byOther, life, over)}
        {life === "here" ? ` ${FAMILY_PAYMENT_LEFT_RUN.liveHere}` : life === "elsewhere" ? ` ${FAMILY_PAYMENT_LEFT_RUN.liveElsewhere}` : ""}
      </p>
      <ul className="order-1 divide-y divide-hec-line rounded-hec-sm border border-hec-line bg-hec-surface sm:order-none">
        {run.families.map((f) => {
          const listedAbove = !!f.key && listedKeys.has(f.key);
          // C8 (R11-FINANCE Major 1): while the run goes, a family not reached yet or on its way now is said as such
          // (and holds Record); the words of a cut run ("the run stopped before this family") only once it has ended.
          // This tab's own run told to stop (its dialog was closed or left) sends no family it has not reached: those
          // take the ended words at once (they still hold Record until the run has ended).
          const going = live && (f.state === "sending" || (f.state === "queued" && !(liveHere && pending.liveRunStopping)));
          // C9 (R12-FINANCE Minor 6): a family of a run that cannot be told to be going or not, with no answer: it holds.
          const unsureHere = unsure && (f.state === "queued" || f.state === "sending");
          const words = listedAbove
            ? FAMILY_PAYMENT_LEFT_RUN.listedAbove
            : going && (f.state === "queued" || f.state === "sending")
              ? FAMILY_PAYMENT_LEFT_RUN.liveState[f.state]
              : unsureHere && (f.state === "queued" || f.state === "sending")
                ? FAMILY_PAYMENT_LEFT_RUN.unsureState[f.state]
                : FAMILY_PAYMENT_LEFT_RUN.state[f.state];
          return (
            <li key={f.familyId} className="flex items-start gap-2 p-3" data-left-run-state={listedAbove ? "listed-above" : going ? `going-${f.state}` : unsureHere ? `unsure-${f.state}` : f.state}>
              {listedAbove ? (
                <ArrowUp className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
              ) : going && f.state === "queued" ? (
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
              ) : going ? (
                <Send className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
              ) : unsureHere ? (
                <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
              ) : f.state === "recorded" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" aria-hidden="true" />
              ) : f.state === "refused" ? (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
              ) : f.state === "queued" ? (
                <span className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="font-medium text-hec-ink">
                  <span className="whitespace-normal break-words hyphens-none">{pending.nameOf(f.familyId)}</span>
                  {": "}
                  <span className="whitespace-nowrap tabular-nums">{formatVND(f.amount)}</span>
                </p>
                <p className={listedAbove || (!going && !unsureHere && f.state === "queued") || f.state === "refused" ? "text-hec-ink-soft" : "text-hec-ink"}>
                  {words}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="order-3 flex flex-wrap items-center gap-x-3 gap-y-2 sm:order-none">
        <Button asChild variant={quiet ? "outline" : "default"} className="min-h-hec-target gap-2 whitespace-normal text-center">
          <Link to={recordedHref(run.month)} onClick={() => onCheckRecorded(run.month)}>
            {FAMILY_PAYMENT_HOLD.link(month)}
          </Link>
        </Button>
        {/* Not for a run still going, here or in another tab: its answers are still coming in. */}
        {!live && (
          <Button type="button" variant="ghost" onClick={() => pending.clearRun(run.runId)} className="min-h-hec-target whitespace-normal text-center">
            {FAMILY_PAYMENT_LEFT_RUN.clear}
            <span className="sr-only"> ({month})</span>
          </Button>
        )}
      </div>
    </section>
  );
}
