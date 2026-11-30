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
// Added in C2 (docs/project-aurelia/status/C2-FIN.md lists the clicks and figures):
//   &payroll=closed  month A's PAYROLL is closed: payroll_periods locked, its lines frozen at Hà 3.900.000 /
//                    Sơn 2.600.000 (6.500.000, the Summary's Teacher Salary); worked out today Hà 4.170.000
//                    (one lesson corrected after the close), so Payroll shows Paid at the close 6.500.000 beside
//                    Total Earned, worked out today 6.770.000
//   &priced=fail     calculate-tuition-bulk answers { error: true } for Nguyễn Hoàng Phương Thảo Nguyên in every
//                    read: the Summary names her and withholds Net; Close saves the other six and names her
//   &batch=noanswer  Batch Payment: the Nguyễn family's two children each owe 500.000 (made up for this case) and
//                    smart-family-payment never answers (it may have been recorded)
//   &batch=refuse    the same, but smart-family-payment refuses ("... Nothing was recorded.")
// Added in C3 (docs/project-aurelia/status/C3-FIN.md lists the clicks and figures):
//   &batch=lost400   the same debt, and smart-family-payment answers 400 "TypeError: fetch failed Nothing was
//                    recorded." - the function's own answer when its database call failed in transport, possibly
//                    after the payment committed (QA-ENGINEERING-3): both family dialogs say No answer and hold
//                    the family. &batch=noanswer and &batch=refuse drive Record a family payment the same way.
//   &copy=lacks      with &closed=1: month A's closing copy has no row for Nguyễn Hoàng Phương Thảo Nguyên; with
//                    &priced=fail as well, whether month A is closed is "not known" (no Closed, no Close)
//   &close=lost      Close: snapshot-monthly-finance writes the copies, then its answer is lost: the dialog says
//                    the month may have been closed and reads the counts again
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

  // `any[]`: a close in the preview adds rows (C2), and `[]` alone would type as never[].
  // &copy=lacks (C3): the copy has no row for the long-named child (the closing copy of a partial close).
  const copyLacks = param("copy") === "lacks";
  const snapshots: any[] = closedA
    ? KIDS.filter((k) => !(copyLacks && k.id === LONG.id)).map((k) => {
        const i = KIDS.indexOf(k);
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
  // &payroll=closed (C2): month A's payroll closed at these frozen lines; one of Hà's lessons was
  // corrected after the close, so today she works out 270.000 more. The function's shape for a closed
  // month (calculate-payroll 1107-1128): the frozen figures in place, today's in `live`.
  const payrollClosedA = param("payroll") === "closed";
  const FROZEN_A = { ha: 3_900_000, son: 2_600_000 };
  const closedPayrollRow = (teacherId: string, name: string, frozen: number, today: number, projected: number) => ({
    ...payrollRow(teacherId, name, frozen, projected),
    live: { totalAmountActual: today, sessionsCountActual: Math.round(today / 270_000), payRateType: "hourly", hourlyRate: 180_000, perSessionRate: 0 },
    liveTotalAmountActual: today,
  });
  // &priced=fail (C2): the tuition function cannot price this one child, in every read.
  const unpricedId = param("priced") === "fail" ? LONG.id : null;
  // &batch=noanswer|refuse (C2): what smart-family-payment does with a Batch Payment press.
  const batch = param("batch");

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
      // Payroll's month state (C2): month A closed only with &payroll=closed.
      payroll_periods: payrollClosedA
        ? [{ month: monthA, status: "locked", locked_at: `${monthB}-01T03:00:00Z`, locked_by: ME.userId, reopened_at: null, reopen_reason: null }]
        : [],
      payroll_lines: payrollClosedA
        ? [
            { month: monthA, teacher_id: "tch-ha", assistant_id: null, staff_name: "Cô Trần Thu Hà", total_amount_vnd: FROZEN_A.ha },
            { month: monthA, teacher_id: "tch-son", assistant_id: null, staff_name: "Thầy Phạm Văn Sơn", total_amount_vnd: FROZEN_A.son },
          ]
        : [],
      payroll_adjustments: [],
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
        // &priced=fail: the real function's answer for a child it could not price.
        const results = key
          ? KIDS.filter((k) => ids.includes(k.id)).map((k) => (k.id === unpricedId ? { studentId: k.id, error: true } : bulkResult(key, m, k)))
          : [];
        return { data: { results }, error: null };
      },
      // The close (C2): the real function's rules (snapshot-monthly-finance): an error row is
      // `failed`, an already-closed student is `skipped` unless re-closed with a reason, every
      // copy written is counted in insertedCount, re-closed ones included.
      "snapshot-monthly-finance": (body: any) => {
        const m = String(body?.month ?? "");
        const failed: { studentId: string; reason: string }[] = [];
        const skipped: string[] = [];
        let inserted = 0;
        let superseded = 0;
        for (const r of body?.results ?? []) {
          if (r?.error) { failed.push({ studentId: r.studentId, reason: "Upstream calculate-tuition-bulk reported error" }); continue; }
          const prior = snapshots.find((s) => s.month === m && s.student_id === r.studentId && !s.superseded_at);
          if (prior && !body?.supersedeReason) { skipped.push(r.studentId); continue; }
          if (prior) { prior.superseded_at = new Date().toISOString(); superseded += 1; }
          inserted += 1;
          snapshots.push({
            id: uuid(snapshots.length + 1, 77), student_id: r.studentId, month: m, version: (prior?.version ?? 0) + 1,
            final_payable: Number(r.carry?.payable ?? 0), base_amount: r.baseAmount, total_discount: r.totalDiscount, total_amount: r.totalAmount,
            recorded_payment: r.payments?.monthPayments ?? 0, carry_in_credit: r.carry?.carryInCredit ?? 0, carry_in_debt: r.carry?.carryInDebt ?? 0,
            carry_out_credit: r.carry?.carryOutCredit ?? 0, carry_out_debt: r.carry?.carryOutDebt ?? 0, session_count: 8,
            closed_at: new Date().toISOString(), closed_by: ME.userId, close_reason: body?.closeReason ?? null,
            superseded_at: null, superseded_by: null, supersede_reason: null, source_payload: null,
          });
        }
        // &close=lost (C3): the copies ARE written, but the answer never comes back.
        if (param("close") === "lost") return { rawError: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} } };
        return { data: { month: m, insertedCount: inserted, supersededCount: superseded, skippedCount: skipped.length, failedCount: failed.length, skipped, failed }, error: null };
      },
      // Batch Payment (C2): a made-up debt of 500.000 for each child of the Nguyễn family, so the dialog has
      // something to record, and the press either gets no answer or is refused (nothing is recorded here).
      ...(batch === "noanswer" || batch === "refuse" || batch === "lost400"
        ? {
            "calculate-tuition": (body: any) => {
              const base: any = w.functions["calculate-tuition"](body);
              return { ...base, data: { ...(base?.data ?? {}), carry: { ...(base?.data?.carry ?? {}), carryOutDebt: 500_000 } } };
            },
            "smart-family-payment": () =>
              batch === "refuse"
                ? { httpError: [409, { error: "Made-up refusal: this family's bills changed since the dialog read them. Nothing was recorded." }] }
                : batch === "lost400"
                  // The function's catch-all (400) after its database call failed in transport (C3).
                  ? { httpError: [400, { error: "TypeError: fetch failed Nothing was recorded." }] }
                  : { rawError: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} } },
          }
        : {}),
      "calculate-payroll": (body: any) => {
        if (param("payroll") === "fail") return { data: null, error: { message: "The payroll service did not answer" } };
        if (payrollClosedA && String(body?.month) === monthA) {
          // Closed: the frozen lines in place (6.500.000), today's figures in `live` (6.770.000).
          const ha = FROZEN_A.ha + 270_000;
          return {
            data: {
              locked: true,
              payrollData: [
                closedPayrollRow("tch-ha", "Cô Trần Thu Hà", FROZEN_A.ha, ha, ha),
                closedPayrollRow("tch-son", "Thầy Phạm Văn Sơn", FROZEN_A.son, FROZEN_A.son, FROZEN_A.son),
              ],
              grandTotalActual: FROZEN_A.ha + FROZEN_A.son,
              grandTotalProjected: ha + FROZEN_A.son,
              totalDiscrepancies: 0,
              grandTotalVariance: 0,
            },
            error: null,
          };
        }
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
