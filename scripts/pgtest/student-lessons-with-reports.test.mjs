// Run with node scripts/pgtest/student-lessons-with-reports.test.mjs.
//
// Owner, 2 Jan 2027: "put lessons and class reports together in the students account". Draws the REAL list, lesson and
// Reports pages in jsdom over a small made-up set of tables that answers the filters the pages send. No database.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const require = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: "https://fixture.test/student/lessons", pretendToBeVisual: true });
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
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failed++; console.log(`  FAIL ${name}: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`); }
};

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ME = { id: id(1), full_name: "Made Up Child", linked_user_id: "login" };
const SIBLING = id(9), A = id(20), B = id(21);
const CLASS = { [A]: "Class A", [B]: "Class B" };
const overview = (n, class_id, lesson_date, more = {}) => ({
  id: id(1000 + n), class_id, lesson_date, title: `Overview ${n}`, summary: `Overview summary ${n}.`, homework: `Overview homework ${n}`,
  materials: [], transcript_id: null, classes: { name: CLASS[class_id] }, ...more,
});
const report = (n, class_id, session_date, more = {}, part = {}) => ({
  report_id: id(2000 + n), session_id: id(3000 + n), class_id, class_name: CLASS[class_id], session_date, start_time: "18:00:00",
  class_part: { lesson: { title: `Report ${n}`, title_vi: `Báo cáo ${n}`, summary: `Report summary ${n}.` }, homework: [{ homework_id: id(4000 + n), title: `Report homework ${n}` }], ...more },
  part: { highlight: `Well done ${n}.`, attendance: "Present", ...part }, photos: [], review_homework_id: null,
});

