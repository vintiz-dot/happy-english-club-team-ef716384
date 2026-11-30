/**
 * The family payment "look first" guard, and the one reading of smart-family-payment's
 * error answers (Project Aurelia C3, R6 Major 2 and QA-ENGINEERING-3). Both family
 * payment dialogs use it: Record a family payment (SmartFamilyPaymentModal) and Batch
 * Payment (BatchFamilyPaymentModal). C2 built the guard inside Batch Payment only.
 *
 * Why: smart-family-payment takes no retry key, so a press that got no answer may
 * have been recorded, and a second press is a NEW payment: the family would be
 * credited twice. So a family and month whose last press got no clear answer is
 * HELD: neither dialog sends it again until the admin has opened Finance > Recorded
 * for that month from a dialog's link. The hold is kept in sessionStorage (family
 * id and month only: no name), so closing a dialog, opening the other one or
 * leaving Finance does not lift it; storage refused = this visit only.
 *
 * Pure: imports nothing, storage is passed in, every update returns a new Set, so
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

/** The held family-and-month keys. */
export type FamilyPaymentHolds = ReadonlySet<string>;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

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

/**
 * The holds kept for this tab. Anything unreadable reads as none. A value is read
 * as held when it is `true` or a non-empty string: C2 stored the family's name there,
 * and a hold it set must still hold.
 */
export function readGuard(storage: GuardStorage | null | undefined): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(FAMILY_PAYMENT_GUARD_STORE);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return new Set(
        Object.entries(parsed as Record<string, unknown>)
          .filter(([key, v]) => key.lastIndexOf(":") > 0 && MONTH_RE.test(monthOfKey(key)) && (v === true || (typeof v === "string" && v !== "")))
          .map(([key]) => key),
      );
    }
  } catch {
    // storage refused or unreadable: this visit only
  }
  return new Set();
}

/** Keep the holds for this tab (`{ key: true }`, no names); none left = the key is removed. Never throws. */
export function writeGuard(storage: GuardStorage | null | undefined, holds: FamilyPaymentHolds): void {
  if (!storage) return;
  try {
    if (holds.size === 0) storage.removeItem(FAMILY_PAYMENT_GUARD_STORE);
    else storage.setItem(FAMILY_PAYMENT_GUARD_STORE, JSON.stringify(Object.fromEntries([...holds].map((k) => [k, true]))));
  } catch {
    // storage refused: this visit only
  }
}

/** Hold a family and month after a press with no clear answer. Returns a new Set. */
export function holdFamily(holds: FamilyPaymentHolds, familyId: string, month: string): Set<string> {
  const next = new Set(holds);
  if (familyId && MONTH_RE.test(month)) next.add(guardKey(familyId, month));
  return next;
}

/** Whether this family and month waits for Recorded to be checked. */
export function isHeld(holds: FamilyPaymentHolds, familyId: string, month: string): boolean {
  return !!familyId && !!month && holds.has(guardKey(familyId, month));
}

/**
 * Recorded lists every bill of the month, so opening it from a dialog's link counts
 * as having looked for every held family of that month at once. Returns a new Set;
 * other months stay held.
 */
export function releaseMonth(holds: FamilyPaymentHolds, month: string): Set<string> {
  return new Set([...holds].filter((key) => monthOfKey(key) !== month));
}

/** Finance > Recorded for that month, where the admin checks before sending again. */
export const recordedHref = (month: string): string =>
  `/admin?tab=finance&sub=recorded&month=${encodeURIComponent(month)}`;

/**
 * What one press came to, in words a person acts on:
 * - recorded: the function answered yes;
 * - refused: it answered with a refusal that provably wrote nothing (safe to correct and send again);
 * - already: it answered that this payment was ALREADY recorded and nothing more was
 *   (the money is in the books: sending again would be a second payment);
 * - unknown: no answer, or an answer that does not prove nothing was written: it may have been recorded.
 */
export type FamilyPaymentOutcome = "recorded" | "refused" | "already" | "unknown";

/** The answer an error carried: its HTTP status when there was one, and the function's sentence. */
export interface FamilyPaymentErrorAnswer {
  status?: number | null;
  message?: string | null;
}

const ALREADY_RE = /already (been )?(recorded|submitted)/i;

