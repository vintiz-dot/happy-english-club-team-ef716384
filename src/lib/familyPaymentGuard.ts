/**
 * The family payment "look first" guard, and the one reading of smart-family-payment's
 * error answers (Project Aurelia C3, R6 Major 2 and QA-ENGINEERING-3). Both family
 * payment dialogs use it: Record a family payment (SmartFamilyPaymentModal) and Batch
 * Payment (BatchFamilyPaymentModal). C2 built the guard inside Batch Payment only.
 *
 * Why: a press that got no answer may have been recorded, and a second press is a
 * NEW payment: the family would be credited twice. So a family and month whose last
 * press got no clear answer is HELD: neither dialog sends a new payment for it until
 * the admin has opened Finance > Recorded for that month from a dialog's link. The
 * hold is kept in sessionStorage (family id and month only: no name), so closing a
 * dialog, opening the other one or leaving Finance does not lift it; storage refused
 * = this visit only.
 *
 * The retry key (KNOWN_ISSUES A35, 30 Nov 2026). Every payment now goes with a key
 * made for it (newRetryKey), which smart-family-payment records as the payment's id:
 * the same key sent again is answered with what was recorded the first time, never
 * recorded twice. While a dialog is still open after a press with no answer, it keeps
 * what it sent and offers Retry: it first asks the function whether it records a key
 * once (retryKeyLookup, which a deploy from before the key refuses as malformed and
 * records nothing for), and only then sends the SAME payment with the SAME key. The
 * hold is lifted only when that is answered recorded (or recorded-then-deleted); any
 * other answer, and a function that does not confirm the key, keep it. The key and
 * what was sent stay in the dialog's memory only (a memo may hold a name).
 *
 * Pure: imports nothing, storage is passed in, every update returns a new Set, so
 * scripts/pgtest/family-payment-guard.test.mjs drives the real file. Nothing here
 * decides what is sent or how much: a held family only turns a Record button off.
 *
 * C5 (R8-FINANCE Majors 1 and 2): a payment kept in flight belongs to the admin who sent
 * it, is offered Send again only for 30 minutes, is dropped after 3 days and is forgotten
 * only by its own key or by "I have checked"; and one Batch Payment run at a time per tab,
 * stopped before the next family when its dialog goes (runInOrder, startBatchRun).
 *
 * C6 (R9-FINANCE): signing out forgets NOTHING here (the lead's f4bad720: forgetting let the
 * same admin, signed in again, send the same money twice). Every entry kept in this browser is
 * shown to whoever opens a family dialog and holds Record for its family and month: the sender's
 * own with Send again while young, another admin's ("sent by another admin at 14:52") and an
 * ownerless one never with Send again. A Batch Payment run whose results were not seen (closed,
 * Back, a closed tab) is kept too, family by family (keepBatchRun), and listed the next time a
 * family dialog opens. A "not recorded" answer older than any send can live (10 minutes) may be
 * forgotten by its sender, so a corrected amount can be recorded (mayForgetInFlight).
 *
 * C7 (R10-FINANCE): a run's family keeps the key of the payment the run sent (KeptRunFamily.key), so a payment
 * cut mid-run is listed once, with the server's answer, and that answer reaches the run's line too
 * (answerRunFamilyByKey); every resend after a 429 wait records itself (touchInFlight), so the 10 minutes run
 * from the last send that really went; a function's sentence is shown with its months in words (monthsInWords).
 *
 * C8 (R11-FINANCE, two ways one family's payment could be recorded twice across two tabs): while a Batch run is
 * still going (runGoingNow), every family it has not answered yet holds Record, "queued" included (runFamilyHolds
 * changed on purpose), and the run checks again before EACH family it sends (keptMeanwhile), stopping when its own
 * page was paused past the point other tabs stop counting it as live (runHeartbeatLapsed). And no resend (the
 * panel's Send again, either dialog's Retry) goes once its key was forgotten in another tab (forgottenSinceSent).
 *
 * C9 (R12-FINANCE Minors 4, 5 and 6): a run heartbeat dated more than 2 minutes ahead of now is not trusted
 * (runBeatAhead): the run is no longer live, so a person can clear it once they have checked, and every family it has
 * not answered still holds until then ("unsure"); a run whose own record was cleared meanwhile stops (runRecordGone); a
 * Retry's key lookup asked to wait is a wait (afterLookupAnswer); a payment forgotten in another tab says so once.
 * Batch's per-family balance check (Minor 7) is familyBalanceSince in familyBalanceRead.ts.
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

/**
 * Where payments still in flight are kept (C4 lead, R7-FINANCE Major 3): localStorage, so a payment sent from a tab
 * that was then CLOSED (not only reloaded) is still found and looked up by its key when a family dialog next opens,
 * in any tab of this browser. What is kept is ids, the month, the amount, the method, the date, the key and the
 * admin who sent it (C5): no name and no memo. Signing out forgets nothing (f4bad720); another admin's entry is
 * shown without Send again (C6). Falls back to this tab's sessionStorage where localStorage is refused. The holds stay per tab
 * (sessionGuardStorage), as C3 decided.
 */
export function inFlightStorage(): GuardStorage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    // refused: fall back to this tab
  }
  return sessionGuardStorage();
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

/**
 * One family and month, settled by a retry with its key (A35: the function answered
 * that the payment is recorded once, or was recorded and then deleted). Returns a new
 * Set; every other family and month stays held.
 */
export function releaseFamily(holds: FamilyPaymentHolds, familyId: string, month: string): Set<string> {
  const next = new Set(holds);
  next.delete(guardKey(familyId, month));
  return next;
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
 * The function answers ALL of these with 400. Before the retry key (A35) it ALSO answered
 * 400 when its call to the database failed in transport (a dropped connection after the
 * payment committed): the transport's message with " Nothing was recorded." appended,
 * which is NOT proof (QA-ENGINEERING-3). It now answers that 503 `unknown`, but a deploy
 * from before may still be live, so a 400 is a refusal only when its sentence is one of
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
  // C5 (R8-FINANCE Minor 8): a child whose balance the function could not read (calculate-tuition
  // answered an error, or no figure) is refused before anything is written, never put at 0.
  /^The balance of \d+ of the family's \d+ children for \d{4}-\d{2} could not be read\. Nothing was recorded\./,
  // C6 (R9-FINANCE Minor 8): calculate-tuition only asked the function to wait (its rate limit). The
  // function answers it 429 with retryAfter, before anything is written; listed here too, so the
  // sentence reads as a refusal even where the status was lost.
  /^The balance of \d+ of the family's \d+ children for \d{4}-\d{2} is still being calculated\. Nothing was recorded; try again in a minute\./,
  /^The family's bills for \d{4}-\d{2} could not be read\. Nothing was recorded\./,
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
  /^Another payment for this family went in at the same moment, so what each child owes has changed\. Nothing was recorded/,
];

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * A function's sentence as it is SHOWN: each YYYY-MM month in words ("for 2026-11" -> "for November 2026"),
 * never in the system's form (C7, R10-FINANCE Minor 7). Display only: every reading of the sentence
 * (readFamilyPaymentError, KNOWN_REFUSALS) is made on the sentence as the function sent it. A full date
 * (YYYY-MM-DD) is left as it is.
 */
export function monthsInWords(text: string | null | undefined): string {
  return String(text ?? "").replace(/\b(\d{4})-(0[1-9]|1[0-2])\b(?!-\d)/g, (_m, y: string, m: string) => `${MONTH_NAMES[Number(m) - 1]} ${y}`);
}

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

/**
 * A refusal that only asked to wait (429: the function's own limit, or calculate-tuition's that it
 * passes on, C6): nothing was recorded, and the same payment can go again after the wait. The
 * dialogs say it in amber ("Not recorded yet"), never as a fault.
 */
export const isWaitAnswer = (status: number | null | undefined): boolean => status === 429;

/** The words both dialogs show for an outcome (the lead line; the function's own sentence goes under it). */
export const FAMILY_PAYMENT_OUTCOME = {
  recorded: "Recorded.",
  refused: "Not recorded.",
  already: "Already recorded: nothing more was recorded.",
  unknown: "No answer: it may have been recorded. Check Recorded payments before sending again.",
} as const satisfies Record<FamilyPaymentOutcome, string>;

/** The lead line for a refusal that only asked to wait (isWaitAnswer): amber, not red. */
export const FAMILY_PAYMENT_WAIT = "Not recorded yet: the server asked to wait.";
/** Vietnamese draft of FAMILY_PAYMENT_WAIT, for review. */
export const FAMILY_PAYMENT_WAIT_VI = "Chưa được ghi: máy chủ yêu cầu chờ.";

/**
 * Under FAMILY_PAYMENT_WAIT, in place of the limiter's own "Rate limit exceeded. Please try again later." (C9,
 * R12-FINANCE Minor 1: the raw sentence was shown under each family). Front-desk words; true of every 429.
 */
export const FAMILY_PAYMENT_WAIT_WHY = "Too many payments in a minute: nothing was recorded for it.";
/** Vietnamese draft of FAMILY_PAYMENT_WAIT_WHY, for review. */
export const FAMILY_PAYMENT_WAIT_WHY_VI = "Quá nhiều khoản trong một phút: chưa có gì được ghi cho khoản này.";

/**
 * The sentence shown under a wait (C9, R12-FINANCE Minor 1): the function's limiter's own sentence (or none) becomes
 * FAMILY_PAYMENT_WAIT_WHY; any other sentence (calculate-tuition's "still being calculated", passed on) is the
 * function's own, its months in words. Display only: the outcome was read from the status (isWaitAnswer).
 */
export function waitSentence(message: string | null | undefined): string {
  const m = String(message ?? "").trim();
  return m === "" || /^(Rate limit exceeded|Too many requests right now)\b/i.test(m) ? FAMILY_PAYMENT_WAIT_WHY : monthsInWords(m);
}

/**
 * C10 (R13-FINANCE Minor 5): whether a wait's sentence is the payment limit's own (or none), as against another reason
 * passed on (calculate-tuition's "still being calculated"). Batch's waiting block words its reason from this, and a
 * waiting row says the function's sentence only when it says something the block does not. Display only.
 */
export const isLimitWait = (message: string | null | undefined): boolean => waitSentence(message) === FAMILY_PAYMENT_WAIT_WHY;

/**
 * When a wait ends, said beside Record a family payment's amber "Not recorded yet" (C10, R13-FINANCE Minor 5: it gave no
 * time, and Record was live at once, so a second press got the same answer). The server's own time (retryAfter) counts
 * down; Record waits for it. The countdown is drawn aria-hidden; `started` and `ended` are said once.
 */
export const FAMILY_PAYMENT_WAIT_WHEN = {
  recordIn: (seconds: number) => `You can record it again in ${seconds} s.`,
  recordNow: "You can record it again now.",
  started: "Record waits until the server's wait is over.",
  ended: "The wait is over: you can record it again now.",
  /** C11 (R14-FINANCE Minor 5): the Record button while it waits; no figure on a button that cannot be pressed (the box counts the seconds). */
  button: "Record waits",
} as const;
/** Vietnamese drafts of FAMILY_PAYMENT_WAIT_WHEN, for review. */
export const FAMILY_PAYMENT_WAIT_WHEN_VI = {
  recordIn: (seconds: number) => `Có thể ghi lại sau ${seconds} giây.`,
  recordNow: "Có thể ghi lại ngay bây giờ.",
  started: "Nút Ghi chờ đến khi hết thời gian chờ của máy chủ.",
  ended: "Hết thời gian chờ: có thể ghi lại ngay bây giờ.",
  button: "Nút Ghi đang chờ",
} as const;

