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
//
// Aurelia C9 FAM (R12-FAMILY): the More sheet's four pages, with the same families and the same flags:
//   c7fam-journal    /student/journal        (Minor 2: said "Choose a student profile to open the journal.")
//   c7fam-videos     /student/videos         (Minor 2: said "Choose a child at the top of the page to see their videos.")
//   c7fam-gallery    /student/class-gallery  (Minor 2: the same, for class work)
//   c7fam-resources  /student/resources      (Minor 2: also resolved a child by linked_user_id with no "studying now" test)
// With &remember=kid-left and nobody studying now the fixture also gives ANY child a class-gallery item ("Poster: my
// street") and a video report ("My weekend"), so a page that drew the departed child's gallery or videos would show
// them. &current=two on these four: "Choose a child at the top of the page / This page then shows <what> for that child."
//   &roster=failnow  (c7fam-homework with &current=one; Minor 3) Khôi is chosen and his homework drawn, then the list of
//                    children fails mid-visit (as after its 30 s freshness on a flaky phone): the title still names him
//                    ("Khôi's homework"), from this login's last complete answer, beside the header's failure.
//                    C10 FAM (R13 Minor 5): the header keeps the answer it read on mount, so in the app it says the failure
//                    on the NEXT page the parent opens (each page renders its own Layout). The fixture now draws that
//                    page: after the flip it opens the page again (an unknown address, which main.tsx's `*` route sends
//                    straight back), so the header mounts afresh and reads the failed list. It checks the frame: the
//                    header's "Children could not be loaded" and Khôi's name both on screen (data-preview-ready), else
//                    <html data-preview-error> (drawn as a red band by the capture).
// &picker=1 (main.tsx, any family screen) mounts the shell's "Who is this for?" picker as the app does.
// C10 FAM (R13 Minor 5): the homework answer is now PER CHILD (get_student_homeworks by p_student_id): the departed child
// (Lê Gia Huy) always has "Review quiz: last class", Khôi has "Spelling list 12" only with &roster=failnow, anyone else
// none. So &current=two&remember=kid-left&picker=1 proves "never his homework": a page that drew Huy's list would show
// his quiz behind the dialog (before, nothing was planted there and the frame was the same file as the one without him);
// and with &remember= the fixture sets data-preview-error if the departed child's homework is ever asked for.
// C11 FAM (R14-FAMILY Major 1): c7fam-journal with a child shown (&current=one, or &current=two&remember=kid-khoi |
// kid-chau) holds one teacher's note about Khôi and three journals that are NOT his: the parent's own personal note, a
// class journal and one the parent wrote "with the teacher". The family page reads only the notes about the child shown,
// so Khôi's page lists his note and Châu's says none is shown. The frame checks itself (data-preview-plan, then -ready,
// or -error when a journal that is not the child's, or a write button, is on the page, or the list never draws).
//   &journal=fail|pending  (c7fam-journal with a child shown) the notes cannot be read / never answer: the parent's
//                    failure with Try again in both languages, or the list's skeleton.
// C11 FAM (R14-FAMILY Minors 1, 2, 7): c7fam-videos with a child shown also has Khôi's class and its video wall (his
// own video and a classmate's), so the wall is drawn for a parent (no emoji, the Vietnamese date); the frame checks that
// neither heading carries an emoji. &at=wall scrolls to the wall. &journey=fail|pending: the speaking journey cannot be
// read (its failure with Try again) / never answers (its skeleton).
// C11 FAM (R14 Minors 1, 3): c7fam-resources with a child shown says once that nothing is shared (no count of 0, no
// search). &res=some gives Khôi's class two shared resources (an enrolment of this screen only): the count, the search's
// label, its count and reset in both languages. &res=fail: the shared list cannot be read (the parent's failure, Try
// again in both languages, and no count or search over it).
import { hanoiMonth, param } from "../helpers";
import { ME, buildDb } from "../fixtures";
import { shellStudentsKey } from "@/hooks/useShellQueries";
import { confirmedRosterKey } from "@/components/family/useFamilyRoster";
import { familyCopy } from "@/lib/copy/family";
import { studentCopy } from "@/lib/copy/student";
import { FAMILY_CHILD_ID, FAMILY_ID, FAMILY_SCREENS, LEFT_CHILD_ID, SECOND_CHILD_ID, familyShell } from "./family";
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
  // C9 FAM (R12 Minor 3): the list answers, a child is chosen, then the list fails mid-visit
  const failNow = r === "failnow" && studyingIds.length > 0;
  if (failNow) scheduleRosterFailsMidVisit();
  // C9 FAM (R12 Minor 2): the departed child remembered and nobody studying now: what his gallery and videos would show
  const leftRemembered = !!param("remember") && studyingIds.length === 0;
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
      // C11 FAM (R14 Major 1): the journals (see the top); none without a child studying now
      journals: studyingIds.length > 0 ? journalRows() : [],
      journal_members: [],
    },
    keep: ["families", "students"],
    ...(fail.length ? { fail } : {}),
    ...(pause.length ? { pause } : {}),
    // C10 FAM (R13 Minor 5): the homework answer PER CHILD (see the top). The departed child always has his quiz, so a
    // page that drew his list would show it, also with children studying now (each child's title names him); Khôi has
    // his list with &roster=failnow, so the frame shows a list under his name after the list of children fails.
    rpcs: {
      get_student_homeworks: (args: any) => homeworkFor(args?.p_student_id ?? null, failNow),
      ...(leftRemembered
        ? {
            class_work_gallery: () => [
              { share_id: "c9-left-share", class_id: "cls-left", class_name: "Movers Comets (Tue/Thu)", title: "Poster: my street", kind: "link", file_name: null, external_url: "https://example.com/poster", students: [{ id: LEFT_CHILD_ID, name: "Lê Gia Huy" }], work_at: monthBack(2) + "-14T10:00:00", is_teamwork: false },
            ],
            get_video_progress: () => ({
              videos: [
                { video_submission_id: "c9-left-vp", homework_title: "My weekend", date: monthBack(2) + "-10", score: 64, criteria: [{ key: "clarity", label: "Speaking clearly", score: 3, max: 5 }], gaps: [] },
              ],
            }),
          }
        : {}),
      // C10 FAM (R13 Minor 1): with a child studying now (&current=), the More pages drawn for him have something to say:
      // Khôi's speaking journey (three checked videos, rising) and one piece in his class's gallery; nobody else has any.
      ...(studyingIds.length > 0
        ? {
            get_video_progress: (args: any) => ({
              videos: args?.p_student === FAMILY_CHILD_ID
                ? [
                    { video_submission_id: "c10-khoi-vp1", homework_title: "My family", date: monthBack(1) + "-06", score: 58, criteria: [{ key: "clarity", label: "Speaking clearly", score: 3, max: 5 }], gaps: [{ error_type: "grammar", error_text: "She have two brothers", corrected_text: "She has two brothers", cefr_topic: "present simple" }] },
                    { video_submission_id: "c10-khoi-vp2", homework_title: "My weekend", date: monthBack(1) + "-20", score: 66, criteria: [{ key: "clarity", label: "Speaking clearly", score: 3, max: 5 }], gaps: [{ error_type: "grammar", error_text: "He go to school", corrected_text: "He goes to school", cefr_topic: "present simple" }] },
                    { video_submission_id: "c10-khoi-vp3", homework_title: "My street", date: monthBack(0) + "-03", score: 74, criteria: [{ key: "clarity", label: "Speaking clearly", score: 4, max: 5 }], gaps: [] },
                  ]
                : [],
            }),
            class_work_gallery: (args: any) =>
              args?.p_student_id === FAMILY_CHILD_ID
                ? [{ share_id: "c10-khoi-share", class_id: "cls-khoi", class_name: "Starters Stars (Mon/Wed)", title: "Poster: my school", kind: "link", file_name: null, external_url: "https://example.com/poster-school", students: [{ id: "kid-mate-an", name: "An" }], work_at: monthBack(0) + "-02T10:00:00", is_teamwork: false }]
                : [],
          }
        : {}),
    },
  };
};

