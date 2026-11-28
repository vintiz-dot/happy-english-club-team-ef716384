// Student screens added to the original child (fixtures.ts builds her: Nguyễn Hoàng Phương Quỳnh Trâm Anh in
// Starters Stars). These screens only add or replace the rows their page needs.
//   student-achievements  /student/dashboard?tab=achievements   (&points=ok|null|failed|paused works here too)
//   student-schedule      /student/dashboard?tab=schedule
//   student-inactive      a child whose only enrolment ended (InactiveStudentLanding + the class catalogue)
//   student-demo          a child never enrolled (DemoDashboard + the class catalogue)
import { STUDENT_ID } from "../fixtures";
import { day } from "../helpers";
import type { DbPart, ScreenDef } from "./types";

const CLS = { id: "cls-1", name: "Starters Stars (Mon/Wed)" };
const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";

/** The open classes a child can ask to join (ClassCatalog: classes, teachers, enrollment_requests). */
const catalogue = () => ({
  classes: [
    { id: "cls-cat-1", name: "Movers Sparks (Tue/Thu)", is_active: true, description: "Speaking and reading for ages 8-10.", age_range: "8-10", default_teacher_id: "teacher-cat-1", schedule_template: { weeklySlots: [{ dayOfWeek: 2, startTime: "17:30", endTime: "19:00" }, { dayOfWeek: 4, startTime: "17:30", endTime: "19:00" }] }, max_students: 12, session_rate_vnd: 300_000, curriculum: "Oxford Discover 2nd edition, Level 2", visibility_settings: null, default_session_length_minutes: 90, created_at: "2025-08-15T08:00:00Z" },
    { id: "cls-cat-2", name: "Flyers Comets", is_active: true, description: "Exam practice for Cambridge A2 Flyers.", age_range: "10-12", default_teacher_id: "teacher-cat-2", schedule_template: { weeklySlots: [{ dayOfWeek: 6, startTime: "09:00", endTime: "10:30" }] }, max_students: 12, session_rate_vnd: 300_000, curriculum: "Oxford Discover 2nd edition, Level 3", visibility_settings: null, default_session_length_minutes: 90, created_at: "2025-08-15T08:00:00Z" },
  ],
  teachers: [
    { id: "teacher-cat-1", full_name: "Cô Trần Thu Hà", avatar_url: null, bio: "Loves stories and songs.", is_active: true, user_id: null },
    { id: "teacher-cat-2", full_name: "Thầy Phạm Văn Sơn", avatar_url: null, bio: null, is_active: true, user_id: null },
  ],
  enrollment_requests: [],
});

/** The schedule month: lessons of the child's class, marks, points and homework due (StudentScheduleCalendar). */
function scheduleTables(): Record<string, any[]> {
  const sessions: any[] = [];
  for (let d = -20; d <= 10; d++) {
    const date = day(d);
    const dow = new Date(`${date}T12:00:00`).getDay();
    if (dow !== 1 && dow !== 3) continue;
    sessions.push({
      id: `ses-sc-${d}`, class_id: CLS.id, date, start_time: "17:30:00", end_time: "19:00:00", status: d < 0 ? "Held" : "Scheduled",
      class: { name: CLS.name }, classes: { name: CLS.name }, teacher: { full_name: "Cô Trần Thu Hà", avatar_url: null },
    });
  }
  const held = sessions.filter((s) => s.status === "Held");
  return {
    enrollments: [{ id: "enr-1", student_id: STUDENT_ID, class_id: CLS.id, start_date: day(-120), end_date: null, classes: { ...CLS, economy_mode: false, points_to_cash_rate: 0 } }],
    sessions,
    attendance: held.map((s, i) => ({ id: `att-sc-${i}`, session_id: s.id, student_id: STUDENT_ID, status: i === 1 ? "Absent" : "Present", sessions: { date: s.date, status: s.status } })),
    point_transactions: held.map((s, i) => ({ id: `pt-sc-${i}`, student_id: STUDENT_ID, class_id: CLS.id, points: 4 + (i % 3), type: i % 2 ? "homework" : "participation", date: s.date, month: s.date.slice(0, 7), notes: null })),
    homeworks: [
      { id: "hw-sc-1", title: "Unit 5 reading log", due_date: day(-2), class_id: CLS.id, classes: { name: CLS.name } },
      { id: "hw-sc-2", title: "Spelling list 12", due_date: day(3), class_id: CLS.id, classes: { name: CLS.name } },
    ],
    // the past homework was never handed in (STU-LOOKING asks for one)
    homework_submissions: [],
  };
}

const ON_HOME = (tab: string | null, build: () => DbPart): ScreenDef => ({
  role: "student", path: "/student/dashboard", name: CHILD, ...(tab ? { query: { tab } } : {}), build,
});

export const STUDENT_SCREENS: Record<string, ScreenDef> = {
  "student-achievements": ON_HOME("achievements", () => ({})),
  "student-schedule": ON_HOME("schedule", () => ({ tables: scheduleTables() })),
  "student-inactive": ON_HOME(null, () => ({
    tables: {
      ...catalogue(),
      enrollments: [{ id: "enr-1", student_id: STUDENT_ID, class_id: CLS.id, start_date: day(-300), end_date: day(-30), classes: { ...CLS, economy_mode: false, points_to_cash_rate: 0 } }],
    },
  })),
  "student-demo": ON_HOME(null, () => ({ tables: { ...catalogue(), enrollments: [] } })),
};