const world = {};
const reset = (w = {}) => Object.assign(world, { role: "student", band: "young", chosen: ME.id, overviews: [], reports: [], work: [], failing: new Set(), calls: [] }, w);
const tables = () => ({
  students: [ME], enrollments: [{ class_id: A, student_id: ME.id }, { class_id: B, student_id: ME.id }],
  lesson_overviews: world.overviews, student_work: world.work,
});
globalThis.lessonsFixture = {
  world,
  client: {
    from(table) {
      let rows = [...(tables()[table] ?? [])], lim = null;
      const answer = () => (world.failing.has(table) ? { data: null, error: new Error(`${table} is down`) } : { data: lim == null ? rows : rows.slice(0, lim), error: null });
      const has = (k) => rows.length && k in rows[0];
      const q = new Proxy({}, { get: (_t, key) => {
        if (key === "then") return (yes, no) => Promise.resolve(answer()).then(yes, no);
        if (key === "maybeSingle" || key === "single") return async () => { const a = answer(); return { ...a, data: a.data?.[0] ?? null }; };
        return (...a) => {
          if (key === "eq" && has(a[0])) rows = rows.filter((r) => r[a[0]] === a[1]);
          if (key === "in" && has(a[0])) rows = rows.filter((r) => a[1].includes(r[a[0]]));
          if (key === "lte" && has(a[0])) rows = rows.filter((r) => r[a[0]] <= a[1]);
          if (key === "order" && has(a[0])) rows = [...rows].sort((x, y) => (a[1]?.ascending === false ? -1 : 1) * String(x[a[0]]).localeCompare(String(y[a[0]])));
          if (key === "limit") lim = a[0];
          return q;
        };
      } });
      return q;
    },
    async rpc(name, args) {
      world.calls.push([name, args]);
      if (world.failing.has(name)) return { data: null, error: new Error(`${name} is down`) };
      if (name === "get_lesson_reports_for_student" || name === "lesson_reports_by_parent_link") {
        const rows = [...world.reports].sort((x, y) => y.session_date.localeCompare(x.session_date)).filter((r) => !args.p_before || r.session_date < args.p_before);
        return { data: rows.slice(0, args.p_limit), error: null };
      }
      return { data: null, error: null };
    },
    storage: { from: () => ({ createSignedUrls: async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: `https://fixture.test/${path}` })), error: null }), createSignedUrl: async (path) => ({ data: { signedUrl: `https://fixture.test/${path}` }, error: null }) }) },
    functions: { invoke: async () => ({ data: null, error: null }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
  },
};
const MARK = (name) => `export function ${name}({slot, studentId}) { return <p data-part="${name}" data-slot={slot} data-for={studentId}/>; }`;
const replacements = new Map(Object.entries({
  "@/integrations/supabase/client": "export const supabase = globalThis.lessonsFixture.client;",
  "@/hooks/useAuth": "const user = {id: 'login'}; export const useAuth = () => ({user, loading: false, role: globalThis.lessonsFixture.world.role});",
  "@/hooks/useAgeBand": "export const useAgeBand = () => { const band = globalThis.lessonsFixture.world.band; return {band, viBeneath: band !== 'teen', scale: band === 'early' || band === 'young' ? 'young' : 'default'}; };",
  "@/contexts/StudentProfileContext": "export const useStudentProfile = () => ({studentId: globalThis.lessonsFixture.world.chosen, setStudentId() {}, isHydrated: true});",
  "@/lib/files": "export const files = { signedUrls: async (_b, paths) => Object.fromEntries(paths.map((p) => [p, 'https://fixture.test/' + p])), signedUrl: async (_b, p) => 'https://fixture.test/' + p };",
  "@/components/Layout": "export default function Layout({children}) { return children; }",
  "@/components/parent/ReportLeaderboards": MARK("StudentReportLeaderboards"),
  "@/components/parent/RememberedAlerts": MARK("RememberedAlerts"),
}));
const bundle = await build({
  absWorkingDir: repo, jsx: "automatic", packages: "external", bundle: true, write: false, format: "cjs", platform: "node",
  define: { "import.meta.env": "{}" }, logLevel: "silent",
  loader: { ".css": "empty", ".svg": "empty", ".png": "empty", ".jpg": "empty", ".webp": "empty", ".mp3": "empty", ".woff2": "empty" },
  outdir: "unused",
  stdin: { resolveDir: repo, contents: `
    export { default as Lessons } from "@/pages/StudentLessons";
    export { default as Lesson } from "@/pages/StudentLessonDetail";
    export { default as Reports } from "@/pages/StudentLessonReports";
    export { joinLessons } from "@/lib/studentLessonRows";
    export * as Nav from "@/lib/navSections";
    export { studentCopy } from "@/lib/copy/student";` },
  plugins: [{ name: "fixtures", setup(b) {
    b.onResolve({ filter: /^@\// }, ({ path, resolveDir, kind }) => replacements.has(path)
      ? { path, namespace: "fixture" } : b.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: kind === "dynamic-import" ? kind : "import-statement" }));
    b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: replacements.get(path), loader: "jsx", resolveDir: repo }));
  } }],
});
const directory = mkdtempSync(join(repo, "node_modules", ".student-lessons-"));
const modulePath = join(directory, "pages.cjs");
writeFileSync(modulePath, bundle.outputFiles.find((f) => f.path.endsWith(".js")).contents);
const React = require("react");
const { createRoot } = require("react-dom/client");
const { MemoryRouter, Routes, Route, useLocation } = require("react-router-dom");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const P = require(modulePath);
const el = React.createElement;

const root = createRoot(document.getElementById("root"));
const box = document.getElementById("root");
const settle = async (n = 14) => { for (let i = 0; i < n; i++) await React.act(async () => { await new Promise((r) => setTimeout(r, 12)); }); };
let key = 0, where = "";
const Where = () => { const l = useLocation(); where = l.pathname + l.search; return null; };
async function open(at) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const real = console.error;
  console.error = () => {};
  await React.act(async () => root.render(el(QueryClientProvider, { client, key: ++key }, el(MemoryRouter, { initialEntries: [at] }, el(Where),
    el(Routes, null,
      el(Route, { path: "/student/lessons", element: el(P.Lessons) }),
      el(Route, { path: "/student/lessons/:id", element: el(P.Lesson) }),
      el(Route, { path: "/student/lesson-reports", element: el(P.Reports) }))))));
  await settle();
  console.error = real;
}
const text = () => box.textContent.replace(/\s+/g, " ");
const count = (w) => text().split(w).length - 1;
const button = (w) => [...box.querySelectorAll("button, a")].find((b) => b.textContent.includes(w));
const press = async (b) => { assert.ok(b, `no button: ${text().slice(0, 300)}`); await React.act(async () => { b.click(); }); await settle(); };
const rows = () => [...box.querySelectorAll("[data-lesson-row]")].map((r) => ({
  id: r.dataset.lessonRow, text: r.textContent.replace(/\s+/g, " "), report: r.textContent.includes("Báo cáo") && /ReportBáo cáo/.test(r.textContent.replace(/\s+/g, "")
    .replace("Báocáo", "Báo cáo")),
}));
const hasBoth = (r) => r.id.startsWith("00000000-0000-4000-8000-000000001");
const notEmpty = () => [...box.querySelectorAll("section")].filter((s) => { const h = s.querySelector("h1,h2,h3,h4"); return h && s.textContent.trim() === h.textContent.trim(); }).length === 0;