/**
 * The lead of a no-answer line whose next line already says what to do (C9, R12-FINANCE Minor 5): the outcome only,
 * without FAMILY_PAYMENT_OUTCOME.unknown's "Check Recorded payments before sending again", which the Recorded link
 * under it says.
 */
export const FAMILY_PAYMENT_UNKNOWN_LEAD = "No answer: it may have been recorded.";
/** Vietnamese draft of FAMILY_PAYMENT_UNKNOWN_LEAD, for review. */
export const FAMILY_PAYMENT_UNKNOWN_LEAD_VI = "Không có câu trả lời: có thể đã được ghi.";

/** The sentences around a hold. `month` is in words ("November 2026"). */
export const FAMILY_PAYMENT_HOLD = {
  /** On the held family, in either dialog. */
  held: (month: string) =>
    `An earlier payment for this family for ${month} got no clear answer: it may have been recorded.`,
  heldHow: (month: string) =>
    `It cannot be sent again from here until you have checked Recorded payments for ${month}. If it is there, do not enter it again.`,
  link: (month: string) => `Check Recorded payments for ${month}`,
  /**
   * Why Record is off in Record a family payment. C11 (R14-FINANCE Major 1): a family is also held when its balance fell
   * just before Record sent (nothing was sent), so the words are true of both causes.
   */
  recordOff: (family: string, month: string) =>
    `Record is off: ${family} has a payment for ${month} that may already be recorded. Check Recorded payments for ${month} first.`,
  /**
   * The button's own words while it is off because of THIS TAB's hold (an earlier press got no clear
   * answer): true, because the dialog's Recorded link lifts that hold. A family held by a payment
   * listed at the top (in flight, or from a run whose results were not seen) says recordOffListed.
   */
  recordOffButton: "Record is off until Recorded is checked",
  /** The button's own words while a payment listed at the top of the dialog holds the family (C6, R9 Minor 1). */
  recordOffListed: "Record is off: a payment for this family is listed above",
  /** The toasts (warn, never red: it may have been recorded). */
  toastUnknown: (month: string) =>
    `No answer: the payment may have been recorded. Check Recorded payments for ${month} before sending it again.`,
  toastAlready: (month: string) =>
    `Already recorded: nothing more was recorded. Check Recorded payments for ${month}.`,
  /** On the held family when the dialog still has what it sent (A35): Retry is offered. No "key": admin words (C4, R7 Minor 3). */
  retryHow: (month: string) =>
    `Retry sends the same payment again, and the server records it at most once. Or check Recorded payments for ${month} first.`,
} as const;

// ---------------------------------------------------------------- the retry key (A35)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A new key for one payment: smart-family-payment records it as the payment's id, so
 * the same key sent again is never a second payment. Made once per press of Record and
 * kept, with what was sent, for that payment's Retry.
 */
