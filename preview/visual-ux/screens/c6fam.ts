// Aurelia C6 FAM (R9-FAMILY): the family states of round C6, each opened by URL with no click and captured from the
// TOP of the page (these screens never scroll: R9 saw the all-left shots scrolled past their own first screen).
// Open as  http://localhost:<port>/?screen=<id>&<flags>
//
//   c6fam-tuition   c4fam-tuition (Khôi's statement, three children who have left), never scrolled. Every c4fam flag
//                   works (&current=none, &left=owing|clear|unknown|fail, &known=1, &link=left, &nobill=1, &marks=,
//                   &free=1, &bill=, &bill2=); added here:
//                     &left=nobills   the children who have left are on record, but no bill of theirs holds money in
//                                     the twelve months read
//                     &left=nobody    nobody has left (no such child on record)
//                     &left=pending   the read of children who have left never answers
//                   The states R9 asked for, from the top:
//                     &current=none                    all left, three bills: the title, the sentence, the list (no
//                                                      month picker)
//                     &current=none&left=owing         all left, one bill: his statement opens directly; the part below
//                                                      is left out (it would list only him)
//                     &current=none&left=nobills       all left, no bill in twelve months: "have left ... ask the
//                                                      school office", never "No children are linked"
//                     &current=none&left=nobody        nobody linked: "No children are linked" (today's state)
//                     &current=none&left=fail&known=1  the read failed: ONE note and ONE Try again
//                     &current=none&left=pending       the read is out: the page skeleton
//                     &left=owing                      the owing line under Khôi's name, in place (one link naming Huy)
//                     (default)                        Huy owes, Hà and Minh do not: the owing line names Huy
//                     &link=left&nobill=1              a left child's month with no bill: "No lessons in ..." (no name)
//                     &at= is not read here: c5fam-tuition still scrolls to a part for the lesson list (&at=lessons)
//   c6fam-home      the family home (family-portrait); without flags as c5fam-home. With &current=none nobody on the
//                   account studies now:
//                     (default)       three children have left with bills: "The children on this account have left the
//                                     school" and one link "See their bills" (/tuition)
//                     &left=owing     one child (Lê Gia Huy): "Lê Gia Huy has left the school", "See Lê Gia Huy's bills"
//                                     (/tuition?student=kid-left, his own bill)
//                     &left=nobills   on record, no bill in twelve months: the office sentence
//                     &left=nobody    nobody has left either: "No children are linked" with Check again (today's state)
//                     &left=fail      the read of children who have left failed: "could not check", Try again
//                     &left=pending   that read never answers: the portrait skeleton
//   c6fam-homework  Homework (/student/assignments) for the family login, where the header switcher is the page's only
//                   child control. &roster=fail: the list of children cannot be read from the start, so the switcher
//                   says "Children could not be loaded · Try again" (R9: never shot). Without it, the switcher as usual.
// Dark mode: any of these with &theme=dark.
import { hanoiMonth, param } from "../helpers";
import { C4_FAM_SCREENS } from "./c4fam";
import { FAMILY_ID, FAMILY_SCREENS, LEFT_CHILD_ID, familyShell } from "./family";
import type { DbPart, ScreenDef } from "./types";

/** The same made-up children who have left as c4fam.ts (ids and names), for the home. */
const HA_ID = "kid-left-ha";
const MINH_ID = "kid-left-minh";

const monthBack = (n: number): string => {
  const [y, m] = hanoiMonth().split("-").map(Number);
  const i = y * 12 + (m - 1) - n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};

/** The children who have left that the home's fixture holds (&left=owing|clear|unknown: one; nobody: none). */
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
    bill("c6-left-1", LEFT_CHILD_ID, monthBack(2), 2_100_000, 1_000_000, 1_100_000),
    bill("c6-left-2", LEFT_CHILD_ID, monthBack(1), 0, 0, 1_100_000),
    bill("c6-left-3", HA_ID, monthBack(5), 2_100_000, 2_100_000, 0),
    bill("c6-left-4", MINH_ID, monthBack(3), 1_500_000, 1_500_000, null),
  ];
};

/** &left=fail|pending: the invoices read (the last of the three reads of children who have left) fails / never answers. */
const leftTrouble = (part: DbPart): Pick<DbPart, "fail" | "pause"> => {
  const l = param("left");
  const fail = [...(part.fail ?? []), ...(l === "fail" && !(part.fail ?? []).includes("invoices") ? ["invoices"] : [])];
  const pause = [...(part.pause ?? []), ...(l === "pending" ? ["invoices"] : [])];
  return { ...(fail.length ? { fail } : {}), ...(pause.length ? { pause } : {}) };
};

const tuition = C4_FAM_SCREENS["c4fam-tuition"];
const portrait = FAMILY_SCREENS["family-portrait"];

export const C6_FAM_SCREENS: Record<string, ScreenDef> = {
  "c6fam-tuition": {
    ...tuition,
    build: () => {
      const part = tuition.build();
      const l = param("left");
      const tables = { ...(part.tables ?? {}) };
      if (l === "nobills" || l === "nobody") tables.invoices = [];
      if (l === "nobody") tables.students = (tables.students ?? []).filter((s: { is_active?: boolean }) => s.is_active === true);
      return { ...part, tables, ...leftTrouble(part) };
    },
  },
  "c6fam-home": {
    ...portrait,
    build: () => {
      const part = portrait.build();
      if (param("current") !== "none") return part;
      const shown = leftShown();
      const tables = { ...(part.tables ?? {}) };
      // nobody on the account studies now: only the children who have left are on record (is_active false)
      tables.students = [
        ...(tables.students ?? []).filter((s: { id: string; is_active?: boolean }) => s.is_active === false && shown.includes(s.id)),
        ...extraLeftStudents().filter((s) => shown.includes(s.id)),
      ];
      tables.enrollments = [];
      tables.invoices = param("left") === "nobills" ? [] : leftBills().filter((b) => shown.includes(b.student_id));
      return { ...part, tables, ...leftTrouble(part) };
    },
  },
  "c6fam-homework": {
    role: "family",
    path: "/student/assignments",
    name: "Phụ huynh Lê",
    build: () => ({
      tables: { ...familyShell() },
      keep: ["families", "students"],
      // the shell's first read (families) fails, so the list of children is never read on this visit
      ...(param("roster") === "fail" ? { fail: ["families"] } : {}),
      homeworkRpc: { homeworks: [], submissions: [] },
    }),
  },
};
