/**
 * Words for the admin Finance screens (Project Aurelia C1-FIN). English only, as
 * the admin screens are today. Pure: imports nothing, so a test can read it.
 *
 * - FINANCE_GROUPS: the nine Finance views, grouped by job. The `value`s are the
 *   `?sub=` keys and are deep-link contracts (AdminAlerts opens ?sub=audit,
 *   breadcrumbs name them): never rename one.
 * - FIGURE: what each Summary figure adds up, worded from the code that computes
 *   it (src/hooks/useFinanceOverview.ts, src/lib/finance/expenditureSplit.ts,
 *   src/lib/lostLessonsView.ts). A definition says what is counted; it never
 *   states a figure of its own.
 */

export type FinanceView =
  | "summary"
  | "overview"
  | "recorded"
  | "quickpay"
  | "expenditures"
  | "audit"
  | "discounts"
  | "sibling"
  | "bulk";

export interface FinanceViewGroup {
  key: "overview" | "bills" | "in" | "out" | "checks";
  label: string;
  views: Array<{ value: FinanceView; label: string }>;
}

/** By job, in the order a month is worked: see it, bill it, take the money, pay out, check. */
export const FINANCE_GROUPS: FinanceViewGroup[] = [
  { key: "overview", label: "Overview", views: [{ value: "summary", label: "Summary" }] },
  {
    key: "bills",
    label: "Bills",
    views: [
      { value: "overview", label: "Tuition" },
      { value: "bulk", label: "Bulk Download" },
      { value: "discounts", label: "Discounts" },
      { value: "sibling", label: "Siblings" },
    ],
  },
  {
    key: "in",
    label: "Money in",
    views: [
      { value: "recorded", label: "Recorded" },
      { value: "quickpay", label: "Quick Pay" },
    ],
  },
  { key: "out", label: "Money out", views: [{ value: "expenditures", label: "Expenditures" }] },
  { key: "checks", label: "Checks", views: [{ value: "audit", label: "Audit" }] },
];

export function isFinanceView(value: string | null | undefined): value is FinanceView {
  return typeof value === "string" && FINANCE_GROUPS.some((g) => g.views.some((v) => v.value === value));
}

/**
 * The Summary's definitions, one line each. `n` is the number of billed students the figure covers.
 *
 * Summary and Recorded name the same money differently ON PURPOSE (C2, R5 Major 1): the Summary
 * nets every bill together (useFinanceOverview: Expected less Collected; Collected / Expected),
 * Recorded counts bill by bill (paymentChecks monthTotals: each bill's balance still owed, an
 * overpaid bill capped at paid in full). Each definition names its base and points at the other,
 * so a reader never meets two numbers under one name.
 */
export const FIGURE = {
  // Live (an open month, or Show live). C3 (R6 Major 1): "can be higher" held only while both
  // screens read the same bills; Recorded reads the SAVED bills (refreshed hourly), so say both.
  outstanding: "What this month's bills ask for (Expected) less what is recorded as paid on them (Collected), all bills together: one bill's credit or overpayment is taken off another's debt. Recorded's \"Still owed\" adds up each saved bill's balance without that, so it is usually higher; until the saved bills are refreshed (hourly) the two can also differ either way.",
  /** The closing copy is on screen (C3, R6 Major 1): Recorded's figures are today's, so they can differ either way. */
  outstandingSnapshot: "As the closing copy had it: what this month's bills asked for less what was recorded as paid on them when the month closed, all bills together (one bill's credit taken off another's debt). Recorded's \"Still owed\" is today's, bill by bill: higher where credit is not netted, lower where payments came in after the close.",
  collected: (rate: number, n: number) =>
    `${rate}% of Expected, all bills together (an overpayment counts in full). The payments recorded on this month's bills of the ${n} billed student${n === 1 ? "" : "s"}. Recorded's rate counts bill by bill, so it can differ.`,
  collectedSnapshot: (rate: number, n: number) =>
    `${rate}% of Expected, as closed. The payments recorded on this month's bills of the ${n} student${n === 1 ? "" : "s"} in the closing copy, as they stood when the month closed. Recorded's Total recorded is today's, so it also counts anything recorded after the close.`,
  expected: (n: number) =>
    `For each of the ${n} billed student${n === 1 ? "" : "s"}, worked out now by the server: this month's charge, plus debt carried in, less credit carried in. Recorded's Payable adds up the same from the saved bills (refreshed hourly), so the two can differ until the bills are saved again.`,
  expectedSnapshot: (n: number) =>
    `For each of the ${n} student${n === 1 ? "" : "s"} in the closing copy, as it stood at the close: the month's charge, plus debt carried in, less credit carried in. Recorded's Payable is today's, from the saved bills.`,
  /** `threshold` is LOST_REVENUE_THRESHOLD_VND, already formatted. */
  lostLabel: (threshold: string) => `Still owing over ${threshold}`,
  lost: (threshold: string) =>
    `Students who still owe more than ${threshold} after this month's payments, and what they still owe in all. Unpaid, not written off.`,
  billed: "This month's charges after discounts, before anything carried in.",
  /** Payroll did not say whether the month is closed (an older calculate-payroll). */
  salary: "What Payroll reports for every teacher and assistant this month: worked out now, or the figures paid once payroll is closed.",
  /** calculate-payroll answered `locked: true` (C3, R6 Minor 3). */
  salaryLocked: (on: string | null) =>
    `What Payroll paid at the close${on ? ` on ${on}` : ""}: each person's line saved when payroll for this month closed, added up (anyone without a line is counted at today's figure).`,
  /** calculate-payroll answered `locked: false`. */
  salaryOpen: "What Payroll works out now for every teacher and assistant: payroll for this month is not closed, so it can still change.",
  expenditures: "Every expenditure dated this month, less the payroll rows (counted once, under Teacher Salary).",
  excused: "Tuition not charged for lessons marked Excused, each at the child's own lesson price. Not a cost.",
  excusedUnavailable: "Figure unavailable: at least one child's answer did not list its excused lessons.",
  net: "Billed this month less teacher salary and operating costs.",
  /**
   * Under Net when the month is closed (C3, R6 Minor 3: "this figure is from the snapshot"
   * overstated it). `salary` is SOURCE.payrollPaid / payrollNow, or null when Payroll did not say.
   */
  netClosed: (salary: string | null) =>
    `The tuition in this figure is the closing copy's; teacher salary is Payroll's${salary ? ` (${salary})` : ""}, and the operating costs are read now.`,
} as const;

/** The since-close panel's first sentence (C5, R8 Minor 1: the only one shown before "Why"). */
const SINCE_CLOSE_LEAD = (month: string) =>
  `Something was recorded or changed for ${month} after it closed (a payment, a lesson or a discount).`;
/** The rest, behind the panel's "Why" disclosure. */
const SINCE_CLOSE_MORE = (month: string, collectedListed: boolean) =>
  "The Summary shows the closing copy; Finance > Recorded and each child's bill show today's figures."
  + (collectedListed
    ? " Recorded's Total recorded is today's, so it differs from the closing copy as the Total collected line above does (once the saved bills are refreshed, hourly)."
    : "")
  + " Recorded's Still owed adds up each bill's balance without taking credit on other bills off, so it is not the same figure as Outstanding, before or after the close.";

