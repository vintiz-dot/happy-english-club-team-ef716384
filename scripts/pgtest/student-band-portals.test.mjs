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
}));
const bundle = await build({
  absWorkingDir: repo,
  stdin: {
    contents: `
      export { AgeBandProvider } from "@/hooks/useAgeBand";
      export { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
      export { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
      export { HandInMoment } from "@/components/student/HandInMoment";`,
    resolveDir: repo,
  },
  jsx: "automatic", packages: "external", bundle: true, write: false, format: "cjs", platform: "node",
  define: { "import.meta.env": "{}" }, logLevel: "silent",
  plugins: [{ name: "band-portal-fixtures", setup(builder) {
    builder.onResolve({ filter: /^@\// }, ({ path, resolveDir }) => replacements.has(path)
      ? { path, namespace: "fixture" }
      : builder.resolve(resolve(repo, "src", path.slice(2)), { resolveDir, kind: "import-statement" }));
    builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: replacements.get(path), loader: "jsx", resolveDir: repo }));
  } }],
});

const directory = mkdtempSync(join(repo, "node_modules", ".band-portals-"));
const modulePath = join(directory, "band-portals.cjs");
writeFileSync(modulePath, bundle.outputFiles[0].contents);
const { AgeBandProvider, Dialog, DialogContent, DialogTitle, DialogDescription, Sheet, SheetContent, SheetTitle, SheetDescription, HandInMoment } =
  require(modulePath);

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
} finally {
  await React.act(async () => root.unmount());
  client.clear();
  dom.window.close();
  unlinkSync(modulePath);
  rmdirSync(directory);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
