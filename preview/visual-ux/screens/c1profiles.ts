// Aurelia C1 ADM-PROFILES: the student / teacher / family profiles and the people directories in the states the
// unit has to show (docs/project-aurelia/status/C1-ADM-PROFILES.md lists the URLs, clicks and what to expect).
// Built over the admin world of adminWorld.ts; every row is a copy of a world row with real columns only. Every
// screen honours &state=ok|error|empty|loading like the others.
//   c1-students-filtered   /students with a search and a sort in the address (the list restores them)
//   c1-student-long        the long-named child, opened from that filtered list (?from=...): "Back to students (filtered)"
//   c1-student-decisions   the same child: enrolment ending in 5 days, no date of birth (two decisions), a login whose address lookup fails
//   c1-teachers-filtered   /teachers with a search in the address
//   c1-teacher-new         an active teacher with no class, no sign-in and a 0 pay rate (two things to decide)
//   c1-teacher-roles-failed the classes read fails: the header says "Could not be loaded", never 0
//   c1-families-filtered   /families with a search in the address
//   c1-family-three        a family of three: one inactive, one with a sibling-discount hold, no sign-in, 5 % override
//   c1-family-empty        an active family with no children, its login a different address from its e-mail
//
// C3 ADM (R6): every screen here also answers `admin_balances_to_check()` (the family page reads it), so the family
// pages show a READY balance instead of the failed state R6 captured: the family of three owes 2.750.000 ₫ from two
// children (its first decision says so and offers "See each child's bills"). &balances=none|failed as on the home.
//   c3-student-leaving     N1: the long-named child whose only class ends in 5 days: "In class now" shows the class
//                          with "Leaves on <date>" (it showed "Every enrolment has an end date" under "In 1 class now")
//   c3-student-later       N1: the same child enrolled only from 10 days on: "Starting later" with "Starts on <date>"
//   c3-family-two-owing    F1: the family of three (opened directly, so "Back to families"): its balance is the first line
//                          of Needs a decision, before the facts on a phone, with "See each child's bills"
//
// C2 ADM (QA-ENGINEERING-2 Minor 7): a directory's search is no longer written to the address and a profile link no
// longer carries `?from=`. The `q` and `from` queries below are now OLD LINKS: the page opens with what they name,
// remembers it for this tab, and takes them out of the address at once (replace). So after these screens load the
// address shows only `sort=` (students) or nothing; "Back to students (filtered)" still returns to the search.
import { STUDENTS } from "../adminFixtures";
import { ME } from "../fixtures";
import { day, param } from "../helpers";
import { LONG, adminWorld } from "./adminWorld";
import type { DbPart, ScreenDef } from "./types";

const ADMIN = "Cô Nguyễn Thị Lan (admin)";

type World = ReturnType<typeof adminWorld>;

/**
 * `admin_balances_to_check()` as the function returns it (RETURNS TABLE, largest first), for the family pages here
 * (C3): the family of three owes from two children; the Hoàng family from its long-named child. Made-up amounts.
 * &balances=none: an empty answer; &balances=failed: the call is refused (an ErrorState, never "nothing owed").
 */
function balancesAnswer(): any {
  const v = param("balances");
  if (v === "none") return [];
  if (v === "failed") return { __error: { message: "permission denied for function admin_balances_to_check", code: "42501", details: null, hint: null } };
  return [
    { family_id: "fam-2", student_id: null, display_name: "Gia đình Hoàng", child_names: LONG.full_name, payable_vnd: 4_200_000, months_unpaid: 3, oldest_unpaid_month: null },
    { family_id: FAM3.id, student_id: null, display_name: FAM3.name, child_names: `${THREE[0].full_name}, ${THREE[1].full_name}`, payable_vnd: 2_750_000, months_unpaid: 2, oldest_unpaid_month: null },
  ];
}

/** The admin world, edited in place by `edit`, plus the signed-in admin's profile row. */
function c1World(edit: (w: World) => void = () => {}, extra: Partial<DbPart> = {}): DbPart {
  const w = adminWorld();
  edit(w);
  return {
    ...extra,
    tables: {
      ...w.tables,
      profiles: [{ id: ME.userId, display_name: ADMIN, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }],
    },
    rpcs: { ...(w.rpcs ?? {}), admin_balances_to_check: () => balancesAnswer() },
    functions: w.functions,
  };
}

// ---- N1: the long-named child whose only class ends soon, or starts later ------------------------------------
function longChildLeaving(w: World) {
  const s = w.tables.students.find((r) => r.id === LONG.id);
  // only the class running now, ending in 5 days (the ended archived class stays, under "Ended")
  for (const e of s?.enrollments ?? []) if (e.end_date === null) e.end_date = day(5);
  for (const e of w.tables.enrollments) if (e.student_id === LONG.id && e.end_date === null) e.end_date = day(5);
}
function longChildLater(w: World) {
  const s = w.tables.students.find((r) => r.id === LONG.id);
  for (const e of s?.enrollments ?? []) if (e.end_date === null) e.start_date = day(10);
  for (const e of w.tables.enrollments) if (e.student_id === LONG.id && e.end_date === null) e.start_date = day(10);
}

/** The student directory's address as the list writes it (URLSearchParams encoding). */
const studentsListUrl = (q: string, sort: string) => `/students?${new URLSearchParams({ q, sort }).toString()}`;

// ---- the long-named child with three things to decide -------------------------------------------------------
function longChildDecisions(w: World) {
  const s = w.tables.students.find((r) => r.id === LONG.id);
  if (!s) return;
  s.date_of_birth = null;
  s.linked_user_id = "user-long-login"; // the lookup of its address fails (fail: fn:manage-admin-users)
  for (const e of s.enrollments ?? []) if (e.class_id === "cls-a2") e.end_date = day(5);
  for (const e of w.tables.enrollments) if (e.student_id === LONG.id && e.class_id === "cls-a2") e.end_date = day(5);
}

