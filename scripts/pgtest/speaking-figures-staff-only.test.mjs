// Run with node scripts/pgtest/speaking-figures-staff-only.test.mjs.
//
// Owner, 2 Jan 2027, about the speaking figures ("how sure", "% tied to a child", talk time, turns, words per turn):
// "students should never see this". They count only the speech that was tied to a child, so a child or a parent reads
// them as "my child hardly speaks". This suite draws the REAL pages in jsdom with made-up rows at 8 % coverage and
// looks for the figures; the forbidden words are taken from the files that define them. Made-up ids only; no database.
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const require = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: "https://fixture.test/student/home", pretendToBeVisual: true });
for (const name of ["window", "document", "navigator", "localStorage", "HTMLElement", "Element", "Node", "NodeFilter", "SVGElement",
  "DocumentFragment", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "Event", "CustomEvent", "PointerEvent"]) {
  if (dom.window[name] !== undefined) Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
}
class Observer { observe() {} unobserve() {} disconnect() {} }
for (const name of ["ResizeObserver", "IntersectionObserver"]) { globalThis[name] = Observer; dom.window[name] = Observer; }
dom.window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
globalThis.matchMedia = dom.window.matchMedia;
dom.window.scrollTo = () => {};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let passed = 0, failed = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failed++; console.log(`  FAIL ${name}${detail ? `: ${detail}` : ""}`); }
};

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CHILD = { id: id(1), full_name: "Made Up Child", created_at: "2026-01-05T00:00:00Z", date_of_birth: null };
const day = (ago) => new Date(Date.now() + 7 * 3600e3 - ago * 86400e3).toISOString().slice(0, 10);
const lesson = (n, ago) => ({
  report_id: id(100 + n), student_id: CHILD.id, class_id: id(2), session_id: id(200 + n), session_date: day(ago), attended: true,
  confirmed_s: 30 + n, named_s: 20, tapped_s: 10 + n, seat_s: 4, turns: 6, words: 41, distinct_words: 20, questions: 3, sentences: 5,
  longest_turn_s: 7, other_lang_turns: 0, likely_s: 9, lesson_duration_s: 5400, lesson_child_s: 1000, lesson_attributed_s: 80,
  lesson_groups: 9, lesson_groups_answered: 2,
});
const METRIC = { transcript_id: id(4), student_id: CHILD.id, contribution: "Talked about a made-up rocket.", teacher_feedback: null,
  recommendation: "Try one longer answer.", edited_by_teacher: false, utterance_count: 77, word_count: 410, questions_asked: 13, participation_share: 0.37, cefr_estimate: "A2" };
