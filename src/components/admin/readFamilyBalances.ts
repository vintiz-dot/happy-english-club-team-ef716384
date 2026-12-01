/**
 * The one way both family payment dialogs read a child's balance (Project Aurelia C4,
 * R7-FINANCE Major 2): calculate-tuition, unchanged body, read through the pure rules in
 * src/lib/familyBalanceRead.ts. An `{ error }` answer or a missing figure is a FAILED read,
 * never a debt of 0; a "too many requests" answer waits (shared pause, shown on screen)
 * and tries again. Display only: what is sent with a payment is unchanged.
 */
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorBody, statusOfFunctionError } from "@/lib/familyPaymentGuard";
import { functionErrorMessage } from "@/lib/functionError";
import {
  BALANCE_READS_AT_ONCE,
  mapBounded,
  readBalanceAnswer,
  readWithPause,
  retryAfterSeconds,
  type BalanceRead,
  type ReadPause,
} from "@/lib/familyBalanceRead";

const clock = {
  now: () => Date.now(),
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
};

/** The Retry-After header of a function error's Response, or null. */
function retryAfterHeader(error: unknown): string | null {
  try {
    const headers = (error as { context?: { headers?: { get?: (name: string) => string | null } } } | null)?.context?.headers;
    return typeof headers?.get === "function" ? headers.get("Retry-After") : null;
  } catch {
    return null;
  }
}

/** One child's balance for a month: the function's figure, or why it could not be read. */
export async function readChildBalance(studentId: string, month: string, pause: ReadPause): Promise<BalanceRead> {
  try {
    const { answer } = await readWithPause(
      pause,
      () => supabase.functions.invoke("calculate-tuition", { body: { studentId, month } }) as Promise<{ data: unknown; error: unknown }>,
      async (r) => {
        const status = r?.error ? statusOfFunctionError(r.error) : null;
        if (status !== 429) return null;
        return retryAfterSeconds(status, await functionErrorBody(r.error), retryAfterHeader(r.error));
      },
      clock,
    );
    if (answer?.error) {
      // The function's own sentence, not "non-2xx status code" (shown small under the plain words).
      const message = await functionErrorMessage(answer.error, "No answer from the tuition function");
      return readBalanceAnswer({ error: { message } }, statusOfFunctionError(answer.error));
    }
    return readBalanceAnswer(answer, null);
  } catch (e) {
    return { ok: false, reason: "error", detail: e instanceof Error ? e.message : null };
  }
}

/** Whole seconds left until `until` (ms since 1970), ticking once a second while above 0. Display only. */
export function useSecondsUntil(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (until <= Date.now()) return;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= until) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

/**
 * What a screen reader hears about a wait (C5, R8-FINANCE Minor 7): `start` once when the wait
 * begins and `end` once when it is over, never the countdown each second (the visible countdown
 * is drawn aria-hidden beside it). Both sentences must not change while the wait runs.
 */
export function useWaitAnnouncement(waiting: boolean, start: string, end: string): string {
  const [said, setSaid] = useState("");
  const was = useRef(false);
  useEffect(() => {
    if (waiting && !was.current) setSaid(start);
    else if (!waiting && was.current) setSaid(end);
    was.current = waiting;
  }, [waiting, start, end]);
  return said;
}

/** Several children, a few at a time (calculate-tuition takes 30 a minute), answers in the same order. */
export function readChildBalances(studentIds: readonly string[], month: string, pause: ReadPause, onEach?: () => void): Promise<BalanceRead[]> {
  return mapBounded(
    studentIds,
    BALANCE_READS_AT_ONCE,
    async (id) => {
      const read = await readChildBalance(id, month, pause);
      onEach?.();
      return read;
    },
    (_id, e): BalanceRead => {
      onEach?.();
      return { ok: false, reason: "error", detail: e instanceof Error ? e.message : null };
    },
  );
}
