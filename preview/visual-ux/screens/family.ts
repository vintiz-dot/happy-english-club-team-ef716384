// Family screens. The family login (families.primary_user_id) has two children (made-up names); every page about one
// child names it in the address (?student=<id>, Aurelia C1 FAM).
//   family-tuition   &bill=paid|part|due|overdue|held|unresolved|none  the FIRST child's answer (money.ts); default due
//                    &bill2=...        the second child's answer (default paid: another total, so a switch is visible)
//                    &kids=1           a family with one child (no sibling links, no switcher)
//                    &alike=1          the second child's name starts like the first's (Lê Minh Khôi / Lê Minh Khang)
//                    &long=1           the second child has a long Vietnamese name (it wraps, never cut)
//                    &slow=first       the first child's answer takes 4 s: switch to the second before it lands; the
//                                      late answer must never paint over the second child
//                    &link=other       the address names ANOTHER family's child: never shown, the selected child is
//                    &link=left        the address names this family's OWN child who has left (is_active false, so
//                                      the roster does not list it): the same note, which never says "not on this
//                                      account" (C2 FAM, R5 Minor 1)
//                    &roster=pending   this login's children are never read: the name's place is held, no statement
//                    &roster=fail      this login's children cannot be read: NO statement at all, under the heading
//                                      "Tuition" with "We could not check which child this page is for" + Try again
//                                      (with &student=kid-chau: "... this link is for"); C2 FAM, R5 Major 1
//                    &roster=failafter the first read answers; 2 s after the page loads every later read of the
//                                      families row fails. After the roster's 30 s freshness, a page that reads it
//                                      again (open Reports from the menu) names the child from the first answer, says
//                                      the list could not be loaded, offers Retry and draws no sibling links
//   family-reports   class reports for a family login, ?student=kid-khoi by default; each child has its own reports and
//                    its own review quiz (opens /student/assignments?homework=..); &kids=1, &alike=1, &long=1, &link=
//                    and &roster= as above; &state=loading holds the reports (report-shaped skeleton)
//   family-portrait  the family home with a held lesson whose only row is the untouched seed (Present, nobody's mark,
//                    no note): not counted, and said with its date; &kids=1, &alike=1, &long=1 as above
// main.tsx selects the first child (selected_student_id) only for family-tuition; the other two start with none, as a
// parent's first visit does (the home selects its first child; the reports take the child from the address).
import { ME, buildDb } from "../fixtures";
import { hanoiDay, param } from "../helpers";
import { BILL_KINDS, tuitionAnswer, type BillKind } from "./money";
import type { ScreenDef } from "./types";

export const FAMILY_ID = "fam-preview-le";
export const FAMILY_CHILD_ID = "kid-khoi";
/** The second child: "Lê Bảo Châu" by default; &alike=1 "Lê Minh Khang"; &long=1 a long name. Same id in every case. */
export const SECOND_CHILD_ID = "kid-chau";
/** A child of ANOTHER family (made up): never reachable from this login. */
export const OTHER_FAMILY_CHILD_ID = "kid-other-family";
/** This family's own child who has LEFT (made up; is_active false): the roster does not list it. */
export const LEFT_CHILD_ID = "kid-left";

const ONE = param("kids") === "1";
const secondName = () =>
  param("long") === "1" ? "Lê Nguyễn Hoàng Phương Quỳnh Trâm Anh" : param("alike") === "1" ? "Lê Minh Khang" : "Lê Bảo Châu";
const secondBorn = () => (param("alike") === "1" ? "2014-02-03" : "2019-09-30");

