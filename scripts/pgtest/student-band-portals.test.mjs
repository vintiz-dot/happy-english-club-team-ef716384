// Run with node scripts/pgtest/student-band-portals.test.mjs.
//
// R9-STUDENT W1 (C6 STU): the young scale must reach what a child's pages PORTAL. The homework sheet (a phone), the
// homework dialog (a larger screen) and the hand-in moment are rendered into <body>, outside the band's wrapper, so
// before C6 the CSS `[data-hec-theme="ivory"] [data-hec-scale="young"]` (index.css: 56 px targets, 18 px body, bold
// headings) never matched inside them: a Grade 1-3 child got the teen's sheet. BandScope now puts the band's two
// attributes on <body> too. This suite renders the REAL AgeBandProvider, the real shadcn Sheet and Dialog (Radix
// portals) and the real HandInMoment in jsdom, and checks the portalled content is matched by the young scale's own
// selector for a young child, not for a teenager, not off the child's own pages, and that nothing is left on <body>
// once the shell is gone. Made-up ids only; no database.
//
// R10-STUDENT X1 (C7 STU): the grade and level moments (RewardMoment) were an inline z-50 layer, drawn UNDER the
// assistant's bubble (z-50 too, later in the page), which sat bright and tappable on the young grade moment's only
// button. The moment is now portalled to <body> at z-[110] (still at the young scale: <body> carries the band), it
// marks <body> while it is up (data-hec-moment, src/lib/momentOnBody.ts), and the real AssistantLauncher steps out
// until the mark goes. The hand-in moment marks <body> too. X2: the grade moment's date is a line of its own with its
// Vietnamese, and the teacher's words are headed as the sheet heads them.
//
// R11-STUDENT (C8 STU): Y1 the grade moment never grows past the screen: the layer is capped at 100dvh and padded clear
// of the safe areas, the card is a column capped at it, its words scroll and Close sits in a foot that does not; a long
// comment starts folded with "Read all"; Pip is 88 px on a short screen. Y2 the camera box says the camera is off (not
// "practise and record again") when the camera is blocked. Y3 the task read aloud stops when the sheet closes, when
// "Next homework" opens another, and when a recorder that spoke goes. Y4 the young sheet's header badge and dates carry
// their Vietnamese. And the homework sheet is the SAME sheet when the list read fails after a hand-in (it was rebuilt,
// and showed an empty form instead of "handed in": R11 section 7, readback-fail-390).
//
// R12-STUDENT (C9 STU): Z1 in the young and early bands a long comment folds at three lines (four for the teen), and
// while folded Pip is 88 px beside the medallion (drawn once); words that scroll keep Pip small; "Read all" scrolls the
// comment's box to the top of the words and "Show less" back to the top; while more words lie below, a fade over their
// foot and the strong hairline, the fade gone at the end; the words a named region. Z8 "See it" joins the words on a
// short screen or with a tall foot, Close alone in the foot; its Vietnamese balanced. Z2 the sheet's header says
// "Handed in" while the hand-in is read back. Z3 the camera box grows to its words. Z4 the no-recorder box's mark and
// words. Z5 a camera that failed on the device is not the primary (sheet foot and the recorder's own buttons). Z6 a
// teacher's file says "Opening…" and its failure in place, with Try again, and opens no pop-up. Z7 no toast over the sheet.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const require = createRequire(import.meta.url);
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: "https://fixture.test/student/assignments",
  pretendToBeVisual: true,
});
for (const name of [
  "window", "document", "navigator", "localStorage", "HTMLElement", "Element", "Node", "NodeFilter", "Text",
  "DocumentFragment", "ShadowRoot", "SVGElement", "HTMLInputElement", "HTMLButtonElement",
  "MutationObserver", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame",
  "Event", "CustomEvent", "KeyboardEvent", "MouseEvent", "FocusEvent", "PointerEvent",
]) {
  if (dom.window[name] !== undefined) {
    Object.defineProperty(globalThis, name, { value: dom.window[name], configurable: true, writable: true });
  }
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// The default motion level reads the machine: 4 cores or fewer means "calm" (fx/motion.ts). jsdom passes the
// host's real core count through, so on a 4-core machine (this container, GitHub's runners) the suite ran at
// "calm" and R12 Z1's smooth scroll failed. The suite asserts the full-motion device, so it says so.
Object.defineProperty(dom.window.navigator, "hardwareConcurrency", { value: 8, configurable: true });
// jsdom has no layout: the scroll calls the sheet and the recorder make are no-ops here
if (typeof dom.window.Element.prototype.scrollIntoView !== "function") dom.window.Element.prototype.scrollIntoView = function () {};
if (typeof dom.window.Element.prototype.scrollTo !== "function") dom.window.Element.prototype.scrollTo = function () {};
// the browser's voice (R11 Y3): counted, never heard
const voice = { spoken: [], cancels: 0 };
dom.window.speechSynthesis = { cancel() { voice.cancels += 1; }, speak(u) { voice.spoken.push(u.text); } };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const React = require("react");
const { createRoot } = require("react-dom/client");
const { MemoryRouter } = require("react-router-dom");
const { QueryClient, QueryClientProvider } = require("@tanstack/react-query");
const el = React.createElement;

// The children: one in Grade 2 (young scale) and one in Grade 9 (teen), by this school year (as ageBand.ts counts it).
const now = new Date();
const schoolYear = now.getMonth() + 1 >= 9 ? now.getFullYear() : now.getFullYear() - 1;
const YOUNG = { id: "kid-young", date_of_birth: `${schoolYear - 7}-03-01` };
const TEEN = { id: "kid-teen", date_of_birth: `${schoolYear - 14}-03-01` };
const EARLY = { id: "kid-early", date_of_birth: `${schoolYear - 6}-03-01` }; // Grade 1: the early band
globalThis.bandPortalFixture = { auth: { user: { id: "user-1" }, role: "student" }, studentId: YOUNG.id };

const replacements = new Map(Object.entries({
  "@/hooks/useAuth": "export const useAuth = () => globalThis.bandPortalFixture.auth;",
  "@/contexts/StudentProfileContext": "export const useStudentProfile = () => ({ studentId: globalThis.bandPortalFixture.studentId });",
  "@/hooks/useShellQueries": "export const shellStudentsKey = (userId) => ['shell', 'students', userId];",
  "@/lib/soundManager": "export const soundManager = { setRole() {}, play() {} };",
  // reads answer nothing (the homework sheet asks for its teacher's name for the PDF header)
  "@/integrations/supabase/client": `
    const chain = () => { const c = { select: () => c, eq: () => c, single: async () => ({ data: null, error: null }) }; return c; };
    export const supabase = { from: chain, rpc: (name, args) => globalThis.rpcAnswer?.(name, args) ?? Promise.resolve({ data: null, error: null }) };`,
  "@/components/fx/PipImage": "export const PipImage = ({ size }) => <span data-pip='' data-size={String(size)} />;",
  "@/components/fx/InkCheck": "export const InkCheck = () => <span data-ink-check='' />;",
  "@/components/fx/showSeal": "export const showSeal = () => {};",
  // the assistant's chat itself (it reads the server): only the launcher's bubble and panel are under test
  "./AssistantChat": "export const AssistantChat = () => <div data-assistant-chat='' />;",
  // R11 (C8 STU): the homework sheet on a phone, without its answer box, files, PDF or the server
  "@/hooks/use-mobile": "export const useIsMobile = () => true;",
  // (R13 A4: with globalThis.pdfStub it draws the words and the failure line the CHILD's caller gives it; the real
  // button's own code is read in the source checks at the end)
  "@/components/homework/HomeworkPdfDownload": `
    export const HomeworkPdfDownload = ({ child, variant }) => {
      if (!globalThis.pdfStub) return null;
      return (
        <>
          <button type="button" data-pdf-stub={variant} data-child={child ? "yes" : "no"}>{child?.label ?? "Homework sheet (PDF)"}</button>
          {child && globalThis.pdfFailed ? child.failure(() => { globalThis.pdfRetries = (globalThis.pdfRetries ?? 0) + 1; }) : null}
        </>
      );
    };`,
  "@/components/homework/RichText": "export const RichText = ({ html }) => <div data-rich=''>{String(html ?? '')}</div>;",
  // R12 Z6: a homework file's read is counted, and answers by globalThis.fileRead ("fail", "wait", else a blob)
  "@/lib/files": `
    export const files = {
      signedUrl: async () => null,
      download: async (bucket, path) => {
        globalThis.fileReads = [...(globalThis.fileReads ?? []), bucket + ":" + path];
        if (globalThis.fileRead === "wait") return new Promise(() => {});
        if (globalThis.fileRead === "fail") throw new Error("fixture: the file could not be read");
        return new Blob(["fixture"]);
      },
    };`,
  "@/lib/video/livePronunciation": "export const startLivePronunciation = async () => null;",
  // (R12 Z2: it tells the sheet the phase globalThis.answerPhase names, as the real one does once the server answered)
  "./HomeworkSubmission": `
    import { useEffect } from "react";
    export default function HomeworkSubmission({ onPhaseChange }) {
      useEffect(() => { if (globalThis.answerPhase) onPhaseChange?.(globalThis.answerPhase); }, []);
      return <p data-answer-box=''>The answer box</p>;
    }`,
  // the homework page's view (HomeworkView) with a sheet that counts how often it was built (the real sheet is
  // exported separately, by its relative path, for the cases above)
  "@/components/student/HomeworkDetailDialog": `
    import { useState } from "react";
    export default function HomeworkDetailDialog({ homework, listFailed }) {
      const [mount] = useState(() => (globalThis.sheetMounts = (globalThis.sheetMounts ?? 0) + 1));
      return <div data-sheet-stub='' data-mount={String(mount)} data-list-failed={String(!!listFailed)}>{homework.title}</div>;
    }`,
  "@/components/assignments/AssignmentCalendar": "export const AssignmentCalendar = () => null;",
  "@/components/student/HomeworkStreakCard": "export default function HomeworkStreakCard() { return null; }",
  "@/components/student/GradeCelebration": "export const GradeCelebration = () => null;",
  "@/components/shared/PagedListControls": "export const PagedListControls = () => null;",
  "@/components/student/familyAudience": "export const useChildAudience = () => ({ family: false, childName: null });",
  "@/components/student/homework/EarlyHomework": "export const EarlyHomework = () => null;",
  "@/components/student/home/FinishState": "export const FinishState = () => null;",
}));
const bundle = await build({
  absWorkingDir: repo,
  stdin: {
    contents: `
      export { AgeBandProvider } from "@/hooks/useAgeBand";
      export { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
      export { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
      export { HandInMoment } from "@/components/student/HandInMoment";
      export { GradeMoment } from "@/components/student/GradeMoment";
      export { AssistantLauncher } from "@/components/chat/AssistantLauncher";
      export { default as RealHomeworkDetailDialog } from "./src/components/student/HomeworkDetailDialog.tsx";
      export { HomeworkView } from "@/components/student/homework/HomeworkView";
      export { groupHomework } from "@/lib/studentHomework";
      export { VideoRecorder } from "@/components/video-homework/VideoRecorder";
      export * as momentLayout from "@/components/student/momentLayout";
      export { LevelGate } from "@/components/student/home/LevelGate";
      export { FileOpenFailed } from "@/components/student/homework/FileOpen";
      export { PageError } from "@/components/student/looking/PageError";`,
    resolveDir: repo,
  },
  jsx: "automatic", packages: "external", bundle: true, write: false, format: "cjs", platform: "node",
  define: { "import.meta.env": "{}" }, logLevel: "silent",
  plugins: [{ name: "band-portal-fixtures", setup(builder) {
    builder.onResolve({ filter: /^@\// }, ({ path, resolveDir }) => replacements.has(path)
      ? { path, namespace: "fixture" }
      : builder.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: "import-statement" }));
    builder.onResolve({ filter: /^\.\/(AssistantChat|HomeworkSubmission)$/ }, ({ path }) => ({ path, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: replacements.get(path), loader: "jsx", resolveDir: repo }));
  } }],
});

const directory = mkdtempSync(join(repo, "node_modules", ".band-portals-"));
const modulePath = join(directory, "band-portals.cjs");
writeFileSync(modulePath, bundle.outputFiles[0].contents);
const {
  AgeBandProvider, Dialog, DialogContent, DialogTitle, DialogDescription, Sheet, SheetContent, SheetTitle, SheetDescription, HandInMoment,
  GradeMoment, AssistantLauncher, RealHomeworkDetailDialog, HomeworkView, groupHomework, VideoRecorder, momentLayout, LevelGate,
  FileOpenFailed, PageError,
} = require(modulePath);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

