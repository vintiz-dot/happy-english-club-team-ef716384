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

/** The Summary's definitions, one line each. `n` is the number of billed students the figure covers. */
export const FIGURE = {
  outstanding: "What this month's bills ask for (Expected) less what is recorded as paid on them (Collected), so credit and overpayments are already taken off.",
  collected: (rate: number, n: number) =>
    `${rate}% of expected. The payments recorded on this month's bills of the ${n} billed student${n === 1 ? "" : "s"}.`,
  expected: (n: number) =>
    `For each of the ${n} billed student${n === 1 ? "" : "s"}: this month's charge, plus debt carried in, less credit carried in.`,
  lost: "Students who still owe more than the threshold after this month's payments; the amount is what they still owe.",
  billed: "This month's charges after discounts, before anything carried in.",
  salary: "What Payroll reports for every teacher and assistant this month: worked out now, or the figures paid once payroll is closed.",
  expenditures: "Every expenditure dated this month, less the payroll rows (counted once, under Teacher Salary).",
  excused: "Tuition not charged for lessons marked Excused, each at the child's own lesson price. Not a cost.",
  excusedUnavailable: "Figure unavailable: at least one child's answer did not list its excused lessons.",
  net: "Billed this month less teacher salary and operating costs.",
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
