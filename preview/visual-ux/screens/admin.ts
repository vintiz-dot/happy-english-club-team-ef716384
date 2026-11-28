// Admin screens over one made-up school (adminWorld.ts). Every screen honours &state=ok|error|empty|loading;
// the parameters below are the page's own (they pass straight through to it).
//   admin-student   &tab=overview|enrollments|tuition|attendance|reports|discounts|account  &who=missing (not found)
//   admin-teachers  &tab=teachers|assistants|transfer|admins|points|leaderboard
//   admin-teacher   &tab=overview|schedule|classes|payroll|profile|files|audit|diagnostics
//   admin-class     &tab=calendar|enrollments|homework|leaderboard|settings
//   admin-finance   &sub=summary|overview|quickpay|bulk|recorded|audit|expenditures|discounts|sibling
//   admin-reports   &view=checks (three problems; &problems=0 for none) | anything else: the executive view
import { BILL_OF, CLASSES, STUDENTS, bulkAnswer } from "../adminFixtures";
import { ME } from "../fixtures";
import { EMPTY, day, hanoiMonth, iso, param } from "../helpers";
import { LONG, adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";
const month = () => hanoiMonth();

/** The world, plus the screen's own additions. */
function world(extra: (w: ReturnType<typeof adminWorld>) => DbPart = () => ({})): DbPart {
  const w = adminWorld();
  const e = extra(w);
  return {
    ...e,
    tables: { ...w.tables, profiles: [{ id: ME.userId, display_name: ADMIN, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }], ...(e.tables ?? {}) },
    rpcs: { ...w.rpcs, ...(e.rpcs ?? {}) },
    functions: {
      ...w.functions,
      // The tuition list asks for every child in the month: the six bills of adminFixtures, and the long-named child's.
      "calculate-tuition-bulk": (body: any) => {
        const ids: string[] = body?.studentIds ?? [];
        const m = body?.month ?? month();
        const known = [STUDENTS.han, STUDENTS.quan, STUDENTS.ngoc, STUDENTS.duc, STUDENTS.my, STUDENTS.linh].filter((s) => ids.includes(s.id)).map((s) => bulkAnswer(BILL_OF(s.id), m));
        const long = ids.includes(LONG.id)
          ? [bulkAnswer({ student: { ...LONG, avatar_url: null, is_active: true, deactivated_at: null }, cls: CLASSES.movers, n: 7, base: 2_100_000, discount: 0, total: 2_100_000, paid: 0, inDebt: 0, inCredit: 0, outDebt: 2_100_000, outCredit: 0, status: "issued", confirmation: "needs_review" } as any, m)]
          : [];
        return { data: { results: [...known, ...long] }, error: null };
      },
      ...(e.functions ?? {}),
    },
  };
}

// ---- Reports > Checks: two bills and one attendance mark that need a person ----------------------------------
function checksRpcs(): Record<string, (a: any) => any> {
  const none = EMPTY || param("problems") === "0";
  return {
    // tuition_bill_gaps(month): BillGap rows (src/lib/checkProblems.ts)
    tuition_bill_gaps: (a: any) => (none || a?.p_month !== month() ? [] : [
      { student_id: LONG.id, full_name: LONG.full_name, is_active: true, problem: "missing", billable_lessons: 7, expected_base: 2_100_000, saved_base: null, saved_total: null, confirmation_status: null },
      { student_id: STUDENTS.ngoc.id, full_name: STUDENTS.ngoc.full_name, is_active: true, problem: "differs", billable_lessons: 4, expected_base: 1_000_000, saved_base: 1_200_000, saved_total: 1_200_000, confirmation_status: "needs_review" },
    ]),
    // attendance_evidence_gaps(from, to): GapRow rows (src/lib/attendanceProof.ts)
    attendance_evidence_gaps: () => (none ? [] : [
      { kind: "proof_contradicts_person", session_id: "ses-a-3", student_id: STUDENTS.quan.id, student_name: STUDENTS.quan.full_name, class_id: CLASSES.movers.id, class_name: CLASSES.movers.name, lesson_date: day(-9), current_status: "Absent", marked_by_person: true, proof_kinds: ["participation_award"], summary: "Given 5 in-class points by the teacher during the lesson." },
    ]),
  };
}

// ---- Admin > Activity (admin-activity-logs) ------------------------------------------------------------------
const activityAnswer = () => {
  const logs = EMPTY ? [] : [
    { id: "log-1", entity: "students", entity_id: STUDENTS.han.id, action: "update", operation: "UPDATE", changed_fields: ["phone"], diff: { old: { phone: null }, new: { phone: "(made up)" } }, actor_user_id: ME.userId, client_ip: null, user_agent: null, occurred_at: iso(0, 9) },
    { id: "log-2", entity: "enrollments", entity_id: "enr-a-7", action: "insert", operation: "INSERT", changed_fields: null, diff: { new: { class_id: CLASSES.movers.id, student_id: LONG.id } }, actor_user_id: ME.userId, client_ip: null, user_agent: null, occurred_at: iso(-1, 15) },
    { id: "log-3", entity: "payments", entity_id: "pay-1", action: "insert", operation: "INSERT", changed_fields: null, diff: { new: { amount: 2400000 } }, actor_user_id: "user-teacher-ha", client_ip: null, user_agent: null, occurred_at: iso(-4, 11) },
  ];
  return { logs, actors: { [ME.userId]: { name: ADMIN, email: null }, "user-teacher-ha": { name: "Cô Trần Thu Hà", email: null } }, entities: ["enrollments", "payments", "students"], total: logs.length, limit: 50, offset: 0 };
};

// ---- Admin > AI actions (ai_actions_list: src/lib/aiActions.ts AiActionRow) ---------------------------------
const aiActions = () => (EMPTY ? [] : [
  { id: "ai-1", created_at: iso(-1, 10), instruction: "Enrol Thảo Nguyên in Movers Sparks from 2 March", summary: ["Enrol Nguyễn Hoàng Phương Thảo Nguyên in Movers Sparks (Tue/Thu) from 2 Mar 2026"], nudges: [], status: "applied", student_id: LONG.id, student_exists: true, reviewed_at: null, undone_at: null, created_by_me: true, created_by_name: ADMIN, undone_by_name: null },
  { id: "ai-2", created_at: iso(-6, 14), instruction: "10% off for Bảo Ngọc for two months", summary: ["10% discount for Lê Bảo Ngọc, Oct and Nov 2026"], nudges: ["Check the sibling discount for this family."], status: "undone", student_id: STUDENTS.ngoc.id, student_exists: true, reviewed_at: iso(-5), undone_at: iso(-5), created_by_me: false, created_by_name: "Thầy Phạm Văn Sơn", undone_by_name: ADMIN },
]);

// ---- Admin > Voices (lesson_monitor_voice_overview: src/lib/voiceAdmin.ts Overview) --------------------------
const voiceOverview = () => ({
  children: EMPTY ? [] : [
    { student_id: STUDENTS.han.id, name: STUDENTS.han.full_name, status: "granted", recorded_at: iso(-30) },
    { student_id: STUDENTS.my.id, name: STUDENTS.my.full_name, status: "granted", recorded_at: iso(-30) },
    { student_id: LONG.id, name: LONG.full_name, status: "withdrawn", recorded_at: iso(-12) },
  ],
  reports: { total: EMPTY ? 0 : 14, with_voice_groups: EMPTY ? 0 : 9 },
  groups: { total: EMPTY ? 0 : 120, answered: EMPTY ? 0 : 84, child: 61, several: 9, teacher: 6, unknown: 8, suggested: 70, suggested_answered_child: 48, suggested_right: 45, learned: 40, waiting_to_learn: 5 },
  by_class: EMPTY ? [] : [{ class_id: CLASSES.starters.id, class_name: CLASSES.starters.name, groups: 70, answered: 50, suggested_answered_child: 30, suggested_right: 28, last_lesson: day(-2) }],
  by_week: EMPTY ? [] : [{ week: day(-14), groups: 40, answered: 30 }, { week: day(-7), groups: 80, answered: 54 }],
  snapshot: EMPTY ? null : {
    published_at: iso(-1, 3),
    stats: {
      enrolment: [{ student_id: STUDENTS.han.id, seconds: 74, samples: 9 }, { student_id: STUDENTS.my.id, seconds: 12, samples: 2 }],
      settings: { shown_model: "wespeaker-resnet34", thresholds: { "wespeaker-resnet34": 0.62 }, margin: 0.05, group_min_s: 1.2, enrol_min_s: 20, models: ["wespeaker-resnet34"] },
      accuracy: { "wespeaker-resnet34": { n: 48, threshold: 0.62, named_correct: 45, named_wrong: 1, not_sure: 2, named_correct_pct: 93.8, named_wrong_pct: 2.1, not_sure_pct: 4.2 } },
    },
  },
});

const ADMIN_TAB = (tab: string, build: () => DbPart = () => world()): ScreenDef => ({ role: "admin", path: "/admin", query: { tab }, name: ADMIN, build });

export const ADMIN_SCREENS: Record<string, ScreenDef> = {
  "admin-students": { role: "admin", path: "/students", name: ADMIN, build: () => world() },
  "admin-student": { role: "admin", path: param("who") === "missing" ? "/students/stu-not-there" : `/students/${STUDENTS.han.id}`, name: ADMIN, build: () => world() },
  "admin-teachers": { role: "admin", path: "/teachers", name: ADMIN, build: () => world() },
  "admin-teacher": { role: "admin", path: "/teachers/tch-ha", name: ADMIN, build: () => world() },
  "admin-families": { role: "admin", path: "/families", name: ADMIN, build: () => world() },
  "admin-family": { role: "admin", path: "/families/fam-1", name: ADMIN, build: () => world() },
  "admin-classes": ADMIN_TAB("classes"),
  "admin-class": { role: "admin", path: `/admin/classes/${CLASSES.starters.id}`, name: ADMIN, build: () => world() },
  "admin-schedule": { role: "admin", path: "/schedule", name: ADMIN, build: () => world() },
  "admin-finance": ADMIN_TAB("finance"),
  "admin-reports": ADMIN_TAB("reports", () => world(() => ({ rpcs: checksRpcs(), tables: { money_change_tuition_pending: [], session_cancel_tuition_pending: [], money_change_overrides: [] } }))),
  "admin-account": ADMIN_TAB("account"),
  "admin-data": ADMIN_TAB("data", () => world(() => ({ functions: { "admin-activity-logs": () => ({ data: activityAnswer(), error: null }) } }))),
  "admin-activity": ADMIN_TAB("activity", () => world(() => ({ functions: { "admin-activity-logs": () => ({ data: activityAnswer(), error: null }) } }))),
  "admin-ai-actions": ADMIN_TAB("ai-actions", () => world(() => ({ rpcs: { ai_actions_list: aiActions } }))),
  "admin-automation": ADMIN_TAB("automation"),
  "admin-reception": ADMIN_TAB("reception"),
  "admin-requests": { role: "admin", path: "/admin/enrollment-requests", name: ADMIN, build: () => world() },
  "admin-voices": ADMIN_TAB("voices", () => world(() => ({ rpcs: { lesson_monitor_voice_overview: voiceOverview } }))),
  "admin-level-defence": ADMIN_TAB("level-defense"),
};
