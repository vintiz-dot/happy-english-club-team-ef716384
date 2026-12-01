// Aurelia C4 FAM (R7-FAMILY): the family states a reviewer must be able to open by URL, with no click and no waiting.
// Added in this file only; family.ts is unchanged. Open them as  http://localhost:<port>/?screen=<id>&<flags>
//
//   c4fam-tuition   the family statement (/tuition) for Khôi (the address names him) with THREE children who have left:
//                     Lê Gia Huy   a part-paid September bill and a carry_out_debt: "Still to pay"
//                     Lê Thu Hà    a paid June bill, carry_out_debt 0: "Nothing left to pay"
//                     Lê Quang Minh a bill whose carry_out_debt is null: "Could not be checked just now"
//                   &left=owing | clear | unknown   only that one child in the part
//                   &left=none                      every left child's bills are empty: no part
//                   &left=fail                      the invoices read fails: the part says it could not check, Try again
//                   &link=left                      the address names Huy: his bill under his name (header says no
//                                                   "Viewing:"); &link=left&left=clear names Hà
//                   &marks=fail | pending           the attendance read fails / never answers (lessons read "Held ·
//                                                   Đã diễn ra" with the note / a skeleton)
//                   &free=1                         Khôi also has a free place (custom rate 0): two lessons of state
//                                                   "free", marked Present by a teacher: read like any other, never
//                                                   "could not be checked"; with &marks=fail they read Held and the note
//                   &bill=due|overdue|part|paid &bill2=...   as on family-tuition (two children owing: &bill=due&bill2=overdue)
//                   The parts have ids to scroll to: #left-children and #tuition-lessons.
//                   C5 FAM: &current=none  every child on the account has left (no child studying now): with three left
//                                          children the note "have left the school" and the list of bills; with
//                                          &left=owing one left child, whose bill opens directly
//                                          &link=left now opens the left child's OWN month, with its bill (the address names
//                                          no month); &link=left&nobill=1 the month with no bill (no download offered)
//                                          &left=fail&known=1  the failed read, said to a family that had a child leave
//                   Scroll: see c5fam.ts (&at=left|lessons|bill), which wraps this screen.
//   c4fam-reports   the class reports page for a family, as family-reports. &roster=failnow: the roster answers, then
//                   0.6 s after load the page's cached roster answer is replaced by a FAILED one and every later read of
//                   the families row fails (C5 FAM: the cache entry is set directly; asking the shell again made its own
//                   loader delete the entry, so the page never settled on "failed"): the RetryNote shows on the page.
//                   The header switcher's failed state is NOT drawn on this page (drawsOwnChildControl); see it on
//                   /student/assignments with the same flag. &link=left|other as family-reports.
//
// Real family-side stand-ins for the two R7 shots that were admin screens:
//   c3-family-two-owing   -> ?screen=c4fam-tuition&bill=due&bill2=overdue   (two children, both with something to pay)
//   c3-student-leaving    -> ?screen=c4fam-tuition&link=left                 (a child who has left, from the family side)
import { hanoiMonth, param } from "../helpers";
import { ME, buildDb } from "../fixtures";
import { BILL_KINDS, tuitionAnswer, type BillKind } from "./money";
import { FAMILY_CHILD_ID, FAMILY_ID, FAMILY_SCREENS, LEFT_CHILD_ID, SECOND_CHILD_ID, familyShell } from "./family";
import type { ScreenDef } from "./types";
import { shellStudentsKey } from "@/hooks/useShellQueries";
import { rememberLeftChildren } from "@/components/family/tuition/useLeftChildren";

const HA_ID = "kid-left-ha";
const MINH_ID = "kid-left-minh";

