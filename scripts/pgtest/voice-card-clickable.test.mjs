// Run with: node scripts/pgtest/voice-card-clickable.test.mjs
//
// The voice points card takes taps while a sheet or dialog is open (owner, 9 Dec 2026: the card that waits
// because a command "did not quite sound like you" did nothing when clicked). The Voice points card lives in
// the Classroom tools sheet, and an open Radix sheet or dialog sets pointer-events: none on <body>, which the
// card's portal inherited. RENDERED here: the real Sheet open beside the real card (its context stubbed),
// then Confirm and Cancel are pressed, and the sheet must stay open.
import { build } from "esbuild";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dom = new JSDOM("<!doctype html><html><body><div id=root></div></body></html>", { pretendToBeVisual: true, url: "http://localhost/" });
const g = globalThis;
for (const k of ["window", "document", "navigator", "HTMLElement", "Element", "Node", "MouseEvent", "Event", "CustomEvent", "KeyboardEvent", "FocusEvent", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "MutationObserver", "NodeFilter", "HTMLInputElement", "HTMLButtonElement", "DocumentFragment", "Text", "ShadowRoot", "SVGElement"]) {
  Object.defineProperty(g, k, { value: dom.window[k], configurable: true, writable: true });
}
g.IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no PointerEvent: a MouseEvent with the pointer's name is what Radix listens for.
g.PointerEvent = dom.window.PointerEvent = class PointerEvent extends dom.window.MouseEvent {};
g.ResizeObserver = dom.window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };

const entry = `
import { useState, act } from "react";
import { createRoot } from "react-dom/client";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { VoiceAwardCard } from "@/components/voiceAward/VoiceAwardCard";
export const state = { open: true };
function App() {
  const [open, setOpen] = useState(true);
  state.open = open;
  return <><Sheet open={open} onOpenChange={setOpen}><SheetContent><SheetTitle>Classroom tools</SheetTitle><SheetDescription>Voice points</SheetDescription></SheetContent></Sheet><VoiceAwardCard /></>;
}
export async function mount() { await act(async () => { createRoot(document.getElementById("root")).render(<App />); }); }
export { act };
export { calls } from "@/contexts/VoiceAwardContext";
`;
const stub = `
export const calls = [];
const card = { award: { studentId: "s", studentName: "Minh Anh", points: 10, skill: "speaking", heard: "HEC Minh Anh plus ten speaking", sure: false, reason: "That did not quite sound like you, so I am waiting. Tap Confirm (or say HEC yes) and I will learn your voice." }, mode: "waiting", startedAt: Date.now(), cancelMs: 3000, classId: "c", sessionId: "x" };
export function useVoiceAward() { return { card, confirm: () => calls.push("confirm"), cancel: () => calls.push("cancel") }; }
`;
const out = await build({
  stdin: { contents: entry, loader: "tsx", resolveDir: repo },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", logLevel: "silent",
  define: { "process.env.NODE_ENV": "\"development\"" },
  plugins: [{
    name: "alias",
    setup(b) {
      b.onResolve({ filter: /^@\/contexts\/VoiceAwardContext$/ }, () => ({ path: "stub", namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: stub, loader: "js" }));
      b.onResolve({ filter: /^@\// }, async (a) => b.resolve("./" + a.path.slice(2), { resolveDir: join(repo, "src"), kind: a.kind }));
    },
  }],
});
const tmp = mkdtempSync(join(repo, "node_modules", ".voice-card-"));
const file = join(tmp, "m.mjs");
writeFileSync(file, out.outputFiles[0].text);
const M = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

await M.mount();
await M.act(async () => { await new Promise((r) => setTimeout(r, 50)); });
const card = document.querySelector('[role="alertdialog"]');
ok("the unsure card is on screen", !!card && card.getAttribute("data-voice-card") === "waiting");
ok("the open sheet blocks taps on the page", document.body.style.pointerEvents === "none");
ok("the card takes taps anyway", card?.style.pointerEvents === "auto");

const press = async (name) => {
  const btn = [...card.querySelectorAll("button")].find((b) => b.textContent.includes(name));
  await M.act(async () => {
    btn.dispatchEvent(new dom.window.PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    await new Promise((r) => setTimeout(r, 20));
    btn.dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    btn.dispatchEvent(new dom.window.PointerEvent("pointerup", { bubbles: true, button: 0 }));
    btn.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 20));
  });
};
await press("Confirm");
ok("Confirm reaches the card's confirm", M.calls.includes("confirm"));
ok("pressing Confirm does not close the Classroom tools sheet", M.state.open === true);
await press("Cancel");
ok("Cancel reaches the card's cancel", M.calls.includes("cancel"));
ok("pressing Cancel does not close the sheet", M.state.open === true);

const txt = card.textContent;
ok("the unsure line asks for Confirm once, not twice", (txt.match(/tap Confirm/gi) || []).length === 1, txt);

console.log(`\n${pass} passed, ${fail} failed`);
rmSync(tmp, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
