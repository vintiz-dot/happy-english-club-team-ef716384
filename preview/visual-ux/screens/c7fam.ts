// Aurelia C7 FAM (R10-FAMILY): the family states of round C7, each opened by URL with no click and captured from the
// TOP of the page (never scrolled). Open as  http://localhost:<port>/?screen=<id>&<flags>
//
// Nobody on the account studies now (the roster lists no child; the made-up children below have left):
//   c7fam-reports    Class reports (/student/lesson-reports) for the family login (R10 Major 1: it said "No children are
//                    linked" to a family whose children had all left).
//   c7fam-homework   Homework (/student/assignments), no child shown (R10 Minor 1: it said, in English only, "Choose a
//                    child at the top of the page", with nothing at the top).
//   c7fam-schedule   The Schedule (/student/dashboard?tab=schedule), no child shown (same).
// Flags, the same on all three:
//   (default)        three children have left with bills (Huy still owes, Hà paid up, Minh's carry unreadable):
//                    "The children on this account have left the school", "Lê Gia Huy, who has left: a bill is still
//                    to pay", "See their bills" (/tuition)
//   &left=owing      one child (Lê Gia Huy), a bill still to pay: "Lê Gia Huy has left the school", "A bill is still to
//                    pay.", "The bill for <month> is on the Tuition page.", "See Lê Gia Huy's bill" (filled)
//   &left=clear      one child (Lê Thu Hà), paid up: "Nothing is left to pay on the newest bill.", the link quieter
//   &left=unknown    one child (Lê Quang Minh), the carry unreadable: nothing said about money
//   &left=nobills    the three are on record, no bill of theirs holds money in twelve months: the office sentence
//   &left=nobody     nobody has left either: "No children are linked" with Check again
//   &left=fail       the read of children who have left fails: "We could not check ...", Try again
//   &left=pending    that read never answers: the page's skeleton
//   &roster=fail     (homework, schedule) the list of children cannot be read: the header says "Children could not be
//                    loaded · Try again" and the page says the same words with its own Try again (C8 FAM, R11 Minor 2)
//   &roster=pending  (homework, schedule) the list never answers: the page's skeleton
//   &remember=<id>   (any; main.tsx) the device remembers that child, as every family that has opened the home does.
//                    C8 FAM (R11 Major 1): &remember=kid-left on c7fam-homework / c7fam-schedule is a family whose
//                    remembered child has left: the page draws the has-left state, never his homework (the fixture
//                    then gives his class a homework, so a page that drew it would show it) or his timetable
//   &current=one|two (homework; C8 FAM) one child (Lê Minh Khôi) or two (and Lê Bảo Châu) study now beside the ones
//                    who have left. two, nothing remembered: "Choose a child at the top of the page" (R11 shot list);
//                    two&remember=kid-left: the same, never Huy's homework; one&remember=kid-left: Khôi is chosen
//                    ("Khôi's homework"), never Huy's. Enrolments stay empty, so the Schedule with &current= is not
//                    meaningful here.
// The home and Tuition with the same families: c6fam-home&current=none&left=... and c6fam-tuition&current=none&left=...
// (see c6fam.ts; the home now says whether a bill is still to pay). Dark mode: any of these with &theme=dark.
import { hanoiMonth, param } from "../helpers";
import { FAMILY_CHILD_ID, FAMILY_ID, LEFT_CHILD_ID, SECOND_CHILD_ID, familyShell } from "./family";
import type { DbPart, ScreenDef } from "./types";

/** The same made-up children who have left as c4fam.ts / c6fam.ts (ids and names). */
const HA_ID = "kid-left-ha";
const MINH_ID = "kid-left-minh";