/**
 * A closed month whose figures moved after the close (C3, R6 Major 1), said in text under the
 * Summary's header and beside each figure, never only in a tooltip. Figures arrive formatted.
 */
export const SINCE_CLOSE = {
  title: (on: string | null) => `Changed since the close${on ? ` on ${on}` : ""}`,
  // C4 (R7 Minor 1): "they differ by what is listed here" held for Collected only. Recorded's
  // Still owed adds bill balances without netting credit, so it never matches Outstanding.
  // `collectedListed`: whether the Total collected line is in the list above.
  body: (month: string, collectedListed = true) => `${SINCE_CLOSE_LEAD(month)} ${SINCE_CLOSE_MORE(month, collectedListed)}`,
  /** C5 (R8 Minor 1): the panel shows only this first sentence; the rest sits behind `why`. */
  lead: (month: string) => SINCE_CLOSE_LEAD(month),
  more: (month: string, collectedListed = true) => SINCE_CLOSE_MORE(month, collectedListed),
  why: "Why Recorded shows other figures",
  whyHide: "Hide why Recorded shows other figures",
  /** One figure: "Total collected: 13.460.000 ₫ as closed · 13.760.000 ₫ now (+300.000 ₫)". */
  line: (label: string, asClosed: string, now: string, delta: string) => `${label}: ${asClosed} as closed · ${now} now (${delta})`,
  /** The words around the figures when each figure is drawn on its own (C5, R8 Minor 1: never split from its ₫). */
  asClosedWord: "as closed",
  nowWord: "now",
  /** Beside Total collected (the snapshot on screen). */
  collectedNow: (now: string, up: boolean) =>
    up
      ? `${now} now: a payment was recorded after the close`
      : `${now} now: a payment was taken off or corrected after the close`,
  /** Beside any other figure (the snapshot on screen). */
  otherNow: (now: string) => `${now} now, after changes since the close`,
  /** Beside a live figure when a closed month is shown live (Show live). */
  asClosed: (closed: string) => `${closed} as closed`,
} as const;

/**
 * The month has a closing copy that lacks a billed child who could not be priced
 * (useFinanceOverview `closingNotKnown`, C3, QA-ENGINEERING-3).
 */
export const CLOSING_NOT_KNOWN = {
  badge: "Closing not known",
  title: (month: string) => `Whether ${month} is closed is not known`,
  body: (n: number, month: string) =>
    `${month} has a closing copy, but ${n === 1 ? "a billed child" : `${n} billed children`} could not be priced and ${n === 1 ? "is" : "are"} not in it, so it cannot be told whether the month is closed for every billed child. The figures below are live and leave ${n === 1 ? "that child" : "them"} out; Net profit is not worked out. Closing waits until every child is priced: read again once ${n === 1 ? "that child" : "they"} can be priced.`,
  /** In the Close dialog when the Summary has not read the month in this visit (C4, R7 Minor 2). */
  summaryFirstTitle: (month: string) => `Read the Summary for ${month} first`,
  summaryFirst: (month: string) =>
    `Closing needs the Summary's latest read of ${month}: only that read tells whether a billed child could not be priced and would be left out of the closing copy. Open the Summary; Close is offered here as soon as it has read the month.`,
  /** The Summary's read of the month failed (no figures kept from an earlier read). */
  summaryFailedTitle: (month: string) => `The Summary could not read ${month}`,
  summaryFailed: (month: string) =>
    `Closing needs the Summary's read of ${month}, and its last read failed, so whether every billed child was priced is not known. Open the Summary and read it again; Close is offered here as soon as it has read the month.`,
  /** In the Close dialog, when the Summary's last read found this. C7 (R10 Minor 7): "is not in the closing copy", not "no row". */
  close: (n: number, month: string) =>
    `Closing is unavailable: the Summary's last read of ${month} found ${n === 1 ? "a billed child" : `${n} billed children`} that could not be priced and ${n === 1 ? "is" : "are"} not in the month's closing copy, so whether ${month} is closed is not known. A close now would leave ${n === 1 ? "that child" : "them"} out again. Read the Summary again once every child is priced.`,
} as const;

/**
 * The Close dialog's last count (C8, R11-FINANCE Minor 3): while closing is unavailable it was still a bold
 * "To be saved in the closing copy: 1", counting the very child that cannot be priced. Then it says, quietly, that
 * nothing is saved until the cause is gone. The count itself is unchanged when closing is available.
 */
export const CLOSE_DIALOG_WORDS = {
  toBeSaved: "To be saved in the closing copy",
  toBeSavedBlocked: (why: "unpriced" | "unread") =>
    why === "unpriced" ? "None until every billed child is priced" : "None until the Summary has read this month",
} as const;

/** Vietnamese drafts of CLOSE_DIALOG_WORDS, for review. */
export const CLOSE_DIALOG_WORDS_VI = {
  toBeSaved: "Sẽ lưu vào bản chốt",
  toBeSavedBlocked: (why: "unpriced" | "unread") =>
    why === "unpriced" ? "Chưa lưu gì cho đến khi mọi học sinh có hóa đơn đều được tính giá" : "Chưa lưu gì cho đến khi Tổng quan đọc xong tháng này",
} as const;

/**
 * Finance > Recorded's tiles (and Reports > Executive's "Cash in against billed"), worded from
 * monthTotals in src/lib/finance/paymentChecks.ts: over the month's SAVED bills, bill by bill.
 */
export const RECORDED_TILE = {
  recorded: "Recorded as paid on this month's saved bills, added up.",
  /** The month has a closing copy (C3, R6 Major 1): these are today's figures, not the copy's. */
  recordedClosed: "Recorded as paid on this month's saved bills today, added up: anything recorded after the close is in it. Finance > Summary shows the closing copy's Total collected once that copy covers every billed child.",
  rate: (rate: number) =>
    `${rate}% of Payable, bill by bill: an overpaid bill counts as paid in full, never more. Finance > Summary's rate counts all bills together, so it can differ.`,
  nothingPayable: "Nothing is payable on this month's bills, so there is no rate.",
  received: "Receipts dated in this month, by how they came in. A payment for another month's bill is counted in that month's Recorded, not here.",
  // Source named on both (C3, R6 Major 1 (c)): Payable is the saved bills', Summary's Expected is worked out now.
  payable: "This month's charges, plus debt carried in, less credit carried in, from the saved bills (refreshed hourly). Finance > Summary's Expected works the same out now, so the two can differ until the bills are saved again.",
  stillOwed: "Each bill's balance still owed, added up. Credit on other bills is not taken off: Finance > Summary's \"Outstanding, net of credit\" takes it off, so that figure is usually lower.",
  stillOwedClosed: "Each bill's balance still owed today, added up, without taking credit on other bills off. Where Finance > Summary shows this month's closing copy, its \"Outstanding, net of credit\" can be higher (payments since the close) or lower (credit netted).",
  bills: "This month's saved bills by their label.",
  /** The period on every tile once the month has a closing copy. */
  todayPeriod: (month: string) => `${month}, today`,
  /** One line above the tiles of a month with a closing copy. `on` is "D MMM YYYY" or null. */
  closedLine: (month: string, on: string | null) =>
    `${month} has a closing copy${on ? `, saved ${on}` : ""}. These are today's figures from the saved bills, not that copy: anything recorded after the close is in them. The Summary shows that copy once it covers every billed child; until then it shows live figures.`,
  closedLink: (month: string) => `Summary for ${month}`,
  closedUnknown: (month: string) =>
    `Whether ${month} has a closing copy could not be checked. These are today's figures from the saved bills.`,
  /** A Re-check failed after an earlier read worked (C3, R6 Minor 4). */
  staleTitle: (at: string | null) => (at ? `Shown as read at ${at}; the latest check failed` : "The latest check failed"),
  staleBody: "These totals and checks may be out of date: anything recorded since then is not in them. Nothing was changed.",
} as const;