/** C11 FAM (R14 Major 1): the planted journals' titles; only the first is about a child (Khôi). */
const JOURNAL = {
  khoi: "Khôi's week: speaking in full sentences",
  parentOwn: "Parent's own note (about no child)",
  classJournal: "Class journal: Starters Stars",
  collab: "Written with the teacher (no child attached)",
};

/** One teacher's note about Khôi; the parent's own note, a class journal and a "Collaborate" one, none of them his. */
const journalRows = () => {
  const at = (day: string) => `${monthBack(0)}-${day}T09:30:00+00:00`;
  const row = (id: string, type: string, title: string, owner: string, extra: { student_id?: string | null; class_id?: string | null }, day: string) => ({
    id, type, title, owner_user_id: owner, student_id: extra.student_id ?? null, class_id: extra.class_id ?? null,
    content_rich: "<p>Made-up note for the preview.</p>", created_at: at(day), updated_at: at(day), is_deleted: false,
  });
  return [
    row("c11-j-khoi", "student", JOURNAL.khoi, "teacher-preview-ha", { student_id: FAMILY_CHILD_ID }, "01"),
    row("c11-j-parent", "personal", JOURNAL.parentOwn, ME.userId, {}, "02"),
    row("c11-j-class", "class", JOURNAL.classJournal, "teacher-preview-ha", { class_id: "cls-khoi" }, "02"),
    row("c11-j-collab", "collab_student_teacher", JOURNAL.collab, ME.userId, {}, "02"),
  ];
};

