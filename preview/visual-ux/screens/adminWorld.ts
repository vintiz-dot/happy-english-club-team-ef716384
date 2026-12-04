// One made-up school for the admin screens: the people of adminFixtures.ts (so calculate-tuition-bulk and
// calculate-payroll there still agree with the rows) plus a child with a very long name, an archived class and
// a past enrolment. Every row carries only real columns (src/integrations/supabase/types.ts + the migrations);
// a relation a page embeds is nested under the key the page's select names, as PostgREST returns it.
import { CLASSES, STUDENTS } from "../adminFixtures";
import { ME } from "../fixtures";
import { day, hanoiDay, hanoiMonth, hanoiToday, iso, nowIso } from "../helpers";
import { boardOf, levelOf } from "./common";
import { tuitionAnswer } from "./money";

export const LONG = { id: "stu-nguyen", full_name: "Nguyễn Hoàng Phương Thảo Nguyên", family_id: "fam-2" };
export const ARCHIVED = { id: "cls-a5", name: "Summer Camp 2026", is_active: false };

const TEACHERS = {
  ha: { id: "tch-ha", full_name: "Cô Trần Thu Hà", user_id: "user-teacher-ha", is_active: true, hourly_rate_vnd: 180_000, pay_rate_type: "hourly", per_session_rate_vnd: null },
  son: { id: "tch-son", full_name: "Thầy Phạm Văn Sơn", user_id: "user-teacher-son", is_active: true, hourly_rate_vnd: 200_000, pay_rate_type: "hourly", per_session_rate_vnd: null },
  tuan: { id: "tch-tuan", full_name: "Thầy Hoàng Minh Tuấn", user_id: null, is_active: false, hourly_rate_vnd: 170_000, pay_rate_type: "hourly", per_session_rate_vnd: null },
};
const teacherRow = (t: (typeof TEACHERS)[keyof typeof TEACHERS]) => ({
  ...t, email: null, phone: null, avatar_url: null, bio: "Teaches young learners with songs and stories.",
  archived_at: t.is_active ? null : iso(-40), archived_by: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null,
});
const teacherOf: Record<string, (typeof TEACHERS)[keyof typeof TEACHERS]> = {
  [CLASSES.starters.id]: TEACHERS.ha, [CLASSES.movers.id]: TEACHERS.ha, [CLASSES.flyers.id]: TEACHERS.son, [CLASSES.kindy.id]: TEACHERS.son, [ARCHIVED.id]: TEACHERS.tuan,
};
const SLOTS: Record<string, Array<[number, string, string]>> = {
  [CLASSES.starters.id]: [[1, "17:30", "19:00"], [3, "17:30", "19:00"]],
  [CLASSES.movers.id]: [[2, "17:30", "19:00"], [4, "17:30", "19:00"]],
  [CLASSES.flyers.id]: [[6, "09:00", "10:30"]],
  [CLASSES.kindy.id]: [[6, "15:00", "16:00"], [0, "15:00", "16:00"]],
  [ARCHIVED.id]: [],
};
const ALL_CLASSES = [CLASSES.starters, CLASSES.movers, CLASSES.flyers, CLASSES.kindy, ARCHIVED];
export const classRow = (c: { id: string; name: string; is_active: boolean }) => ({
  ...c,
  default_teacher_id: teacherOf[c.id].id,
  teachers: { id: teacherOf[c.id].id, full_name: teacherOf[c.id].full_name },
  session_rate_vnd: c.id === CLASSES.kindy.id ? 225_000 : 300_000,
  default_session_length_minutes: c.id === CLASSES.kindy.id ? 60 : 90,
  schedule_template: { weeklySlots: SLOTS[c.id].map(([d, s, e]) => ({ dayOfWeek: d, startTime: s, endTime: e, teacherId: teacherOf[c.id].id })) },
  curriculum: c.id === CLASSES.flyers.id ? "Oxford Discover 2nd edition, Level 3" : "Oxford Discover 2nd edition, Level 1",
  age_range: c.id === CLASSES.kindy.id ? "4-6" : "7-10",
  description: "Made-up class for the preview.",
  visibility_settings: null, economy_mode: false, points_to_cash_rate: 0, leaderboard_style: null, max_students: 12,
  typical_start_times: null, class_notes: null, allow_teacher_override: false, teacher_lock_window_hours: 24,
  created_at: "2025-08-15T08:00:00Z", updated_at: c.is_active ? "2026-10-01T08:00:00Z" : iso(-60), created_by: null, updated_by: null,
});