/** What the shell reads for a family login: the family row and its children (useShellQueries). */
export const familyShell = (opts: { otherFamily?: boolean } = {}) => ({
  families: [
    { id: FAMILY_ID, name: "Gia đình Lê", primary_user_id: ME.userId, is_active: true, email: null, phone: null, address: null, sibling_percent_override: null, created_at: "2025-08-01T00:00:00Z" },
    // a second family, with its own login (not this one): only its own child is listed under it
    ...(opts.otherFamily
      ? [{ id: "fam-preview-tran", name: "Gia đình Trần", primary_user_id: "user-preview-other", is_active: true, email: null, phone: null, address: null, sibling_percent_override: null, created_at: "2025-08-01T00:00:00Z" }]
      : []),
  ],
  students: [
    { id: FAMILY_CHILD_ID, full_name: "Lê Minh Khôi", date_of_birth: "2016-04-12", family_id: FAMILY_ID, is_active: true, linked_user_id: null, avatar_url: null },
    ...(ONE ? [] : [{ id: SECOND_CHILD_ID, full_name: secondName(), date_of_birth: secondBorn(), family_id: FAMILY_ID, is_active: true, linked_user_id: null, avatar_url: null }]),
    // this family's own child who has left (always present, never listed by the shell's roster: is_active false)
    { id: LEFT_CHILD_ID, full_name: "Lê Gia Huy", date_of_birth: "2013-06-01", family_id: FAMILY_ID, is_active: false, linked_user_id: null, avatar_url: null },
    ...(opts.otherFamily
      ? [{ id: OTHER_FAMILY_CHILD_ID, full_name: "Trần Gia Bảo", date_of_birth: "2017-01-20", family_id: "fam-preview-tran", is_active: true, linked_user_id: null, avatar_url: null }]
      : []),
  ],
});

/** &roster=pending|fail: the shell's two reads (families, then students) never answer, or fail. */
const rosterTrouble = (): { pause?: string[]; fail?: string[] } => {
  const r = param("roster");
  if (r === "pending") return { pause: ["families"] };
  if (r === "fail") return { fail: ["families"] };
  if (r === "failafter") scheduleRosterFailure();
  return {};
};

/**
 * &roster=failafter: the page's first roster read answers; 2 s after load the families read starts failing (the fake
 * reads the screen's `fail` list on every query, so adding to it later fails every later read).
 */
let failureScheduled = false;
function scheduleRosterFailure() {
  if (failureScheduled || typeof window === "undefined") return;
  failureScheduled = true;
  window.setTimeout(() => {
    const db = buildDb() as { fail?: string[] };
    if (Array.isArray(db.fail) && !db.fail.includes("families")) db.fail.push("families");
  }, 2000);
}

/**
 * &link=other|left: the address names another family's child, or this family's own child who has left. `over`: the
 * link wins over a default ?student= the screen adds (the reports screen names Khôi by default).
 */
const fixLink = (q: URLSearchParams, over = false) => {
  if (q.has("student") && !over) return;
  if (q.get("link") === "other") q.set("student", OTHER_FAMILY_CHILD_ID);
  if (q.get("link") === "left") q.set("student", LEFT_CHILD_ID);
};

const billKind = (name: string, fallback: BillKind): BillKind => {
  const asked = param(name) as BillKind | null;
  return asked && BILL_KINDS.includes(asked) ? asked : fallback;
};

/** One approved class report in the shape get_lesson_reports_for_student returns (made-up words). */
const report = (n: number, child: string, back: number, title: string, titleVi: string, quiz: string | null, attendance: string, highlight: string) => ({
  report_id: `rep-${child}-${n}`,
  session_id: `ses-${child}-${n}`,
  session_date: hanoiDay(-back),
  start_time: "17:30:00",
  class_name: child === FAMILY_CHILD_ID ? "Movers Comets (Tue/Thu)" : "Starters Stars (Mon/Wed)",
  review_homework_id: quiz,
  photos: [],
  class_part: {
    lesson: { title, title_vi: titleVi, summary: `${title}: we practised the unit's words and one sentence pattern.`, summary_vi: `${titleVi}: cả lớp luyện từ vựng của bài và một mẫu câu.` },
    objectives: [{ text: "Use the new words in a full sentence", text_vi: "Dùng từ mới trong một câu đầy đủ", met: "yes" }],
    taught: [],
    words: [],
    structures: [],
    activities: [],
    class_focus: [],
    parents: { tips: [{ en: "Ask for one sentence with a new word at dinner.", vi: "Trong bữa tối, hãy nhờ con nói một câu có từ mới." }], ask_your_child: [], next_lesson: null },
    homework: [],
  },
  part: { highlight, highlight_vi: null, focus_next: null, focus_next_vi: null, attendance, points: 6, work_ids: [], teacher_comment: null, teacher_comment_vi: null },
});