// The young scale's own selectors: index.css (custom properties) and the Tailwind `young:` / `[[data-hec-scale=young]_&]` variants.
const YOUNG_SCALE = '[data-hec-theme="ivory"] [data-hec-scale="young"] *';
const bandOf = (node) => node?.closest("[data-hec-band]")?.getAttribute("data-hec-band") ?? null;
const body = document.body;
document.documentElement.setAttribute("data-hec-theme", "ivory"); // IvoryScope does this on every migrated route

const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
client.setQueryData(["shell", "students", "user-1"], { students: [YOUNG, TEEN, EARLY] });

const rootEl = document.getElementById("root");
const root = createRoot(rootEl);
/** The student shell's band (AgeBandProvider, as Layout mounts it) with the page and what it portals. */
const tree = (path, overlay) =>
  el(QueryClientProvider, { client },
    el(MemoryRouter, { initialEntries: [path], key: path },
      el(AgeBandProvider, null,
        el("main", { id: "page" }, "The homework list"),
        overlay === "sheet"
          ? el(Sheet, { open: true },
              el(SheetContent, { side: "bottom", "data-testid": "overlay" },
                el(SheetTitle, null, "Say hello to your class (video)"),
                el(SheetDescription, null, "Due Friday"),
                el("button", { type: "button" }, "Back to my homework")))
          : el(Dialog, { open: true },
              el(DialogContent, { "data-testid": "overlay" },
                el(DialogTitle, null, "Say hello to your class (video)"),
                el(DialogDescription, null, "Due Friday"))),
        el(HandInMoment, { show: true }))));
const overlay = () => document.querySelector('[data-testid="overlay"]');
const moment = () => document.querySelector('[data-hec-moment="hand-in"]');

