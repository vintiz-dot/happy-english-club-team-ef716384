/**
 * The family payment "look first" guard, and the one reading of smart-family-payment's
 * error answers (Project Aurelia C3, R6 Major 2). Both family payment dialogs use it:
 * Record a family payment (SmartFamilyPaymentModal) and Batch Payment
 * (BatchFamilyPaymentModal). C2 built the guard inside Batch Payment only.
 *
 * Why: smart-family-payment takes no retry key, so a press that got no answer may
 * have been recorded, and a second press is a NEW payment: the family would be
 * credited twice. So a family and month whose last press got no clear answer is
 * HELD: neither dialog sends it again until the admin has opened Finance > Recorded
 * for that month from a dialog's link. The hold is kept in sessionStorage (family
 * ids, months and family names only, as paymentKeys keeps its keys), so closing a
 * dialog, opening the other one or leaving Finance does not lift it; storage
 * refused = this visit only.
 *
 * Pure: imports nothing, storage is passed in, every update returns a new Map, so
 * scripts/pgtest/family-payment-guard.test.mjs drives the real file. Nothing here
 * decides what is sent or how much: a held family only turns a Record button off.
 */

/**
 * The sessionStorage key. It is the key C2's Batch Payment guard used, kept as it
 * was so a hold set before this change still holds after it (a storage key is a
 * contract: never rename it).
 */
export const FAMILY_PAYMENT_GUARD_STORE = "hec.batch-family-payment.unconfirmed";

/** The part of Storage the guard uses (window.sessionStorage, or a stand-in in a test). */
export interface GuardStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Held family and month -> the family's name, for the sentence that says who is held. */
export type FamilyPaymentHolds = ReadonlyMap<string, string>;

/** One family and one tuition month (YYYY-MM): the unit a hold is kept for. */
export const guardKey = (familyId: string, month: string): string => `${familyId}:${month}`;

/** The month a key was kept for (everything after the last colon). */
function monthOfKey(key: string): string {
  const at = key.lastIndexOf(":");
  return at < 0 ? "" : key.slice(at + 1);
}

/** This tab's sessionStorage, or null where there is none or it cannot be reached. */
export function sessionGuardStorage(): GuardStorage | null {
  try {
    return typeof window !== "undefined" && window.sessionStorage ? window.sessionStorage : null;
  } catch {
    // storage refused (private mode, blocked site data): this visit only
    return null;
  }
}

/** The holds kept for this tab. Anything unreadable reads as none. */
export function readGuard(storage: GuardStorage | null | undefined): Map<string, string> {
  if (!storage) return new Map();
  try {
    const raw = storage.getItem(FAMILY_PAYMENT_GUARD_STORE);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return new Map(
        Object.entries(parsed as Record<string, unknown>).filter(
          (e): e is [string, string] => typeof e[1] === "string" && monthOfKey(e[0]) !== "",
        ),
      );
    }
  } catch {
    // storage refused or unreadable: this visit only
  }
  return new Map();
}

/** Keep the holds for this tab; none left = the key is removed. Never throws. */
export function writeGuard(storage: GuardStorage | null | undefined, holds: FamilyPaymentHolds): void {
  if (!storage) return;
  try {
    if (holds.size === 0) storage.removeItem(FAMILY_PAYMENT_GUARD_STORE);
    else storage.setItem(FAMILY_PAYMENT_GUARD_STORE, JSON.stringify(Object.fromEntries(holds)));
  } catch {
    // storage refused: this visit only
  }
}

/** Hold a family and month after a press with no clear answer. Returns a new Map. */
export function holdFamily(
  holds: FamilyPaymentHolds,
  familyId: string,
  month: string,
  familyName: string,
): Map<string, string> {
  const next = new Map(holds);
  next.set(guardKey(familyId, month), familyName);
  return next;
}

/** Whether this family and month waits for Recorded to be checked. */
export function isHeld(holds: FamilyPaymentHolds, familyId: string, month: string): boolean {
  return !!familyId && !!month && holds.has(guardKey(familyId, month));
}

/**
 * Recorded lists every bill of the month, so opening it from a dialog's link counts
 * as having looked for every held family of that month at once. Returns a new Map;
 * other months stay held.
 */
export function releaseMonth(holds: FamilyPaymentHolds, month: string): Map<string, string> {
  const next = new Map<string, string>();
  for (const [key, name] of holds) if (monthOfKey(key) !== month) next.set(key, name);
  return next;
}

