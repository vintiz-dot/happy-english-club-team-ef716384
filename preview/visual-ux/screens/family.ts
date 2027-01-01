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
//                                      the roster does not list it). C3 FAM (R6 Major 2): that child has a bill holding
//                                      money (see &left=), so the page shows Lê Gia Huy under his name with "has left
//                                      the school" (this month: no bill, "No tuition charged"); with &left=none|fail the
//                                      C2 note instead ("cannot show", reason behind "Why?")
//                    &left=none        the left child's bills hold nothing: no "Children who have left" part
//                    &left=fail        the invoices read fails: no part, nothing said (a refused read adds nobody)
//                                      default: a bill two months back (charged 2.100.000 đ, 1.000.000 đ paid) and an
//                                      empty one last month: the part lists "Lê Gia Huy / Bill for <two months back>"
//                    &marks=fail       the child's attendance read fails: held lessons read "Held · Đã học" (neutral),
//                                      a note says the marks could not be checked, with Try again (C3 FAM, R6 Major 1)
//                    &marks=pending    that read never answers: the lesson list is a skeleton ("Checking the teacher's
//                                      marks"), the figures above are already shown
//                                      default: Khôi's third held lesson this month carries only the untouched seed
//                                      (Present, nobody's mark, no note): "No mark yet · Chưa điểm danh", never
//                                      "Present"; Châu's second carries nobody's mark WITH an evidence note: "Present"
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
import { hanoiDay, hanoiMonth, param } from "../helpers";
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

/** This month (Hanoi) n months back, YYYY-MM. */
const monthBack = (n: number): string => {
  const [y, m] = hanoiMonth().split("-").map(Number);
  const i = y * 12 + (m - 1) - n;
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
};
/** The month of the left child's bill that holds money (C3 FAM). */
const LEFT_BILL_MONTH = () => monthBack(2);

/**
 * C3 FAM (R6 Major 1): the children's own register rows behind tuitionAnswer's held lessons (`ses-bill-<month>-<i>`,
 * i = 0..3 held), for the twelve months the page offers. A teacher's mark everywhere, except: Khôi's third held lesson
 * this month is the untouched seed (Present, marked_by null, notes null), and Châu's second carries nobody's mark with
 * an evidence note (a mark). The left child's held lessons in his bill month are marked.
 */
const tuitionRegister = () => {
  const rows: Array<{ id: string; session_id: string; student_id: string; status: string; marked_by: string | null; notes: string | null }> = [];
  const now = hanoiMonth();
  for (let back = 0; back < 12; back += 1) {
    const month = monthBack(back);
    for (const kid of ONE ? [FAMILY_CHILD_ID] : [FAMILY_CHILD_ID, SECOND_CHILD_ID]) {
      for (let i = 0; i < 4; i += 1) {
        const seed = month === now && kid === FAMILY_CHILD_ID && i === 2;
        const noted = month === now && kid === SECOND_CHILD_ID && i === 1;
        rows.push({
          id: `att-t-${kid}-${month}-${i}`,
          session_id: `ses-bill-${month}-${i}`,
          student_id: kid,
          status: "Present",
          marked_by: seed || noted ? null : "teacher-preview",
          notes: noted ? "Auto-marked from evidence: a made-up award in class" : null,
        });
      }
    }
  }
  for (let i = 0; i < 4; i += 1) {
    rows.push({ id: `att-t-left-${i}`, session_id: `ses-bill-${LEFT_BILL_MONTH()}-${i}`, student_id: LEFT_CHILD_ID, status: "Present", marked_by: "teacher-preview", notes: null });
  }
  return rows;
};

/** C3 FAM (R6 Major 2): the left child's bills (&left=none: only empty ones). The family's current children's bills are not read by the page. */
const leftBills = () => {
  const none = param("left") === "none";
  return [
    { id: "inv-left-1", student_id: LEFT_CHILD_ID, month: LEFT_BILL_MONTH(), base_amount: none ? 0 : 2_100_000, discount_amount: 0, total_amount: none ? 0 : 2_100_000, recorded_payment: none ? 0 : 1_000_000, paid_amount: none ? 0 : 1_000_000 },
    // an empty bill last month: never a reason to list the child
    { id: "inv-left-2", student_id: LEFT_CHILD_ID, month: monthBack(1), base_amount: 0, discount_amount: 0, total_amount: 0, recorded_payment: 0, paid_amount: 0 },
  ];
};

/** One approved class report in the shape get_lesson_reports_for_student returns (made-up words). */
const report = (n: number, child: string, back: number, title: string, titleVi: string, quiz: string | null, attendance: string, highlight: string, more: Record<string, string> = {}) => ({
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
  part: { highlight, highlight_vi: null, focus_next: null, focus_next_vi: null, attendance, points: 6, work_ids: [], teacher_comment: null, teacher_comment_vi: null, ...more },
});

