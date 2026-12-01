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
import assert from "node:assert/strict";
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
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
    export const supabase = { from: chain, rpc: async () => ({ data: null, error: null }) };`,
  "@/components/fx/PipImage": "export const PipImage = ({ size }) => <span data-pip='' data-size={String(size)} />;",
  "@/components/fx/InkCheck": "export const InkCheck = () => <span data-ink-check='' />;",
  "@/components/fx/showSeal": "export const showSeal = () => {};",
  // the assistant's chat itself (it reads the server): only the launcher's bubble and panel are under test
  "./AssistantChat": "export const AssistantChat = () => <div data-assistant-chat='' />;",
  // R11 (C8 STU): the homework sheet on a phone, without its answer box, files, PDF or the server
  "@/hooks/use-mobile": "export const useIsMobile = () => true;",
  "@/components/homework/HomeworkPdfDownload": "export const HomeworkPdfDownload = () => null;",
  "@/components/homework/RichText": "export const RichText = ({ html }) => <div data-rich=''>{String(html ?? '')}</div>;",
  "@/lib/files": "export const files = { signedUrl: async () => null };",
  "@/lib/video/livePronunciation": "export const startLivePronunciation = async () => null;",
  "./HomeworkSubmission": "export default function HomeworkSubmission() { return <p data-answer-box=''>The answer box</p>; }",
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
      export { VideoRecorder } from "@/components/video-homework/VideoRecorder";`,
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
  GradeMoment, AssistantLauncher, RealHomeworkDetailDialog, HomeworkView, groupHomework, VideoRecorder,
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
  ok("the date is a line of its own: Graded 1 Dec, with its Vietnamese (1/12) beneath for a young child",
    lines.some((t) => t.trim().startsWith("Graded 1 Dec") && t.includes("1/12") && !t.includes("Unit 6")));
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
  ok("the long comment starts folded to four lines", !!m.comment && classes(m.comment).includes("line-clamp-4"));
  ok("with Read all / Đọc hết under it, which says what it opens",
    !!readAll && /Đọc hết/.test(textOf(readAll)) && readAll.getAttribute("aria-expanded") === "false" && readAll.getAttribute("aria-controls") === m.comment?.id);
  ok("and a target the young scale sizes (min-h-hec-target)", !!readAll && classes(readAll).includes("min-h-hec-target"));
  await React.act(async () => readAll?.click());
  m = parts();
  ok("Read all opens the whole comment in place", !!m.comment && !classes(m.comment).includes("line-clamp-4"));
  ok("and then says Show less / Thu gọn (expanded)", /Show less/.test(textOf(readAll)) && /Thu gọn/.test(textOf(readAll)) && readAll.getAttribute("aria-expanded") === "true");
  ok("the moment is still up after the tap on its card", !!momentLayer() && body.getAttribute("data-hec-moment") === "open");
  ok("in jsdom nothing overflows: no hairline, the words not in the focus ring",
    classes(m.foot).includes("border-transparent") && !m.words.hasAttribute("tabindex"));

  console.log("R11 Y1: a short comment is not folded");
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(grade)));
  m = parts();
  ok("no Read all and no fold for a one-line comment", !buttonIn(m.card, /^Read all/) && !!m.card && !m.card.querySelector(".line-clamp-4"));

  console.log("R11 Y1: when the words are taller than the card allows");
  const proto = dom.window.HTMLElement.prototype;
  Object.defineProperty(proto, "scrollHeight", { configurable: true, get() { return this.hasAttribute("data-moment-words") ? 900 : 0; } });
  Object.defineProperty(proto, "clientHeight", { configurable: true, get() { return this.hasAttribute("data-moment-words") ? 400 : 0; } });
  try {
    await React.act(async () => root.render(shell(null)));
    await React.act(async () => root.render(shell(longGrade())));
    m = parts();
    ok("the foot shows its hairline", classes(m.foot).includes("border-hec-line"));
    ok("the scrolling words take a place in the focus ring (a keyboard can read to the end)", m.words?.getAttribute("tabindex") === "0");
    const before = document.activeElement;
    await React.act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
    ok("Tab from Close goes round to the words, and stays inside the card",
      /^Close/.test(textOf(before)) && document.activeElement === m.words);
  } finally {
    delete proto.scrollHeight;
    delete proto.clientHeight;
  }

  console.log("R11 Y1: Pip's size by band and screen height");
  const hadMatchMedia = Object.prototype.hasOwnProperty.call(dom.window, "matchMedia");
  const realMatchMedia = dom.window.matchMedia;
  const pipSize = () => momentLayer()?.querySelector("[data-pip]")?.getAttribute("data-size") ?? null;
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(longGrade())));
  ok("a Grade 2 child on a tall screen: Pip at 112 px", pipSize() === "112");
  globalThis.bandPortalFixture.studentId = EARLY.id;
  await React.act(async () => root.render(shell(null)));
  await React.act(async () => root.render(shell(longGrade())));
  ok("a Grade 1 child (early band) on a tall screen: Pip at 168 px", pipSize() === "168");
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
  ok("so does the day it was set: Giao ngày 26/11", textOf(header).includes("Set 26 Nov") && textOf(header).includes("Giao ngày 26/11"));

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

  console.log("R11 Y4: a teenager's sheet keeps its English-only header");
  globalThis.bandPortalFixture.studentId = TEEN.id;
  await React.act(async () => root.render(sheetPage(hwA)));
  await settle();
  const teenHeader = sheetEl()?.querySelector("header") ?? null;
  ok("To do with no Vietnamese, the due date with none", !!teenHeader && /To do/.test(textOf(teenHeader)) && !/Cần làm|Hạn nộp|Giao ngày/.test(textOf(teenHeader)));
  ok("and no Listen to the task (the young and early bands only)", !buttonIn(sheetEl(), /^Listen to the task/));
  await React.act(async () => root.render(sheetPage(null)));
  await settle();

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
  } finally {
    if (!hadRecorder) delete globalThis.MediaRecorder;
    delete navigator.mediaDevices;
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
