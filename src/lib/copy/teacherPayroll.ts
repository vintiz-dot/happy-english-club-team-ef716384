/**
 * The teacher's payroll statement, in words (C9 TCH, R12-TEACHER N2). Staff only, English only (the page carries no
 * Vietnamese). Pure: imports nothing, so `scripts/pgtest/teacher-pages-c1.test.mjs` reads it without a build.
 *
 * Every figure on the statement is calculate-payroll's (teacherPayrollView); a figure it did not send reads "Figure
 * unavailable", never a browser price. The statement's description says once WHY, and names only what is missing: C8's
 * "Payroll did not send this month's amounts" stood over a Lost income of 270.000 ₫ that payroll did send, so the
 * teacher had to guess whether that amount was real.
 */

/** Which of the statement's amounts payroll did not send (true = missing). */
export interface PayrollAmountsMissing {
  /** Earned (`totalAmountActual`, or the frozen line in a closed month). */
  earned: boolean;
  /** The amount of the lessons still scheduled (from `totalAmountProjected`). */
  scheduled: boolean;
  /** Lost income (`lostIncome`, absent when the cancelled lessons could not be read). */
  lost: boolean;
}

/**
 * The one sentence after the statement's description, or null when every amount came. "Projected for the month" is
 * Earned plus the scheduled lessons' amount, so it is unavailable whenever either is: said as a consequence, never as
 * something payroll failed to send (it does not send that total as such).
 */
export function payrollMissingSentence(m: PayrollAmountsMissing): string | null {
  if (m.earned && m.scheduled && m.lost) return "Payroll did not send this month's amounts; they show here once it does.";
  const items = [
    m.earned ? "your earned amount" : null,
    m.scheduled ? "the amount of your scheduled lessons" : null,
    m.lost ? "your lost income" : null,
  ].filter((x): x is string => x !== null);
  if (items.length === 0) return null;
  const list = items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
  const projectedToo = m.earned || m.scheduled;
  const things = items.length + (projectedToo ? 1 : 0);
  return `Payroll did not send ${list} for this month${projectedToo ? ", so the projected total is unavailable too" : ""}; ${
    things === 1 ? "it shows" : "they show"
  } here once it does.`;
}