/**
 * Children the tuition function answered with an error for (calculate-tuition-bulk `{ error: true }`)
 * or did not answer at all (C2, R5 Major 7). useFinanceOverview leaves them out of every live sum.
 */
export const UNPRICED = {
  title: (n: number, of: number, month: string) =>
    `${n} of ${of} billed ${of === 1 ? "child" : "children"} could not be priced for ${month}`,
  /** The live figures are on screen. */
  live: (n: number) =>
    `${n === 1 ? "This child" : "These children"} could not be priced (no answer came back for ${n === 1 ? "this child" : "them"}), so every tuition figure below leaves them out: each is smaller by whatever ${n === 1 ? "this child is" : "these children are"} charged and paid. Net profit is not worked out until every child is priced. Nothing was changed.`,
  /** A closed month shown live (Show live), whose closing copy holds every one of them: the net is the copy's. */
  liveOnClosed: (n: number) =>
    `${n === 1 ? "This child" : "These children"} could not be priced (no answer came back for ${n === 1 ? "this child" : "them"}), so the live figures below leave them out. Net profit is the month's closing copy, which includes them. Nothing was changed.`,
  /** The closing copy is on screen and holds every one of them. */
  snapshotHas: (n: number) =>
    `The figures shown are the month's closing copy, which includes ${n === 1 ? "this child" : "them"}. The live figures (Show live) and the drift leave them out. Nothing was changed.`,
  /** The closing copy is on screen but lacks some of them too. */
  snapshotLacks: (missing: number) =>
    `${missing === 1 ? "One of them is" : `${missing} of them are`} not in the month's closing copy either, so the figures below leave ${missing === 1 ? "that child" : "those children"} out as well, and Net profit is not worked out. Nothing was changed.`,
  namesFailed: "Their names could not be read.",
} as const;

/** The Finance header's actions (C2, R5 Major 9; month in the label as the navigation suite reads it). */
export const FINANCE_ACTIONS = {
  // One name at every width and on the dialog it opens (C3, R6 Minor 6: "Single Family" on a desktop).
  single: "Record a family payment",
  batch: "Batch Payment",
  /**
   * `month` is "October 2026" (C4: was "Oct 2026"). A month with a closing copy says Re-close: the dialog explains what that does.
   * C4 (R7 Minor 2): FinanceTab passes false while the month's closing is "not known", so it says Close.
   */
  close: (month: string, hasCopy: boolean) => `${hasCopy ? "Re-close" : "Close"} ${month}`,
  phonePrimary: "Record a family payment",
  phoneMore: "More",
  phoneMoreLabel: "More finance actions",
} as const;

/**
 * The two family payment dialogs' balance reads (C4, R7-FINANCE Major 2): a calculate-tuition
 * read that failed, or answered without the figure, is said in words, never shown as 0 or
 * "Settled". `names` arrive joined ("Nguyễn Gia Hân and Nguyễn Thảo My").
 */
export const FAMILY_BALANCES = {
  notRead: "Balance not read",
  // C5 (R8 Minor 5): front-desk words, not the system's ("the tuition function").
  why: {
    error: "No answer came back for this child's balance.",
    missing: "The answer came back without this child's balance.",
    limited: "The server asked to wait (too many reads at once) and did not answer in time.",
  },
  readAgain: "Read again",
  reading: "Reading…",
  totalUnavailable: (n: number) =>
    `Unavailable: ${n === 1 ? "one child's balance" : `${n} children's balances`} could not be read`,
  settleAllOff: "Settle All waits until every child's balance is read.",
  previewOff: "No preview until every child's balance is read.",
  recordOff: (names: string) =>
    `Record is off: the balance of ${names} could not be read, so the amount and where any extra goes cannot be checked. Read it again first.`,
  familiesFailedTitle: "The families could not be loaded",
  familiesFailedBody: "No family is listed rather than an empty list. Nothing was changed.",
  familiesNone: "No family has two or more active children.",
  familiesLoading: "Loading families…",
  childrenFailed: "The children of this family could not be loaded. Nothing was changed.",
  // Batch Payment
  progress: (done: number, total: number) => `Reading balances: ${done} of ${total} ${total === 1 ? "child" : "children"}`,
  waiting: (seconds: number) =>
    `Waiting ${seconds} s before reading more: the server answers 30 balance reads a minute. Nothing is skipped.`,
  /** Said once to a screen reader when a read wait starts, and when it ends (C5, R8 Minor 7). */
  waitStarted: "Waiting before reading more balances: the server asked to wait. Nothing is skipped.",
  waitEnded: "The wait is over: reading the balances again.",
  childNotRead: (name: string) => `${name}: could not be read`,
  skippedTitle: (n: number) => `Not sent with this batch (${n})`,
  skippedIntro: "Each family below is left out of Record, with the reason. Nothing is sent for it.",
  skipUnread: (names: string) => `the balance of ${names} could not be read: press Read again on its row to include it`,
  skipZero: "the amount is 0",
  skipNoChildren: "no active children were found",
  skipChildrenFailed: "its children could not be loaded: press Read again on its row",
  /** The same two on Batch's Results step, which has no row to press on (C6, R9 Minor 6). */
  skipUnreadAtResults: (names: string) =>
    `the balance of ${names} could not be read, so it was not sent. Open Batch Payment again to include it once its balance reads`,
  skipChildrenFailedAtResults: "its children could not be loaded, so it was not sent. Open Batch Payment again to include it once they load",
  totalsUnavailable: (n: number) => `Unavailable: ${n} ${n === 1 ? "family is" : "families are"} not fully read`,
  fillNote: "Families whose balances could not be read are left as they are.",
  paymentWaiting: (seconds: number, family: string) =>
    `Waiting ${seconds} s before sending ${family}: the server takes 10 payments a minute. Nothing has been recorded for ${family} yet.`,
  /** Said once to a screen reader when a payment wait starts, and when it ends (C5, R8 Minor 7). */
  paymentWaitStarted: (family: string) => `Waiting before sending ${family}: the server takes 10 payments a minute. Nothing has been recorded for ${family} yet.`,
  paymentWaitEnded: "The wait is over: sending again.",
} as const;

/**
 * Batch Payment's run (C5, R8-FINANCE Major 2 and Minor 3): one run at a time in a tab, stopped
 * before the next family when the dialog is closed or left, and no run while a family in it has
 * a payment kept in flight. `names` arrive joined, with their `count`; `month` in words.
 */
