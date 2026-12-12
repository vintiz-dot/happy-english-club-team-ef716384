// Teacher pages, Project Aurelia C1 TCH-PAGES (src/lib/teacherPageContext.ts), without the pages.
//
// Held here: (1) a child's video is found by the child's id, never by a name two children share (R2 N13);
// (2) the grading list's filters go into the address and come back out the same, the teacher home's
// `?tab=grade` link is still the default list, and closing the panel returns to the exact filtered list;
// (3) a page opened for a class or a lesson says which, and says so honestly when the link is not usable;
// (4) the search finds Vietnamese names typed without accents; the order and the pages are as shown.
// Every name and id below is made up.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/teacherPageContext.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "teacher-pages-c1-")), "module.mjs");
writeFileSync(file, out.outputFiles[0].text);
const M = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const P = (s) => new URLSearchParams(s);

// ---------------------------------------------------------------- 1. the child's video, by id (N13)
console.log("1. the child's video is found by id");
const videos = [
  { id: "v1", student_id: "kid-a", students: { full_name: "Nguyễn Minh Anh" } },
  { id: "v2", student_id: "kid-b", students: { full_name: "Nguyễn Minh Anh" } }, // same name, another child
  { id: "v3", student_id: "kid-c", students: { full_name: "Trần Gia Bình" } },
  { id: "v4", students: { full_name: "Nguyễn Minh Anh" } }, // a row without an id
];
const f = M.childFirst(videos, "kid-b");
eq("only the child with that id is marked, not the other child with the same full name", videos.filter(f.isChild).map((v) => v.id), ["v2"]);
eq("that child's video comes first, the rest keep their order", f.rows.map((v) => v.id), ["v2", "v1", "v3", "v4"]);
eq("found is true", f.found, true);
eq("a row with no student_id is never the child's", f.isChild(videos[3]), false);
const none = M.childFirst(videos, "kid-zz");
eq("a child with no video: nothing marked, nothing moved, found false", [none.rows.map((v) => v.id), none.found, videos.some(none.isChild)], [["v1", "v2", "v3", "v4"], false, false]);
const noChild = M.childFirst(videos, undefined);
eq("no child given: rows as read, nothing marked", [noChild.rows === videos, videos.some(noChild.isChild)], [true, false]);
eq("an empty id marks nothing", videos.some(M.childFirst(videos, "  ").isChild), false);

// ---------------------------------------------------------------- 2. the grading filters in the address
console.log("2. grading filters: address round trip");
eq("the teacher home's link is the default list", M.readGradingFilters(P("tab=grade")), { view: "waiting", q: "", sort: "oldest", page: 1 });
eq("unknown values fall back to the defaults", M.readGradingFilters(P("tab=grade&view=nope&sort=sideways&page=-3")), { view: "waiting", q: "", sort: "oldest", page: 1 });
eq("a page that is not a whole number is page 1", M.readGradingFilters(P("page=2.5")).page, 1);
eq("the latest view is newest first by default", M.readGradingFilters(P("view=latest")).sort, "newest");
const set = M.withGradingFilters(P("tab=grade&class=cls-1"), { view: "graded", q: "Minh Anh", sort: "oldest", page: 3 });
eq("written: only what differs from the defaults, other parameters kept", Object.fromEntries(set), { tab: "grade", class: "cls-1", view: "graded", sort: "oldest", q: "Minh Anh", page: "3" });
eq("read back the same", M.readGradingFilters(set), { view: "graded", q: "Minh Anh", sort: "oldest", page: 3 });
const back = M.withGradingFilters(set, { view: "waiting" });
eq("a new view drops its sort and goes to page 1, the search stays", Object.fromEntries(back), { tab: "grade", class: "cls-1", q: "Minh Anh" });
eq("a new search goes to page 1", M.withGradingFilters(P("tab=grade&page=4"), { q: "an" }).get("page"), null);
eq("a page change alone keeps the rest", Object.fromEntries(M.withGradingFilters(P("tab=grade&q=an"), { page: 2 })), { tab: "grade", q: "an", page: "2" });
eq("a blank search is not written", M.withGradingFilters(P("tab=grade&q=an"), { q: "   " }).has("q"), false);
eq("a long search is cut to the limit", M.readGradingFilters(P(`q=${"x".repeat(300)}`)).q.length, M.SEARCH_MAX);
eq("reset keeps the tab and the class, drops the filters and the panel", Object.fromEntries(M.withoutGradingFilters(P("tab=grade&class=c&view=graded&q=a&sort=oldest&page=2&submission=s1"))), { tab: "grade", class: "c" });
eq("the view tab is not a filter; a search or a sort is", [M.gradingFiltered(M.readGradingFilters(P("view=graded"))), M.gradingFiltered(M.readGradingFilters(P("q=a"))), M.gradingFiltered(M.readGradingFilters(P("view=latest&sort=oldest")))], [false, true, true]);

console.log("2b. the open panel and the way back");
const listUrl = "tab=grade&class=cls-1&view=graded&q=an&page=2";
const opened = M.withSubmission(P(listUrl), "sub-7");
eq("opening a piece of work adds only submission", Object.fromEntries(opened), { ...Object.fromEntries(P(listUrl)), submission: "sub-7" });
eq("the open piece is read back", M.openSubmissionId(opened), "sub-7");
eq("Back to grading is the exact filtered list", M.hrefOf("/teacher/assignments", M.withoutSubmission(opened)), `/teacher/assignments?${listUrl}`);
eq("changing a filter keeps the open piece (closing removes it)", M.withGradingFilters(opened, { page: 3 }).get("submission"), "sub-7");
eq("a junk submission id is ignored", M.openSubmissionId(P("submission=%3Cscript%3E")), null);
eq("an empty query gives the bare path", M.hrefOf("/teacher/assignments", P("")), "/teacher/assignments");

// ---------------------------------------------------------------- 3. the class and the lesson a page was opened for
console.log("3. page context");
eq("class and session read", M.readPageContext(P("class=cls-t1&session=ses-9")), { classId: "cls-t1", sessionId: "ses-9" });
eq("?lesson= is read as the lesson too", M.readPageContext(P("class=c&lesson=ses-2")).sessionId, "ses-2");
eq("junk ids are ignored", M.readPageContext(P("class=a%20b&session=%27x%27")), { classId: null, sessionId: null });
const chosen = M.withClass(P("tab=grade&class=old&session=ses-9&lesson=ses-9&page=3&q=an"), "cls-2");
eq("picking a class by hand drops the lesson and the page, keeps the rest", Object.fromEntries(chosen), { tab: "grade", class: "cls-2", q: "an" });
eq("every class removes the class", M.withClass(P("tab=grade&class=c"), null).has("class"), false);
eq("the address's class wins over the lesson's", M.effectiveClassId({ classId: "a", sessionId: "s" }, "b"), "a");
eq("with no class, the lesson's class", M.effectiveClassId({ classId: null, sessionId: "s" }, "b"), "b");

