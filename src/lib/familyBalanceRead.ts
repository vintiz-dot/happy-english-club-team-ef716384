/**
 * Reading each child's balance for the two family payment dialogs (Project Aurelia C4,
 * R7-FINANCE Major 2). Pure: imports nothing; the call itself and the clock are passed in,
 * so scripts/pgtest/family-payment-guard.test.mjs drives the real file.
 *
 * Why: `supabase.functions.invoke` does not throw on a 4xx / 5xx answer, it resolves
 * `{ data: null, error }`. Both dialogs read `data?.carry?.carryOutDebt ?? 0`, so a failed
 * calculate-tuition read became a debt of 0: "Settled", "No debt", a tick, a smaller family
 * total and Settle All, and Batch Payment skipped the family without a word. The house rule
 * is that a failed read never looks like 0. Here a failed read, or an answer without the
 * figure, is a FAILED read: shown as "could not be read" with Read again, never a 0.
 *
 * calculate-tuition allows 30 calls a minute per IP (calculate-tuition/index.ts) and Batch
 * Payment reads one per child of every selected family, so reads go a few at a time
 * (`mapBounded`) and wait when the function says "too many" (429, `retryAfter`), with the
 * wait shown on screen: never dropped in silence. Nothing here prices anything: the figure
 * is the function's `carry.carryOutDebt`, as it answered.
 */

/** One child's balance as calculate-tuition answered it, or why it could not be read. */
export type BalanceRead =
  | {
      ok: true;
      /** carry.carryOutDebt: what the child still owes after this month, as the function answered. */
      debt: number;
      credit: number;
      /** Display only (the breakdown under a child): null when the answer did not include it. */
      baseAmount: number | null;
      totalDiscount: number | null;
      totalAmount: number | null;
      discounts: unknown[];
    }
  | {
      ok: false;
      /** error: the function answered an error or did not answer; missing: it answered without the figure; limited: it said too many reads, every wait was used. */
      reason: "error" | "missing" | "limited";
      /** The function's own sentence when there was one (shown small, under the plain words). */
      detail: string | null;
    };

const finite = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * What one `functions.invoke("calculate-tuition", ...)` result says about a child's balance.
 * `{ error }` (any) is a failed read; an answer without a finite `carry.carryOutDebt` is a
 * failed read too ("missing"). Only a finite figure the function sent is a balance.
 */
export function readBalanceAnswer(result: { data?: unknown; error?: unknown } | null | undefined, status: number | null = null): BalanceRead {
  const error = result?.error;
  if (error) {
    const detail = typeof (error as { message?: unknown })?.message === "string" ? (error as { message: string }).message : null;
    return { ok: false, reason: status === 429 ? "limited" : "error", detail };
  }
  const data = result?.data as { carry?: { carryOutDebt?: unknown; carryOutCredit?: unknown }; baseAmount?: unknown; totalDiscount?: unknown; totalAmount?: unknown; discounts?: unknown; error?: unknown } | null | undefined;
  const debt = finite(data?.carry?.carryOutDebt);
  if (!data || debt === null || debt < 0) {
    const said = typeof data?.error === "string" ? data.error : null;
    return { ok: false, reason: "missing", detail: said };
  }
  return {
    ok: true,
    debt,
    credit: finite(data.carry?.carryOutCredit) ?? 0,
    baseAmount: finite(data.baseAmount),
    totalDiscount: finite(data.totalDiscount),
    totalAmount: finite(data.totalAmount),
    discounts: Array.isArray(data.discounts) ? data.discounts : [],
  };
}

/** One child and their balance read: as Configure read it, or as read again. `read` null = not read. */
export interface ChildBalanceRead {
  id: string;
  read: BalanceRead | null;
}

/** What a family's balance read again just before Batch sends it came to (familyBalanceSince). */
export interface FamilyBalanceSince {
  /** same: the same children, each with the same debt and credit; changed: anything else; unread: it could not be read again. */
  verdict: "same" | "changed" | "unread";
  /** The family's debt as shown then and as read now, added up here (null when not every child was read). Display only. */
  was: number | null;
  now: number | null;
}