const QUIZ = {
  [FAMILY_CHILD_ID]: "11111111-1111-4111-8111-000000000001",
  [SECOND_CHILD_ID]: "11111111-1111-4111-8111-000000000002",
} as const;
const PREV_HW = {
  [FAMILY_CHILD_ID]: "11111111-1111-4111-8111-000000000003",
  [SECOND_CHILD_ID]: "11111111-1111-4111-8111-000000000004",
} as const;

const familyReportsRpcs = () => ({
  get_lesson_reports_for_student: (args: any) => {
    if (args?.p_before) return [];
    const child = args?.p_student;
    if (child === FAMILY_CHILD_ID) {
      return [
        report(1, child, 1, "Weather words", "Từ vựng thời tiết", QUIZ[FAMILY_CHILD_ID], "Present", "Khôi described today's weather in two sentences.", {
          highlight_vi: "Khôi tả thời tiết hôm nay bằng hai câu.", progress: "Khôi now answers in full sentences.", progress_vi: "Giờ Khôi trả lời bằng cả câu.",
          focus_next: "Next lesson Khôi will ask one question in English.", focus_next_vi: "Buổi sau Khôi sẽ hỏi một câu bằng tiếng Anh.",
          home: "Two minutes at home: ask Khôi about the weather.", home_vi: "Hai phút ở nhà: hỏi Khôi về thời tiết.",
        }),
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
  lesson_report_clips: () => [],
  speaking_journey_for_student: () => [],
  get_video_homework_for_student: () => [],
  get_lesson_review_quiz: () => null,
  get_class_skill_summary: () => null,
  get_student_report_homework_state: (args: any) => {
    const child = args?.p_student;
    if (child === SECOND_CHILD_ID) {
      return {
        last_homework_score: {
          homework_id: PREV_HW[SECOND_CHILD_ID],
          title: "Farm animal flashcards",
          grade: "10/10",
          graded_at: `${hanoiDay(-5)}T10:00:00Z`,
          due_date: hanoiDay(-5),
        },
        homework_statuses: {
          [QUIZ[SECOND_CHILD_ID]]: { status: "pending", grade: null, submitted_at: null, graded_at: null, due_date: hanoiDay(4), title: "Review quiz: farm animals" },
        },
      };
    }
    return {
      last_homework_score: {
        homework_id: PREV_HW[FAMILY_CHILD_ID],
        title: "Telling the time worksheet",
        grade: "9/10",
        graded_at: `${hanoiDay(-4)}T10:00:00Z`,
        due_date: hanoiDay(-4),
      },
      homework_statuses: {
        [QUIZ[FAMILY_CHILD_ID]]: { status: "pending", grade: null, submitted_at: null, graded_at: null, due_date: hanoiDay(3), title: "Review quiz: weather words" },
      },
    };
  },
});

const familyHomeworkRpc = () => ({
  homeworks: [
    { id: QUIZ[FAMILY_CHILD_ID], title: "Review quiz: weather words", due_date: hanoiDay(3), body: "Ten questions on this week's words.", class_id: "cls-f2", classes: { name: "Movers Comets (Tue/Thu)" }, homework_files: [] },
    { id: QUIZ[SECOND_CHILD_ID], title: "Review quiz: farm animals", due_date: hanoiDay(4), body: "Match each animal to its sound.", class_id: "cls-f1", classes: { name: "Starters Stars (Mon/Wed)" }, homework_files: [] },
  ],
  submissions: [],
});

export const FAMILY_SCREENS: Record<string, ScreenDef> = {
  "family-tuition": {
    role: "family",
    path: "/tuition",
    name: "Phụ huynh Lê",
    // &link=other: the address names another family's child (made up): the page shows the selected child instead, with
    // the note. &link=left: this family's own child who has left: shown when a bill of his holds money (C3 FAM), else
    // the same note as for another family's child.
    fixQuery: (q) => fixLink(q),
    build: () => {
      const first = billKind("bill", "due");
      const second = billKind("bill2", "paid");
      const slowFirst = param("slow") === "first";
      const trouble = rosterTrouble();
      // C3 FAM: &marks=fail|pending (the child's register read), &left=fail (the left child's bills read)
      const fail = [...(trouble.fail ?? []), ...(param("marks") === "fail" ? ["attendance"] : []), ...(param("left") === "fail" ? ["invoices"] : [])];
      const pause = [...(trouble.pause ?? []), ...(param("marks") === "pending" ? ["attendance"] : [])];
      return {
        tables: { ...familyShell({ otherFamily: param("link") === "other" }), attendance: tuitionRegister(), invoices: leftBills() },
        keep: ["families", "students"],
        ...(fail.length ? { fail } : {}),
        ...(pause.length ? { pause } : {}),
        functions: {
          "calculate-tuition": (body: any) => {
            const id = body?.studentId ?? FAMILY_CHILD_ID;
            const isFirst = id === FAMILY_CHILD_ID;
            // C3 FAM: the child who has left: his bill month as a part-paid bill, any other month nothing charged
            if (id === LEFT_CHILD_ID) {
              const month = body?.month ?? hanoiMonth();
              return {
                data: tuitionAnswer({ studentId: id, month, kind: month === LEFT_BILL_MONTH() ? "part" : "none", className: "Flyers Falcons (Sat)", classId: "cls-f3" }),
                error: null,
              };
            }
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
      tables: {
        ...familyShell({ otherFamily: param("link") === "other" }),
        profiles: [],
        teachers: [],
        notifications: [],
        classes: [
          { id: "cls-f2", name: "Movers Comets (Tue/Thu)" },
          { id: "cls-f1", name: "Starters Stars (Mon/Wed)" },
        ],
        enrollments: [
          { id: "enr-khoi", student_id: FAMILY_CHILD_ID, class_id: "cls-f2", start_date: hanoiDay(-200), end_date: null, classes: { id: "cls-f2", name: "Movers Comets (Tue/Thu)", economy_mode: false, points_to_cash_rate: null } },
          { id: "enr-chau", student_id: SECOND_CHILD_ID, class_id: "cls-f1", start_date: hanoiDay(-120), end_date: null, classes: { id: "cls-f1", name: "Starters Stars (Mon/Wed)", economy_mode: false, points_to_cash_rate: null } },
        ],
        class_monitors: [],
        school_terms: [],
        skill_assessments: [],
        student_login_streaks: [],
        daily_login_rewards: [],
      },
      keep: ["families", "students", "profiles", "teachers", "notifications", "classes", "enrollments", "class_monitors", "school_terms", "skill_assessments", "student_login_streaks", "daily_login_rewards"],
      ...rosterTrouble(),
      rpcs: familyReportsRpcs(),
      functions: {
        "class-leaderboard": (body: any) => {
          const cat = body?.category ?? null;
          const isSecond = body?.classId === "cls-f1";
          const base = [
            { student_id: "kid-top", name: "Nguyễn Gia Bảo", avatar_url: null, rank: 1, total: 1121, points: 1121, categories: { homework: 420, video: 120, class: 350, streak: 100, reading: 81, vocabulary: 50 }, is_self: false, level: null },
            { student_id: isSecond ? SECOND_CHILD_ID : FAMILY_CHILD_ID, name: isSecond ? "Lê Bảo Châu" : "Lê Minh Khôi", avatar_url: null, rank: 2, total: 445, points: 445, categories: { homework: 160, video: 55, class: 145, streak: 50, reading: 20, vocabulary: 15 }, is_self: true, level: { level: 23, from: 400, next: 600, progress: 22, to_next: 155 } },
            { student_id: "kid-3", name: "Đỗ Khánh Linh", avatar_url: null, rank: 3, total: 390, points: 390, categories: { homework: 140, video: 40, class: 130, streak: 50, reading: 20, vocabulary: 10 }, is_self: false, level: null },
          ];
          const rows = base.map((r) => ({ ...r, points: cat ? (r.categories as Record<string, number>)[cat] ?? 0 : r.total }))
            .sort((a, b) => b.points - a.points)
            .map((r, i) => ({ ...r, rank: r.points > 0 ? i + 1 : null }));
          return {
            data: {
              currentStudentId: isSecond ? SECOND_CHILD_ID : FAMILY_CHILD_ID,
              board: {
                class_id: body?.classId ?? "cls-f2",
                category: cat,
                period: { kind: body?.period ?? "month", from: "2026-12-01", to: "2026-12-31", label: "December 2026", term_id: null, basis: "total" },
                rows,
                champions: [],
                climber: null,
                streak: null,
              },
            },
            error: null,
          };
        },
      },
      // the review quiz each report links to (StudentAssignments opens ?homework=<id> once the list is in)
      homeworkRpc: familyHomeworkRpc(),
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
          profiles: [],
          teachers: [],
          classes: [
            { id: "cls-f2", name: "Movers Comets (Tue/Thu)" },
            { id: "cls-f1", name: "Starters Stars (Mon/Wed)" },
          ],
          student_login_streaks: [],
          daily_login_rewards: [],
        },
        keep: ["families", "profiles", "teachers", "classes", "student_login_streaks", "daily_login_rewards"],
        errorOn: ["students"],
        emptyOn: ["students"],
        rpcs: familyReportsRpcs(),
        homeworkRpc: familyHomeworkRpc(),
        points: Object.fromEntries(
          kids.map((k, i) => [k.id, { all_time: i === 0 ? 380 : 95, level: { level: i === 0 ? 4 : 2, from: 0, next: 600, progress: 40, to_next: 180 }, classes: [], month: i === 0 ? 40 : 12 }]),
        ),
      };
    },
  },
};
