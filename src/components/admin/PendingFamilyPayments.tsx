/**
 * Payments sent with no confirmed answer (Project Aurelia C4, R7-FINANCE Major 3; C5, R8-FINANCE
 * Major 1), shared by both family payment dialogs: Record a family payment and Batch Payment.
 *
 * Each payment is written to this browser's storage BEFORE it is sent (familyPaymentGuard
 * `rememberInFlight`, owned by the admin who sent it) and forgotten only when its own key is
 * resolved or when that admin says "I have checked: forget this". One still there when a dialog
 * opens was on its way when the page was closed, reloaded or left (or is still on its way in
 * another tab): its answer was not seen. This hook reads only the signed-in admin's entries,
 * asks the function about each one with its own key (`retryKeyLookup`, which writes nothing), and
 * the panel says what came back:
 * - recorded / recorded and deleted since: said so; the entry and the family's hold go;
 * - not recorded, or "could not say" from a function that keys payments, sent under 30 minutes
 *   ago: the primary action is to check Recorded payments; "Send again" (the SAME payment with the
 *   SAME key, which the function records at most once) is the second choice, with the truth that
 *   a payment entered another way since would not be detected;
 * - older than that (or written before entries had an owner): "Sent at <time, date>, not
 *   confirmed", no Send again, Recorded payments and "I have checked: forget this";
 * - anything else (no answer, an older function that does not confirm keys): nothing is sent, the
 *   family stays held, Ask again and Recorded payments ("I have checked" once it is aged).
 * "I have checked: forget this" is offered only for an aged entry: a young one may still be on its
 * way in another tab, and forgetting it would let a second payment through while the first is sent.
 *
 * The dialog passes its own `send` (its one call to smart-family-payment), so a dialog
 * still has exactly one invoke of the function. Nothing here decides an amount.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { QueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleHelp, Loader2, RotateCw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { showSeal } from "@/components/fx/showSeal";
import { supabase } from "@/integrations/supabase/client";
import { retryAfterSeconds } from "@/lib/familyBalanceRead";
import { formatVND } from "@/lib/money";
import { dayjs } from "@/lib/date";
import {
  FAMILY_PAYMENT_HOLD,
  FAMILY_PAYMENT_PENDING,
  FAMILY_PAYMENT_RETRY,
  IN_FLIGHT_SEND_AGAIN_MS,
  afterResend,
  batchDefaultMemo,
  forgetInFlight,
  isYoungInFlight,
  readInFlight,
  readPendingLookup,
  recordedHref,
  resendBody,
  retryKeyLookup,
  inFlightStorage,
  type InFlightPayment,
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

type ItemState = PendingLookup | "asking" | "sending";

export interface PendingItem {
  entry: InFlightPayment;
  state: ItemState;
  /** What the last Send again or Ask again could not do (the function's sentence included). */
  note: string | null;
  /** A Send again answered that the first press had recorded it (repeat). */
  recordedOnce: boolean;
}

/** Settled: the entry is gone and the family's hold can go too. */
const settled = (s: ItemState) => s === "recorded" || s === "deleted";

export interface PendingFamilyPayments {
  items: PendingItem[];
  /** A payment for this family and month is listed and not settled: Record stays off for it. */
  pendingFor: (familyId: string, month: string) => boolean;
  /** A Send again is on its way (the leave guard covers it). */
  sending: boolean;
  sendAgain: (key: string) => Promise<void>;
  askAgain: (key: string) => Promise<void>;
  /** "I have checked: forget this": forgets this one entry by its own key, and its family's hold for the month. */
  forget: (key: string) => void;
  /** Whether Send again may be offered for this entry now: it has an owner and was sent under 30 minutes ago. */
  young: (entry: InFlightPayment) => boolean;
  /** The family's name for the panel ("A family" when it could not be read). */
  nameOf: (familyId: string) => string;
  /** Read the store again and ask about what is there (a dialog found an entry written by another tab since it opened). */
  reload: () => void;
}

/** How many times one lookup or Send again waits for the function's limit (10 a minute) before it is reported. */
const PENDING_MAX_WAITS = 3;

