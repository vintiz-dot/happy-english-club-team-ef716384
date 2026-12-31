// A stale lazy chunk after a deploy reloads the same page once; it never sends
// the browser elsewhere (owner, 23 Nov 2026: "Recovering, redirecting you
// safely" landed on Schedule, and the full page load ended Mars's recording).
// Drives the real src/lib/chunkReload.ts and reads ErrorBoundary.tsx.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/chunkReload.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "chunk-reload-")), "module.mjs");
writeFileSync(file, out.outputFiles[0].text);
const C = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

ok("Chrome's stale chunk is recognised", C.isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/Schedule-abc.js")));
ok("Safari's", C.isChunkLoadError(new TypeError("Importing a module script failed.")));
ok("Firefox's", C.isChunkLoadError(new TypeError("error loading dynamically imported module: https://x/assets/a.js")));
ok("Vite's CSS preload", C.isChunkLoadError(new Error("Unable to preload CSS for /assets/a.css")));
ok("an ordinary bug is not", !C.isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')")));

const t = 1_000_000;
ok("first failure on a URL: reload", C.mayReload(null, "/teacher/speakers", t));
ok("a second failure on the same URL soon after: no loop", !C.mayReload(JSON.stringify({ url: "/teacher/speakers", at: t }), "/teacher/speakers", t + 5000));
ok("another URL: reload", C.mayReload(JSON.stringify({ url: "/teacher/speakers", at: t }), "/schedule", t + 5000));
ok("the same URL a while later (another deploy): reload", C.mayReload(JSON.stringify({ url: "/schedule", at: t }), "/schedule", t + C.RELOAD_WINDOW_MS + 1));

C.setRecorderBusy(true);
ok("a lesson being recorded: never reloaded by itself", C.recorderBusy() && C.reloadForNewVersion(null, t) === false);
C.setRecorderBusy(false);

const eb = readFileSync(resolve(repo, "src/components/ErrorBoundary.tsx"), "utf8");
ok("the error boundary never navigates away by itself", !/location\.href\s*=|location\.assign\(|location\.replace\(/.test(eb));
ok("it reloads a stale chunk through the helper", /reloadForNewVersion\(\)/.test(eb));
const appSrc = readFileSync(resolve(repo, "src/App.tsx"), "utf8");
ok("routes sit in a boundary that a change of route clears", /<RouteErrorBoundary>/.test(appSrc) && /resetKey=\{pathname\}/.test(appSrc));
ok("Vite's preload errors are hooked", /hookPreloadErrors\(\)/.test(appSrc));

// Aurelia C10 (R13-LI-AUTH Minor 8): the error page says ONE instruction under the ONE filled button that carries it,
// rendered (the real ErrorBoundary in jsdom, a child that throws). While a Lark import ran it said "Press Back and reload
// once it has finished" under a filled "Reload", and Back was sometimes not drawn.
console.log("=== the error page: one instruction, one filled button, no Back it does not draw ===");
{
  const { JSDOM } = await import("jsdom");
  const page = await build({
    absWorkingDir: repo, bundle: true, write: false, format: "iife", jsx: "automatic", logLevel: "silent",
    alias: { "@": "./src" },
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env": "{}" },
    loader: { ".css": "empty", ".png": "empty", ".jpg": "empty", ".svg": "empty", ".webp": "empty" },
    stdin: {
      resolveDir: repo, loader: "tsx", contents: `
        import { createRoot } from "react-dom/client";
        import { ErrorBoundary } from "@/components/ErrorBoundary";
        function Boom({ message }) { throw new Error(message); }
        window.__render = (message, resetKey) => createRoot(document.getElementById("app")).render(
          <ErrorBoundary resetKey={resetKey}><Boom message={message} /></ErrorBoundary>);
      `,
    },
  });
  // The figures behind a check only when it fails (a passing line stays one line).
  const okx = (n, c, x = "") => ok(n, c, c ? "" : x);
  const CHUNK = "Failed to fetch dynamically imported module: https://hec.test/assets/Page-old.js";
  const errored = console.error;
  console.error = () => {}; // React reports the caught error; the page under test is what counts
  async function errorPage({ message = "Cannot read properties of undefined (reading 'map')", lark = false, recording = false, resetKey, idx } = {}) {
    const dom = new JSDOM('<div id="app"></div>', { url: "https://hec.test/teacher/recorder", runScripts: "outside-only", pretendToBeVisual: true });
    const w = dom.window;
    w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
    if (idx !== undefined) w.history.replaceState({ idx }, "");
    w.__hecLarkImportBusy = lark;
    w.__hecRecorderBusy = recording;
    w.eval(page.outputFiles[0].text);
    w.__render(message, resetKey);
    const end = Date.now() + 3000;
    while (!w.document.querySelector('[role="alert"]') && Date.now() < end) await new Promise((r) => setTimeout(r, 15));
    const doc = w.document;
    const controls = [...doc.querySelectorAll('[role="alert"] button, [role="alert"] a')];
    const en = (el) => el.querySelector("span.block")?.textContent.trim() ?? "";
    const filled = controls.filter((el) => /(^| )bg-hec-action( |$)/.test(el.className));
    const body = [...doc.querySelectorAll('[role="alert"] p')].map((p) => p.querySelector("span.block")?.textContent.trim() ?? "");
    // C11 (R14-LI-AUTH Minor 3): the actions in two rows by role, the screen centred, and which disc it wears.
    const row = (name) => [...doc.querySelectorAll(`[data-error-actions="${name}"] > button, [data-error-actions="${name}"] > a`)].map(en);
    const alert = doc.querySelector('[role="alert"]');
    const out = { text: doc.body.textContent.replace(/\s+/g, " "), labels: controls.map(en), filled: filled.map(en), firstIsFilled: controls[0] ? filled.includes(controls[0]) : false, body,
      first: row("first"), waysOut: row("ways-out"), icon: doc.querySelector("[data-error-icon]")?.getAttribute("data-error-icon") ?? null,
      danger: !!doc.querySelector('[data-error-icon] .text-hec-danger, [data-error-icon].bg-hec-danger-tint'),
      centred: !!alert && /(^| )min-h-screen( |$)/.test(alert.className) && /(^| )place-items-center( |$)/.test(alert.className),
      // A stale chunk with nothing to hold it reloads the page once: its "Loading the new version" state instead.
      reloadingCentred: [...doc.querySelectorAll('[role="status"]')].some((el) => /(^| )min-h-screen( |$)/.test(el.className) && /(^| )place-items-center( |$)/.test(el.className)) };
    w.close();
    return out;
  }
  try {
    const plain = await errorPage();
    okx("plain: one filled button, Reload, first; Try again and the home link beside it; no Back without an in-app page",
      plain.filled.length === 1 && plain.filled[0] === "Reload this page" && plain.firstIsFilled
        && plain.labels.includes("Try again") && plain.labels.includes("Go to my home page") && !plain.labels.includes("Back"), JSON.stringify(plain.labels));
    const lark = await errorPage({ lark: true });
    okx("Lark import running: Try again is the one filled button (it leaves the upload running); Reload says what it costs",
      lark.filled.length === 1 && lark.filled[0] === "Try again" && lark.firstIsFilled && lark.labels.includes("Reload (pauses the Lark upload)")
        && !lark.labels.includes("Go to my home page"), JSON.stringify(lark.labels));
    okx("…its words say the same thing, and never 'Press Back' nor 'once it has finished'",
      lark.body.length === 1 && /^Lark mics are being added to a lesson\. Try again first/.test(lark.body[0]) && !/press back|once it has finished/i.test(lark.text), JSON.stringify(lark.body));
    const larkChunk = await errorPage({ lark: true, message: CHUNK });
    okx("Lark import and an update: the update's sentence first, then what a reload does to the upload; Reload is the one filled button",
      larkChunk.body.length === 2 && larkChunk.body[0] === "Reload to open it." && /^Lark mics are being added to a lesson\. A reload pauses the upload/.test(larkChunk.body[1])
        && larkChunk.filled.length === 1 && larkChunk.filled[0] === "Reload (pauses the Lark upload)" && !larkChunk.labels.includes("Try again"), JSON.stringify(larkChunk));
    const rec = await errorPage({ recording: true });
    okx("a lesson recording: one filled Reload naming that it resumes; the words never send anyone to a Back that may not be drawn",
      rec.filled.length === 1 && rec.filled[0] === "Reload (the recording resumes)" && !/press back/i.test(rec.text) && !rec.labels.includes("Back"), JSON.stringify(rec));
    const withBack = await errorPage({ lark: true, resetKey: "/teacher/recorder", idx: 2 });
    const outer = await errorPage({ lark: true, idx: 2 });
    okx("Back is drawn when there is an in-app page to go back to (the route's boundary), and only then",
      withBack.labels.includes("Back") && !outer.labels.includes("Back") && withBack.filled.length === 1, `${JSON.stringify(withBack.labels)} | ${JSON.stringify(outer.labels)}`);
    // C11 (R14-LI-AUTH Minor 3): the words say the buttons in their order; two rows by role; the update is not a crash.
    okx("C11: plain: the words put Reload first, as the filled button is ('Reload the page, or try again.')",
      plain.body.length === 1 && /^Reload the page, or try again\. /.test(plain.body[0]) && plain.labels[0] === "Reload this page", JSON.stringify(plain.body));
    okx("C11: the actions in two rows by role: the filled button with its partner, then the ways out (none alone by accident)",
      JSON.stringify(plain.first) === JSON.stringify(["Reload this page", "Try again"]) && JSON.stringify(plain.waysOut) === JSON.stringify(["Go to my home page"])
        && JSON.stringify(lark.first) === JSON.stringify(["Try again", "Reload (pauses the Lark upload)"]) && lark.waysOut.length === 0
        && JSON.stringify(withBack.first) === JSON.stringify(["Try again", "Reload (pauses the Lark upload)"]) && JSON.stringify(withBack.waysOut) === JSON.stringify(["Back"]),
      JSON.stringify({ plain: [plain.first, plain.waysOut], lark: [lark.first, lark.waysOut], withBack: [withBack.first, withBack.waysOut] }));
    const plainBack = await errorPage({ resetKey: "/teacher/recorder", idx: 2 });
    okx("C11: with Back, Back and the home page share the second row; Reload and Try again the first",
      JSON.stringify(plainBack.first) === JSON.stringify(["Reload this page", "Try again"]) && JSON.stringify(plainBack.waysOut) === JSON.stringify(["Back", "Go to my home page"]),
      JSON.stringify([plainBack.first, plainBack.waysOut]));
    // An update with a recording running is not reloaded by itself, so its error page shows (as with a Lark import).
    const recUpdate = await errorPage({ recording: true, message: CHUNK });
    okx("C11: after an update the disc is the neutral one (no danger red); a crash keeps the red alert",
      recUpdate.icon === "update" && !recUpdate.danger && larkChunk.icon === "update" && !larkChunk.danger && plain.icon === "failure" && plain.danger,
      JSON.stringify({ recUpdate: [recUpdate.icon, recUpdate.danger], larkChunk: [larkChunk.icon, larkChunk.danger], plain: [plain.icon, plain.danger] }));
    const reloading = await errorPage({ message: CHUNK });
    okx("C11: centred on the screen, as the loader and the offline screen (the error page and its reloading state)",
      plain.centred && lark.centred && recUpdate.centred && reloading.reloadingCentred, JSON.stringify([plain.centred, lark.centred, recUpdate.centred, reloading.reloadingCentred]));
  } finally {
    console.error = errored;
  }
  // The copy itself, comments left out (they may quote the old sentence they replaced).
  const shell = readFileSync(resolve(repo, "src/lib/copy/shell.ts"), "utf8").replace(/\/\/[^\n]*/g, "");
  okx("no sentence of the shell's copy tells anyone to press Back", !/[Pp]ress Back|bấm Quay lại/.test(shell));
  okx("the new copy has its Vietnamese", ["error.larkImportChunk", "error.reloadLark"].every((k) => new RegExp(`"${k.replace(".", "\\.")}": \\{\\s*en: "[^"]+",\\s*vi: "[^"]+"`).test(shell)));
}

// Step 7 (31 Dec 2026): check the connection before clearing anything — an update while offline erases nothing.
console.log("=== offline update check: erases nothing when offline or unreachable ===");
{
  const deleted = [];
  const savedCaches = new Set(["happy-class-mate-v7", "hec-voiceprint-v1"]);
  const prevCaches = globalThis.caches;
  const prevWin = globalThis.window;
  const origDesc = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const setNavigator = (nav) => Object.defineProperty(globalThis, "navigator", { value: nav, configurable: true, writable: true });
  try {
    globalThis.caches = {
      keys: async () => [...savedCaches],
      delete: async (n) => { deleted.push(n); return savedCaches.delete(n); },
    };
    let reloads = 0;
    globalThis.window = {
      location: {
        origin: "https://hec.test",
        href: "https://hec.test/teacher/recorder",
        pathname: "/teacher/recorder",
        search: "",
        hash: "",
        reload: () => { reloads++; },
      },
    };
    setNavigator({ onLine: false });
    const clearedOfflineFlag = await C.clearAppCaches(new Error("chunk"), async () => ({ ok: true, headers: new Map([["content-type", "text/html"]]) }));
    ok("clearAppCaches erases nothing when navigator.onLine is false",
      clearedOfflineFlag === false && deleted.length === 0 && savedCaches.has("happy-class-mate-v7"));
    ok("reloadForNewVersion refuses to wipe or loop when navigator.onLine is false",
      C.reloadForNewVersion(null, 9_000_000) === false && reloads === 0 && savedCaches.has("happy-class-mate-v7"));

    // Even if navigator.onLine claims true while Wi-Fi has no internet, failing the HEAD probe preserves every cache.
    setNavigator({ onLine: true });
    const clearedDeadWifi = await C.clearAppCaches(new Error("chunk"), async () => { throw new TypeError("Failed to fetch"); });
    ok("clearAppCaches erases nothing when the server cannot be reached",
      clearedDeadWifi === false && deleted.length === 0 && savedCaches.has("happy-class-mate-v7"));

    // When the server answers 200 HTML to the live probe, the app cache is refreshed while hec-* feature caches survive.
    const probeCalls = [];
    const clearedOnline = await C.clearAppCaches(new Error("chunk"), async (url, init) => {
      probeCalls.push({ url: String(url), method: init?.method, cache: init?.cache });
      return { ok: true, status: 200, headers: new Map([["content-type", "text/html; charset=utf-8"]]) };
    });
    ok("clearAppCaches checks connection first via HEAD /index.html?__hec_online=1 and only then clears non-hec-* caches",
      clearedOnline === true && probeCalls[0]?.method === "HEAD" && probeCalls[0]?.cache === "no-store"
      && !savedCaches.has("happy-class-mate-v7") && savedCaches.has("hec-voiceprint-v1"));
  } finally {
    if (prevCaches === undefined) delete globalThis.caches; else globalThis.caches = prevCaches;
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
    if (origDesc) Object.defineProperty(globalThis, "navigator", origDesc);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
