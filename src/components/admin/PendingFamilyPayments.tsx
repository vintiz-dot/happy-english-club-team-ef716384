/**
 * Payments sent before the page was left (Project Aurelia C4, R7-FINANCE Major 3), shared by
 * both family payment dialogs: Record a family payment and Batch Payment.
 *
 * Each payment is written to this tab's storage BEFORE it is sent (familyPaymentGuard
 * `rememberInFlight`) and forgotten only on a definite answer. One still there when a
 * dialog opens was on its way when the page was closed, reloaded or left: its answer was
 * lost. This hook asks the function about each one with its own key (`retryKeyLookup`,
 * which writes nothing), and the panel says what came back:
 * - recorded / recorded and deleted since: said so; the entry and the family's hold go;
 * - not recorded, or "could not say" from a function that keys payments: "Send again"
 *   sends the SAME payment with the SAME key, which the function records once;
 * - anything else (no answer, an older function that does not confirm keys): nothing is
 *   sent, the family stays held, and the way out is the Recorded link, as before (C3).
 *
 * The dialog passes its own `send` (its one call to smart-family-payment), so a dialog
 * still has exactly one invoke of the function. Nothing here decides an amount.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleHelp, Loader2, RotateCw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TextLink } from "@/components/aurelia";
import { showSeal } from "@/components/fx/showSeal";
import { supabase } from "@/integrations/supabase/client";
import { retryAfterSeconds } from "@/lib/familyBalanceRead";
import { formatVND } from "@/lib/money";
import { dayjs } from "@/lib/date";
import {
  FAMILY_PAYMENT_HOLD,
  FAMILY_PAYMENT_PENDING,
  FAMILY_PAYMENT_RETRY,
  afterResend,
  batchDefaultMemo,
  forgetInFlight,
  readInFlight,
  readPendingLookup,
  recordedHref,
  resendBody,
  retryKeyLookup,
  sessionGuardStorage,
  type FamilyPaymentBody,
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
  /** The family's name for the panel ("A family" when it could not be read). */
  nameOf: (familyId: string) => string;
}

/** How many times one lookup or Send again waits for the function's limit (10 a minute) before it is reported. */
const PENDING_MAX_WAITS = 3;

/**
 * The payments left in flight, asked about once each time `open` becomes true. `send` is the
 * dialog's call to smart-family-payment (throws with `.status` and `.body` on an error answer);
 * `nameOf` gives the family's name from the dialog's own list; `onSettled` lifts the dialog's
 * hold for that family and month. The family names of the payments found are also read here,
 * by id (the dialogs list only families with two or more active children).
 */
export function usePendingFamilyPayments({
  open,
  send,
  nameOf,
  onSettled,
  queryClient,
}: {
  open: boolean;
  send: (body: Record<string, unknown>) => Promise<any>;
  nameOf: (familyId: string) => string | null;
  onSettled: (entry: InFlightPayment) => void;
  queryClient: QueryClient;
}): PendingFamilyPayments {
  const [items, setItems] = useState<PendingItem[]>([]);
  // The names of the families with a payment in flight, read by id when the dialog opens.
  const [names, setNames] = useState<Map<string, string>>(new Map());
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
    forgetInFlight(sessionGuardStorage(), entry.key);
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

  // On open: read what is still in flight and ask about each, one after another (each
  // lookup spends one of the function's 10 calls a minute; a 429 waits, never "not confirmed").
  useEffect(() => {
    if (!open) return;
    const token = ++run.current;
    const found = readInFlight(sessionGuardStorage()).sort((a, b) => a.sentAt - b.sentAt);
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
  }, [open, ask]);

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

  /** The same payment, with its own key: recorded at most once by a function that keys payments. */
  const sendAgain = useCallback(async (key: string) => {
    const item = items.find((it) => it.entry.key === key);
    if (!item || (item.state !== "not-recorded" && item.state !== "unknown")) return;
    if (busyKeys.current.has(key)) return;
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

  return { items, pendingFor, sending: items.some((it) => it.state === "sending"), sendAgain, askAgain, nameOf: shownName };
}

/** The id of an item's text, for a Record button's aria-describedby. */
export const pendingItemId = (key: string) => `family-payment-pending-${key}`;

const sentTime = (sentAt: number): string | null => {
  const t = dayjs(sentAt);
  if (!t.isValid()) return null;
  const at = t.tz();
  return at.format("YYYY-MM-DD") === dayjs().tz().format("YYYY-MM-DD") ? at.format("HH:mm") : at.format("D MMM YYYY, HH:mm");
};

/**
 * The panel: one live region for every payment found in flight, each with its state in words
 * and the one action that state allows. Drawn by both dialogs above their first step.
 */
export function PendingFamilyPaymentsPanel({
  pending,
  onCheckRecorded,
}: {
  pending: PendingFamilyPayments;
  /** The Recorded link: the dialog releases the month (holds and in-flight entries) and closes. */
  onCheckRecorded: (month: string) => void;
}) {
  if (pending.items.length === 0) return null;
  return (
    <section
      role="status"
      aria-labelledby="family-payment-pending-title"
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
          const at = sentTime(entry.sentAt);
          return (
            <li key={entry.key} className="space-y-2 rounded-hec-sm border border-hec-line bg-hec-surface p-3">
              {/* FAMILY_PAYMENT_PENDING.line, with the amount kept on one line. */}
              <p className="font-medium text-hec-ink">
                <span className="whitespace-normal break-words hyphens-none">{family}</span>
                {": "}
                <span className="whitespace-nowrap tabular-nums">{amount}</span>
                {` for ${month}`}
                {at ? `, sent at ${at}` : ""}
              </p>
              <div id={pendingItemId(entry.key)} className="flex items-start gap-2 text-hec-ink">
                {busy ? (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 motion-safe:animate-spin text-hec-ink-soft" aria-hidden="true" />
                ) : it.state === "recorded" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" aria-hidden="true" />
                ) : (
                  <CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden="true" />
                )}
                <p className="min-w-0">
                  {it.state === "asking"
                    ? FAMILY_PAYMENT_PENDING.asking
                    : it.state === "sending"
                      ? FAMILY_PAYMENT_PENDING.sending
                      : it.state === "recorded"
                        ? `${FAMILY_PAYMENT_PENDING.recorded}${it.recordedOnce ? ` ${FAMILY_PAYMENT_RETRY.recordedOnce}` : ""}`
                        : it.state === "deleted"
                          ? FAMILY_PAYMENT_PENDING.deleted
                          : it.state === "not-recorded"
                            ? FAMILY_PAYMENT_PENDING.notRecorded
                            : it.state === "unknown"
                              ? FAMILY_PAYMENT_PENDING.unknown
                              : FAMILY_PAYMENT_PENDING.notConfirmed(month)}
                </p>
              </div>
              {it.note ? <p className="text-hec-ink-soft">{it.note}</p> : null}
              {(it.state === "not-recorded" || it.state === "unknown") && entry.memo === "typed" ? (
                <p className="text-hec-ink-soft">{FAMILY_PAYMENT_PENDING.memoDropped}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {(it.state === "not-recorded" || it.state === "unknown" || (it.state === "sending")) && (
                  <Button
                    type="button"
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
                {!settled(it.state) && it.state !== "sending" && (
                  <TextLink to={recordedHref(entry.month)} onClick={() => onCheckRecorded(entry.month)} arrow>
                    {FAMILY_PAYMENT_HOLD.link(month)}
                    <span className="sr-only"> ({family})</span>
                  </TextLink>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