/**
 * C11 FAM (R14 Major 1): c7fam-journal checks its own frame when a child is shown: Khôi's page lists his note, Châu's
 * says no note is shown, and neither shows a journal that is not the child's or a write button ("+ Personal",
 * "Collaborate"). data-preview-ready when that holds, else data-preview-error with the reason.
 */
let journalCheckScheduled = false;
/** The child a family page draws with &current= (one child, or two with one of them remembered); else none. */
function shownChildOnThePage(): string | null {
  const cur = param("current");
  const remembered = param("remember");
  if (cur === "one") return FAMILY_CHILD_ID;
  if (cur === "two" && (remembered === FAMILY_CHILD_ID || remembered === SECOND_CHILD_ID)) return remembered;
  return null;
}

function scheduleJournalCheck() {
  if (journalCheckScheduled || typeof window === "undefined") return;
  const shownChild = shownChildOnThePage();
  if (!shownChild) return;
  journalCheckScheduled = true;
  const html = document.documentElement;
  html.setAttribute("data-preview-plan", "journal: only the notes about the child shown, no write");
  const emptyStart = familyCopy["childPage.journal.emptyTitle"].en.split("{name}")[0];
  const writes = [studentCopy["lk.journal.collab"].en, `${studentCopy["lk.journal.personal"].en}`];
  const started = Date.now();
  const timer = window.setInterval(() => {
    const text = document.body?.textContent ?? "";
    const drawn =
      param("journal") === "fail"
        ? text.includes(familyCopy["childPage.journal.errorTitle"].en)
        : shownChild === FAMILY_CHILD_ID
          ? text.includes(JOURNAL.khoi)
          : text.includes(emptyStart);
    const foreign = [JOURNAL.parentOwn, JOURNAL.classJournal, JOURNAL.collab, ...(shownChild === FAMILY_CHILD_ID ? [] : [JOURNAL.khoi])].find((t) =>
      text.includes(t),
    );
    const buttons = [...document.querySelectorAll("main button, main a")].map((b) => (b.textContent ?? "").trim());
    const write = buttons.find((b) => writes.some((w) => b === w || b.startsWith(`${w}`)));
    if (foreign || write) {
      window.clearInterval(timer);
      html.setAttribute("data-preview-error", foreign ? `the family journal shows a journal that is not the child's: "${foreign}"` : `the family journal offers a write: "${write}"`);
    } else if (drawn) {
      window.clearInterval(timer);
      html.setAttribute("data-preview-ready", "");
    } else if (Date.now() - started > 15_000) {
      window.clearInterval(timer);
      html.setAttribute("data-preview-error", "the family journal never drew the child's list (his note, or 'No notes to show about ...')");
    }
  }, 200);
}

/** c7fam-journal: the families above, and the frame's own check when a child is shown (C11 FAM). */
function journalScreen(): DbPart {
  const part = allLeft();
  const j = param("journal");
  if (j === "fail") part.fail = [...(part.fail ?? []), "journals"];
  if (j === "pending") part.pause = [...(part.pause ?? []), "journals"];
  else scheduleJournalCheck();
  return part;
}

