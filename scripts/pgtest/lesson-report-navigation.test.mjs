// Run with node scripts/pgtest/lesson-report-navigation.test.mjs.
// Mount the production pages in a router. Reads return synthetic records; writes, printing and audio are unused.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const dom = new JSDOM('<main id="app"></main>', { url: "http://localhost" });
// DocumentFragment: a full draft (C4 LI's "ready" lesson) draws the objectives' Select, whose content needs it.
for (const name of ["window", "document", "localStorage", "HTMLElement", "HTMLInputElement", "Node", "getComputedStyle", "DocumentFragment"]) {
  globalThis[name] = dom.window[name];
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement: h } = require("react");
const { createRoot } = require("react-dom/client");
const { RouterProvider, createMemoryRouter } = require("react-router-dom");

const fixtures = {
  "@/hooks/useLessonReport": `
    // "ready": a draft with nothing left to fix (C4 LI, R7 Minor 3), so only the class list decides "Ready to approve".
    const READY = {
      lesson: {title: "ready", summary: "We named sea animals."},
      objectives: [{text: "Name six sea animals", met: "yes"}, {text: "Use can / can't", met: "partly"}],
      students: [{student_id: "kid-1", attendance: "Present", points: 3, name_moments: []}],
      quiz: {title: "Quiz", questions: [{kind: "choice", prompt: "A dolphin can ___", options: ["swim", "fly"], answer: "swim"}]},
    };
    export const useLessonDraft = id => ({data: id === "undrafted" ? null : {
      status: "ready", session_id: id, run: 1, body: id === "ready" ? READY : {lesson: {title: id}}
    }});
    export const useLessonReportTeacherCan = () => ({data: true});
    export const useLessonPhotos = () => ({data: []});
    export const useApprovedReport = () => ({data: null});
    export const useLessonInfo = () => ({data: null});
    // The class list's read as the test sets it (globalThis.__records): failed, loading, or (default) read.
    export const useLessonRecords = () => globalThis.__records ?? ({data: {names: {}}});
    export const useApproveReport = () => ({});
    export const useBuildDraft = () => ({});
    // C8 LI (R11 Major 1): the check before Approve, the approver's name and the workspace's re-read. Unused here.
    export const useReadApprovalNow = () => async () => null;
    export const useReadApproverName = () => async () => null;
    export const useReadWorkspaceAgain = () => () => {};
    // Each child's own part (11 Dec 2026): "Write the children's parts again" and what the recording learnt since. Unused here.
    export const useWriteChildParts = () => ({});
    export const useChildPartsFreshness = () => ({data: null});
  `,
  // C8 LI: the page knows who is signed in (to say "you approved it on another page or device").
  "@/hooks/useAuth": "export const useAuth = () => ({user: {id: 'teacher-1'}});",
  "@/hooks/useLessonMonitor": `
    const row = (id, session_id) => ({
      id, session_id, session_date: "2026-11-20", first_opened_at: null,
      reading_minutes: null, used_something: null, body: {}
    });
    const rows = [row("clip-a", "first"), row("clip-b", null)];
    export const useMyReports = () => ({data: rows});
    export const useReport = id => ({data: rows.find(r => r.id === id)});
    export const useMyPilotClasses = () => ({data: []});
    export const useRoomChunks = useMyPilotClasses, useLessonRoster = useMyPilotClasses, useVoiceGroups = useMyPilotClasses;
    export const useRecordingAudioGone = () => ({data: true});
    export const useFeedback = () => ({}), useDeleteReport = useFeedback, useSetTargets = useFeedback, useStopPilot = useFeedback;
    export const useNameVoiceGroup = useFeedback, useMyLessons = useMyPilotClasses;
    export const downloadChunk = () => { throw Error("unexpected audio download"); };
  `,
  // C4 LI (R7 Major 1): the lesson monitor's page reads the report window as the workspace does.
  // The teacher's taps on each child (lesson_child_taps): none here; lesson-workspace.test.mjs tests them.
  "@/hooks/useLessonChildTaps": "const taps = {data: {}, isSuccess: true}, save = {mutate() {}, isPending: false}; export const useLessonChildTaps = () => ({taps, save});",
  "@/hooks/useLessonWorkspace": "export const useMonitorReportDays = () => ({data: 14});",
  "@/components/Layout": "export default ({children}) => children",
  "@/components/lessonReports/ClassReportDownload": "export const useClassReportDownload = () => ({}); export const ReportStage = () => null; export const DownloadFailed = () => null; export const downloadBusyLabel = () => '';",
  "@/components/lessonReports/LessonPhotoCapture": "export default () => null",
  "@/components/lessonReports/LessonPlanPicker": "export default () => null",
  // Reads the teacher's word on the last quiz itself (20261210230000_quiz_level.sql); not this test's subject.
  "@/components/lessonReports/QuizLevelPanel": "export default () => null",
  // Admin only: how many of the class's families can read the report (UX audit, 12 Dec 2026); not this test's subject.
  "@/components/lessonReports/FamilyReach": "export const FamilyReach = () => null;",
  "@/components/lessonWorkspace/LessonWorkspace": `
    import { useLocation } from "react-router-dom";
    export const LessonLifecycleChip = () => null;
    export const LessonWorkspace = ({report}) => useLocation().search.includes("recording") ? "Recording" : report;
  `,
};

