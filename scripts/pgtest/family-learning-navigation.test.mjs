// Run with node scripts/pgtest/family-learning-navigation.test.mjs.
// Real report, switcher, assignments route, router, shell roster and query cache.
// The dropdown and homework body expose the production callbacks without portals or file uploads.
import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const require = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dom = new JSDOM('<div id="root"></div>', { url: "https://fixture.test" });
for (const name of ["window", "document", "localStorage", "HTMLElement", "MutationObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) {
  globalThis[name] = dom.window[name];
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const { createRoot } = require("react-dom/client");
const { createMemoryRouter, RouterProvider } = require("react-router-dom");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const el = React.createElement;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [anna, minh] = [{ id: id(1), full_name: "Anna" }, { id: id(2), full_name: "Minh" }];
const quiz = new Map([[anna.id, id(3)], [minh.id, id(4)]]);
const reportReads = [];
const homeworkReads = [];
let failHomework = true;
globalThis.familyNavigationFixture = {
  auth: { user: { id: "parent" }, role: "family" },
  client: {
    from(table) {
      assert.ok(["families", "students"].includes(table), table);
      return {
        select() { return this; }, eq() { return this; },
        async maybeSingle() { return { data: { id: "family" } }; },
        async order() { return { data: [anna, minh] }; },
      };
    },
    async rpc(name, args) {
      if (name === "get_lesson_reports_for_student") {
        const child = args.p_student;
        reportReads.push(child);
        return { data: [{ report_id: id(10), session_id: id(11), session_date: "2026-11-28",
          class_part: { lesson: { title: "Lesson " + child } }, review_homework_id: quiz.get(child) }] };
      }
      assert.equal(name, "get_student_homeworks");
      const child = args.p_student_id;
      homeworkReads.push(child);
      if (failHomework) return { error: { message: "Temporary outage" } };
      return { data: { homeworks: [{ id: quiz.get(child), title: "Quiz " + child }], submissions: [] } };
    },
  },
};

const replacements = new Map(Object.entries({
  "@/integrations/supabase/client": "export const supabase = globalThis.familyNavigationFixture.client;",
  "@/hooks/useAuth": "export const useAuth = () => globalThis.familyNavigationFixture.auth;",
  "@/hooks/useAgeBand": "export const useAgeBand = () => ({viBeneath: true});",
  "@/hooks/useLoginChallenge": "export const useLoginChallenge = () => ({recordHomeworkVisit: () => { throw Error('Parent check-in'); }});",
  "@/components/Layout": "export default function Layout({children}) { return children; }",
  "@/components/ui/dropdown-menu": `
    export const DropdownMenu = ({children}) => <div>{children}</div>;
    export const DropdownMenuContent = DropdownMenu, DropdownMenuTrigger = DropdownMenu, DropdownMenuLabel = DropdownMenu;
    export const DropdownMenuItem = ({children, onClick}) => <button role="menuitem" onClick={onClick}>{children}</button>;`,
  "@/components/aurelia": `
    export const Page = ({children}) => <main>{children}</main>, Surface = Page, StatusBadge = Page;
    export const PageHeader = ({title}) => <h1>{title}</h1>, SkeletonRows = () => <span>Loading</span>;
    export const EmptyState = ({title}) => <p>{title}</p>, ErrorState = ({onRetry}) => <button onClick={onRetry}>Retry</button>;
    export const UnderlineTabs = ({children}) => <div>{children}</div>, UnderlineTabsContent = ({children}) => <div>{children}</div>;`,
  // The speaking journey and leaderboard sections under the reports have their own suites.
  "@/components/speakingJourney/MySpeakingJourney": "export function MySpeakingJourney() { return null; }",
  "@/components/parent/ReportLeaderboards": "export function StudentReportLeaderboards() { return null; }",
  "@/components/student/homework/HomeworkView": `
    export function HomeworkView({studentId, isError, refetch, selectedHomework, onSelectHomework, assignments}) {
      return <section data-homework-child={studentId}>{isError && <button onClick={refetch}>Retry homework</button>}
        {assignments[0] && <button onClick={() => onSelectHomework(assignments[0])}>Open first homework</button>}
        {selectedHomework && <><output>{selectedHomework.title}</output>
          <button onClick={() => onSelectHomework(null)}>Close homework</button></>}</section>;
    }`,
}));
const bundle = await build({
  absWorkingDir: repo, stdin: { contents: `
    export {default as Reports} from "@/pages/StudentLessonReports";
    export {default as Homework} from "@/pages/StudentAssignments";
    export {default as Switcher} from "@/components/ProfileSwitcher";
    export {StudentProfileProvider} from "@/contexts/StudentProfileContext";`, resolveDir: repo },
  jsx: "automatic", packages: "external", bundle: true, write: false, format: "cjs", platform: "node",
  define: { "import.meta.env": "{}" }, logLevel: "silent",
  plugins: [{ name: "family-fixtures", setup(builder) {
    builder.onResolve({ filter: /^@\// }, ({path, resolveDir}) => replacements.has(path)
      ? { path, namespace: "fixture" }
      : builder.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: "import-statement" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({path}) => ({ contents: replacements.get(path), loader: "jsx", resolveDir: repo }));
  } }],
});

const directory = mkdtempSync(join(repo, "node_modules", ".family-nav-"));
const modulePath = join(directory, "routes.cjs");
writeFileSync(modulePath, bundle.outputFiles[0].contents);
const { Reports, Homework, Switcher, StudentProfileProvider } = require(modulePath);
const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
const view = (Page) => el(React.Fragment, null, el(Switcher), el(Page));
const router = createMemoryRouter([
  { path: "/student/lesson-reports", element: view(Reports) },
  { path: "/student/assignments", element: view(Homework) },
], { initialEntries: [`/student/lesson-reports?student=${anna.id}&from=portrait`] });
const root = createRoot(document.getElementById("root"));
const selected = () => localStorage.getItem("selected_student_id");
const find = (selector, text) => [...document.querySelectorAll(selector)].find((node) => node.textContent.includes(text));
async function until(test, message) {
  for (let i = 0; i < 100; i++) {
    if (test()) return;
    await React.act(() => new Promise((done) => setTimeout(done, 10)));
  }
  assert.fail(message + " — " + document.body.textContent);
}
const click = async (node) => { assert.ok(node); await React.act(async () => node.click()); };

try {
  localStorage.setItem("selected_student_id", minh.id);
  await React.act(async () => root.render(el(QueryClientProvider, {client}, el(StudentProfileProvider, null, el(RouterProvider, {router})))));
  await until(() => find("a", "Review quiz"), "The named sibling’s approved report should open");
  assert.equal(selected(), anna.id);
  assert.deepEqual(reportReads, [anna.id]);
  // C2 FAM: on a family's reports page the switch is the page's own sibling links (the header menu steps aside there),
  // and the pressed link keeps keyboard focus through the switch.
  const minhLink = find("a", "Minh");
  minhLink?.focus();
  await click(minhLink);
  await until(() => find("a", "Review quiz")?.getAttribute("href")?.includes(quiz.get(minh.id)), "The sibling’s report and quiz should switch together");
  assert.equal(document.activeElement, minhLink, "the pressed sibling link keeps focus");
  assert.equal(selected(), minh.id);
  assert.equal(new URLSearchParams(router.state.location.search).get("student"), minh.id);
  assert.equal(new URLSearchParams(router.state.location.search).get("from"), "portrait");
  await click(find("a", "Review quiz"));
  await until(() => find("button", "Retry homework"), "A failed homework read should allow retry");
  assert.deepEqual(homeworkReads, [minh.id]);
  assert.equal(new URLSearchParams(router.state.location.search).get("homework"), quiz.get(minh.id));
  failHomework = false;
  await click(find("button", "Retry homework"));
  await until(() => document.querySelector("output")?.textContent === "Quiz " + minh.id, "Retry must open the original quiz");
  // C1 STU-HW: the open homework IS the URL. The param stays while it is open (a reload reopens it)...
  const wanted = () => new URLSearchParams(router.state.location.search).get("homework");
  const shown = () => document.querySelector("output")?.textContent ?? null;
  assert.equal(wanted(), quiz.get(minh.id));
  // ...and closing removes it. It came in by a link, so the entry is replaced (Back still leads to the report).
  await click(find("button", "Close homework"));
  await until(() => shown() === null, "Closing must close the homework");
  assert.equal(router.state.location.pathname, "/student/assignments");
  assert.equal(router.state.location.search, "");
  assert.equal(router.state.historyAction, "REPLACE");
  // Opened from the list it is pushed, so closing goes Back to the list itself.
  await click(find("button", "Open first homework"));
  await until(() => shown() === "Quiz " + minh.id, "Opening from the list must show it");
  assert.equal(wanted(), quiz.get(minh.id));
  assert.equal(router.state.historyAction, "PUSH");
  await click(find("button", "Close homework"));
  await until(() => shown() === null && wanted() === null, "Closing must go back to the list");
  assert.equal(router.state.historyAction, "POP");
  assert.equal(router.state.location.search, "");
  // A link with the param (as after a reload) opens that same homework again, read from the live list.
  await React.act(async () => router.navigate(`/student/assignments?homework=${quiz.get(minh.id)}`));
  await until(() => shown() === "Quiz " + minh.id, "The link must reopen the same homework");
  // A sibling switch closes it: the other child's list never shows it, and the param goes with it.
  await click(find('[role="menuitem"]', "Anna"));
  await until(() => document.querySelector("[data-homework-child]")?.dataset.homeworkChild === anna.id, "Homework should follow the sibling switch");
  await until(() => wanted() === null, "The switch must drop the other child's homework from the URL");
  assert.equal(document.querySelector("output"), null);

  await React.act(async () => router.navigate("/student/lesson-reports?student=" + id(99)));
  await until(() => document.body.textContent.includes("cannot show"), "An unknown child link should be explained");
  assert.equal(selected(), anna.id);
  assert.ok(!reportReads.includes(id(99)));
  console.log("PASS named report, sibling switch, review quiz, retry, the open homework kept in the URL (close, Back, reopen), child-scoped dialog and unavailable child link");
} finally {
  await React.act(async () => root.unmount());
  client.clear();
  router.dispose();
  dom.window.close();
  unlinkSync(modulePath);
  rmdirSync(directory);
}
