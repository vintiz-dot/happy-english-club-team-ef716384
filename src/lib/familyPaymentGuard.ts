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
 * admin who sent it (C5): no name and no memo. Only that admin's entries are read, and signing out forgets them.
 * Falls back to this tab's sessionStorage where localStorage is refused. The holds stay per tab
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
// C5 (R8-FINANCE Major 1): an entry belongs to the admin who sent it (`userId`). Only that
// admin's entries are read and shown, and signing out forgets them (useAuth signOut ->
// forgetSignedOutPayments). An entry is offered "Send again" only while it is young
// (IN_FLIGHT_SEND_AGAIN_MS, 30 minutes): after that a payment may have been entered another
// way (the Tuition page, another admin), which no key can tell, so it only says when it was
// sent and points to Recorded payments. An entry older than IN_FLIGHT_MAX_AGE_MS (3 days) is
// dropped on read. An entry written by the build before owners (04363938, no `userId`) is
// shown to the admin who opens a dialog only in that older form: never Send again.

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
    && (e.userId === undefined || (typeof e.userId === "string" && e.userId !== "" && e.userId.length <= 100));
};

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

/** Keep the list; none left = the key is removed. Never throws. */
export function writeInFlight(storage: GuardStorage | null | undefined, list: readonly InFlightPayment[]): void {
  if (!storage) return;
  try {
    if (list.length === 0) storage.removeItem(FAMILY_PAYMENT_IN_FLIGHT_STORE);
    else storage.setItem(FAMILY_PAYMENT_IN_FLIGHT_STORE, JSON.stringify(list.map((e) => ({
      key: e.key, familyId: e.familyId, month: e.month, amount: e.amount, method: e.method,
      occurredAt: e.occurredAt, ...(e.leftoverHandling ? { leftoverHandling: e.leftoverHandling } : {}),
      memo: e.memo, sentAt: e.sentAt, ...(e.userId ? { userId: e.userId } : {}),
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

/** Forget every entry `userId` sent (sign-out). Other admins' entries stay. Never throws. */
export function forgetInFlightOf(storage: GuardStorage | null | undefined, userId: string | null | undefined, now: number = Date.now()): void {
  if (!storage || !userId) return;
  writeKept(storage, readAllInFlight(storage).filter((e) => e.userId !== userId), now);
}

/**
 * The one call useAuth's signOut makes (C5, R8 Major 1): the signed-out admin's payments in
 * flight are forgotten in this browser, so the next person at the desk is never offered them.
 */
export function forgetSignedOutPayments(userId: string | null | undefined): void {
  forgetInFlightOf(inFlightStorage(), userId);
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
}

let batchRun: BatchRunState | null = null;
const batchRunListeners = new Set<() => void>();
const tellBatchRun = () => batchRunListeners.forEach((listener) => {
  try { listener(); } catch { /* a listener's own trouble */ }
});

/** The run going in this tab, or null. */
export const currentBatchRun = (): BatchRunState | null => batchRun;

/** Start a run, or answer false when one is still going in this tab (nothing is started then). */
export function startBatchRun(month: string, familyIds: readonly string[]): boolean {
  if (batchRun) return false;
  batchRun = { month, familyIds: [...familyIds], done: 0, stopping: false };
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

// ------------------------------------------------------------------------------------- words

/**
 * The words for a payment found in flight when a dialog opens. `month` in words, `amount`
 * formatted, `at` "16:42, 30 Nov 2026". C5 (R8 Major 1 and Minor 5): no promise about the
 * money that the key cannot keep. The key keeps THIS payment from being recorded twice; a
 * payment entered another way since is not known here, so Recorded payments comes first.
 */
export const FAMILY_PAYMENT_PENDING = {
  title: "Payments you sent with no confirmed answer",
  intro: "Each was sent from this browser, and its answer was not seen: the page was closed, reloaded or left, or it is still on its way in another tab. The server is asked about each one by its own reference before anything else is sent.",
  line: (family: string, amount: string, month: string, at: string | null) =>
    `${family}: ${amount} for ${month}${at ? `, sent at ${at}` : ""}`,
  asking: "Asking the server whether it was recorded…",
  recorded: "Recorded. Nothing more to do: it is on the bills.",
  deleted: "It was recorded and has been deleted since, so nothing is outstanding. If it is still owed, record it as a new payment.",
  notRecorded: "Not recorded under its own reference.",
  unknown: "The server could not say whether it was recorded.",
  /** Under a young not-recorded / unknown entry: what Send again does and does not know. */
  sendAgainTruth: (month: string) =>
    `Sending it again sends this exact payment, which the server records at most once. A payment for this family entered separately since (on the Tuition page, or by another admin) would not be detected: check Recorded payments for ${month} first.`,
  notConfirmed: (month: string) =>
    `Whether it was recorded could not be confirmed, so it is not sent again from here. Check Recorded payments for ${month} before entering it again.`,
  /** An entry past the window (30 minutes): no Send again. `at` is "16:42, 30 Nov 2026". */
  aged: (at: string) => `Sent at ${at}, not confirmed.`,
  agedHow: (family: string, month: string) =>
    `It is too long ago to send again from here: the money may have been entered another way since. Check Recorded payments for ${family}, ${month}. If it is there, or you have entered it, forget this one.`,
  sendAgain: (amount: string) => `Send ${amount} again`,
  sending: "Sending again…",
  askAgain: "Ask again",
  /** Forget one entry, by its own key, after the person has looked at Recorded. */
  forget: "I have checked: forget this",
  forgotten: "Forgotten in this browser. Record is on again for this family and month.",
  /** Send again pressed after the window passed while the dialog was open. */
  tooOld: "Too long ago to send again from here. Check Recorded payments first.",
  /** Under an entry written before entries had an owner (04363938). `window` is "30 minutes". */
  ownerless: (window: string) =>
    `Sent before payments in flight were kept per admin, so it is shown without Send again. Send again is offered only within ${window} of sending, to the admin who sent it.`,
  /** The function asked to wait (429, answered before anything is read): asked again after. */
  waiting: (seconds: number) => `The server asked to wait ${seconds} s; it is asked again after that. Nothing was sent.`,
  memoDropped: "The memo typed for it was not kept, so it goes without one.",
  /** On a held row or Record button whose family and month has a payment in flight. */
  holdsRecord: (family: string, month: string) =>
    `Record is off for ${family}, ${month}: a payment you sent for it has no confirmed answer yet. It is listed at the top of this dialog.`,
  /** The prompt the browser shows on leaving while a payment is on its way (most browsers show their own words). */
  leaveWarning: "A payment is being sent. Leaving now may lose its answer.",
} as const;

/** Vietnamese drafts of FAMILY_PAYMENT_PENDING, for review (the admin screens show English today). */
export const FAMILY_PAYMENT_PENDING_VI = {
  title: "Các khoản bạn đã gửi nhưng chưa có xác nhận",
  intro: "Mỗi khoản được gửi từ trình duyệt này nhưng chưa thấy câu trả lời: trang bị đóng, tải lại hoặc rời đi, hoặc khoản đó vẫn đang được gửi ở một thẻ khác. Hệ thống hỏi máy chủ về từng khoản bằng mã riêng của nó trước khi gửi gì thêm.",
  line: (family: string, amount: string, month: string, at: string | null) =>
    `${family}: ${amount} cho ${month}${at ? `, gửi lúc ${at}` : ""}`,
  asking: "Đang hỏi máy chủ xem khoản này đã được ghi chưa…",
  recorded: "Đã ghi. Không cần làm gì thêm: khoản này đã có trên hóa đơn.",
  deleted: "Khoản này đã được ghi rồi bị xóa sau đó, nên không còn gì tồn đọng. Nếu vẫn còn nợ, hãy ghi như một khoản mới.",
  notRecorded: "Chưa được ghi theo mã riêng của khoản này.",
  unknown: "Máy chủ không trả lời được khoản này đã ghi hay chưa.",
  sendAgainTruth: (month: string) =>
    `Gửi lại sẽ gửi đúng khoản này, và máy chủ chỉ ghi nó tối đa một lần. Một khoản cho gia đình này được nhập riêng sau đó (ở trang Học phí, hoặc bởi quản trị viên khác) sẽ không được phát hiện: hãy kiểm tra Khoản đã ghi của ${month} trước.`,
  notConfirmed: (month: string) =>
    `Không xác nhận được khoản này đã ghi hay chưa, nên không gửi lại từ đây. Hãy kiểm tra Khoản đã ghi của ${month} trước khi nhập lại.`,
  aged: (at: string) => `Gửi lúc ${at}, chưa được xác nhận.`,
  agedHow: (family: string, month: string) =>
    `Đã quá lâu để gửi lại từ đây: số tiền có thể đã được nhập theo cách khác. Hãy kiểm tra Khoản đã ghi của ${family}, ${month}. Nếu đã có, hoặc bạn đã nhập, hãy bỏ qua khoản này.`,
  sendAgain: (amount: string) => `Gửi lại ${amount}`,
  sending: "Đang gửi lại…",
  askAgain: "Hỏi lại",
  forget: "Tôi đã kiểm tra: bỏ qua khoản này",
  forgotten: "Đã bỏ qua trên trình duyệt này. Có thể ghi lại cho gia đình và tháng này.",
  tooOld: "Đã quá lâu để gửi lại từ đây. Hãy kiểm tra Khoản đã ghi trước.",
  ownerless: (window: string) =>
    `Khoản này được gửi trước khi các khoản đang gửi được lưu theo từng quản trị viên, nên không có nút Gửi lại. Nút Gửi lại chỉ có trong vòng ${window} sau khi gửi, cho đúng người đã gửi.`,
  waiting: (seconds: number) => `Máy chủ yêu cầu chờ ${seconds} giây; sau đó sẽ hỏi lại. Chưa gửi gì.`,
  memoDropped: "Ghi chú đã nhập cho khoản này không được lưu, nên khoản được gửi không kèm ghi chú.",
  holdsRecord: (family: string, month: string) =>
    `Chưa thể ghi cho ${family}, ${month}: một khoản bạn đã gửi cho gia đình này chưa có xác nhận. Khoản đó được liệt kê ở đầu hộp thoại.`,
  leaveWarning: "Một khoản thanh toán đang được gửi. Rời trang lúc này có thể mất câu trả lời.",
} as const;