export function newRetryKey(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  // No randomUUID (an insecure context): a version 4 uuid from getRandomValues.
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The request that asks whether a key was recorded. It carries no family, amount or
 * month on purpose: a deploy from before the key refuses it as malformed and records
 * nothing, so it is safe to send to whatever function is deployed.
 */
export const retryKeyLookup = (key: string) => ({ lookup: true as const, idempotencyKey: key });

/** Whether an answer's body says the function records this key once (`keyed` and the same `retryKey`). */
export function confirmsRetryKey(body: unknown, key: string): boolean {
  const b = body as { keyed?: unknown; retryKey?: unknown } | null | undefined;
  return !!b && b.keyed === true && typeof b.retryKey === "string" && UUID_RE.test(key)
    && b.retryKey.toLowerCase() === key.toLowerCase();
}

/**
 * After the lookup: send the same payment again ("send"), or not ("not-confirmed": no
 * answer, or a function that does not say it records the key once - an older deploy -
 * so the hold stays). "deleted": the payment went in under this key and was deleted since.
 */
export function afterLookup(body: unknown, key: string): "send" | "deleted" | "not-confirmed" {
  if (!confirmsRetryKey(body, key)) return "not-confirmed";
  return (body as { deleted?: unknown }).deleted === true ? "deleted" : "send";
}

/**
 * afterLookup, with the HTTP status the lookup was answered with (C9, R12-FINANCE Minor 4). A lookup the function
 * answered 429 (its own 10-a-minute limit, answered before anything is read) after every paced wait was used is
 * "wait": nothing is sent, and the words say to wait (amber), never "could not be confirmed", which is the words of a
 * function that does not key payments. A body that confirms the key decides as afterLookup does, whatever the status.
 */
export function afterLookupAnswer(body: unknown, key: string, status: number | null | undefined): "send" | "deleted" | "not-confirmed" | "wait" {
  const step = afterLookup(body, key);
  return step === "not-confirmed" && isWaitAnswer(status) ? "wait" : step;
}

/**
 * After the same payment was sent again with its key: "recorded" (the function
 * recorded it under this key now, or answered that it already was: the hold is
 * lifted), "deleted" (recorded under this key and deleted since: nothing outstanding,
 * the hold is lifted, and a new press is a new payment), or "unclear" (anything else,
 * a refusal included: the first press may still be in the books, so the hold stays).
 */
export function afterResend(answer: { data?: unknown; errorBody?: unknown }, key: string): "recorded" | "deleted" | "unclear" {
  const d = answer.data as { success?: unknown; parentPaymentId?: unknown } | null | undefined;
  if (d && d.success === true && confirmsRetryKey(d, key)
    && typeof d.parentPaymentId === "string" && d.parentPaymentId.toLowerCase() === key.toLowerCase()) return "recorded";
  if (confirmsRetryKey(answer.errorBody, key) && (answer.errorBody as { deleted?: unknown }).deleted === true) return "deleted";
  return "unclear";
}

/**
 * The JSON body of a function's error answer (supabase-js keeps the Response on
 * `error.context`), or null. Read from a clone, so functionErrorMessage can still read it.
 */
export async function functionErrorBody(error: unknown): Promise<Record<string, unknown> | null> {
  const context = (error as { context?: unknown } | null)?.context as
    | { json?: () => Promise<unknown>; clone?: () => { json?: () => Promise<unknown> } }
    | undefined;
  if (!context) return null;
  try {
    const source = typeof context.clone === "function" ? context.clone() : context;
    const body = await source.json?.();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The words around Retry (A35). `month` is in words ("November 2026"). */
export const FAMILY_PAYMENT_RETRY = {
  /** The button (Record a family payment); the amount is the one that was sent. */
  button: (amount: string) => `Retry the ${amount} payment`,
  /** Batch Payment's button. */
  batchButton: (count: number) => `Retry ${count === 1 ? "the payment" : `the ${count} payments`} with no answer`,
  /** The same on a phone (C10, R13-FINANCE Minor 7: the long label broke over two lines). */
  batchButtonShort: (count: number) => (count === 1 ? "Retry it" : `Retry ${count} with no answer`),
  /** While it runs. */
  busy: "Retrying...",
  /** A repeat answered as recorded: added to the success line. */
  recordedOnce: "It was recorded once: nothing more was recorded.",
  /** The function reached does not confirm the key (an older deploy), or did not answer the lookup (C5, R8 Minor 5: one sentence true of both). */
  notConfirmed: (month: string) =>
    `Not sent: whether the server records this payment only once could not be confirmed. Check Recorded payments for ${month} before sending it again.`,
  /** Sent again with its key and still not settled. */
  stillUnclear: (month: string) =>
    `The retry did not settle it: the first payment may still be recorded. Retry again in a minute, or check Recorded payments for ${month}.`,
  /**
   * The lookup before a Retry was asked to wait, and every paced wait was used (C9, R12-FINANCE Minor 4: it read "could
   * not be confirmed"). Amber. `seconds` is the server's own time from its last answer.
   */
  // C10 (R13-FINANCE Minor 5): "Retry once the wait is over" never turned into "now"; when is said under it (retryIn / retryNow).
  lookupWait: (seconds: number) =>
    `Not sent yet: the server asked to wait ${seconds} s (it answers 10 requests a minute). Nothing was sent again.`,
  /** Under lookupWait, counting down the server's time (drawn aria-hidden; lookupWaitEnded is said once at its end). */
  retryIn: (seconds: number) => `You can retry in ${seconds} s.`,
  retryNow: "You can retry now.",
  /** Said once when that countdown starts (retryNow is said once at its end). */
  retryWaitStarted: "Retry waits until the server's wait is over.",
  /** While a Retry's lookup waits for the server's time (C9, R12 Minor 4). Drawn aria-hidden: the start and the end are said once. */
  lookupWaiting: (seconds: number) =>
    `Waiting ${seconds} s before asking the server again: it answers 10 requests a minute. Nothing has been sent again yet.`,
  lookupWaitStarted: "Waiting before asking the server again: it asked to wait. Nothing has been sent again yet.",
  lookupWaitEnded: "The wait is over: asking the server again.",
} as const;

/** Vietnamese drafts of the Retry sentences added in C9 (R12-FINANCE Minor 4), for review. */
export const FAMILY_PAYMENT_RETRY_VI = {
  lookupWait: (seconds: number) =>
    `Chưa gửi: máy chủ yêu cầu chờ ${seconds} giây (máy chủ trả lời 10 yêu cầu mỗi phút). Chưa gửi lại gì.`,
  retryIn: (seconds: number) => `Có thể thử lại sau ${seconds} giây.`,
  retryNow: "Có thể thử lại ngay bây giờ.",
  retryWaitStarted: "Nút Thử lại chờ đến khi hết thời gian chờ của máy chủ.",
  batchButtonShort: (count: number) => `Thử lại ${count} khoản`,
  lookupWaiting: (seconds: number) =>
    `Chờ ${seconds} giây rồi hỏi lại máy chủ: máy chủ trả lời 10 yêu cầu mỗi phút. Chưa gửi lại gì.`,
  lookupWaitStarted: "Đang chờ trước khi hỏi lại máy chủ: máy chủ yêu cầu chờ. Chưa gửi lại gì.",
  lookupWaitEnded: "Hết thời gian chờ: đang hỏi lại máy chủ.",
} as const;

/// ------------------------------------------- a payment in flight (C4, R7-FINANCE Major 3; C5, R8-FINANCE Major 1)
//
// Why: the hold above was written only after an answer came back. A reload, Back, a crash
// or a phone backgrounding the browser while a payment was on its way left no hold and no
// key, so the family could be sent again as a NEW payment and credited twice.
//
// Each payment is written here BEFORE it is sent, with its retry key, and forgotten only when
// ITS OWN key is resolved (recorded, refused, already recorded: by the first answer, a Retry,
// a lookup or a Send again) or when the person who sent it says "I have checked: forget this".
// Opening Recorded no longer forgets anything here (C5: it used to forget every key of the
// month, in every tab, including one another tab was still sending).
//
// Kept in localStorage (inFlightStorage: a closed tab does not lose it), with ids, the month,
// the amount, the method, the date, the key and WHO sent it: no memo and no name.
//
// C5 (R8-FINANCE Major 1): an entry belongs to the admin who sent it (`userId`). An entry is
// offered "Send again" only to that admin and only while it is young (IN_FLIGHT_SEND_AGAIN_MS,
// 30 minutes): after that a payment may have been entered another way (the Tuition page, another
// admin), which no key can tell, so it only says when it was sent and points to Recorded payments.
// An entry older than IN_FLIGHT_MAX_AGE_MS (3 days) is dropped on read. An entry written by the
// build before owners (04363938, no `userId`) is shown only in that older form: never Send again.
//
// Signing out forgets nothing (the lead's f4bad720 reversed C5's sign-out forget: it let the same
// admin, signed in again, send the same money twice). C6 (R9-FINANCE Minor 4): so at a shared desk
// another admin's entry is in this browser too. It is now SHOWN to whoever opens a family dialog
// ("sent by another admin at 14:52", no name: only what the entry holds) and holds Record for its
// family and month until its key is answered or someone says "I have checked"; never Send again.
// readInFlight still reads the signed-in admin's own (and ownerless) entries; readShownInFlight
// reads every entry a signed-in admin is shown.

/** The storage key for payments sent and not yet settled (inFlightStorage). A storage key is a contract: never rename it. */
export const FAMILY_PAYMENT_IN_FLIGHT_STORE = "hec.family-payment.in-flight";

/**
 * How long after it was sent a payment may be sent again from the panel (30 minutes). Well past
 * any request (the function's own limit is a few minutes, a 429 wait two at most), and short
 * enough that it is the same sitting at the desk: after it, the money may have been entered by
 * hand or by another admin since, which the key cannot detect.
 */
export const IN_FLIGHT_SEND_AGAIN_MS = 30 * 60 * 1000;

/** Older than this (3 days, a weekend and a day) an entry is dropped on read: Recorded is where it is checked by then. */
export const IN_FLIGHT_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/** A clock a minute ahead of the one that wrote the entry still reads it as young; more than that is not trusted. */
const CLOCK_SKEW_MS = 60 * 1000;

/**
 * The longest a send can still be on its way (10 minutes): the function's own limit (150 s) plus
 * three 2-minute waits on a 429, with room to spare (C5's own figure). After it, an answer about
 * the entry's key is final for that key: "not recorded" means the press never reached the bills,
 * and the entry may be forgotten so a corrected amount can be recorded (C6, R9-FINANCE Minor 1).
 */
export const IN_FLIGHT_SETTLED_MS = 10 * 60 * 1000;

/**
 * Where a resend's memo comes from. A typed memo is not kept (it may hold a name), so a
 * resend after the page was left goes without it; Batch Payment's default memo is made
 * from the family's name and is made again.
 */
export type InFlightMemo = "none" | "typed" | "batch-default";

/** One payment as it was sent, kept from before the send until its outcome is known. */
export interface InFlightPayment {
  /** The payment's retry key (the payments row id the function records it under). */
  key: string;
  familyId: string;
  /** The tuition month, YYYY-MM. */
  month: string;
  /** Whole dong, as sent. */
  amount: number;
  method: string;
  /** The receipt date as sent (ISO). */
  occurredAt: string;
  /** Sent only when the dialog said where money beyond the debt goes (OVERPAYMENT). */
  leftoverHandling?: "credit_next_bill";
  memo: InFlightMemo;
  /** When it was sent (ms since 1970), to say "sent at 10:42". */
  sentAt: number;
  /**
   * The signed-in admin who sent it (C5). Absent only on an entry written by the build before
   * owners (04363938): such an entry is never offered Send again.
   */
  userId?: string;
  /**
   * When the same payment (same key) was last sent again, by Send again or Retry, in any tab (C6
   * review). The 10 minutes after which "forget" is offered run from this, not from `sentAt`: a
   * Send again may still be on its way.
   */
  lastSentAt?: number;
}

/** The body a dialog sends smart-family-payment for one payment (the seven fields and the key). */
export interface FamilyPaymentBody {
  familyId: string;
  amount: number;
  method: string;
  occurredAt: string;
  memo?: string;
  month: string;
  leftoverHandling?: string;
  idempotencyKey: string;
}

const isEntry = (v: unknown): v is InFlightPayment => {
  const e = v as Partial<InFlightPayment> | null;
  return !!e && typeof e === "object"
    && typeof e.key === "string" && UUID_RE.test(e.key)
    && typeof e.familyId === "string" && e.familyId !== "" && !e.familyId.includes(":")
    && typeof e.month === "string" && MONTH_RE.test(e.month)
    && typeof e.amount === "number" && Number.isInteger(e.amount) && e.amount > 0
    && typeof e.method === "string" && e.method.trim() !== "" && e.method.length <= 50
    && typeof e.occurredAt === "string" && e.occurredAt !== ""
    && (e.leftoverHandling === undefined || e.leftoverHandling === "credit_next_bill")
    && (e.memo === "none" || e.memo === "typed" || e.memo === "batch-default")
    && typeof e.sentAt === "number" && Number.isFinite(e.sentAt)
    && (e.userId === undefined || (typeof e.userId === "string" && e.userId !== "" && e.userId.length <= 100))
    && (e.lastSentAt === undefined || (typeof e.lastSentAt === "number" && Number.isFinite(e.lastSentAt)));
};

/** The last time this payment was sent: its first send, or a later Send again / Retry with the same key (C6 review). */
export const lastSendOf = (entry: InFlightPayment): number => Math.max(entry.sentAt, entry.lastSentAt ?? entry.sentAt);

/** Older than IN_FLIGHT_MAX_AGE_MS at `now`: dropped on read and on the next write. */
export const isExpiredInFlight = (entry: InFlightPayment, now: number): boolean => now - entry.sentAt > IN_FLIGHT_MAX_AGE_MS;

/**
 * Whether Send again may be offered for an entry at `now`: it has an owner (it was written by
 * this build) and was sent less than IN_FLIGHT_SEND_AGAIN_MS ago. Otherwise it is "aged": it
 * says when it was sent and points to Recorded payments, and offers no Send again.
 */
export function isYoungInFlight(entry: InFlightPayment, now: number): boolean {
  const age = now - entry.sentAt;
  return typeof entry.userId === "string" && age >= -CLOCK_SKEW_MS && age <= IN_FLIGHT_SEND_AGAIN_MS;
}

/** Every well-formed entry kept in this browser, whoever sent it and however old. Anything unreadable reads as none. */
export function readAllInFlight(storage: GuardStorage | null | undefined): InFlightPayment[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(FAMILY_PAYMENT_IN_FLIGHT_STORE);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) return parsed.filter(isEntry).map((e) => ({ ...e }));
  } catch {
    // storage refused or unreadable: this visit only
  }
  return [];
}

/**
 * The entries the signed-in admin `userId` may see at `now` (C5): their own, and any written
 * before owners existed (shown only in the aged form), none older than IN_FLIGHT_MAX_AGE_MS.
 * No one signed in: none. Another admin's entries are never read.
 */
export function readInFlight(storage: GuardStorage | null | undefined, userId: string | null | undefined, now: number): InFlightPayment[] {
  if (!userId) return [];
  return readAllInFlight(storage).filter((e) => (e.userId === undefined || e.userId === userId) && !isExpiredInFlight(e, now));
}

/**
 * Every entry a signed-in admin is SHOWN at `now` (C6, R9-FINANCE Minor 4): their own, ownerless
 * ones and another admin's, none older than IN_FLIGHT_MAX_AGE_MS. Each holds Record for its family
 * and month; only the sender's own young entry is offered Send again. No one signed in: none.
 */
export function readShownInFlight(storage: GuardStorage | null | undefined, userId: string | null | undefined, now: number): InFlightPayment[] {
  if (!userId) return [];
  return readAllInFlight(storage).filter((e) => !isExpiredInFlight(e, now));
}

/** Whose an entry is, to the admin `userId`: their own, another admin's, or written before owners. */
export type InFlightOwner = "mine" | "other" | "ownerless";
export function whoseInFlight(entry: InFlightPayment, userId: string | null | undefined): InFlightOwner {
  if (entry.userId === undefined) return "ownerless";
  return !!userId && entry.userId === userId ? "mine" : "other";
}

/**
 * Whether the admin `userId` may forget an entry at `now` ("I have checked: forget this", or "It was
 * not recorded: forget it"), given what its lookup said (C6, R9-FINANCE Minor 1):
 * - never while it is being asked about or sent again, or once settled (it is gone then anyway);
 * - never before IN_FLIGHT_SETTLED_MS (10 minutes): it may still be on its way in another tab;
 * - the sender's own YOUNG entry (it still has Send again): only when the server said "not recorded"
 *   under its key, which after 10 minutes is final for that key, so a corrected amount can go;
 * - an aged entry, another admin's and an ownerless one: yes (the person has looked at Recorded).
 */
export function mayForgetInFlight(
  entry: InFlightPayment,
  lookup: PendingLookup | "asking" | "sending",
  userId: string | null | undefined,
  now: number,
): boolean {
  if (lookup === "asking" || lookup === "sending" || lookup === "recorded" || lookup === "deleted") return false;
  // From the LAST send of this key (a Send again or Retry in any tab restarts it; C6 review).
  if (!(now - lastSendOf(entry) >= IN_FLIGHT_SETTLED_MS)) return false;
  if (whoseInFlight(entry, userId) === "mine" && isYoungInFlight(entry, now)) return lookup === "not-recorded";
  return true;
}

/** Keep the list; none left = the key is removed. Never throws. */
export function writeInFlight(storage: GuardStorage | null | undefined, list: readonly InFlightPayment[]): void {
  if (!storage) return;
  try {
    if (list.length === 0) storage.removeItem(FAMILY_PAYMENT_IN_FLIGHT_STORE);
    else storage.setItem(FAMILY_PAYMENT_IN_FLIGHT_STORE, JSON.stringify(list.map((e) => ({
      key: e.key, familyId: e.familyId, month: e.month, amount: e.amount, method: e.method,
      occurredAt: e.occurredAt, ...(e.leftoverHandling ? { leftoverHandling: e.leftoverHandling } : {}),
      memo: e.memo, sentAt: e.sentAt, ...(e.userId ? { userId: e.userId } : {}),
      ...(typeof e.lastSentAt === "number" ? { lastSentAt: e.lastSentAt } : {}),
    }))));
  } catch {
    // storage refused: this visit only
  }
}

/** Write `list` without the entries expired at `now` (every write tidies; another admin's live entries are kept). */
function writeKept(storage: GuardStorage | null | undefined, list: readonly InFlightPayment[], now: number): void {
  writeInFlight(storage, list.filter((e) => !isExpiredInFlight(e, now)));
}

/**
 * The entry for a body about to be sent, or null when the body cannot be kept (no key, no
 * family, a month or amount the function would refuse anyway, or no one signed in to own it).
 * Nothing of the memo is kept.
 */
export function inFlightEntry(body: FamilyPaymentBody, memo: InFlightMemo, sentAt: number, userId: string | null | undefined): InFlightPayment | null {
  if (typeof userId !== "string" || userId === "") return null;
  const entry = {
    key: String(body?.idempotencyKey ?? "").toLowerCase(),
    familyId: String(body?.familyId ?? ""),
    month: String(body?.month ?? ""),
    amount: Number(body?.amount),
    method: String(body?.method ?? ""),
    occurredAt: String(body?.occurredAt ?? ""),
    ...(body?.leftoverHandling === "credit_next_bill" ? { leftoverHandling: "credit_next_bill" as const } : {}),
    memo,
    sentAt,
    userId,
  };
  return isEntry(entry) ? entry : null;
}

/** Add (or replace, by key) one entry. Returns a new list. */
export function markInFlight(list: readonly InFlightPayment[], entry: InFlightPayment): InFlightPayment[] {
  return [...list.filter((e) => e.key !== entry.key), entry];
}

/** Drop one entry by its key. Returns a new list. */
export function clearInFlight(list: readonly InFlightPayment[], key: string): InFlightPayment[] {
  const k = key.toLowerCase();
  return list.filter((e) => e.key !== k);
}

/** The entries for one family and month (normally one). */
export function inFlightFor(list: readonly InFlightPayment[], familyId: string, month: string): InFlightPayment[] {
  return list.filter((e) => e.familyId === familyId && e.month === month);
}

/**
 * The families of `familyIds` with an entry kept for `month` (C5, R8 Major 2): Record a family
 * payment and Batch Payment read the store again just before they send, so an entry written by
 * another tab since the dialog opened still holds its family.
 */
export function familiesWithKeptPayments(list: readonly InFlightPayment[], familyIds: readonly string[], month: string): string[] {
  const kept = new Set(list.filter((e) => e.month === month).map((e) => e.familyId));
  return familyIds.filter((id) => kept.has(id));
}

/**
 * Write the payment into this browser's storage BEFORE it is sent, owned by `userId`. Returns
 * the entry kept, or null when storage is refused or the body cannot be kept (the send goes on;
 * the after-answer hold still applies).
 */
export function rememberInFlight(
  storage: GuardStorage | null | undefined,
  body: FamilyPaymentBody,
  memo: InFlightMemo,
  sentAt: number,
  userId: string | null | undefined,
): InFlightPayment | null {
  const entry = inFlightEntry(body, memo, sentAt, userId);
  if (!entry || !storage) return null;
  writeKept(storage, markInFlight(readAllInFlight(storage), entry), sentAt);
  return entry;
}

/**
 * Forget ONE payment by its own key: its outcome is known (a definite answer, or settled later),
 * or the person who sent it said "I have checked: forget this". Never another key. Never throws.
 */
export function forgetInFlight(storage: GuardStorage | null | undefined, key: string, now: number = Date.now()): void {
  if (!storage || !key) return;
  writeKept(storage, clearInFlight(readAllInFlight(storage), key), now);
}

/**
 * The same payment is being sent again with its own key (Send again, Retry), in this tab: its entry
 * records when (`lastSentAt`), so no tab offers "forget" for it until that send cannot be on its way
 * any more (C6 review). No such entry: nothing. Never throws.
 */
export function touchInFlight(storage: GuardStorage | null | undefined, key: string, now: number): void {
  if (!storage || !key) return;
  const k = key.toLowerCase();
  const list = readAllInFlight(storage);
  if (!list.some((e) => e.key === k)) return;
  writeKept(storage, list.map((e) => (e.key === k ? { ...e, lastSentAt: now } : e)), now);
}

/**
 * After one answer, whether the payment's outcome is known so its entry can go: recorded,
 * refused (provably nothing written) or already recorded. "unknown" keeps it, with its key,
 * for a Retry or for the next time a dialog opens.
 */
export const settlesInFlight = (outcome: FamilyPaymentOutcome): boolean => outcome !== "unknown";

/**
 * The same payment again, as it was sent, with its own key. `memo` is the memo to send:
 * "" when it was typed (not kept) or there was none; Batch Payment's default, made again
 * from the family's name, for "batch-default".
 */
export function resendBody(entry: InFlightPayment, memo: string): FamilyPaymentBody {
  return {
    familyId: entry.familyId,
    amount: entry.amount,
    method: entry.method,
    occurredAt: entry.occurredAt,
    memo,
    month: entry.month,
    leftoverHandling: entry.leftoverHandling,
    idempotencyKey: entry.key,
  };
}

/** Batch Payment's default memo for a family (the one place it is made, so a resend makes the same). */
export const batchDefaultMemo = (familyName: string): string => `Batch payment – ${familyName}`;

/**
 * What the lookup of a payment left in flight came to, when a dialog opens:
 * - recorded: the function records this key once and it IS recorded (show it as recorded; the entry goes);
 * - deleted: it was recorded under this key and deleted since (nothing outstanding; the entry goes);
 * - not-recorded: NOT recorded under this key (a young entry offers Send again, as a second choice);
 * - unknown: the function records this key once but could not say (the same);
 * - not-confirmed: no answer, a refusal, or a function that does not say it records a key once
 *   (an older deploy): nothing is sent, the entry stays until Recorded is checked; Ask again is offered.
 */
export type PendingLookup = "recorded" | "deleted" | "not-recorded" | "unknown" | "not-confirmed";

export function readPendingLookup(body: unknown, key: string): PendingLookup {
  if (!confirmsRetryKey(body, key)) return "not-confirmed";
  const b = body as { recorded?: unknown; deleted?: unknown };
  if (b.deleted === true) return "deleted";
  if (b.recorded === true) return "recorded";
  if (b.recorded === false) return "not-recorded";
  return "unknown";
}

// ---------------------------------------------- one Batch Payment run per tab (C5, R8-FINANCE Major 2)
//
// A Batch Payment run sends one family after another. When the dialog closes or unmounts in the
// middle (Back, a route change), the loop STOPS before the next family (runInOrder's shouldStop),
// and the family on its way keeps its in-flight entry until its answer comes. While such a run is
// still finishing in this tab, a new run does not start (startBatchRun answers false). Module
// state: one per tab, which is what "in flight in this tab" means.

/** The run going in this tab: its month, its families and how many have their answer. */
export interface BatchRunState {
  month: string;
  familyIds: readonly string[];
  done: number;
  /** The dialog was closed or left: the run stops before the next family. */
  stopping: boolean;
  /** The run's kept record in this browser (keepBatchRun), when it has one (C6). */
  runId?: string;
}

let batchRun: BatchRunState | null = null;
const batchRunListeners = new Set<() => void>();
const tellBatchRun = () => batchRunListeners.forEach((listener) => {
  try { listener(); } catch { /* a listener's own trouble */ }
});

/** The run going in this tab, or null. */
export const currentBatchRun = (): BatchRunState | null => batchRun;

/** Start a run, or answer false when one is still going in this tab (nothing is started then). */
export function startBatchRun(month: string, familyIds: readonly string[], runId?: string): boolean {
  if (batchRun) return false;
  batchRun = { month, familyIds: [...familyIds], done: 0, stopping: false, ...(runId ? { runId } : {}) };
  tellBatchRun();
  return true;
}

/** One more family answered, or the run was asked to stop. No run: nothing. */
export function updateBatchRun(patch: Partial<Pick<BatchRunState, "done" | "stopping">>): void {
  if (!batchRun) return;
  batchRun = { ...batchRun, ...patch };
  tellBatchRun();
}

/** The run is over (finished or stopped). */
export function endBatchRun(): void {
  if (!batchRun) return;
  batchRun = null;
  tellBatchRun();
}

/** Be told when the run starts, moves or ends (a dialog opened again re-reads it). Returns the unsubscribe. */
export function subscribeBatchRun(listener: () => void): () => void {
  batchRunListeners.add(listener);
  return () => { batchRunListeners.delete(listener); };
}

/**
 * Run `step` for each item in order, one at a time. Before each item `shouldStop()` is asked: once
 * it says yes no further item is started (the one on its way finishes: its answer, and so its
 * in-flight entry, is its own). Answers how many items ran and whether it stopped early.
 */
export async function runInOrder<T>(
  items: readonly T[],
  step: (item: T, index: number) => Promise<void>,
  shouldStop: () => boolean,
): Promise<{ done: number; stopped: boolean }> {
  let done = 0;
  for (const item of items) {
    if (shouldStop()) return { done, stopped: true };
    await step(item, done);
    done += 1;
  }
  return { done, stopped: false };
}

/**
 * Wait `ms`, looking every `tickMs` whether to stop (a dialog closed during a 429 wait). Answers
 * true when it stopped early. Nothing is sent by waiting.
 */
export async function waitUnlessStopped(ms: number, shouldStop: () => boolean, tickMs = 250): Promise<boolean> {
  const until = Date.now() + Math.max(0, ms);
  while (Date.now() < until) {
    if (shouldStop()) return true;
    await new Promise<void>((resolve) => setTimeout(resolve, Math.min(tickMs, Math.max(0, until - Date.now()))));
  }
  return shouldStop();
}

// ------------------------- a Batch Payment run whose results were not seen (C6, R8 Major 2 / R9 Minor 5)
//
// Why: each family's in-flight entry goes on its definite answer, and the run's results list lives in
// the dialog. A run cut short (the dialog closed, Back, a closed tab) used to leave no trace of which
// families it recorded: a reopened dialog showed them only as smaller debts, and an admin typing the
// bank slips again could record them twice. So the run is kept in this browser (localStorage, like the
// in-flight entries: ids, the month, the amounts and each family's answer; no name, no memo) from
// before its first family is sent, each family's answer is written as it comes, and the record goes
// only when the dialog showed the results, when Recorded payments for the month is opened from a
// dialog's link, or when someone says "I have checked: clear this list". Until then it is listed at the
// top of both family dialogs, and every family it sent (recorded, already, no answer, or on its way)
// holds Record for that family and month. C8 (R11-FINANCE Major 1): while the run is still going, a family it
// has not reached yet holds too (it is about to be sent); once the run has ended, a family it never sent holds nothing.

/** The storage key for Batch Payment runs whose results were not seen. A storage key is a contract: never rename it. */
export const FAMILY_PAYMENT_BATCH_RUN_STORE = "hec.family-payment.batch-runs";

/** One family of a kept run: not sent yet, on its way, or its answer. */
export type KeptRunFamilyState = "queued" | "sending" | FamilyPaymentOutcome;

export interface KeptRunFamily {
  familyId: string;
  /** Whole dong, as sent (or as it would have been). */
  amount: number;
  state: KeptRunFamilyState;
  /**
   * The retry key of the payment the run sent for this family (C7, R10-FINANCE Minor 2), written with
   * "sending". The same payment is also kept in flight under this key, so a dialog lists it once (in the
   * payments above, with the server's answer) and the run's line points there; and when that payment's
   * answer is known (recorded, or "not recorded" and forgotten), the run's family says so too
   * (answerRunFamilyByKey). Absent on a run kept before C7, or never sent: the run's own words stand.
   */
  key?: string;
}

export interface KeptBatchRun {
  /** A uuid made for the run (not a payment key). */
  runId: string;
  /** The admin who ran it; shown as "another admin" to anyone else. */
  userId?: string;
  /** The tuition month, YYYY-MM. */
  month: string;
  /** When it started (ms since 1970). */
  startedAt: number;
  families: KeptRunFamily[];
  /**
   * The run's tab says it is still going (C6 review): written at the start, with each family's answer
   * and every 30 s by the running tab. A run whose tab stopped saying so for BATCH_RUN_ALIVE_MS (a
   * closed tab) is no longer live.
   */
  aliveAt?: number;
  /** The run ended without its results being shown (closed, Back): kept, and no longer live. */
  endedAt?: number;
}

/** A live run's tab writes at least every 30 s; 2 minutes of silence means the tab is gone. */
export const BATCH_RUN_ALIVE_MS = 2 * 60 * 1000;

/**
 * C9 (R12-FINANCE Minor 6): how far AHEAD of now a run's heartbeat may be dated and still be trusted. All tabs of a
 * browser share one clock, and a running tab writes its heartbeat at least every 30 s, so a heartbeat dated more than
 * 2 minutes ahead was written under a clock that has since been moved back (a wrong zone corrected, a dead clock
 * battery), and the tab that wrote it has not written since: it is most likely gone. Before C9 such a run read as live
 * until the clock caught up (an hour, for an hour's correction), holding its families with no way to clear them.
 */
export const RUN_BEAT_AHEAD_MS = 2 * 60 * 1000;

/**
 * C9 (R12-FINANCE Minor 6): a run not ended whose heartbeat is dated more than RUN_BEAT_AHEAD_MS ahead of `now`.
 * Stale but safe: it is not live (so "I have checked: clear this list" and the Recorded link may forget it), and every
 * family it has not answered still holds Record (familiesHeldByRuns), with words to check Recorded (runHoldOf "unsure").
 * C10 (R13-FINANCE Minor 6, corrected): those families hold until a person has checked OR until the clock passes the
 * heartbeat + BATCH_RUN_ALIVE_MS (the run then reads as live for its last 2 minutes and then as silent, C8's rule for any
 * run: its tab has lapsed by then). The families it SENT hold until Recorded is checked, as for every ended run.
 */
export const runBeatAhead = (run: KeptBatchRun, now: number): boolean =>
  run.endedAt === undefined && typeof run.aliveAt === "number" && run.aliveAt - now > RUN_BEAT_AHEAD_MS;

/**
 * Whether a kept run is still going in some tab of this browser: not ended and heard from within
 * BATCH_RUN_ALIVE_MS. A live run is never forgotten by "clear" or by the Recorded link: its later
 * answers would have nowhere to go (C6 review). C9 (R12-FINANCE Minor 6): a heartbeat dated more than
 * RUN_BEAT_AHEAD_MS ahead of now is not trusted (runBeatAhead): it no longer keeps a run live until the clock
 * catches up.
 */
export const isLiveBatchRun = (run: KeptBatchRun, now: number): boolean =>
  run.endedAt === undefined && typeof run.aliveAt === "number" && now - run.aliveAt <= BATCH_RUN_ALIVE_MS
  && run.aliveAt - now <= RUN_BEAT_AHEAD_MS;

const RUN_STATES: readonly KeptRunFamilyState[] = ["queued", "sending", "recorded", "refused", "already", "unknown"];

const isRunFamily = (v: unknown): v is KeptRunFamily => {
  const f = v as Partial<KeptRunFamily> | null;
  return !!f && typeof f === "object"
    && typeof f.familyId === "string" && f.familyId !== "" && !f.familyId.includes(":")
    && typeof f.amount === "number" && Number.isInteger(f.amount) && f.amount >= 0
    && typeof f.state === "string" && RUN_STATES.includes(f.state as KeptRunFamilyState);
  // C7: `key` is optional and never decides whether a run is read: a run (and every hold it keeps) is never
  // dropped for its key. A malformed one is left out (runFamilyFields); an older build ignores it.
};

/** One run family as it is kept: only its own fields (the key when it is a well-formed uuid, lower case). */
const runFamilyFields = (f: KeptRunFamily): KeptRunFamily => ({
  familyId: f.familyId, amount: f.amount, state: f.state,
  ...(typeof f.key === "string" && UUID_RE.test(f.key) ? { key: f.key.toLowerCase() } : {}),
});

const isKeptRun = (v: unknown): v is KeptBatchRun => {
  const r = v as Partial<KeptBatchRun> | null;
  return !!r && typeof r === "object"
    && typeof r.runId === "string" && UUID_RE.test(r.runId)
    && (r.userId === undefined || (typeof r.userId === "string" && r.userId !== "" && r.userId.length <= 100))
    && typeof r.month === "string" && MONTH_RE.test(r.month)
    && typeof r.startedAt === "number" && Number.isFinite(r.startedAt)
    && Array.isArray(r.families) && r.families.length > 0 && r.families.every(isRunFamily)
    && (r.aliveAt === undefined || (typeof r.aliveAt === "number" && Number.isFinite(r.aliveAt)))
    && (r.endedAt === undefined || (typeof r.endedAt === "number" && Number.isFinite(r.endedAt)));
};

/** Every well-formed run kept in this browser, none older than IN_FLIGHT_MAX_AGE_MS. Anything unreadable reads as none. */
export function readBatchRuns(storage: GuardStorage | null | undefined, now: number): KeptBatchRun[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(FAMILY_PAYMENT_BATCH_RUN_STORE);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      return parsed.filter(isKeptRun)
        .filter((r) => now - r.startedAt <= IN_FLIGHT_MAX_AGE_MS)
        .map((r) => ({
          runId: r.runId, ...(r.userId ? { userId: r.userId } : {}), month: r.month, startedAt: r.startedAt,
          families: r.families.map(runFamilyFields),
          ...(typeof r.aliveAt === "number" ? { aliveAt: r.aliveAt } : {}),
          ...(typeof r.endedAt === "number" ? { endedAt: r.endedAt } : {}),
        }));
    }
  } catch {
    // storage refused or unreadable: this visit only
  }
  return [];
}