/** The family's debt from its children's reads, or null while any could not be read (never a smaller real-looking sum). */
const familyDebtOf = (children: readonly ChildBalanceRead[]): number | null =>
  children.length > 0 && children.every((c) => c.read?.ok === true)
    ? children.reduce((sum, c) => sum + (c.read?.ok ? c.read.debt : 0), 0)
    : null;

/**
 * C9 (R12-FINANCE Minor 7): a family's balance read again (its children, then each child's balance, exactly as the
 * Configure step read them) against the balance Configure showed, just before Batch Payment sends that family.
 *
 * Why: a payment recorded and answered in another tab (or another browser) after Configure read the balances leaves no
 * trace in this browser, so Batch would send the amount typed against a debt that is no longer true (two slips of the
 * same 1.000.000 ₫ both recorded). The server refuses only an amount above what is now owed.
 *
 * - "same": the same children (by id), each with the same debt and the same credit: the family goes as configured.
 * - "changed": a child more or fewer, or any child's debt or credit moved: the family is not sent (a payment may have
 *   been recorded for it since; a person checks Recorded).
 * - "unread": the children could not be read again (`fresh` null), or any child's balance could not (or Configure's
 *   could not, which never reaches a send): nothing can be confirmed, so it is not sent either.
 * Holds only grow: anything but "same" keeps the family from this send. Prices nothing; reads only the figures the
 * function answered.
 */
export function familyBalanceSince(shown: readonly ChildBalanceRead[], fresh: readonly ChildBalanceRead[] | null): FamilyBalanceSince {
  const was = familyDebtOf(shown);
  if (!fresh || was === null || fresh.length === 0 || fresh.some((c) => c.read?.ok !== true)) return { verdict: "unread", was, now: null };
  const now = familyDebtOf(fresh);
  const then = new Map(shown.map((c) => [c.id, c.read]));
  const same = fresh.length === shown.length && then.size === shown.length && fresh.every((c) => {
    const a = then.get(c.id);
    const b = c.read;
    if (!a || !b) return false;
    return a.ok && b.ok ? a.debt === b.debt && a.credit === b.credit : false;
  });
  return { verdict: same ? "same" : "changed", was, now };
}

/**
 * C11 (R14-FINANCE Major 1): which way a family's balance moved between the read shown and the read again, when
 * familyBalanceSince did not say "same". Record a family payment holds the family on a fall and asks the person to look at
 * the new balance on anything else; it never changes the amount or what is sent.
 */
export interface FamilyBalanceMove {
  /**
   * fell: the family owes less (debt less credit) than shown, in all or for any one child read both times, or a child who
   * owed something is no longer listed: what a payment recorded elsewhere does. rose: every child was read both times, the
   * family owes more in all and no child owes less. moved: every child was read both times and it owes the same in all
   * (a child more or fewer with nothing owed, say).
   */
  way: "fell" | "rose" | "moved";
  /** How much less the family owes now than shown (debt less credit, in đồng; negative when it owes more). Null unless every child was read both times. */
  by: number | null;
}

/** What one child owes once their credit is set against their debt, or null when their balance was not read. */
const owedOf = (read: BalanceRead | null | undefined): number | null => (read?.ok === true ? read.debt - read.credit : null);

/**
 * C11 (R14-FINANCE Major 1): `fresh` against `shown` (familyBalanceSince's two sides). A fall is looked for child by child
 * among the children read both times, so a payment recorded for one child is found even when another child's balance
 * could not be read again, or rose by as much; and in credit as well as debt, so a payment made in advance (every debt 0,
 * a credit grows) is found too. Null when the children could not be read again, or when nothing fell and not every child
 * was read both times. Prices nothing; reads only the figures the function answered.
 */
