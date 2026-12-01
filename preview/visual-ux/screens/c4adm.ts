// C4 ADM (Project Aurelia, corrective round 4): every state R7-ADMIN's fixes draw, reachable by URL with no click.
// Built over the C1 screens' made-up worlds (c1classes.ts, c1authhome.ts, c1profiles.ts); made-up names and amounts
// only. Every screen honours &state=ok|error|empty|loading like the others. docs/project-aurelia/status/C4-ADM.md
// lists what each one should show.
//
//   c4adm-schedule-week-2     S2: /schedule week with two lessons in one slot (Mon and Wed, as c1-schedule-week)
//   c4adm-schedule-week-3     S2: the same week with THREE lessons in one slot (this week's Saturday, 18:00): the long
//                             class (30 min), Starters Stars (90 min) and Movers Sparks (30 min, cancelled)
//   c4adm-schedule-day-3      S2: that Saturday in the day view (three lanes across the whole width)
//   c4adm-home-register       H4: the admin home with two of today's lessons already over and no register taken, one
//                             of them the long Vietnamese class (and Held): "Register not taken" badges. Capture at
//                             1024 (Today under the decisions) and 1280 (Today beside them, time above the class)
//   c4adm-student-own-rate    P2: /students/stu-ngoc, whose Flyers enrolment has its own rate (250.000 ₫)
//   c4adm-student-class-fee   P2: the long-named child with no rate of her own: "Session rate (class fee)"
//   c4adm-student-free-place  P2: the long-named child, a free place (own rate 0) in Movers Sparks now and her own
//                             rate (280.000 ₫) on the ended enrolment (the "Ended" table and its phone rows)
//
// Registration (one line, screens/index.ts): import { C4ADM_SCREENS } from "./c4adm"; ...C4ADM_SCREENS
import { CLASSES, STUDENTS } from "../adminFixtures";
import { day, hanoiToday, iso } from "../helpers";
import { C1_AUTH_HOME_SCREENS } from "./c1authhome";
import { C1_CLASSES_SCREENS, C1_LONG_CLASS } from "./c1classes";
import { C1_PROFILE_SCREENS } from "./c1profiles";
import { LONG } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";

// ---- S2: three lessons in one slot ----------------------------------------------------------------------------

/** Days from today to this week's Saturday (the week runs Monday to Sunday, as the Schedule shows it). */
function toSaturday(): number {
  const dow = new Date(`${day(0)}T12:00:00`).getDay(); // 0 Sunday .. 6 Saturday
  return dow === 0 ? -1 : 6 - dow;
}

/** A lesson shaped like the world's own lessons of that class (same columns and embeds), at the given day and times. */
function lessonLike(tables: Record<string, any[]>, id: string, classId: string, d: number, start: string, end: string, status: string) {
  const sessions = tables.sessions ?? [];
  const template = sessions.find((s: any) => s.class_id === classId) ?? sessions[0];
  const cls = (tables.classes ?? []).find((c: any) => c.id === classId);
  const name = cls?.name ?? template?.class?.name ?? "A class";
  return {
    ...template,
    id,
    class_id: classId,
    date: day(d),
    start_time: `${start}:00`,
    end_time: `${end}:00`,
    status,
    notes: null,
    rate_override_vnd: null,
    canceled_at: status === "Canceled" ? iso(Math.min(d, 0)) : null,
    canceled_by: null,
    canceled_reason: status === "Canceled" ? "Teacher ill (made up)" : null,
    attendance: [],
    classes: { ...(template?.classes ?? {}), id: classId, name },
    class: { name },
  };
}

function scheduleThree(): DbPart {
  const base = C1_CLASSES_SCREENS["c1-schedule-week"].build();
  const tables = { ...(base.tables ?? {}) } as Record<string, any[]>;
  const sat = toSaturday();
  tables.sessions = [
    ...(tables.sessions ?? []),
    lessonLike(tables, "ses-c4-three-long", C1_LONG_CLASS.id, sat, "18:00", "18:30", "Scheduled"),
    lessonLike(tables, "ses-c4-three-starters", CLASSES.starters.id, sat, "18:00", "19:30", "Scheduled"),
    lessonLike(tables, "ses-c4-three-movers", CLASSES.movers.id, sat, "18:00", "18:30", "Canceled"),
  ];
  return { ...base, tables };
}