/** Keep the list (each run with only its own fields); none left = the key is removed. Never throws. */
export function writeBatchRuns(storage: GuardStorage | null | undefined, list: readonly KeptBatchRun[]): void {
  if (!storage) return;
  try {
    if (list.length === 0) storage.removeItem(FAMILY_PAYMENT_BATCH_RUN_STORE);
    else storage.setItem(FAMILY_PAYMENT_BATCH_RUN_STORE, JSON.stringify(list.map((r) => ({
      runId: r.runId, ...(r.userId ? { userId: r.userId } : {}), month: r.month, startedAt: r.startedAt,
      families: r.families.map(runFamilyFields),
      ...(typeof r.aliveAt === "number" ? { aliveAt: r.aliveAt } : {}),
      ...(typeof r.endedAt === "number" ? { endedAt: r.endedAt } : {}),
    }))));
  } catch {
    // storage refused: this visit only
  }
}

/** A new run's record (every family queued), or null when it cannot be kept (no owner, no family, a bad month or amount). */
export function newBatchRunRecord(
  runId: string,
  userId: string | null | undefined,
  month: string,
  families: readonly { familyId: string; amount: number }[],
  startedAt: number,
): KeptBatchRun | null {
  if (typeof userId !== "string" || userId === "") return null;
  const run = {
    runId: String(runId ?? "").toLowerCase(), userId, month, startedAt, aliveAt: startedAt,
    families: families.map((f) => ({ familyId: f.familyId, amount: f.amount, state: "queued" as const })),
  };
  return isKeptRun(run) ? run : null;
}