// child -> classes now (and one enrolment that ended)
const KIDS = [...Object.values(STUDENTS), { ...LONG, avatar_url: null, is_active: true, deactivated_at: null }];
const ENROL: Array<[student: string, cls: string, start: string, end: string | null]> = [
  [STUDENTS.han.id, CLASSES.starters.id, "2026-01-05", null],
  [STUDENTS.quan.id, CLASSES.movers.id, "2026-01-05", null],
  [STUDENTS.ngoc.id, CLASSES.flyers.id, "2026-01-05", null],
  [STUDENTS.duc.id, CLASSES.kindy.id, "2026-01-05", null],
  [STUDENTS.my.id, CLASSES.starters.id, "2026-01-05", null],
  [STUDENTS.linh.id, CLASSES.flyers.id, "2026-01-05", null],
  [LONG.id, CLASSES.movers.id, "2026-03-02", null],
  [LONG.id, ARCHIVED.id, "2026-06-15", "2026-08-15"],
];
const nameOf = (id: string) => KIDS.find((k) => k.id === id)?.full_name ?? "A child";
const classOf = (id: string) => ALL_CLASSES.find((c) => c.id === id)!;
const DOB: Record<string, string> = {
  [STUDENTS.han.id]: "2017-02-11", [STUDENTS.quan.id]: "2016-07-23", [STUDENTS.ngoc.id]: "2014-11-02", [STUDENTS.duc.id]: "2020-03-30",
  [STUDENTS.my.id]: "2019-05-17", [STUDENTS.linh.id]: "2014-01-09", [LONG.id]: "2016-12-24",
};