const world = { role: "student", band: "young", rows: [], evidence: [], metric: null };
const tables = () => ({
  students: [CHILD], enrollments: [{ start_date: "2026-01-05", student_id: CHILD.id }], classes: [{ id: id(2), name: "Class M" }], families: [{ id: id(3) }],
  lesson_overviews: [{ id: id(5), transcript_id: id(4), class_id: id(2), lesson_date: day(3), title: "Made-up lesson", summary: "We read about space.", materials: [], homework: null, classes: { name: "Class M" } }],
  transcript_speaker_metrics: world.metric ? [world.metric] : [],
});
const selects = [];
globalThis.staffOnlyFixture = {
  world,
  client: {
    from(table) {
      const rows = tables()[table] ?? [];
      const many = { data: rows, error: null }, one = { data: rows[0] ?? null, error: null };
      const q = new Proxy({}, { get: (_t, key) => {
        if (key === "then") return (yes, no) => Promise.resolve(many).then(yes, no);
        if (key === "maybeSingle" || key === "single") return async () => one;
        return (...args) => { if (key === "select") selects.push([table, args[0]]); return q; };
      } });
      return q;
    },
    async rpc(name) {
      if (name === "speaking_journey_for_student") return { data: world.rows, error: null };
      if (name === "learning_journey_evidence") return { data: world.evidence, error: null };
      if (name === "get_lesson_reports_for_student") return { data: [], error: null };
      return { data: null, error: null };
    },
    storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
  },
};
const MARK = (name) => `export function ${name}() { return <p data-part="${name}">${name}</p>; }`;
const replacements = new Map(Object.entries({
  "@/integrations/supabase/client": "export const supabase = globalThis.staffOnlyFixture.client;",
  "@/hooks/useAuth": "const a = {user: {id: 'login'}, loading: false}; export const useAuth = () => ({...a, role: globalThis.staffOnlyFixture.world.role});",
  "@/hooks/useAgeBand": "export const useAgeBand = () => { const band = globalThis.staffOnlyFixture.world.band; return {band, viBeneath: band !== 'teen', scale: band === 'early' || band === 'young' ? 'young' : 'default'}; };",
  "@/contexts/StudentProfileContext": `export const useStudentProfile = () => ({studentId: "${CHILD.id}", setStudentId() {}, isHydrated: true});`,
  "@/components/Layout": "export default function Layout({children}) { return children; }",
  "@/components/parent/ReportLeaderboards": MARK("StudentReportLeaderboards"),
  "@/components/parent/RememberedAlerts": MARK("RememberedAlerts"),
  "@/components/student/LessonReports": `${MARK("LessonReports")} export const ReportsSkeleton = () => <p>still loading</p>; export const LessonReportBody = () => <p>report body</p>;`,
}));
const atPath = { name: "at", setup(b) {
  b.onResolve({ filter: /^@\// }, ({ path, resolveDir, kind }) => b.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind }));
} };
const common = { absWorkingDir: repo, jsx: "automatic", packages: "external", bundle: true, write: false, format: "cjs", platform: "node",
  define: { "import.meta.env": "{}" }, logLevel: "silent" };

// ---------------------------------------------------------------- the imports: what each page can reach at all
console.log("No student or family page can reach the speaking figures");
// Pages whose names start like a child's but are the staff's own; App.tsx puts them behind a staff guard.
const STAFF_PAGES = new Set(["StudentDetail.tsx", "Students.tsx", "FamilyDetail.tsx"]);
const childPages = readdirSync(join(repo, "src/pages")).filter((f) => /^(Student|Family|Parent|MyJourney|LessonReportPublic|PublicLessonReport)\w*\.tsx$/.test(f) && !STAFF_PAGES.has(f));
const reached = async (page) => {
  const r = await build({ ...common, entryPoints: [`src/pages/${page}`], outdir: "unused", metafile: true, plugins: [atPath],
    loader: { ".css": "empty", ".svg": "empty", ".png": "empty", ".jpg": "empty", ".webp": "empty", ".mp3": "empty", ".woff2": "empty" } });
  return Object.keys(r.metafile.inputs);
};
const PANEL = /src\/components\/speakingJourney\/(JourneyDetail|HowCounted)\.tsx$/;
ok("the student and family pages were found", childPages.length >= 15 && ["MyJourney.tsx", "StudentLessonReports.tsx", "StudentLessonDetail.tsx"].every((p) => childPages.includes(p)), childPages.join(" "));
for (const page of childPages) {
  const hit = (await reached(page)).filter((f) => PANEL.test(f));
  ok(page, hit.length === 0, hit.join(", "));
}
for (const page of ["SpeakingJourney.tsx", "StudentDetail.tsx"]) ok(`staff: ${page} still has them`, (await reached(page)).some((f) => PANEL.test(f)));

// ---------------------------------------------------------------- the pages, drawn
const bundle = await build({
  ...common,
  stdin: { resolveDir: repo, contents: `
    export { MyJourneyView } from "@/components/journey/MyJourneyView";
    export { default as Reports } from "@/pages/StudentLessonReports";
    export { default as Lessons } from "@/pages/StudentLessons";
    export { default as Lesson } from "@/pages/StudentLessonDetail";
    export { StudentJourneyTab } from "@/components/student/StudentJourneyTab";
    export { CONFIDENCE_WORDS, DIRECTION_WORDS, HOW_COUNTED } from "@/lib/speakingJourney";` },
  plugins: [{ name: "fixtures", setup(b) {
    b.onResolve({ filter: /^@\// }, ({ path, resolveDir }) => replacements.has(path)
      ? { path, namespace: "fixture" } : b.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: "import-statement" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: replacements.get(path), loader: "jsx", resolveDir: repo }));
  } }],
});
const directory = mkdtempSync(join(repo, "node_modules", ".staff-only-"));
const modulePath = join(directory, "pages.cjs");
writeFileSync(modulePath, bundle.outputFiles[0].contents);
const React = require("react");
const { createRoot } = require("react-dom/client");
const { MemoryRouter, Routes, Route } = require("react-router-dom");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const P = require(modulePath);
const el = React.createElement;

// The words that only these figures use, from the files that define them, and the labels of the panel itself.
const levels = Object.values(P.CONFIDENCE_WORDS), ways = Object.values(P.DIRECTION_WORDS);
const WORDS = [...levels, ...ways].flatMap((w) => [w.label, w.vi]).concat(P.HOW_COUNTED,
  ["tied to a child", "gắn với một học sinh", "Talk time", "Words per turn", "Số từ mỗi lượt", "Turns a lesson", "Speaking time",
    "Thời gian nói", "Questions asked", "Câu hỏi đã đặt", "Coverage", "How this is counted", "Share of the class", "Times you spoke", "computer's estimate"]);
assert.ok(levels.length === 4 && ways.length === 3 && WORDS.every((w) => typeof w === "string" && w.length > 3));

const root = createRoot(document.getElementById("root"));
const tick = () => React.act(async () => { await new Promise((r) => setTimeout(r, 15)); });
let key = 0;
async function draw(node, path = "/x", at = path) {
  const errors = [], real = console.error;
  console.error = (...a) => errors.push(a.map(String).join(" ").slice(0, 300));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await React.act(async () => root.render(el(QueryClientProvider, { client, key: ++key },
    el(MemoryRouter, { initialEntries: [at] }, el(Routes, null, el(Route, { path, element: node }))))));
  for (let i = 0; i < 12; i++) await tick();
  console.error = real;
  const box = document.getElementById("root");
  const text = box.textContent.replace(/\s+/g, " ");
  const alerts = box.querySelectorAll('[role="alert"]').length;
  // a heading whose section holds nothing else
  const empty = [...box.querySelectorAll("section")].filter((s) => { const h = s.querySelector("h1,h2,h3,h4"); return h && s.textContent.trim() === h.textContent.trim(); }).map((s) => s.textContent);
  client.clear();
  return { text, alerts, empty, errors: errors.filter((e) => /Uncaught|Error:/.test(e)) };
}
const seen = (text) => WORDS.filter((w) => text.toLowerCase().includes(w.toLowerCase()));
const journey = (audience) => el(P.MyJourneyView, { studentId: CHILD.id, audience, givenName: "Child" });
const clean = (name, d) => ok(name, seen(d.text).length === 0 && d.alerts === 0 && d.empty.length === 0 && d.errors.length === 0,
  JSON.stringify({ words: seen(d.text), alerts: d.alerts, empty: d.empty, errors: d.errors.slice(0, 2) }));

const MANY = [lesson(1, 3), lesson(2, 8), lesson(3, 12), lesson(4, 17), lesson(5, 22)];
// enough speech tied to children for the panel to draw its trend sentence, which 8 % never does
const COVERED = MANY.map((l, i) => ({ ...l, confirmed_s: 400 - i * 70, lesson_attributed_s: 900 }));
const EVIDENCE = [
  { kind: "sentence", item_date: day(3), class_id: id(2), title: "I like rockets.", detail: {} },
  { kind: "highlight", item_date: day(4), class_id: id(2), title: "I can read a map.", detail: {} },
];
try {
  console.log("My journey and Reports, as the child (youngest and oldest) and as the parent");
  for (const [role, band, audience] of [["student", "early", "child"], ["student", "teen", "child"], ["family", "teen", "family"]]) {
    Object.assign(world, { role, band });
    for (const [what, rows, evidence] of [["no data", [], []], ["one lesson", MANY.slice(0, 1), []], ["several lessons", MANY, EVIDENCE], ["well-covered lessons", COVERED, EVIDENCE]]) {
      Object.assign(world, { rows, evidence });
      const d = await draw(journey(audience));
      clean(`${role} ${band}: My journey, ${what}`, d);
      ok(`  and it says something`, d.text.length > 60, d.text);
    }
    // A student reads the reports with the lessons, on one page (owner, 2 Jan 2027).
    const own = role === "student";
    const d = own ? await draw(el(P.Lessons), "/student/lessons")
      : await draw(el(P.Reports), "/student/lesson-reports", `/student/lesson-reports?student=${CHILD.id}`);
    clean(`${role} ${band}: Reports`, d);
    ok("  with the reports, the leaderboard and the alerts", [own ? "Made-up lesson" : "LessonReports", "StudentReportLeaderboards", "RememberedAlerts"].every((p) => d.text.includes(p)), d.text);
  }

  console.log("One lesson, as the child");
  for (const band of ["early", "teen"]) {
    Object.assign(world, { role: "student", band, metric: METRIC });
    const d = await draw(el(P.Lesson), "/student/lessons/:id", `/student/lessons/${id(5)}`);
    clean(`${band}: no figure`, d);
    ok("  no count and no share of the class", !/\b(77|410|13|37)\b|37 ?%|A2/.test(d.text), d.text);
    ok("  the written notes stay", d.text.includes("Talked about a made-up rocket.") && d.text.includes("Try one longer answer."), d.text);
    world.metric = { ...METRIC, contribution: null, recommendation: null };
    const bare = await draw(el(P.Lesson), "/student/lessons/:id", `/student/lessons/${id(5)}`);
    ok("  figures without notes draw no section", bare.text.includes("We read about space.") && !/recording/i.test(bare.text), bare.text);
  }
  const asked = selects.filter(([t]) => t === "transcript_speaker_metrics").map(([, c]) => c);
  ok("the child's page does not even ask for the figures", asked.length > 0 && asked.every((c) => !/\*|count|share|questions|cefr/.test(c)), asked.join(" | "));

  console.log("Staff lose nothing (the Journey tab of a child's profile)");
  Object.assign(world, { role: "teacher", rows: MANY, evidence: EVIDENCE });
  const staff = await draw(el(P.StudentJourneyTab, { studentId: CHILD.id, studentName: CHILD.full_name, joined: "2026-01-05", canNameVoices: true }));
  for (const w of [P.CONFIDENCE_WORDS.low.label, "tied to a child", "Talk time a lesson", "Turns a lesson", "Words per turn", "Questions asked", "Coverage", "Engine's guess", "How this is counted", ...P.HOW_COUNTED]) {
    ok(`staff see: ${w.slice(0, 50)}`, staff.text.includes(w), staff.errors.join(" ") || staff.text.slice(0, 600));
  }
  world.rows = COVERED;
  const trending = await draw(el(P.StudentJourneyTab, { studentId: CHILD.id, studentName: CHILD.full_name, joined: "2026-01-05", canNameVoices: true }));
  ok("staff see the trend sentence", ways.some((w) => trending.text.includes(`${w.label}.`)));
} finally {
  await React.act(async () => root.unmount());
  dom.window.close();
  unlinkSync(modulePath);
  rmdirSync(directory);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