/**
 * c7fam-videos (C11 FAM, R14 Minors 1, 2, 7): with a child shown, Khôi's class (an enrolment of this screen only, so the
 * other c7fam screens keep none) and its video wall: his own video and a classmate's. &journey=fail|pending for the
 * speaking journey's failure and skeleton; &at=wall scrolls to the wall. The frame checks no heading carries an emoji.
 */
function videosScreen(): DbPart {
  const part = allLeft();
  const cur = param("current");
  if (cur !== "one" && cur !== "two") return part;
  const cls = { id: "cls-khoi", name: "Starters Stars (Mon/Wed)" };
  part.tables = { ...(part.tables ?? {}), enrollments: [{ id: "c11-enr-khoi", student_id: FAMILY_CHILD_ID, class_id: cls.id, end_date: null, classes: cls }] };
  const at = (day: string) => `${monthBack(0)}-${day}T08:15:00+00:00`;
  part.rpcs = {
    ...(part.rpcs ?? {}),
    get_class_video_wall: (args: any) =>
      args?.p_viewer_student === FAMILY_CHILD_ID
        ? [
            { id: "c11-wall-khoi", student_name: "Khôi", homework_title: "My street", video_path: "videos/c11-khoi.mp4", poster_path: null, submitted_at: at("03"), hearts: 2, hearted: false, mine: true },
            { id: "c11-wall-an", student_name: "An", homework_title: "My street", video_path: "videos/c11-an.mp4", poster_path: null, submitted_at: at("02"), hearts: 1, hearted: false, mine: false },
          ]
        : [],
  };
  const jy = param("journey");
  if (jy === "fail") part.fail = [...(part.fail ?? []), "rpc:get_video_progress"];
  if (jy === "pending") part.pause = [...(part.pause ?? []), "rpc:get_video_progress"];
  // the check only where Khôi's page is drawn (one child studying, or two with him remembered): his class has the wall
  else if (shownChildOnThePage() === FAMILY_CHILD_ID) scheduleVideosCheck(param("at") === "wall");
  return part;
}

/** c7fam-resources (C11 FAM, R14 Minors 1, 3): &res=some with a child shown: two resources shared with Khôi's class. */
function resourcesScreen(): DbPart {
  const part = allLeft();
  const flag = param("res");
  if ((flag !== "some" && flag !== "fail") || shownChildOnThePage() !== FAMILY_CHILD_ID) return part;
  const cls = { id: "cls-khoi", name: "Starters Stars (Mon/Wed)" };
  const at = `${monthBack(0)}-01T08:00:00+00:00`;
  const res = (id: string, title: string, description: string, file_name: string | null, file_type: string | null) => ({
    id, title, description, file_name, file_size: file_name ? 240_000 : null, file_type, storage_key: file_name ? "resources/" + file_name : null,
    external_url: file_name ? null : "https://example.com/games", thumbnail_url: null, visibility: "shared", blooms_levels: [], pyp_themes: [],
    vocab_tags: [], uploaded_by: "teacher-preview-ha", created_at: at, updated_at: at,
  });
  part.tables = {
    ...(part.tables ?? {}),
    enrollments: [{ id: "c11-enr-khoi-res", student_id: FAMILY_CHILD_ID, class_id: cls.id, end_date: null, classes: cls }],
    resource_class_access: [{ resource_id: "c11-r-1", class_id: cls.id }, { resource_id: "c11-r-2", class_id: cls.id }],
    resources: [
      res("c11-r-1", "Weather word cards", "Printable cards with this unit's weather words.", "weather-cards.pdf", "application/pdf"),
      res("c11-r-2", "Weather song", "A short song to practise the weather words at home.", null, null),
    ],
  };
  if (flag === "fail") part.fail = [...(part.fail ?? []), "resource_class_access"];
  return part;
}