export const FAMILY_BATCH_RUN = {
  // C6 (R9 Minors 1 and 4): what holds a family may be another admin's payment or a run whose
  // results were not seen, and checking Recorded does not lift a payment in flight: words that are
  // true of every cause.
  keptFound: (names: string, count: number, month: string) =>
    `Not started: ${names} ${count === 1 ? "has" : "have"} a payment for ${month} listed at the top of this dialog, sent from this browser and not confirmed here. Check it there first. Nothing was sent.`,
  stillGoing: "Not started: a Batch Payment run is still finishing in this tab. Wait for it to end, then press Record again. Nothing was sent.",
  notReached: "not sent: the run was stopped before this family (the dialog was closed or left)",
  earlierTitle: "A Batch Payment run is still finishing in this tab",
  earlierBody: (done: number, total: number, stopping: boolean) =>
    `${done} of ${total} ${total === 1 ? "family has" : "families have"} an answer. `
    + (stopping ? "It was stopped and ends once the family on its way now has its answer. " : "")
    + "A new run can start when it has ended. Its families and their answers are listed under \"A Batch Payment run whose results were not seen\" until Recorded payments is checked.",
  // C9 (R12-FINANCE Minor 7): each family's balance is read again just before it is sent.
  processing:
    "Keep this page open until every family has an answer. Each family's balance is read again just before it is sent, and a family whose balance changed is not sent. Each payment is kept in this browser before it is sent, so one cut off is asked about the next time a family payment dialog opens. Closing or leaving this dialog stops the run before the next family.",
  /**
   * The one lead of the reasons Record is off, said once above one line per cause (C8, R11-FINANCE Minor 4:
   * "Record is off" was said three times, twice in the reasons and once on the button).
   */
  recordOffLead: "Record is off:",
  /**
   * Why Record is off: families this tab holds (their rows link to Recorded). C11 (R14-FINANCE Major 1): a hold is also made
   * when Record a family payment finds the family's balance fell before it sent, so the words are true of both causes.
   */
  recordOffHeld: (names: string, count: number, month: string) =>
    `${names} ${count === 1 ? "has" : "have"} a payment for ${month} that may already be recorded. Check Recorded payments from the link on ${count === 1 ? "its row" : "their rows"}, or set ${count === 1 ? "its amount" : "their amounts"} to 0.`,
  /**
   * Why Record is off: families with a payment listed at the top (kept in flight, or sent by a run
   * whose results were not seen). C6 (R9 Minor 1): no promise that checking Recorded lifts it.
   */
  recordOffPending: (names: string, count: number, month: string) =>
    `${names} ${count === 1 ? "has" : "have"} a payment for ${month} listed at the top of this dialog. What can be done about ${count === 1 ? "it" : "each"} is said there; or set ${count === 1 ? "its amount" : "their amounts"} to 0.`,
  /** Why Record is off: families a run listed at the top RECORDED (C8, R11-FINANCE Minor 7): check Recorded. */
  recordOffRecordedByRun: (names: string, count: number, month: string) =>
    `${names} ${count === 1 ? "was" : "were"} recorded by the run listed at the top of this dialog: check Recorded payments for ${month}, or set ${count === 1 ? "its amount" : "their amounts"} to 0.`,
  /** Why Record is off: families a run still going in this browser has not answered yet (C8, R11-FINANCE Major 1). */
  recordOffRunElsewhere: (names: string, count: number, month: string) =>
    `${names} ${count === 1 ? "is" : "are"} in a Batch Payment run for ${month} still going in this browser, with no answer for ${count === 1 ? "it" : "them"} yet. Leave ${count === 1 ? "it" : "them"} to that run, or set ${count === 1 ? "its amount" : "their amounts"} to 0.`,
  /** Why Record is off: a run of this tab is still finishing (C6, R9 Major 1: said beside Record, not only at the top). */
  recordOffRunGoing: "A Batch Payment run is still finishing in this tab (see the top of this dialog). A new run can start when it has ended.",
  /**
   * Results: a family the run left out when it reached it (C8, R11 Major 1; C9, R12-FINANCE Minor 2: listed with the
   * results that need checking, each with the Recorded link under it, no longer at the bottom beside the configured
   * skips). The lead, then one of the reasons below. Each reason says what happened; the link says what to do.
   */
  notSentByRun: "Not sent by this run.",
  /** A payment for it had been started elsewhere (Record a family payment in another tab, another admin at this desk, another run). */
  keptMidRunRow: "A payment for it was started elsewhere while this run went (another tab, or another admin at this browser), so this run recorded nothing for it.",
  /**
   * The run stopped because this page was paused for about 2 minutes (a frozen tab, a sleeping laptop): other tabs stop
   * counting a silent run as going, so a family it had not reached may have been recorded by hand (C8).
   */
  pausedMidRunRow: "This page was paused for about 2 minutes, so the run stopped before this family; another tab may have recorded it meanwhile. This run recorded nothing for it.",
  /** The run's own list was cleared in another tab while it went (C9, R12-FINANCE Minor 6): other tabs no longer held its families. */
  clearedMidRunRow: "This run's list was cleared in another tab while it went, so the run stopped before this family; another tab may have recorded it since. This run recorded nothing for it.",
  /**
   * C9 (R12-FINANCE Minor 7): its balance, read again just before the send, is not the one Configure showed: a payment
   * may have been recorded for it elsewhere since (another tab, another browser). `was` and `now` arrive formatted.
   */
  // C10 (R13-FINANCE Minor 4): a payment is one cause of several (a lesson excused or cancelled, a discount decided, the
  // hourly bill refresh), so the words say "may" and name the others. C11 (R14-FINANCE Minor 2): as one sentence.
  balanceChangedRow: (was: string, now: string) =>
    `Its balance changed after this list was read (${was} then, ${now} now), so this run sent nothing for it. A payment recorded elsewhere, a lesson change or a discount change may have moved it. To send it, open Batch Payment again: it reads the balance as it is now.`,
  /** The same when the family's total is unchanged but a child's balance (or a child) is not. */
  balanceMovedRow: "Its children's balances changed after this list was read, so this run sent nothing for it. A payment recorded elsewhere, a lesson change or a discount change may have moved them. To send it, open Batch Payment again: it reads the balances as they are now.",
  /** Its balance could not be read again just before the send: nothing could be confirmed. */
  balanceUnreadRow: "Its balance could not be read again just before sending, so whether it changed since this list was read is not known, and this run sent nothing for it. To send it, open Batch Payment again.",
  /**
   * Results after a rate limit (C9, R12-FINANCE Minor 1): the payments the server asked to wait for are waits, in
   * amber, not red failures, and can be sent again with the same references.
   */
  // C10 (R13-FINANCE Minor 2): "Not recorded yet" beside the red "Not recorded" read as a softer refusal; a wait is a wait.
  waitingTile: "Asked to wait",
  /**
   * C10 (R13-FINANCE Minor 2): families the run reached and did not send have a tile of their own (only when there is one).
   * C11 (R14-FINANCE Minor 6): "Not sent" (the tile broke "Not sent by this / run"); each row says "Not sent by this run.".
   */
  notSentTile: "Not sent",
  /** C11 (R14-FINANCE Minor 6): a recorded row, without its amount (the row shows it once, beside or under the name). */
  recordedRow: (children: number) => `Recorded on ${children === 1 ? "1 child's bill" : `${children} children's bills`}.`,
  /** A waiting row's own lead under the block that explains it (C10, R13-FINANCE Minor 5: the block's sentences were repeated on every row). */
  waitingRow: "Asked to wait.",
  waitingLead: (count: number) =>
    `${count === 1 ? "One payment was" : `${count} payments were`} not recorded yet: the server asked to wait.`,
  /**
   * C10 (R13-FINANCE Minor 5): why, from the rows: the payment limit, a child's balance still being calculated (passed on
   * from calculate-tuition), or both. It said "10 payments a minute" whatever the reason was.
   */
  waitingHow: (count: number, why: "limit" | "calculating" | "both" = "limit") =>
    `${why === "limit" ? "The server takes 10 payments a minute" : why === "calculating" ? "A child's balance was still being calculated" : "The server takes 10 payments a minute, or a child's balance was still being calculated"}, and nothing was recorded for ${count === 1 ? "it" : "them"}. Sending ${count === 1 ? "it" : "them"} again sends the same ${count === 1 ? "payment" : "payments"} with the same ${count === 1 ? "reference" : "references"}, so none can be recorded twice, and each family's balance is read again first.`,
  /**
   * The block above the rows when payments got no answer (C10, R13-FINANCE Minor 8: it promised a send, "before sending
   * them again", when no Retry was offered). The lead, then one of the three: Retry offered; no Retry; every one forgotten in
   * another tab (nothing was sent again). `month` in words.
   */
  noAnswerLead: (count: number) =>
    `${count === 1 ? "One payment" : `${count} payments`} got no answer and may have been recorded.`,
  noAnswerRetry: (count: number, month: string) =>
    `Check each family's payments for ${month} in Finance > Recorded before sending ${count === 1 ? "it" : "them"} again: if a payment is there, do not enter it again. This dialog will not send ${count === 1 ? "that family" : "those families"} for ${month} again until you have opened Recorded from ${count === 1 ? "its row" : "their rows"}, or a Retry below has settled ${count === 1 ? "it" : "them"}.`,
  noAnswerCheck: (count: number, month: string) =>
    `If a payment is in Recorded payments for ${month}, do not enter it again. This dialog will not send ${count === 1 ? "that family" : "those families"} for ${month} again until you have opened Recorded from ${count === 1 ? "its row" : "their rows"}.`,
  noAnswerAllGone: (count: number, month: string) =>
    `Another tab has checked and forgotten ${count === 1 ? "it" : "them"}, so ${count === 1 ? "it was not" : "none was"} sent again. Check Recorded payments for ${month} from ${count === 1 ? "its row" : "each row"}.`,
  waitingIn: (seconds: number, count: number) => `${count === 1 ? "It" : "They"} can be sent again in ${seconds} s.`,
  waitingNow: (count: number) => `${count === 1 ? "It" : "They"} can be sent again now.`,
  /** Said once to a screen reader when the server's wait starts, and when it ends. */
  waitingStarted: "The waiting payments can be sent again once the server's wait is over.",
  waitingEnded: "The waiting payments can be sent again now.",
  sendWaitingAgain: (count: number) => (count === 1 ? "Send the waiting payment again" : `Send the ${count} waiting payments again`),
  /** The same on a phone (C10, R13-FINANCE Minor 7: the long label broke over two lines). */
  sendWaitingAgainShort: (count: number) => (count === 1 ? "Send it again" : `Send ${count} again`),
  /** Sending the waiting again found one of them held or started elsewhere since (the same start check as Record). */
  waitingKeptFound: (names: string, count: number, month: string) =>
    `Not sent again: since this run, a payment for ${names} for ${month} was started elsewhere (another tab, or another admin at this browser) or is waiting to be checked. Nothing was sent. Check Recorded payments for ${month}.`,
  /** One sentence a screen reader hears when Results are shown (C9: the tiles and rows are not announced). */
  resultsSaid: (c: { recorded: number; waiting: number; refused: number; noAnswer: number; already: number; leftOut: number }) =>
    `Results: ${[
      `${c.recorded} recorded`,
      c.waiting ? `${c.waiting} not recorded yet (the server asked to wait)` : "",
      c.refused ? `${c.refused} not recorded` : "",
      c.noAnswer ? `${c.noAnswer} with no answer` : "",
      c.already ? `${c.already} already recorded` : "",
      c.leftOut ? `${c.leftOut} not sent by this run` : "",
    ].filter(Boolean).join(", ")}.`,
  /** The footer's Record while balances are read: no figure yet (C5, R8 Minor 3). */
  recordReading: "Record",
  /** The footer's Record while a hold or a run keeps it off: no figure on a button that cannot be pressed (C7, R10 Minor 3). */
  recordOff: "Record is off",
  recordFamilies: (n: number) => `Record ${n} ${n === 1 ? "family" : "families"}`,
  notSent: (n: number) => `(${n} not sent)`,
  /** Results (C5, R8 Major 4): the total on its own row. */
  recordedInAll: "Recorded in all",
} as const;

