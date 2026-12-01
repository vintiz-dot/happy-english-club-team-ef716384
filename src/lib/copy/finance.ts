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
    `For each of the ${n} billed student${n === 1 ? "" : "s"}, worked out now by the tuition function: this month's charge, plus debt carried in, less credit carried in. Recorded's Payable adds up the same from the saved bills (refreshed hourly), so the two can differ until the bills are saved again.`,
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

/**
 * A closed month whose figures moved after the close (C3, R6 Major 1), said in text under the
 * Summary's header and beside each figure, never only in a tooltip. Figures arrive formatted.
 */
export const SINCE_CLOSE = {
  title: (on: string | null) => `Changed since the close${on ? ` on ${on}` : ""}`,
  // C4 (R7 Minor 1): "they differ by what is listed here" held for Collected only. Recorded's
  // Still owed adds bill balances without netting credit, so it never matches Outstanding.
  // `collectedListed`: whether the Total Collected line is in the list above.
  body: (month: string, collectedListed = true) =>
    `Something was recorded or changed for ${month} after it closed (a payment, a lesson or a discount). The Summary shows the closing copy; Finance > Recorded and each child's bill show today's figures.`
    + (collectedListed
      ? " Recorded's Total recorded is today's, so it differs from the closing copy as the Total Collected line above does (once the saved bills are refreshed, hourly)."
      : "")
    + " Recorded's Still owed adds up each bill's balance without taking credit on other bills off, so it is not the same figure as Outstanding, before or after the close.",
  /** One figure: "Total Collected: 13.460.000 ₫ as closed · 13.760.000 ₫ now (+300.000 ₫)". */
  line: (label: string, asClosed: string, now: string, delta: string) => `${label}: ${asClosed} as closed · ${now} now (${delta})`,
  /** Beside Total Collected (the snapshot on screen). */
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
    `${month} has a closing copy, but ${n === 1 ? "a billed child" : `${n} billed children`} could not be priced and ${n === 1 ? "has" : "have"} no row in it, so it cannot be told whether the month is closed for every billed child. The figures below are live and leave ${n === 1 ? "that child" : "them"} out; Net profit is not worked out. Closing waits until every child is priced: read again once the tuition function answers for ${n === 1 ? "that child" : "them"}.`,
  /** In the Close dialog when the Summary has not read the month in this visit (C4, R7 Minor 2). */
  summaryFirstTitle: (month: string) => `Read the Summary for ${month} first`,
  summaryFirst: (month: string) =>
    `Closing needs the Summary's latest read of ${month}: only that read tells whether a billed child could not be priced and would be left out of the closing copy. Open the Summary; Close is offered here as soon as it has read the month.`,
  /** The Summary's read of the month failed (no figures kept from an earlier read). */
  summaryFailedTitle: (month: string) => `The Summary could not read ${month}`,
  summaryFailed: (month: string) =>
    `Closing needs the Summary's read of ${month}, and its last read failed, so whether every billed child was priced is not known. Open the Summary and read it again; Close is offered here as soon as it has read the month.`,
  /** In the Close dialog, when the Summary's last read found this. */
  close: (n: number, month: string) =>
    `Closing is unavailable: the Summary's last read of ${month} found ${n === 1 ? "a billed child" : `${n} billed children`} the tuition function could not price, with no row in the month's closing copy, so whether ${month} is closed is not known. A close now would leave ${n === 1 ? "that child" : "them"} out again. Read the Summary again once every child is priced.`,
} as const;

/**
 * Finance > Recorded's tiles (and Reports > Executive's "Cash in against billed"), worded from
 * monthTotals in src/lib/finance/paymentChecks.ts: over the month's SAVED bills, bill by bill.
 */
export const RECORDED_TILE = {
  recorded: "Recorded as paid on this month's saved bills, added up.",
  /** The month has a closing copy (C3, R6 Major 1): these are today's figures, not the copy's. */
  recordedClosed: "Recorded as paid on this month's saved bills today, added up: anything recorded after the close is in it. Finance > Summary shows the closing copy's Total Collected once that copy covers every billed child.",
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
    `The tuition function answered with an error for ${n === 1 ? "this child" : "these children"}, so every tuition figure below leaves them out: each is smaller by whatever ${n === 1 ? "this child is" : "these children are"} charged and paid. Net profit is not worked out until every child is priced. Nothing was changed.`,
  /** A closed month shown live (Show live), whose closing copy holds every one of them: the net is the copy's. */
  liveOnClosed: (n: number) =>
    `The tuition function answered with an error for ${n === 1 ? "this child" : "these children"}, so the live figures below leave them out. Net profit is the month's closing copy, which includes them. Nothing was changed.`,
  /** The closing copy is on screen and holds every one of them. */
  snapshotHas: (n: number) =>
    `The figures shown are the month's closing copy, which includes ${n === 1 ? "this child" : "them"}. The live figures (Show live) and the drift leave them out. Nothing was changed.`,
  /** The closing copy is on screen but lacks some of them too. */
  snapshotLacks: (missing: number) =>
    `The month's closing copy has no row for ${missing === 1 ? "one of them" : `${missing} of them`} either, so the figures below leave ${missing === 1 ? "that child" : "those children"} out as well, and Net profit is not worked out. Nothing was changed.`,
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
  totalsUnavailable: (n: number) => `Unavailable: ${n} ${n === 1 ? "family is" : "families are"} not fully read`,
  fillNote: "Families whose balances could not be read are left as they are.",
  paymentWaiting: (seconds: number, family: string) =>
    `Waiting ${seconds} s before sending ${family}: the server takes 10 payments a minute. Nothing has been recorded for ${family} yet.`,
  /** Said once to a screen reader when a payment wait starts, and when it ends (C5, R8 Minor 7). */
  paymentWaitStarted: (family: string) => `Waiting before sending ${family}: the server takes 10 payments a minute. Nothing has been recorded for ${family} yet.`,
  paymentWaitEnded: "The wait is over: sending again.",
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
  totalsUnavailable: (n: number) => `Không có số liệu: ${n} gia đình chưa đọc đủ`,
  fillNote: "Các gia đình chưa đọc được số dư được giữ nguyên.",
  paymentWaiting: (seconds: number, family: string) =>
    `Chờ ${seconds} giây rồi gửi ${family}: máy chủ nhận 10 khoản mỗi phút. Chưa có gì được ghi cho ${family}.`,
  paymentWaitStarted: (family: string) => `Đang chờ trước khi gửi ${family}: máy chủ nhận 10 khoản mỗi phút. Chưa có gì được ghi cho ${family}.`,
  paymentWaitEnded: "Hết thời gian chờ: đang gửi lại.",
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