/** The parent's Videos with a child shown: the wall drawn, no emoji in its heading or the journey's (C11 FAM). */
let videosCheckScheduled = false;
function scheduleVideosCheck(scroll: boolean) {
  if (videosCheckScheduled || typeof window === "undefined") return;
  videosCheckScheduled = true;
  const html = document.documentElement;
  html.setAttribute("data-preview-plan", "videos: the parent's journey and class wall, no emoji");
  const started = Date.now();
  const EMOJI = /\p{Extended_Pictographic}/u;
  const timer = window.setInterval(() => {
    const wall = document.querySelector<HTMLElement>('main section[aria-label*="Starters Stars"]');
    const headings = [...document.querySelectorAll("main h2")].map((h) => h.textContent ?? "");
    const journeyDrawn = headings.some((h) => h.includes(familyCopy["childPage.videos.journey"].en));
    if (wall && journeyDrawn) {
      window.clearInterval(timer);
      const withEmoji = headings.find((h) => EMOJI.test(h));
      if (withEmoji) {
        html.setAttribute("data-preview-error", `a heading on the parent's Videos carries an emoji: "${withEmoji}"`);
        return;
      }
      if (scroll) {
        wall.style.scrollMarginTop = "96px";
        wall.scrollIntoView({ block: "start", behavior: "auto" });
        window.setTimeout(() => {
          wall.scrollIntoView({ block: "start", behavior: "auto" });
          html.setAttribute("data-preview-ready", "");
        }, 500);
      } else html.setAttribute("data-preview-ready", "");
    } else if (Date.now() - started > 15_000) {
      window.clearInterval(timer);
      html.setAttribute("data-preview-error", "the parent's Videos never drew both the speaking journey and Khôi's class wall");
    }
  }, 200);
}

/**
 * C10 FAM (R13 Minor 5): one child's homework, as get_student_homeworks answers it. With &remember= the departed child's
 * list must never be asked for (the device remembers him, the rule must not draw him): if it is, the frame says so
 * (<html data-preview-error>, drawn by the capture as a red band), instead of looking like a pass.
 */
function homeworkFor(studentId: string | null, failNow: boolean): { homeworks: any[]; submissions: any[] } {
  if (studentId === LEFT_CHILD_ID) {
    if (param("remember") === LEFT_CHILD_ID && typeof document !== "undefined") {
      document.documentElement.setAttribute("data-preview-error", "the departed child's homework (Lê Gia Huy) was asked for");
    }
    return {
      homeworks: [
        { id: "c8-left-hw", title: "Review quiz: last class", due_date: monthBack(0) + "-28", body: "Ten questions.", class_id: "cls-left", classes: { name: "Movers Comets (Tue/Thu)" }, homework_files: [] },
      ],
      submissions: [],
    };
  }
  if (failNow && studentId === FAMILY_CHILD_ID) {
    return {
      homeworks: [
        { id: "c9-khoi-hw", title: "Spelling list 12", due_date: monthBack(0) + "-27", body: "Learn the ten words.", class_id: "cls-khoi", classes: { name: "Starters Stars (Mon/Wed)" }, homework_files: [] },
      ],
      submissions: [],
    };
  }
  return { homeworks: [], submissions: [] };
}

/**
 * &roster=failnow (C9 FAM, R12 Minor 3): once this login's last complete answer is held (a child chosen and his page
 * drawn), every later read of the families row fails and the page's roster answer becomes the failed one at once,
 * instead of after the roster's 30 s freshness. As c4fam.ts, but it waits for the held answer, not a fixed time.
 */
let rosterFailScheduled = false;
function scheduleRosterFailsMidVisit() {
  if (rosterFailScheduled || typeof window === "undefined") return;
  rosterFailScheduled = true;
  const started = Date.now();
  const timer = window.setInterval(() => {
    const qc = (window as any).__hecPreviewQueryClient;
    const held = qc?.getQueryData(confirmedRosterKey(ME.userId));
    if (!(Array.isArray(held) && held.length > 0) && Date.now() - started < 10_000) return;
    window.clearInterval(timer);
    // a moment for the chosen child's page to draw under the live answer first
    window.setTimeout(() => {
      const db = buildDb() as { fail?: string[] };
      if (Array.isArray(db.fail) && !db.fail.includes("families")) db.fail.push("families");
      // Not invalidated: the shell's other readers would delete the entry (c4fam.ts).
      qc?.setQueryData(shellStudentsKey(ME.userId), { students: [], complete: false });
      // C10 FAM (R13 Minor 5): then the next page, where the app's header says the failure (see the top)
      window.setTimeout(openThePageAgain, 300);
    }, 400);
  }, 150);
}