const monthBack = (n: number): string => {
  const [y, m] = hanoiMonth().split("-").map(Number);
  const i = y * 12 + (m - 1) - n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

/** The children who have left that the fixture holds (&left=owing|clear|unknown: one; nobody: none; else three). */
const leftShown = (): string[] => {
  const l = param("left");
  if (l === "nobody") return [];
  if (l === "owing") return [LEFT_CHILD_ID];
  if (l === "clear") return [HA_ID];
  if (l === "unknown") return [MINH_ID];
  return [LEFT_CHILD_ID, HA_ID, MINH_ID];
};

const extraLeftStudents = () => [
  { id: HA_ID, full_name: "Lê Thu Hà", date_of_birth: "2012-03-05", family_id: FAMILY_ID, is_active: false, linked_user_id: null, avatar_url: null },
  { id: MINH_ID, full_name: "Lê Quang Minh", date_of_birth: "2011-11-20", family_id: FAMILY_ID, is_active: false, linked_user_id: null, avatar_url: null },
];

/** As c4fam.ts: Huy part-paid two months back (the empty last month carries it), Hà paid, Minh's carry unreadable. */
const leftBills = () => {
  const bill = (id: string, student_id: string, month: string, total: number, paid: number, carry: number | null) => ({
    id, student_id, month, base_amount: total, discount_amount: 0, total_amount: total, recorded_payment: paid, paid_amount: paid, carry_out_debt: carry,
  });
  return [
    bill("c7-left-1", LEFT_CHILD_ID, monthBack(2), 2_100_000, 1_000_000, 1_100_000),
    bill("c7-left-2", LEFT_CHILD_ID, monthBack(1), 0, 0, 1_100_000),
    bill("c7-left-3", HA_ID, monthBack(5), 2_100_000, 2_100_000, 0),
    bill("c7-left-4", MINH_ID, monthBack(3), 1_500_000, 1_500_000, null),
  ];
};

/** Nobody studying now: only the children who have left are on record (is_active false), and their bills. */
const allLeft = (): DbPart => {
  const shown = leftShown();
  const shell = familyShell();
  const l = param("left");
  const r = param("roster");
  const fail = [...(l === "fail" ? ["invoices"] : []), ...(r === "fail" ? ["families"] : [])];
  const pause = [...(l === "pending" ? ["invoices"] : []), ...(r === "pending" ? ["families"] : [])];
  // C8 FAM: children studying now beside the ones who have left (&current=one|two; default none)
  const cur = param("current");
  const studyingIds = cur === "two" ? [FAMILY_CHILD_ID, SECOND_CHILD_ID] : cur === "one" ? [FAMILY_CHILD_ID] : [];
  return {
    tables: {
      families: shell.families,
      students: [
        ...shell.students.filter((s) => s.is_active === true && studyingIds.includes(s.id)),
        ...shell.students.filter((s) => s.is_active === false && shown.includes(s.id)),
        ...extraLeftStudents().filter((s) => shown.includes(s.id)),
      ],
      invoices: l === "nobills" ? [] : leftBills().filter((b) => shown.includes(b.student_id)),
      enrollments: [],
    },
    keep: ["families", "students"],
    ...(fail.length ? { fail } : {}),
    ...(pause.length ? { pause } : {}),
    // With a remembered child (&remember=) and nobody studying now: one homework a page that drew the departed child's
    // list would show (the fake answers for any child, so not when a child studying now may be drawn: his title names him).
    homeworkRpc: param("remember") && studyingIds.length === 0
      ? {
          homeworks: [
            { id: "c8-left-hw", title: "Review quiz: last class", due_date: monthBack(0) + "-28", body: "Ten questions.", class_id: "cls-left", classes: { name: "Movers Comets (Tue/Thu)" }, homework_files: [] },
          ],
          submissions: [],
        }
      : { homeworks: [], submissions: [] },
  };
};

export const C7_FAM_SCREENS: Record<string, ScreenDef> = {
  "c7fam-reports": { role: "family", path: "/student/lesson-reports", name: "Phụ huynh Lê", build: allLeft },
  "c7fam-homework": { role: "family", path: "/student/assignments", name: "Phụ huynh Lê", build: allLeft },
  "c7fam-schedule": { role: "family", path: "/student/dashboard", query: { tab: "schedule" }, name: "Phụ huynh Lê", build: allLeft },
};