// ---- a new teacher: active, no class, no sign-in, rate 0 ---------------------------------------------------
const NEW_TEACHER = { id: "tch-c1-new", full_name: "Cô Đỗ Thị Thanh Hương Giang" };
function addNewTeacher(w: World) {
  const base = w.tables.teachers.find((t) => t.id === "tch-ha");
  if (!base) return;
  w.tables.teachers.push({
    ...base,
    id: NEW_TEACHER.id,
    full_name: NEW_TEACHER.full_name,
    user_id: null,
    is_active: true,
    archived_at: null,
    hourly_rate_vnd: 0,
    per_session_rate_vnd: null,
    pay_rate_type: "hourly",
    email: "huong-giang-preview@example.invalid",
    phone: "0900 000 111",
  });
}

// ---- a family of three, and an empty family ----------------------------------------------------------------
const FAM3 = { id: "fam-c1-3", name: "Gia đình Trần Nguyễn Bảo Ngọc Châu" };
const FAM_EMPTY = { id: "fam-c1-empty", name: "Gia đình Lê Phương" };
const THREE = [
  { id: "stu-c1-an", full_name: "Trần Nguyễn Bảo An", is_active: true, hold: null as string | null },
  { id: "stu-c1-chau", full_name: "Trần Nguyễn Bảo Ngọc Châu Anh", is_active: true, hold: day(40) },
  { id: "stu-c1-minh", full_name: "Trần Nguyễn Minh Khôi", is_active: false, hold: null as string | null },
];
function addFamilies(w: World) {
  const kid = w.tables.students.find((r) => r.id === STUDENTS.quan.id);
  const fam = w.tables.families.find((f) => f.id === "fam-2");
  if (!kid || !fam) return;
  for (const k of THREE) {
    w.tables.students.push({
      ...kid,
      id: k.id,
      full_name: k.full_name,
      family_id: FAM3.id,
      is_active: k.is_active,
      deactivated_at: k.is_active ? null : "2026-09-30T08:00:00Z",
      sibling_discount_from: k.hold,
      linked_user_id: null,
      families: { name: FAM3.name },
      family: { id: FAM3.id, name: FAM3.name, email: null, phone: null, address: null },
      enrollments: [],
    });
  }
  w.tables.families.push({
    ...fam,
    id: FAM3.id,
    name: FAM3.name,
    primary_user_id: null,
    email: "tran-family-preview@example.invalid",
    phone: "0900 000 222",
    address: "Made-up street, Ba Đình, Hà Nội",
    sibling_percent_override: 5,
    is_active: true,
    students: THREE.map((k) => ({ id: k.id, full_name: k.full_name, email: null, phone: null, is_active: k.is_active })),
  });
  w.tables.families.push({
    ...fam,
    id: FAM_EMPTY.id,
    name: FAM_EMPTY.name,
    // the Nguyễn family's login (its address is nguyen-family@...), a different address from this family's e-mail
    primary_user_id: "user-family-nguyen",
    email: "le-phuong-preview@example.invalid",
    phone: null,
    address: null,
    sibling_percent_override: null,
    is_active: true,
    students: [],
  });
}

export const C1_PROFILE_SCREENS: Record<string, ScreenDef> = {
  "c1-students-filtered": {
    role: "admin", path: "/students", query: { q: "Thảo", sort: "name-desc" }, name: ADMIN, build: () => c1World(),
  },
  "c1-student-long": {
    role: "admin", path: `/students/${LONG.id}`, query: { from: studentsListUrl("Thảo", "name-desc") }, name: ADMIN, build: () => c1World(),
  },
  "c1-student-decisions": {
    role: "admin", path: `/students/${LONG.id}`, name: ADMIN,
    build: () => c1World(longChildDecisions, { fail: ["fn:manage-admin-users"] }),
  },
  "c1-teachers-filtered": {
    role: "admin", path: "/teachers", query: { q: "Sơn" }, name: ADMIN, build: () => c1World(addNewTeacher),
  },
  "c1-teacher-new": {
    role: "admin", path: `/teachers/${NEW_TEACHER.id}`, query: { from: `/teachers?${new URLSearchParams({ q: "Hương" }).toString()}` }, name: ADMIN,
    build: () => c1World(addNewTeacher),
  },
  "c1-teacher-roles-failed": {
    role: "admin", path: "/teachers/tch-ha", name: ADMIN, build: () => c1World(() => {}, { fail: ["classes"] }),
  },
  "c1-families-filtered": {
    role: "admin", path: "/families", query: { q: "Gia đình" }, name: ADMIN, build: () => c1World(addFamilies),
  },
  "c1-family-three": {
    role: "admin", path: `/families/${FAM3.id}`, query: { from: `/families?${new URLSearchParams({ q: "Gia đình" }).toString()}` }, name: ADMIN,
    build: () => c1World(addFamilies),
  },
  "c1-family-empty": {
    role: "admin", path: `/families/${FAM_EMPTY.id}`, name: ADMIN, build: () => c1World(addFamilies),
  },
  // C3 ADM (R6 N1, F1): see the header.
  "c3-student-leaving": {
    role: "admin", path: `/students/${LONG.id}`, name: ADMIN, build: () => c1World(longChildLeaving),
  },
  "c3-student-later": {
    role: "admin", path: `/students/${LONG.id}`, name: ADMIN, build: () => c1World(longChildLater),
  },
  "c3-family-two-owing": {
    role: "admin", path: `/families/${FAM3.id}`, name: ADMIN, build: () => c1World(addFamilies),
  },
};