/** Keep a run (add, or replace by runId), tidying runs past their life. Never throws. */
export function keepBatchRun(storage: GuardStorage | null | undefined, run: KeptBatchRun | null, now: number): void {
  if (!storage || !run) return;
  writeBatchRuns(storage, [...readBatchRuns(storage, now).filter((r) => r.runId !== run.runId), run]);
}

/**
 * One family of a kept run is on its way, or has its answer. With `key` (C7: the payment's retry key, given
 * with "sending"), the family keeps the key of the payment the run sent for it; a later mark keeps it. No such
 * run (cleared meanwhile): nothing. Never throws.
 */
export function markBatchRunFamily(
  storage: GuardStorage | null | undefined,
  runId: string,
  familyId: string,
  state: KeptRunFamilyState,
  now: number,
  key?: string,
): void {
  if (!storage || !runId) return;
  const runs = readBatchRuns(storage, now);
  if (!runs.some((r) => r.runId === runId)) return;
  const k = typeof key === "string" && UUID_RE.test(key) ? key.toLowerCase() : null;
  writeBatchRuns(storage, runs.map((r) => (r.runId !== runId ? r : {
    ...r, aliveAt: now, families: r.families.map((f) => (f.familyId === familyId ? { ...f, state, ...(k ? { key: k } : {}) } : f)),
  })));
}

/**
 * The run families sent with this payment key whose answer was not seen ("sending", or "unknown"): the ones a
 * dialog's own answer about that key may settle (C7, R10-FINANCE Minor 2).
 */
export function runFamiliesAwaiting(runs: readonly KeptBatchRun[], key: string): KeptRunFamily[] {
  const k = String(key ?? "").toLowerCase();
  if (!k) return [];
  return runs.flatMap((r) => r.families.filter((f) => f.key === k && (f.state === "sending" || f.state === "unknown")));
}

/**
 * A payment kept in flight was answered by its own key in a dialog (C7, R10-FINANCE Minor 2): the run family
 * that sent it (same key) says so too, so a reopened dialog shows the run's line with the server's answer
 * instead of "it may have been recorded".
 * - "recorded": the server answered that this key IS recorded (a lookup, or Send again). The family still holds
 *   Record until Recorded payments is checked, as every family a run recorded does.
 * - "refused": the server answered "not recorded" under this key, asked at the press, at least 10 minutes after
 *   its last send (mayForgetInFlight), and the payment was forgotten: it never reached the bills, so the run
 *   holds nothing for it any more.
 * Only a family still awaiting its answer ("sending" or "unknown") is changed: an answer the run itself got is
 * never overwritten. The run's heartbeat (aliveAt) is not touched: this is not the running tab. Answers whether
 * anything changed. Never throws.
 */
export function answerRunFamilyByKey(
  storage: GuardStorage | null | undefined,
  key: string,
  state: "recorded" | "refused",
  now: number,
): boolean {
  if (!storage || !key) return false;
  const k = String(key).toLowerCase();
  const runs = readBatchRuns(storage, now);
  if (runFamiliesAwaiting(runs, k).length === 0) return false;
  writeBatchRuns(storage, runs.map((r) => ({
    ...r,
    families: r.families.map((f) => (f.key === k && (f.state === "sending" || f.state === "unknown") ? { ...f, state } : f)),
  })));
  return true;
}

/** The running tab says its run is still going (every 30 s, C6 review). No such run: nothing. Never throws. */
export function touchBatchRun(storage: GuardStorage | null | undefined, runId: string, now: number): void {
  if (!storage || !runId) return;
  const runs = readBatchRuns(storage, now);
  if (!runs.some((r) => r.runId === runId && r.endedAt === undefined)) return;
  writeBatchRuns(storage, runs.map((r) => (r.runId === runId ? { ...r, aliveAt: now } : r)));
}