const mine = [{ id: "cls-t1", name: "Movers Sparks (Tue/Thu)" }, { id: "cls-t2", name: "Flyers Comets" }];
const lesson = { date: "2026-12-01", start_time: "17:30:00", class_id: "cls-t1" };
eq("lesson time in words (the calendar day as stored)", M.lessonWhen(lesson), "Tue 1 Dec at 17:30");
eq("no time: the day only", M.lessonWhen({ date: "2026-12-06" }), "Sun 6 Dec");
eq("a bad date says nothing", M.lessonWhen({ date: "06/12/2026" }), null);
eq("nothing in the address: no note", M.contextNote({ ctx: { classId: null, sessionId: null }, classes: mine }).kind, "none");
eq("a class of mine: named", M.contextNote({ ctx: { classId: "cls-t2", sessionId: null }, classes: mine }), { kind: "class", className: "Flyers Comets", lesson: null });
eq("a lesson: its class and its time", M.contextNote({ ctx: { classId: null, sessionId: "s" }, classes: mine, lesson }), { kind: "class", className: "Movers Sparks (Tue/Thu)", lesson: "Tue 1 Dec at 17:30" });
eq("a lesson of another class than ?class=: the class, without that lesson's time", M.contextNote({ ctx: { classId: "cls-t2", sessionId: "s" }, classes: mine, lesson }), { kind: "class", className: "Flyers Comets", lesson: null });
eq("a class that is not mine: said, not shown", M.contextNote({ ctx: { classId: "cls-x", sessionId: null }, classes: mine }).kind, "not_yours");
eq("while my classes load: nothing said yet", M.contextNote({ ctx: { classId: "cls-t1", sessionId: null }, classes: null }).kind, "none");
eq("a lesson that could not be read", M.contextNote({ ctx: { classId: null, sessionId: "s" }, classes: mine, lesson: "failed" }).kind, "lesson_unread");
eq("a lesson that was not found", M.contextNote({ ctx: { classId: null, sessionId: "s" }, classes: mine, lesson: null }).kind, "lesson_missing");
eq("a failed lesson read with a class in the link still shows the class", M.contextNote({ ctx: { classId: "cls-t1", sessionId: "s" }, classes: mine, lesson: "failed" }), { kind: "class", className: "Movers Sparks (Tue/Thu)", lesson: null });
eq("the sentence for a lesson", M.contextSentence({ kind: "class", className: "Flyers Comets", lesson: "Sat 6 Dec at 09:00" }), "Showing Flyers Comets, the class of your lesson on Sat 6 Dec at 09:00.");
eq("the sentence for a class", M.contextSentence({ kind: "class", className: "Flyers Comets", lesson: null }), "Showing Flyers Comets only.");
eq("the sentence when the link is not usable names the page", M.contextSentence({ kind: "not_yours" }, "the grading list"), "The class in the link is not one of yours, so the grading list shows every class.");
eq("no sentence for none", M.contextSentence({ kind: "none" }), "");
eq("a page that shows one class at a time says what it shows instead", M.contextSentence({ kind: "lesson_missing" }, "the leaderboard", "the leaderboard shows its usual class"), "The lesson in the link was not found, so the leaderboard shows its usual class.");
eq("...and an upload page says what is left to choose", M.contextSentence({ kind: "not_yours" }, "Smart upload", "no class is chosen yet"), "The class in the link is not one of yours, so no class is chosen yet.");

// ---------------------------------------------------------------- 4. search, order, pages
console.log("4. search, order and pages");
const row = (name, title, cls, at) => ({ students: { full_name: name }, homeworks: { title, classes: { name: cls } }, submitted_at: at });
const rows = [
  row("Nguyễn Hoàng Phương Thảo Nguyên", "Unit 6 reading log", "Movers Sparks", "2026-11-20T11:00:00Z"),
  row("Đỗ Quang Hải", "Sea animals poster", "Flyers Comets", "2026-11-28T11:00:00Z"),
  row("Trần Gia Bình", "Unit 6 reading log", "Movers Sparks", null),
  row("Lê Bảo Chi", "Unit 6 reading log", "Movers Sparks", "2026-11-25T11:00:00Z"),
];
eq("a name typed without accents finds it", rows.filter((r) => M.submissionMatches(r, "nguyen thao")).length, 1);
eq("đ typed as d", rows.filter((r) => M.submissionMatches(r, "do quang")).length, 1);
eq("every word must match (name and title together)", rows.filter((r) => M.submissionMatches(r, "chi reading")).length, 1);
eq("the class name is searched too", rows.filter((r) => M.submissionMatches(r, "comets")).length, 1);
eq("an empty search matches everything", rows.filter((r) => M.submissionMatches(r, "  ")).length, 4);
eq("oldest first, not handed in last", M.sortByHandedIn(rows, "oldest").map((r) => r.students.full_name[0]), ["N", "L", "Đ", "T"]);
eq("newest first, not handed in last", M.sortByHandedIn(rows, "newest").map((r) => r.students.full_name[0]), ["Đ", "L", "N", "T"]);
eq("sorting copies, never changes the read", rows[0].students.full_name.startsWith("Nguyễn"), true);
eq("page 2 of 57", M.pageWindow(57, 2), { page: 2, totalPages: 3, start: 20, end: 40, rangeLabel: "21–40 of 57" });
eq("a page past the end shows the last page", M.pageWindow(57, 9).page, 3);
eq("nothing: one empty page", M.pageWindow(0, 4), { page: 1, totalPages: 1, start: 0, end: 0, rangeLabel: "0" });