const QUIZ = { [FAMILY_CHILD_ID]: "hw-quiz-khoi", [SECOND_CHILD_ID]: "hw-quiz-chau" } as const;

export const FAMILY_SCREENS: Record<string, ScreenDef> = {
  "family-tuition": {
    role: "family",
    path: "/tuition",
    name: "Phụ huynh Lê",
    // &link=other|left: the address names another family's child, or this family's own child who has left (made up);
    // the page must show the selected child instead, with a note that is true for both.
    fixQuery: (q) => fixLink(q),
    build: () => {
      const first = billKind("bill", "due");
      const second = billKind("bill2", "paid");
      const slowFirst = param("slow") === "first";
      return {
        tables: { ...familyShell({ otherFamily: param("link") === "other" }) },
        keep: ["families", "students"],
        ...rosterTrouble(),
        functions: {
          "calculate-tuition": (body: any) => {
            const id = body?.studentId ?? FAMILY_CHILD_ID;
            const isFirst = id === FAMILY_CHILD_ID;
            const answer = {
              data: tuitionAnswer({
                studentId: id,
                month: body?.month,
                kind: isFirst ? first : second,
                className: isFirst ? "Movers Comets (Tue/Thu)" : "Starters Stars (Mon/Wed)",
                classId: isFirst ? "cls-f2" : "cls-f1",
              }),
              error: null,
            };
            // the first child's answer arrives late: after a switch it must land in its own cache, never on screen
            return slowFirst && isFirst ? { ...answer, delay: 4000 } : answer;
          },
        },
      };
    },
  },

  "family-reports": {
    role: "family",
    path: "/student/lesson-reports",
    name: "Phụ huynh Lê",
    query: { student: FAMILY_CHILD_ID },
    // &link=other|left: as on Tuition (no child is selected on this screen, so with two children nobody is shown,
    // the note says so and the names above are offered)
    fixQuery: (q) => fixLink(q, true),
    build: () => ({
      tables: { ...familyShell({ otherFamily: param("link") === "other" }) },
      keep: ["families", "students"],
      ...rosterTrouble(),
      rpcs: {
        // each child its own approved reports (p_before: the next page, none here)
        get_lesson_reports_for_student: (args: any) => {
          if (args?.p_before) return [];
          const child = args?.p_student;
          if (child === FAMILY_CHILD_ID) {
            return [
              report(1, child, 1, "Weather words", "Từ vựng thời tiết", QUIZ[FAMILY_CHILD_ID], "Present", "Khôi described today's weather in two sentences."),
              report(2, child, 3, "Telling the time", "Nói giờ", null, "Late", "Khôi read the clock times aloud for his group."),
            ];
          }
          if (child === SECOND_CHILD_ID) {
            return [
              report(1, child, 2, "Animals on the farm", "Các con vật ở nông trại", QUIZ[SECOND_CHILD_ID], "Present", "Spoke clearly and helped a partner with spelling."),
            ];
          }
          return [];
        },
      },
      // the review quiz each report links to (StudentAssignments opens ?homework=<id> once the list is in)
      homeworkRpc: {
        homeworks: [
          { id: QUIZ[FAMILY_CHILD_ID], title: "Review quiz: weather words", due_date: hanoiDay(3), body: "Ten questions on this week's words.", class_id: "cls-f2", classes: { name: "Movers Comets (Tue/Thu)" }, homework_files: [] },
          { id: QUIZ[SECOND_CHILD_ID], title: "Review quiz: farm animals", due_date: hanoiDay(4), body: "Match each animal to its sound.", class_id: "cls-f1", classes: { name: "Starters Stars (Mon/Wed)" }, homework_files: [] },
        ],
        submissions: [],
      },
    }),
  },

  "family-portrait": {
    role: "family",
    path: "/family/dashboard",
    name: "Phụ huynh Lê",
    build: () => {
      const shell = familyShell();
      const kids = shell.students;
      // The real shape: a mark has no date of its own; the lesson's date and status come through sessions.
      // marked_by: a person's id, or null for the seeded "Present" nobody made. notes: null as on the real row (C2 FAM:
      // the page finds the seeds with `notes is null`, and the fake compares a missing value as different from null).
      const mark = (n: number, student_id: string, status: string, back: number, markedBy: string | null = "teacher-preview", sessionStatus = "Held") => ({
        id: `att-c1-${n}`, session_id: `ses-c1-${n}`, student_id, status, marked_by: markedBy, notes: null as string | null, sessions: { date: hanoiDay(-back), status: sessionStatus },
      });
      const attendance = [
        mark(1, FAMILY_CHILD_ID, "Present", 1), mark(2, FAMILY_CHILD_ID, "Absent", 6), mark(3, FAMILY_CHILD_ID, "Present", 8),
        // a held lesson nobody marked for Khôi (another child's save made it Held): not attended, said once
        mark(4, FAMILY_CHILD_ID, "Present", 3, null),
        mark(5, FAMILY_CHILD_ID, "Late", 13), mark(6, FAMILY_CHILD_ID, "Present", 15),
        ...(ONE
          ? []
          : [
              mark(7, SECOND_CHILD_ID, "Present", 2), mark(8, SECOND_CHILD_ID, "Present", 9),
              // an untouched seed on a held lesson: not counted, said
              mark(9, SECOND_CHILD_ID, "Present", 4, null),
              // nobody's mark but WITH the evidence note (an award proved she was in the room): counted as attended
              { ...mark(11, SECOND_CHILD_ID, "Present", 11, null), notes: "Auto-marked from evidence: a made-up award in class" },
            ]),
        // a lesson later today, seeded: never shown
        mark(10, FAMILY_CHILD_ID, "Present", 0, null, "Scheduled"),
      ];
      return {
        tables: {
          ...shell,
          enrollments: [
            { student_id: FAMILY_CHILD_ID, class_id: "cls-f2", start_date: hanoiDay(-200), end_date: null },
            ...(ONE ? [] : [{ student_id: SECOND_CHILD_ID, class_id: "cls-f1", start_date: hanoiDay(-120), end_date: null }]),
          ],
          lesson_overviews: [
            { class_id: "cls-f2", lesson_date: hanoiDay(-1), title: "Weather words", summary: "We learned weather words and the question 'What's the weather like?'. Everyone described the sky outside in two sentences.", homework: "Look out of the window each morning this week and say one sentence about the weather." },
            { class_id: "cls-f1", lesson_date: hanoiDay(-2), title: "Animals on the farm", summary: "We learned farm animal names and the pattern 'It has got ...'.", homework: "Draw a farm animal and write: 'It is a ... It has got ...'." },
            { class_id: "cls-f2", lesson_date: hanoiDay(-8), title: "Telling the time", summary: "We read clock times aloud.", homework: null },
          ],
          attendance,
          student_points: [],
          cefr_assessments: [{ student_id: FAMILY_CHILD_ID, level: "A1", assessed_at: hanoiDay(-20), created_at: hanoiDay(-20) }],
          notifications: [],
        },
        keep: ["families"],
        errorOn: ["students"],
        emptyOn: ["students"],
        points: Object.fromEntries(
          kids.map((k, i) => [k.id, { all_time: i === 0 ? 380 : 95, level: { level: i === 0 ? 4 : 2, from: 0, next: 600, progress: 40, to_next: 180 }, classes: [], month: i === 0 ? 40 : 12 }]),
        ),
      };
    },
  },
};