const output = mkdtempSync(join(tmpdir(), "aurelia-report-navigation-"));
const bundle = join(output, "pages.cjs");
const root = createRoot(document.getElementById("app"));
try {
  await build({
    absWorkingDir: repo, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: bundle,
    stdin: { resolveDir: repo, contents: `
      export {default as Editor} from "./src/pages/TeacherLessonReportReview";
      export {default as Monitor} from "./src/pages/TeacherLessonReports";
    ` },
    plugins: [{ name: "report-fixtures", setup(builder) {
      builder.onResolve({ filter: /^@\// }, ({path}) => path in fixtures ? { path, namespace: "fixture" } : undefined);
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({path}) => ({ contents: fixtures[path], resolveDir: repo }));
      builder.onResolve({ filter: /^(?:[^.@/]|@[^/])/ }, ({path}) => ({ path: require.resolve(path), external: true }));
    } }],
  });
  const { Editor, Monitor } = require(bundle);
  const router = createMemoryRouter([
    {path: "/teacher/lesson-report/:sessionId", element: h(Editor)},
    {path: "/teacher/lesson-reports", element: h(Monitor)},
  ], { initialEntries: ["/teacher/lesson-report/first"] });
  await act(() => root.render(h(RouterProvider, {router})));
  const field = label => document.querySelector(`input[aria-label="${label}"]`);
  const setValue = async (label, value) => {
    const input = field(label);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    await act(() => input.dispatchEvent(new dom.window.Event("input", {bubbles: true})));
  };
  const go = url => act(() => router.navigate(url));
  assert.equal(field("Title").value, "first");
  await setValue("Title", "Edited first lesson");
  await setValue("Points", "17");
  await go("/teacher/lesson-report/first?view=recording");
  assert.equal(field("Title"), null);
  await go("/teacher/lesson-report/first?view=report");
  assert.equal(field("Title").value, "Edited first lesson");
  assert.equal(field("Points").value, "17");
  console.log("PASS Same-lesson tab navigation keeps the edited draft and review options");

  await go("/teacher/lesson-report/second");
  assert.equal(field("Title").value, "second");
  assert.equal(field("Points").value, "10");
  await go("/teacher/lesson-report/undrafted");
  assert.equal(field("Title"), null);
  assert.match(document.body.textContent, /No draft yet/);
  console.log("PASS A new lesson with the same run number, or no draft, starts with its own state");

  // C4 LI (R7 Minors 3 and 12): rendered, not read from the source. A draft with nothing to fix is "Ready to approve"
  // ONLY with the class list in hand; a failed read says so with a retry, a read under way says it is loading.
  const approveButtons = () => [...document.querySelectorAll("button")].filter(b => /Approve and share with families/.test(b.textContent));
  let refetched = 0;
  globalThis.__records = {isError: true, error: new Error("permission denied for table enrollments"), isFetching: false, refetch: () => { refetched++; }};
  await go("/teacher/lesson-report/ready");
  assert.doesNotMatch(document.body.textContent, /Ready to approve/);
  assert.match(document.body.textContent, /The class list could not be loaded/);
  assert.ok(approveButtons().length >= 1 && approveButtons().every(b => b.disabled));
  await act(() => [...document.querySelectorAll("button")].find(b => b.textContent === "Load the class list again").click());
  assert.equal(refetched, 1);
  globalThis.__records = {isPending: true, isFetching: true};
  await go("/teacher/lesson-report/ready?view=report");
  assert.doesNotMatch(document.body.textContent, /Ready to approve|could not be loaded/);
  assert.match(document.body.textContent, /Loading the class list/);
  assert.ok(approveButtons().every(b => b.disabled));
  globalThis.__records = undefined;
  await go("/teacher/lesson-report/ready");
  assert.match(document.body.textContent, /Ready to approve/);
  assert.ok(approveButtons().length >= 1 && approveButtons().every(b => !b.disabled));
  console.log("PASS Ready to approve only with the class list; a failed read says so and retries");

  await go("/teacher/lesson-reports");
  // C4 LI (R7 Major 1): the privacy line is the owner's facts, with the report window as read (14 here), never 30.
  assert.match(document.body.textContent, /only you can open these reports: not the office, not parents, not children\. Reports are deleted 14 days after the lesson\./);
  assert.match(document.body.textContent, /cloud server \(an Oracle virtual machine\)/);
  assert.match(document.body.textContent, /due for deletion 3 hours after its report is saved/);
  assert.doesNotMatch(document.body.textContent, /laptop|overnight|30 days/);
  const rows = [...document.querySelectorAll('ul[aria-label="Your lesson reports"] > li')];
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector("a").getAttribute("href"), "/teacher/lesson-report/first?view=recording");
  assert.equal(rows[1].querySelector("a"), null);
  await act(() => rows[1].querySelector("button").click());
  assert.ok(document.querySelector('section[aria-label="Your feedback"]'));
  assert.ok(document.querySelector('section[aria-label="Transcript"]'));
  await act(() => [...document.querySelectorAll("button")].find(b => b.textContent === "All monitor reports").click());
  await act(() => document.querySelector('a[href*="view=recording"]').click());
  assert.equal(router.state.location.pathname, "/teacher/lesson-report/first");
  assert.equal(router.state.location.search, "?view=recording");
  console.log("PASS Linked and unattached monitor recordings open their intended views");
  console.log("4 passed, 0 failed");
} finally {
  await act(() => root.unmount());
  rmSync(output, {recursive: true, force: true});
  dom.window.close();
}