/** The run ended without its results being shown: kept, no longer live (it can be cleared). Never throws. */
export function endKeptBatchRun(storage: GuardStorage | null | undefined, runId: string, now: number): void {
  if (!storage || !runId) return;
  const runs = readBatchRuns(storage, now);
  if (!runs.some((r) => r.runId === runId)) return;
  writeBatchRuns(storage, runs.map((r) => (r.runId === runId ? { ...r, endedAt: now } : r)));
}

/**
 * Forget one kept run: its results were shown by the tab that ran it (`evenIfLive`), or someone said
 * "I have checked". A run still going (isLiveBatchRun) is never forgotten by someone else: its later
 * answers would have nowhere to go (C6 review). Answers whether it was forgotten. Never throws.
 */
export function forgetBatchRun(storage: GuardStorage | null | undefined, runId: string, now: number, evenIfLive = false): boolean {
  if (!storage || !runId) return false;
  const runs = readBatchRuns(storage, now);
  const run = runs.find((r) => r.runId === runId);
  if (!run || (!evenIfLive && isLiveBatchRun(run, now))) return false;
  writeBatchRuns(storage, runs.filter((r) => r.runId !== runId));
  return true;
}

/** Recorded payments for `month` was opened from a dialog's link: every kept run of that month counts as looked at. Never throws. */
export function forgetBatchRunsOfMonth(storage: GuardStorage | null | undefined, month: string, now: number): void {
  if (!storage) return;
  // A run still going keeps its record (C6 review): it is looked at once it has ended.
  writeBatchRuns(storage, readBatchRuns(storage, now).filter((r) => r.month !== month || isLiveBatchRun(r, now)));
}

/**
 * Whether a family's state in a kept run holds Record for it: the run SENT it (recorded, already
 * recorded, no answer, or on its way), or the run is still going and has not answered for it yet.
 * Refused (nothing written) holds nothing.
 *
 * C8 (R11-FINANCE Major 1, CHANGED ON PURPOSE): "queued" holds while the run is LIVE (`live === true`:
 * still going in some tab of this browser). Before C8 a queued family held nothing, so a family a run in
 * another tab had not reached yet could be recorded by hand and then sent by the run as well. Once the
 * run has ended (or its tab fell silent for BATCH_RUN_ALIVE_MS), a family it never sent holds nothing,
 * which is then true. `live` is compared with `true`, so a stray second argument (an array index from
 * `map`) never makes a queued family hold or not hold by accident.
 */
export const runFamilyHolds = (state: KeptRunFamilyState, live?: boolean): boolean =>
  state === "sending" || state === "recorded" || state === "already" || state === "unknown" || (state === "queued" && live === true);

/**
 * Whether a kept run is going now (C8): heard from within BATCH_RUN_ALIVE_MS (isLiveBatchRun), or it is
 * THIS tab's own run still going (startBatchRun's runId), whatever its heartbeat says. An ended run never is.
 */
export function runGoingNow(run: KeptBatchRun, now: number): boolean {
  if (run.endedAt !== undefined) return false;
  return isLiveBatchRun(run, now) || (!!batchRun && batchRun.runId === run.runId);
}

/**
 * Whether a kept run's families not answered yet ("queued") hold Record at `now` (C9, R12-FINANCE Minor 6): while it
 * is going (runGoingNow), and while its heartbeat is dated too far ahead to be trusted (runBeatAhead: whether it is
 * still going cannot be told, so it is held until a person has checked).
 */
export const runQueuedHolds = (run: KeptBatchRun, now: number): boolean => runGoingNow(run, now) || runBeatAhead(run, now);

/**
 * The families of `familyIds` that a kept run holds for `month` at `now`. C8 (R11-FINANCE Major 1): `now`
 * decides whether each run is live, and a live run holds every family it has not answered yet, queued too.
 * C9 (R12-FINANCE Minor 6): so does a run whose heartbeat is dated too far ahead (runQueuedHolds).
 */
export function familiesHeldByRuns(runs: readonly KeptBatchRun[], familyIds: readonly string[], month: string, now: number): string[] {
  const held = new Set(runs.filter((r) => r.month === month).flatMap((r) => {
    const live = runQueuedHolds(r, now);
    return r.families.filter((f) => runFamilyHolds(f.state, live)).map((f) => f.familyId);
  }));
  return familyIds.filter((id) => held.has(id));
}

/**
 * Why a kept run holds one family for `month` at `now` (C8), for the words beside Record:
 * - "going": a run still going has it in it and no answer for it yet (queued, or on its way now);
 * - "recorded": a run recorded it (its answer was "recorded") and its results were not seen;
 * - "unsure" (C9, R12-FINANCE Minor 6): a run whose heartbeat is dated too far ahead (runBeatAhead) has it in it,
 *   not sent as far as this browser knows, and whether that run is still going cannot be told: check Recorded;
 * - "sent": a run sent it and its answer was not "recorded" (on its way when cut, no answer, already recorded);
 * - null: no kept run holds it.
 * "going" is said first when several runs hold it: it is the one about to send.
 */
export function runHoldOf(runs: readonly KeptBatchRun[], familyId: string, month: string, now: number): "going" | "recorded" | "unsure" | "sent" | null {
  let found: "recorded" | "unsure" | "sent" | null = null;
  for (const r of runs) {
    if (r.month !== month) continue;
    const live = runGoingNow(r, now);
    const unsure = !live && runBeatAhead(r, now);
    for (const f of r.families) {
      if (f.familyId !== familyId || !runFamilyHolds(f.state, live || unsure)) continue;
      if (live && (f.state === "queued" || f.state === "sending")) return "going";
      if (f.state === "recorded") found = "recorded";
      else if (unsure && f.state === "queued") { if (found !== "recorded") found = "unsure"; }
      else if (found === null) found = "sent";
    }
  }
  return found;
}

/**
 * C8 (R11-FINANCE Major 1): what a running Batch run finds for ONE family just before it sends it. The run
 * checked every family before its first send; this is asked again before each one, because a run paced by the
 * function's limit takes minutes and another tab (or another admin at this desk) may have started a payment for
 * a family it has not reached. True = something holds the family now, so the run sends nothing for it:
 * - a payment kept in flight for that family and month, by anyone (not expired);
 * - another kept run that holds it (the asking run's own record, `runId`, never holds against itself);
 * - this tab's own hold (`tabHolds`: an earlier press with no clear answer).
 */
export function keptMeanwhile(
  inFlight: readonly InFlightPayment[],
  runs: readonly KeptBatchRun[],
  runId: string,
  familyId: string,
  month: string,
  now: number,
  tabHolds?: FamilyPaymentHolds | null,
): boolean {
  if (inFlight.some((e) => e.familyId === familyId && e.month === month && !isExpiredInFlight(e, now))) return true;
  if (familiesHeldByRuns(runs.filter((r) => r.runId !== runId), [familyId], month, now).length > 0) return true;
  return !!tabHolds && isHeld(tabHolds, familyId, month);
}

/**
 * C8: a run's own heartbeat lapsed. Another tab stops counting a run as live once it has been silent for
 * BATCH_RUN_ALIVE_MS, and from then on that run's queued families hold nothing there, so one of them may be
 * recorded by hand. A run whose page was paused that long (a frozen tab, a sleeping laptop) must therefore NOT
 * go on to its next family when it wakes. 15 s short of the limit, so the run stops before any tab can have
 * seen it silent. `lastBeat`: when the run last wrote its `aliveAt`.
 */
export const RUN_LAPSE_MS = BATCH_RUN_ALIVE_MS - 15 * 1000;
export const runHeartbeatLapsed = (lastBeat: number, now: number): boolean => !(now - lastBeat <= RUN_LAPSE_MS);

/**
 * C9 (R12-FINANCE Minor 6): the running tab's own record is gone from the store since the run started: another tab
 * cleared it ("I have checked", or the Recorded link, on a run it could no longer tell was going), or two tabs wrote the
 * store at the same moment. Other tabs then hold nothing for the families this run has not reached, so it must not send
 * another one. `keptAtStart`: the record was really written when the run started (storage allowed it); a run that was
 * never kept cannot tell, and goes on as before. Storage that can no longer be read reads as gone (it stops: safe).
 */
export const runRecordGone = (storage: GuardStorage | null | undefined, runId: string, keptAtStart: boolean, now: number): boolean =>
  keptAtStart === true && !readBatchRuns(storage, now).some((r) => r.runId === runId);

// ------------------------------------------------- a payment forgotten in another tab (C8, R11-FINANCE Major 2)
//
// "forget" removes a payment from the store in every tab, and lifts its hold; after a fresh "not recorded", or
// "I have checked", the family can be recorded with a new amount. A dialog left open in another tab still held
// that payment in memory (the panel's list, Record a family payment's Retry, Batch Payment's Retry) and could
// send it again: the server never recorded that key, so it would be recorded as a new payment. Every resend
// now reads the store first and sends nothing when the key is no longer kept.

/** Whether the payment with this key is still kept in this browser (any owner, any age still on file). */
export function isKeptInFlight(storage: GuardStorage | null | undefined, key: string): boolean {
  const k = String(key ?? "").toLowerCase();
  return k !== "" && readAllInFlight(storage).some((e) => e.key === k);
}

/**
 * Whether a resend must be refused because the payment was forgotten (or answered) in another tab since this
 * dialog last saw it (C8, R11-FINANCE Major 2): it was kept when it was sent (`keptAtSend`: rememberInFlight
 * returned an entry, or it was read from the store) and its key is no longer kept. A payment that was never
 * kept (storage refused at the send) keeps today's behaviour: the store cannot tell anything about it.
 */
export const forgottenSinceSent = (storage: GuardStorage | null | undefined, key: string, keptAtSend: boolean): boolean =>
  keptAtSend === true && !isKeptInFlight(storage, key);

// ------------------------------------------------------------------------------------- words

/**
 * The words for a payment found in flight when a dialog opens. `month` in words, `amount`
 * formatted, `at` "16:42, 30 Nov 2026". C5 (R8 Major 1 and Minor 5): no promise about the
 * money that the key cannot keep. The key keeps THIS payment from being recorded twice; a
 * payment entered another way since is not known here, so Recorded payments comes first.
 * C6 (R9-FINANCE Minors 1-4): the server's answer is always said first (an aged entry keeps it);
 * another admin's entry is shown and holds Record; a settled panel is titled as checked.
 */