/** Vietnamese drafts of FAMILY_BATCH_RUN, for review. */
export const FAMILY_BATCH_RUN_VI = {
  keptFound: (names: string, _count: number, month: string) =>
    `Chưa bắt đầu: ${names} có một khoản cho ${month} được liệt kê ở đầu hộp thoại, gửi từ trình duyệt này và chưa được xác nhận ở đây. Hãy kiểm tra ở đó trước. Chưa gửi gì.`,
  stillGoing: "Chưa bắt đầu: một đợt Thanh toán hàng loạt vẫn đang chạy nốt trong thẻ này. Hãy chờ đợt đó xong rồi bấm Ghi lại. Chưa gửi gì.",
  notReached: "chưa gửi: đợt này đã dừng trước gia đình này (hộp thoại bị đóng hoặc rời đi)",
  earlierTitle: "Một đợt Thanh toán hàng loạt vẫn đang chạy nốt trong thẻ này",
  earlierBody: (done: number, total: number, stopping: boolean) =>
    `${done} / ${total} gia đình đã có câu trả lời. `
    + (stopping ? "Đợt này đã được dừng và sẽ kết thúc khi gia đình đang gửi có câu trả lời. " : "")
    + "Có thể bắt đầu đợt mới khi đợt này kết thúc. Các gia đình của đợt này và câu trả lời được liệt kê trong \"Một đợt Thanh toán hàng loạt chưa được xem kết quả\" cho đến khi kiểm tra Khoản đã ghi.",
  processing:
    "Hãy giữ trang này mở cho đến khi mọi gia đình có câu trả lời. Số dư của mỗi gia đình được đọc lại ngay trước khi gửi, và gia đình nào có số dư đã thay đổi sẽ không được gửi. Mỗi khoản được lưu trong trình duyệt này trước khi gửi, nên khoản nào bị cắt ngang sẽ được hỏi lại lần sau khi mở hộp thoại thanh toán gia đình. Đóng hoặc rời hộp thoại này sẽ dừng đợt gửi trước gia đình tiếp theo.",
  recordOffLead: "Chưa thể ghi:",
  recordOffHeld: (names: string, _count: number, month: string) =>
    `${names} có một khoản cho ${month} có thể đã được ghi. Hãy kiểm tra Khoản đã ghi từ đường dẫn ở dòng của gia đình đó, hoặc đặt số tiền về 0.`,
  recordOffPending: (names: string, _count: number, month: string) =>
    `${names} có một khoản cho ${month} được liệt kê ở đầu hộp thoại. Những gì có thể làm được nói ở đó; hoặc đặt số tiền về 0.`,
  recordOffRecordedByRun: (names: string, _count: number, month: string) =>
    `${names} đã được ghi bởi đợt được liệt kê ở đầu hộp thoại: hãy kiểm tra Khoản đã ghi của ${month}, hoặc đặt số tiền về 0.`,
  recordOffRunElsewhere: (names: string, _count: number, month: string) =>
    `${names} nằm trong một đợt Thanh toán hàng loạt cho ${month} vẫn đang chạy trong trình duyệt này, và chưa có câu trả lời. Hãy để đợt đó xử lý, hoặc đặt số tiền về 0.`,
  recordOffRunGoing: "Một đợt Thanh toán hàng loạt vẫn đang chạy nốt trong thẻ này (xem đầu hộp thoại). Có thể bắt đầu đợt mới khi đợt đó kết thúc.",
  notSentByRun: "Đợt này không gửi khoản này.",
  keptMidRunRow: "Trong khi đợt này chạy, một khoản cho gia đình này đã được bắt đầu ở nơi khác (một thẻ khác, hoặc một quản trị viên khác trên trình duyệt này), nên đợt này không ghi gì cho gia đình này.",
  pausedMidRunRow: "Trang này bị tạm dừng khoảng 2 phút, nên đợt này dừng trước gia đình này; một thẻ khác có thể đã ghi cho gia đình này trong lúc đó. Đợt này không ghi gì cho gia đình này.",
  clearedMidRunRow: "Danh sách của đợt này đã bị xóa ở một thẻ khác trong lúc đợt chạy, nên đợt này dừng trước gia đình này; một thẻ khác có thể đã ghi cho gia đình này sau đó. Đợt này không ghi gì cho gia đình này.",
  balanceChangedRow: (was: string, now: string) =>
    `Số dư của gia đình này đã thay đổi sau khi danh sách được đọc (lúc đó ${was}, bây giờ ${now}), nên đợt này không gửi gì cho gia đình này. Có thể một khoản được ghi ở nơi khác, một thay đổi về buổi học hoặc về giảm giá đã làm thay đổi số dư. Muốn gửi, hãy mở lại Thanh toán hàng loạt: số dư sẽ được đọc như hiện tại.`,
  balanceMovedRow: "Số dư của các con trong gia đình này đã thay đổi sau khi danh sách được đọc, nên đợt này không gửi gì cho gia đình này. Có thể một khoản được ghi ở nơi khác, một thay đổi về buổi học hoặc về giảm giá đã làm thay đổi số dư. Muốn gửi, hãy mở lại Thanh toán hàng loạt: số dư sẽ được đọc như hiện tại.",
  balanceUnreadRow: "Không đọc lại được số dư ngay trước khi gửi, nên không biết số dư có thay đổi từ lúc đọc danh sách hay không, và đợt này không gửi gì cho gia đình này. Muốn gửi, hãy mở lại Thanh toán hàng loạt.",
  waitingTile: "Được yêu cầu chờ",
  notSentTile: "Không gửi",
  recordedRow: (children: number) => `Đã ghi vào hóa đơn của ${children} học sinh.`,
  waitingRow: "Được yêu cầu chờ.",
  waitingLead: (count: number) => `${count} khoản chưa được ghi: máy chủ yêu cầu chờ.`,
  waitingHow: (_count: number, why: "limit" | "calculating" | "both" = "limit") =>
    `${why === "limit" ? "Máy chủ nhận 10 khoản mỗi phút" : why === "calculating" ? "Số dư của một học sinh vẫn đang được tính" : "Máy chủ nhận 10 khoản mỗi phút, hoặc số dư của một học sinh vẫn đang được tính"}, và chưa có gì được ghi cho các khoản này. Gửi lại sẽ gửi đúng các khoản đó với đúng mã của chúng, nên không khoản nào bị ghi hai lần, và số dư của từng gia đình được đọc lại trước.`,
  noAnswerLead: (count: number) => `${count} khoản không có câu trả lời và có thể đã được ghi.`,
  noAnswerRetry: (_count: number, month: string) =>
    `Hãy kiểm tra các khoản của từng gia đình cho ${month} trong Tài chính > Khoản đã ghi trước khi gửi lại: nếu khoản đã có ở đó, đừng nhập lại. Hộp thoại này sẽ không gửi lại các gia đình đó cho ${month} cho đến khi bạn mở Khoản đã ghi từ dòng của gia đình đó, hoặc một lần Thử lại bên dưới đã giải quyết xong.`,
  noAnswerCheck: (_count: number, month: string) =>
    `Nếu khoản đã có trong Khoản đã ghi của ${month}, đừng nhập lại. Hộp thoại này sẽ không gửi lại các gia đình đó cho ${month} cho đến khi bạn mở Khoản đã ghi từ dòng của gia đình đó.`,
  noAnswerAllGone: (_count: number, month: string) =>
    `Một thẻ khác đã kiểm tra và bỏ qua các khoản này, nên không khoản nào được gửi lại. Hãy kiểm tra Khoản đã ghi của ${month} từ từng dòng.`,
  waitingIn: (seconds: number, _count: number) => `Có thể gửi lại sau ${seconds} giây.`,
  waitingNow: (_count: number) => "Có thể gửi lại ngay bây giờ.",
  waitingStarted: "Có thể gửi lại các khoản đang chờ khi hết thời gian chờ của máy chủ.",
  waitingEnded: "Có thể gửi lại các khoản đang chờ ngay bây giờ.",
  sendWaitingAgain: (count: number) => `Gửi lại ${count} khoản đang chờ`,
  sendWaitingAgainShort: (count: number) => `Gửi lại ${count} khoản`,
  waitingKeptFound: (names: string, _count: number, month: string) =>
    `Chưa gửi lại: từ lúc chạy đợt này, một khoản cho ${names} cho ${month} đã được bắt đầu ở nơi khác (một thẻ khác, hoặc một quản trị viên khác trên trình duyệt này) hoặc đang chờ được kiểm tra. Chưa gửi gì. Hãy kiểm tra Khoản đã ghi của ${month}.`,
  resultsSaid: (c: { recorded: number; waiting: number; refused: number; noAnswer: number; already: number; leftOut: number }) =>
    `Kết quả: ${[
      `${c.recorded} đã ghi`,
      c.waiting ? `${c.waiting} chưa được ghi (máy chủ yêu cầu chờ)` : "",
      c.refused ? `${c.refused} không được ghi` : "",
      c.noAnswer ? `${c.noAnswer} không có câu trả lời` : "",
      c.already ? `${c.already} đã được ghi trước đó` : "",
      c.leftOut ? `${c.leftOut} không được gửi trong đợt này` : "",
    ].filter(Boolean).join(", ")}.`,
  recordReading: "Ghi",
  recordOff: "Chưa thể ghi",
  recordFamilies: (n: number) => `Ghi ${n} gia đình`,
  notSent: (n: number) => `(${n} không gửi)`,
  recordedInAll: "Tổng đã ghi",
} as const;