/**
 * The signed-in admin's payments left in flight, asked about once each time `open` becomes true
 * (and again when the signed-in admin changes). `send` is the dialog's call to
 * smart-family-payment (throws with `.status` and `.body` on an error answer); `nameOf` gives the
 * family's name from the dialog's own list; `onSettled` lifts the dialog's hold for that family
 * and month. The family names of the payments found are also read here, by id (the dialogs list
 * only families with two or more active children).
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
  /** The signed-in admin (C5): only their entries are read. Null while signing in: none. */
  userId: string | null;
  send: (body: Record<string, unknown>) => Promise<any>;
  nameOf: (familyId: string) => string | null;
  onSettled: (entry: InFlightPayment) => void;
  queryClient: QueryClient;
}): PendingFamilyPayments {
  const [items, setItems] = useState<PendingItem[]>([]);
  // The names of the families with a payment in flight, read by id when the dialog opens.
  const [names, setNames] = useState<Map<string, string>>(new Map());
  // The clock the 30-minute window is read against; moved on while a young entry is listed.
  const [now, setNow] = useState(() => Date.now());
  // Moved on by `reload`: the store is read again while the dialog stays open.
  const [reloadTick, setReloadTick] = useState(0);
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

  const settle = useCallback((entry: InFlightPayment) => {
    forgetInFlight(inFlightStorage(), entry.key);
    latest.current.onSettled(entry);
    invalidateAfterFamilyPayment(queryClient);
  }, [queryClient]);

  /**
   * One call, waiting when the function says "too many" (429: answered before anything is
   * read or written) and trying again, with the wait said on the item. Any other answer is
   * the call's own; a 429 after every wait is thrown as it came.
   */
  const paced = useCallback(async <T,>(call: () => Promise<T>, key: string, token: number): Promise<T> => {
    for (let waits = 0; ; waits++) {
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
  }, [patch]);

  /** One lookup with the key: writes nothing on any deploy. */
  const ask = useCallback(async (entry: InFlightPayment, token: number) => {
    let body: unknown = null;
    try {
      body = await paced(() => latest.current.send(retryKeyLookup(entry.key)), entry.key, token);
    } catch (e: any) {
      body = e?.body ?? null;
    }
    if (token !== run.current) return;
    const state = readPendingLookup(body, entry.key);
    patch(entry.key, { state, note: null });
    if (settled(state)) settle(entry);
  }, [patch, settle, paced]);

  // On open: read what the signed-in admin still has in flight and ask about each, one after
  // another (each lookup spends one of the function's 10 calls a minute; a 429 waits, never "not
  // confirmed"). Entries older than 3 days and other admins' entries are not read (C5).
  useEffect(() => {
    if (!open) return;
    const token = ++run.current;
    const at = Date.now();
    setNow(at);
    const found = readInFlight(inFlightStorage(), userId, at).sort((a, b) => a.sentAt - b.sentAt);
    setItems(found.map((entry) => ({ entry, state: "asking", note: null, recordedOnce: false })));
    if (found.length > 0) {
      // Names by id, for the words and for Batch's default memo on a Send again (a read only).
      const ids = [...new Set(found.map((e) => e.familyId))];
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

  const reload = useCallback(() => setReloadTick((t) => t + 1), []);

  // While a young entry is listed and open, the clock moves on, so it turns aged (no Send again)
  // when its 30 minutes pass without anyone reopening the dialog.
  const anyYoung = items.some((it) => !settled(it.state) && isYoungInFlight(it.entry, now));
  useEffect(() => {
    if (!open || !anyYoung) return;
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [open, anyYoung]);

  const young = useCallback((entry: InFlightPayment) => isYoungInFlight(entry, now), [now]);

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
   * "I have checked: forget this" (C5): the admin looked at Recorded payments. This entry, by its
   * own key, is forgotten in this browser, and its family's hold for the month is lifted. Nothing
   * is sent and nothing else is forgotten.
   */
  const forget = useCallback((key: string) => {
    const item = items.find((it) => it.entry.key === key);
    if (!item || item.state === "asking" || item.state === "sending" || busyKeys.current.has(key)) return;
    // Only once the 30 minutes have passed (C5 review): a young entry may still be on its way in
    // another tab, and forgetting it would let a second payment through while the first is sent.
    if (isYoungInFlight(item.entry, Date.now())) return;
    forgetInFlight(inFlightStorage(), item.entry.key);
    latest.current.onSettled(item.entry);
    setItems((prev) => prev.filter((it) => it.entry.key !== key));
    toast(FAMILY_PAYMENT_PENDING.forgotten);
  }, [items]);

  /** The same payment, with its own key: recorded at most once by a function that keys payments. Young entries only. */
  const sendAgain = useCallback(async (key: string) => {
    const item = items.find((it) => it.entry.key === key);
    if (!item || (item.state !== "not-recorded" && item.state !== "unknown")) return;
    if (busyKeys.current.has(key)) return;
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
    patch(key, { state: "sending", note: null });
    try {
      const data = await paced(() => latest.current.send(resendBody(entry, memo) as unknown as Record<string, unknown>), key, token);
      if (token !== run.current) return;
      if (afterResend({ data }, entry.key) === "recorded") {
        patch(key, { state: "recorded", recordedOnce: data?.repeat === true, note: null });
        settle(entry);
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
        settle(entry);
        return;
      }
      patch(key, { state: before, note: `${FAMILY_PAYMENT_RETRY.stillUnclear(label)} (${e?.message || "No answer from the server"})` });
    } finally {
      busyKeys.current.delete(key);
    }
  }, [items, patch, settle, paced, knownName]);

  const pendingFor = useCallback(
    (familyId: string, month: string) => items.some((it) => it.entry.familyId === familyId && it.entry.month === month && !settled(it.state)),
    [items],
  );

  return { items, pendingFor, sending: items.some((it) => it.state === "sending"), sendAgain, askAgain, forget, young, nameOf: shownName, reload };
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

/**
 * The panel: every payment found in flight, each with its state in words (each state line is its
 * own polite live region, C5 R8 Minor 7) and the actions that state allows. Checking Recorded
 * payments is always the first action; Send again is a second choice, only for a young entry.
 * Drawn by both dialogs above their first step.
 */
export function PendingFamilyPaymentsPanel({
  pending,
  onCheckRecorded,
}: {
  pending: PendingFamilyPayments;
  /** The Recorded link: the dialog lifts this tab's holds for the month and closes (the entry itself stays). */
  onCheckRecorded: (month: string) => void;
}) {
  if (pending.items.length === 0) return null;
  return (
    <section
      aria-labelledby="family-payment-pending-title"
      data-family-payment-pending=""
      className="space-y-3 break-words rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small"
    >
      <div className="space-y-1">
        <h3 id="family-payment-pending-title" className="font-medium text-hec-warn">{FAMILY_PAYMENT_PENDING.title}</h3>
        <p className="text-hec-ink-soft">{FAMILY_PAYMENT_PENDING.intro}</p>
      </div>
      <ul className="space-y-3">
        {pending.items.map((it) => {
          const { entry } = it;
          const family = pending.nameOf(entry.familyId);
          const month = dayjs(`${entry.month}-01`).format("MMMM YYYY");
          const amount = formatVND(entry.amount);
          const busy = it.state === "asking" || it.state === "sending";
          const done = settled(it.state);
          const young = pending.young(entry);
          // Not settled and past the window (or written before owners): the aged form.
          const aged = !done && !young && it.state !== "sending";
          const at = sentTime(entry.sentAt);
          const words: string[] = it.state === "asking"
            ? [FAMILY_PAYMENT_PENDING.asking]
            : it.state === "sending"
              ? [FAMILY_PAYMENT_PENDING.sending]
              : it.state === "recorded"
                ? [`${FAMILY_PAYMENT_PENDING.recorded}${it.recordedOnce ? ` ${FAMILY_PAYMENT_RETRY.recordedOnce}` : ""}`]
                : it.state === "deleted"
                  ? [FAMILY_PAYMENT_PENDING.deleted]
                  : aged
                    ? [FAMILY_PAYMENT_PENDING.aged(sentTimeAndDate(entry.sentAt)), FAMILY_PAYMENT_PENDING.agedHow(family, month)]
                    : it.state === "not-recorded"
                      ? [FAMILY_PAYMENT_PENDING.notRecorded, FAMILY_PAYMENT_PENDING.sendAgainTruth(month)]
                      : it.state === "unknown"
                        ? [FAMILY_PAYMENT_PENDING.unknown, FAMILY_PAYMENT_PENDING.sendAgainTruth(month)]
                        : [FAMILY_PAYMENT_PENDING.notConfirmed(month)];
          const canSendAgain = young && (it.state === "not-recorded" || it.state === "unknown" || it.state === "sending");
          return (
            <li key={entry.key} className="space-y-2 rounded-hec-sm border border-hec-line bg-hec-surface p-3" data-pending-state={aged ? "aged" : it.state}>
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
                  {it.note ? <p className="text-hec-ink-soft">{it.note}</p> : null}
                </div>
              </div>
              {canSendAgain && entry.memo === "typed" ? (
                <p className="text-hec-ink-soft">{FAMILY_PAYMENT_PENDING.memoDropped}</p>
              ) : null}
              {!done && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  {/* The first action, always: look at Recorded payments (C5, R8 Major 1). */}
                  {it.state !== "sending" && (
                    <Button asChild className="min-h-hec-target gap-2 whitespace-normal text-center">
                      <Link to={recordedHref(entry.month)} onClick={() => onCheckRecorded(entry.month)}>
                        {FAMILY_PAYMENT_HOLD.link(month)}
                        <span className="sr-only"> ({family})</span>
                      </Link>
                    </Button>
                  )}
                  {/* A second choice, only under 30 minutes: the same payment with its own key. */}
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
                  {/* Only for an aged entry (past 30 minutes): a young one may still be on its way in another tab. */}
                  {!busy && aged && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => pending.forget(entry.key)}
                      className="min-h-hec-target whitespace-normal text-center"
                    >
                      {FAMILY_PAYMENT_PENDING.forget}
                      <span className="sr-only"> ({family}, {month})</span>
                    </Button>
                  )}
                </div>
              )}
              {aged && entry.userId === undefined ? (
                // Written before entries had an owner: never offered Send again, whoever opens the dialog.
                <p className="text-hec-caption text-hec-ink-soft">{FAMILY_PAYMENT_PENDING.ownerless(WINDOW_WORDS)}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
