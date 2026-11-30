/**
 * Words for the payroll screens (admin Payroll, the teacher's own payroll page,
 * the admin's view of one teacher) and for Reports / Reports > Checks
 * (Project Aurelia C1 FIN-PAY-REP). English only, as these staff screens are
 * today. Pure: imports nothing, so a test can read it.
 *
 * A definition says what a figure counts, worded from the code that decides it:
 *   - supabase/functions/calculate-payroll/index.ts (totalAmountActual = the
 *     month's Held lessons, totalAmountProjected = Held + Scheduled,
 *     totalAmountExpectedProjected = the same lessons at the class's set
 *     length, lostIncome = the Canceled lessons, display only);
 *   - src/lib/payrollSessions.ts (Held is paid; Held + Scheduled is projected);
 *   - src/lib/payrollRows.ts / src/lib/teacherPayrollView.ts (still to come =
 *     projected less earned; a closed month's admin figures are the `live` ones,
 *     the teacher's are the frozen ones).
 * It never states a figure of its own and never prices anything.
 */

/** What each admin Payroll figure counts. */
export const PAYROLL_FIGURE = {
  earned: "Lessons marked Held, each priced at the pay rate in force on its own date. An assistant marked absent is not paid for that lesson.",
  totalProjected: "Held and Scheduled lessons of the month, priced the same way.",
  stillToCome: "Total projected less earned: the Scheduled lessons not held yet.",
  atScheduledLengths: "The same Held and Scheduled lessons, each costed at the length its class is set for.",
  vsSchedule: "Total projected less the figure at scheduled lengths: what lessons run at another length add or save.",
} as const;

/** The admin table's columns, in one sentence for the section under the totals. */
export const PAYROLL_COLUMNS =
  "Earned is the held lessons; Projected is the scheduled lessons still to come; Total Projected is both; vs schedule is what lessons run at another length than their class's add or save. Every figure is calculate-payroll's.";

/** Why a figure on a closed month's admin screen is today's and not the paid one. */
export const PAYROLL_CLOSED_LIVE = "worked out today, not the figures as closed";

/** The admin's month state, in words. `on` is the close date ("2 November 2026") when known. */
export const PAYROLL_PERIOD = {
  checking: "Checking whether this month is closed…",
  unknown: "Could not check whether this month is closed",
  open: "Open - figures can still change",
  closed: (on: string | null) =>
    `Closed${on ? ` on ${on}` : ""}. The figures below are worked out today; what was paid at the close, and any difference, is in the month-close panel`,
} as const;

/** Why Add to Expenditures / Export CSV are not offered right now (null = they are). */
export function payrollActionsNote(o: {
  loading: boolean;
  failed: boolean;
  refetching: boolean;
  periodKnown: boolean;
  periodFailed: boolean;
  closed: boolean;
  anyEarned: boolean;
}): string | null {
  if (o.loading) return "Booking and the CSV wait until payroll has worked the month out.";
  if (o.failed) return "Booking and the CSV are off: payroll could not be calculated for this month.";
  if (o.refetching) return "Booking and the CSV wait while payroll works the month out again.";
  if (o.periodFailed) return "Booking is off until it is known whether this month is closed. The CSV is available.";
  if (!o.periodKnown) return "Booking waits until it is known whether this month is closed.";
  if (o.closed) return "Booking is off: the month is closed, and closing booked its payroll once. The CSV is available.";
  if (!o.anyEarned) return "Nothing is earned in this month yet, so there is nothing to book. The CSV is available.";
  return null;
}

/** The month-close panel. */
export const PAYROLL_LOCK = {
  driftExplained: (month: string) =>
    `This list compares what each person was paid when ${month} closed with what payroll works out for them today. A difference comes from lessons or attendance corrected after the close; nothing here changes until you carry it.`,
  periodChecking: (month: string) => `Checking whether ${month} is closed…`,
  periodUnknown: (month: string) =>
    `Could not check whether ${month} is closed, so closing, reopening and carrying a correction are unavailable until it is known.`,
  linesChecking: (month: string) => `Reading what was paid when ${month} closed…`,
  linesFailed: (month: string) =>
    `What was paid when ${month} closed could not be read, so no difference is shown and nothing can be carried. This does not mean nothing has moved.`,
  nothingEarned: (month: string) => `Nothing is earned in ${month} yet, so there is nothing to close.`,
} as const;

/** The teacher's own statement (and the admin's view of one teacher). */
export const TEACHER_PAY_FIGURE = {
  held: "Lessons marked Held this month.",
  hours: "The length of those lessons, as payroll counts it.",
  earnedOpen: "Your held lessons, each priced at the rate in force on its own date.",
  earnedClosed: "What this month was paid at when payroll closed it.",
  projected: "Earned plus the lessons still on your timetable this month, priced the same way. In a closed month the lessons still to come are worked out today.",
  lost: "Lessons cancelled this month, priced as payroll would have paid them. Not part of your pay.",
} as const;

/** The same definitions, worded for the admin looking at one teacher. */
export const PROFILE_PAY_FIGURE = {
  projected: "Held and Scheduled lessons of the month, each priced at the rate in force on its own date.",
  earnedOpen: "Held lessons only, priced the same way.",
  earnedClosed: "What this teacher was paid when the month closed.",
} as const;

/** A closed month whose lessons were corrected after the close (teacherPayrollView: perSessionAvailable false). */
export const WITHHELD = {
  teacher:
    "Lessons were corrected after this month closed, so per-lesson and per-day amounts are not shown: they are worked out again today and would not add up to what you were paid. Amount Earned is what was paid.",
  admin:
    "Lessons were corrected after this month closed, so per-lesson amounts are not shown: they are worked out again today and would not add up to what was paid. The earned total is what was paid; the difference is in the month-close panel on Payroll.",
  short: "Per-lesson amounts are not shown for this closed month (see the note above).",
} as const;

/** Reports: what each view answers, said once at its top. */
export const REPORT_VIEW = {
  executive: "The school's month on one screen, in VND: what was billed and recorded, profit and margin, and the last six months.",
  top: "School-wide detail for one month: cancelled lessons, excused absences, payments and each class's finance.",
  forensic: "Every payment of a month traced to its bills and ledger, and each child's account in full.",
  checks: "What is wrong now and the button that fixes it. The red count in the menu is the length of this list.",
} as const;

/** Reports > Checks: the order the problems list is in (buildProblems: money first, oldest month first). */
export const CHECKS_ORDER =
  "Listed in the order to work them: bills first, oldest month first; then changes whose bills were not worked out again; then attendance marks the record contradicts.";