/** Vietnamese drafts of FAMILY_BALANCES, for review (the admin screens show English today). */
export const FAMILY_BALANCES_VI = {
  notRead: "Chưa đọc được số dư",
  why: {
    error: "Không nhận được câu trả lời về số dư của học sinh này.",
    missing: "Câu trả lời không có số dư của học sinh này.",
    limited: "Máy chủ yêu cầu chờ (quá nhiều lượt đọc cùng lúc) và chưa trả lời kịp.",
  },
  readAgain: "Đọc lại",
  reading: "Đang đọc…",
  totalUnavailable: (n: number) => `Không có số liệu: không đọc được số dư của ${n} học sinh`,
  settleAllOff: "\"Trả hết\" chờ đến khi đọc được số dư của mọi học sinh.",
  previewOff: "Chưa có bản xem trước cho đến khi đọc được số dư của mọi học sinh.",
  recordOff: (names: string) =>
    `Chưa thể ghi: không đọc được số dư của ${names}, nên không kiểm tra được số tiền và phần dư sẽ đi đâu. Hãy đọc lại trước.`,
  familiesFailedTitle: "Không tải được danh sách gia đình",
  familiesFailedBody: "Không hiển thị gia đình nào thay vì một danh sách trống. Không có gì bị thay đổi.",
  familiesNone: "Không có gia đình nào có từ hai học sinh đang học trở lên.",
  familiesLoading: "Đang tải danh sách gia đình…",
  childrenFailed: "Không tải được các con của gia đình này. Không có gì bị thay đổi.",
  progress: (done: number, total: number) => `Đang đọc số dư: ${done} / ${total} học sinh`,
  waiting: (seconds: number) =>
    `Chờ ${seconds} giây rồi đọc tiếp: máy chủ chỉ trả lời 30 lượt đọc số dư mỗi phút. Không bỏ sót ai.`,
  waitStarted: "Đang chờ trước khi đọc tiếp số dư: máy chủ yêu cầu chờ. Không bỏ sót ai.",
  waitEnded: "Hết thời gian chờ: đang đọc lại số dư.",
  childNotRead: (name: string) => `${name}: không đọc được`,
  skippedTitle: (n: number) => `Không gửi trong đợt này (${n})`,
  skippedIntro: "Mỗi gia đình dưới đây không được ghi, kèm lý do. Không có gì được gửi cho gia đình đó.",
  skipUnread: (names: string) => `không đọc được số dư của ${names}: bấm Đọc lại ở dòng đó để đưa vào`,
  skipZero: "số tiền là 0",
  skipNoChildren: "không tìm thấy học sinh đang học",
  skipChildrenFailed: "không tải được các con: bấm Đọc lại ở dòng đó",
  skipUnreadAtResults: (names: string) =>
    `không đọc được số dư của ${names}, nên chưa gửi. Mở lại Thanh toán hàng loạt để đưa vào khi đọc được số dư`,
  skipChildrenFailedAtResults: "không tải được các con, nên chưa gửi. Mở lại Thanh toán hàng loạt để đưa vào khi tải được",
  totalsUnavailable: (n: number) => `Không có số liệu: ${n} gia đình chưa đọc đủ`,
  fillNote: "Các gia đình chưa đọc được số dư được giữ nguyên.",
  paymentWaiting: (seconds: number, family: string) =>
    `Chờ ${seconds} giây rồi gửi ${family}: máy chủ nhận 10 khoản mỗi phút. Chưa có gì được ghi cho ${family}.`,
  paymentWaitStarted: (family: string) => `Đang chờ trước khi gửi ${family}: máy chủ nhận 10 khoản mỗi phút. Chưa có gì được ghi cho ${family}.`,
  paymentWaitEnded: "Hết thời gian chờ: đang gửi lại.",
} as const;