/**
 * C10 FAM (R13 Minor 5): what the app draws on the next page after the list failed mid-visit. The header
 * (ProfileSwitcher) reads the list when it mounts and follows only complete answers later, so on THIS page it keeps the
 * answer it read; every page renders its own Layout, so the next one says the failure. The fixture opens the same page
 * again: an address no route has, which main.tsx's `*` route sends straight back to the screen's own address, so the
 * page and its header mount afresh. Then it checks the frame shows what it is named for.
 */
function openThePageAgain() {
  const state = window.history.state as { idx?: unknown } | null;
  const idx = typeof state?.idx === "number" ? state.idx + 1 : 1;
  window.history.pushState({ usr: null, key: "c10fam-next-page", idx }, "", "/__preview-next-page");
  window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  const failedWords = familyCopy["switcher.failed"].en;
  const started = Date.now();
  const check = window.setInterval(() => {
    const text = document.body?.textContent ?? "";
    // the header's failure AND the child still named (his title), not the page's own failure in place of his homework
    if (text.includes(failedWords) && text.includes("Khôi's homework")) {
      window.clearInterval(check);
      document.documentElement.setAttribute("data-preview-ready", "");
    } else if (Date.now() - started > 5000) {
      window.clearInterval(check);
      document.documentElement.setAttribute(
        "data-preview-error",
        `&roster=failnow: after the page was opened again the frame does not show both "${failedWords}" and "Khôi's homework"`,
      );
    }
  }, 200);
}

export const C7_FAM_SCREENS: Record<string, ScreenDef> = {
  "c7fam-reports": { role: "family", path: "/student/lesson-reports", name: "Phụ huynh Lê", build: allLeft },
  "c7fam-homework": { role: "family", path: "/student/assignments", name: "Phụ huynh Lê", build: allLeft },
  "c7fam-schedule": { role: "family", path: "/student/dashboard", query: { tab: "schedule" }, name: "Phụ huynh Lê", build: allLeft },
  // C9 FAM (R12-FAMILY Minor 2): the More sheet's four pages
  // C11 FAM (R14 Major 1): with a child shown, the frame checks it holds only that child's notes and no write
  "c7fam-journal": { role: "family", path: "/student/journal", name: "Phụ huynh Lê", build: journalScreen },
  // C11 FAM (R14 Minors 1, 2, 7): with a child shown, his class wall too, and the frame's own check
  "c7fam-videos": { role: "family", path: "/student/videos", name: "Phụ huynh Lê", build: videosScreen },
  "c7fam-gallery": { role: "family", path: "/student/class-gallery", name: "Phụ huynh Lê", build: allLeft },
  // C11 FAM (R14 Minors 1, 3): &res=some for a list with something in it
  "c7fam-resources": { role: "family", path: "/student/resources", name: "Phụ huynh Lê", build: resourcesScreen },
  // C10 FAM (R13 Minor 3): the family home (family-portrait, same flags) scrolled to the portrait's "To do at home" box
  // (&at=practice), so a dark frame shows the whole card, not the top 12 px behind the bar. Without &at=: from the top.
  "c10fam-home": {
    ...FAMILY_SCREENS["family-portrait"],
    build: () => {
      const part = FAMILY_SCREENS["family-portrait"].build();
      if (param("at") === "practice") scrollToPractice();
      return part;
    },
  },
};

/** Polls (100 ms, up to 8 s) for the portrait's practice box and scrolls it under the sticky header, twice (layout). */
let practiceScheduled = false;
function scrollToPractice() {
  if (practiceScheduled || typeof window === "undefined") return;
  practiceScheduled = true;
  let tries = 0;
  const go = () => {
    const el = document.querySelector<HTMLElement>("[data-portrait-practice]");
    if (!el) return false;
    el.style.scrollMarginTop = "160px"; // the lesson's heading and the sticky header stay in view above it
    el.scrollIntoView({ block: "start", behavior: "auto" });
    return true;
  };
  const timer = window.setInterval(() => {
    tries += 1;
    if (go()) {
      window.clearInterval(timer);
      window.setTimeout(go, 500);
    } else if (tries > 80) {
      window.clearInterval(timer);
      document.documentElement.setAttribute("data-preview-error", "&at=practice: the portrait drew no 'To do at home' box");
    }
  }, 100);
}