export function familyBalanceMove(shown: readonly ChildBalanceRead[], fresh: readonly ChildBalanceRead[] | null): FamilyBalanceMove | null {
  if (!fresh || fresh.length === 0 || shown.length === 0) return null;
  const then = new Map(shown.map((c) => [c.id, owedOf(c.read)]));
  const childFell = fresh.some((c) => {
    const a = then.get(c.id);
    const b = owedOf(c.read);
    return a !== undefined && a !== null && b !== null && b < a;
  });
  const listedNow = new Set(fresh.map((c) => c.id));
  const goneOwing = shown.some((c) => !listedNow.has(c.id) && (owedOf(c.read) ?? 0) > 0);
  const allRead = shown.every((c) => c.read?.ok === true) && fresh.every((c) => c.read?.ok === true);
  const owedIn = (list: readonly ChildBalanceRead[]) => list.reduce((sum, c) => sum + (owedOf(c.read) ?? 0), 0);
  const by = allRead ? owedIn(shown) - owedIn(fresh) : null;
  if (childFell || goneOwing || (by !== null && by > 0)) return { way: "fell", by };
  if (by === null) return null;
  return { way: by < 0 ? "rose" : "moved", by };
}

/**
 * How long a "too many requests" answer asks to wait, in seconds (1-120), or null when the
 * answer is not one. Read from the body's `retryAfter` (rate-limit.ts sends it) or the
 * Retry-After header; a 429 that says neither waits 30 seconds.
 */
export function retryAfterSeconds(status: number | null, body: unknown, header: string | null = null): number | null {
  if (status !== 429) return null;
  const fromBody = finite((body as { retryAfter?: unknown } | null)?.retryAfter);
  const fromHeader = header !== null && /^\d+$/.test(header.trim()) ? Number(header.trim()) : null;
  const s = fromBody ?? fromHeader ?? 30;
  return Math.min(120, Math.max(1, Math.ceil(s)));
}

/** At most this many calculate-tuition reads at once (its limit is 30 a minute per IP). */
export const BALANCE_READS_AT_ONCE = 3;
/** How many times one read waits for the limit before it is shown as "could not be read". */
export const BALANCE_READ_MAX_WAITS = 4;

/**
 * Run `worker` over `items`, at most `limit` at a time, keeping the order of the answers.
 * A worker that throws gives `onThrow`'s value for that item, so one failure never drops
 * another item's answer.
 */
export async function mapBounded<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
  onThrow: (item: T, error: unknown) => R,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const lanes = Math.max(1, Math.min(Math.floor(limit) || 1, items.length));
  await Promise.all(
    Array.from({ length: lanes }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = await worker(items[i], i);
        } catch (e) {
          out[i] = onThrow(items[i], e);
        }
      }
    }),
  );
  return out;
}

/**
 * One shared pause for every reader of a dialog: when one read is told to wait, every read
 * waits until then (sending more only spends the limit again). `until` is ms since 1970; 0 =
 * no wait. `onChange` lets the dialog show "Waiting N s" while it lasts.
 */
export interface ReadPause {
  until: number;
  onChange?: (until: number) => void;
  /**
   * C11 (R14-FINANCE Minor 9): how many times a read through this pause was told to wait, so a caller can tell that some of
   * its figures were read before a wait and some after (they may be up to minutes apart) and read them all again.
   */
  waits?: number;
}

export const newReadPause = (onChange?: (until: number) => void): ReadPause => ({ until: 0, onChange });

/**
 * One read with the shared pause: waits while the pause lasts, makes the call, and on a
 * "too many" answer sets the pause and tries again (at most `maxWaits` times). Returns the
 * last answer; `waited` counts the waits. The call's own result decides; nothing is made up.
 */
export async function readWithPause<A>(
  pause: ReadPause,
  call: () => Promise<A>,
  waitFor: (answer: A) => Promise<number | null>,
  clock: { now: () => number; sleep: (ms: number) => Promise<void> },
  maxWaits = BALANCE_READ_MAX_WAITS,
): Promise<{ answer: A; waited: number }> {
  let waited = 0;
  for (;;) {
    const ms = pause.until - clock.now();
    if (ms > 0) await clock.sleep(ms);
    if (pause.until !== 0 && pause.until <= clock.now()) {
      pause.until = 0;
      pause.onChange?.(0);
    }
    const answer = await call();
    const seconds = await waitFor(answer);
    if (seconds === null || waited >= maxWaits) return { answer, waited };
    waited += 1;
    pause.waits = (pause.waits ?? 0) + 1;
    const until = clock.now() + seconds * 1000;
    if (until > pause.until) {
      pause.until = until;
      pause.onChange?.(until);
    }
  }
}