/** Finance > Recorded for that month, where the admin checks before sending again. */
export const recordedHref = (month: string): string =>
  `/admin?tab=finance&sub=recorded&month=${encodeURIComponent(month)}`;

/**
 * What one press came to, in words a person acts on:
 * - recorded: the function answered yes;
 * - refused: it answered that nothing was recorded (safe to correct and send again);
 * - already: it answered that this payment was ALREADY recorded and nothing more was
 *   (the money is in the books: sending again would be a second payment);
 * - unknown: no answer, or an answer that does not say: it may have been recorded.
 */
export type FamilyPaymentOutcome = "recorded" | "refused" | "already" | "unknown";

/** The answer an error carried: its HTTP status when there was one, and the function's sentence. */
export interface FamilyPaymentErrorAnswer {
  status?: number | null;
  message?: string | null;
}

const ALREADY_RE = /already (been )?(recorded|submitted)/i;
const NOTHING_RE = /Nothing (more )?was recorded/;

/**
 * The one mapping from an error answer to an outcome, for both dialogs.
 *
 * smart-family-payment writes in ONE database call (record_family_payment) and
 * answers every error it catches with 400; its rate limit answers 429 before
 * anything is read. So:
 * 1. "already recorded" / "already submitted" in the sentence (record_family_payment's
 *    FP409, "This payment was already recorded. Nothing more was recorded") -> already;
 * 2. any other 4xx answer -> refused, except 408 (a timeout said by whatever stands
 *    between: the function may still have run) -> unknown;
 * 3. no status but the function's own "Nothing was recorded" sentence -> refused;
 * 4. anything else (no answer, a 5xx, a gateway timeout) -> unknown.
 */
export function readFamilyPaymentError(answer: FamilyPaymentErrorAnswer): Exclude<FamilyPaymentOutcome, "recorded"> {
  const message = typeof answer?.message === "string" ? answer.message : "";
  const status = typeof answer?.status === "number" && Number.isFinite(answer.status) ? answer.status : null;
  if (ALREADY_RE.test(message)) return "already";
  if (status === 408) return "unknown";
  if (status !== null && status >= 400 && status < 500) return "refused";
  if (status === null && NOTHING_RE.test(message)) return "refused";
  return "unknown";
}

/** The HTTP status supabase-js keeps on a function error (`error.context.status`), or null. */
export function statusOfFunctionError(error: unknown): number | null {
  const status = Number((error as { context?: { status?: unknown } } | null)?.context?.status);
  return Number.isFinite(status) && status > 0 ? status : null;
}

/** After which outcomes the family and month is held until Recorded is checked. */
export const holdsAfter = (outcome: FamilyPaymentOutcome): boolean => outcome === "unknown" || outcome === "already";

/** The words both dialogs show for an outcome (the lead line; the function's own sentence goes under it). */
export const FAMILY_PAYMENT_OUTCOME = {
  recorded: "Recorded.",
  refused: "Not recorded.",
  already: "Already recorded: nothing more was recorded.",
  unknown: "No answer: it may have been recorded. Check Recorded payments before sending again.",
} as const satisfies Record<FamilyPaymentOutcome, string>;

/** The sentences around a hold. `month` is in words ("November 2026"). */
export const FAMILY_PAYMENT_HOLD = {
  /** On the held family, in either dialog. */
  held: (month: string) =>
    `An earlier payment for this family for ${month} got no clear answer: it may have been recorded.`,
  heldHow: (month: string) =>
    `It cannot be sent again from here until you have checked Recorded payments for ${month}. If it is there, do not enter it again.`,
  link: (month: string) => `Check Recorded payments for ${month}`,
  /** Why Record is off in Record a family payment. */
  recordOff: (family: string, month: string) =>
    `Record is off: ${family} has a payment for ${month} that got no clear answer, so it may already be recorded. Check Recorded payments for ${month} first.`,
  /** The button's own words while it is off. */
  recordOffButton: "Record is off until Recorded is checked",
  /** The toasts (warn, never red: it may have been recorded). */
  toastUnknown: (month: string) =>
    `No answer: the payment may have been recorded. Check Recorded payments for ${month} before sending it again.`,
  toastAlready: (month: string) =>
    `Already recorded: nothing more was recorded. Check Recorded payments for ${month}.`,
} as const;
