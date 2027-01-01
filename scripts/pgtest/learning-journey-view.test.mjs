// Learning journey, staff Journey tab (step 3, owner 7 Dec 2026): src/lib/learningJourney.ts words and groups the
// verified items, finds what waits on staff, and "Since joining HEC" in src/lib/speakingJourney.ts. Made-up data.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const alias = { name: "alias", setup(b) { b.onResolve({ filter: /^@\// }, (a) => ({ path: resolve(repo, "src", a.path.slice(2) + ".ts") })); } };
const dir = mkdtempSync(join(tmpdir(), "lj-view-"));
async function load(entry) {
  const out = await build({ entryPoints: [resolve(repo, entry)], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent", plugins: [alias] });
  const f = join(dir, entry.replace(/\W/g, "_") + ".mjs");
  writeFileSync(f, out.outputFiles[0].text);
  return import(pathToFileURL(f).href);
}
const L = await load("src/lib/learningJourney.ts");
const J = await load("src/lib/speakingJourney.ts");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---- since joining
eq("since joining runs from the day joined", J.periodRange("all", "2026-12-07", { from: "2025-09-01" }), { from: "2025-09-01", to: "2026-12-07" });
eq("since joining is capped at the database's 4000 days", J.periodRange("all", "2026-12-07", { from: "2010-01-01" }).from, "2015-12-25");
eq("since joining without a day falls back to 3 months", J.periodRange("all", "2026-12-07"), J.periodRange("3m", "2026-12-07"));
eq("a join day in the future is today", J.periodRange("all", "2026-12-07", { from: "2027-01-01" }), { from: "2026-12-07", to: "2026-12-07" });
ok("the picker hides Since joining without a day", /p\.key !== "all" \|\| !!sinceJoining/.test(readFileSync(resolve(repo, "src/components/speakingJourney/PeriodPicker.tsx"), "utf8")));
eq("joined: earliest enrolment start", L.joinedOn(["2026-03-01", null, "2025-09-15T00:00:00", "bad"], "2025-01-01T03:00:00Z"), "2025-09-15");
eq("joined: the record's day when no enrolment", L.joinedOn([], "2025-01-01T03:00:00Z"), "2025-01-01");
eq("joined: none", L.joinedOn([], null), null);

// ---- items
const hw = L.evidenceItem({ kind: "homework", item_date: "2026-11-03", class_id: "c1", title: "Unit 4 story", detail: { grade: "A", feedback: "Lovely ending.", video: true } });
eq("homework: grade, video and the teacher's words", [hw.title, hw.facts, hw.note, hw.kindLabel.en], ["Unit 4 story", ["Grade A", "Video"], "Lovely ending.", "Homework"]);
const hl = L.evidenceItem({ kind: "highlight", item_date: "2026-11-05", class_id: "c1", title: "question", detail: { quote: "Why is the sky blue?", quote_vi: "Tại sao bầu trời màu xanh?" } });
eq("highlight: the tag's sentence and the child's own words", [hl.title, hl.quote, hl.quoteVi], ["Asked a great question", "Why is the sky blue?", "Tại sao bầu trời màu xanh?"]);
const tw = L.evidenceItem({ kind: "highlight", item_date: "2026-11-05", class_id: null, title: "target_word", detail: { quote: "It was enormous", word: "enormous" } });
eq("highlight: today's word named", tw.title, 'Used today\'s word "enormous"');
const words = L.evidenceItem({ kind: "words", item_date: "2026-11-06", class_id: null, title: "14 new words", detail: { count: 14, words: ["ant", "bee"] } });
eq("words: shown, with more marked", [words.title, words.note], ["14 new words", "ant, bee, ..."]);
eq("level from detail", L.evidenceItem({ kind: "level", item_date: "2026-11-06", class_id: null, title: "Level A2", detail: { level: "B1", source: "teacher" } }).title, "Level B1");
eq("test: level and score", L.evidenceItem({ kind: "test", item_date: "2026-10-01", class_id: null, title: "Movers", detail: { level: "A1", score: "13 shields" } }).facts, ["Level A1", "13 shields"]);
eq("an unknown kind is left out", L.evidenceItem({ kind: "secret_ai_guess", item_date: "2026-11-06", class_id: null, title: "x", detail: {} }), null);
eq("a bad date is left out", L.evidenceItem({ kind: "homework", item_date: "06/11/2026", class_id: null, title: "x", detail: {} }), null);
eq("a missing title gets the kind's name", L.evidenceItem({ kind: "work", item_date: "2026-11-06", class_id: null, title: null, detail: null }).title, "Class work");
ok("every kind has Vietnamese", Object.values(L.KIND_WORDS).every((w) => w.en && w.vi));

// ---- months
const rows = [
  { kind: "skill", item_date: "2026-10-30", class_id: "c1", title: "Speaking", detail: { score: 7 } },
  { kind: "homework", item_date: "2026-11-03", class_id: "c1", title: "A", detail: {} },
  { kind: "homework", item_date: "2026-11-20", class_id: "c1", title: "B", detail: {} },
  { kind: "nope", item_date: "2026-11-21", class_id: "c1", title: "C", detail: {} },
];
const g = L.byMonth(rows);
eq("months newest first, items newest first", g.map((m) => [m.label, m.items.map((i) => i.title)]), [["November 2026", ["B", "A"]], ["October 2026", ["Speaking"]]]);
eq("counts by kind, most first, unknown left out", L.kindCounts(rows).map((c) => [c.kind, c.count]), [["homework", 2], ["skill", 1]]);

// ---- what waits on staff
const jr = (rep, date, o = {}) => ({ report_id: rep, class_id: "c1", session_id: "s" + rep, session_date: date, attended: o.att ?? true,
  confirmed_s: "0", named_s: "0", tapped_s: "0", turns: 0, words: 0, distinct_words: 0, questions: 0, longest_turn_s: "0", other_lang_turns: 0,
  lesson_duration_s: null, lesson_child_s: "0", lesson_attributed_s: "0", lesson_groups: o.g ?? 10, lesson_groups_answered: o.a ?? 10 });
eq("voice groups: only lessons the child was in with groups open, newest first",
  L.voiceGroupsToName([jr("r1", "2026-11-01", { a: 6 }), jr("r2", "2026-11-08", { a: 10 }), jr("r3", "2026-11-15", { att: false, a: 0 }), jr("r4", "2026-11-22", { a: 9 }), jr("r4", "2026-11-22", { a: 9 })]),
  [{ reportId: "r4", date: "2026-11-22", classId: "c1", open: 1 }, { reportId: "r1", date: "2026-11-01", classId: "c1", open: 4 }]);
const d = L.draftsToApprove([
  { id: "a", session_id: "s1", class_id: "c1", quote_en: "I like frogs", tag: "full_sentence", source: "line", status: "draft", session: { date: "2026-11-01" } },
  { id: "b", session_id: "s2", class_id: "c1", quote_en: "Can I go?", tag: "question", source: "star", status: "draft", session: [{ date: "2026-11-09" }] },
  { id: "c", session_id: "s3", quote_en: "done", tag: "question", status: "approved", session: { date: "2026-11-10" } },
  { id: "e", session_id: "s3", quote_en: "  ", tag: "question", status: "draft" },
]);
eq("drafts: only drafts with words, newest first", d.map((x) => [x.id, x.date, x.tag.en, x.source]),
  [["b", "2026-11-09", "Asked a great question", "the teacher's star"], ["a", "2026-11-01", "Said a full sentence", "a line tied to the child"]]);
eq("needs you: both", L.needsYouLine(2, 1, 3), "2 highlights to approve and 3 voice groups to name in 1 lesson.");
eq("needs you: one highlight", L.needsYouLine(1, 0, 0), "1 highlight to approve.");
eq("needs you: nothing", L.needsYouLine(0, 0, 0), null);

// ---- the screens
const page = readFileSync(resolve(repo, "src/pages/StudentDetail.tsx"), "utf8");
ok("admins get every tab, a teacher gets only the Journey", /role === "admin" \? <AdminStudentDetail \/> : <TeacherStudentProfile \/>/.test(page));
ok("the route is open to teachers", /path="\/students\/:id" element=\{<ProtectedRoute allowedRole=\{\["admin", "teacher"\]\}>/.test(readFileSync(resolve(repo, "src/App.tsx"), "utf8")));
const tp = readFileSync(resolve(repo, "src/components/student/TeacherStudentProfile.tsx"), "utf8");
ok("the teacher's profile reads only name, photo and dates", /select\("id, full_name, avatar_url, created_at"\)/.test(tp) && !/select\("\*/.test(tp));
ok("the teacher's profile shows nothing about money or the family", !/tuition|family|discount|linked_user|email/i.test(tp.replace(/\/\*\*[\s\S]*?\*\//, "")));
const cs = readFileSync(resolve(repo, "src/pages/SpeakingJourney.tsx"), "utf8");
ok("Class speaking links each name to the child's Journey", /to=\{`\/students\/\$\{c\.studentId\}\?tab=journey`\}/.test(cs) && /title="Class speaking"/.test(cs));

// ---- step 4: milestones (the child's whole time here, only their own record)
const lessonRow = (date, o = {}) => ({ ...jr("r" + date, date, { att: o.att ?? true }), confirmed_s: String(o.s ?? 30), questions: o.q ?? 0, sentences: o.sent });
const ms = L.milestones([
  lessonRow("2026-09-01", { sent: 0, q: 1 }), lessonRow("2026-09-08", { sent: 1, q: 1 }), lessonRow("2026-09-15", { sent: 8, q: 1 }),
  lessonRow("2026-09-22", { sent: 2, q: 1 }), lessonRow("2026-09-29", { sent: 3, q: 1 }), lessonRow("2026-10-06", { sent: 0, q: 0 }),
], [
  { kind: "words", item_date: "2026-09-10", class_id: null, title: "20 new words", detail: { count: 20 } },
  { kind: "words", item_date: "2026-09-20", class_id: null, title: "6 new words", detail: { count: 6 } },
  { kind: "level", item_date: "2026-09-02", class_id: null, title: "Level A1", detail: { level: "A1" } },
  { kind: "level", item_date: "2026-10-01", class_id: null, title: "Level A1", detail: { level: "A1" } },
  { kind: "level", item_date: "2026-11-01", class_id: null, title: "Level A2", detail: { level: "A2" } },
  { kind: "highlight", item_date: "2026-10-02", class_id: null, title: "question", detail: { quote: "Why?" } },
]);
const at = (id) => { const m = ms.find((x) => x.id === id); return m ? [m.reached, m.have, m.need] : null; };
eq("first full sentence: the lesson it was first heard", at("sentences-1"), ["2026-09-08", 1, 1]);
eq("10 sentences: the lesson the total crossed 10", at("sentences-10"), ["2026-09-22", 10, 10]);
eq("50 sentences: ahead, with progress", at("sentences-50"), [null, 14, 50]);
eq("25 new words: the day the words added up", at("words-25"), ["2026-09-20", 25, 25]);
eq("100 new words: ahead", at("words-100"), [null, 26, 100]);
eq("a question in 5 lessons in a row", at("questions-5"), ["2026-09-29", 5, 5]);
eq("each new level once: A1 then A2, not A1 again", ms.filter((m) => m.group === "level").map((m) => [m.en, m.reached]), [["New level: A1", "2026-09-02"], ["New level: A2", "2026-11-01"]]);
eq("first highlight", at("highlight-1"), ["2026-10-02", 1, 1]);
eq("reached, newest first", L.reachedMilestones(ms).slice(0, 3).map((m) => m.id), ["level-a2", "highlight-1", "questions-5"]);
eq("next up: the smallest of each group still ahead", L.nextMilestones(ms).map((m) => m.id), ["sentences-50", "words-100"]);
eq("no sentence milestones before the database counts them", L.milestones([jr("r1", "2026-09-01")], []).some((m) => m.group === "sentences"), false);
const streak = L.milestones([lessonRow("2026-09-01", { q: 1 }), lessonRow("2026-09-02", { q: 1, att: false, s: 0 }), lessonRow("2026-09-03", { q: 0 }), lessonRow("2026-09-04", { q: 1 })], []);
eq("a lesson the child missed does not break or count in the streak; a lesson without a question restarts it",
  streak.find((m) => m.id === "questions-5").have, 1);
ok("every milestone has Vietnamese", ms.every((m) => m.en && m.vi));

// ---- step 4: the page and the ways to it
const copy = await load("src/lib/copy/journey.ts");
ok("every journey line has Vietnamese, marked draft", Object.values(copy.journeyCopy).every((e) => e.en && e.vi && e.draft === true));
ok("no journey line ranks a child against classmates", !Object.values(copy.journeyCopy).some((e) => /classmate|class average|best in|top of|rank/i.test(e.en)));
const view = readFileSync(resolve(repo, "src/components/journey/MyJourneyView.tsx"), "utf8");
ok("the page reads only through the child's own readers", /speaking_journey_for_student/.test(view) && /learning_journey_evidence/.test(view) && !/speaking_journey_lessons/.test(view));
ok("the speaking figures are for staff: not on the child's page", !/JourneyDetail|talkTime|stat\.speaking/.test(view));
ok("motion follows the person's motion level", /useMotionLevel\(\)/.test(view) && /springs \? /.test(view));
ok("a child is told only of growth or the same", /return audience === "family" \? "cmp\.fewer" : null/.test(view));
ok("the route is there", /path="\/student\/journey" element=\{<MyJourney \/>\}/.test(readFileSync(resolve(repo, "src/App.tsx"), "utf8")));
const nav = readFileSync(resolve(repo, "src/lib/navSections.ts"), "utf8");
ok("menu: the child's My journey, under Me on the desktop", /\{ id: "journey", copy: "nav\.journey", path: "\/student\/journey" \}/.test(nav) && /ids: \["journey", "achievements", "reports", "schedule"\]/.test(nav));
ok("menu: the family's Journey", /\{ id: "journey", copy: "family\.journey", path: "\/student\/journey"/.test(nav));
ok("home: the family portrait opens this child's journey", /to=\{`\/student\/journey\?student=\$\{child\.id\}`\}/.test(readFileSync(resolve(repo, "src/components/family/portrait/ChildPortrait.tsx"), "utf8")));
ok("home: the child's junior and teen homes link to it", ["JuniorHome", "TeenHome"].every((f) => /<JourneyLink \/>/.test(readFileSync(resolve(repo, `src/components/student/home/${f}.tsx`), "utf8"))));

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
