/**
 * Bills paid short (owner, 8 Dec 2026: "if I give a student a discount I forget to set it on the app. And then
 * there's a big discrepancy between the real money paid by parents and what the app says").
 *
 * A bill is PAID SHORT when some money is recorded on it and it still owes something: monthPayable (the one rule,
 * src/lib/invoiceStatus.ts) minus recorded_payment, above 0. Nothing recorded is "not paid yet", not a gap. Admin >
 * Fix it lists each one for this month and last month and asks why: a discount agreed with the parent (one press
 * takes it off that month through the money check, as the assistant's card does) or money still owed (remembered for
 * that amount in bill_gap_answers, so it is asked again only when the amount changes).
 *
 * Pure: the screen fetches the rows; nothing here prices or writes anything.
 */
import { monthPayable } from "../invoiceStatus";

export interface GapBillRow {
  student_id: string;
  month: string;
  total_amount?: unknown;
  carry_in_debt?: unknown;
  carry_in_credit?: unknown;
  recorded_payment?: unknown;
}

export interface GapAnswerRow {
  student_id: string;
  month: string;
  gap: unknown;
}

export interface PaymentGap {
  studentId: string;
  month: string;
  /** What the bill still asks for after the money recorded. */
  gap: number;
  recorded: number;
  payable: number;
  /** The most a discount on this month can take off: the gap, never more than the month's own charge. */
  discountable: number;
}

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.round(x) : 0;
};

export function paymentGaps(bills: GapBillRow[], answers: GapAnswerRow[]): PaymentGap[] {
  const answered = new Map(answers.map((a) => [`${a.student_id}|${a.month}`, n(a.gap)]));
  const out: PaymentGap[] = [];
  for (const b of bills) {
    const recorded = n(b.recorded_payment);
    if (recorded <= 0) continue;
    const payable = monthPayable(b);
    const gap = payable - recorded;
    if (gap <= 0) continue;
    if (answered.get(`${b.student_id}|${b.month}`) === gap) continue;
    out.push({ studentId: b.student_id, month: b.month, gap, recorded, payable, discountable: Math.max(0, Math.min(gap, n(b.total_amount))) });
  }
  return out.sort((a, b) => (a.month === b.month ? b.gap - a.gap : a.month < b.month ? 1 : -1));
}

/**
 * The months whose bills can still be changed without reopening a closed month: this month in Hanoi, and last month
 * in the first five days (the same window as the calculators' refreshableMonths, _lib/bill-refresh.ts). A discount
 * on an older month holds its bill for approval in Reports > Checks, so it is not offered here.
 */
export function openMonths(now: Date): string[] {
  const d = new Date(now.getTime() + 7 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const key = (yy: number, mm: number) => {
    const t = new Date(Date.UTC(yy, mm, 1));
    return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  return d.getUTCDate() <= 5 ? [key(y, m), key(y, m - 1)] : [key(y, m)];
}