/**
 * Record a family payment reads the family's balance again just before it sends (C10, R13-FINANCE Major 1: it sent
 * against the balance read when the family was chosen, so a payment recorded and answered meanwhile in another tab or
 * browser could be recorded twice). Anything but the same balance: nothing is sent, and these say so. `was` / `now` /
 * `amount` arrive formatted (never cut from ₫); `month` in words. The Recorded link sits under the box, so the sentences do
 * not say "check Recorded" twice (R12 Minor 5); the toast, which has no link, says it once.
 *
 * C11 (R14-FINANCE Major 1): the check was one press deep (the next press sent the same amount). Now a FALL (the family, or
 * any child, owes less, or holds more credit: what a payment recorded elsewhere does) holds the family and month exactly as a
 * press with no answer does, until Recorded payments is checked; a fall by exactly the amount typed says first that the
 * payment is very likely already recorded. A RISE or a change of children keeps Record off until the person says they have
 * checked the new balance; the next press then reads the balance again. The amount typed is never changed for the person.
 * R14 Minor 2: "the balances above" (the box sits under them), and one sentence for the causes.
 */
export const FAMILY_PAYMENT_BALANCE = {
  /** The Record button while the balance is read again (nothing is sent yet). */
  checking: "Reading the balance again…",
  /** The family owes less by exactly the amount typed. */
  exactTitle: "Nothing was sent: this payment looks already recorded",
  exact: (amount: string, month: string) =>
    `The family's balance fell by exactly this payment's amount (${amount}) after it was chosen, so it is very likely already recorded, in another tab or by another admin. Record is off for ${month} until you have checked Recorded payments.`,
  fellTitle: "Nothing was sent: the balance fell",
  fell: (was: string, now: string, month: string) =>
    `The family's balance fell after it was chosen (${was} then, ${now} now). A payment recorded elsewhere, a lesson change or a discount change may have lowered it. Record is off for ${month} until you have checked Recorded payments: if this payment is there, do not record it again.`,
  /** A child owes less, or holds more credit, though the family's debt in all did not fall (or a child's could not be read again). */
  fellChild: (month: string) =>
    `A child's balance fell, or a credit grew, after the family was chosen. A payment recorded elsewhere, a lesson change or a discount change may have done it. Record is off for ${month} until you have checked Recorded payments: if this payment is there, do not record it again.`,
  /** Under a fall, when the leftover the preview shows is there (or larger) only because the balance fell. */
  creditNow: (leftover: string) => `With the balance as it is now, ${leftover} of this payment would become credit.`,
  roseTitle: "Nothing was sent: the balance went up",
  rose: (was: string, now: string, amount: string) =>
    `The family's balance went up after it was chosen (${was} then, ${now} now). A lesson change or a discount change may have raised it. The balances above are as they are now; your amount, ${amount}, is as you typed it.`,
  movedTitle: "Nothing was sent: the balance changed",
  /** Every child read both times, nothing owed less, the same in all: the children changed. */
  moved: (amount: string) =>
    `The children or their balances changed after the family was chosen, though what the family owes in all did not. The balances above are as they are now; your amount, ${amount}, is as you typed it.`,
  /** The box's button after a rise or a change: Record comes back on, and its next press reads the balance again. */
  looked: "I have checked the new balance",
  /** The Record button until then (no figure on a button that cannot be pressed). */
  recordOffLook: "Record is off until the new balance is checked",
  /** A press (Enter in a field) before then. */
  lookFirst: "Nothing was sent: check the new balance first, then press \"I have checked the new balance\".",
  unreadTitle: "Nothing was sent: the balance could not be read again",
  /** C11: the balances shown stay as they were at the press, and the next press reads them again and compares (no "Read the balances again": it took a fresh read in without comparing it). */
  unread: "The balance could not be read again just before sending, so whether it changed since the family was chosen is not known. Press Record again: it reads the balance again first, and sends only if nothing changed.",
  /** The toasts (no link in a toast, so they name Recorded payments once). */
  toastExact: (family: string, month: string) =>
    `Nothing was sent: ${family}'s balance fell by exactly this payment's amount, so it is very likely already recorded. Check Recorded payments for ${month}.`,
  toastFell: (family: string, month: string) =>
    `Nothing was sent: ${family}'s balance fell after it was chosen, so this payment may already be recorded. Check Recorded payments for ${month}.`,
  toastLook: (family: string) =>
    `Nothing was sent: ${family}'s balance changed after it was chosen. Check the new balance before recording.`,
  toastUnread: "Nothing was sent: the balance could not be read again just before sending. Press Record again to read it again.",
  /** The family, the month or the payment was changed while its balance was read: the press is dropped. */
  changedWhileReading: "Nothing was sent: the family, the month or the payment was changed while the balance was read. Press Record again.",
  /**
   * The held box when this dialog does not know what held the family: a hold outlives the dialog and reaches Batch Payment,
   * and since C11 a fall holds it as a press with no answer does.
   */
  heldEither: (month: string) =>
    `A payment for this family for ${month} may already be recorded: an earlier press got no clear answer, or the family's balance fell while a payment was being entered.`,
} as const;