// ---- H4: today's lessons over, registers not taken -------------------------------------------------------------

/** Hanoi's time of day as minutes since midnight. */
function hanoiMinutesNow(): number {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date())
    .split(":")
    .map(Number);
  return h * 60 + m;
}
const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;

function homeRegister(): DbPart {
  const base = C1_AUTH_HOME_SCREENS["c1-admin-home"].build();
  const tables = { ...(base.tables ?? {}) } as Record<string, any[]>;
  const today = hanoiToday();
  // Both ended a few minutes ago (the agenda decides "over" by the Hanoi clock), so the register badge shows whenever
  // the preview is opened after 00:15.
  const end = Math.max(5, hanoiMinutesNow() - 10);
  const start = Math.max(0, end - 90);
  tables.sessions = [
    ...(tables.sessions ?? []),
    {
      id: "ses-c4-home-long", class_id: C1_LONG_CLASS.id, date: today, start_time: hhmm(start), end_time: hhmm(end), status: "Held",
      class: { name: C1_LONG_CLASS.name }, teacher: { full_name: "Thầy Phạm Văn Sơn" },
    },
    {
      id: "ses-c4-home-starters", class_id: CLASSES.starters.id, date: today, start_time: hhmm(start), end_time: hhmm(end), status: "Scheduled",
      class: { name: CLASSES.starters.name }, teacher: { full_name: "Cô Nguyễn Thị Phương Thảo" },
    },
  ];
  return { ...base, tables };
}

// ---- P2: the enrolment's own rate -------------------------------------------------------------------------------

/** The profile world with the child's enrolments' own rates set (on the profile's rows and on `enrollments`). */
function withRates(rates: Record<string, number | null>, base: ScreenDef): DbPart {
  const built = base.build();
  const tables = { ...(built.tables ?? {}) } as Record<string, any[]>;
  tables.students = (tables.students ?? []).map((s: any) => ({
    ...s,
    enrollments: (s.enrollments ?? []).map((e: any) => (e.id in rates ? { ...e, rate_override_vnd: rates[e.id] } : e)),
  }));
  tables.enrollments = (tables.enrollments ?? []).map((e: any) => (e.id in rates ? { ...e, rate_override_vnd: rates[e.id] } : e));
  return { ...built, tables };
}

/** The world's enrolment ids (adminWorld's ENROL order): Ngọc in Flyers, the long-named child in Movers and the archived class. */
const ENR = { ngocFlyers: "enr-a-3", longMovers: "enr-a-7", longArchived: "enr-a-8" } as const;

const STUDENT = C1_PROFILE_SCREENS["c1-student-long"];

export const C4ADM_SCREENS: Record<string, ScreenDef> = {
  "c4adm-schedule-week-2": C1_CLASSES_SCREENS["c1-schedule-week"],
  "c4adm-schedule-week-3": { role: "admin", path: "/schedule", query: { view: "week" }, name: ADMIN, build: scheduleThree },
  "c4adm-schedule-day-3": {
    role: "admin", path: "/schedule", query: { view: "day", date: day(toSaturday()) }, name: ADMIN, build: scheduleThree,
  },
  "c4adm-home-register": { role: "admin", path: "/admin", name: ADMIN, build: homeRegister },
  "c4adm-student-own-rate": {
    role: "admin", path: `/students/${STUDENTS.ngoc.id}`, name: ADMIN,
    build: () => withRates({ [ENR.ngocFlyers]: 250_000 }, STUDENT),
  },
  "c4adm-student-class-fee": {
    role: "admin", path: `/students/${LONG.id}`, name: ADMIN,
    build: () => withRates({ [ENR.longMovers]: null, [ENR.longArchived]: null }, STUDENT),
  },
  "c4adm-student-free-place": {
    role: "admin", path: `/students/${LONG.id}`, name: ADMIN,
    build: () => withRates({ [ENR.longMovers]: 0, [ENR.longArchived]: 280_000 }, STUDENT),
  },
};
