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
  atScheduledLengths: "The same Held and Scheduled lessons, each costed at the length its class is set for.",
} as const;

/** The admin table's columns, in one sentence for the section under the totals. */
export const PAYROLL_COLUMNS =
  "Earned is the held lessons; Projected is the scheduled lessons still to come; Total projected is both; vs schedule is what lessons run at another length than their class's add or save. Every figure is calculate-payroll's.";

/** The admin's month state, in words. `on` is the close date ("2 November 2026") when known. */
export const PAYROLL_PERIOD = {
  checking: "Checking whether this month is closed…",
  // Short: the month-close panel under the header says it in full, with Check again (C2).
  unknown: "Not known whether this month is closed",
  // C11 (R14-FINANCE Minor 8): an en dash; and a closed month's rule is said once, in the month-close panel (it was said here,
  // there and above the totals).
  open: "Open – figures can still change",
  closed: (on: string | null) => `Closed${on ? ` on ${on}` : ""}`,
} as const;

/**
 * The admin Payroll totals in each month state (C2). "unknown" = the
 * payroll_periods read failed, "checking" = it has not answered yet: neither
 * is "open", so neither says the figures are an open month's.
 */
export type PayrollMonthState = "checking" | "unknown" | "open" | "closed";

export const PAYROLL_TOTALS = {
  description: (state: PayrollMonthState, month: string): string =>
    state === "open"
      ? "The month is open: these figures move as lessons are held, cancelled or corrected."
      : state === "closed"
        // C11 (R14-FINANCE Minor 8): none: the month-close panel above says it, and each figure's own period says "worked out today".
        ? ""
        : state === "unknown"
          ? `Whether ${month} is closed could not be checked. If it was, the figures below are worked out today, not what was paid.`
          : `Checking whether ${month} is closed. Until it is known, the figures below may be worked out today rather than what was paid.`,
  /** The period beside a figure worked out by payroll now (every figure but Paid at the close). */
  period: (state: PayrollMonthState, month: string): string =>
    state === "open"
      ? month
      : state === "closed"
        ? `${month}, worked out today`
        : state === "unknown"
          ? `${month}, closing not checked`
          : `${month}, checking whether closed`,
  /** The Earned column heading. */
  earnedColumn: (state: PayrollMonthState): string =>
    state === "open" ? "Earned" : state === "closed" ? "Earned today" : "Earned (closing not checked)",
} as const;

/** The "Paid at the close" total (payrollRows' paidAtClose, summed over the lines the function sent). */
export const PAYROLL_PAID_AT_CLOSE = {
  label: "Paid at the close",
  /** `noLine` = people earning today who had no line when the month closed (calculate-payroll counts them at today's figure). */
  hint: (people: number, month: string, noLine: number) =>
    `The ${people} line${people === 1 ? "" : "s"} saved when ${month} closed, added up. ` +
    (noLine === 0
      ? `Finance > Summary shows this as Teacher Salary for ${month}.`
      : `${noLine} ${noLine === 1 ? "person has" : "people have"} no line from the close: Finance > Summary's Teacher Salary for ${month} also counts them, at the figure worked out today (on ${noLine === 1 ? "their row" : "their rows"} below), so it is higher by that much.`),
  // Closed, people listed, none of them with a frozen line: either nobody had a line when the
  // month closed, or the payroll function deployed predates sending them. The screen cannot tell.
  unavailable:
    "Payroll's answer carries no line from the close for anyone: either nobody had one when the month closed, or the payroll function predates sending them. Not shown as a figure; the month-close panel above lists what was paid.",
  /** Under a person's Earned figure, in a closed month. */
  perRow: "paid at the close",
  noLineRow: "no line at the close",
} as const;

/**
 * A month outside this month and the five before it, opened from the address (C3,
 * QA-ENGINEERING-3): read-only. Payroll rows booked before 21 Oct 2026 carry no
 * source_key (20261021092000), so booking such a month again adds a second set of
 * payroll costs instead of updating the first.
 */
// C11 (R14-FINANCE Minor 8): "this month" read as the month on screen (May 2026); it is the current month, named.
export const PAYROLL_READ_ONLY = (current: string) =>
  `Read only: booking, closing, reopening and carrying are offered for the current month (${current}) and the five before it. Booking an older month again could add a second set of payroll costs (payroll booked before the 21 Oct 2026 change may carry no key to update). The CSV is available.`;