const monthBack = (n: number): string => {
  const [y, m] = hanoiMonth().split("-").map(Number);
  const i = y * 12 + (m - 1) - n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

const leftAsked = () => param("left");

/** The left children shown by &left= (default all three). */
const leftKidsShown = (): string[] => {
  const l = leftAsked();
  if (l === "none" || l === "fail") return [LEFT_CHILD_ID, HA_ID, MINH_ID];
  if (l === "owing") return [LEFT_CHILD_ID];
  if (l === "clear") return [HA_ID];
  if (l === "unknown") return [MINH_ID];
  return [LEFT_CHILD_ID, HA_ID, MINH_ID];
};

const leftStudents = () =>
  [
    { id: HA_ID, full_name: "Lê Thu Hà", date_of_birth: "2012-03-05", family_id: FAMILY_ID, is_active: false, linked_user_id: null, avatar_url: null },
    { id: MINH_ID, full_name: "Lê Quang Minh", date_of_birth: "2011-11-20", family_id: FAMILY_ID, is_active: false, linked_user_id: null, avatar_url: null },
  ].filter((s) => leftKidsShown().includes(s.id));

/** The bills the left-children read finds (invoices: student_id, month, amounts, trigger-kept carry_out_debt). */
const leftBills = () => {
  const none = leftAsked() === "none";
  const bill = (id: string, student_id: string, month: string, total: number, paid: number, carry: number | null) => ({
    id, student_id, month, base_amount: none ? 0 : total, discount_amount: 0, total_amount: none ? 0 : total,
    recorded_payment: none ? 0 : paid, paid_amount: none ? 0 : paid, carry_out_debt: none ? 0 : carry,
  });
  const all = [
    // Huy: September part-paid; the empty October bill carries the 1.1M forward (the NEWEST bill is the balance)
    bill("c4-left-1", LEFT_CHILD_ID, monthBack(2), 2_100_000, 1_000_000, 1_100_000),
    bill("c4-left-2", LEFT_CHILD_ID, monthBack(1), 0, 0, 1_100_000),
    // Hà: left in the spring; June paid in full
    bill("c4-left-3", HA_ID, monthBack(5), 2_100_000, 2_100_000, 0),
    // Minh: the column is not readable (null): never "nothing to pay"
    bill("c4-left-4", MINH_ID, monthBack(3), 1_500_000, 1_500_000, null),
  ];
  return all.filter((b) => leftKidsShown().includes(b.student_id));
};

/** Teacher-marked Present for every held lesson of every child shown, every month the page offers (and the free place). */
const register = () => {
  const rows: Array<{ id: string; session_id: string; student_id: string; status: string; marked_by: string | null; notes: string | null }> = [];
  const kids = [FAMILY_CHILD_ID, SECOND_CHILD_ID, LEFT_CHILD_ID, HA_ID, MINH_ID];
  for (let back = 0; back < 13; back += 1) {
    const month = monthBack(back);
    for (const kid of kids) {
      for (let i = 0; i < 4; i += 1) rows.push({ id: `c4-att-${kid}-${month}-${i}`, session_id: `ses-bill-${month}-${i}`, student_id: kid, status: "Present", marked_by: "teacher-preview", notes: null });
      for (let i = 0; i < 2; i += 1) rows.push({ id: `c4-attf-${kid}-${month}-${i}`, session_id: `ses-free-${month}-${i}`, student_id: kid, status: "Present", marked_by: "teacher-preview", notes: null });
    }
  }
  return rows;
};

const billKind = (name: string, fallback: BillKind): BillKind => {
  const asked = param(name) as BillKind | null;
  return asked && BILL_KINDS.includes(asked) ? asked : fallback;
};

/** &free=1: the child's free place (custom rate 0): lessons of state "free" and price 0, listed with their mark. */
const withFreePlace = (answer: ReturnType<typeof tuitionAnswer>) => {
  const month = answer.month;
  const freeLessons = [3, 10].map((d, i) => ({
    session_id: `ses-free-${month}-${i}`, date: `${month}-${String(d).padStart(2, "0")}`, class_id: "cls-free", class_name: "Saturday Free Place",
    price_vnd: 0, mark: "Present", held: true, state: "free",
  }));
  return {
    ...answer,
    lessons: [...((answer as any).lessons ?? []), ...freeLessons],
    sessionDetails: [
      ...((answer as any).sessionDetails ?? []),
      ...freeLessons.map((l) => ({ date: l.date, rate: 0, status: "Present", class_id: l.class_id, class_name: l.class_name })),
    ],
  };
};

const fixLink = (q: URLSearchParams) => {
  if (q.get("link") === "left") {
    q.set("student", leftAsked() === "clear" ? HA_ID : leftAsked() === "unknown" ? MINH_ID : LEFT_CHILD_ID);
    // a month in which the left child had no lessons: calculate-tuition made no bill (nothing to download)
    if (q.get("nobill") === "1") q.set("month", monthBack(4));
  }
  else if (q.get("link") === "other") q.set("student", "kid-other-family");
  // nobody studies now: the page's default address names Khôi, who is then not on the account's roster
  else if (q.get("current") === "none") q.delete("student");
};

/**
 * &roster=failnow: the roster answered once (the page holds its last complete answer); 0.6 s after load every later
 * read of the families row fails and the shell's roster is invalidated, so the failure shows at once instead of after
 * the roster's 30 s freshness (R7: the failed-after-load shot was taken before it happened).
 */
let failNowScheduled = false;
function scheduleFailNow() {
  if (failNowScheduled || typeof window === "undefined") return;
  failNowScheduled = true;
  window.setTimeout(() => {
    const db = buildDb() as { fail?: string[] };
    if (Array.isArray(db.fail) && !db.fail.includes("families")) db.fail.push("families");
    // The page's own roster answer becomes the failed one at once (rosterView: complete false = failed, named from the
    // last complete answer the page holds). Not invalidated: the shell's other readers would delete the entry.
    const qc = (window as any).__hecPreviewQueryClient;
    qc?.setQueryData(shellStudentsKey(ME.userId), { students: [], complete: false });
  }, 600);
}

export const C4_FAM_SCREENS: Record<string, ScreenDef> = {
  "c4fam-tuition": {
    role: "family",
    path: "/tuition",
    name: "Phụ huynh Lê",
    query: { student: FAMILY_CHILD_ID },
    fixQuery: (q) => fixLink(q),
    build: () => {
      const first = billKind("bill", "due");
      const second = billKind("bill2", "paid");
      const marks = param("marks");
      const shell = familyShell({ otherFamily: param("link") === "other" });
      const fail = [...(marks === "fail" ? ["attendance"] : []), ...(leftAsked() === "fail" ? ["invoices"] : [])];
      const pause = marks === "pending" ? ["attendance"] : [];
      const free = param("free") === "1";
      // &left=fail&known=1: this session already knew of a left child, so the failed read is said (otherwise it is silent)
      if (param("known") === "1") rememberLeftChildren(ME.userId);
      const shown = new Set(leftKidsShown());
      return {
        tables: {
          ...shell,
          // &current=none: every child on the account has left (the roster lists nobody studying now)
          students: [...shell.students.filter((s) => (s.is_active && param("current") !== "none") || shown.has(s.id)), ...leftStudents()],
          attendance: register(),
          invoices: leftBills(),
        },
        keep: ["families", "students"],
        ...(fail.length ? { fail } : {}),
        ...(pause.length ? { pause } : {}),
        functions: {
          "calculate-tuition": (body: any) => {
            const id = body?.studentId ?? FAMILY_CHILD_ID;
            const month = body?.month ?? hanoiMonth();
            // a left child's month with no bill: calculate-tuition answers the figures with `noBill` and saves nothing
            const leftAnswer = (billMonth: string, kind: BillKind) => {
              const answer = tuitionAnswer({ studentId: id, month, kind: month === billMonth ? kind : "none", className: "Flyers Falcons (Sat)", classId: "cls-f3" });
              return { data: month === billMonth ? answer : { ...answer, noBill: { month, reason: "not_enrolled" }, invoiceSaved: false }, error: null };
            };
            if (id === LEFT_CHILD_ID) return leftAnswer(monthBack(2), "part");
            if (id === HA_ID) return leftAnswer(monthBack(5), "paid");
            if (id === MINH_ID) return leftAnswer(monthBack(3), "paid");
            const isFirst = id === FAMILY_CHILD_ID;
            const base = tuitionAnswer({
              studentId: id,
              month,
              kind: isFirst ? first : second,
              className: isFirst ? "Movers Comets (Tue/Thu)" : "Starters Stars (Mon/Wed)",
              classId: isFirst ? "cls-f2" : "cls-f1",
            });
            return { data: free && isFirst ? withFreePlace(base) : base, error: null };
          },
        },
      };
    },
  },

  "c4fam-reports": {
    ...FAMILY_SCREENS["family-reports"],
    fixQuery: (q) => {
      if (q.get("link") === "other") q.set("student", "kid-other-family");
      if (q.get("link") === "left") q.set("student", LEFT_CHILD_ID);
    },
    build: () => {
      const part = FAMILY_SCREENS["family-reports"].build();
      if (param("roster") === "failnow") scheduleFailNow();
      return part;
    },
  },
};
