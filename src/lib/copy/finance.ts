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
  outstanding: "What this month's bills ask for (Expected) less what is recorded as paid on them (Collected), all bills together: one bill's credit or overpayment is taken off another's debt. Recorded's \"Still owed\" adds up each bill's balance without that, so it can be higher.",
  collected: (rate: number, n: number) =>
    `${rate}% of Expected, all bills together (an overpayment counts in full). The payments recorded on this month's bills of the ${n} billed student${n === 1 ? "" : "s"}. Recorded's rate counts bill by bill, so it can differ.`,
  expected: (n: number) =>
    `For each of the ${n} billed student${n === 1 ? "" : "s"}: this month's charge, plus debt carried in, less credit carried in.`,
  /** `threshold` is LOST_REVENUE_THRESHOLD_VND, already formatted. */
  lostLabel: (threshold: string) => `Still owing over ${threshold}`,
  lost: (threshold: string) =>
    `Students who still owe more than ${threshold} after this month's payments, and what they still owe in all. Unpaid, not written off.`,
  billed: "This month's charges after discounts, before anything carried in.",
  salary: "What Payroll reports for every teacher and assistant this month: worked out now, or the figures paid once payroll is closed.",
  expenditures: "Every expenditure dated this month, less the payroll rows (counted once, under Teacher Salary).",
  excused: "Tuition not charged for lessons marked Excused, each at the child's own lesson price. Not a cost.",
  excusedUnavailable: "Figure unavailable: at least one child's answer did not list its excused lessons.",
  net: "Billed this month less teacher salary and operating costs.",
} as const;

/**
 * Finance > Recorded's tiles (and Reports > Executive's "Cash in against billed"), worded from
 * monthTotals in src/lib/finance/paymentChecks.ts: over the month's SAVED bills, bill by bill.
 */
export const RECORDED_TILE = {
  recorded: "Recorded as paid on this month's saved bills, added up.",
  rate: (rate: number) =>
    `${rate}% of Payable, bill by bill: an overpaid bill counts as paid in full, never more. Finance > Summary's rate counts all bills together, so it can differ.`,
  nothingPayable: "Nothing is payable on this month's bills, so there is no rate.",
  received: "Receipts dated in this month, by how they came in. A payment for another month's bill is counted in that month's Recorded, not here.",
  payable: "This month's charges, plus debt carried in, less credit carried in.",
  stillOwed: "Each bill's balance still owed, added up. Credit on other bills is not taken off: Finance > Summary's \"Outstanding, net of credit\" takes it off, so that figure can be lower.",
  bills: "This month's saved bills by their label.",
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
  single: "Single Family",
  batch: "Batch Payment",
  /** `month` is "Oct 2026". A month with a closing copy says Re-close: the dialog explains what that does. */
  close: (month: string, hasCopy: boolean) => `${hasCopy ? "Re-close" : "Close"} ${month}`,
  phonePrimary: "Record a family payment",
  phoneMore: "More",
  phoneMoreLabel: "More finance actions",
} as const;

/**
 * Where a Summary figure came from, said after its month ("November 2026, as closed"):
 * the month's closing copy, a live read, or Payroll's own figure (frozen once payroll closes).
 */
export const SOURCE = {
  snapshot: "as closed",
  live: "live",
  payroll: "from Payroll",
} as const;