try {
  console.log("1. lessons and reports joined");
  reset({
    overviews: [overview(1, A, "2026-12-01"), overview(2, A, "2026-12-08"), overview(3, A, "2026-12-15")],
    reports: [report(1, A, "2026-12-08"), report(2, A, "2026-12-15", {}, {}), report(3, A, "2026-12-22")],
  });
  await open("/student/lessons");
  let r = rows();
  ok("four rows, newest first", JSON.stringify(r.map((x) => x.id)) === JSON.stringify([id(2003), id(1003), id(1002), id(1001)]), r);
  ok("the Report mark on exactly the three with a report", r.map((x) => x.report).join() === "true,true,true,false", r);
  ok("with a report its title stands, without one the lesson's", r[1].text.includes("Report 2") && !r[1].text.includes("Overview 3") && r[3].text.includes("Overview 1"), r);
  ok("the leaderboard, and both places of the phone alerts, for this child", box.querySelectorAll(`[data-part][data-for="${ME.id}"]`).length === 3);
  ok("no link to another child's reports while your own is chosen", !button("Class reports of the student"));

  console.log("2. two classes on one day");
  reset({ overviews: [overview(1, A, "2026-12-08"), overview(2, B, "2026-12-08")], reports: [report(1, B, "2026-12-08"), report(2, A, "2026-12-08")] });
  await open("/student/lessons");
  r = rows();
  ok("each report at its own class", r.length === 2 && r.every((x) => x.report)
    && r.find((x) => x.id === id(1001)).text.includes("Report 2") && r.find((x) => x.id === id(1002)).text.includes("Report 1"), r);

  console.log("3. two reports of one class on one day are never guessed at");
  reset({ overviews: [overview(1, A, "2026-12-08")], reports: [report(1, A, "2026-12-08"), { ...report(2, A, "2026-12-08"), start_time: "19:30:00" }] });
  await open("/student/lessons");
  r = rows();
  ok("three rows, nothing joined", r.length === 3 && r.find((x) => x.id === id(1001)).text.includes("Overview 1") && !r.find((x) => x.id === id(1001)).report, r);
  ok("the later lesson of the day first", r[0].id === id(2002), r);
  await open(`/student/lessons/${id(1001)}`);
  ok("its page shows the lesson and no report", text().includes("Overview summary 1.") && !box.querySelector("[data-lesson-report]"), text());
  reset({ overviews: [overview(1, A, "2026-12-08"), overview(2, A, "2026-12-08")], reports: [report(1, A, "2026-12-08")] });
  await open("/student/lessons");
  ok("two lessons of one class on one day and one report: three rows too", rows().length === 3, rows());

  console.log("4. one lesson's page (and 9: opened by its address alone)");
  const WORK = [{ id: id(51), class_id: A, status: "approved", storage_path: "work/in-report.jpg", teacher_notes: "Work in the report" },
    { id: id(52), class_id: A, status: "approved", storage_path: "work/other.jpg", teacher_notes: "Work outside the report" }];
  for (const band of ["early", "teen"]) {
    reset({ band, overviews: [overview(1, A, "2026-12-08", { materials: [{ name: "Made-up book", pages: "4" }] })], reports: [report(1, A, "2026-12-08", {}, { work_ids: [id(51)] })], work: WORK });
    await open(`/student/lessons/${id(1001)}`);
    ok(`${band}: both: the report is drawn`, !!box.querySelector(`[data-lesson-report="${id(2001)}"]`) && text().includes("Well done 1."), text());
    ok("  title once, and it is the report's", count("Report 1") === 1 && count("Overview 1") === 0, text());
    ok("  homework once, and the lesson's own summary and homework are not said again", count("Report homework 1") === 1 && !/Overview (homework|summary)/.test(text()), text());
    ok("  the materials stay", count("Made-up book") === 1, text());
    ok("  a piece of work the report shows is not shown again; another one is", !text().includes("Work in the report") && count("Work outside the report") === 1, text());
    ok("  nothing empty, no error", notEmpty() && !box.querySelector('[role="alert"]'), text());
    await open(`/student/lessons/${id(2001)}`);
    ok("  the report's own address draws the same page", !!box.querySelector(`[data-lesson-report="${id(2001)}"]`) && count("Report 1") === 1 && text().includes("Made-up book"), text());
  }
  reset({ overviews: [overview(1, A, "2026-12-08")], reports: [{ ...report(1, A, "2026-12-08", { homework: [] }) }] });
  reset({ overviews: world.overviews, reports: world.reports.map((x) => ({ ...x, class_part: { lesson: { title: "Report 1" } } })) });
  await open(`/student/lessons/${id(1001)}`);
  ok("a report without a summary or homework: the lesson's stand in, once", count("Overview summary 1.") === 1 && count("Overview homework 1") === 1, text());
  reset({ reports: [report(1, A, "2026-12-08")] });
  await open(`/student/lessons/${id(2001)}`);
  ok("report only: it opens, nothing empty", count("Report 1") === 1 && count("Report homework 1") === 1 && notEmpty() && !box.querySelector('[role="alert"]'), text());
  reset({ overviews: [overview(1, A, "2026-12-08")] });
  await open(`/student/lessons/${id(1001)}`);
  ok("lesson only: title, summary and homework once, no word of a report", ["Overview 1", "Overview summary 1.", "Overview homework 1"].every((w) => count(w) === 1) && notEmpty() && !/class report|báo cáo/i.test(text()), text());
  await open(`/student/lessons/${id(777)}`);
  ok("an address that is neither: nothing of anybody is shown", !/Overview|Report 1/.test(text()) && text().length > 10, text());

  console.log("5. many lessons");
  const day = (n) => new Date(Date.UTC(2026, 11, 30) - n * 3 * 86400e3).toISOString().slice(0, 10);
  reset({ overviews: Array.from({ length: 130 }, (_, n) => overview(n + 1, A, day(n))), reports: Array.from({ length: 25 }, (_, n) => report(n + 1, A, day(n))) });
  const withReport = new Set(world.reports.map((x) => x.session_date));
  const dayOf = new Map(world.overviews.map((o) => [o.id, o.lesson_date]));
  const honest = (list) => list.every((x) => x.report === withReport.has(dayOf.get(x.id))) && new Set(list.map((x) => x.id)).size === list.length;
  await open("/student/lessons");
  let steps = 0, always = honest(rows()) && rows().length > 0, sizes = [rows().length];
  while (button("Show older lessons") && steps < 12) { steps++; await press(button("Show older lessons")); always &&= honest(rows()); sizes.push(rows().length); }
  ok("at every step no lesson is shown as being without its report, and none twice", always, sizes);
  ok("each press brings more, until all 130 are there", rows().length === 130 && sizes.every((n, i) => i === 0 || n > sizes[i - 1]), sizes);
  await open(`/student/lessons/${id(2025)}`);
  ok("the oldest report opens by its own address", !!box.querySelector(`[data-lesson-report="${id(2025)}"]`), text().slice(0, 300));

  console.log("6. a part that does not load");
  const both = { overviews: [overview(1, A, "2026-12-08")], reports: [report(1, A, "2026-12-08")] };
  reset({ ...both, failing: new Set(["get_lesson_reports_for_student"]) });
  await open("/student/lessons");
  ok("the reports fail: the lessons stay, with a line that says so", rows().length === 1 && text().includes("The class reports did not load") && rows()[0].text.includes("Overview 1"), text());
  await open(`/student/lessons/${id(1001)}`);
  ok("  a lesson's page stays too, and says so", text().includes("Overview summary 1.") && text().includes("did not load"), text());
  world.failing.clear();
  await press(button("Try again"));
  ok("  its Try again brings the report", !!box.querySelector("[data-lesson-report]") && !text().includes("did not load"), text());
  world.failing.add("get_lesson_reports_for_student");
  await open("/student/lessons");
  world.failing.clear();
  await press(button("Try again"));
  ok("  the list's Try again brings them", rows().length === 1 && rows()[0].report && !text().includes("did not load"), text());
  reset({ ...both, failing: new Set(["lesson_overviews"]) });
  await open("/student/lessons");
  ok("the lessons fail: the reports stay, with a line that says so", rows().length === 1 && rows()[0].report && text().includes("Some lessons did not load"), text());
  world.failing.add("get_lesson_reports_for_student");
  await open("/student/lessons");
  ok("both fail: the error page, no list, no 'no lessons yet'", rows().length === 0 && !!box.querySelector("[data-hec-page-retry]") && !/No lessons yet/i.test(text()), text());
  world.failing.clear();
  await press(box.querySelector("[data-hec-page-retry]"));
  ok("  its Try again brings the list", rows().length === 1 && rows()[0].report, text());
  reset({ overviews: [], reports: [], failing: new Set(["get_lesson_reports_for_student"]) });
  await open("/student/lessons");
  ok("nothing in one and the other failed: an error, never 'no lessons yet'", !!box.querySelector("[data-hec-page-retry]"), text());
  reset();
  await open("/student/lessons");
  ok("truly nothing: the empty page, no error", rows().length === 0 && !box.querySelector('[role="alert"]') && text().length > 20, text());

  console.log("7. the old Reports address");
  reset(both);
  await open("/student/lesson-reports");
  ok("a student lands on the lessons", where === "/student/lessons" && rows().length === 1, where);
  await open(`/student/lesson-reports?student=${ME.id}`);
  ok("  with their own id too", where === "/student/lessons", where);
  await open(`/student/lesson-reports?student=${SIBLING}`);
  ok("a brother's or sister's stays", where === `/student/lesson-reports?student=${SIBLING}` && world.calls.some(([n, a]) => n === "get_lesson_reports_for_student" && a.p_student === SIBLING), where);
  reset({ ...both, chosen: SIBLING });
  await open("/student/lessons");
  ok("with a brother or sister chosen, the lessons page links to their reports", button("Class reports of the student")?.getAttribute("href") === `/student/lesson-reports?student=${SIBLING}`);
  for (const role of ["family", "teacher", "admin"]) {
    reset({ ...both, role });
    await open(`/student/lesson-reports?student=${ME.id}`);
    ok(`${role}: stays on Reports`, where.startsWith("/student/lesson-reports"), where);
  }

  console.log("8. the menu");
  const { STUDENT_NAV, STUDENT_RAIL } = P.Nav;
  const own = STUDENT_NAV.filter((e) => /lesson/.test(e.path));
  ok("one entry for lessons and reports, none for class reports", own.length === 1 && own[0].path === "/student/lessons" && !STUDENT_NAV.some((e) => e.id === "class-reports")
    && !JSON.stringify(STUDENT_RAIL).includes("class-reports"), own);
  ok("its name says both, in both languages", P.studentCopy[own[0].copy].en === "Lessons and reports" && P.studentCopy[own[0].copy].vi === "Buổi học và báo cáo");
  ok("the phone's bar has the short name", P.studentCopy[own[0].barCopy].en === "Lessons");
  ok("every id the side menu names is still a page", STUDENT_RAIL.flatMap((g) => g.ids ?? []).every((x) => STUDENT_NAV.some((e) => e.id === x)), STUDENT_RAIL);
} finally {
  await React.act(async () => root.unmount());
  dom.window.close();
  rmSync(directory, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