try {
  console.log("a Grade 2 child on their homework (the phone's sheet and the hand-in moment)");
  await React.act(async () => root.render(tree("/student/assignments", "sheet")));
  const sheet = overlay();
  ok("the sheet is open", !!sheet);
  ok("it is portalled outside the page's root (to <body>)", !!sheet && !rootEl.contains(sheet) && body.contains(sheet));
  ok("the young scale's selector matches inside the sheet", !!sheet && sheet.matches(YOUNG_SCALE));
  ok("and so the band's Tailwind variants (data-hec-band young)", bandOf(sheet) === "young");
  ok("the page itself keeps its own wrapper's band", document.getElementById("page").parentElement.getAttribute("data-hec-scale") === "young");
  const card = moment();
  ok("the hand-in moment (Pip's card) is up, outside the root", !!card && !rootEl.contains(card));
  ok("and is drawn at the young scale too", !!card && card.matches(YOUNG_SCALE));

  console.log("the same login switched to a teenager");
  globalThis.bandPortalFixture.studentId = TEEN.id;
  await React.act(async () => root.render(tree("/student/assignments", "sheet")));
  ok("the portal container now says teen", body.getAttribute("data-hec-band") === "teen");
  ok("and carries no young scale", !body.hasAttribute("data-hec-scale"));
  ok("so the sheet is no longer matched by the young scale", !!overlay() && !overlay().matches(YOUNG_SCALE));
  ok("the sheet follows the teen band", bandOf(overlay()) === "teen");

  console.log("a Grade 2 child on a larger screen (the dialog)");
  globalThis.bandPortalFixture.studentId = YOUNG.id;
  await React.act(async () => root.render(tree("/student/assignments", "dialog")));
  ok("the dialog is portalled too", !!overlay() && !rootEl.contains(overlay()));
  ok("and is drawn at the young scale", !!overlay() && overlay().matches(YOUNG_SCALE));

  console.log("off the child's own pages (a parent's screen): adult presentation");
  await React.act(async () => root.render(tree("/family/dashboard", "dialog")));
  ok("<body> carries no band", !body.hasAttribute("data-hec-band") && !body.hasAttribute("data-hec-scale"));
  ok("so a dialog there is never at the young scale", !!overlay() && !overlay().matches(YOUNG_SCALE) && bandOf(overlay()) === null);

  console.log("back on the child's page, then the shell goes (sign out, a staff page)");
  await React.act(async () => root.render(tree("/student/assignments", "sheet")));
  ok("the band comes back on <body>", body.getAttribute("data-hec-scale") === "young");
  await React.act(async () => root.render(el("p", null, "Signed out")));
  ok("nothing is left on <body> once the band's scope is gone", !body.hasAttribute("data-hec-band") && !body.hasAttribute("data-hec-scale"));

  // ---- R10 X1, X2 (C7 STU): the moments above the assistant's bubble --------------------------------------------
  /** The child's page with the shell's assistant (after the page, as Layout renders it) and, when asked, a moment. */
  const shell = (moment) =>
    el(QueryClientProvider, { client },
      el(MemoryRouter, { initialEntries: ["/student/assignments"] },
        el(AgeBandProvider, null,
          el("main", { id: "page" }, "The homework list"),
          moment,
          el(AssistantLauncher))));
  const grade = el(GradeMoment, {
    grade: "A", title: "Unit 6 speaking card", className: "Starters Stars (Mon/Wed)",
    feedback: "A clear voice and a full sentence for every picture.", gradedAt: "2026-12-01T10:00:00Z", more: 0, onClose() {},
  });
  const bubble = () => document.querySelector('button[aria-label="Open the AI assistant"]');
  const momentLayer = () => document.querySelector('[role="dialog"][aria-modal="true"]');
  const settle = () => React.act(async () => { await new Promise((r) => setTimeout(r, 0)); });

  console.log("R10 X1: a Grade 2 child's grade moment and the assistant's bubble");
  globalThis.bandPortalFixture.studentId = YOUNG.id;
  await React.act(async () => root.render(shell(null)));
  await settle();
  ok("with no moment up the bubble is there and shown", !!bubble() && !bubble().classList.contains("hidden") && !body.hasAttribute("data-hec-moment"));
  await React.act(async () => root.render(shell(grade)));
  await settle();
  const layer = momentLayer();
  ok("the grade moment is up", !!layer && /Your teacher marked your homework/.test(layer.textContent ?? ""));
  ok("it is portalled to <body>, outside the page's root", !!layer && !rootEl.contains(layer) && layer.parentElement === body);
  ok("it is drawn at z-[110], above the shell's floating controls (z-50), not at z-50",
    !!layer && layer.className.split(/\s+/).includes("z-[110]") && !layer.className.split(/\s+/).includes("z-50"));
  ok("and still at the young scale (<body> carries the band)", !!layer && layer.matches(YOUNG_SCALE));
  ok("<body> says a moment is open", body.getAttribute("data-hec-moment") === "open");
  ok("the assistant's bubble has stepped out (hidden, not tappable over Close)", !!bubble() && bubble().classList.contains("hidden"));
  ok("Close / Đóng has the focus, inside the moment", !!layer && layer.contains(document.activeElement) && /Close/.test(document.activeElement?.textContent ?? ""));

  console.log("R10 X2: the grade moment says the graded result as the sheet does");
  const lines = Array.from(layer?.querySelectorAll("p") ?? []).map((p) => p.textContent ?? "");
  ok("the title and the class are one line, the separator kept with the title (a no-break space before it)",
    lines.some((t) => t.includes("\u201cUnit 6 speaking card\u201d\u00a0\u00b7 Starters Stars (Mon/Wed)")) && !lines.some((t) => /Graded/.test(t) && /Starters/.test(t)));
  // R14 B6 (C11 STU): in the list card's form, "Graded Tue 1 Dec" (the year only when it is not this year), not "1 Dec"
  const gradedEn = new Date().getFullYear() === 2026 ? "Graded Tue 1 Dec" : "Graded 1 Dec 2026";
  const gradedVi = new Date().getFullYear() === 2026 ? "1/12" : "1/12/2026";
  ok(`the date is a line of its own: ${gradedEn}, with its Vietnamese (${gradedVi}) beneath for a young child`,
    lines.some((t) => t.trim().startsWith(gradedEn) && t.includes(gradedVi) && !t.includes("Unit 6")));
  ok("the teacher's words are headed as the sheet heads them (Your teacher says), not wrote",
    lines.some((t) => t.startsWith("Your teacher says")) && !/Your teacher wrote/.test(layer?.textContent ?? ""));

  console.log("R10 X1: the moment closes");
  await React.act(async () => root.render(shell(null)));
  await settle();
  ok("no moment layer is left", !momentLayer());
  ok("<body> no longer says a moment is open", !body.hasAttribute("data-hec-moment"));
  ok("the bubble is back", !!bubble() && !bubble().classList.contains("hidden"));

  console.log("R10 X1: the hand-in moment steps the bubble out too, and leaves its own card findable");
  await React.act(async () => root.render(shell(el(HandInMoment, { show: true }))));
  await settle();
  ok("<body> says a moment is open while the card is up", body.getAttribute("data-hec-moment") === "open");
  ok("the card (not <body>) is still what [data-hec-moment=hand-in] finds", moment() !== null && moment() !== body);
  ok("the bubble has stepped out", !!bubble() && bubble().classList.contains("hidden"));
  await React.act(async () => root.render(shell(el(HandInMoment, { show: false }))));
  await settle();
  ok("when it ends the mark goes and the bubble is back", !body.hasAttribute("data-hec-moment") && !!bubble() && !bubble().classList.contains("hidden"));

  console.log("R10 X1: a moment that unmounts with the page leaves nothing on <body>");
  await React.act(async () => root.render(shell(grade)));
  await React.act(async () => root.render(el("p", null, "Signed out")));
  ok("no data-hec-moment on <body> after the unmount", !body.hasAttribute("data-hec-moment"));

  // ---- R11 Y1 (C8 STU): the grade moment never pushes Close off the screen -------------------------------------------
  const classes = (node) => (node?.className && typeof node.className === "string" ? node.className.split(/\s+/) : []);
  const textOf = (node) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();
  const buttonIn = (scope, re) => Array.from(scope?.querySelectorAll("button") ?? []).find((b) => re.test(textOf(b))) ?? null;
  // a video's approved feedback is a paragraph: about 400 characters (made up)
  const LONG =
    "You said your name, your age and what you like, and your voice was clear from the first word to the last. " +
    "I liked how you told us why you love football: you play it with your brother every Sunday. Next time, look at " +
    "the camera while you speak, and try to say one more sentence about your family. Keep practising the 'th' sound " +
    "in 'brother' and 'Thursday'. Well done for speaking without your notes.";
  const longGrade = (extra = {}) => el(GradeMoment, {
    grade: "A", title: "Say hello to your class (video)", className: "Starters Stars (Mon/Wed)", feedback: LONG,
    gradedAt: "2026-12-01T10:00:00Z", more: 1, onClose() {}, onSee() {}, ...extra,
  });
  const parts = () => {
    const layer = momentLayer();
    const card = layer?.querySelector("[data-hec-moment-card]") ?? null;
    return {
      layer, card,
      words: card?.querySelector("[data-moment-words]") ?? null,
      foot: card?.querySelector("[data-moment-foot]") ?? null,
      comment: Array.from(card?.querySelectorAll("p") ?? []).find((p) => (p.textContent ?? "").startsWith("You said your name")) ?? null,
    };
  };

  console.log("R11 Y1: a Grade 2 child's grade moment with a 400-character comment");
  globalThis.bandPortalFixture.studentId = YOUNG.id;
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(longGrade())));
  await settle();
  let m = parts();
  ok("the layer is capped at the screen as it is now (100dvh), and can scroll if ever it must",
    classes(m.layer).includes("max-h-[100dvh]") && classes(m.layer).includes("overflow-y-auto") && classes(m.layer).includes("fixed") && classes(m.layer).includes("inset-0"));
  ok("and is padded clear of the notch and the home bar",
    classes(m.layer).includes("pt-[max(1rem,env(safe-area-inset-top))]") && classes(m.layer).includes("pb-[max(1rem,env(safe-area-inset-bottom))]"));
  ok("the card is a column no taller than the layer, centred by its own margins",
    classes(m.card).includes("max-h-full") && classes(m.card).includes("flex-col") && classes(m.card).includes("m-auto"));
  ok("the card's words are the part that scrolls (it may shrink, it scrolls on its own)",
    !!m.words && ["min-h-0", "flex-1", "overflow-y-auto"].every((c) => classes(m.words).includes(c)) && !!m.comment && m.words.contains(m.comment));
  const close = buttonIn(m.foot, /^Close/);
  const see = buttonIn(m.foot, /^See it/);
  ok("Close / Đóng is in the foot, which never scrolls (outside the scrolling words)",
    !!close && /Đóng/.test(textOf(close)) && classes(m.foot).includes("shrink-0") && !m.words.contains(close) && !classes(m.foot).some((c) => c.startsWith("overflow")));
  ok("See it is in the foot too", !!see && !m.words.contains(see));
  ok("Close has the focus, as before", document.activeElement === close);
  const readAll = buttonIn(m.words, /^Read all/);
  // R12 Z1: three lines in the young band (Pip shares the card), not four
  ok("R12 Z1: the long comment starts folded to THREE lines in the young band (not four)",
    !!m.comment && classes(m.comment).includes("line-clamp-3") && !classes(m.comment).includes("line-clamp-4"));
  ok("with Read all / Đọc hết under it, which says what it opens",
    !!readAll && /Đọc hết/.test(textOf(readAll)) && readAll.getAttribute("aria-expanded") === "false" && readAll.getAttribute("aria-controls") === m.comment?.id);
  ok("and a target the young scale sizes (min-h-hec-target)", !!readAll && classes(readAll).includes("min-h-hec-target"));
  const pipRow = m.words?.querySelector("[data-moment-pip-row]") ?? null;
  const medallions = () => Array.from(momentLayer()?.querySelectorAll('[role="img"]') ?? []).filter((n) => n.getAttribute("aria-label") === "Grade: A");
  ok("R12 Z1: while it is folded Pip is 88 px on a TALL screen, in one row beside the grade's medallion",
    !!pipRow && pipRow.querySelector("[data-pip]")?.getAttribute("data-size") === "88" && medallions().length === 1 && pipRow.contains(medallions()[0]));
  ok("R12 Z1: the medallion is drawn once (beside Pip, not again in its own place)", medallions().length === 1);
  ok("R12 Z1: the row comes first, then the marked line", !!pipRow && m.words?.firstElementChild?.firstElementChild === pipRow);
  ok("R12 Z8 nit: See it's Vietnamese is balanced (Xem bài này never leaves one word alone)",
    !!see && !!see.querySelector('[lang="vi"]') && classes(see.querySelector('[lang="vi"]')).includes("text-balance"));
  ok("R12 nit: the chevron turns at once when the motion setting is Off",
    !!readAll && (readAll.querySelector("svg")?.getAttribute("class") ?? "").split(/\s+/).includes("[[data-hec-motion=off]_&]:transition-none"));
  // R12 Z1: Read all brings the opened comment into view inside the card: its box at the top of the words
  const box = m.card?.querySelector("[data-moment-comment]") ?? null;
  const scrollCalls = [];
  const protoEl = dom.window.Element.prototype;
  const realScrollTo = protoEl.scrollTo;
  protoEl.scrollTo = function (arg) { scrollCalls.push({ el: this, arg }); };
  if (box) box.getBoundingClientRect = () => ({ top: 470, bottom: 700, left: 0, right: 300, width: 300, height: 230, x: 0, y: 470 });
  if (m.words) m.words.getBoundingClientRect = () => ({ top: 16, bottom: 666, left: 0, right: 343, width: 343, height: 650, x: 0, y: 16 });
  try {
    await React.act(async () => readAll?.click());
    m = parts();
    ok("Read all opens the whole comment in place", !!m.comment && !classes(m.comment).includes("line-clamp-3") && !classes(m.comment).includes("line-clamp-4"));
    ok("and then says Show less / Thu gọn (expanded)", /Show less/.test(textOf(readAll)) && /Thu gọn/.test(textOf(readAll)) && readAll.getAttribute("aria-expanded") === "true");
    const toComment = scrollCalls.find((c) => c.el === m.words);
    // (jsdom's motion level is Full: a smooth scroll; Calm and Off scroll at once, "auto")
    ok("R12 Z1: Read all scrolls the words so the comment's box is at their top (its first line in view)",
      !!toComment && toComment.arg?.top === 470 - 16 - 8 && toComment.arg?.behavior === "smooth",
      JSON.stringify(toComment?.arg ?? null));
    ok("the moment is still up after the tap on its card", !!momentLayer() && body.getAttribute("data-hec-moment") === "open");
    ok("in jsdom nothing overflows: no hairline, no fade, the words not in the focus ring",
      classes(m.foot).includes("border-transparent") && !m.words.hasAttribute("tabindex") && !m.card.querySelector("[data-moment-fade]"));
    scrollCalls.length = 0;
    await React.act(async () => readAll?.click());
    const toTop = scrollCalls.find((c) => c.el === parts().words);
    ok("R12 Z1: Show less takes the words back to their top", !!toTop && toTop.arg?.top === 0 && /Read all/.test(textOf(readAll)));
  } finally {
    protoEl.scrollTo = realScrollTo;
  }

  console.log("R12 Z1: the teen's fold stays at four lines, with no Pip");
  globalThis.bandPortalFixture.studentId = TEEN.id;
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(longGrade())));
  m = parts();
  ok("the teen's long comment is folded to four lines", !!m.comment && classes(m.comment).includes("line-clamp-4"));
  ok("and no Pip (the Seal), no medallion row", !momentLayer()?.querySelector("[data-pip]") && !momentLayer()?.querySelector("[data-moment-pip-row]"));
  globalThis.bandPortalFixture.studentId = YOUNG.id;

  console.log("R11 Y1: a short comment is not folded");
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(grade)));
  m = parts();
  ok("no Read all and no fold for a one-line comment",
    !buttonIn(m.card, /^Read all/) && !!m.card && !m.card.querySelector(".line-clamp-4") && !m.card.querySelector(".line-clamp-3"));
  ok("R12 Z1: and, with nothing crowded, Pip stays large above the words (no row), the medallion in its place",
    !momentLayer()?.querySelector("[data-moment-pip-row]") && momentLayer()?.querySelector("[data-pip]")?.getAttribute("data-size") === "112"
      && momentLayer()?.querySelectorAll('[role="img"][aria-label="Grade: A"]').length === 1);

  console.log("R11 Y1: when the words are taller than the card allows");
  const proto = dom.window.HTMLElement.prototype;
  /** the words' scroll position, per element (jsdom keeps none) */
  const scrolledTo = new WeakMap();
  Object.defineProperty(proto, "scrollHeight", { configurable: true, get() { return this.hasAttribute("data-moment-words") ? 900 : 0; } });
  Object.defineProperty(proto, "clientHeight", { configurable: true, get() { return this.hasAttribute("data-moment-words") ? 400 : 0; } });
  Object.defineProperty(proto, "scrollTop", { configurable: true, get() { return scrolledTo.get(this) ?? 0; }, set(v) { scrolledTo.set(this, v); } });
  try {
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade())));
    m = parts();
    ok("R12 Z1: the foot's hairline is the strong line (3:1), not the 1.3:1 one",
      classes(m.foot).includes("border-hec-line-strong") && !classes(m.foot).includes("border-hec-line"));
    const fade = () => parts().card?.querySelector("[data-moment-fade]") ?? null;
    ok("R12 Z1: a fade in the card's own colour lies over the words' foot while more of them are below",
      !!fade() && classes(fade()).includes("bg-gradient-to-t") && classes(fade()).includes("from-hec-raised")
        && classes(fade()).includes("pointer-events-none") && fade().getAttribute("aria-hidden") === "true" && !m.words.contains(fade()) && !m.foot.contains(fade()));
    ok("the scrolling words take a place in the focus ring (a keyboard can read to the end)", m.words?.getAttribute("tabindex") === "0");
    ok("R12 nit: and are a named region while they do", m.words?.getAttribute("role") === "region" && /Your teacher marked your homework/.test(m.words?.getAttribute("aria-label") ?? ""));
    const before = document.activeElement;
    await React.act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
    ok("Tab from Close goes round to the words, and stays inside the card",
      /^Close/.test(textOf(before)) && document.activeElement === m.words);
    m.words.scrollTop = 500;
    await React.act(async () => m.words.dispatchEvent(new Event("scroll")));
    ok("R12 Z1: scrolled to the end, the fade goes (nothing more below)", !fade());
    m.words.scrollTop = 120;
    await React.act(async () => m.words.dispatchEvent(new Event("scroll")));
    ok("and comes back above the end", !!fade());
    ok("R12 Z8: on a tall screen with a foot of normal height, See it stays in the foot", !!buttonIn(m.foot, /^See it/) && !buttonIn(m.words, /^See it/));

    console.log("R12 Z1: a SHORT comment whose words scroll anyway (the early band's large Pip on an 812 px phone)");
    globalThis.bandPortalFixture.studentId = EARLY.id;
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(grade)));
    m = parts();
    ok("the words were seen to scroll: Pip is drawn at 88 px, beside the medallion (not 168 px above it)",
      m.words?.querySelector("[data-moment-pip-row] [data-pip]")?.getAttribute("data-size") === "88"
        && momentLayer()?.querySelectorAll('[role="img"][aria-label="Grade: A"]').length === 1);
    globalThis.bandPortalFixture.studentId = YOUNG.id;

    console.log("R12 Z8: the foot past 30 % of the card (200 % text) while the words scroll");
    const realOffset = Object.getOwnPropertyDescriptor(proto, "offsetHeight");
    Object.defineProperty(proto, "offsetHeight", {
      configurable: true,
      get() { return this.hasAttribute("data-moment-foot") ? 362 : this.hasAttribute("data-hec-moment-card") ? 585 : 0; },
    });
    try {
      await React.act(async () => root.render(shell(null)));
      await React.act(async () => root.render(shell(longGrade())));
      m = parts();
      const seeNow = buttonIn(m.card, /^See it/);
      ok("See it moves to the end of the words, where it scrolls with them",
        !!seeNow && m.words.contains(seeNow) && !m.foot.contains(seeNow) && m.words.querySelector("[data-moment-comment]")?.compareDocumentPosition(seeNow) === dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
      ok("and Close is alone in the foot (still the focus)", m.foot.querySelectorAll("button").length === 1 && /^Close/.test(textOf(m.foot.querySelector("button"))) && document.activeElement === m.foot.querySelector("button"));
    } finally {
      if (realOffset) Object.defineProperty(proto, "offsetHeight", realOffset);
      else delete proto.offsetHeight;
    }

    console.log("R12 Z8: a short screen (740 px or less) while the words scroll");
    const hadMM = Object.prototype.hasOwnProperty.call(dom.window, "matchMedia");
    const realMM = dom.window.matchMedia;
    dom.window.matchMedia = (query) => ({
      matches: query === "(max-height: 740px)", media: query, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; },
    });
    try {
      await React.act(async () => root.render(shell(null)));
      await React.act(async () => root.render(shell(longGrade())));
      m = parts();
      ok("See it is at the end of the words there too, Close alone in the foot",
        !!buttonIn(m.words, /^See it/) && m.foot.querySelectorAll("button").length === 1);
    } finally {
      if (hadMM) dom.window.matchMedia = realMM;
      else delete dom.window.matchMedia;
    }
  } finally {
    delete proto.scrollHeight;
    delete proto.clientHeight;
    delete proto.scrollTop;
  }

  console.log("R11 Y1: Pip's size by band and screen height");
  const hadMatchMedia = Object.prototype.hasOwnProperty.call(dom.window, "matchMedia");
  const realMatchMedia = dom.window.matchMedia;
  const pipSize = () => momentLayer()?.querySelector("[data-pip]")?.getAttribute("data-size") ?? null;
  // (a short comment: nothing folds and nothing scrolls in jsdom, so Pip keeps the band's size; R12 Z1: a folded one
  // makes him 88 px, below)
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(grade)));
  ok("a Grade 2 child on a tall screen: Pip at 112 px", pipSize() === "112");
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(longGrade())));
  ok("R12 Z1: the same child with a folded comment, on the same screen: 88 px, beside the medallion",
    pipSize() === "88" && !!momentLayer()?.querySelector("[data-moment-pip-row] [data-pip]"));
  globalThis.bandPortalFixture.studentId = EARLY.id;
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(grade)));
  ok("a Grade 1 child (early band) on a tall screen: Pip at 168 px", pipSize() === "168");
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(longGrade())));
  ok("R12 Z1: the early band's folded comment: three lines, and Pip 88 px beside the medallion",
    pipSize() === "88" && !!momentLayer()?.querySelector("[data-moment-pip-row] [data-pip]") && !!momentLayer()?.querySelector(".line-clamp-3"));
  dom.window.matchMedia = (query) => ({
    matches: query === "(max-height: 740px)", media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; },
  });
  try {
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade())));
    ok("the same child on a screen 740 px tall or less: Pip at 88 px", pipSize() === "88");
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade())));
    ok("and a Grade 2 child there: 88 px too", pipSize() === "88");
  } finally {
    if (hadMatchMedia) dom.window.matchMedia = realMatchMedia;
    else delete dom.window.matchMedia;
  }
  await React.act(async () => root.render(shell(null)));
  await settle();
  ok("the moment gone, nothing left on <body>", !momentLayer() && !body.hasAttribute("data-hec-moment"));

  // ---- R13 A2 (C10 STU): the first frame is already right ---------------------------------------------------------
  // The layout used to follow a measurement after the first paint (a late font, the band, Safari's bars: one wrong
  // frame, and R13's 375 x 667 pictures). It now follows what is known at the first render. In jsdom nothing has a
  // size, so no measurement ever says the words scroll: whatever below shows the short layout came from the first
  // render's inputs alone.
  console.log("R13 A2: the first frame's layout, as a function (momentLayout)");
  const ML = momentLayout;
  const scr = (h, textScale = 1) => ({ short: h <= 740, phone: h <= 900, textScale });
  const SHORT_TEXT = "A clear voice and a full sentence for every picture.";
  let st = ML.gradeMomentStart("young", LONG, scr(667));
  ok("young at 375 x 667 with the long comment: folded at three lines, Pip small beside the medallion",
    st.folds && st.foldLines === 3 && st.pipSmall);
  let rs = ML.rewardMomentStart(scr(667));
  ok("on that short screen See it starts at the end of the words, and the foot is an edge (strong hairline)", rs.seeInWords && rs.edge);
  rs = ML.rewardMomentStart(scr(812));
  ok("at 812 (not short) See it starts in the foot and the foot is no edge until the words scroll", !rs.seeInWords && !rs.edge);
  st = ML.gradeMomentStart("early", SHORT_TEXT, scr(812));
  ok("early at 812 with a SHORT comment: not folded, Pip small from the first frame (no measurement needed)", !st.folds && st.pipSmall);
  st = ML.gradeMomentStart("young", SHORT_TEXT, scr(844));
  ok("young at 844 with a short comment: Pip small too (any phone, 900 px or less)", !st.folds && st.pipSmall);
  st = ML.gradeMomentStart("early", SHORT_TEXT, scr(1000));
  ok("early on a screen taller than 900 px with a short comment: Pip large (nothing crowds him)", !st.folds && !st.pipSmall);
  st = ML.gradeMomentStart("teen", LONG, scr(667));
  ok("teen: four lines, no Pip to size", st.folds && st.foldLines === 4 && !st.pipSmall);
  st = ML.gradeMomentStart("junior", LONG, scr(667));
  ok("junior: four lines, no Pip either", st.folds && st.foldLines === 4 && !st.pipSmall);
  const MID = "Good reading today. Read the long words slowly and point at each one. Your voice was clear and kind.";
  ok("the fold follows the text scale: a 100-character comment is open at 100 % text, folded at 200 %",
    MID.length > 80 && MID.length < 160 && !ML.commentStartsFolded(MID, "young", 1) && ML.commentStartsFolded(MID, "young", 2));
  ok("200 % text on a tall phone (844): See it in the words, the foot an edge",
    ML.rewardMomentStart(scr(844, 2)).seeInWords && ML.rewardMomentStart(scr(844, 2)).edge);
  ok("150 % text counts; 125 % does not", ML.rewardMomentStart(scr(844, 1.5)).seeInWords && !ML.rewardMomentStart(scr(844, 1.25)).seeInWords);
  ok("the text scale is the root's computed size against 16 px (and 1 when it cannot be read)",
    ML.textScaleOf("32px") === 2 && ML.textScaleOf("16px") === 1 && ML.textScaleOf("24px") === 1.5 && ML.textScaleOf("200%") === 2
      && ML.textScaleOf("") === 1 && ML.textScaleOf("medium") === 1 && ML.textScaleOf(null) === 1);
  ok("the screen queries are the CSS ones: 740 px short, 900 px a phone",
    ML.SHORT_SCREEN === "(max-height: 740px)" && ML.PHONE_SCREEN === "(max-height: 900px)");

  /** matchMedia answering `true` for the given queries only */
  const mediaFor = (...on) => (query) => ({
    matches: on.includes(query), media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; },
  });
  const hadMM2 = Object.prototype.hasOwnProperty.call(dom.window, "matchMedia");
  const realMM2 = dom.window.matchMedia;
  const realGCS = dom.window.getComputedStyle;
  const restoreScreen = () => {
    if (hadMM2) dom.window.matchMedia = realMM2;
    else delete dom.window.matchMedia;
    dom.window.getComputedStyle = realGCS;
  };
  try {
    console.log("R13 A2: a Grade 2 child's long comment at 375 x 667, with nothing measured");
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    dom.window.matchMedia = mediaFor("(max-height: 740px)", "(max-height: 900px)");
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade())));
    m = parts();
    ok("(no measurement says the words scroll: they are not in the focus ring)", !!m.words && !m.words.hasAttribute("tabindex"));
    ok("folded at three lines, with Read all / Đọc hết", !!m.comment && classes(m.comment).includes("line-clamp-3") && !!buttonIn(m.words, /^Read all/));
    ok("Pip 88 px beside the medallion, from the first render",
      m.words?.querySelector("[data-moment-pip-row] [data-pip]")?.getAttribute("data-size") === "88" && medallions().length === 1);
    const seeShort = buttonIn(m.card, /^See it/);
    ok("See it is already at the end of the words (after the comment), not in the foot",
      !!seeShort && m.words.contains(seeShort) && !m.foot.contains(seeShort)
        && m.words.querySelector("[data-moment-comment]")?.compareDocumentPosition(seeShort) === dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    ok("Close is alone in the foot, with the focus", m.foot.querySelectorAll("button").length === 1 && document.activeElement === m.foot.querySelector("button"));
    ok("the foot is an edge from the first frame: the strong hairline (3:1)",
      classes(m.foot).includes("border-hec-line-strong") && !classes(m.foot).includes("border-transparent") && m.foot.hasAttribute("data-moment-edge"));

    console.log("R13 A2: a Grade 1 child's SHORT comment on an 812 px phone, with nothing measured");
    globalThis.bandPortalFixture.studentId = EARLY.id;
    dom.window.matchMedia = mediaFor("(max-height: 900px)");
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(grade)));
    m = parts();
    ok("not folded (no Read all)", !buttonIn(m.card, /^Read all/) && !m.card.querySelector(".line-clamp-3"));
    ok("Pip is 88 px beside the medallion from the first frame (not 168 px above it, waiting for a measurement)",
      m.words?.querySelector("[data-moment-pip-row] [data-pip]")?.getAttribute("data-size") === "88" && medallions().length === 1);
    ok("not a short screen: the foot is no edge (nothing scrolls) and Close is its only button (no See it here)",
      classes(m.foot).includes("border-transparent") && !m.foot.hasAttribute("data-moment-edge"));

    console.log("R13 A2: 200 % text on a tall screen, with nothing measured");
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    delete dom.window.matchMedia;
    dom.window.getComputedStyle = (node, pseudo) =>
      node === document.documentElement ? { fontSize: "32px", lineHeight: "normal", getPropertyValue: () => "" } : realGCS.call(dom.window, node, pseudo);
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade({ feedback: MID }))));
    m = parts();
    ok("a 100-character comment folds at 200 % text (three lines, Read all)", !!buttonIn(m.words, /^Read all/) && !!m.card.querySelector(".line-clamp-3"));
    ok("See it at the end of the words and Close alone in the foot, from the first render",
      !!buttonIn(m.words, /^See it/) && m.foot.querySelectorAll("button").length === 1 && /^Close/.test(textOf(m.foot.querySelector("button"))));
    ok("the foot an edge", classes(m.foot).includes("border-hec-line-strong"));
    restoreScreen();
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade({ feedback: MID }))));
    ok("the same comment at 100 % text on a tall screen: open, no Read all, See it in the foot",
      !buttonIn(parts().card, /^Read all/) && !!buttonIn(parts().foot, /^See it/));
  } finally {
    restoreScreen();
  }

  console.log("R13 A2: a late change (a font arriving) is measured a frame after the moment appears and when the fonts are ready");
  // the moment's own frame requests (window.requestAnimationFrame) are held here and run on `frame()`, so the test
  // decides when "the next frame" comes
  const frames = new Map();
  let frameNo = 0;
  const realRAF = dom.window.requestAnimationFrame;
  const realCAF = dom.window.cancelAnimationFrame;
  dom.window.requestAnimationFrame = (cb) => { frameNo += 1; frames.set(frameNo, cb); return frameNo; };
  dom.window.cancelAnimationFrame = (n) => { frames.delete(n); };
  const frame = () => React.act(async () => {
    const due = [...frames.values()];
    frames.clear();
    for (const cb of due) cb(performance.now());
  });
  const overflowing = { on: false };
  Object.defineProperty(proto, "scrollHeight", { configurable: true, get() { return overflowing.on && this.hasAttribute("data-moment-words") ? 900 : 0; } });
  Object.defineProperty(proto, "clientHeight", { configurable: true, get() { return this.hasAttribute("data-moment-words") ? 400 : 0; } });
  const hadFonts = Object.prototype.hasOwnProperty.call(document, "fonts");
  try {
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    overflowing.on = false;
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade())));
    ok("drawn: nothing scrolls yet (no edge, no fade)", classes(parts().foot).includes("border-transparent") && !parts().card.querySelector("[data-moment-fade]"));
    overflowing.on = true; // the words grew after the first paint (no resize event in jsdom)
    await frame();
    m = parts();
    ok("one frame later it is measured again: the words scroll, the edge and the fade are drawn, the words in the focus ring",
      classes(m.foot).includes("border-hec-line-strong") && !!m.card.querySelector("[data-moment-fade]") && m.words.getAttribute("tabindex") === "0");

    let fontsArrive = () => undefined;
    const ready = new Promise((r) => { fontsArrive = r; });
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready, status: "loading" } });
    overflowing.on = false;
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade())));
    await frame(); // the frame after it appeared has passed: still nothing scrolls
    ok("with the fonts still loading and a frame gone, nothing scrolls yet", classes(parts().foot).includes("border-transparent"));
    overflowing.on = true; // the Vietnamese letters arrive and the words grow
    await React.act(async () => { fontsArrive(); await new Promise((r) => setTimeout(r, 0)); });
    m = parts();
    ok("when the fonts are ready it is measured again at once: edge, fade, focus ring",
      classes(m.foot).includes("border-hec-line-strong") && !!m.card.querySelector("[data-moment-fade]") && m.words.getAttribute("tabindex") === "0");
  } finally {
    if (!hadFonts) delete document.fonts;
    delete proto.scrollHeight;
    delete proto.clientHeight;
    await React.act(async () => root.render(shell(null)));
    await settle();
    dom.window.requestAnimationFrame = realRAF;
    dom.window.cancelAnimationFrame = realCAF;
  }

  // ---- R13 A3 (C10 STU): the level-up moment's title in Vietnamese for the young and early bands ----------------------
  console.log("R13 A3: the level-up moment's title");
  const levelPage = (studentId) =>
    el(QueryClientProvider, { client },
      el(MemoryRouter, { initialEntries: ["/student/dashboard"] },
        el(AgeBandProvider, null, el("main", { id: "page" }, "Home"), el(LevelGate, { studentId, level: 4, ready: true }))));
  for (const [who, kid, vi] of [["a Grade 2 child (young)", YOUNG, true], ["a Grade 1 child (early)", EARLY, true], ["a teenager", TEEN, false]]) {
    globalThis.bandPortalFixture.studentId = kid.id;
    localStorage.setItem(`hec-level-seen:${kid.id}`, "3");
    await React.act(async () => root.render(el("p", null, "nothing")));
    await React.act(async () => root.render(levelPage(kid.id)));
    await settle();
    const lvl = momentLayer();
    const text = textOf(lvl);
    if (vi) {
      const titleLine = Array.from(lvl?.querySelectorAll("p") ?? []).find((p) => /^Quiz Warrior/.test(textOf(p))) ?? null;
      ok(`${who}: "Quiz Warrior" with "Chiến binh đố vui" beneath it, as the home's ribbon says it`,
        !!titleLine && titleLine.querySelector('[lang="vi"]')?.textContent === "Chiến binh đố vui" && classes(titleLine).includes("text-balance"));
      ok(`${who}: under "You reached Level 4 / Con đã lên Cấp 4"`, /You reached Level 4/.test(text) && /Cấp 4/.test(text));
    } else {
      ok(`${who}: no title at all (the level is "Level N"), so no Vietnamese title either`, !!lvl && !/Quiz Warrior|Chiến binh/.test(text));
    }
    await React.act(async () => root.render(el("p", null, "nothing")));
    localStorage.removeItem(`hec-level-seen:${kid.id}`);
  }
  globalThis.bandPortalFixture.studentId = YOUNG.id;

  // ---- R11 Y3, Y4 (C8 STU): the real homework sheet on a phone --------------------------------------------------------
  const ymd = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const p = (n) => String(n).padStart(2, "0");
    return { iso: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, vi: `${d.getDate()}/${d.getMonth() + 1}` };
  };
  const dueA = ymd(5);
  const hwA = {
    id: "hw-a", title: "Speaking card A: my pet", due_date: dueA.iso, body: "<p>Tell us about your pet in three sentences.</p>",
    class_id: "cls-1", classes: { name: "Starters Stars (Mon/Wed)" }, homework_files: [], created_at: "2026-11-26T08:00:00Z", submission: null,
  };
  const hwB = { ...hwA, id: "hw-b", title: "Speaking card B: my family", body: "<p>Tell us about your family.</p>" };
  const sheetPage = (hw) =>
    el(QueryClientProvider, { client },
      el(MemoryRouter, { initialEntries: ["/student/assignments"] },
        el(AgeBandProvider, null,
          el("main", { id: "page" }, "The homework list"),
          hw ? el(RealHomeworkDetailDialog, { homework: hw, studentId: "kid-young", onClose() {}, live: true }) : null)));
  const sheetEl = () => document.querySelector('[role="dialog"]');

  console.log("R11 Y4: a Grade 2 child's homework sheet: the header in both languages");
  globalThis.bandPortalFixture.studentId = YOUNG.id;
  await React.act(async () => root.render(sheetPage(hwA)));
  await settle();
  const header = sheetEl()?.querySelector("header") ?? null;
  ok("the sheet is open on the homework", !!header && /Speaking card A/.test(textOf(header)));
  const badge = Array.from(header?.querySelectorAll("span") ?? []).find((s) => /rounded-full/.test(s.className) && /To do/.test(textOf(s))) ?? null;
  ok("the badge says To do with Cần làm beneath, inside the pill", !!badge && /To do/.test(textOf(badge)) && /Cần làm/.test(textOf(badge)));
  ok("each of its lines is kept whole", !!badge && !!badge.querySelector(".whitespace-nowrap"));
  ok(`the due date has its Vietnamese beneath: Hạn nộp ${dueA.vi}`, /Due /.test(textOf(header)) && textOf(header).includes(`Hạn nộp ${dueA.vi}`));
  // R13 A6: the day it was set in the due date's own form ("Set Thu 26 Nov" beside "Due Thu 3 Dec"; the year only
  // when it is not this year)
  const setEn = new Date().getFullYear() === 2026 ? "Set Thu 26 Nov" : "Set 26 Nov 2026";
  const setVi = new Date().getFullYear() === 2026 ? "Giao ngày 26/11" : "Giao ngày 26/11/2026";
  ok(`so does the day it was set: ${setEn}, ${setVi} (R13 A6: one way to write a day)`, textOf(header).includes(setEn) && textOf(header).includes(setVi), textOf(header));

  console.log("R11 Y3: Listen to the task stops when the sheet moves on or closes");
  const listen = buttonIn(sheetEl(), /^Listen to the task/);
  ok("the young sheet has Listen to the task / Nghe đề bài under the task", !!listen && /Nghe đề bài/.test(textOf(listen)));
  voice.spoken.length = 0;
  await React.act(async () => listen?.click());
  ok("it reads the task's words (not its markup)", voice.spoken.length === 1 && voice.spoken[0] === "Tell us about your pet in three sentences.");
  let cancelsBefore = voice.cancels;
  await React.act(async () => root.render(sheetPage(hwB)));
  await settle();
  ok("Next homework (another homework in the same sheet) stops the voice", voice.cancels > cancelsBefore && /Speaking card B/.test(textOf(sheetEl())));
  cancelsBefore = voice.cancels;
  await React.act(async () => root.render(sheetPage(null)));
  await settle();
  ok("closing the sheet stops it too", voice.cancels > cancelsBefore && !sheetEl());

  console.log("2 Jan 2027: the list carries no text; the sheet reads this homework's own as it opens");
  {
    const { body: text, ...noText } = hwA;
    const light = { ...noText, id: "hw-light", has_body: true, body_preview: "Tell us" };
    let answer = null; const asked = [];
    globalThis.rpcAnswer = (name, args) => { asked.push([name, args.p_student_id, args.p_homework_id]); return new Promise((r) => { answer = r; }); };
    await React.act(async () => root.render(sheetPage(light)));
    await settle();
    ok("it asks for this child's one homework", JSON.stringify(asked) === JSON.stringify([["get_homework_body", "kid-young", "hw-light"]]), JSON.stringify(asked));
    ok("while it loads: What to do is there and says so, never an empty homework", /What to do/.test(textOf(sheetEl())) && /Getting what to do/.test(textOf(sheetEl())) && !sheetEl().querySelector("[data-rich]"));
    await React.act(async () => answer({ data: null, error: { code: "57014", message: "timeout" } })); await settle();
    ok("it fails: said in both languages, with Try again", /could not load what to do/.test(textOf(sheetEl())) && /Chưa tải được bài cần làm/.test(textOf(sheetEl())) && !!buttonIn(sheetEl(), /^Try again/));
    await React.act(async () => buttonIn(sheetEl(), /^Try again/)?.click()); await settle();
    await React.act(async () => answer({ data: { id: "hw-light", body: text }, error: null })); await settle();
    ok("Try again: exactly the homework's text, and Listen is back", asked.length === 2 && textOf(sheetEl().querySelector("[data-rich]")) === text && !!buttonIn(sheetEl(), /^Listen to the task/));
    asked.length = 0;
    await React.act(async () => root.render(sheetPage({ ...light, id: "hw-none", has_body: false, body_preview: "" }))); await settle();
    ok("a homework without a text asks for nothing and shows no What to do", asked.length === 0 && !/What to do/.test(textOf(sheetEl())));
    globalThis.rpcAnswer = null;
    await React.act(async () => root.render(sheetPage(null))); await settle();
  }

  console.log("R11 Y4: a teenager's sheet keeps its English-only header");
  globalThis.bandPortalFixture.studentId = TEEN.id;
  await React.act(async () => root.render(sheetPage(hwA)));
  await settle();
  const teenHeader = sheetEl()?.querySelector("header") ?? null;
  ok("To do with no Vietnamese, the due date with none", !!teenHeader && /To do/.test(textOf(teenHeader)) && !/Cần làm|Hạn nộp|Giao ngày/.test(textOf(teenHeader)));
  ok("and no Listen to the task (the young and early bands only)", !buttonIn(sheetEl(), /^Listen to the task/));
  await React.act(async () => root.render(sheetPage(null)));
  await settle();

  // ---- R13 A4 (C10 STU): the sheet's PDF button in the child's words, its failure in place ---------------------------
  console.log("R13 A4: the homework sheet's PDF button on a Grade 2 child's sheet");
  globalThis.bandPortalFixture.studentId = YOUNG.id;
  globalThis.pdfStub = true;
  globalThis.pdfFailed = false;
  globalThis.pdfRetries = 0;
  try {
    await React.act(async () => root.render(sheetPage(hwA)));
    await settle();
    const pdf = () => sheetEl()?.querySelector("[data-pdf-stub]") ?? null;
    ok("the sheet gives the button the child's words: Homework sheet (PDF) / Phiếu bài tập (PDF)",
      pdf()?.getAttribute("data-child") === "yes" && /^Homework sheet \(PDF\)/.test(textOf(pdf())) && /Phiếu bài tập \(PDF\)/.test(textOf(pdf())));
    await React.act(async () => root.render(sheetPage(null)));
    await settle();
    globalThis.pdfFailed = true;
    await React.act(async () => root.render(sheetPage(hwA)));
    await settle();
    const pdfAlert = Array.from(sheetEl()?.querySelectorAll('[role="alert"]') ?? []).find((n) => /homework sheet could not be made/.test(textOf(n))) ?? null;
    ok("a sheet that could not be made is said under the button, in the sheet (an alert), with its Vietnamese",
      !!pdfAlert && /Chưa tạo được phiếu bài tập\./.test(textOf(pdfAlert)) && !!pdf() && pdf().compareDocumentPosition(pdfAlert) === dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    ok("in the child's words: no 'Teacher Profile', no 'PDF Diagnostics', no 'Failed to generate'",
      !/Teacher Profile|Diagnostics|Failed to generate/.test(textOf(sheetEl())));
    const pdfAgain = buttonIn(pdfAlert, /^Try again/);
    await React.act(async () => pdfAgain?.click());
    ok("with Try again / Thử lại, which makes the sheet again", !!pdfAgain && /Thử lại/.test(textOf(pdfAgain)) && globalThis.pdfRetries === 1);
  } finally {
    globalThis.pdfStub = false;
    globalThis.pdfFailed = false;
    await React.act(async () => root.render(sheetPage(null)));
    await settle();
  }

  // ---- R12 Z2 (C9 STU): the header while a hand-in is read back --------------------------------------------------------
  console.log("R12 Z2: a Grade 2 child's sheet after a hand-in whose read-back is still waiting (or failed)");
  globalThis.bandPortalFixture.studentId = YOUNG.id;
  const hwTomorrow = { ...hwA, id: "hw-z2", title: "Spelling list 12", due_date: ymd(1).iso };
  const headerBadge = () => {
    const h = sheetEl()?.querySelector("header") ?? null;
    return Array.from(h?.querySelectorAll("span") ?? []).find((s) => /rounded-full/.test(s.className)) ?? null;
  };
  globalThis.answerPhase = null;
  await React.act(async () => root.render(sheetPage(hwTomorrow)));
  await settle();
  await settle();
  ok("before the hand-in: the badge says Due tomorrow / Hạn ngày mai", /Due tomorrow/.test(textOf(headerBadge())) && /Hạn ngày mai/.test(textOf(headerBadge())));
  await React.act(async () => root.render(sheetPage(null)));
  await settle();
  globalThis.answerPhase = "waiting";
  await React.act(async () => root.render(sheetPage(hwTomorrow)));
  await settle();
  await settle();
  ok("the server confirmed it, the list has not caught up: the badge says Handed in / Đã nộp",
    /Handed in/.test(textOf(headerBadge())) && /Đã nộp/.test(textOf(headerBadge())) && !/Due tomorrow/.test(textOf(sheetEl()?.querySelector("header"))));
  ok("in the success tone (leaf), not the warn tone, and without the clock",
    /leaf/.test(headerBadge()?.className ?? "") && !/warn/.test(headerBadge()?.className ?? "") && !headerBadge()?.querySelector("svg.lucide-clock"));
  ok("the date line stays the due date", /Due /.test(textOf(sheetEl()?.querySelector("header"))) && /Hạn nộp/.test(textOf(sheetEl()?.querySelector("header"))));
  globalThis.answerPhase = null;
  await React.act(async () => root.render(sheetPage(null)));
  await settle();

  // ---- R12 Z6 (C9 STU): a teacher's attached file -------------------------------------------------------------------
  console.log("R12 Z6: a teacher's attached file, pressed on a Grade 2 child's sheet");
  const hwFile = {
    ...hwA, id: "hw-z6", title: "Unit 6: my family",
    homework_files: [{ id: "hwf-1", file_name: "Unit 6 picture worksheet.pdf", storage_key: "homeworks/hw-z6/unit-6.pdf", size_bytes: 482_000 }],
  };
  const opened = [];
  const realOpen = dom.window.open;
  dom.window.open = (...args) => { opened.push(args); return null; };
  const fileRow = () => buttonIn(sheetEl(), /Unit 6 picture worksheet/);
  const fileAlert = () => Array.from(sheetEl()?.querySelectorAll('[role="alert"]') ?? []).find((n) => /could not be opened/.test(textOf(n))) ?? null;
  try {
    globalThis.fileRead = "wait";
    globalThis.fileReads = [];
    await React.act(async () => root.render(sheetPage(hwFile)));
    await settle();
    ok("the sheet lists the file", !!fileRow() && /PDF/.test(textOf(fileRow())));
    await React.act(async () => fileRow()?.click());
    ok("while it is read the row says Opening… / Đang mở… (and is busy)",
      /Opening…/.test(textOf(fileRow())) && /Đang mở…/.test(textOf(fileRow())) && fileRow()?.getAttribute("aria-busy") === "true");
    ok("which is heard as well (a status line outside the button)",
      Array.from(sheetEl()?.querySelectorAll('[role="status"]') ?? []).some((n) => textOf(n) === "Opening…" && !fileRow()?.contains(n)));
    ok("it reads the file from the homework bucket, and opens no pop-up", globalThis.fileReads.length === 1 && /^homework:homeworks\/hw-z6/.test(globalThis.fileReads[0]) && opened.length === 0);
    await React.act(async () => root.render(sheetPage(null)));
    await settle();

    globalThis.fileRead = "fail";
    globalThis.fileReads = [];
    await React.act(async () => root.render(sheetPage(hwFile)));
    await settle();
    await React.act(async () => fileRow()?.click());
    await settle();
    const alert = fileAlert();
    ok("its read fails: a line under the row says so (an alert), with its Vietnamese",
      !!alert && /The file could not be opened/.test(textOf(alert)) && /Chưa mở được tệp/.test(textOf(alert)) && !fileRow()?.contains(alert)
        && !!fileRow() && fileRow().compareDocumentPosition(alert) === dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
    ok("the row no longer says Opening…", !/Opening…/.test(textOf(fileRow())) && !fileRow()?.hasAttribute("aria-busy"));
    const again = buttonIn(alert, /^Try again/);
    ok("with Try again / Thử lại beside it", !!again && /Thử lại/.test(textOf(again)));
    const sentenceOnly = textOf(alert).replace(textOf(again), "");
    ok("R13 A5: the sentence says only what happened (no 'Try again.' beside the Try again button), and is pretty",
      /^The file could not be opened\.\s*Chưa mở được tệp\.$/.test(sentenceOnly.trim()) && !!alert.querySelector(".text-pretty"), sentenceOnly);
    ok("R13 nit: the button's Try again / Thử lại start on one edge (text-left)", !!again?.querySelector(".text-left"));
    globalThis.fileRead = null;
    // (the page's link to the file is Node's own blob URL here; the download itself is the anchor's click, counted)
    const anchorProto = dom.window.HTMLAnchorElement.prototype;
    const realClick = anchorProto.click;
    const saved = [];
    anchorProto.click = function () { saved.push({ href: this.href, download: this.download }); };
    try {
      await React.act(async () => again?.click());
      await settle();
      ok("Try again reads it again; this time it is handed to the browser as a download (no pop-up), and the line goes",
        globalThis.fileReads.length === 2 && saved.length === 1 && saved[0].download === "Unit 6 picture worksheet.pdf"
          && /^blob:/.test(saved[0].href) && opened.length === 0 && !fileAlert(),
        JSON.stringify({ reads: globalThis.fileReads.length, saved, alert: !!fileAlert() }));
    } finally {
      anchorProto.click = realClick;
    }
  } finally {
    dom.window.open = realOpen;
    globalThis.fileRead = null;
    await React.act(async () => root.render(sheetPage(null)));
    await settle();
  }

  // ---- R11 section 7 (C8 STU): the sheet survives a failed read after a hand-in ---------------------------------------
  console.log("R11 readback-fail: the homework page's sheet is not rebuilt when the list read fails");
  globalThis.bandPortalFixture.studentId = YOUNG.id;
  const soon = { ...hwA, id: "hw-soon", title: "Spelling list 12", due_date: ymd(1).iso };
  const list = [soon, hwB];
  const groups = groupHomework(list);
  const paged = (items) => ({ slice: items, page: 1, totalPages: 1, total: items.length, rangeLabel: "", setPage() {} });
  const view = (isError, isFetching = false) =>
    el(QueryClientProvider, { client },
      el(MemoryRouter, { initialEntries: ["/student/assignments"] },
        el(AgeBandProvider, null,
          el(HomeworkView, {
            studentId: "kid-young", assignments: list, isLoading: false, isError, isFetching, refetch() {}, groups,
            todoCount: groups.late.length + groups.next.length, latePaged: paged(groups.late), nextPaged: paged(groups.next),
            oldPaged: paged(groups.oldMisses), donePaged: paged(groups.done), showOldMisses: false, onToggleOldMisses() {},
            selectedHomework: soon, onSelectHomework() {}, homeHref: "/student/dashboard", backTo: "list", nextHomework: hwB, onOpenNext() {},
          }))));
  const stub = () => document.querySelector("[data-sheet-stub]");
  globalThis.sheetMounts = 0;
  await React.act(async () => root.render(view(false)));
  await settle();
  const firstMount = stub()?.getAttribute("data-mount");
  ok("the sheet is open over the list", !!stub() && /Spelling list 12/.test(textOf(stub())));
  await React.act(async () => root.render(view(true, true)));
  await React.act(async () => root.render(view(true, false)));
  await settle();
  ok("the list read fails: the page shows its failure and the SAME sheet stays (not built again)",
    !!stub() && stub().getAttribute("data-mount") === firstMount && globalThis.sheetMounts === 1);
  ok("and the sheet is told the read failed (so it says handed in, with Try again)", stub()?.getAttribute("data-list-failed") === "true");
  await React.act(async () => root.render(view(false)));
  await settle();
  ok("Try again reads it: still the same sheet", stub()?.getAttribute("data-mount") === firstMount && globalThis.sheetMounts === 1);
  await React.act(async () => root.render(el("p", null, "Signed out")));

  // ---- R11 Y2, Y3 (C8 STU): the recorder ------------------------------------------------------------------------------
  console.log("R11 Y2: the camera box when the camera is blocked");
  const hadRecorder = "MediaRecorder" in globalThis;
  globalThis.MediaRecorder = class { static isTypeSupported() { return true; } };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => { throw new DOMException("preview: permission denied", "NotAllowedError"); } },
  });
  try {
    const recorder = (extra = {}) => el(VideoRecorder, { maxSeconds: 60, onUse() {}, kid: true, viBeneath: true, ...extra });
    const box = () => document.querySelector("[data-hec-camera-box]");
    const boxIcon = () => box()?.querySelector("svg")?.getAttribute("class") ?? "";
    await React.act(async () => root.render(recorder()));
    const status = () => box()?.querySelector('[role="status"]') ?? null;
    ok("before: the camera mark and the practise line", /lucide-camera(\s|$)/.test(boxIcon()) && /practise and record again/.test(textOf(status())));
    ok("the box's line is balanced (no last word alone)", classes(status()).includes("text-balance"));
    const openButton = buttonIn(document, /^Open camera/);
    await React.act(async () => { openButton?.click(); });
    await settle();
    const alert = document.querySelector('[role="alert"]');
    ok("the camera is refused: the line under the box says so (ask a grown-up)", !!alert && /The camera is blocked/.test(textOf(alert)) && /grown-up/.test(textOf(alert)));
    ok("and the box no longer promises practice over it", !/practise/.test(textOf(status())));
    ok("it says the camera is off, with its Vietnamese", /^The camera is off\./.test(textOf(status())) && /Máy quay đang tắt\./.test(textOf(status())));
    ok("under the camera-off mark", /lucide-camera-off/.test(boxIcon()));

    console.log("R12 Z3, R13 A1: the camera box grows to its words before the camera is on");
    const boxClasses = () => (box()?.getAttribute("class") ?? "").split(/\s+/);
    const message = () => box()?.querySelector("div") ?? null;
    const floor = () => box()?.querySelector("[data-hec-camera-floor]") ?? null;
    ok("before the camera is on the box does not clip (no overflow-hidden) and is a row that holds its words",
      boxClasses().includes("flex") && !boxClasses().includes("overflow-hidden"));
    // R13 A1: the pictures showed an aspect-ratio box that stayed exactly 16:9 with its words spilling out of it (the
    // mark on the panel above at 320 px). Checked in headless Chrome: `aspect-video` + flex keeps 158 px for a 280 px
    // box whose words need 202 px (mark 6 px above it); the floor below gives 202 px, mark inside, and 158 px (16:9)
    // when the words are short.
    ok("R13 A1: while idle the box has NO aspect ratio at all (its height is its content's, never the ratio's only)",
      !boxClasses().includes("aspect-video") && !boxClasses().some((c) => c.startsWith("aspect-")));
    ok("R13 A1: a zero-width floor beside the words keeps it at least 16:9 of its own width (56.25 % bottom padding)",
      !!floor() && floor().parentElement === box() && ["block", "w-0", "shrink-0", "pb-[56.25%]"].every((c) => classes(floor()).includes(c))
        && floor().getAttribute("aria-hidden") === "true" && textOf(floor()) === "");
    ok("its words are in its flow (not laid over the frame), filling the rest of its width",
      !!message() && message().parentElement === box() && !classes(message()).includes("absolute") && classes(message()).includes("w-full") && classes(message()).includes("min-w-0"));
    ok("R13 A1: the mark and every line are the box's own content: nothing in it is laid over it (absolute) while idle",
      !!box()?.querySelector("svg") && !!status() && box().contains(status()) && message().contains(box().querySelector("svg"))
        && !Array.from(box()?.querySelectorAll("*") ?? []).some((n) => classes(n).includes("absolute")));
    ok("its mark is never squeezed out by the words (shrink-0)", (box()?.querySelector("svg")?.getAttribute("class") ?? "").split(/\s+/).includes("shrink-0"));
    ok("R13 A1: and the words are balanced, so the box's last line is never one word", classes(status()).includes("text-balance"));
    ok("R12 Z5: a BLOCKED camera keeps the camera as the way (its line says to allow it and try again)",
      !!buttonIn(document, /^Open camera/) && !buttonIn(document, /^Try the camera again/));

    console.log("R11 Y3: the recorder's own Listen stops when the recorder goes, and only when it spoke");
    const cue = "Say hello: your name, your age and one thing you like.";
    await React.act(async () => root.render(el("p", null, "nothing")));
    await React.act(async () => root.render(recorder({ cueCard: cue })));
    let cancels = voice.cancels;
    await React.act(async () => root.render(el("p", null, "nothing")));
    ok("a recorder that read nothing aloud leaves the voice alone when it goes", voice.cancels === cancels);
    await React.act(async () => root.render(recorder({ cueCard: cue })));
    const recListen = buttonIn(document, /^Listen/);
    voice.spoken.length = 0;
    await React.act(async () => recListen?.click());
    ok("its Listen reads the cue card", voice.spoken[0] === cue);
    cancels = voice.cancels;
    await React.act(async () => root.render(el("p", null, "nothing")));
    ok("and when it goes (the sheet closed, the take sent), the voice stops", voice.cancels > cancels);

    console.log("R12 Z5: the device could not open the camera (not blocked)");
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => { throw new DOMException("fixture: no camera", "NotFoundError"); } },
    });
    await React.act(async () => root.render(el("p", null, "nothing")));
    await React.act(async () => root.render(recorder()));
    await React.act(async () => { buttonIn(document, /^Open camera/)?.click(); });
    await settle();
    const failAlert = document.querySelector('[role="alert"]');
    ok("the line under the box says the device could not open it", !!failAlert && /couldn't open the camera on this device/.test(textOf(failAlert)));
    const idleButtons = Array.from(document.querySelectorAll("button")).map(textOf);
    ok("on the Record page the first (filled) button is now Choose a video / Chọn video, not Open camera",
      /^Choose a video/.test(idleButtons[0] ?? "") && /Chọn video/.test(idleButtons[0] ?? "") && !idleButtons.some((t) => /^Open camera/.test(t)));
    ok("and the camera is a second try: Try the camera again / Thử lại máy quay",
      idleButtons.some((t) => /^Try the camera again/.test(t) && /Thử lại máy quay/.test(t)));
    // in a homework sheet: the foot's primary and the secondary beside it
    const primarySlot = document.createElement("div");
    const secondarySlot = document.createElement("div");
    body.append(primarySlot, secondarySlot);
    try {
      await React.act(async () => root.render(el("p", null, "nothing")));
      await React.act(async () => root.render(recorder({ primarySlot, secondarySlot })));
      ok("in a sheet, before: the foot's primary is Record my video, Choose a video beside it",
        /^Record my video/.test(textOf(primarySlot.querySelector("button"))) && /^Choose a video/.test(textOf(secondarySlot.querySelector("button"))));
      await React.act(async () => { primarySlot.querySelector("button")?.click(); });
      await settle();
      ok("after the failure: the foot's primary is Choose a video (the way that works), not the camera that just failed",
        /^Choose a video/.test(textOf(primarySlot.querySelector("button"))) && !/Record my video/.test(textOf(primarySlot)));
      ok("and the quiet secondary beside it is Try the camera again", /^Try the camera again/.test(textOf(secondarySlot.querySelector("button"))));
      ok("which tries the camera again (the line goes while it asks)", await (async () => {
        await React.act(async () => { secondarySlot.querySelector("button")?.click(); });
        await settle();
        // (it fails again here, so the line comes back and the foot is as after the first failure)
        return !!document.querySelector('[role="alert"]') && /^Choose a video/.test(textOf(primarySlot.querySelector("button")));
      })());
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia: async () => { throw new DOMException("fixture: permission denied", "NotAllowedError"); } },
      });
      await React.act(async () => root.render(el("p", null, "nothing")));
      await React.act(async () => root.render(recorder({ primarySlot, secondarySlot })));
      await React.act(async () => { primarySlot.querySelector("button")?.click(); });
      await settle();
      ok("a BLOCKED camera in a sheet keeps Record my video as the primary (allow it, then try again)",
        /^Record my video/.test(textOf(primarySlot.querySelector("button"))) && /^Choose a video/.test(textOf(secondarySlot.querySelector("button"))));
    } finally {
      await React.act(async () => root.render(el("p", null, "nothing")));
      primarySlot.remove();
      secondarySlot.remove();
    }

    console.log("R12 Z4: a browser that cannot record");
    delete globalThis.MediaRecorder;
    await React.act(async () => root.render(recorder()));
    const noRec = box()?.querySelector('[role="status"]') ?? null;
    ok("the box's mark is the state (a video crossed out), not the upload arrow of a button it is not",
      /lucide-video-off/.test(boxIcon()) && !/lucide-upload/.test(boxIcon()));
    ok("its words point at the button: then press Choose a video / rồi bấm Chọn video",
      /then press Choose a video\./.test(textOf(noRec)) && /rồi bấm Chọn video\./.test(textOf(noRec)) && !/choose it here/.test(textOf(noRec)));
    ok("and the box is not a button", box()?.tagName === "DIV" && !box()?.closest("button") && !box()?.hasAttribute("role"));
    ok("R13 A1: this is the box R13 saw spill at 320 px: it too has no aspect ratio while idle, and keeps its floor",
      !(box()?.getAttribute("class") ?? "").split(/\s+/).includes("aspect-video") && !!box()?.querySelector("[data-hec-camera-floor]"));
    globalThis.MediaRecorder = class { static isTypeSupported() { return true; } };

    console.log("R13 A1: once the camera is on, the box is 16:9 again and clips, as the video needs");
    const MediaProto = dom.window.HTMLMediaElement.prototype;
    const realPlay = MediaProto.play;
    MediaProto.play = function () { return Promise.resolve(); };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => ({ getTracks: () => [], getAudioTracks: () => [], getVideoTracks: () => [] }) },
    });
    try {
      await React.act(async () => root.render(el("p", null, "nothing")));
      await React.act(async () => root.render(recorder()));
      await React.act(async () => { buttonIn(document, /^Open camera/)?.click(); });
      await settle();
      const onClasses = (box()?.getAttribute("class") ?? "").split(/\s+/);
      ok("the camera is on (Start recording shown): the box is aspect-video and overflow-hidden, the floor gone",
        !!buttonIn(document, /^Start recording/) && onClasses.includes("aspect-video") && onClasses.includes("overflow-hidden")
          && !box()?.querySelector("[data-hec-camera-floor]"), onClasses.join(" "));
    } finally {
      MediaProto.play = realPlay;
      await React.act(async () => root.render(el("p", null, "nothing")));
    }
  } finally {
    if (!hadRecorder) delete globalThis.MediaRecorder;
    delete navigator.mediaDevices;
  }

  // ---- R12 Z7 (C9 STU): no toast over the sheet (toasts sit at the top now, on its close button) ------------------------
  // The answer box and the video hand-in need the server to render, so this part reads their source.
  console.log("R12 Z7: nothing in the homework sheet raises a toast while it is up");
  const read = (path) => readFileSync(join(repo, path), "utf8");
  const written = read("src/components/student/HomeworkSubmission.tsx");
  const video = read("src/components/video-homework/VideoHomeworkSubmission.tsx");
  const opener = read("src/components/student/homework/FileOpen.tsx");
  const toastCalls = (src) => [...src.matchAll(/toast\.(error|success|warning|info|message)\(/g)].length;
  ok("the child's own file says its failure in place (FileOpen), never toast.error(hwd.downloadFail)",
    !/toast\.error\(en\("hwd\.downloadFail"\)/.test(written) && /useFileOpen\(\)/.test(written) && /<FileOpenFailed/.test(written));
  ok("the answer box's one toast left is the bonus line, and only when the sheet closes after the moment",
    toastCalls(written) === 1 && /if \(bonus && closes\) \{\s*const k: StudentCopyKey[^\n]*\n\s*toast\.success\(/.test(written));
  ok("while the child is already changing the answer, the bonus line is in the form", /\{bonusLine && <div className="pt-1">\{bonusLine\}<\/div>\}\s*<\/div>\s*\)\}\s*\{\/\* \(the list has not caught up/.test(written));
  ok("the video hand-in raises no toast at all (its share failure is a line under the switch, and the switch goes back)",
    toastCalls(video) === 0 && !/from "sonner"/.test(video) && /toggleShare\.isError &&/.test(video) && /setShare\(state\.submission\.share_with_class\)/.test(video));
  ok("FileOpen reads the file and hands it over as a download: no window.open, no toast",
    /files\.download\("homework"/.test(opener) && /a\.download = /.test(opener) && !/window\.open\(/.test(opener) && !/from "sonner"/.test(opener));

  // ---- R13 A4, A6 (C10 STU): the PDF button and the quiz on the child's path; one way to write a day ---------------
  console.log("R13 A4: the PDF button and the lesson quiz raise no toast on a child's screen");
  const pdfSrc = read("src/components/homework/HomeworkPdfDownload.tsx");
  const quizSrc = read("src/components/homework/LessonQuizPlayer.tsx");
  const sheetSrc = read("src/components/student/HomeworkDetailDialog.tsx");
  const cardSrc = read("src/components/student/homework/HomeworkCard.tsx");
  const toastLines = pdfSrc.split(/\r?\n/).filter((l) => /\btoast\.(error|success|warning|info|message)\(/.test(l));
  ok("every toast of the PDF button is a staff one: the success and warning toasts are skipped on a child's screen (quiet)",
    toastLines.length === 5 && toastLines.filter((l) => /if \(!quiet\) toast\.|&& !quiet\) toast\./.test(l)).length === 4, toastLines.map((l) => l.trim()).join(" | "));
  ok("and the failure's staff sentence (PDF Diagnostics) only in the staff branch: a child's screen sets the failure line instead",
    /if \(quiet\) setFailed\(true\);\s*\n\s*else toast\.error\("Failed to generate PDF — check Teacher Profile → PDF Diagnostics/.test(pdfSrc));
  ok("quiet means the caller gave the child's words (child), and the failure line follows the button in both student variants",
    /const quiet = !!child;/.test(pdfSrc) && (pdfSrc.match(/\{failure\}/g) ?? []).length === 2);
  ok("the sheet passes the child's words and FileOpenFailed with hwd.pdfFail",
    /variant="pill-compact"\s*\n\s*child=\{\{/.test(sheetSrc) && /<Bi k="hwd\.pdf" /.test(sheetSrc) && /<FileOpenFailed k="hwd\.pdfFail"/.test(sheetSrc));
  ok("so does the homework card (its line on a row of its own), and the class name is balanced (R13 A5)",
    /variant="chunky"\s*\n\s*child=\{\{[\s\S]{0,600}?failure: \(retry\) => <FileOpenFailed k="hwd\.pdfFail"/.test(cardSrc) && /flex flex-wrap items-center gap-2/.test(cardSrc)
      && /break-words text-balance text-hec-small text-hec-ink-soft">\{className\}/.test(cardSrc));
  ok("the lesson quiz (only in the child's sheet) raises no toast: its send failure is a FailPanel under the buttons",
    !/from "sonner"/.test(quizSrc) && !/toast\./.test(quizSrc.replace(/\/\/.*$|\/\*[\s\S]*?\*\/|^\s*\*.*$/gm, ""))
      && /send\.isError && !send\.isPending && <FailPanel title="quiz\.sendFailTitle" body="quiz\.sendFailBody"/.test(quizSrc));

  console.log("R13 A6: one way to write a day, from the home to the sheet");
  // (HomeSections.tsx left this list on 12 Dec 2026: "Also open", its only due line, is gone from every home)
  const homeFiles = ["src/components/student/home/NextThing.tsx",
    "src/components/student/home/HomeGreeting.tsx", "src/components/student/homework/HomeworkView.tsx", "src/pages/StudentRecord.tsx"];
  const dueWritten = homeFiles.map((f) => [f, read(f)]);
  ok("no due line on the child's path is written with the home's old forms (viShortDate 'T2 30/11', shortDay, a format of its own)",
    dueWritten.every(([, s]) => !/(next\.due|status\.dueOn)[^\n]*(viShortDate|shortDay\(|\.format\()/.test(s)), dueWritten.filter(([, s]) => /(next\.due|status\.dueOn)[^\n]*(viShortDate|shortDay\(|\.format\()/.test(s)).map(([f]) => f).join(", "));
  ok("they use the sheet's own day line (dayLine) or its two forms (shortDate over shortDateVi)",
    dueWritten.every(([, s]) => /dayLine\("next\.due"|shortDateVi\(/.test(s)));
  ok("the sheet's Set line goes through the same day line (no date-fns form of its own)", /const setOn: LineSpec \| null = dayLine\("hwd\.set", homework\.created_at\)/.test(sheetSrc));

  // ---- R14-STUDENT (C11 STU): B1-B7 ---------------------------------------------------------------------------------
  console.log("R14 B1: the Record page in a browser that cannot record: Choose a video is the primary");
  {
    const filled = (b) => /bg-hec-action|bg-primary(\s|$)/.test(b?.className ?? "") && !/glass-sm|bg-hec-sunken|bg-secondary/.test(b?.className ?? "");
    const hadMR = "MediaRecorder" in globalThis;
    const realMR = globalThis.MediaRecorder;
    try {
      delete globalThis.MediaRecorder;
      await React.act(async () => root.render(el("p", null, "nothing")));
      await React.act(async () => root.render(el(VideoRecorder, { maxSeconds: 60, onUse() {}, kid: true, viBeneath: true })));
      const buttons = Array.from(document.querySelectorAll("button")).filter((b) => !/^Listen/.test(textOf(b)));
      const choose = buttons.find((b) => /^Choose a video/.test(textOf(b))) ?? null;
      ok("no recorder: the page's only way on is Choose a video / Chọn video, and no Open camera",
        !!choose && /Chọn video/.test(textOf(choose)) && !buttons.some((b) => /^Open camera/.test(textOf(b))));
      ok("and it is the FILLED primary (the way that works), as in the sheet's foot, not the soft secondary", filled(choose), choose?.className);
      ok("at the young size (h-16, as Open camera is)", classes(choose).includes("h-16"));
      // beside a working camera it stays the soft second
      globalThis.MediaRecorder = class { static isTypeSupported() { return true; } };
      Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => { throw new DOMException("fixture", "NotAllowedError"); } } });
      await React.act(async () => root.render(el("p", null, "nothing")));
      await React.act(async () => root.render(el(VideoRecorder, { maxSeconds: 60, onUse() {}, kid: true, viBeneath: true })));
      const open = buttonIn(document, /^Open camera/);
      const chooseSoft = buttonIn(document, /^Choose a video/);
      ok("with a recorder: Open camera is the primary and Choose a video the soft second (one primary)",
        filled(open) && !!chooseSoft && !filled(chooseSoft), `${open?.className} || ${chooseSoft?.className}`);
    } finally {
      if (hadMR) globalThis.MediaRecorder = realMR;
      else delete globalThis.MediaRecorder;
      delete navigator.mediaDevices;
      await React.act(async () => root.render(el("p", null, "nothing")));
    }
  }

  console.log("R14 B2: the young bottom bar at 320: icons on one line, labels never broken");
  {
    const navSrc = read("src/components/student/StudentNavBar.tsx");
    ok("bar items start at the top (justify-start), so a two-line label cannot lift an icon above its neighbours",
      /"relative flex min-w-0 flex-col items-center gap-1 px-1 pb-2 pt-3 [^"]*max-\[369px\]:px-0"/.test(navSrc) && /"flex-1 justify-start"/.test(navSrc)
        && /flex min-w-0 flex-1 flex-col items-center justify-start gap-1/.test(navSrc) && !/flex-col items-center justify-center gap-1 px-1 pb-2 pt-3/.test(navSrc));
    ok("each label line is kept whole (no \"Trang / chủ\", \"Quay / video\", \"Grown- / ups\")",
      /const BAR_LABEL = "whitespace-nowrap text-center leading-tight";/.test(navSrc) && /const BAR_VI = "whitespace-nowrap text-hec-caption max-\[369px\]:text-\[0\.75rem\]";/.test(navSrc)
        && (navSrc.match(/<span className=\{BAR_LABEL\}><Bi k=(\{[^}]+\}|"[^"]+") viClassName=\{BAR_VI\} \/><\/span>/g) ?? []).length === 2);
    ok("below 370 px the cells lose their side padding (the widest label, Quay video at 12 px, is about 59 of a 64 px cell)",
      (navSrc.match(/max-\[369px\]:px-0/g) ?? []).length >= 2);
  }

  console.log("R14 B3: the homework sheet at 200 % text: the way back ends the page, the foot holds the primary");
  {
    const realGCS3 = dom.window.getComputedStyle;
    const backPage = (hw) =>
      el(QueryClientProvider, { client },
        el(MemoryRouter, { initialEntries: ["/student/assignments"] },
          el(AgeBandProvider, null,
            el("main", { id: "page" }, "The homework list"),
            hw ? el(RealHomeworkDetailDialog, { homework: hw, studentId: "kid-young", onClose() {}, live: true, homeHref: "/student/dashboard", backTo: "list" }) : null)));
    const wayBack = () => sheetEl()?.querySelector("[data-hec-way-back]") ?? null;
    const scrollerOf = (n) => n?.closest(".overflow-y-auto") ?? null;
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    globalThis.answerPhase = "form";
    try {
      await React.act(async () => root.render(backPage(hwA)));
      await settle();
      ok("100 % text: Back to my homework / Về danh sách bài tập is in the foot, under the page (as before)",
        wayBack()?.getAttribute("data-hec-way-back") === "foot" && /^Back to my homework/.test(textOf(wayBack())) && !scrollerOf(wayBack()));
      await React.act(async () => root.render(backPage(null)));
      await settle();
      dom.window.getComputedStyle = (node, pseudo) =>
        node === document.documentElement ? { fontSize: "32px", lineHeight: "normal", getPropertyValue: () => "" } : realGCS3.call(dom.window, node, pseudo);
      await React.act(async () => root.render(backPage(hwA)));
      await settle();
      const back = wayBack();
      ok("200 % text: the way back is the LAST thing on the scrolling page, after the answer box",
        back?.getAttribute("data-hec-way-back") === "page" && !!scrollerOf(back)
          && sheetEl()?.querySelector("[data-answer-box]")?.compareDocumentPosition(back) === dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
      ok("as wide as its words on the content's edge, its Vietnamese balanced (\"bài tập\" kept together)",
        classes(back).includes("self-start") && classes(back).includes("-ml-3") && !!back?.querySelector('[lang="vi"].text-balance'));
      const foot = Array.from(sheetEl()?.children ?? []).find((c) => classes(c).includes("border-t") && classes(c).includes("shrink-0")) ?? null;
      ok("the foot is still there for the one primary (its slot), with no way back in it",
        !!foot && !scrollerOf(foot) && classes(foot).includes("border-t") && !foot.querySelector("[data-hec-way-back]"));
    } finally {
      dom.window.getComputedStyle = realGCS3;
      globalThis.answerPhase = null;
      await React.act(async () => root.render(backPage(null)));
      await settle();
    }
  }

  console.log("R14 B4, B5: the rubric toggle balanced; a wrapped Try again on its line's columns");
  {
    const vhwSrc = read("src/components/video-homework/VideoHomeworkSubmission.tsx");
    ok("B4: \"What your teacher looks for\" is balanced in both languages (no \"for\" alone at 320)",
      /<Bi k="vhw\.lookingForToggle" className="min-w-0 text-balance" viClassName="text-hec-caption text-balance" \/>/.test(vhwSrc));
    await React.act(async () => root.render(el(QueryClientProvider, { client },
      el(MemoryRouter, { initialEntries: ["/student/assignments"] }, el(AgeBandProvider, null, el(FileOpenFailed, { onRetry() {} }))))));
    const line = document.querySelector('[role="alert"]');
    const again = buttonIn(line, /^Try again/);
    ok("B5: the file line's Try again takes back its own 12 px (-ml-3), so wrapped it starts on the icon's column",
      !!again && classes(again).includes("-ml-3") && classes(again).includes("-my-1") && classes(again).includes("px-3") && classes(again).includes("shrink-0"));
    ok("and beside the sentence its padding is the gap (the row's gap is 12 px, as FailPanel's quiet note)",
      classes(line).includes("gap-x-3") && !classes(line).includes("gap-x-2"));
    await React.act(async () => root.render(el("p", null, "nothing")));
  }

  console.log("R14 B6: one form for a graded day; the card's PDF button in both languages");
  {
    const momentSrc = read("src/components/student/GradeMoment.tsx");
    const answerSrc = read("src/components/student/HomeworkSubmission.tsx");
    ok("the grade moment writes the day with the list's pair (shortDate / shortDateVi), no date-fns form of its own",
      /\{ en: shortDate\(d\), vi: shortDateVi\(d\) \}/.test(momentSrc) && !/from "date-fns"/.test(momentSrc));
    ok("so does the sheet's result box (Graded Tue 1 Dec / Đã chấm 1/12)",
      /\{ en: shortDate\(gradedAt\), vi: shortDateVi\(gradedAt\) \}/.test(answerSrc) && !/format\(gradedAt/.test(answerSrc));
    ok("the card's PDF button: Open sheet / Mở phiếu once made, and what it is for a screen reader before",
      /open: <Bi k="hwd\.pdfOpenCard"/.test(cardSrc) && /label: <PdfWord k="hwd\.pdf" \/>/.test(cardSrc) && /making: <PdfWord k="hwd\.pdfMaking" \/>/.test(cardSrc)
        && /<span aria-hidden="true">PDF<\/span>\s*<span className="sr-only">/.test(cardSrc));
    ok("the chunky button drops its English-only names on a child's card (named by its words) and says them",
      /aria-label=\{child \? undefined : ready \? "Open PDF" : "Download as PDF"\}/.test(pdfSrc)
        && /\{generating \? \(child\.making \?\? "PDF"\) : ready \? \(child\.open \?\? "Open"\) : \(child\.label \?\? "PDF"\)\}/.test(pdfSrc));
    const copySrc = read("src/lib/copy/student.ts");
    ok("its words are in the copy, Vietnamese a draft", /"hwd\.pdfOpenCard": \{ en: "Open sheet", vi: "Mở phiếu", draft: true \}/.test(copySrc));
  }

  console.log("R14 B7: the list's tab counts sit after the English word, not between the two lines");
  {
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    await React.act(async () => root.render(view(false)));
    await settle();
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    const todo = tabs.find((t) => /^To do/.test(textOf(t))) ?? null;
    const done = tabs.find((t) => /^Done/.test(textOf(t))) ?? null;
    const firstLine = (t) => t?.querySelector(":scope > span > span > span:first-child") ?? null;
    ok("To do: the count is on the English line (To do 1), the Vietnamese beneath (Cần làm)",
      !!todo && /^To do ?\d+$/.test(textOf(firstLine(todo))) && /^To do ?\d+ ?Cần làm$/.test(textOf(todo)), textOf(todo));
    ok("Done: the same (Done 0 / Đã xong)", !!done && /^Done ?\d+$/.test(textOf(firstLine(done))) && /^Done ?\d+ ?Đã xong$/.test(textOf(done)), textOf(done));
    ok("no count of the strip's own beside the two-line label", !!todo && Array.from(todo.children).filter((c) => /^\d+$/.test(textOf(c))).length === 0);
    await React.act(async () => root.render(el("p", null, "Signed out")));
  }
  console.log("R14 2.4, 2.5 (C11 STU): a page that could not be read says Try again in the child's languages");
  {
    let retried = 0;
    const errorPage = () => el(QueryClientProvider, { client },
      el(MemoryRouter, { initialEntries: ["/student/lessons"] },
        el(AgeBandProvider, null, el("main", null, el(PageError, { title: "We couldn't load your lessons.", body: "Check the internet.", onRetry: () => { retried += 1; } })))));
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    await React.act(async () => root.render(errorPage()));
    await settle();
    let alert = document.querySelector('main [role="alert"]');
    let again = buttonIn(alert, /^Try again/);
    ok("a Grade 2 child: the alert's Try again carries Thử lại beneath (the student's own button, under the words)",
      !!again && /Thử lại/.test(textOf(again)) && again.hasAttribute("data-hec-page-retry") && !!again.querySelector('[lang="vi"]'));
    await React.act(async () => again?.click());
    ok("and it is the page's refetch", retried === 1);
    globalThis.bandPortalFixture.studentId = TEEN.id;
    await React.act(async () => root.render(el("p", null, "nothing")));
    await React.act(async () => root.render(errorPage()));
    await settle();
    alert = document.querySelector('main [role="alert"]');
    again = buttonIn(alert, /^Try again/);
    ok("a teenager: the primitive's own English Try again, as before (the band rule)",
      !!again && !/Thử lại/.test(textOf(again)) && !again.hasAttribute("data-hec-page-retry"));
    await React.act(async () => root.render(el("p", null, "nothing")));
    globalThis.bandPortalFixture.studentId = YOUNG.id;
    const pages = ["src/pages/StudentLessons.tsx", "src/pages/StudentLessonDetail.tsx", "src/pages/StudentRecord.tsx",
      "src/components/student/ClassCatalog.tsx", "src/components/student/home/NextThing.tsx", "src/components/student/home/WeekStrip.tsx"];
    ok("the lessons, a lesson, Record, the catalogue and the home's parts use it (no ErrorState of their own)",
      pages.every((f) => /<PageError\b/.test(read(f)) && !/<ErrorState\b/.test(read(f))), pages.filter((f) => !/<PageError\b/.test(read(f))).join(", "));
    ok("the class reports say it in both languages for every reader, as the rest of that page",
      /<PageError\s*\n\s*always\b/.test(read("src/components/student/LessonReports.tsx")));
  }

  console.log("R14 2.4 (C11 STU): the lesson pages");
  {
    const listSrc = read("src/pages/StudentLessons.tsx");
    const lessonSrc = read("src/pages/StudentLessonDetail.tsx");
    ok("My lessons: every line by the band rule (no English-only line beside a bilingual title)",
      !/studentLessonsCopy\["lessons\.(subtitle|reports|emptyHelp|homework)"\]\.en/.test(listSrc)
        && /<BiText k=\{little \? "lessons\.subtitleShort" : "lessons\.subtitle"\} \/>/.test(listSrc));
    ok("each lesson's day in the portal's one form, with its Vietnamese; the link to it in both languages",
      /en=\{shortDate\(date\)\}\s+vi=\{shortDateVi\(date\)\}/.test(listSrc) && /<BiText k="lessons\.open"/.test(listSrc) && !/label: "Open the lesson"/.test(listSrc));
    ok("a lesson: its first two reads together, each bucket's picture links in one request, kept ten minutes (m14)",
      /const \[studentRes, overviewRes\] = await Promise\.all\(/.test(lessonSrc) && /\.createSignedUrls\(resourcePaths, 3600\)/.test(lessonSrc)
        && /fileStore\.signedUrls\("student-work", workPaths, 3600\)/.test(lessonSrc) && !/createSignedUrl\(r\.storage_path/.test(lessonSrc)
        && !/fileStore\.signedUrl\(/.test(lessonSrc) && /staleTime: 10 \* 60_000/.test(lessonSrc));
    ok("its day carries the Vietnamese beneath, and Team work is in both languages",
      /<BiLines\s*\n\s*en=\{dateText\}\s*\n\s*vi=\{dateVi\}/.test(lessonSrc) && /<BiText k="lesson\.teamWork"/.test(lessonSrc) && !/>Team work</.test(lessonSrc));
    const biSrc = read("src/components/student/band/Bi.tsx");
    const drawers = ["src/components/student/band/BiText.tsx", "src/components/student/lessons/BiText.tsx",
      "src/components/student/walls/BiText.tsx", "src/components/student/looking/LkText.tsx"];
    ok("R2 m12: one bilingual line (BiLines) that Bi and the four lookups all draw through; none has its own lang=\"vi\" span",
      /export function BiLines\(/.test(biSrc) && /<BiLines en=\{fill\(entry\.en, vars\)\}/.test(biSrc)
        && drawers.every((f) => /<BiLines\b/.test(read(f)) && !/lang="vi"/.test(read(f)) && !/useAgeBand/.test(read(f))));
  }

  console.log("R14 2.1 (C11 STU): the teen and junior ring draws on the day's first arrival only");
  {
    const panel = read("src/components/student/home/ProgressPanel.tsx");
    ok("the ring and the journey are inside DrawOncePerDay, per child, as the young ribbon's ring is",
      /<DrawOncePerDay scope=\{`home-ring:\$\{data\.studentId\}`\} userId=\{data\.userId\}>\s*\n\s*<LivingRing/.test(panel)
        && /<DrawOncePerDay scope=\{`home-journey:\$\{data\.studentId\}`\} userId=\{data\.userId\}>\s*\n\s*<JourneyPath/.test(panel));
  }
} finally {
  await React.act(async () => root.unmount());
  client.clear();
  dom.window.close();
  unlinkSync(modulePath);
  rmdirSync(directory);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