export function adminWorld() {
  const classes = ALL_CLASSES.map(classRow);
  const classEmbed = (id: string) => {
    const c = classes.find((x) => x.id === id)!;
    return { ...c, teachers: { id: teacherOf[id].id, full_name: teacherOf[id].full_name }, default_teacher: { id: teacherOf[id].id, full_name: teacherOf[id].full_name } };
  };
  const studentBase = (k: (typeof KIDS)[number]) => ({
    id: k.id, full_name: k.full_name, family_id: k.family_id, avatar_url: null, is_active: k.is_active, deactivated_at: null,
    email: null, phone: null, date_of_birth: DOB[k.id] ?? null, linked_user_id: k.id === STUDENTS.han.id ? "user-family-nguyen" : null,
    secondary_user_id: null, notes: null, status_message: null, cash_on_hand: 0, sibling_discount_from: null, has_synthetic_login: false,
    migration_completed_at: null, created_at: "2025-08-20T08:00:00Z", updated_at: "2026-11-01T08:00:00Z", created_by: null, updated_by: null,
  });
  const enrollments = ENROL.map(([sid, cid, start, end], i) => {
    const k = KIDS.find((x) => x.id === sid)!;
    return {
      id: `enr-a-${i + 1}`, student_id: sid, class_id: cid, start_date: start, end_date: end,
      discount_type: null, discount_value: null, discount_cadence: null, rate_override_vnd: sid === STUDENTS.ngoc.id ? 250_000 : null, allowed_days: null,
      created_at: `${start}T08:00:00Z`, updated_at: `${start}T08:00:00Z`, created_by: null, updated_by: null,
      classes: classEmbed(cid), class: classEmbed(cid),
      students: { ...studentBase(k) }, student: { id: k.id, full_name: k.full_name },
    };
  });
  const families = [
    { id: "fam-1", name: "Nguyễn family", primary_user_id: "user-family-nguyen", email: "nguyen-family@example.invalid", phone: null, address: "Hà Nội", is_active: true, sibling_percent_override: null, created_at: "2025-08-20T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null },
    { id: "fam-2", name: "Gia đình Hoàng", primary_user_id: null, email: null, phone: null, address: null, is_active: true, sibling_percent_override: 0, created_at: "2026-03-01T08:00:00Z", updated_at: "2026-03-01T08:00:00Z", created_by: null, updated_by: null },
  ].map((f) => ({ ...f, students: KIDS.filter((k) => k.family_id === f.id).map((k) => ({ id: k.id, full_name: k.full_name, email: null, phone: null, is_active: true })) }));
  const students = KIDS.map((k) => ({
    ...studentBase(k),
    families: k.family_id ? { name: families.find((f) => f.id === k.family_id)!.name } : null,
    family: k.family_id ? (({ id, name, email, phone, address }) => ({ id, name, email, phone, address }))(families.find((f) => f.id === k.family_id)!) : null,
    enrollments: enrollments.filter((e) => e.student_id === k.id).map((e) => ({
      id: e.id, class_id: e.class_id, start_date: e.start_date, end_date: e.end_date, discount_type: null, discount_value: null, discount_cadence: null,
      classes: { name: e.classes.name, is_active: e.classes.is_active }, class: { id: e.class_id, name: e.classes.name, session_rate_vnd: e.classes.session_rate_vnd, default_teacher: e.classes.default_teacher },
    })),
  }));

  // lessons: the last two weeks and the next week, by each class's weekly slots
  const sessions: any[] = [];
  const attendance: any[] = [];
  let n = 0;
  for (let d = -14; d <= 7; d++) {
    const date = day(d);
    const dow = new Date(`${date}T12:00:00`).getDay();
    for (const c of classes.filter((x) => x.is_active)) {
      for (const [sd, start, end] of SLOTS[c.id]) {
        if (sd !== dow) continue;
        n++;
        const id = `ses-a-${n}`;
        const t = teacherOf[c.id];
        const status = d < 0 ? (n % 11 === 0 ? "Canceled" : "Held") : "Scheduled";
        const marks = d < 0 && status === "Held"
          ? enrollments.filter((e) => e.class_id === c.id && e.end_date === null).map((e, i) => ({ student_id: e.student_id, status: (n + i) % 7 === 0 ? "Absent" : "Present" }))
          : [];
        sessions.push({
          id, class_id: c.id, teacher_id: t.id, date, start_time: `${start}:00`, end_time: `${end}:00`, status, notes: null, rate_override_vnd: null,
          is_manual: false, manual_reason: null, canceled_at: status === "Canceled" ? iso(d) : null, canceled_by: null, canceled_reason: status === "Canceled" ? "Public holiday" : null,
          created_at: iso(-30), updated_at: iso(d), created_by: null, updated_by: null,
          classes: { id: c.id, name: c.name, is_active: true, default_session_length_minutes: c.default_session_length_minutes, schedule_template: c.schedule_template },
          class: { name: c.name },
          teachers: { id: t.id, full_name: t.full_name },
          teacher: { full_name: t.full_name },
          attendance: marks,
        });
        for (const m of marks) attendance.push({
          id: `att-a-${attendance.length + 1}`, session_id: id, student_id: m.student_id, status: m.status, notes: null,
          marked_by: "user-teacher-ha", marked_at: iso(d, 19), created_at: iso(d, 19), updated_at: iso(d, 19),
          sessions: { date, status, class_id: c.id, classes: { name: c.name } },
        });
      }
    }
  }

  const teachers = Object.values(TEACHERS).map(teacherRow);
  const month = hanoiMonth();
  /** Hanoi's day `n` days from today, or `otherwise` when that falls in another month (C11, P14). */
  const inMonth = (n: number, otherwise: string) => {
    const d = hanoiDay(n);
    return d.slice(0, 7) === month ? d : otherwise;
  };
  const participationDay = inMonth(-3, hanoiToday());
  const homeworkDay = inMonth(-6, `${month}-01`);
  const tables: Record<string, any[]> = {
    classes,
    students,
    enrollments,
    families,
    teachers,
    teaching_assistants: [{ id: "ta-mai", full_name: "Lê Thị Mai", user_id: "user-ta-mai", is_active: true, email: null, phone: null, avatar_url: null, bio: null, hourly_rate_vnd: 250_000, pay_rate_type: "per_session", per_session_rate_vnd: 250_000, archived_at: null, archived_by: null, created_at: "2025-09-01T08:00:00Z", updated_at: "2026-09-01T08:00:00Z", created_by: null, updated_by: null }],
    class_teaching_assistants: [{ id: "cta-1", class_id: CLASSES.kindy.id, teaching_assistant_id: "ta-mai", created_at: "2026-01-05T08:00:00Z", created_by: null, classes: { id: CLASSES.kindy.id, name: CLASSES.kindy.name } }],
    session_participants: [],
    sessions,
    attendance,
    class_monitors: [{ id: "mon-1", class_id: CLASSES.starters.id, student_id: STUDENTS.han.id, assigned_at: iso(-20), assigned_by: ME.userId, students: { full_name: STUDENTS.han.full_name, avatar_url: null } }],
    class_schedule_versions: classes.filter((c) => c.is_active).map((c, i) => ({ id: `csv-${i}`, class_id: c.id, effective_from: "2026-01-05", weekly_slots: c.schedule_template.weeklySlots, default_session_length_minutes: c.default_session_length_minutes, note: null, created_at: "2026-01-02T08:00:00Z", created_by: null })),
    school_terms: [],
    economy_transactions: [],
    avatars: [],
    // C11 (R14-ADMIN Minor P14): each row dated inside the month it is filed under, as production's writers file it
    // (`month` from the row's own date). They were dated 3 and 6 days back with this month's `month`, so early in a
    // month a row dated in the month before was drawn at its day number here and the chart ran backwards. Now: the
    // homework 6 days back (else the month's 1st) and the participation 3 days back (else today), so the homework
    // still comes first (on Wed 2 Dec 2026, the capture's pinned day: the 1st and the 2nd). Hanoi's days, read from
    // `Date`, so a capture with its clock pinned agrees.
    point_transactions: enrollments.filter((e) => !e.end_date).flatMap((e, i) => [
      { id: `pt-a-${i}-1`, student_id: e.student_id, class_id: e.class_id, points: 5 + (i % 4), type: "participation", date: participationDay, month, notes: "Spoke in full sentences", homework_id: null, homework_title: null, session_id: null, created_at: `${participationDay}T03:00:00Z`, created_by: "user-teacher-ha" },
      { id: `pt-a-${i}-2`, student_id: e.student_id, class_id: e.class_id, points: 10, type: "homework", date: homeworkDay, month, notes: null, homework_id: "hw-a-1", homework_title: "Unit 4 reading log", session_id: null, created_at: `${homeworkDay}T03:00:00Z`, created_by: "user-teacher-ha" },
    ]),
    homeworks: [
      { id: "hw-a-1", class_id: CLASSES.starters.id, title: "Unit 4 reading log", body: "Read pages 40-43 and write three new words.", due_date: day(-2), created_at: iso(-9), created_by: "user-teacher-ha", student_ids: null, submission_type: null, video_max_seconds: null, homework_files: [], classes: { name: CLASSES.starters.name } },
      { id: "hw-a-2", class_id: CLASSES.movers.id, title: "My weekend (video)", body: "Tell us about your weekend in one minute.", due_date: day(3), created_at: iso(-2), created_by: "user-teacher-ha", student_ids: null, submission_type: "video", video_max_seconds: 60, homework_files: [], classes: { name: CLASSES.movers.name } },
    ],
    cefr_assessments: [
      { id: "ca-1", student_id: STUDENTS.han.id, level: "A1", level_score: 1.4, source: "manual", source_id: null, class_id: CLASSES.starters.id, confidence: null, evidence: null, sub_scores: null, assessed_at: "2026-06-10", created_at: "2026-06-10T08:00:00Z", created_by: ME.userId },
      { id: "ca-2", student_id: STUDENTS.han.id, level: "A2", level_score: 2.1, source: "manual", source_id: null, class_id: CLASSES.starters.id, confidence: null, evidence: null, sub_scores: null, assessed_at: "2026-10-20", created_at: "2026-10-20T08:00:00Z", created_by: ME.userId },
      { id: "ca-3", student_id: LONG.id, level: "A1", level_score: 1.2, source: "manual", source_id: null, class_id: CLASSES.movers.id, confidence: null, evidence: null, sub_scores: null, assessed_at: "2026-09-12", created_at: "2026-09-12T08:00:00Z", created_by: ME.userId },
    ],
    cefr_level_claims: [
      { id: "cl-1", student_id: STUDENTS.han.id, class_id: CLASSES.starters.id, claimed_level: "A2", status: "unverified", defense_open: false, defense_note: null, defense_opened_at: null, defense_opened_by: null, evidence: null, evidence_checked_at: null, case_summary: null, portfolio: null, set_by: ME.userId, created_at: iso(-30), updated_at: iso(-30) },
      { id: "cl-2", student_id: STUDENTS.ngoc.id, class_id: CLASSES.flyers.id, claimed_level: "B1", status: "unverified", defense_open: true, defense_note: "Ready to defend B1.", defense_opened_at: iso(-2), defense_opened_by: ME.userId, evidence: null, evidence_checked_at: null, case_summary: null, portfolio: null, set_by: ME.userId, created_at: iso(-40), updated_at: iso(-2) },
    ],
    cefr_defense_tests: [{ id: "dt-1", student_id: STUDENTS.linh.id, claim_id: null, class_id: CLASSES.flyers.id, target_level: "A2", status: "in_progress", current_stage: 1, stages: [], responses: [], result: null, created_at: iso(-1), created_by: ME.userId, updated_at: iso(-1) }],
    student_standardized_tests: [{ id: "sst-1", student_id: STUDENTS.ngoc.id, test_name: "Cambridge A2 Flyers", test_date: "2026-06-01", overall_score: 13, score_label: "13 shields", skill_scores: { listening: 5, reading: 4, speaking: 4 }, cefr_level: "A2", certificate_ref: "MADE-UP-0001", notes: null, recorded_by: ME.userId, created_at: "2026-06-20T08:00:00Z", updated_at: "2026-06-20T08:00:00Z" }],
    cefr_assessment_drafts: [],
    student_learning_profiles: [],
    exam_reports: [{ id: "er-1", title: "Mid-term test, Unit 1-4", content_html: "<p>Made-up report: listening 8/10, reading 7/10.</p>", file_storage_key: null, file_name: null, file_size: null, exam_date: day(-20), class_id: CLASSES.starters.id, student_id: STUDENTS.han.id, created_by: ME.userId, created_at: iso(-19), updated_at: iso(-19), students: { full_name: STUDENTS.han.full_name }, classes: { name: CLASSES.starters.name } }],
    pause_windows: [],
    discount_definitions: [{ id: "disc-1", name: "Sibling discount", type: "percent", value: 10, cadence: "monthly", is_active: true, start_month: null, end_month: null, amortize_yearly: false, created_at: "2025-08-01T08:00:00Z", created_by: null, updated_at: "2025-08-01T08:00:00Z", updated_by: null }],
    discount_assignments: [{
      id: "da-1", student_id: STUDENTS.my.id, discount_def_id: "disc-1", effective_from: "2026-01-01", effective_to: null, note: null, created_at: "2026-01-01T08:00:00Z", created_by: null, updated_at: "2026-01-01T08:00:00Z", updated_by: null,
      discount_def: { id: "disc-1", name: "Sibling discount", type: "percent", value: 10, cadence: "monthly" },
      discount_definitions: { name: "Sibling discount", type: "percent", value: 10, cadence: "monthly" },
      students: { full_name: STUDENTS.my.full_name },
    }],
    referral_bonuses: [],
    bank_info: [{ id: "bank-1", org_name: "Happy English Club (preview)", org_address: "Made-up address, Hà Nội", bank_name: "Ngân hàng Mẫu", account_name: "HEC PREVIEW", account_number: "0000 0000 0000", vietqr_storage_key: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }],
    enrollment_requests: [
      { id: "req-1", student_id: STUDENTS.han.id, class_id: CLASSES.flyers.id, status: "pending", message: "Bé muốn học thêm buổi thứ Bảy.", created_at: iso(-2), resolved_at: null, resolved_by: null, students: { full_name: STUDENTS.han.full_name }, classes: { name: CLASSES.flyers.name } },
      { id: "req-2", student_id: LONG.id, class_id: CLASSES.starters.id, status: "pending", message: null, created_at: iso(-5), resolved_at: null, resolved_by: null, students: { full_name: LONG.full_name }, classes: { name: CLASSES.starters.name } },
    ],
    audit_log: [
      { id: "al-1", entity: "teacher", entity_id: "tch-ha", action: "update", operation: "UPDATE", changed_fields: ["hourly_rate_vnd"], diff: { old: { hourly_rate_vnd: 170000 }, new: { hourly_rate_vnd: 180000 } }, actor_user_id: ME.userId, client_ip: null, user_agent: null, occurred_at: iso(-12) },
    ],
    staff_pay_rates: [{ id: "spr-1", teacher_id: "tch-ha", assistant_id: null, effective_from: "2026-01-01", pay_rate_type: "hourly", hourly_rate_vnd: 180_000, per_session_rate_vnd: null, note: null, created_at: "2026-01-01T08:00:00Z", created_by: ME.userId }],
    payroll_summaries: [],
    teacher_banking_info: [],
    monthly_finance_snapshots: [],
    payments: [{ id: "pay-1", student_id: STUDENTS.han.id, family_id: "fam-1", amount: 2_400_000, method: "bank_transfer", memo: null, month, occurred_at: iso(-4), source: "receipt", parent_payment_id: null, created_at: iso(-4), created_by: ME.userId }],
    expenditures: [{ id: "exp-1", date: day(-6), amount: 1_200_000, category: "Rent", memo: "Made-up", source_kind: "manual", source_key: null, source_template_id: null, allocation_mode: "school", allocation_class_id: null, allocation_teacher_id: null, allocation_assistant_id: null, created_at: iso(-6), created_by: ME.userId, updated_at: iso(-6) }],
    recurring_expenditures: [],
    recurring_applications: [],
    ledger_entries: [],
    reception_items: [{ id: "ri-1", kind: "announcement", title_en: "Christmas show on 20 December", title_vi: "Biểu diễn Giáng sinh ngày 20/12", body_en: "Families are welcome from 17:00.", body_vi: "Mời gia đình đến từ 17:00.", is_active: true, sort_order: 1, starts_on: null, ends_on: null, image_url: null, images: null, play_seconds: null, sound: null, source_url: null, stat_value: null, student_id: null, video_source: null, video_url: null, youtube_id: null, created_at: iso(-3), created_by: ME.userId, updated_at: iso(-3) }],
    reception_feedback: [
      { id: "fb-1", name: "Phụ huynh bé An", relation: "parent", rating: 5, message: "Cô giáo rất nhiệt tình.", contact: null, may_show: true, approved_at: null, approved_by: null, admin_note: null, created_at: iso(-1) },
      { id: "fb-2", name: null, relation: "parent", rating: 4, message: "Lớp học vui, con thích đi học.", contact: null, may_show: false, approved_at: null, approved_by: null, admin_note: null, created_at: iso(-3) },
    ],
    reception_settings: [{ id: true, display_token: "preview-token-not-real", feedback_url: null, google_review_url: null, zalo_url: null, scene_seconds: 12, sections: null, youtube_every_minutes: 30, helper_seen_at: null, last_seen_at: iso(0), tv_command: null, tv_command_at: null, tv_command_done_at: null, tv_command_result: null, updated_at: iso(-10) }],
    tuition_bill_check_runs: [],
  };

  // the children shown on a class board, by class
  const kidsIn = (cid: string): Array<[string, string, number]> =>
    enrollments.filter((e) => e.class_id === cid && !e.end_date).map((e, i) => [e.student_id, nameOf(e.student_id), 80 - i * 12]);

  const rpcs: Record<string, (args: any) => any> = {
    leaderboard_board: (a: any) => boardOf(a?.p_class ?? CLASSES.starters.id, kidsIn(a?.p_class ?? CLASSES.starters.id)),
    student_points_summary: (a: any) => Object.fromEntries((a?.p_students ?? []).map((id: string) => [id, levelOf(420)])),
  };
  const functions: Record<string, (body: any) => any> = {
    "class-leaderboard": (b: any) => ({ data: { board: boardOf(b?.classId ?? CLASSES.starters.id, kidsIn(b?.classId ?? CLASSES.starters.id)), currentStudentId: null }, error: null }),
    // manage-admin-users listUsers: { users: [{ id, email, created_at, last_sign_in_at, roles, teacher?, family?, students }], total }
    "manage-admin-users": (b: any) => {
      if (b?.action !== "listUsers") return { data: { error: "The preview does not change accounts." }, error: null };
      const users = [
        { id: ME.userId, email: "admin-preview@example.invalid", created_at: "2025-08-01T08:00:00Z", last_sign_in_at: nowIso(), roles: ["admin"], students: [] },
        { id: "user-teacher-ha", email: "ha-preview@example.invalid", created_at: "2025-08-02T08:00:00Z", last_sign_in_at: iso(-1), roles: ["teacher"], teacher: { id: "tch-ha", name: TEACHERS.ha.full_name }, students: [] },
        { id: "user-family-nguyen", email: "nguyen-family@example.invalid", created_at: "2025-08-20T08:00:00Z", last_sign_in_at: iso(-3), roles: ["family"], family: { id: "fam-1", name: "Nguyễn family" }, students: [{ id: STUDENTS.han.id, name: STUDENTS.han.full_name }] },
      ];
      return { data: { users, total: users.length }, error: null };
    },
    "calculate-tuition": (b: any) => ({ data: tuitionAnswer({ studentId: b?.studentId ?? STUDENTS.han.id, month: b?.month, kind: b?.studentId === STUDENTS.quan.id ? "part" : b?.studentId === STUDENTS.ngoc.id ? "due" : "paid", className: CLASSES.starters.name, classId: CLASSES.starters.id }), error: null }),
    // cefr-defense get_state as staff: { success, claim, tests, defense, portfolio, standardized, case }
    "cefr-defense": (b: any) => {
      if (b?.action !== "get_state") return { data: { success: false, error: "The preview does not change levels." }, error: null };
      const claim = tables.cefr_level_claims.find((c) => c.student_id === b?.student_id);
      return {
        data: {
          success: true,
          claim: claim ? { claimed_level: claim.claimed_level, status: claim.status, evidence: null, evidence_checked_at: null } : null,
          tests: [], defense: claim ? { open: claim.defense_open, note: claim.defense_note, opened_at: claim.defense_opened_at } : { open: false, note: null, opened_at: null },
          portfolio: null, standardized: tables.student_standardized_tests.filter((t) => t.student_id === b?.student_id), case: null,
        },
        error: null,
      };
    },
  };
  return { tables, rpcs, functions };
}
