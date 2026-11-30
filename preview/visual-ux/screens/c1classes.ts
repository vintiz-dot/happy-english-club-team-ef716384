// C1 ADM-CLASSES (Project Aurelia): the class workspace, the School Schedule and the ways back between
// them, over adminWorld's made-up school plus one class with a very long Vietnamese name and the lesson
// states this unit draws (held, a register not marked, cancelled today, a holiday, still to come).
// Every screen honours &state=ok|error|empty|loading; the parameters below are the pages' own.
//
// Registration (the lead, screens/index.ts):
//   import { C1_CLASSES_SCREENS } from "./c1classes";   ...C1_CLASSES_SCREENS,
//
//   c1-classes-search    the Classes list searched for the long class (?q=, needs ClassesDirectory's query props)
//   c1-class             the long class, Calendar list (this month)
//   c1-class-month       the same, month grid (?view=month)
//   c1-class-next-month  next month's lessons (?month=YYYY-MM)
//   c1-class-held        filtered to held lessons (?status=Held)
//   c1-class-lesson      a lesson open from the address (?session=), the register not marked
//   c1-class-enrolments  the roster tab with the way to Enrolment changes
//   c1-enrolment-changes /classes (its "Back to ..." appears when a link brings history state)
//   c1-schedule-week     /schedule week (opens at today's first lesson)       c1-schedule-day / -month / -list
//   c1-schedule-past     last week: past lessons legible                       c1-schedule-empty  a week with no lessons
//   c1-schedule-filtered every lesson hidden by a class filter                 c1-schedule-lesson ?session= deep link
import { CLASSES, STUDENTS } from "../adminFixtures";
import { ME } from "../fixtures";
import { day, hanoiMonth, iso } from "../helpers";
import { LONG, adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";

/** A made-up class whose name and teacher are long and carry Vietnamese marks: names must wrap, never be cut. */
export const C1_LONG_CLASS = {
  id: "cls-c1-long",
  name: "Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)",
  is_active: true,
};

/** The long class's lessons, by state. Dates are relative to today, so the states hold on any day. */
export const C1_LESSON = {
  held: "ses-c1-held",
  unmarked: "ses-c1-unmarked",
  cancelledToday: "ses-c1-cancelled-today",
  holiday: "ses-c1-holiday",
  shortNext: "ses-c1-short-next",
  nextWeek: "ses-c1-next-week",
} as const;

const nextMonthKey = () => {
  const [y, m] = hanoiMonth().split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

function c1World(): DbPart {
  const w = adminWorld();
  const tables = w.tables;
  const starters = tables.classes.find((c: any) => c.id === CLASSES.starters.id)!;
  const son = tables.teachers.find((t: any) => t.id === "tch-son")!;
  const slots = [
    { dayOfWeek: 1, startTime: "17:30", endTime: "19:00", teacherId: son.id },
    { dayOfWeek: 3, startTime: "18:00", endTime: "18:30", teacherId: son.id },
  ];
  const longClass = {
    ...starters,
    id: C1_LONG_CLASS.id,
    name: C1_LONG_CLASS.name,
    default_teacher_id: son.id,
    teachers: { id: son.id, full_name: son.full_name },
    schedule_template: { weeklySlots: slots },
  };
  const classEmbed = { ...longClass, default_teacher: { id: son.id, full_name: son.full_name } };

  // Two children in the long class: the long-named child and Hân.
  const base = tables.enrollments[0];
  const kid = (id: string) => tables.students.find((s: any) => s.id === id)!;
  const enrolments = [LONG.id, STUDENTS.han.id].map((sid, i) => ({
    ...base,
    id: `enr-c1-${i + 1}`,
    student_id: sid,
    class_id: C1_LONG_CLASS.id,
    start_date: "2026-09-07",
    end_date: null,
    rate_override_vnd: null,
    classes: classEmbed,
    class: classEmbed,
    students: { ...base.students, id: sid, full_name: kid(sid).full_name },
    student: { id: sid, full_name: kid(sid).full_name },
  }));

  const lesson = (id: string, d: number, start: string, end: string, status: string, marks: Array<{ student_id: string; status: string }>) => ({
    id, class_id: C1_LONG_CLASS.id, teacher_id: son.id, date: day(d), start_time: `${start}:00`, end_time: `${end}:00`, status,
    notes: status === "Holiday" ? "School holiday (made up)" : null, rate_override_vnd: null,
    is_manual: false, manual_reason: null, canceled_at: status === "Canceled" ? iso(d) : null, canceled_by: null,
    canceled_reason: status === "Canceled" ? "Teacher ill (made up)" : null,
    created_at: iso(-30), updated_at: iso(Math.min(d, 0)), created_by: null, updated_by: null,
    classes: { id: C1_LONG_CLASS.id, name: C1_LONG_CLASS.name, is_active: true, default_session_length_minutes: 90, schedule_template: { weeklySlots: slots } },
    class: { name: C1_LONG_CLASS.name },
    teachers: { id: son.id, full_name: son.full_name },
    teacher: { full_name: son.full_name },
    attendance: marks,
  });
  const heldMarks = [
    { student_id: LONG.id, status: "Present" },
    { student_id: STUDENTS.han.id, status: "Absent" },
  ];
  const sessions = [
    lesson(C1_LESSON.held, -7, "17:30", "19:00", "Held", heldMarks),
    lesson(C1_LESSON.holiday, -5, "18:00", "18:30", "Holiday", []),
    lesson(C1_LESSON.unmarked, -2, "18:00", "18:30", "Scheduled", []),
    lesson(C1_LESSON.cancelledToday, 0, "17:30", "19:00", "Canceled", []),
    lesson(C1_LESSON.shortNext, 2, "18:00", "18:30", "Scheduled", []),
    lesson(C1_LESSON.nextWeek, 7, "17:30", "19:00", "Scheduled", []),
  ];
  const attendance = heldMarks.map((m, i) => ({
    id: `att-c1-${i + 1}`, session_id: C1_LESSON.held, student_id: m.student_id, status: m.status, notes: null,
    marked_by: "user-teacher-son", marked_at: iso(-7, 19), created_at: iso(-7, 19), updated_at: iso(-7, 19),
    sessions: { date: day(-7), status: "Held", class_id: C1_LONG_CLASS.id, classes: { name: C1_LONG_CLASS.name } },
  }));

  return {
    tables: {
      ...tables,
      classes: [...tables.classes, longClass],
      enrollments: [...tables.enrollments, ...enrolments],
      sessions: [...tables.sessions, ...sessions],
      attendance: [...tables.attendance, ...attendance],
      class_schedule_versions: [
        ...tables.class_schedule_versions,
        { id: "csv-c1", class_id: C1_LONG_CLASS.id, effective_from: "2026-09-07", weekly_slots: slots, default_session_length_minutes: 90, note: null, created_at: "2026-09-01T08:00:00Z", created_by: null },
      ],
      profiles: [{ id: ME.userId, display_name: ADMIN, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }],
    },
    rpcs: w.rpcs,
    functions: {
      ...w.functions,
      // The class page asks for its staff pay only on "Show": one made-up line for the long class.
      "calculate-payroll": () => ({
        data: {
          locked: false,
          payrollData: [
            { teacherId: son.id, teacherName: son.full_name, staffType: "teacher", totalAmountActual: null, sessionDetailsActual: [], sessionDetailsProjected: [{ class_id: C1_LONG_CLASS.id, amount: 600_000 }, { class_id: C1_LONG_CLASS.id, amount: 300_000 }] },
          ],
        },
        error: null,
      }),
    },
  };
}

const CLASS_PATH = `/admin/classes/${C1_LONG_CLASS.id}`;
const cls = (query: Record<string, string>): ScreenDef => ({ role: "admin", path: CLASS_PATH, query, name: ADMIN, build: c1World });
const schedule = (query: Record<string, string>): ScreenDef => ({ role: "admin", path: "/schedule", query, name: ADMIN, build: c1World });

export const C1_CLASSES_SCREENS: Record<string, ScreenDef> = {
  "c1-classes-search": { role: "admin", path: "/admin", query: { tab: "classes", q: "Tiếng Anh" }, name: ADMIN, build: c1World },
  "c1-class": cls({ tab: "calendar" }),
  "c1-class-month": cls({ tab: "calendar", view: "month" }),
  "c1-class-next-month": cls({ tab: "calendar", month: nextMonthKey() }),
  "c1-class-held": cls({ tab: "calendar", status: "Held" }),
  "c1-class-lesson": cls({ tab: "calendar", session: C1_LESSON.unmarked }),
  "c1-class-enrolments": cls({ tab: "enrollments" }),
  "c1-enrolment-changes": { role: "admin", path: "/classes", name: ADMIN, build: c1World },
  "c1-schedule-week": schedule({ view: "week" }),
  "c1-schedule-day": schedule({ view: "day" }),
  "c1-schedule-month": schedule({ view: "month" }),
  "c1-schedule-list": schedule({ view: "agenda" }),
  "c1-schedule-past": schedule({ view: "week", date: day(-7) }),
  "c1-schedule-empty": schedule({ view: "week", date: day(70) }),
  "c1-schedule-filtered": schedule({ view: "week", cls: encodeURIComponent("Summer Camp 2026") }),
  "c1-schedule-lesson": schedule({ view: "week", session: C1_LESSON.unmarked }),
};
