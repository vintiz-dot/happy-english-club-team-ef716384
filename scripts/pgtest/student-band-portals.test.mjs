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
globalThis.bandPortalFixture = { auth: { user: { id: "user-1" }, role: "student" }, studentId: YOUNG.id };

const replacements = new Map(Object.entries({
  "@/hooks/useAuth": "export const useAuth = () => globalThis.bandPortalFixture.auth;",
  "@/contexts/StudentProfileContext": "export const useStudentProfile = () => ({ studentId: globalThis.bandPortalFixture.studentId });",
  "@/hooks/useShellQueries": "export const shellStudentsKey = (userId) => ['shell', 'students', userId];",
  "@/lib/soundManager": "export const soundManager = { setRole() {}, play() {} };",
  "@/integrations/supabase/client": "export const supabase = {};",
  "@/components/fx/PipImage": "export const PipImage = () => <span data-pip='' />;",
  "@/components/fx/InkCheck": "export const InkCheck = () => <span data-ink-check='' />;",
  "@/components/fx/showSeal": "export const showSeal = () => {};",
  // the assistant's chat itself (it reads the server): only the launcher's bubble and panel are under test
  "./AssistantChat": "export const AssistantChat = () => <div data-assistant-chat='' />;",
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
      export { AssistantLauncher } from "@/components/chat/AssistantLauncher";`,
    resolveDir: repo,
  },
  jsx: "automatic", packages: "external", bundle: true, write: false, format: "cjs", platform: "node",
  define: { "import.meta.env": "{}" }, logLevel: "silent",
  plugins: [{ name: "band-portal-fixtures", setup(builder) {
    builder.onResolve({ filter: /^@\// }, ({ path, resolveDir }) => replacements.has(path)
      ? { path, namespace: "fixture" }
      : builder.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: "import-statement" }));
    builder.onResolve({ filter: /^\.\/AssistantChat$/ }, ({ path }) => ({ path, namespace: "fixture" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: replacements.get(path), loader: "jsx", resolveDir: repo }));
  } }],
});

const directory = mkdtempSync(join(repo, "node_modules", ".band-portals-"));
const modulePath = join(directory, "band-portals.cjs");
writeFileSync(modulePath, bundle.outputFiles[0].contents);
const {
  AgeBandProvider, Dialog, DialogContent, DialogTitle, DialogDescription, Sheet, SheetContent, SheetTitle, SheetDescription, HandInMoment,
  GradeMoment, AssistantLauncher,
} = require(modulePath);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

// The young scale's own selectors: index.css (custom properties) and the Tailwind `young:` / `[[data-hec-scale=young]_&]` variants.
const YOUNG_SCALE = '[data-hec-theme="ivory"] [data-hec-scale="young"] *';
const bandOf = (node) => node?.closest("[data-hec-band]")?.getAttribute("data-hec-band") ?? null;
const body = document.body;
document.documentElement.setAttribute("data-hec-theme", "ivory"); // IvoryScope does this on every migrated route

const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
client.setQueryData(["shell", "students", "user-1"], { students: [YOUNG, TEEN] });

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
} finally {
  await React.act(async () => root.unmount());
  client.clear();
  dom.window.close();
  unlinkSync(modulePath);
  rmdirSync(directory);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