export const FAMILY_PAYMENT_PENDING = {
  title: "Payments sent from this browser with no confirmed answer",
  /** When every payment listed has been answered (recorded, or recorded and deleted): nothing waits (C6, R9 Minor 3). */
  settledTitle: "Checked: payments sent before",
  intro: "Each was sent from this browser, and its answer was not seen: the page was closed, reloaded or left, or it is still on its way in another tab. The server is asked about each one by its own reference before anything else is sent.",
  line: (family: string, amount: string, month: string, at: string | null) =>
    `${family}: ${amount} for ${month}${at ? `, sent at ${at}` : ""}`,
  asking: "Asking the server whether it was recorded…",
  recorded: "Recorded. Nothing more to do: it is on the bills.",
  deleted: "It was recorded and has been deleted since, so nothing is outstanding. If it is still owed, record it as a new payment.",
  notRecorded: "Not recorded under its own reference.",
  unknown: "The server could not say whether it was recorded.",
  /** The lookup's own line when it could not be confirmed, said before the aged or other-admin words (C6, R9 Minor 2). */
  notConfirmedShort: "Whether it was recorded could not be confirmed.",
  /** Under a young not-recorded / unknown entry: what Send again does and does not know. */
  sendAgainTruth: (month: string) =>
    `Sending it again sends this exact payment, which the server records at most once. A payment for this family entered separately since (on the Tuition page, or by another admin) would not be detected: check Recorded payments for ${month} first.`,
  notConfirmed: (month: string) =>
    `Whether it was recorded could not be confirmed, so it is not sent again from here. Check Recorded payments for ${month} before entering it again.`,
  /** An entry past the window (30 minutes), after the server's own line: when it was sent. `at` is "16:42, 30 Nov 2026". */
  aged: (at: string) => `Sent at ${at}.`,
  agedHow: (family: string, month: string) =>
    `It is too long ago to send again from here: the money may have been entered another way since. Check Recorded payments for ${family}, ${month}. If it is there, or you have entered it, forget this one.`,
  /** After the ownerless or other-admin words: what to do. */
  checkThenForget: (family: string, month: string) =>
    `Check Recorded payments for ${family}, ${month}. If it is there, or it has been entered, forget this one.`,
  /** The same while it may still be on its way (under 10 minutes since its last send): no promise of a button that is not there yet (C6 review). */
  checkThenForgetFrom: (family: string, month: string, at: string) =>
    `Check Recorded payments for ${family}, ${month}. If it is there, or it has been entered, it can be forgotten here from ${at}: until then it may still be on its way.`,
  /** "forget" pressed while it may be on its way again (a Send again or Retry in another tab since). */
  stillOnItsWay: "It was sent again a short while ago and may still be on its way: it cannot be forgotten yet.",
  /** Another admin's entry in this browser (C6, R9 Minor 4). No name is kept: only that it was not this admin. */
  sentByOther: (at: string) => `Sent by another admin at ${at}.`,
  otherHow: "Only the admin who sent it is offered Send again.",
  /** A young own entry the server says was not recorded, once no send of it can still be on its way (C6, R9 Minor 1). */
  notRecordedSettled: "No send of it can still be on its way, so this press never reached the bills. To record a different amount, forget it first.",
  sendAgain: (amount: string) => `Send ${amount} again`,
  sending: "Sending again…",
  askAgain: "Ask again",
  /** Forget one entry, by its own key, after the person has looked at Recorded. */
  forget: "I have checked: forget this",
  /** Forget a young own entry the server says was not recorded (C6, R9 Minor 1). */
  forgetNotRecorded: "It was not recorded: forget it",
  forgotten: "Forgotten in this browser. Record is on again for this family and month.",
  /** The same when something else listed still holds the family (a kept Batch run, another payment; C6 review). */
  forgottenStillHeld: "Forgotten in this browser. Record stays off for this family and month: something else for it is still listed above.",
  /** Send again pressed after the window passed while the dialog was open. */
  tooOld: "Too long ago to send again from here. Check Recorded payments first.",
  /** Under an entry written before entries had an owner (04363938). `window` is "30 minutes". */
  // C7 (R10-FINANCE Minor 7): front-desk words, not the system's ("payments in flight").
  ownerless: (window: string) =>
    `Sent from this browser before payments were kept per admin, so Send again is not offered. Send again is offered only within ${window} of sending, to the admin who sent it.`,
  /** The function asked to wait (429, answered before anything is read): asked again after. */
  waiting: (seconds: number) => `The server asked to wait ${seconds} s; it is asked again after that. Nothing was sent.`,
  memoDropped: "The memo typed for it was not kept, so it goes without one.",
  /** On a held row or Record button whose family and month has a payment in flight. */
  holdsRecord: (family: string, month: string) =>
    `Record is off for ${family}, ${month}: a payment you sent for it has no confirmed answer yet. It is listed at the top of this dialog.`,
  /** The same, for another admin's payment (C6, R9 Minor 4). `at` "14:52". */
  holdsRecordOther: (family: string, month: string, at: string) =>
    `Record is off for ${family}, ${month}: another admin sent a payment for it at ${at} with no confirmed answer yet. It is listed at the top of this dialog.`,
  /** The same, for a payment written before owners. */
  holdsRecordEarlier: (family: string, month: string, at: string) =>
    `Record is off for ${family}, ${month}: a payment sent for it from this browser at ${at} has no confirmed answer yet. It is listed at the top of this dialog.`,
  /** The same, for a family a Batch Payment run sent and whose results were not seen (C6). */
  holdsRecordRun: (family: string, month: string) =>
    `Record is off for ${family}, ${month}: a Batch Payment run whose results were not seen sent a payment for it. It is listed at the top of this dialog.`,
  /** The same, for a family a run recorded (C8, R11-FINANCE Minor 7): what to do is to check Recorded. */
  holdsRecordRunRecorded: (family: string, month: string) =>
    `Record is off for ${family}, ${month}: a Batch Payment run recorded a payment for it, and its results were not seen. Check Recorded payments for ${month}; the run is listed at the top of this dialog.`,
  /** The same, for a family of a run still going that has no answer for it yet (C8, R11-FINANCE Major 1). */
  holdsRecordRunGoing: (family: string, month: string) =>
    `Record is off for ${family}, ${month}: a Batch Payment run still going in this browser has this family in it and no answer for it yet. It is listed at the top of this dialog.`,
  /**
   * The same, for a family of a run whose heartbeat is dated too far ahead to be trusted (C9, R12-FINANCE Minor 6):
   * whether that run is still going cannot be told, so the family holds until a person has checked.
   */
  // C10 (R13-FINANCE Minor 6): the clock is explained once, in the run's own intro at the top; here only what holds Record.
  // C11 (R14-FINANCE Minor 6): "has it in it" said plainly.
  holdsRecordRunUnsure: (family: string, month: string) =>
    `Record is off for ${family}, ${month}: the Batch Payment run listed at the top of this dialog has this family with no answer, and may still send it. Check Recorded payments for ${month}.`,
  /**
   * A resend refused because the payment's key is no longer kept (C8, R11-FINANCE Major 2): it was checked and
   * forgotten (or answered) in another tab, so the money may have been entered another way since.
   * C9 (R12-FINANCE Minor 5, CHANGED ON PURPOSE): what happened only. Every place that says it has the Recorded link
   * right under it, so it no longer says "look in Recorded payments" a second (or third) time, nor promises a send
   * ("before sending it again") that the screen no longer offers.
   */
  forgottenElsewhere: "Another tab checked and forgot this payment, so it was not sent again.",
  /** The same as a toast, which has no link under it: the one "check Recorded" (C9, R12-FINANCE Minor 5). `month` in words. */
  forgottenElsewhereToast: (month: string) =>
    `Another tab checked and forgot this payment, so it was not sent again. Check Recorded payments for ${month}.`,
  /** The prompt the browser shows on leaving while a payment is on its way (most browsers show their own words). */
  leaveWarning: "A payment is being sent. Leaving now may lose its answer.",
} as const;

/** Vietnamese drafts of FAMILY_PAYMENT_PENDING, for review (the admin screens show English today). */
export const FAMILY_PAYMENT_PENDING_VI = {
  title: "Các khoản đã gửi từ trình duyệt này nhưng chưa có xác nhận",
  settledTitle: "Đã kiểm tra: các khoản đã gửi trước đó",
  intro: "Mỗi khoản được gửi từ trình duyệt này nhưng chưa thấy câu trả lời: trang bị đóng, tải lại hoặc rời đi, hoặc khoản đó vẫn đang được gửi ở một thẻ khác. Hệ thống hỏi máy chủ về từng khoản bằng mã riêng của nó trước khi gửi gì thêm.",
  line: (family: string, amount: string, month: string, at: string | null) =>
    `${family}: ${amount} cho ${month}${at ? `, gửi lúc ${at}` : ""}`,
  asking: "Đang hỏi máy chủ xem khoản này đã được ghi chưa…",
  recorded: "Đã ghi. Không cần làm gì thêm: khoản này đã có trên hóa đơn.",
  deleted: "Khoản này đã được ghi rồi bị xóa sau đó, nên không còn gì tồn đọng. Nếu vẫn còn nợ, hãy ghi như một khoản mới.",
  notRecorded: "Chưa được ghi theo mã riêng của khoản này.",
  unknown: "Máy chủ không trả lời được khoản này đã ghi hay chưa.",
  notConfirmedShort: "Không xác nhận được khoản này đã ghi hay chưa.",
  sendAgainTruth: (month: string) =>
    `Gửi lại sẽ gửi đúng khoản này, và máy chủ chỉ ghi nó tối đa một lần. Một khoản cho gia đình này được nhập riêng sau đó (ở trang Học phí, hoặc bởi quản trị viên khác) sẽ không được phát hiện: hãy kiểm tra Khoản đã ghi của ${month} trước.`,
  notConfirmed: (month: string) =>
    `Không xác nhận được khoản này đã ghi hay chưa, nên không gửi lại từ đây. Hãy kiểm tra Khoản đã ghi của ${month} trước khi nhập lại.`,
  aged: (at: string) => `Gửi lúc ${at}.`,
  agedHow: (family: string, month: string) =>
    `Đã quá lâu để gửi lại từ đây: số tiền có thể đã được nhập theo cách khác. Hãy kiểm tra Khoản đã ghi của ${family}, ${month}. Nếu đã có, hoặc bạn đã nhập, hãy bỏ qua khoản này.`,
  checkThenForget: (family: string, month: string) =>
    `Hãy kiểm tra Khoản đã ghi của ${family}, ${month}. Nếu đã có, hoặc đã được nhập, hãy bỏ qua khoản này.`,
  checkThenForgetFrom: (family: string, month: string, at: string) =>
    `Hãy kiểm tra Khoản đã ghi của ${family}, ${month}. Nếu đã có, hoặc đã được nhập, có thể bỏ qua khoản này ở đây từ ${at}: trước đó khoản này có thể vẫn đang trên đường.`,
  stillOnItsWay: "Khoản này vừa được gửi lại và có thể vẫn đang trên đường: chưa thể bỏ qua.",
  sentByOther: (at: string) => `Do một quản trị viên khác gửi lúc ${at}.`,
  otherHow: "Chỉ người đã gửi mới có nút Gửi lại.",
  notRecordedSettled: "Không còn lần gửi nào của khoản này đang trên đường, nên lần bấm này chưa đến hóa đơn. Muốn ghi số tiền khác, hãy bỏ qua khoản này trước.",
  sendAgain: (amount: string) => `Gửi lại ${amount}`,
  sending: "Đang gửi lại…",
  askAgain: "Hỏi lại",
  forget: "Tôi đã kiểm tra: bỏ qua khoản này",
  forgetNotRecorded: "Khoản này chưa được ghi: bỏ qua",
  forgotten: "Đã bỏ qua trên trình duyệt này. Có thể ghi lại cho gia đình và tháng này.",
  forgottenStillHeld: "Đã bỏ qua trên trình duyệt này. Vẫn chưa thể ghi cho gia đình và tháng này: còn mục khác của gia đình này được liệt kê ở trên.",
  tooOld: "Đã quá lâu để gửi lại từ đây. Hãy kiểm tra Khoản đã ghi trước.",
  ownerless: (window: string) =>
    `Khoản này được gửi từ trình duyệt này trước khi các khoản được lưu theo từng quản trị viên, nên không có nút Gửi lại. Nút Gửi lại chỉ có trong vòng ${window} sau khi gửi, cho đúng người đã gửi.`,
  waiting: (seconds: number) => `Máy chủ yêu cầu chờ ${seconds} giây; sau đó sẽ hỏi lại. Chưa gửi gì.`,
  memoDropped: "Ghi chú đã nhập cho khoản này không được lưu, nên khoản được gửi không kèm ghi chú.",
  holdsRecord: (family: string, month: string) =>
    `Chưa thể ghi cho ${family}, ${month}: một khoản bạn đã gửi cho gia đình này chưa có xác nhận. Khoản đó được liệt kê ở đầu hộp thoại.`,
  holdsRecordOther: (family: string, month: string, at: string) =>
    `Chưa thể ghi cho ${family}, ${month}: một quản trị viên khác đã gửi một khoản cho gia đình này lúc ${at} và chưa có xác nhận. Khoản đó được liệt kê ở đầu hộp thoại.`,
  holdsRecordEarlier: (family: string, month: string, at: string) =>
    `Chưa thể ghi cho ${family}, ${month}: một khoản gửi từ trình duyệt này lúc ${at} chưa có xác nhận. Khoản đó được liệt kê ở đầu hộp thoại.`,
  holdsRecordRun: (family: string, month: string) =>
    `Chưa thể ghi cho ${family}, ${month}: một đợt Thanh toán hàng loạt chưa được xem kết quả đã gửi một khoản cho gia đình này. Khoản đó được liệt kê ở đầu hộp thoại.`,
  holdsRecordRunRecorded: (family: string, month: string) =>
    `Chưa thể ghi cho ${family}, ${month}: một đợt Thanh toán hàng loạt đã ghi một khoản cho gia đình này, và chưa ai xem kết quả. Hãy kiểm tra Khoản đã ghi của ${month}; đợt đó được liệt kê ở đầu hộp thoại.`,
  holdsRecordRunGoing: (family: string, month: string) =>
    `Chưa thể ghi cho ${family}, ${month}: một đợt Thanh toán hàng loạt vẫn đang chạy trong trình duyệt này có gia đình này và chưa có câu trả lời cho gia đình này. Đợt đó được liệt kê ở đầu hộp thoại.`,
  holdsRecordRunUnsure: (family: string, month: string) =>
    `Chưa thể ghi cho ${family}, ${month}: đợt Thanh toán hàng loạt được liệt kê ở đầu hộp thoại có gia đình này nhưng chưa có câu trả lời, và có thể vẫn gửi khoản này. Hãy kiểm tra Khoản đã ghi của ${month}.`,
  forgottenElsewhere: "Một thẻ khác đã kiểm tra và bỏ qua khoản này, nên khoản này không được gửi lại.",
  forgottenElsewhereToast: (month: string) =>
    `Một thẻ khác đã kiểm tra và bỏ qua khoản này, nên khoản này không được gửi lại. Hãy kiểm tra Khoản đã ghi của ${month}.`,
  leaveWarning: "Một khoản thanh toán đang được gửi. Rời trang lúc này có thể mất câu trả lời.",
} as const;