/** Why Add to Expenditures / Export CSV are not offered right now (null = they are). */
export function payrollActionsNote(o: {
  loading: boolean;
  failed: boolean;
  refetching: boolean;
  periodKnown: boolean;
  periodFailed: boolean;
  closed: boolean;
  anyEarned: boolean;
  /** Not this month or one of the five before it (C3, QA-ENGINEERING-3): read-only. */
  outsideWindow?: boolean;
  /** The current month in words ("December 2026"), named in the read-only note (C11). */
  currentMonth?: string;
}): string | null {
  if (o.loading) return "Booking and the CSV wait until payroll has worked the month out.";
  if (o.failed) return "Booking and the CSV are off: payroll could not be calculated for this month.";
  if (o.refetching) return "Booking and the CSV wait while payroll works the month out again.";
  if (o.outsideWindow) return PAYROLL_READ_ONLY(o.currentMonth ?? "this month");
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
  // The panel's title already says it could not check; the body says what that stops (R5 m6).
  periodUnknown: (month: string) =>
    `Closing, reopening and carrying a correction for ${month} are unavailable until it is known.`,
  linesChecking: (month: string) => `Reading what was paid when ${month} closed…`,
  // Worded for what failed: this panel's own read of each person's line (C3, R6 Minor 2). Paid
  // at the close below comes from Payroll's own answer and can still be shown.
  linesFailedTitle: "Each person's line from the close could not be read here",
  linesFailed: (month: string) =>
    `This panel's read of each person's line from when ${month} closed failed, so no difference per person is shown and nothing can be carried. This does not mean nothing has moved. Paid at the close, below, is Payroll's own answer, not this read.`,
  nothingEarned: (month: string) => `Nothing is earned in ${month} yet, so there is nothing to close.`,
  /** A month outside the six (C3, QA-ENGINEERING-3): no close, reopen or carry here. C11: the current month named. */
  readOnly: (month: string, current: string) =>
    `${month} is shown read-only: closing, reopening and carrying a correction are offered here for the current month (${current}) and the five before it.`,
  /** In the differences panel of such a month: the note above already says why (C5, R7 Minor 6: it was said twice). */
  readOnlyCarry: "Not carried from here: see the read-only note above.",
  /** Under the differences of a closed month (C11, R14-FINANCE Minor 8: it said "is paid in" before anything was carried). */
  keeps: (month: string) => `${month} keeps what it was paid at.`,
  carryTo: (month: string) => `Carry it to pay the difference in ${month}.`,
  /** The reopen reason's example (C11: "Closed the wrong month" read as typed text beside a Reopen that was off). */
  reopenExample: "e.g. Closed the wrong month",
  /**
   * C11 (R14-FINANCE Minor 8): Close is offered for the month still running (the close rule is unchanged; whether to refuse
   * it is the owner's call). Said plainly before the button and in the dialog: what the figure leaves out and where it goes.
   */
  notEndedPanel: (month: string) => `${month} has not ended: lessons still to come are not in this figure.`,
  notEndedTitle: (month: string) => `${month} has not ended`,
  notEnded: (lessons: number | null, amount: string | null, correctionMonth: string) =>
    lessons !== null && lessons > 0 && amount !== null
      ? `${lessons} ${lessons === 1 ? "lesson is" : "lessons are"} still scheduled (${amount}) and not in this figure. Each one held after you close shows as a difference to carry into ${correctionMonth}.`
      : `A lesson held or corrected after you close is not in this figure; each shows as a difference to carry into ${correctionMonth}.`,
  closeButton: (month: string, early: boolean) => (early ? `Close ${month} early` : `Close ${month}`),
  keepOpen: "Keep it open",
  closing: (amount: string, staff: number) =>
    `Closing records ${amount} against ${staff} ${staff === 1 ? "member" : "members"} of staff and books it to expenditures once.`,
} as const;

/** Vietnamese drafts of the C11 month-close words, for review (the admin screens show English today). */
export const PAYROLL_LOCK_VI = {
  keeps: (month: string) => `${month} giữ nguyên số đã trả.`,
  carryTo: (month: string) => `Chuyển sang để trả phần chênh lệch vào ${month}.`,
  reopenExample: "Ví dụ: Đã khóa nhầm tháng",
  notEndedPanel: (month: string) => `${month} chưa kết thúc: các buổi học sắp tới chưa có trong số này.`,
  notEndedTitle: (month: string) => `${month} chưa kết thúc`,
  notEnded: (lessons: number | null, amount: string | null, correctionMonth: string) =>
    lessons !== null && lessons > 0 && amount !== null
      ? `Còn ${lessons} buổi học đã lên lịch (${amount}) chưa có trong số này. Mỗi buổi được dạy sau khi khóa sẽ hiện là phần chênh lệch cần chuyển sang ${correctionMonth}.`
      : `Buổi học được dạy hoặc sửa sau khi khóa chưa có trong số này; mỗi buổi sẽ hiện là phần chênh lệch cần chuyển sang ${correctionMonth}.`,
  closeButton: (month: string, early: boolean) => (early ? `Khóa ${month} sớm` : `Khóa ${month}`),
  keepOpen: "Giữ tháng mở",
  closing: (amount: string, staff: number) => `Khóa sẽ ghi ${amount} cho ${staff} nhân viên và ghi vào chi phí một lần.`,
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
    "Lessons were corrected after this month closed, so per-lesson and per-day amounts are not shown: they are worked out again today and would not add up to what you were paid. Earned is what was paid.",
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
