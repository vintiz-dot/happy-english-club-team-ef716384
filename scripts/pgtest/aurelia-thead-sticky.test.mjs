// The Aurelia table head's sticky rule (src/components/aurelia/DataTable.tsx `Thead`; R10-ADMIN N8, R11-ADMIN N11).
// On the page the head sticks BELOW the shell's sticky header (top: var(--hec-sticky-top)); inside a box that scrolls by
// itself (a dialog's list, the audit log) it sticks to that box's top (top-0), because the page's header is not over it
// there and the offset pushed the head down over the first rows. Rendered in jsdom (React 18), styles given inline.
import { build } from "esbuild";
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const requireHere = createRequire(import.meta.url);
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ""}`); }
};

const { JSDOM } = await import("jsdom");
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: "http://localhost/admin", pretendToBeVisual: true });
const setGlobal = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
for (const name of ["window", "document", "HTMLElement", "Node", "Element", "getComputedStyle", "DocumentFragment", "MutationObserver",
  "requestAnimationFrame", "cancelAnimationFrame", "Event", "MouseEvent"]) {
  if (dom.window[name] !== undefined) setGlobal(name, dom.window[name]);
}
setGlobal("navigator", dom.window.navigator);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const out = mkdtempSync(join(tmpdir(), "aurelia-thead-sticky-"));
const bundle = join(out, "table.cjs");
await build({
  absWorkingDir: repo, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: bundle, logLevel: "silent",
  stdin: { resolveDir: repo, loader: "ts", contents: `export { Table, Thead, Tbody } from "./src/components/aurelia/DataTable";` },
  plugins: [{ name: "externals", setup(b) {
    b.onResolve({ filter: /^(?:[^.@/]|@[^/])/ }, ({ path }) => ({ path: requireHere.resolve(path), external: true }));
  } }],
});
const M = requireHere(bundle);
const { act, createElement: h } = requireHere("react");
const { createRoot } = requireHere("react-dom/client");

/** Renders a table with a head inside the given wrapper styles (outermost first); returns the head's class list. */
async function headClasses(wrappers, theadProps = {}) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  let tree = h(M.Table, { caption: "Rows" }, h(M.Thead, theadProps, h("tr", null, h("th", null, "Name"))), h(M.Tbody, null, h("tr", null, h("td", null, "A"))));
  for (const style of [...wrappers].reverse()) tree = h("div", { style }, tree);
  await act(() => root.render(tree));
  const cls = host.querySelector("thead")?.className ?? "";
  await act(() => root.unmount());
  host.remove();
  return cls.split(/\s+/);
}
const onPage = (c) => c.includes("sticky") && c.includes("top-[var(--hec-sticky-top,0px)]") && !c.includes("top-0");
const inBox = (c) => c.includes("sticky") && c.includes("top-0") && !c.some((x) => x.startsWith("top-[var"));

let c = await headClasses([]);
ok("on the page: sticky below the shell's header (var(--hec-sticky-top))", onPage(c), c.join(" "));

c = await headClasses([{ overflowY: "auto", maxHeight: "300px" }]);
ok("inside a box that scrolls (overflow-y: auto): sticky to the box's top", inBox(c), c.join(" "));

c = await headClasses([{ overflow: "scroll" }, { padding: "8px" }]);
ok("inside a scroll box further up (overflow: scroll, a plain div between): the box's top", inBox(c), c.join(" "));

c = await headClasses([{ overflowX: "hidden" }]);
ok("a wrapper that only hides overflow (does not scroll by itself) stays on the page rule", onPage(c), c.join(" "));

c = await headClasses([{ overflowY: "auto" }], { sticky: false });
ok("sticky={false}: never sticky, in a box or not", !c.includes("sticky") && !c.includes("top-0"), c.join(" "));

// The page's own scroller is not a box: a body that scrolls (document.scrollingElement) leaves the page rule.
document.documentElement.style.overflowY = "auto";
c = await headClasses([]);
ok("the document's own scroller (html overflow-y: auto) is the page, not a box", onPage(c), c.join(" "));
document.documentElement.style.overflowY = "";

// The Table wrapper clips without becoming a scroll box, or every head would take the box rule.
const src = readFileSync(resolve(repo, "src/components/aurelia/DataTable.tsx"), "utf8");
ok("the Table wrapper clips (overflow-clip), it does not scroll (no overflow-auto)", /"w-full min-w-0 overflow-clip /.test(src) && !/const Table = [\s\S]{0,400}overflow-(auto|scroll)/.test(src));

console.log(`\naurelia-thead-sticky: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