/**
 * The words for a Batch Payment run whose results were not seen (C6). `month` in words, `at`
 * "14:52" or "14:52, 1 Dec 2026".
 */
/**
 * Where a kept run is, for its words (C7, R10-FINANCE Minor 4): ended, still going in this tab, or heard from in another
 * tab within 2 minutes. C9 (R12-FINANCE Minor 6): "unsure", its heartbeat is dated too far ahead (runBeatAhead) to tell.
 */
export type KeptRunLife = "ended" | "here" | "elsewhere" | "unsure";

export const FAMILY_PAYMENT_LEFT_RUN = {
  title: "A Batch Payment run whose results were not seen",
  /**
   * C7 (R10-FINANCE Minor 4): said by what is known of the run. An ended run (or one silent for 2 minutes) is
   * never told it "is still going in another tab"; one heard from elsewhere within 2 minutes says that tab may
   * also have been closed in that time. C9 (R12-FINANCE Minor 6): one whose heartbeat is dated too far ahead says
   * that whether it is still going cannot be told. C10 (R13-FINANCE Minor 6): and what is true of its holds: they last
   * until Recorded is checked, except that the families it has not sent are let go by themselves at `over` (its
   * heartbeat + 2 minutes, "15:54" or "15:54, 2 Dec 2026"), when it is clearly over.
   */
  intro: (month: string, at: string, byOther: boolean, life: KeptRunLife = "ended", over?: string) =>
    `Started at ${at}${byOther ? " by another admin" : ""} for ${month}. `
    + (life === "unsure"
      ? `This computer's clock was changed while it went, so whether it is still going cannot be told. Its families hold Record until Recorded payments for ${month} is checked; the ones it has not sent are let go ${over ? `at ${over}` : "2 minutes after the time it last wrote"}, when it is clearly over.`
      : (life === "elsewhere"
        ? "It is still going in another tab of this browser, or that tab was closed in the last 2 minutes."
        : "The dialog was closed or left before it showed what each payment came to.")
      // C8 (R11-FINANCE Major 1): while it goes, the families it has not reached hold Record too (it will send them).
      + (life === "ended"
        ? ` Each family it sent holds Record until Recorded payments for ${month} is checked.`
        : ` While it goes, every family in it holds Record; once it has ended, each family it sent holds Record until Recorded payments for ${month} is checked.`)),
  /**
   * A family of a run whose heartbeat is dated too far ahead (C9, R12-FINANCE Minor 6): not reached as far as this
   * browser knows, or on its way when last heard of. Either way it holds Record until a person has checked.
   */
  unsureState: {
    queued: "No answer for it, and whether the run will still send it cannot be told: it holds Record.",
    sending: "Sent, and no answer for it was seen: it may have been recorded.",
  },
  /** The run of this tab, still going (its dialog was closed or left). */
  liveHere: "It is still going in this tab: each family's answer is added here as it comes.",
  /** A run heard from in another tab within 2 minutes (C6 review): it cannot be cleared until it has ended. */
  liveElsewhere: "Each family's answer is added here as it comes. It can be cleared once it has ended, or 2 minutes after it was last heard from.",
  /**
   * A family of a run still going (C8, R11-FINANCE Major 1): not reached yet, or on its way now. The words of
   * `state` for "queued" and "sending" describe a run that has ended, and are said only then.
   */
  liveState: {
    queued: "Not sent yet: the run will send it unless it is stopped.",
    sending: "On its way now: its answer is added here.",
  },
  state: {
    // C8 (R11-FINANCE Major 1): said only once the run has ended (or this tab's run was told to stop). "The run
    // recorded nothing for it", not "nothing was recorded": something else may have recorded it since.
    queued: "Not sent: the run stopped before this family. The run recorded nothing for it.",
    sending: "Sent, and the run was cut before its answer was seen: it may have been recorded.",
    recorded: "Recorded.",
    // C7: also said once a "not recorded" for the same payment was forgotten (answerRunFamilyByKey). C8: and for a
    // family the run left out mid-run because a payment for it was started elsewhere (it sent nothing for it).
    refused: "Not recorded: nothing was written for it.",
    already: "Already recorded: nothing more was recorded.",
    unknown: "No answer: it may have been recorded.",
  } satisfies Record<KeptRunFamilyState, string>,
  /** The same payment is listed in the payments above with the server's answer (C7, R10-FINANCE Minor 2): said once, there. */
  listedAbove: "Sent, and listed with the payments above: its answer is there.",
  clear: "I have checked: clear this list",
  cleared: "Cleared in this browser.",
} as const;

/** Vietnamese drafts of FAMILY_PAYMENT_LEFT_RUN, for review. */
export const FAMILY_PAYMENT_LEFT_RUN_VI = {
  title: "Một đợt Thanh toán hàng loạt chưa được xem kết quả",
  intro: (month: string, at: string, byOther: boolean, life: KeptRunLife = "ended", over?: string) =>
    `Bắt đầu lúc ${at}${byOther ? " bởi một quản trị viên khác" : ""} cho ${month}. `
    + (life === "unsure"
      ? `Đồng hồ của máy tính này đã bị chỉnh trong lúc đợt này chạy, nên không biết được đợt này còn đang chạy hay không. Các gia đình trong đợt chưa thể ghi cho đến khi kiểm tra Khoản đã ghi của ${month}; các gia đình đợt này chưa gửi sẽ được mở lại ${over ? `lúc ${over}` : "2 phút sau lần cuối đợt này ghi lại"}, khi đợt này chắc chắn đã kết thúc.`
      : (life === "elsewhere"
        ? "Đợt này vẫn đang chạy ở một thẻ khác của trình duyệt này, hoặc thẻ đó vừa bị đóng trong 2 phút qua."
        : "Hộp thoại bị đóng hoặc rời đi trước khi hiện kết quả từng khoản.")
      + (life === "ended"
        ? ` Mỗi gia đình đã được gửi sẽ chưa thể ghi cho đến khi kiểm tra Khoản đã ghi của ${month}.`
        : ` Trong khi đợt này chạy, mọi gia đình trong đợt đều chưa thể ghi; khi đợt kết thúc, mỗi gia đình đã được gửi sẽ chưa thể ghi cho đến khi kiểm tra Khoản đã ghi của ${month}.`)),
  unsureState: {
    queued: "Chưa có câu trả lời, và không biết được đợt này còn gửi khoản này hay không: gia đình này chưa thể ghi.",
    sending: "Đã gửi, nhưng chưa thấy câu trả lời: có thể đã được ghi.",
  },
  liveHere: "Đợt này vẫn đang chạy trong thẻ này: câu trả lời của từng gia đình được thêm vào đây khi có.",
  liveElsewhere: "Câu trả lời của từng gia đình được thêm vào đây khi có. Có thể xóa khi đợt này kết thúc, hoặc 2 phút sau lần cuối nghe thấy nó.",
  liveState: {
    queued: "Chưa gửi: đợt này sẽ gửi khoản này trừ khi bị dừng.",
    sending: "Đang gửi: câu trả lời sẽ được thêm vào đây.",
  },
  state: {
    queued: "Chưa gửi: đợt này đã dừng trước gia đình này. Đợt này không ghi gì cho gia đình này.",
    sending: "Đã gửi, nhưng đợt này bị ngắt trước khi thấy câu trả lời: có thể đã được ghi.",
    recorded: "Đã ghi.",
    refused: "Chưa ghi: không có gì được ghi cho khoản này.",
    already: "Đã được ghi trước đó: không ghi thêm gì.",
    unknown: "Không có câu trả lời: có thể đã được ghi.",
  } satisfies Record<KeptRunFamilyState, string>,
  listedAbove: "Đã gửi, và được liệt kê cùng các khoản ở trên: câu trả lời nằm ở đó.",
  clear: "Tôi đã kiểm tra: xóa danh sách này",
  cleared: "Đã xóa trên trình duyệt này.",
} as const;