/** Vietnamese drafts of FAMILY_PAYMENT_BALANCE, for review. */
export const FAMILY_PAYMENT_BALANCE_VI = {
  checking: "Đang đọc lại số dư…",
  exactTitle: "Chưa gửi gì: khoản này có vẻ đã được ghi",
  exact: (amount: string, month: string) =>
    `Số dư của gia đình đã giảm đúng bằng số tiền của khoản này (${amount}) sau khi được chọn, nên rất có thể khoản này đã được ghi, ở một thẻ khác hoặc bởi một quản trị viên khác. Chưa thể ghi cho ${month} cho đến khi bạn kiểm tra Khoản đã ghi.`,
  fellTitle: "Chưa gửi gì: số dư đã giảm",
  fell: (was: string, now: string, month: string) =>
    `Số dư của gia đình đã giảm sau khi được chọn (lúc đó ${was}, bây giờ ${now}). Có thể một khoản được ghi ở nơi khác, một thay đổi về buổi học hoặc về giảm giá đã làm giảm số dư. Chưa thể ghi cho ${month} cho đến khi bạn kiểm tra Khoản đã ghi: nếu khoản này đã có ở đó, đừng ghi lại.`,
  fellChild: (month: string) =>
    `Số dư của một học sinh đã giảm, hoặc một khoản dư đã tăng, sau khi gia đình được chọn. Có thể một khoản được ghi ở nơi khác, một thay đổi về buổi học hoặc về giảm giá đã gây ra điều đó. Chưa thể ghi cho ${month} cho đến khi bạn kiểm tra Khoản đã ghi: nếu khoản này đã có ở đó, đừng ghi lại.`,
  creditNow: (leftover: string) => `Với số dư hiện tại, ${leftover} của khoản này sẽ thành khoản dư.`,
  roseTitle: "Chưa gửi gì: số dư đã tăng",
  rose: (was: string, now: string, amount: string) =>
    `Số dư của gia đình đã tăng sau khi được chọn (lúc đó ${was}, bây giờ ${now}). Có thể một thay đổi về buổi học hoặc về giảm giá đã làm tăng số dư. Số dư ở trên là số dư hiện tại; số tiền của bạn, ${amount}, vẫn như bạn đã nhập.`,
  movedTitle: "Chưa gửi gì: số dư đã thay đổi",
  moved: (amount: string) =>
    `Các con hoặc số dư của các con đã thay đổi sau khi gia đình được chọn, dù tổng số gia đình còn nợ không đổi. Số dư ở trên là số dư hiện tại; số tiền của bạn, ${amount}, vẫn như bạn đã nhập.`,
  looked: "Tôi đã xem số dư mới",
  recordOffLook: "Chưa thể ghi cho đến khi xem số dư mới",
  lookFirst: "Chưa gửi gì: hãy xem số dư mới trước, rồi bấm \"Tôi đã xem số dư mới\".",
  unreadTitle: "Chưa gửi gì: không đọc lại được số dư",
  unread: "Không đọc lại được số dư ngay trước khi gửi, nên không biết số dư có thay đổi từ lúc chọn gia đình hay không. Hãy bấm Ghi lại: số dư sẽ được đọc lại trước, và chỉ gửi nếu không có gì thay đổi.",
  toastExact: (family: string, month: string) =>
    `Chưa gửi gì: số dư của ${family} đã giảm đúng bằng số tiền của khoản này, nên rất có thể khoản này đã được ghi. Hãy kiểm tra Khoản đã ghi của ${month}.`,
  toastFell: (family: string, month: string) =>
    `Chưa gửi gì: số dư của ${family} đã giảm sau khi được chọn, nên khoản này có thể đã được ghi. Hãy kiểm tra Khoản đã ghi của ${month}.`,
  toastLook: (family: string) =>
    `Chưa gửi gì: số dư của ${family} đã thay đổi sau khi được chọn. Hãy xem số dư mới trước khi ghi.`,
  toastUnread: "Chưa gửi gì: không đọc lại được số dư ngay trước khi gửi. Hãy bấm Ghi lại để đọc lại.",
  changedWhileReading: "Chưa gửi gì: gia đình, tháng hoặc khoản thanh toán đã bị thay đổi trong lúc đọc số dư. Hãy bấm Ghi lại.",
  heldEither: (month: string) =>
    `Một khoản cho gia đình này cho ${month} có thể đã được ghi: một lần bấm trước đó không có câu trả lời rõ ràng, hoặc số dư của gia đình đã giảm trong lúc đang nhập một khoản.`,
} as const;

/** Join names for a sentence: "A", "A and B", "A, B and C". */
export const joinNames = (names: readonly string[]): string =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/**
 * Where a Summary figure came from, said after its month ("November 2026, as closed"):
 * the month's closing copy, a live read, or Payroll's own figure (frozen once payroll closes).
 */
export const SOURCE = {
  snapshot: "as closed",
  live: "live",
  payroll: "from Payroll",
  /** Teacher Salary when calculate-payroll says the month's payroll is closed / open (C3, R6 Minor 3). */
  payrollPaid: "paid at the close",
  payrollNow: "worked out now",
} as const;
