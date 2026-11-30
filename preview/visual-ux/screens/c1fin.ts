// Project Aurelia C1-FIN: Finance over two deliberately different months, for the lead's end-to-end run.
// Made-up people only (adminFixtures.ts / adminWorld.ts, incl. the long name "Nguyễn Hoàng Phương Thảo Nguyên").
//
//   ?screen=fin-periods&sub=summary&month=<A or B>    A = last month (Hanoi), B = this month
//   &closed=1      month A is closed: a snapshot of all seven bills (one figure differs from live: drift)
//   &snap=fail     the monthly_finance_snapshots read always fails (Summary and Close cannot tell if closed)
//   &refetch=fail  calculate-tuition-bulk answers the FIRST read of a month, then fails every later read
//                  (Summary > Read again shows "Shown as read at HH:MM; the latest read failed")
//   &pay=flaky     the first record-payment never arrives (no answer, nothing recorded); the retry records once
//   &pay=lost      the first record-payment IS recorded but its answer is lost; the retry is refused as a duplicate
//   &pay=refuse    every record-payment is refused: the bill changed since the screen read it (nothing recorded)
//   &payroll=fail  calculate-payroll fails (Teacher Salary "—", no net)
//   &costs=fail    the expenditures read fails (Expenditures "—", no net)
// &state=ok|error|empty|loading behave as on every added screen.
//
// Known totals (docs/project-aurelia/status/C1-FIN.md has the same table):
//   month A: Expected 14.160.000, Collected 13.760.000, Outstanding 400.000, Billed 14.160.000 (gross 14.400.000,
//            discounts 240.000), Lost 1 student 600.000, salary 6.500.000, operating 6.000.000 (+6.500.000 payroll
//            booked), excused 300.000, Net 1.660.000. Closed (&closed=1): Collected 13.460.000, Outstanding
//            700.000, Lost 2 students 900.000, Net 1.660.000, Drift: Collected +300.000.
//   month B: Expected 14.860.000, Collected 7.860.000, Outstanding 7.000.000, Billed 14.460.000 (gross 14.700.000,
//            discounts 240.000), Lost 4 students 7.700.000, salary 10.890.000 (projected 12.000.000), operating
//            7.200.000, excused 600.000, Net -3.630.000 (Loss), projected -4.740.000.
import { CLASSES, STUDENTS } from "../adminFixtures";
import { ME } from "../fixtures";
import { hanoiMonth, hanoiPrevMonth, param, uuid } from "../helpers";
import { LONG, adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";

type Kid = { id: string; full_name: string; family_id: string | null; cls: { id: string; name: string } };
const KIDS: Kid[] = [
  { ...STUDENTS.han, cls: CLASSES.starters },
  { ...STUDENTS.quan, cls: CLASSES.movers },
  { ...STUDENTS.ngoc, cls: CLASSES.flyers },
  { ...STUDENTS.duc, cls: CLASSES.kindy },
  { ...STUDENTS.my, cls: CLASSES.starters },
  { ...STUDENTS.linh, cls: CLASSES.flyers },
  { ...LONG, cls: CLASSES.movers },
];

/** One child's bill for a month: what the function would answer and the bill row would hold. */
interface Bill {
  base: number;
  discount: number;
  inDebt: number;
  inCredit: number;
  paid: number;
  excused: number; // lessons marked Excused, at 300.000 each
}
// [base, discount, carry-in debt, carry-in credit, paid this month, excused lessons], by KIDS order.
const SPEC: Record<"A" | "B", Array<[number, number, number, number, number, number]>> = {
  A: [
    [2_400_000, 0, 0, 0, 2_400_000, 1],
    [2_400_000, 0, 0, 0, 1_800_000, 0],
    [1_500_000, 0, 0, 0, 1_500_000, 0],
    [1_800_000, 0, 0, 0, 2_000_000, 0],
    [2_400_000, 240_000, 0, 0, 2_160_000, 0],
    [1_800_000, 0, 0, 0, 1_800_000, 0],
    [2_100_000, 0, 0, 0, 2_100_000, 0],
  ],
  B: [
    [2_400_000, 0, 0, 0, 2_400_000, 0],
    [2_400_000, 0, 600_000, 0, 1_000_000, 0],
    [1_800_000, 0, 0, 0, 0, 1],
    [1_800_000, 0, 0, 200_000, 2_300_000, 0],
    [2_400_000, 240_000, 0, 0, 2_160_000, 0],
    [1_800_000, 0, 0, 0, 0, 0],
    [2_100_000, 0, 0, 0, 0, 1],
  ],
};
// Month A's closing copy: the same bills, except ngoc's payment as it stood at the close (300.000 came later).
const SNAPSHOT_PAID_OVERRIDE: Record<string, number> = { [STUDENTS.ngoc.id]: 1_200_000 };

const PAYROLL: Record<"A" | "B", { actual: number; projected: number }> = {
  A: { actual: 6_500_000, projected: 6_500_000 },
  B: { actual: 10_890_000, projected: 12_000_000 },
};

const round = (x: number) => Math.round(x);
const total = (b: Bill) => b.base - b.discount;
const payable = (b: Bill) => total(b) + b.inDebt - b.inCredit;
const label = (b: Bill) => (b.paid >= payable(b) && (total(b) > 0 || b.paid > 0) ? "paid" : b.paid > 0 ? "partial" : "issued");

export function c1finWorld(): DbPart {
  const monthA = hanoiPrevMonth();
  const monthB = hanoiMonth();
  const which = (m: string): "A" | "B" | null => (m === monthA ? "A" : m === monthB ? "B" : null);
  const closedA = param("closed") === "1";
  const pay = param("pay");
  const refetchFails = param("refetch") === "fail";

  // The bills, kept here and changed by record-payment, so every later read agrees with what was saved.
  const bills: Record<"A" | "B", Map<string, Bill>> = { A: new Map(), B: new Map() };
  for (const key of ["A", "B"] as const) {
    SPEC[key].forEach(([base, discount, inDebt, inCredit, paid, excused], i) => {
      bills[key].set(KIDS[i].id, { base: round(base), discount: round(discount), inDebt: round(inDebt), inCredit: round(inCredit), paid: round(paid), excused });
    });
  }

  const invoiceId = (key: "A" | "B", i: number) => uuid(i + 1, key === "A" ? 71 : 72);
  const invoiceRow = (key: "A" | "B", month: string, kid: Kid, i: number) => {
    const b = bills[key].get(kid.id)!;
    return {
      id: invoiceId(key, i), student_id: kid.id, month, number: null,
      base_amount: b.base, discount_amount: b.discount, total_amount: total(b),
      carry_in_debt: b.inDebt, carry_in_credit: b.inCredit,
      carry_out_debt: Math.max(0, payable(b) - b.paid), carry_out_credit: Math.max(0, b.paid - payable(b)),
      recorded_payment: b.paid, paid_amount: b.paid, status: label(b), confirmation_status: "confirmed",
      tuition_frozen: false, class_breakdown: null, review_flags: null,
      created_at: `${month}-01T01:00:00Z`, updated_at: `${month}-01T01:00:00Z`,
      students: { full_name: kid.full_name, family_id: kid.family_id },
    };
  };
  const invoices: any[] = [];
  for (const [key, month] of [["A", monthA], ["B", monthB]] as const) KIDS.forEach((k, i) => invoices.push(invoiceRow(key, month, k, i)));
  const refreshInvoice = (key: "A" | "B", studentId: string) => {
    const month = key === "A" ? monthA : monthB;
    const i = KIDS.findIndex((k) => k.id === studentId);
    const at = invoices.findIndex((r) => r.month === month && r.student_id === studentId);
    if (i >= 0 && at >= 0) invoices[at] = invoiceRow(key, month, KIDS[i], i);
  };

  // A receipt, its bill amount and its cash / bank leg for every payment, so the checks stay clean.
  const payments: any[] = [];
  const billAmounts: any[] = [];
  const legs: any[] = [];
  let paymentNo = 0;
  const addPayment = (studentId: string, month: string, amount: number, method: string, occurredAt: string) => {
    paymentNo += 1;
    const id = uuid(paymentNo, 73);
    const kid = KIDS.find((k) => k.id === studentId);
    payments.push({ id, student_id: studentId, family_id: kid?.family_id ?? null, amount, method, memo: null, month, occurred_at: occurredAt, source: "receipt", parent_payment_id: null, created_at: occurredAt, created_by: ME.userId });
    billAmounts.push({ payment_id: id, source: "receipt", student_id: studentId, month, amount });
    const code = method.trim().toLowerCase() === "cash" ? "CASH" : "BANK";
    legs.push({ id: uuid(paymentNo, 74), tx_id: uuid(paymentNo, 75), tx_key: `payment-${id}`, account_id: `acc-${code}-${studentId}`, debit: amount > 0 ? amount : 0, credit: amount < 0 ? -amount : 0, memo: null, month, occurred_at: occurredAt, created_at: occurredAt, created_by: ME.userId, updated_at: occurredAt, ledger_accounts: { code } });
    return id;
  };
  // Month A's money came on the 10th, month B's on the 1st (never after today).
  KIDS.forEach((k, i) => {
    const a = bills.A.get(k.id)!;
    if (a.paid > 0) addPayment(k.id, monthA, a.paid, i % 2 ? "Bank Transfer" : "Cash", `${monthA}-10T03:00:00Z`);
    const b = bills.B.get(k.id)!;
    if (b.paid > 0) addPayment(k.id, monthB, b.paid, i % 2 ? "Bank Transfer" : "Cash", `${monthB}-01T03:00:00Z`);
  });

  const bulkResult = (key: "A" | "B", month: string, kid: Kid) => {
    const b = bills[key].get(kid.id)!;
    const i = KIDS.indexOf(kid);
    const out = payable(b) - b.paid;
    return {
      studentId: kid.id, invoiceId: invoiceId(key, i), invoiceStatus: label(b), confirmationStatus: "confirmed", month,
      baseAmount: b.base, totalDiscount: b.discount, totalAmount: total(b),
      payments: { priorPayments: 0, monthPayments: b.paid },
      carry: {
        carryInCredit: b.inCredit, carryInDebt: b.inDebt,
        carryOutCredit: Math.max(0, -out), carryOutDebt: Math.max(0, out),
        settledInMonth: null, payable: payable(b), status: out > 0 ? "debt" : out < 0 ? "credit" : "settled",
      },
      // Each excused lesson as calculate-tuition-bulk lists it (src/lib/lostLessonsView.ts BulkLesson).
      excusedLessons: Array.from({ length: b.excused }, (_, n) => ({ session_id: `ses-c1-${month}-${kid.id}-${n}`, date: `${month}-0${n + 2}`, class_id: kid.cls.id, rate_vnd: 300_000 })),
      cancelledLessons: [],
    };
  };
  const bulkCalls: Record<string, number> = {};

  const snapshots = closedA
    ? KIDS.map((k, i) => {
        const b = bills.A.get(k.id)!;
        const paid = SNAPSHOT_PAID_OVERRIDE[k.id] ?? b.paid;
        const out = payable(b) - paid;
        return {
          id: uuid(i + 1, 76), student_id: k.id, month: monthA, version: 1,
          final_payable: payable(b), base_amount: b.base, total_discount: b.discount, total_amount: total(b),
          recorded_payment: paid, carry_in_credit: b.inCredit, carry_in_debt: b.inDebt,
          carry_out_credit: Math.max(0, -out), carry_out_debt: Math.max(0, out), session_count: 8,
          closed_at: `${monthB}-01T03:00:00Z`, closed_by: ME.userId, close_reason: "Month-end close (made up)",
          superseded_at: null, superseded_by: null, supersede_reason: null, source_payload: null,
        };
      })
    : [];

  const expenditure = (id: string, date: string, amount: number, category: string, source_kind: string) => ({
    id, date, amount, category, memo: "Made-up", source_kind, source_key: null, source_template_id: null,
    allocation_mode: "school", allocation_class_id: null, allocation_teacher_id: null, allocation_assistant_id: null,
    created_at: `${date}T02:00:00Z`, created_by: ME.userId, updated_at: `${date}T02:00:00Z`,
  });

  const payrollRow = (teacherId: string, name: string, actual: number, projected: number) => ({
    teacherId, teacherName: name, staffName: name, staffType: "teacher", isActive: true,
    payBasisInMonth: "hourly", lengthCostsMoney: true, payRateType: "hourly", hourlyRate: 180_000, perSessionRate: 0,
    sessionsCountActual: Math.round(actual / 270_000), sessionsCountProjected: Math.round(projected / 270_000),
    totalAmountActual: actual, totalAmountProjected: projected, totalAmountExpectedProjected: projected,
    varianceAmountProjected: 0, varianceMinutesProjected: 0, discrepancies: [],
  });

  // record-payment: the real refusal order (a seen key first, then the compare-and-set), as
  // record_admin_payment does (20261121090000): RP409 duplicate, then RP412 the bill changed.
  const seenKeys = new Set<string>();
  let payCalls = 0;
  const recordPayment = (body: any) => {
    payCalls += 1;
    const key = which(String(body?.month ?? ""));
    const b = key ? bills[key].get(String(body?.studentId ?? "")) : undefined;
    if (!key || !b) return { httpError: [409, { error: `There is no ${body?.month} bill for this student, so nothing can be recorded on it. Nothing was recorded.` }] };
    if (pay === "refuse") return { httpError: [409, { error: "This bill changed since the screen was loaded (another payment or correction was saved). Nothing was recorded: reload, check the bill and enter it again.", conflict: true }] };
    if (pay === "flaky" && payCalls === 1) return { rawError: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} } };
    if (seenKeys.has(String(body?.idempotencyKey))) return { httpError: [409, { error: "This payment was already submitted (a second click or a retry). Nothing more was recorded: reload to see it.", duplicate: true }] };
    if (typeof body?.expectedRecorded === "number" && body.expectedRecorded !== b.paid) {
      return { httpError: [409, { error: "This bill changed since the screen was loaded (another payment or correction was saved). Nothing was recorded: reload, check the bill and enter it again.", conflict: true }] };
    }
    const amount = Math.trunc(Number(body?.amount) || 0);
    const signed = body?.kind === "correction" ? -amount : amount;
    if (b.paid + signed < 0) return { httpError: [409, { error: `The ${body.month} bill records ${b.paid}; a correction of ${amount} would take it below 0. Nothing was recorded.` }] };
    const before = b.paid;
    b.paid += signed;
    seenKeys.add(String(body?.idempotencyKey));
    refreshInvoice(key, body.studentId);
    const paymentId = addPayment(body.studentId, body.month, signed, String(body?.method ?? "Cash"), new Date().toISOString());
    // &pay=lost: it WAS recorded, but the answer never came back.
    if (pay === "lost" && payCalls === 1) return { rawError: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} } };
    return { data: { success: true, paymentId, recordedBefore: before, recordedAfter: b.paid, ledgerAccount: String(body?.method ?? "").toLowerCase() === "cash" ? "CASH" : "BANK" }, error: null };
  };

  const w = adminWorld();
  return {
    tables: {
      ...w.tables,
      profiles: [{ id: ME.userId, display_name: ADMIN, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }],
      invoices,
      payments,
      payment_bill_amounts: billAmounts,
      ledger_entries: legs,
      monthly_finance_snapshots: snapshots,
      expenditures: [
        expenditure("exp-c1-a1", `${monthA}-05`, 6_000_000, "Rent", "manual"),
        expenditure("exp-c1-a2", `${monthA}-28`, 6_500_000, "Teacher Payroll", "payroll"),
        expenditure("exp-c1-b1", `${monthB}-01`, 6_000_000, "Rent", "manual"),
        expenditure("exp-c1-b2", `${monthB}-01`, 1_200_000, "Utilities", "manual"),
      ],
      recurring_expenditures: [],
      recurring_applications: [],
    },
    rpcs: { ...w.rpcs, tuition_bill_gaps: () => [] },
    functions: {
      ...w.functions,
      "calculate-tuition-bulk": (body: any) => {
        const m = String(body?.month ?? monthB);
        bulkCalls[m] = (bulkCalls[m] ?? 0) + 1;
        if (refetchFails && bulkCalls[m] > 1) return { data: null, error: { message: "Edge Function returned a non-2xx status code" } };
        const key = which(m);
        const ids: string[] = body?.studentIds ?? [];
        const results = key ? KIDS.filter((k) => ids.includes(k.id)).map((k) => bulkResult(key, m, k)) : [];
        return { data: { results }, error: null };
      },
      "calculate-payroll": (body: any) => {
        if (param("payroll") === "fail") return { data: null, error: { message: "The payroll service did not answer" } };
        const key = which(String(body?.month ?? monthB));
        const p = key ? PAYROLL[key] : { actual: 0, projected: 0 };
        const rows = key
          ? [payrollRow("tch-ha", "Cô Trần Thu Hà", Math.round(p.actual * 0.6), Math.round(p.projected * 0.6)), payrollRow("tch-son", "Thầy Phạm Văn Sơn", p.actual - Math.round(p.actual * 0.6), p.projected - Math.round(p.projected * 0.6))]
          : [];
        return { data: { payrollData: rows, grandTotalActual: p.actual, grandTotalProjected: p.projected, totalDiscrepancies: 0, grandTotalVariance: 0 }, error: null };
      },
      "record-payment": recordPayment,
    },
    fail: [
      ...(param("snap") === "fail" ? ["monthly_finance_snapshots"] : []),
      ...(param("costs") === "fail" ? ["expenditures"] : []),
    ],
  };
}

export const C1FIN_SCREENS: Record<string, ScreenDef> = {
  "fin-periods": { role: "admin", path: "/admin", query: { tab: "finance" }, name: ADMIN, build: c1finWorld },
};