/**
 * The refusals smart-family-payment and record_family_payment write themselves, each
 * of which provably wrote nothing (read from supabase/functions/smart-family-payment
 * /index.ts and supabase/migrations/20261121130000_record_family_payment.sql):
 * - the function's own, all thrown BEFORE its one database call (sign-in, the request,
 *   the family, the leftover rules, a zod validation answer);
 * - record_family_payment's RAISE sentences: an exception raised inside the database
 *   function rolls its whole transaction back.
 * The function answers ALL of these with 400, and it ALSO answers 400 when its call to
 * the database failed in transport (a dropped connection after the payment committed):
 * that answer is the transport's message with " Nothing was recorded." appended, which
 * is NOT proof (QA-ENGINEERING-3). So a 400 is a refusal only when its sentence is one of
 * these; any other 400 may have been recorded.
 */
const KNOWN_REFUSALS: RegExp[] = [
  // smart-family-payment, before the database call
  /^No authorization header$/,
  /^Unauthorized(: Admin access required)?$/,
  /^Family not found$/,
  /^No active students found in family$/,
  /^Voluntary contributions have been removed\./,
  /^Money paid beyond what the bills owe now shows as credit on the next bill; it is no longer kept as unapplied cash\./,
  /is more than the family owes for \d{4}-\d{2}, and the screen did not say where it goes\. Nothing was recorded/,
  /^The balance of \d+ of the family's \d+ children for \d{4}-\d{2} could not be worked out/,
  /^\s*\[\s*\{\s*"code"\s*:/, // a zod validation answer (the request was refused as malformed)
  // record_family_payment's RAISE EXCEPTION sentences (rolled back)
  /^Only an admin can record a family payment\. Nothing was recorded\./,
  /^The payment key, the first student and the receipt date are required\. Nothing was recorded\./,
  /^The month must be YYYY-MM\. Nothing was recorded\./,
  /^The amount must be a whole number of dong from 1 to 500,000,000\. Nothing was recorded\./,
  /^The method is required \(at most 50 characters\)\. Nothing was recorded\./,
  /^Unknown family payment kind .*\. Nothing was recorded\./,
  /^A family payment needs at least one child to put it on\. Nothing was recorded\./,
  /^Every child's share must be a whole number of dong above 0\. Nothing was recorded\./,
  /^A child appears twice in the split\. Nothing was recorded\./,
  /^The children's shares add up to .*, not the payment of .*\. Nothing was recorded\./,
  /^A child in this payment has no \S+ bill to put it on\. Nothing was recorded/,
  /^A child's ledger accounts could not be read\. Nothing was recorded\./,
];

/** Whether a sentence is one of the refusals that provably wrote nothing. */
export function isKnownRefusal(message: string): boolean {
  const m = message.trim();
  return m !== "" && KNOWN_REFUSALS.some((re) => re.test(m));
}

/**
 * The one mapping from an error answer to an outcome, for both dialogs.
 * 1. "already recorded" / "already submitted" in the sentence (record_family_payment's
 *    FP409, "This payment was already recorded. Nothing more was recorded") -> already;
 * 2. a 4xx other than 400 and 408 -> refused: none of them reaches the database call
 *    (429 is the function's rate limit, answered before anything is read; 401 / 403 /
 *    404 / 413 are refused before the function runs);
 * 3. a 400, or no status, whose sentence is one of KNOWN_REFUSALS -> refused;
 * 4. anything else -> unknown: no answer, a 5xx, a gateway timeout, a 408, and a 400
 *    with any other sentence (the function's transport failure after the payment may
 *    have committed reads "<message> Nothing was recorded." and is NOT proof).
 */
export function readFamilyPaymentError(answer: FamilyPaymentErrorAnswer): Exclude<FamilyPaymentOutcome, "recorded"> {
  const message = typeof answer?.message === "string" ? answer.message : "";
  const status = typeof answer?.status === "number" && Number.isFinite(answer.status) ? answer.status : null;
  if (ALREADY_RE.test(message)) return "already";
  if (status !== null && status >= 400 && status < 500 && status !== 400 && status !== 408) return "refused";
  if ((status === 400 || status === null) && isKnownRefusal(message)) return "refused";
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