// ---------------------------------------------------------------- 5. C2 TCH: the pages, read as source
// (R5 Major 3 and 4, Minors 1, 8 and 16; QA-ENGINEERING-2 items 2 and 3.) The pages need a browser; these checks
// hold the wiring that a refactor could quietly undo.
console.log("5. C2 TCH: context links, the search out of the address, one count");
const { readFileSync } = await import("node:fs");
const src = (rel) => readFileSync(resolve(repo, rel), "utf8");
const grading = src("src/components/teacher/HomeworkGradingList.tsx");
ok("the typed search is the list's own state, never written to the address",
  /const \[q, setQ\] = useState\(/.test(grading) && /query=\{q\}/.test(grading)
  && !/setFilters\(\{\s*q\b/.test(grading) && !/withGradingFilters\(prev, \{ q: (?!"")/.test(grading));
ok("an old link's ?q= is read once and taken out of the address", /if \(!searchParams\.has\("q"\)\) return;[\s\S]{0,200}next\.delete\("q"\)/.test(grading));
eq("a search typed into the list never reaches the address (the helper only writes a q it is given)",
  M.withGradingFilters(P("tab=grade&class=c&page=3"), { page: 1 }).has("q"), false);
ok("the To grade chip counts written work only, as the home does", /const textWaiting = waiting\.length - videoWaiting;/.test(grading) && /waitingQuery\.isSuccess \? textWaiting : undefined/.test(grading));
ok("a phone folds the class and the order behind one Filters button", /aria-controls="grading-filters"/.test(grading) && /Filters \(\$\{filtersOn\} on\)/.test(grading) && /id="grading-filters"\s+className=\{cn\(\s*filtersOpen \? "contents" : "hidden",\s*"sm:grid sm:w-\[27rem\] sm:max-w-full sm:grid-cols-\[minmax\(0,1fr\)_10rem\] sm:items-start sm:gap-3",\s*\)\}/.test(grading));
const classes = src("src/components/teacher/HomeworkGradingClasses.tsx");
const home = src("src/pages/TeacherDashboard.tsx");
ok("the home counts over the grading list's own classes (one read, one cache key)",
  /export const GRADING_CLASS_IDS_KEY = "homework-grading-class-ids";/.test(classes) && /useGradingClassIds\(\)/.test(home) && /useGradingClassIds\(\)/.test(grading)
  && /\.or\("submission_type\.is\.null,submission_type\.neq\.video", \{ referencedTable: "homeworks" \}\)/.test(home)
  // QA-ENGINEERING-3 Minor 3: one counted read joined to its homework, never a list of every homework id
  && /homeworks!inner\(class_id, submission_type\)/.test(home) && !/\.in\("homework_id", homeworkIds\)/.test(home));
// C7 TCH (R10 N2): the hero's links are built by quietLinks.ts; checked by what they are, not by the source text.
const QL = await (async () => {
  const o = await build({ entryPoints: [resolve(repo, "src/components/teacher/day/quietLinks.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const fq = join(mkdtempSync(join(tmpdir(), "teacher-pages-c1-ql-")), "module.mjs");
  writeFileSync(fq, o.outputFiles[0].text);
  return import(pathToFileURL(fq).href);
})();
const heroLesson = { id: "ses 9/x", class_id: "cls-t1" };
const before = QL.heroLessonLinks(heroLesson, false);
const during = QL.heroLessonLinks(heroLesson, true);
eq("the home's hero links carry the class (and the lesson where the page takes it)", before.map((l) => l.to), [
  "/teacher/classes/cls-t1?tab=roster",
  "/teacher/books?view=decks&class=cls-t1&session=ses%209%2Fx",
  "/teacher/resources?class=cls-t1",
  "/teacher/assignments?tab=grade&class=cls-t1&session=ses%209%2Fx",
]);
eq("while the lesson runs the leaderboard takes Resources' place, and the games Homework's (UX audit, 12 Dec 2026)", during.map((l) => l.label), ["Class roster", "Lesson deck", "Leaderboard", "Games"]);
eq("...opened on the lesson", during[2].to, "/teacher/leaderboards?session=ses%209%2Fx");
eq("...the Games page picks the running lesson itself", during[3].to, "/teacher/arcade");
eq("before the lesson the fourth link is still Homework to grade", before[3].label, "Homework to grade");
ok("the page builds them with heroLessonLinks, for a teacher only (a teaching assistant sees none)",
  /teacherProfile\?\.staffType === "teacher"\s*\?\s*\(l: DayLesson, state: LessonState\): LessonLink\[\] => heroLessonLinks\(l, state\.kind === "in_progress"\)\s*:\s*undefined/.test(home));
const classPage = src("src/pages/TeacherClassDetail.tsx");
ok("the class page's links carry the class; attendance opens today's open register",
  /\/teacher\/assignments\?tab=grade&class=\$\{classParam\}/.test(classPage) && /\/teacher\/resources\?class=\$\{classParam\}/.test(classPage)
  && /\/teacher\/journal\?class=\$\{classParam\}/.test(classPage) && /<Link to=\{attendanceTo\}>/.test(classPage)
  && /todaysFocus\.state\.registerOpen \? registerHref\(todaysFocus\.lesson\.id\)/.test(classPage));
const resources = src("src/pages/TeacherResources.tsx");
ok("Resources keeps its class in the address", /withClass\(prev, id === "all" \? null : id\)/.test(resources) && !/useState<string>\("all"\);\s*\n\s*const \[page/.test(resources));
ok("Assignments and the class page enter without an entrance (teacher budget)",
  /<Page variant="workspace" enter=\{false\}>/.test(src("src/pages/TeacherAssignments.tsx")) && !/<Page variant="(workspace|reading)">/.test(classPage));

// ---------------------------------------------------------------- C4 TCH (R7): what was added this round
console.log("C4 TCH");
const lessonsBlock = src("src/components/teacher/ClassLessonsBlock.tsx");
ok("the class page opens on the next lessons with their time range, read only",
  /<ClassLessonsBlock classId=\{id!\} \/>/.test(classPage) && /\.from\("sessions"\)[\s\S]{0,120}\.eq\("class_id", classId\)/.test(lessonsBlock)
  && /<time dateTime=\{`\$\{lesson\.date\}T\$\{start\}`\}>\{start\}<\/time>/.test(lessonsBlock)
  && !/\.(insert|update|upsert|delete)\(/.test(lessonsBlock));
ok("the lessons block has its four states (loading, failed, none, rows)", /SkeletonRows/.test(lessonsBlock) && /<ErrorState/.test(lessonsBlock) && /<EmptyState/.test(lessonsBlock) && /<ol aria-label/.test(lessonsBlock));
ok("the class page's Materials tab links Smart upload and the Vocabulary audit on this class",
  /\/teacher\/smart-upload\?class=\$\{classParam\}/.test(classPage) && /\/teacher\/vocabulary-audit\?class=\$\{classParam\}/.test(classPage));
const launcher = src("src/components/classroom-tools/ClassroomToolsLauncher.tsx");
ok("the tools button is an edge tab: it rises above a bottom bar, slides off controls and peeks on money pages, by transform only",
  /const TAB_W = 44;/.test(launcher) && /\[data-tools-clear\]/.test(launcher) && /export function measurePlace/.test(launcher)
  && /const peek = \(moneyPage \|\| place\.blocked\)/.test(launcher) && !/bottom-4 right-4/.test(launcher) && /transition-\[color,background-color,transform\]/.test(launcher));
ok("the tools tab is 44 px wide and measures on change, never on a timer (R8 N2)",
  /const TAB_W = 44;/.test(launcher) && /w-11/.test(launcher) && !/setInterval/.test(launcher) && /new ResizeObserver/.test(launcher) && !/new MutationObserver/.test(launcher) && /TAB_MARGIN/.test(launcher));
// R8 N8 gave the Journal's note a "Choose another class" button; R10 N10: the class picker under it already does
// that, so the note has no button at all, and where the picker's class came from is said under the picker.
const journal = src("src/components/teacher/TeacherJournalViewEnhanced.tsx");
ok("the Journal has one control for its class, the picker: no clear button that repeats it, none promising every class (R8 N8, R10 N10)",
  !/clearLabel=/.test(journal) && !/onClear=/.test(journal)
  && /\{linkNote\.kind !== "class" \? <PageContextNote note=\{linkNote\} what="the journal" instead="no class is chosen yet" \/> : null\}/.test(journal)
  && /Chosen by the link to your lesson on \$\{linkNote\.lesson\}\./.test(journal) && /aria-describedby=\{fromLink \? "journal-class-from-link" : undefined\}/.test(journal));
// C10 TCH (R13 N7): an invitation about a child outside the teacher's classes says so, in place of "Choose a student";
// only once the pickers have loaded, and never for a failed read (that has its own error).
ok("R13 N7: ?student= naming a child not listed: 'Not in your classes', said why, tied to the picker",
  /const linkStudentOutside =\s*!!linkStudentId && !pickersLoading && !pickersFailed && !selectedStudentId && !students\.some\(\(s\) => s\.id === linkStudentId\);/.test(journal)
  // C11 (R14 N7): a note now (there may be entries under it), not an empty state; the entries are checked below.
  && /\) : linkStudentOutside \? \([\s\S]{0,600}<InvitationNote\s+id="journal-student-outside"\s+title="Not in your classes"\s+body="The child this invitation is about is not in your classes, so they are not in the Student list\./.test(journal)
  && /<SelectTrigger id="journal-student-picker" aria-describedby=\{linkStudentOutside \? "journal-student-outside" : undefined\}>/.test(journal)
  && /title="Choose a student"/.test(journal));
// C10 TCH (R13 N8): no cut tab label at 375, and New entry lines up with the select (the link's note on its own row).
ok("R13 N8: the journal kinds are short below sm (Students, Classes, Private) and whole from sm",
  ["Students", "Classes", "Private"].every((w, i) => new RegExp(`<span className="sm:hidden">${w}</span><span className="hidden sm:inline">${["Student journals", "Class journals", "Private journals"][i]}</span>`).test(journal)));
ok("R13 N8: on the Class tab the picker and New entry share the grid's first row (bottoms aligned), the note under the picker",
  /sm:grid sm:grid-cols-\[minmax\(0,24rem\)_1fr\] sm:items-end/.test(journal) && /<p id="journal-class-from-link" className="[^"]*sm:col-start-1 sm:row-start-2/.test(journal)
  && /<div className="sm:col-start-2 sm:row-start-1 sm:justify-self-end">\{newEntryButton\}<\/div>/.test(journal));
// C7 TCH (R10 N2, replacing R9 N1's class-string check): the links per row at each width the home is checked at,
// counted from the grid class NowNext really uses. R9's card at 1024 had two rows of links (five wrapped as 3 + 2);
// C6's grid made three (2 + 2 + 1, "Leaderboard" alone, the card 44 px taller).
const nowNext = src("src/components/teacher/day/NowNext.tsx");
const rowsAt = (links, width) => QL.linksPerRow(links.length, QL.columnsAt(QL.QUIET_LINKS_GRID, width));
for (const [name, links] of [["before the lesson", before], ["while it runs", during]]) {
  eq(`${name}: always ${QL.HERO_LINK_COUNT} links, an even number`, [links.length, links.length % 2], [QL.HERO_LINK_COUNT, 0]);
  eq(`${name}: links per row at 390 / 768 / 1024 / 1280 / 1440`, [390, 768, 1024, 1280, 1440].map((w) => rowsAt(links, w)), [[2, 2], [2, 2], [2, 2], [4], [4]]);
  ok(`${name}: no link alone on a row at any width from 320 to 1920`, Array.from({ length: 161 }, (_, i) => 320 + i * 10).every((w) => rowsAt(links, w).every((n) => n >= 2)));
  ok(`${name}: at 1024 the links take no more rows than R9's two`, rowsAt(links, 1024).length <= 2);
}
eq("the row counter itself: five in two columns is the orphan R10 saw; four is not", [QL.linksPerRow(5, 2), QL.linksPerRow(4, 2), QL.linksPerRow(4, 4)], [[2, 2, 1], [2, 2], [4]]);
eq("the column reader: base, breakpoint and repeat() forms", [QL.columnsAt("grid grid-cols-2 xl:grid-cols-[repeat(4,auto)]", 1279), QL.columnsAt("grid grid-cols-2 xl:grid-cols-[repeat(4,auto)]", 1280), QL.columnsAt("flex", 900), QL.columnsAt("grid-cols-1 sm:grid-cols-3", 640)], [2, 4, 1, 3]);
ok("NowNext lays the links out with exactly that grid, and no odd-link span is left",
  /<p className=\{QUIET_LINKS_GRID\}>\s*\{links\.map\(/.test(nowNext) && !/col-span-2/.test(nowNext) && !/xl:flex xl:flex-wrap/.test(nowNext));
ok("the daily voice reading is its own line under the grid, never a fifth cell (R10 N2)",
  /<\/p>\s*<RollCallLessonAction sessionId=\{lesson\.id\} state=\{state\} emphasis="primary" \/>/.test(nowNext)
  && (nowNext.match(/<RollCallLessonAction /g) || []).length === 1);
ok("the tools button never moves while a dialog is open", /\[role="dialog"\]\[data-state="open"\]/.test(launcher));

// ---------------------------------------------------------------- C7 TCH (R10 N5, N6): Live engagement's chips
console.log("C7 TCH: Live engagement's chips");
const LC = await (async () => {
  const o = await build({ entryPoints: [resolve(repo, "src/components/teacher/liveChip.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
  const fq = join(mkdtempSync(join(tmpdir(), "teacher-pages-c1-lc-")), "module.mjs");
  writeFileSync(fq, o.outputFiles[0].text);
  return import(pathToFileURL(fq).href);
})();
const chipOf = (attendance, minutesSinceLast, pointsToday, running) => LC.liveChip({ attendance, minutesSinceLast, pointsToday, running });
// Between lessons: the morning's keen child and a child with no point today look alike, with the day's points in words.
const keen = chipOf("Present", 180, 12, false);
const quietAllDay = chipOf("Present", null, 0, false);
eq("between lessons a child who took part earlier is not painted as a warning", [keen.tone, keen.dot, keen.hint], ["still", false, "12 points today"]);
eq("...and a child with no point today looks the same, with no 'this lesson' when there is none", [quietAllDay.tone, quietAllDay.dot, quietAllDay.hint], ["still", false, "No points today"]);
ok("between lessons no chip has a recency dot or a recency tone", [chipOf("Present", 2, 5, false), chipOf("Late", 8, 1, false), chipOf(null, 40, 3, false)].every((c) => c.tone === "still" && !c.dot && !/engaged|this lesson/.test(c.hint)));
eq("one point is said in the singular", LC.pointsTodayWords(1), "1 point today");
// C10 (R13 N6): whether a child is quiet is decided for the class (quietIds) and handed to the chip as `quiet`.
eq("while a lesson runs engagement is judged: hot, warm, cold (one of the class's quiet few), none",
  // C11 (R14 N4): hot is the sentence's own window (QUIET_MINUTES); warm is a point older than that, not one of the quiet few.
  [chipOf("Present", 3, 4, true).tone, chipOf("Present", 14, 4, true).tone, LC.liveChip({ attendance: "Present", minutesSinceLast: 30, pointsToday: 4, running: true, quiet: true }).tone, chipOf("Present", null, 0, true).tone],
  ["hot", "warm", "cold", "none"]);
eq("...a child whose last point is old but who is not behind the class is plain, not amber", chipOf("Present", 30, 4, true).tone, "warm");
ok("...each with its dot and its words", [chipOf("Present", 3, 4, true), chipOf("Present", null, 0, true)].every((c) => c.dot) && chipOf("Present", 3, 4, true).hint === "Last engaged 3 min ago · 4 points today");
eq("Absent: its own word, at any time", [chipOf("Absent", null, 0, true), chipOf("absent", 5, 2, false)].map((c) => [c.tone, c.mark, c.dot]), [["absent", "Absent", false], ["absent", "Absent", false]]);
eq("Excused: its own tone and word, never Absent's", [chipOf("Excused", null, 0, true), chipOf("Excused", null, 0, false)].map((c) => [c.tone, c.mark, c.hint]), [["excused", "Excused", "Excused today"], ["excused", "Excused", "Excused today"]]);
const hud = src("src/components/teacher/LiveEngagementHUD.tsx");
ok("the HUD draws every chip from liveChip, with the lesson's running state, how long it has run and the class's quiet few",
  /liveChip\(\{\s*attendance: s\.attendance,\s*minutesSinceLast: s\.minutesSinceLast,\s*pointsToday: s\.pointsToday,\s*running,\s*minutesIntoLesson,\s*quiet: quiet\.has\(s\.id\),\s*\}\)/.test(hud)
  && /const children = students\.map\(\(s\) => \(\{ \.\.\.s, minutesSinceLast: minutesSince\(s\.lastActivityAt\) \}\)\);/.test(hud));
ok("nothing in the HUD is struck through, and Absent wears the register's danger tone and ×, Excused its ⊖",
  !/line-through/.test(hud) && /tone === "absent" && "border-hec-danger\/30 bg-hec-danger-tint/.test(hud) && /tone === "excused" && "border-hec-line bg-hec-sunken/.test(hud)
  && /const MarkIcon = mark === "Absent" \? X : mark === "Excused" \? CircleMinus : CircleDashed;/.test(hud));
ok("the recency dot is drawn only when liveChip gives one", /\{dot && \(\s*<span/.test(hud));
// C8 TCH (R11 N6): two lessons of one class in a day. Recency counts only points given in the lesson running now.
{
  const at = (hhmm) => `2026-12-02T${hhmm}:00+07:00`; // the school's clock, as the lessons' times are stored
  const second = Date.parse(at("14:00")); // the second lesson runs from 14:00
  const rows = [
    { student_id: "keen", points: 5, created_at: at("09:20") }, // the first lesson
    { student_id: "keen", points: 3, created_at: at("09:55") },
    { student_id: "late", points: 2, created_at: at("09:30") },
    { student_id: "late", points: 4, created_at: at("14:06") }, // this lesson
    { student_id: "odd", points: 1, created_at: null },
  ];
  const by = LC.pointsByChild(rows, second);
  eq("the day's points are every row of the day", [by.get("keen").points, by.get("late").points, by.get("odd").points], [8, 6, 1]);
  eq("recency is the running lesson's own: the first lesson's points do not count", [by.get("keen").last, by.get("late").last, by.get("odd").last], [null, at("14:06"), null]);
  const now = Date.parse(at("14:10"));
  const minutes = (iso) => (iso ? Math.floor((now - Date.parse(iso)) / 60000) : null);
  const keenChip = chipOf("Present", minutes(by.get("keen").last), by.get("keen").points, true);
  const neverChip = chipOf("Present", minutes(null), 0, true);
  eq("in the second lesson, a child who took part only in the first looks like one with no point yet: neither is amber",
    [keenChip.tone, keenChip.hint, neverChip.tone], ["none", "No points yet this lesson", "none"]);
  eq("...and a point in this lesson is judged as before", chipOf("Present", minutes(by.get("late").last), 6, true).tone, "hot");
  eq("no lesson running: no recency at all", [...LC.pointsByChild(rows, null).values()].map((v) => v.last), [null, null, null]);
  ok("the HUD tallies through pointsByChild from the running lesson's start on the school's clock",
    /const lessonStartMs = running\?\.start_time \? dayjs\.tz\(`\$\{today\} \$\{running\.start_time\}`\)\.valueOf\(\) : null;/.test(hud)
    && /const byStudent = pointsByChild\(txns \|\| \[\], lessonStartMs\);/.test(hud) && !/cur\.last = t\.created_at/.test(hud));
}
// C9 TCH (R12 N1): inside ONE running lesson nobody is marked down for having taken part. The lesson started 20 minutes
// ago; child A got one point at its second minute, child B none: both are quiet, and B is not calmer than A.
{
  const at = (hhmm) => `2026-12-02T${hhmm}:00+07:00`;
  const start = Date.parse(at("14:00"));
  const now = Date.parse(at("14:20"));
  const rows = [
    { student_id: "early", points: 2, created_at: at("14:02") }, // A: minute 2
    { student_id: "now", points: 1, created_at: at("14:18") }, // took part 2 minutes ago
  ];
  const by = LC.pointsByChild(rows, start);
  const minutes = (iso) => (iso ? Math.floor((now - Date.parse(iso)) / 60000) : null);
  const into = Math.floor((now - start) / 60000);
  // C10 (R13 N6): the class decides who is quiet. Here three children: A (minute 2), B (none), "now" (2 minutes ago).
  const kids = ["early", "never", "now"].map((id) => ({ id, attendance: "Present", minutesSinceLast: minutes(by.get(id)?.last ?? null) }));
  const quietNow = LC.quietIds(kids, true, into);
  const chip = (id) => LC.liveChip({ attendance: "Present", minutesSinceLast: minutes(by.get(id)?.last ?? null), pointsToday: by.get(id)?.points ?? 0, running: true, minutesIntoLesson: into, quiet: quietNow.has(id) });
  const A = chip("early");
  const B = chip("never");
  eq("20 minutes in, of three children: B (no point at all) is the one the class moved on without: quiet, a ring, said why",
    [B.tone, B.notYet, B.hint, B.dot], ["cold", true, "No points yet this lesson · quieter than most of the class", true]);
  eq("...A (one point at minute 2) has waited less than B, and two of three have waited as long as A: plain", [A.tone, A.notYet, A.hint], ["warm", false, "Last engaged 18 min ago · 2 points today"]);
  const calm = { hot: 3, warm: 2, none: 1, cold: 0 };
  ok("B is never calmer than A (nobody is marked down for having taken part, R12 N1)", calm[B.tone] <= calm[A.tone]);
  eq("a point 2 minutes ago is still hot", chip("now").tone, "hot");
  // Early in the lesson nobody has had time to be quiet: no point yet is neutral, not amber.
  const early = LC.liveChip({ attendance: "Present", minutesSinceLast: null, pointsToday: 0, running: true, minutesIntoLesson: 6, quiet: LC.quietIds([{ id: "x", attendance: "Present", minutesSinceLast: null }, { id: "y", attendance: "Present", minutesSinceLast: 1 }, { id: "z", attendance: "Present", minutesSinceLast: 2 }], true, 6).has("x") });
  eq("6 minutes in, no point yet: neutral, its dot a ring", [early.tone, early.notYet, early.hint], ["none", true, "No points yet this lesson"]);
  eq("exactly QUIET_MINUTES in: nobody is quiet yet (quiet is longer than that)",
    LC.quietIds([{ id: "x", attendance: "Late", minutesSinceLast: null }, { id: "y", attendance: "Present", minutesSinceLast: 1 }, { id: "z", attendance: "Present", minutesSinceLast: 1 }], true, LC.QUIET_MINUTES).size, 0);
  eq("not known how long the lesson has run: a child with no point is never quiet", LC.quietIds([{ id: "x", attendance: "Present", minutesSinceLast: null }, { id: "y", attendance: "Present", minutesSinceLast: 1 }, { id: "z", attendance: "Present", minutesSinceLast: 1 }], true, null).size, 0);
  ok("between lessons nothing changes: still, no dot, no ring", [LC.liveChip({ attendance: "Present", minutesSinceLast: null, pointsToday: 0, running: false, minutesIntoLesson: 40 })]
    .every((c) => c.tone === "still" && !c.dot && !c.notYet));
  ok("warm (took part over QUIET_MINUTES ago, not one of the quiet few; R14 N4) is a filled dot, never the ring of 'not yet'",
    (() => { const w = LC.liveChip({ attendance: "Present", minutesSinceLast: 14, pointsToday: 3, running: true, minutesIntoLesson: 30 }); return w.tone === "warm" && w.dot && !w.notYet; })());
  ok("the HUD draws a ring for 'not yet' (amber once quiet) and a filled dot for a child who took part",
    /data-chip-dot=\{notYet \? "ring" : "filled"\}/.test(hud) && /\? cn\("border-2 bg-transparent", tone === "cold" \? "border-hec-warn" : "border-hec-ink-soft"\)/.test(hud)
    && /lessonStartMs: Number\.isFinite\(lessonStartMs\) \? lessonStartMs : null/.test(hud)
    && /const minutesIntoLesson = running && lessonStartMs !== null \? Math\.floor\(\(Date\.now\(\) - lessonStartMs\) \/ 60000\) : null;/.test(hud));
}
// C10 TCH (R13 N1, N6): one rule for who is judged, and amber rare and relative to the class.
{
  const kid = (id, attendance, minutesSinceLast, name = id) => ({ id, name, attendance, minutesSinceLast });
  // N1: 20 minutes in, the register not taken: an unmarked child with no point is not amber, and says why.
  const unmarked = LC.liveChip({ attendance: null, minutesSinceLast: null, pointsToday: 0, running: true, minutesIntoLesson: 20, quiet: true });
  eq("N1: 20 min in, attendance not taken, no point: neutral, a soft ring, 'Not marked yet · no points yet this lesson' (even if asked to be quiet)",
    [unmarked.tone, unmarked.notYet, unmarked.dot, unmarked.hint], ["none", true, true, "Not marked yet · no points yet this lesson"]);
  eq("N1: an unmarked child who has a point is not judged either", [LC.liveChip({ attendance: null, minutesSinceLast: 3, pointsToday: 2, running: true, minutesIntoLesson: 20 }).tone,
    LC.liveChip({ attendance: null, minutesSinceLast: 3, pointsToday: 2, running: true, minutesIntoLesson: 20 }).hint], ["none", "Not marked yet · last engaged 3 min ago"]);
  // A class: five here who took part in the last few minutes, one Present with no point, four not marked with no point.
  const cls = [
    kid("p1", "Present", 2), kid("p2", "Present", 3), kid("p3", "Late", 4), kid("p4", "Present", 6), kid("p5", "Present", 8),
    kid("quiet", "Present", null), kid("u1", null, null), kid("u2", null, null), kid("u3", null, null), kid("u4", null, null),
  ];
  eq("N1: Present with no point, 20 min in, while the rest of the children here took part: amber; the unmarked never",
    [...LC.quietIds(cls, true, 20)], ["quiet"]);
  ok("N1: isHere is the one rule (Present and Late; not Absent, Excused or nothing)",
    ["Present", "late", "LATE"].every(LC.isHere) && ![null, undefined, "", "Absent", "Excused", "Unknown"].some(LC.isHere));
  // N6: a typical lesson 20 minutes in, 12 here: three took part (2, 7, 18 min ago), nine not yet: the class is quiet, no
  // child is singled out; the sentence carries it.
  const typical = [kid("a", "Present", 2), kid("b", "Present", 7), kid("c", "Present", 18), ...Array.from({ length: 9 }, (_, i) => kid(`n${i}`, "Present", null))];
  eq("N6: most of the class without a point is not amber: nobody is singled out", LC.quietIds(typical, true, 20).size, 0);
  // Later: ten of twelve took part in the last ten minutes, two not yet: those two, and only those.
  const later = [...Array.from({ length: 10 }, (_, i) => kid(`t${i}`, "Present", 1 + (i % 9))), kid("x", "Present", null), kid("y", "Late", null)];
  eq("N6: two of twelve without a point while the class moved on: amber for exactly those two", [...LC.quietIds(later, true, 35)].sort(), ["x", "y"]);
  // Ties are decided together: four alike in twelve (a third) are amber; five alike are not.
  const ties = (n) => [...Array.from({ length: 12 - n }, (_, i) => kid(`r${i}`, "Present", 2)), ...Array.from({ length: n }, (_, i) => kid(`s${i}`, "Present", null))];
  eq("N6: at most a third: 4 of 12 alike are all amber, 5 of 12 alike none (never some of a tie)", [LC.quietIds(ties(4), true, 30).size, LC.quietIds(ties(5), true, 30).size], [4, 0]);
  // A child who took part early and not since, while most of the class has had a point more recently, is quiet too.
  const earlyBird = [kid("bird", "Present", 25), ...Array.from({ length: 8 }, (_, i) => kid(`m${i}`, "Present", 1 + i))];
  eq("N6: took part 25 minutes ago while eight others did in the last nine: amber", [...LC.quietIds(earlyBird, true, 30)], ["bird"]);
  eq("N6: nobody between lessons", LC.quietIds(later, false, null).size, 0);
  eq("N6: a quiet child with an old point says why", LC.liveChip({ attendance: "Present", minutesSinceLast: 25, pointsToday: 3, running: true, minutesIntoLesson: 30, quiet: true }).hint,
    "Last engaged 25 min ago · 3 points today · quieter than most of the class");
  // The order: by need while a lesson runs; by name between lessons.
  const mixed = [
    kid("k1", "Present", 2, "An"), kid("k2", "Present", null, "Zoe"), kid("k3", "Absent", null, "Bao"), kid("k4", null, null, "Chau"),
    kid("k5", "Present", 14, "Duy"), kid("k6", "Excused", null, "Ha"), kid("k7", "Late", null, "Bich"), kid("k8", "Present", 6, "Em"),
  ];
  eq("N6: while a lesson runs: no point yet first (by name), then the oldest last point, then not marked, Absent, Excused last",
    LC.chipOrder(mixed, true, 20).map((c) => c.name), ["Bich", "Zoe", "Duy", "Em", "An", "Chau", "Bao", "Ha"]);
  eq("N6: between lessons: name order, as before", LC.chipOrder(mixed, false, null).map((c) => c.name), ["An", "Bao", "Bich", "Chau", "Duy", "Em", "Ha", "Zoe"]);
  eq("N6: the sentence gives the counts a teacher acts on",
    [LC.engagementSentence({ here: 12, engaged: 3, notYet: 9, unmarked: 2 }), LC.engagementSentence({ here: 1, engaged: 1, notYet: 0, unmarked: 0 }), LC.engagementSentence({ here: 0, engaged: 0, notYet: 0, unmarked: 14 })],
    ["3 of 12 children here engaged in the last 10 minutes · 9 with no point yet this lesson · 2 not marked yet", "1 of 1 child here engaged in the last 10 minutes", "No child is marked here yet."]);
  // The HUD: one rule, the order, the sentence, the key, and the meter in its own data colour, never Absent's red.
  const meterAt = hud.indexOf("Engagement balance meter");
  const meter = meterAt < 0 ? "" : hud.slice(meterAt, hud.indexOf("/>", hud.indexOf("<motion.div", meterAt)) + 2);
  ok("N1: the HUD has no rule of its own for who is here (isHere comes from liveChip), and counts only those children",
    !/function isHere/.test(hud) && /import \{ NOT_MARKED, QUIET_MINUTES, chipOrder, engagementParts, isHere, liveChip, pointsByChild, quietIds \} from "\.\/liveChip";/.test(hud)
    && /const here = children\.filter\(\(s\) => isHere\(s\.attendance\)\);/.test(hud));
  ok("N6: the chips in chipOrder, amber from quietIds, the counts from engagementSentence, a key while a lesson runs",
    /const ordered = chipOrder\(children, running, minutesIntoLesson\);/.test(hud) && /\{ordered\.map\(\(s\) => \{/.test(hud)
    && /const quiet = quietIds\(children, running, minutesIntoLesson\);/.test(hud) && /engagementParts\(\{ here: here\.length, engaged: engagedCount, notYet: notYetCount, unmarked: unmarkedCount \}\)/.test(hud)
    && /\{running && \(\s*<p [^>]*data-hud-key=""/.test(hud) && /Amber: no point for over \$\{QUIET_MINUTES\} minutes, while most of the class has had one more recently/.test(hud));
  ok("N6: the meter is one data colour on its track (hec-chart-1 on hec-chart-track), never hec-danger or a verdict by value",
    /bg-hec-chart-track/.test(meter) && /className="h-full w-full origin-left rounded-full bg-hec-chart-1"/.test(meter) && !/hec-danger|hec-warn|hec-leaf|balance >=/.test(meter), meter.slice(0, 120));
}
// R10 N8, N9: the class page's Materials tab and its phone tab strip.
const materialsTab = classPage.slice(classPage.indexOf('<UnderlineTabsContent value="materials"'), classPage.indexOf('<UnderlineTabsContent value="settings"'));
const groupTitles = [...classPage.matchAll(/^\s*title: "([^"]+)",\s*\n\s*links: \[/gm)].map((m) => m[1]);
ok("the Materials tab is a hub, not an empty state: no EmptyState, one clause, then named lists",
  materialsTab.length > 0 && !/<EmptyState/.test(materialsTab)
  && /Each opens on this class, except Language support, where you choose the class\./.test(materialsTab)
  && /\{materialGroups\.map\(\(group\) => \(/.test(materialsTab) && /\{group\.title\}/.test(materialsTab) && !/justify-center|text-center/.test(materialsTab));
eq("its three lists carry the menu's names", groupTitles, ["Teaching materials", "Homework and notes", "Student work"]);
ok("every link but Language support carries the class", (classPage.match(/\{ label: "[^"]+", to: `\/teacher\/[^`]*class=\$\{classParam\}[^`]*` \}/g) || []).length === 7
  && /\{ label: "Language support", to: "\/teacher\/language-support" \}/.test(classPage));
ok("on a phone the tab strip fades over a fixed 2rem, and the selected tab is scrolled clear of it (R10 N9)",
  /\[mask-image:linear-gradient\(to_right,black_calc\(100%_-_2rem\),transparent\)\]/.test(classPage) && /const TAB_FADE_PX = 32;/.test(classPage)
  && /'\[role="tab"\]\[data-state="active"\]'/.test(classPage) && /list\.scrollLeft \+= Math\.min\(over, left\)/.test(classPage) && !/black_80%/.test(classPage));
ok("R13 N4: the step runs again whenever the strip or any tab changes size (the Roster count arriving, a font, a narrower window)",
  /const observer = new ResizeObserver\(clearOfFade\);\s*observer\.observe\(list\);\s*list\.querySelectorAll<HTMLElement>\('\[role="tab"\]'\)\.forEach\(\(t\) => observer\.observe\(t\)\);\s*return \(\) => observer\.disconnect\(\);/.test(classPage)
  && /clearOfFade\(\);\s*if \(typeof ResizeObserver === "undefined"\)/.test(classPage) && /\}, \[tabsWrap, activeTab\]\);/.test(classPage));
// R10 N11: the payroll statement.
const payroll = src("src/pages/TeacherPayroll.tsx");
const payrollShown = payroll.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
ok("the statement's labels are sentence case and say lessons, here and in the definitions",
  /held: "Lessons held",\s*hours: "Hours",\s*earned: "Earned",\s*projected: "Projected for the month",\s*lost: "Lost income",/.test(payroll)
  && !/>\s*(Held Sessions|Total Hours|Amount Earned|Projected Total|Lost Income|Session Details)\s*</.test(payrollShown)
  && !/"(Session Details|No sessions scheduled for this month)"|Your sessions in/.test(payrollShown)
  && (payroll.match(/\{STATEMENT_LABEL\.(held|hours|earned|projected|lost)\}/g) || []).length === 10);
ok("lost income is a plain ink-soft row under a hairline, not a warn-tinted card inside the card",
  !/bg-hec-warn-tint/.test(payroll) && !/TrendingDown/.test(payroll) && /border-t border-hec-line pt-3 text-hec-ink-soft/.test(payroll));
// C8 TCH (R11 N3): an unavailable projection is drawn as Earned's is, and its caption is a sentence.
ok("no 'Figure unavailable from N scheduled lessons': the fallback is never put where an amount goes",
  !/projectedEarnings === null \? FIGURE_UNAVAILABLE/.test(payroll) && /`\$\{scheduledLessons\} still scheduled; their amount is unavailable`/.test(payroll)
  && /"No lessons still scheduled"/.test(payroll));
ok("both unavailable figures on the statement wear the same quiet style (soft ink, body size), each on one line (R13 N9)",
  (payroll.match(/<dd className="ml-auto shrink-0 whitespace-nowrap text-right text-hec-body font-normal text-hec-ink-soft">\{FIGURE_UNAVAILABLE\}<\/dd>/g) || []).length === 2
  && !/<dd className="min-w-0 text-right[^"]*">\{FIGURE_UNAVAILABLE\}/.test(payroll)
  && /projectedText === FIGURE_UNAVAILABLE \?/.test(payroll) && /earnedText === FIGURE_UNAVAILABLE \?/.test(payroll));
ok("R13 N9: the month arrows and Export CSV share one row at every width (Export at the row's end on a phone)",
  /const headerActions = \(\s*<div className="flex items-center gap-2">\s*<Button variant="outline" size="icon" onClick=\{prevMonth\}/.test(payroll)
  && /<Button onClick=\{exportPayroll\} variant="outline" size="sm" className="ml-auto min-h-hec-target sm:ml-1"/.test(payroll));
ok("why the figures are unavailable is said once, under the statement's title (one sentence, from payrollMissingSentence)",
  (payroll.match(/payrollMissingSentence\(/g) || []).length === 1 && !/Payroll did not send (this month's amounts|your)/.test(payrollShown)
  && /missingSentence \? ` \$\{missingSentence\}` : ""/.test(payroll)
  && /payrollMissingSentence\(\{ earned: earnedText === FIGURE_UNAVAILABLE, scheduled: projectedEarnings === null, lost: lostIncome === null \}\)/.test(payroll));
// C9 TCH (R12 N2): the sentence names only what payroll did not send. C8's "Payroll did not send this month's amounts"
// stood over a Lost income of 270.000 ₫ that it had sent.
{
  const PW = await (async () => {
    const o = await build({ entryPoints: [resolve(repo, "src/lib/copy/teacherPayroll.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
    const fq = join(mkdtempSync(join(tmpdir(), "teacher-pages-c1-pw-")), "module.mjs");
    writeFileSync(fq, o.outputFiles[0].text);
    return import(pathToFileURL(fq).href);
  })();
  const say = (earned, scheduled, lost) => PW.payrollMissingSentence({ earned, scheduled, lost });
  eq("Earned missing, Lost income sent (the captured state): Earned named, the projection said as its consequence, no 'this month's amounts'",
    say(true, false, false), "Payroll did not send your earned amount for this month, so the projected total is unavailable too; they show here once it does.");
  ok("...and it never claims Lost income was not sent", !/lost income|this month's amounts/i.test(say(true, false, false)));
  eq("only the scheduled lessons' amount missing", say(false, true, false),
    "Payroll did not send the amount of your scheduled lessons for this month, so the projected total is unavailable too; they show here once it does.");
  eq("only Lost income missing: one thing, 'it shows'", say(false, false, true), "Payroll did not send your lost income for this month; it shows here once it does.");
  eq("Earned and Lost income missing", say(true, false, true),
    "Payroll did not send your earned amount or your lost income for this month, so the projected total is unavailable too; they show here once it does.");
  eq("everything missing: this month's amounts (then it is true)", say(true, true, true), "Payroll did not send this month's amounts; they show here once it does.");
  eq("everything sent: nothing said", say(false, false, false), null);
}
ok("the CSV keeps its column names", /\["Date", "Class", "Start Time", "End Time", "Status", "Duration \(hrs\)", "Paid", "Rate", "Amount"\]/.test(payroll) && /"Held Total"/.test(payroll) && /"Total Projected"/.test(payroll));
ok("the HUD reads the school's day and clock, as Next lessons does", /const today = todayKey\(\);/.test(hud) && /const nowTime = dayjs\(\)\.tz\(\)\.format\("HH:mm:ss"\);/.test(hud) && !/toISOString\(\)\.slice\(0, 10\)/.test(hud));
const personal = src("src/pages/TeacherLeaderboards.tsx") + src("src/pages/TeacherVocabularyAudit.tsx") + src("src/components/teacher/TeacherJournalViewEnhanced.tsx") + src("src/components/teacher/PageContext.tsx");
ok("no 'Clear the link' button is left on a teacher page (R6 Minor 6)", !/clearLabel="Clear the link"/.test(personal) && !/\? "Clear the link"/.test(personal));
ok("the leaderboard keeps its class in the address (R6 Minor 10)", !/useState<string \| null>\(null\);\s*\n\s*const setSelectedClassId/.test(src("src/pages/TeacherLeaderboards.tsx"))
  && /setSearchParams\(\(prev\) => withClass\(prev, id \|\| null\)/.test(src("src/pages/TeacherLeaderboards.tsx")));
ok("a missing total never prints 0 on the home (N1): earned, projected and rate go through the same unavailable word",
  !/projectedTotal \?\? 0|earned \?\? 0|stillToCome \?\? 0/.test(home) && />Figure unavailable</.test(home));
ok("the grading list lists video under its own heading, speaks its real order and exits without animating layout (R6 Minors 5, 13, 14)",
  /For the video review \(\$\{videosListed\}\)/.test(grading) && /Work waiting for a grade, \$\{orderWords\}/.test(grading) && !/height: 0, paddingBottom: 0/.test(grading));

// ---------------------------------------------------------------- C11 TCH (R14-TEACHER)
console.log("C11 TCH (R14): the attendance page's focus and narrow rows, Live engagement's one window, payroll's captions, the invited journal");
{
  const list = src("src/components/teacher/day/TodayRegisterList.tsx");
  // N2: the ring inside the row, round with the list's corners.
  ok("N2: a row's focus ring is drawn inside the row (offset -2px) and takes the list's corners; never outside it, where the list cut it",
    /const FOCUS =\s*"rounded-\[inherit\] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-\[-2px\] focus-visible:outline-hec-ring";/.test(list)
    && !/outline-offset-2/.test(list));
  ok("N2: every row's li carries the list's inner corner on the first and last row (a group of one row: all four)",
    /const ROW_ITEM = "first:rounded-t-\[calc\(var\(--hec-radius-lg\)_-_1px\)\] last:rounded-b-\[calc\(var\(--hec-radius-lg\)_-_1px\)\]";/.test(list)
    && (list.match(/<li key=\{lesson\.id\} className=\{ROW_ITEM\}>/g) || []).length === 3 && !/<li key=\{lesson\.id\}>/.test(list));
  // N3: the action gets its own column only where the list has room for the state word beside it.
  ok("N3: each list is a size container; a row's action takes its own column only from 36rem of list, and sits under the text before",
    (list.match(/<ul className=\{cn\(LIST_BOX, /g) || []).length === 3 && /const LIST_BOX = "\[container-type:inline-size\]";/.test(list)
    && /const ROW_GRID =\s*"grid w-full grid-cols-\[4\.25rem_minmax\(0,1fr\)\] items-center gap-x-4 text-left sm:grid-cols-\[5\.5rem_minmax\(0,1fr\)\] \[@container\(min-width:36rem\)\]:grid-cols-\[5\.5rem_minmax\(0,1fr\)_auto\]";/.test(list)
    && /"col-start-2 \[@container\(min-width:36rem\)\]:col-start-auto"/.test(list)
    && /\? "w-full \[@container\(min-width:36rem\)\]:w-auto"/.test(list));

  // N4: one window, a word on the unmarked chip, the small-class rule, the sentence's parts.
  const k = (id, attendance, m) => ({ id, name: id, attendance, minutesSinceLast: m });
  const chip = (c, quiet, into = 20) => LC.liveChip({ attendance: c.attendance, minutesSinceLast: c.minutesSinceLast, pointsToday: 1, running: true, minutesIntoLesson: into, quiet: quiet.has(c.id) });
  eq("N4: one window: green through QUIET_MINUTES (the sentence's 'engaged'), plain after it",
    [chipOf("Present", 7, 2, true).tone, chipOf("Present", LC.QUIET_MINUTES, 2, true).tone, chipOf("Present", LC.QUIET_MINUTES + 1, 2, true).tone], ["hot", "hot", "warm"]);
  {
    // R14's frame: points 2, 7 and 18 minutes ago, the rest of the children here none; one child not marked who took part.
    const cls = [k("a", "Present", 2), k("b", "Present", 7), k("c", "Present", 18), k("d", "Present", null), k("e", "Late", null), k("u", null, 3)];
    const quiet = LC.quietIds(cls, true, 20);
    const here = cls.filter((c) => LC.isHere(c.attendance));
    const engaged = here.filter((c) => c.minutesSinceLast !== null && c.minutesSinceLast <= LC.QUIET_MINUTES).length;
    eq("N4: the green chips are the sentence's engaged count (the 7-minute child is green, the 18-minute one is not; the unmarked never)",
      [cls.filter((c) => chip(c, quiet).tone === "hot").map((c) => c.id), engaged], [["a", "b"], 2]);
    ok("N4: the HUD counts engaged with the same window", /const engagedCount = here\.filter\(\(s\) => s\.minutesSinceLast !== null && s\.minutesSinceLast <= QUIET_MINUTES\)\.length;/.test(hud));
  }
  eq("N4: a child not marked yet wears 'Not marked' on the chip while a lesson runs (its fuller words stay in the hint); between lessons no word",
    [LC.liveChip({ attendance: null, minutesSinceLast: 3, pointsToday: 2, running: true, minutesIntoLesson: 20 }).mark,
      LC.liveChip({ attendance: null, minutesSinceLast: 3, pointsToday: 2, running: true, minutesIntoLesson: 20 }).hint,
      LC.liveChip({ attendance: null, minutesSinceLast: null, pointsToday: 0, running: false }).mark, LC.NOT_MARKED],
    ["Not marked", "Not marked yet · last engaged 3 min ago", null, "Not marked"]);
  ok("N4: the HUD draws that word with the register's dashed circle; a screen reader hears the fuller hint once instead",
    /const MarkIcon = mark === "Absent" \? X : mark === "Excused" \? CircleMinus : CircleDashed;/.test(hud) && /aria-hidden=\{mark === NOT_MARKED \? true : undefined\}/.test(hud)
    && /\{\(!mark \|\| mark === NOT_MARKED\) && <span className="sr-only">\{`, \$\{hint\}`\}<\/span>\}/.test(hud));
  eq("N4: quietCap: a third of the children here, at least one", [1, 2, 3, 5, 6, 12, 13].map(LC.quietCap), [1, 1, 1, 1, 2, 4, 4]);
  eq("N4 (small class): two here, one took part 2 minutes ago, the other none 20 minutes in: the other is amber",
    [...LC.quietIds([k("x", "Present", 2), k("y", "Present", null)], true, 20)], ["y"]);
  eq("N4 (small class): two here, both over QUIET_MINUTES, one longer: the longer one", [...LC.quietIds([k("x", "Present", 12), k("y", "Late", 25)], true, 30)], ["y"]);
  eq("N4 (small class): two here who have waited alike: nobody singled out", LC.quietIds([k("x", "Present", null), k("y", "Late", null)], true, 20).size, 0);
  eq("N4 (small class): one child here, no point all lesson: never amber (no class to be behind; the sentence says it)",
    [LC.quietIds([k("x", "Present", null), k("u", null, null)], true, 40).size, LC.engagementSentence({ here: 1, engaged: 0, notYet: 1, unmarked: 1 })],
    [0, "0 of 1 child here engaged in the last 10 minutes · 1 with no point yet this lesson · 1 not marked yet"]);
  eq("N4 (small class): a child in time is never amber", LC.quietIds([k("x", "Present", 2), k("y", "Present", 9)], true, 20).size, 0);
  eq("N4: the sentence as parts, joined by engagementSentence", [LC.engagementParts({ here: 4, engaged: 1, notYet: 2, unmarked: 10 }), LC.engagementParts({ here: 0, engaged: 0, notYet: 0, unmarked: 3 })],
    [["1 of 4 children here engaged in the last 10 minutes", "2 with no point yet this lesson", "10 not marked yet"], ["No child is marked here yet."]]);
  ok("N4: the HUD keeps each part after the first on one line with its ' · '",
    /<span className=\{i > 0 \? "whitespace-nowrap" : undefined\}>\{i > 0 \? `· \$\{part\}` : part\}<\/span>/.test(hud));
  ok("N4: the key says what green means, each swatch with its chip's dot",
    /\{`Green: took part in the last \$\{QUIET_MINUTES\} minutes`\}/.test(hud) && /bg-hec-leaf-tint">\s*<span className="h-1\.5 w-1\.5 rounded-full bg-hec-leaf" \/>/.test(hud)
    && /bg-hec-warn-tint">\s*<span className="h-1\.5 w-1\.5 rounded-full bg-hec-warn" \/>/.test(hud));

  // N6: payroll's captions a line of their own.
  ok("N6: the projection's and lost income's captions are a full-width line under label and figure, not inside the label",
    (payroll.match(/<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1[^"]*">/g) || []).length === 2
    && (payroll.match(/<dd className="basis-full text-pretty text-hec-small tabular-nums[^"]*">/g) || []).length === 2
    && !/<span className="block text-hec-small tabular-nums/.test(payroll)
    && /<dt className="min-w-0 text-hec-ink-soft">\{STATEMENT_LABEL\.projected\}<\/dt>/.test(payroll) && /<dt className="min-w-0">\{STATEMENT_LABEL\.lost\}<\/dt>/.test(payroll)
    && (payroll.match(/<dd className="ml-auto shrink-0 whitespace-nowrap/g) || []).length === 4);

  // N7: the invited journal, Assignments' filter, the grading filters, the grade dialog.
  ok("N7: the invited journal of a child outside the teacher's classes is listed under the note, by the tab's own list read (RLS decides what shows)",
    /<InvitationNote[\s\S]{0,400}\/>\s*<JournalList\s+key=\{refreshKey\}\s+studentId=\{linkStudentId \?\? undefined\}\s+onEdit=\{setEditingId\}\s+onView=\{setViewingEntry\}\s*\/>/.test(journal)
    && (journal.match(/<JournalViewer /g) || []).length === 4 && !/kind="forbidden"/.test(journal));
  const assignments = src("src/pages/TeacherAssignments.tsx");
  const upload = src("src/components/teacher/AssignmentUpload.tsx");
  ok("N7: on Create, 'Show class' sits with the list it filters (under the form), so the form's own Class is the first choice",
    !/<ClassSelector value=\{selectedClassId\} onChange=\{changeClass\} className="max-w-sm" \/>\s*<AssignmentUpload/.test(assignments)
    && /listFilter=\{<ClassSelector value=\{selectedClassId\} onChange=\{changeClass\} className="max-w-sm" \/>\}/.test(assignments)
    && /listFilter\?: ReactNode;/.test(upload)
    && upload.indexOf('title="Set new homework"') < upload.indexOf("{listFilter}") && upload.indexOf('title="Your homework"') < upload.indexOf("{listFilter}"));
  ok("N7: the grading list's class picker takes its width from the filter row", /hideError=\{listFailed\}[\s\S]{0,200}className="w-full"\s*\/>/.test(assignments) && !/className="w-full sm:w-64"/.test(assignments)
    && /<div className="w-full space-y-2">\s*<label htmlFor="grading-order"/.test(grading));
  ok("N7: the grade dialog fades at its bottom edge while there is more below, and not at the end",
    /<DialogContent ref=\{setGradeDialogEl\}/.test(grading) && /const check = \(\) => setMoreBelow\(el\.scrollHeight - el\.scrollTop - el\.clientHeight > 2\);/.test(grading)
    && /data-grade-more-below=\{moreBelow \? "" : undefined\}/.test(grading) && /moreBelow \? "opacity-100" : "opacity-0"/.test(grading)
    && /sticky bottom-0 -mx-6 -mt-4 h-0/.test(grading));
}

console.log(`\nteacher-pages-c1: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
