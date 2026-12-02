// Aurelia C1 FIN-PAY-REP: admin Payroll, the teacher's own payroll, the admin's view of one teacher and
// Reports > Checks in the states the unit has to show (docs/project-aurelia/status/C1-FIN-PAY-REP.md lists
// the URLs, clicks and expected figures). Made-up people and figures only, in calculate-payroll's real response
// shapes (src/lib/payrollRows.ts PayrollFunctionRow, src/lib/teacherPayrollView.ts TeacherPayrollFunctionRow).
// Every screen honours &state=ok|error|empty|loading like the others.
//
//   c1-payroll-months        /admin?tab=payroll&month=<this month>. Three months with known, different answers:
//                              this month   OPEN    earned 6.600.000 ₫, projected 10.420.000 ₫ (three staff)
//                              last month   CLOSED  paid at the close 3.780.000 / 3.000.000 / 2.500.000 ₫;
//                                                   worked out today 4.050.000 / 3.000.000 / 2.500.000 ₫
//                                                   (one lesson of Cô Trần Thu Hà's corrected after the close: +270.000 ₫)
//                              two back     calculate-payroll answers with an error (a made-up refusal)
//                              seven back   (C3, &month=<seven back>) OPEN, the same three staff and figures as
//                                           this month, but outside the six months Payroll books and closes:
//                                           read-only, Add to Expenditures off, no Close, the sentence why
//   c1-payroll-closed        (C10) last month alone: CLOSED, paid at the close beside worked out today, the differences
//   c1-payroll-refused       (C10) two back alone: calculate-payroll's made-up refusal
//   c1-payroll-readonly      (C10) seven back alone: read-only, nothing offered, the sentence why
//                            &open=close (an open month) presses "Close <month>…"; &open=reopen (closed) presses Reopen
//   c1-payroll-period-unknown this month, the payroll_periods read fails: the month's state is not known
//   c1-payroll-lines-failed  last month (closed), the payroll_lines read fails: no drift, no Carry
//   c1-payroll-failed        this month, calculate-payroll does not answer at all
//   c1-teacher-payroll       /teacher/payroll as Cô Trần Thu Hà, month arrows step through:
//                              this month   open; the answer also carries ANOTHER teacher's row (99.000.000 ₫), never shown
//                              last month   closed, lessons corrected after the close: totals as paid, per-lesson withheld
//                              two back     closed, nothing changed: per-lesson amounts shown
//                              three back   payroll answered with no row for her: "No paid lessons"
//                              four back    open, Lost Income not sent and no lesson list: "figure unavailable", list missing
//                            &earned=none (C7, R10-FINANCE Minor 6): this month's row comes WITHOUT totalAmountActual, so
//                              Amount Earned is the quiet "Figure unavailable" (the C6 TCH fix) on the first screen
//   c1-teacher-profile-payroll /teachers/tch-ha?tab=payroll: a closed month corrected after the close (admin's view)
//   c1-checks-cannot-run     /admin?tab=reports&view=checks: two bill problems, the attendance check cannot run
//   c1-checks-incomplete-none the same with no bill problems: "No problems found so far", never "Nothing needs you"
import { ME } from "../fixtures";
import { hanoiMonth, iso, param } from "../helpers";
import { adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";
const TEACHER = "Cô Trần Thu Hà";
/** A made-up assistant with a long Vietnamese name (names are never cut). */
const LONG_TA = { id: "ta-c1-long", full_name: "Nguyễn Hoàng Phương Thảo Nguyên Anh" };

/**
 * The browser's month `back` months ago, YYYY-MM. Since C2 the payroll screens count months in Hanoi's
 * calendar (monthKey); on a machine in Hanoi's time zone, as the lead's is, the two are the same month.
 */
const localMonth = (back: number) => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** The signed-in admin's profile row, as the other admin screens give it. */
const adminProfile = () => [{ id: ME.userId, display_name: ADMIN, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }];

/** The admin world, plus the profile row and the screen's own tables, functions and rpcs. */
function adminPart(extra: DbPart = {}): DbPart {
  const w = adminWorld();
  return {
    ...extra,
    tables: { ...w.tables, profiles: adminProfile(), ...(extra.tables ?? {}) },
    rpcs: { ...w.rpcs, ...(extra.rpcs ?? {}) },
    functions: { ...w.functions, ...(extra.functions ?? {}) },
  };
}

// ---- admin Payroll ------------------------------------------------------------------------------------------

type StaffFig = {
  id: string;
  name: string;
  ta?: boolean;
  rate: number;
  perSession?: boolean;
  held: number;
  projected: number;
  earned: number;
  projectedAmount: number;
};

/** One calculate-payroll row for the admin screen (payrollRows reads these fields). */
function payrollRow(s: StaffFig, closed?: { frozen: number; frozenHeld: number }) {
  return {
    teacherId: s.id,
    teacherName: s.ta ? `${s.name} (TA)` : s.name,
    staffName: s.name,
    staffType: s.ta ? "teaching_assistant" : "teacher",
    isActive: true,
    payBasisInMonth: s.perSession ? "per_session" : "hourly",
    lengthCostsMoney: !s.perSession,
    payRateType: s.perSession ? "per_session" : "hourly",
    hourlyRate: s.rate,
    perSessionRate: s.perSession ? s.rate : 0,
    // A closed month: the actuals are the frozen line's, the recomputed ones are in `live` (calculate-payroll 1107-1128).
    sessionsCountActual: closed ? closed.frozenHeld : s.held,
    totalAmountActual: closed ? closed.frozen : s.earned,
    sessionsCountProjected: s.projected,
    totalAmountProjected: s.projectedAmount,
    totalAmountExpectedProjected: s.projectedAmount,
    varianceAmountProjected: 0,
    varianceMinutesProjected: 0,
    discrepancies: [],
    ...(closed
      ? {
          live: { totalAmountActual: s.earned, sessionsCountActual: s.held, payRateType: s.perSession ? "per_session" : "hourly", hourlyRate: s.rate, perSessionRate: s.perSession ? s.rate : 0 },
          liveTotalAmountActual: s.earned,
        }
      : {}),
  };
}

// This month, open: 2.700.000 + 2.400.000 + 1.500.000 = 6.600.000 earned; 4.320.000 + 3.600.000 + 2.500.000 = 10.420.000 projected.
const OPEN_MONTH: StaffFig[] = [
  { id: "tch-ha", name: "Cô Trần Thu Hà", rate: 180_000, held: 10, projected: 16, earned: 2_700_000, projectedAmount: 4_320_000 },
  { id: "tch-son", name: "Thầy Phạm Văn Sơn", rate: 200_000, held: 8, projected: 12, earned: 2_400_000, projectedAmount: 3_600_000 },
  { id: LONG_TA.id, name: LONG_TA.full_name, ta: true, perSession: true, rate: 250_000, held: 6, projected: 10, earned: 1_500_000, projectedAmount: 2_500_000 },
];
// Last month, closed: worked out today 4.050.000 + 3.000.000 + 2.500.000 = 9.550.000; paid at the close 3.780.000 / 3.000.000 / 2.500.000.
const CLOSED_MONTH: Array<StaffFig & { frozen: number; frozenHeld: number }> = [
  { id: "tch-ha", name: "Cô Trần Thu Hà", rate: 180_000, held: 15, projected: 15, earned: 4_050_000, projectedAmount: 4_050_000, frozen: 3_780_000, frozenHeld: 14 },
  { id: "tch-son", name: "Thầy Phạm Văn Sơn", rate: 200_000, held: 10, projected: 10, earned: 3_000_000, projectedAmount: 3_000_000, frozen: 3_000_000, frozenHeld: 10 },
  { id: LONG_TA.id, name: LONG_TA.full_name, ta: true, perSession: true, rate: 250_000, held: 10, projected: 10, earned: 2_500_000, projectedAmount: 2_500_000, frozen: 2_500_000, frozenHeld: 10 },
];

/** calculate-payroll for the admin screen, by month: open / closed / a refusal / nothing. */
function adminPayroll(body: any) {
  const m = String(body?.month ?? localMonth(0));
  if (m === localMonth(0)) return { data: { locked: false, payrollData: OPEN_MONTH.map((s) => payrollRow(s)) }, error: null };
  if (m === localMonth(1)) {
    return { data: { locked: true, payrollData: CLOSED_MONTH.map((s) => payrollRow(s, { frozen: s.frozen, frozenHeld: s.frozenHeld })) }, error: null };
  }
  if (m === localMonth(2)) return { data: { error: `Made-up refusal: the lessons of ${m} could not be read, so nothing was worked out.` }, error: null };
  // C3: seven months back, open and earning, outside the six months Payroll books and closes:
  // read-only (no Add to Expenditures, no Close), with the sentence why.
  if (m === localMonth(7)) return { data: { locked: false, payrollData: OPEN_MONTH.map((s) => payrollRow(s)) }, error: null };
  return { data: { locked: false, payrollData: [] }, error: null };
}

function payrollTables(): Record<string, any[]> {
  const closed = localMonth(1);
  return {
    payroll_periods: [{ month: closed, status: "locked", locked_at: iso(-2), locked_by: ME.userId, reopened_at: null, reopen_reason: null }],
    payroll_lines: CLOSED_MONTH.map((s) => ({
      month: closed,
      teacher_id: s.ta ? null : s.id,
      assistant_id: s.ta ? s.id : null,
      staff_name: s.ta ? `${s.name} (TA)` : s.name,
      total_amount_vnd: s.frozen,
    })),
    payroll_adjustments: [],
    teaching_assistants: [
      { id: LONG_TA.id, full_name: LONG_TA.full_name, user_id: null, is_active: true, email: null, phone: null, avatar_url: null, bio: null, hourly_rate_vnd: 250_000, pay_rate_type: "per_session", per_session_rate_vnd: 250_000, archived_at: null, archived_by: null, created_at: "2025-09-01T08:00:00Z", updated_at: "2026-09-01T08:00:00Z", created_by: null, updated_by: null },
    ],
  };
}

/**
 * C10 (R13-FINANCE Minor 9: admin payroll had no image in ten rounds): what a person would press, so the month lock's two
 * confirmations have an address too. &open=close (an open month) presses "Close <month>…": the close confirmation;
 * &open=reopen (a closed month) presses Reopen: the reason box. Nothing is written (the fake client).
 */
let payrollPressed = false;
function pressPayrollFromAddress() {
  if (payrollPressed || typeof window === "undefined") return;
  payrollPressed = true;
  const open = param("open");
  const match = open === "close" ? (t: string) => /^Close [A-Z][a-z]+ \d{4}…$/.test(t) : open === "reopen" ? (t: string) => t === "Reopen" : null;
  if (!match) return;
  const started = Date.now();
  const timer = window.setInterval(() => {
    const el = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find((b) => !b.disabled && match((b.textContent ?? "").replace(/\s+/g, " ").trim()));
    if (el) {
      window.clearInterval(timer);
      el.click();
    } else if (Date.now() - started > 30_000) {
      window.clearInterval(timer);
      console.error(`[preview:c1finpayrep] could not press "${open}"`);
    }
  }, 250);
}

const PAYROLL_SCREEN = (month: string, extra: DbPart = {}): ScreenDef => ({
  role: "admin",
  path: "/admin",
  query: { tab: "payroll", month },
  name: ADMIN,
  build: () => {
    pressPayrollFromAddress();
    return adminPart({ ...extra, tables: { ...payrollTables(), ...(extra.tables ?? {}) }, functions: { "calculate-payroll": adminPayroll, ...(extra.functions ?? {}) } });
  },
});

// ---- the teacher's own payroll ------------------------------------------------------------------------------

const TEACHER_ID = "teacher-ha";
const CLASSES = ["Movers Sparks (Tue/Thu)", "Lớp Tiếng Anh Giao Tiếp Nâng Cao Buổi Tối"];
const PRICE = 270_000; // 1.5 h at 180.000 ₫

/** n held lessons then k scheduled ones, in the month, as calculate-payroll's sessionDetails rows. */
function lessons(month: string, held: number, scheduled: number) {
  const days = [2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27];
  return days.slice(0, held + scheduled).map((d, i) => ({
    id: `c1-ps-${month}-${i}`,
    date: `${month}-${String(d).padStart(2, "0")}`,
    start_time: "17:30:00",
    end_time: "19:00:00",
    status: i < held ? "Held" : "Scheduled",
    class_id: i % 2 ? "cls-c1-b" : "cls-c1-a",
    classes: { name: CLASSES[i % 2] },
    minutes: 90,
    amount: PRICE,
    payRateType: "hourly",
    rateVnd: 180_000,
  }));
}

/** calculate-payroll for the signed-in teacher, by month (teacherPayrollView reads these fields). */
function teacherPayroll(body: any) {
  const m = String(body?.month ?? localMonth(0));
  const base = (held: number, scheduled: number) => {
    const all = lessons(m, held, scheduled);
    return {
      teacherId: TEACHER_ID,
      staffType: "teacher",
      payRateType: "hourly",
      hourlyRate: 180_000,
      sessionsCountActual: held,
      sessionsCountProjected: held + scheduled,
      totalHoursActual: held * 1.5,
      totalMinutesActual: held * 90,
      totalAmountActual: held * PRICE,
      totalAmountProjected: (held + scheduled) * PRICE,
      discrepancyCount: 0,
      varianceAmountProjected: 0,
      sessionDetailsActual: all.filter((s) => s.status === "Held"),
      sessionDetailsProjected: all,
      lostIncome: { sessionsCount: 1, totalMinutes: 90, totalAmount: PRICE, quantityLabel: "1.5 h" },
    };
  };
  if (m === localMonth(0)) {
    // Open: 6 held (1.620.000 ₫) + 2 scheduled (+540.000 ₫) = 2.160.000 ₫. Another teacher's row rides along and is never drawn.
    const other = { ...base(20, 0), teacherId: "teacher-other", totalAmountActual: 99_000_000, totalAmountProjected: 99_000_000 };
    const own: any = base(6, 2);
    // &earned=none (C7): the function sends no earned figure for her: "Figure unavailable", never 0 ₫.
    if (param("earned") === "none") delete own.totalAmountActual;
    return { data: { locked: false, payrollData: [other, own] }, error: null };
  }
  if (m === localMonth(1)) {
    // Closed at 8 lessons, 2.160.000 ₫; one lesson added after the close: worked out today 9 lessons, 2.430.000 ₫.
    const row = base(9, 0);
    return {
      data: {
        locked: true,
        payrollData: [{ ...row, sessionsCountActual: 8, totalAmountActual: 8 * PRICE, totalHoursActual: 12, totalMinutesActual: 720, live: { totalAmountActual: 9 * PRICE, sessionsCountActual: 9 }, liveTotalAmountActual: 9 * PRICE }],
      },
      error: null,
    };
  }
  if (m === localMonth(2)) {
    const row = base(8, 0);
    return { data: { locked: true, payrollData: [{ ...row, live: { totalAmountActual: 8 * PRICE, sessionsCountActual: 8 }, liveTotalAmountActual: 8 * PRICE }] }, error: null };
  }
  if (m === localMonth(3)) return { data: { locked: false, payrollData: [] }, error: null };
  if (m === localMonth(4)) {
    const row: any = { ...base(6, 0), sessionDetailsActual: [], sessionDetailsProjected: [] };
    delete row.lostIncome;
    return { data: { locked: false, payrollData: [row] }, error: null };
  }
  return { data: { locked: false, payrollData: [] }, error: null };
}

const teacherTables = (): Record<string, any[]> => ({
  teachers: [{ id: TEACHER_ID, user_id: ME.userId, full_name: TEACHER, email: null, phone: null, avatar_url: null, bio: null, is_active: true, hourly_rate_vnd: 180_000, pay_rate_type: "hourly", per_session_rate_vnd: null, archived_at: null, archived_by: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null }],
  teaching_assistants: [],
  teacher_banking_info: [],
  sessions: [],
  session_participants: [],
  classes: [],
  enrollments: [],
});

// ---- the admin's view of one teacher ------------------------------------------------------------------------

/** Any month: closed at 8 lessons (2.160.000 ₫), worked out today 9 (2.430.000 ₫): per-lesson amounts withheld. */
function profilePayroll(body: any) {
  const m = String(body?.month ?? localMonth(0));
  const all = lessons(m, 9, 0);
  return {
    data: {
      locked: true,
      payrollData: [{
        teacherId: "tch-ha", staffType: "teacher", payRateType: "hourly", hourlyRate: 180_000,
        sessionsCountActual: 8, sessionsCountProjected: 9, totalHoursActual: 12, totalMinutesActual: 720,
        totalAmountActual: 8 * PRICE, totalAmountProjected: 9 * PRICE, discrepancyCount: 0, varianceAmountProjected: 0,
        live: { totalAmountActual: 9 * PRICE, sessionsCountActual: 9 }, liveTotalAmountActual: 9 * PRICE,
        sessionDetailsActual: all, sessionDetailsProjected: all,
        lostIncome: { sessionsCount: 0, totalMinutes: 0, totalAmount: 0, quantityLabel: "0 h" },
      }],
    },
    error: null,
  };
}

// ---- Reports > Checks ---------------------------------------------------------------------------------------

function checksPart(withBills: boolean): DbPart {
  const month = hanoiMonth();
  return adminPart({
    tables: { money_change_tuition_pending: [], session_cancel_tuition_pending: [], money_change_overrides: [], tuition_bill_check_runs: [] },
    rpcs: {
      tuition_bill_gaps: (a: any) => (!withBills || a?.p_month !== month ? [] : [
        { student_id: "stu-nguyen", full_name: "Nguyễn Hoàng Phương Thảo Nguyên", is_active: true, problem: "missing", billable_lessons: 7, expected_base: 2_100_000, saved_base: null, saved_total: null, confirmation_status: null },
        { student_id: "stu-ngoc", full_name: "Lê Bảo Ngọc", is_active: true, problem: "differs", billable_lessons: 4, expected_base: 1_000_000, saved_base: 1_200_000, saved_total: 1_200_000, confirmation_status: "needs_review" },
      ]),
    },
    // The attendance check cannot run (a refused read): a note in the list, an error on its own card.
    fail: ["rpc:attendance_evidence_gaps"],
  });
}

export const C1_FIN_PAY_REP_SCREENS: Record<string, ScreenDef> = {
  "c1-payroll-months": PAYROLL_SCREEN(localMonth(0)),
  "c1-payroll-period-unknown": PAYROLL_SCREEN(localMonth(0), { fail: ["payroll_periods"] }),
  "c1-payroll-lines-failed": PAYROLL_SCREEN(localMonth(1), { fail: ["payroll_lines"] }),
  "c1-payroll-failed": PAYROLL_SCREEN(localMonth(0), { fail: ["fn:calculate-payroll"] }),
  // C10 (R13-FINANCE Minor 9): the other months of c1-payroll-months, each from its address alone (whatever today is).
  "c1-payroll-closed": PAYROLL_SCREEN(localMonth(1)),
  "c1-payroll-refused": PAYROLL_SCREEN(localMonth(2)),
  "c1-payroll-readonly": PAYROLL_SCREEN(localMonth(7)),
  "c1-teacher-payroll": {
    role: "teacher",
    path: "/teacher/payroll",
    name: TEACHER,
    build: () => ({ tables: teacherTables(), functions: { "calculate-payroll": teacherPayroll }, errorOn: ["fn:calculate-payroll"], emptyOn: ["teacher_banking_info"] }),
  },
  "c1-teacher-profile-payroll": {
    role: "admin",
    path: "/teachers/tch-ha",
    query: { tab: "payroll" },
    name: ADMIN,
    build: () => adminPart({ functions: { "calculate-payroll": profilePayroll } }),
  },
  "c1-checks-cannot-run": { role: "admin", path: "/admin", query: { tab: "reports", view: "checks" }, name: ADMIN, build: () => checksPart(true) },
  "c1-checks-incomplete-none": { role: "admin", path: "/admin", query: { tab: "reports", view: "checks" }, name: ADMIN, build: () => checksPart(false) },
};
