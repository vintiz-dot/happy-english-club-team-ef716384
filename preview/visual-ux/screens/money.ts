// Made-up answers of the money functions, in their real response shapes (read only):
//   calculate-tuition       supabase/functions/calculate-tuition/index.ts:817 (`response`)
//   calculate-tuition-bulk  adminFixtures.ts bulkAnswer (already in the preview)
// Every figure adds up inside one answer: lessons x price = base, base - discount = total,
// total + carry-in debt - carry-in credit = payable, payable - paid = carry-out debt.
import { hanoiMonth } from "../helpers";

export type BillKind = "paid" | "part" | "due" | "overdue" | "held" | "unresolved" | "none";
export const BILL_KINDS: BillKind[] = ["paid", "part", "due", "overdue", "held", "unresolved", "none"];

const PRICE = 300_000;
const LESSON_DAYS = [2, 4, 9, 11, 16, 18, 23, 25];

/** calculate-tuition's answer for one child and month, for the kind of bill asked. */
export function tuitionAnswer(o: { studentId: string; month?: string; kind: BillKind; className?: string; classId?: string }) {
  const month = o.month ?? hanoiMonth();
  const className = o.className ?? "Starters Stars (Mon/Wed)";
  const classId = o.classId ?? "cls-f1";
  const none = o.kind === "none";
  const lessons = none ? [] : LESSON_DAYS.map((d, i) => {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    const excused = i === 5;
    return {
      session_id: `ses-bill-${month}-${i}`, date, class_id: classId, class_name: className,
      price_vnd: excused ? 0 : PRICE, mark: excused ? "Excused" : i < 4 ? "Present" : null, held: i < 4,
      state: excused ? "excused" : "billed",
    };
  });
  const billed = lessons.filter((l) => l.state === "billed");
  const base = billed.length * PRICE; // 7 x 300,000 = 2,100,000
  const sibling = o.kind === "paid" ? 105_000 : 0; // 5 % sibling discount on the one class
  const total = base - sibling;
  const carryInDebt = o.kind === "overdue" ? 600_000 : 0;
  const carryInCredit = 0;
  const payable = total + carryInDebt - carryInCredit;
  const paid = o.kind === "paid" ? payable : o.kind === "part" ? 1_000_000 : o.kind === "held" ? total : 0;
  const carryOutDebt = Math.max(0, payable - paid);
  const carryOutCredit = Math.max(0, paid - payable);
  const status = carryOutDebt > 0 ? "debt" : carryOutCredit > 0 ? "credit" : "settled";
  const sincePaidKind = !(paid > 0) ? "none" : paid === payable ? "exact" : paid > payable ? "over" : "under";
  return {
    studentId: o.studentId,
    month,
    sessionCount: billed.length,
    sessionDetails: lessons
      .filter((l) => l.state === "billed" || (l.state === "excused" && !!l.mark))
      .map((l) => ({ date: l.date, rate: l.price_vnd, status: l.state === "billed" ? l.mark ?? "Present" : l.mark, class_id: l.class_id, class_name: l.class_name })),
    baseAmount: base,
    discounts: sibling ? [{ name: "Sibling discount (5%)", type: "percent", value: 5, amount: sibling, isSiblingWinner: true, appliedToClass: classId }] : [],
    totalDiscount: sibling,
    totalAmount: total,
    payments: { priorPayments: 0, monthPayments: paid, cumulativePaidAmount: paid },
    carry: {
      carryInCredit, carryInDebt, carryOutCredit, carryOutDebt, payable,
      settledInMonth: status === "settled" && paid > 0 ? month : null,
      status, message: status === "debt" ? "Balance due" : status === "credit" ? "Credit carried forward" : "Settled",
    },
    siblingState: o.kind === "unresolved"
      ? { status: "unresolved", percent: 5, reason: "Still working out the family discount", isWinner: false, winnerClassId: null }
      : o.kind === "paid" ? { status: "assigned", percent: 5, reason: "Least cost to the school", isWinner: true, winnerClassId: classId } : null,
    siblingUnresolved: o.kind === "unresolved",
    invoiceSaved: !none,
    ...(none ? { noBill: { reason: "not_enrolled", message: `Not enrolled in ${month}: there is nothing to bill, so no bill was made for this month.` } } : {}),
    tuitionFrozen: false,
    projected: { lessons, baseAmount: base, totalDiscount: sibling, totalAmount: total },
    lessons,
    sincePaid: { kind: sincePaidKind, paid, payable, difference: paid - payable, carryCounted: carryInDebt > 0, lessons: [] },
    ...(o.kind === "held"
      ? {
          held: {
            reason: "past_month_changed",
            priced_as_charged: false,
            message: "This month's bill was worked out again after it closed, and today's figures differ. The bill stays as it was charged until an admin approves the change.",
            lessons: [], register_base: base + PRICE, saved_base: base, register_discount: 0, saved_discount: 0, register_total: total + PRICE, saved_total: total,
            // _lib/held-bill-changes.ts HeldBillChanges
            changes: {
              has_saved_lines: false,
              charged: { base_vnd: base, discount_vnd: 0, total_vnd: total },
              today: { base_vnd: base + PRICE, discount_vnd: 0, total_vnd: total + PRICE },
              classes: [],
              discounts: { charged_total_vnd: 0, charged_names: [], today_total_vnd: 0, today: [] },
              reasons: ["One more lesson is billed today than when the bill was saved."],
            },
          },
        }
      : {}),
    breakdown: { classes: none ? [] : [{ class_id: classId, class_name: className, amount_vnd: total, sessions_count: billed.length, session_rate_vnd: PRICE }] },
    enrollments: none ? [] : [{ class_id: classId, class_name: className, start_date: "2026-01-05", end_date: null }],
  };
}
