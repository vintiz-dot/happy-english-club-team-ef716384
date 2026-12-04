// Sign-in's HTML first paint (Project Aurelia C12, KNOWN_ISSUES A41; the owner's review of checkpoint 13: LCP 2.93 s).
// 1. scripts/vite/prerender-sign-in.mjs renders the REAL sign-in page (src/pages/Auth.tsx) to HTML, in the Ivory scope,
//    with no script in it, and wraps it in a layer whose fields can be typed in (C17: the form is a plain block, Sign in
//    is marked, every other button is out of reach until the app is there).
// 2. preload-sign-in.mjs puts that layer into the built index.html, before #root, once.
// 3. The inline head script marks the page only for a signed-out visitor on the sign-in address, and gives the layer
//    the theme the page will choose a moment later (so a dark phone never sees a light flash).
// 4. The app removes the layer: the sign-in frame when it mounts, any other page, the error and offline screens.
// Pure apart from one esbuild bundle of the page: no database, no browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { renderSignInHtml, firstPaintBlock, FIRST_PAINT_ID } from "../vite/prerender-sign-in.mjs";
import { preloadSignIn, SIGN_IN_PRELOAD_SCRIPT, SIGN_IN_PRELOAD_META, HOME_PRELOAD_META, APP_PRELOAD_META } from "../vite/preload-sign-in.mjs";

const ROOT = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ""}`); }
};

// React's server renderer warns once per useLayoutEffect; the build filters the same line.
const quiet = console.error;
console.error = (...a) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) quiet(...a); };
let html = "";
try { html = await renderSignInHtml(ROOT); } catch (e) { ok("the sign-in page renders to HTML", false, e && e.message); }
finally { console.error = quiet; }

// ---------------------------------------------------------------- 1. the render
ok("the sign-in page renders to HTML", html.length > 2000, String(html.length));
ok("it is the real page: heading in English with Vietnamese under it", html.includes("Welcome back") && html.includes("Chào mừng bạn quay lại"));
ok("the form is there: email, password, the Sign in button", /type="email"/.test(html) && /type="password"/.test(html) && html.includes("Đăng nhập"));
ok("the access-card route is there", html.includes("Have a school access card?"));
ok("drawn in the Ivory scope: the shared field uses its Ivory recipe, not the old glass one", !/glass-sm/.test(html));
ok("no script in the render", !/<script/i.test(html));
ok("no 'undefined' or '[object Object]' leaked into the markup", !/>undefined<|\[object Object\]/.test(html));

// ---------------------------------------------------------------- 2. the layer and the plugin
const block = firstPaintBlock(html);
ok("the layer carries the id the app removes", block.startsWith(`<div id="${FIRST_PAINT_ID}"`) && FIRST_PAINT_ID === "hec-first-paint");
// C17 (A41): the app's code now starts after this is on screen, so it stands alone for a few seconds on a slow line and
// can be typed in; the real page takes what was typed (section 4c).
ok("the layer is neither inert nor hidden from assistive technology (its fields work before the app does)", !/^<div [^>]*\binert\b/.test(block) && !/^<div [^>]*aria-hidden/.test(block));
ok("its form is a plain block: Enter with no JavaScript cannot reload the page and lose what was typed", !/<form\b|<\/form>/.test(block) && /<div class="space-y-6">/.test(block));
ok("its fields are there to type in: email and password, with the page's ids", /<input[^>]*id="email"[^>]*>/.test(block) && /<input[^>]*id="password"[^>]*>/.test(block));
const buttons = block.match(/<button\b[^>]*>/g) ?? [];
const submits = buttons.filter((b) => /data-hec-submit/.test(b));
ok("exactly one button is marked as Sign in, and it is the form's submit button", submits.length === 1 && /type="submit"/.test(submits[0]), String(submits.length));
ok(
  "every other button is out of the tab order and says it is unavailable (no tap reaches it either, index.css)",
  buttons.length > 2 &&
    buttons
      .filter((b) => !/data-hec-submit/.test(b))
      .every((b) => /^<button tabindex="-1" aria-disabled="true"/.test(b) && (b.match(/tabindex=/g) ?? []).length === 1 && (b.match(/aria-disabled=/g) ?? []).length === 1),
  String(buttons.length),
);
let noSubmitThrew = false;
try { firstPaintBlock('<div><button type="button">x</button></div>'); } catch { noSubmitThrew = true; }
ok("a render without a Sign in button is refused (the build then ships no first paint)", noSubmitThrew);
ok("the layer is in the Ivory scope so its tokens resolve before the app sets the theme", /^<div [^>]*data-hec-theme="ivory"/.test(block));
let threw = false;
try { firstPaintBlock("<p>x</p><script>alert(1)</script>"); } catch { threw = true; }
ok("a script in the render is refused", threw);

const chunk = (fileName, extra = {}) => ({ type: "chunk", fileName, imports: [], ...extra });
const bundle = {
  "assets/index-E.js": chunk("assets/index-E.js", { isEntry: true, facadeModuleId: "/repo/src/main.tsx" }),
  "assets/Auth-A.js": chunk("assets/Auth-A.js", { facadeModuleId: "/repo/src/pages/Auth.tsx" }),
};
const page = '<html><head><title>x</title><script type="module" crossorigin src="/assets/index-E.js"></script></head><body>\n    <div id="root"></div>\n  </body></html>';
const plugin = preloadSignIn();
plugin.configResolved({ base: "/", root: ROOT });
console.error = (...a) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) quiet(...a); };
let built = "";
try { built = await plugin.transformIndexHtml.handler(page, { bundle }); } finally { console.error = quiet; }
ok("the build puts the layer into index.html once", (built.match(/id="hec-first-paint"/g) ?? []).length === 1);
ok("the layer comes before #root and after the head", built.indexOf('id="hec-first-paint"') > built.indexOf("</head>") && built.indexOf('id="hec-first-paint"') < built.indexOf('<div id="root">'));
ok("where the layer is, the page says so to the head script (a meta), before the script and the entry", built.includes('<meta name="hec-first-paint" content="on">') && built.indexOf('<meta name="hec-first-paint"') < built.indexOf("data-hec-preload") && built.indexOf("data-hec-preload") < built.indexOf('src="/assets/index-E.js"'));
ok("the entry's tag is left as Vite wrote it (C16: no priority hint; the entry itself waits)", built.includes('<script type="module" crossorigin src="/assets/index-E.js">') && !built.includes("fetchpriority"));
const off = await preloadSignIn({ firstPaint: false }).transformIndexHtml.handler(page, { bundle });
ok("no layer: no first-paint meta, so the script never marks the page and the entry never waits", !off.includes('<meta name="hec-first-paint"') && off.includes('<script type="module" crossorigin src="/assets/index-E.js">'));
ok("firstPaint: false keeps the old output (no layer)", !off.includes('id="hec-first-paint"') && off.includes("data-hec-preload"));
ok("no bundle (dev server): untouched", (await preloadSignIn().transformIndexHtml.handler(page, {})) === page);

// ---------------------------------------------------------------- 3. the head script: when, and which theme
const SESSION = { "sb-aswgmbefikhsnhogtryv-auth-token": "{}" };
function run(pathname, { storage = {}, prefersDark = false, bootDecided = false, bootDark = false, layerInPage = true } = {}) {
  const attrs = new Map();
  const classes = new Set();
  if (bootDecided) attrs.set("data-hec-theme", "ivory");
  if (bootDark) classes.add("dark");
  const keys = Object.keys(storage);
  const de = {
    setAttribute: (k, v) => attrs.set(k, String(v)),
    hasAttribute: (k) => attrs.has(k),
    classList: { add: (c) => classes.add(c), contains: (c) => classes.has(c) },
  };
  const ctx = {
    location: { pathname },
    localStorage: { length: keys.length, key: (i) => keys[i] ?? null, getItem: (k) => (k in storage ? storage[k] : null) },
    window: { matchMedia: (q) => ({ matches: q === "(prefers-color-scheme: dark)" && prefersDark }) },
    document: { documentElement: de, createElement: () => ({}), head: { appendChild() {} }, querySelector: (sel) => (sel === 'meta[name="hec-first-paint"]' && layerInPage ? { getAttribute: () => "on" } : null) },
  };
  vm.runInNewContext(SIGN_IN_PRELOAD_SCRIPT, ctx);
  return { mark: attrs.has("data-hec-first-paint"), dark: classes.has("dark") };
}
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
eq("/auth, signed out, light phone: shown, light", run("/auth"), { mark: true, dark: false });
eq("/auth, signed out, dark phone, first visit: shown, dark (the page's System default)", run("/auth", { prefersDark: true }), { mark: true, dark: true });
eq("a stored Light choice wins over a dark phone", run("/auth", { prefersDark: true, storage: { "hec-theme-active": "light" } }), { mark: true, dark: false });
eq("a stored Dark choice wins over a light phone", run("/auth", { storage: { "hec-theme-active": "dark" } }), { mark: true, dark: true });
eq("a stored System choice follows the phone", run("/auth", { prefersDark: true, storage: { "hec-theme-active": "system" } }), { mark: true, dark: true });
eq("an unknown stored value falls back to System", run("/auth", { storage: { "hec-theme-active": "neon" } }), { mark: true, dark: false });
eq("the boot script already decided (light): left as it is, even on a dark phone", run("/auth", { prefersDark: true, bootDecided: true }), { mark: true, dark: false });
eq("the boot script already decided (dark): left dark", run("/auth", { bootDecided: true, bootDark: true }), { mark: true, dark: true });
eq("the bare address, signed out: shown (it sends the visitor to sign-in)", run("/"), { mark: true, dark: false });
eq("/auth with a saved session: not shown (the page may move on to the person's home)", run("/auth", { storage: SESSION, prefersDark: true }), { mark: false, dark: false });
eq("the bare address with a saved session: not shown", run("/", { storage: SESSION }), { mark: false, dark: false });
eq("another page: not shown", run("/admin", { prefersDark: true }), { mark: false, dark: false });
eq("the reset page: not shown", run("/auth/reset-password"), { mark: false, dark: false });
eq("a build that has no layer in the page (its render failed): never marked, even on /auth signed out", run("/auth", { layerInPage: false, prefersDark: true }), { mark: false, dark: false });
ok("storage that throws does not stop the page", (() => {
  const de = { setAttribute() {}, hasAttribute: () => false, classList: { add() {}, contains: () => false } };
  const ctx = { location: { pathname: "/auth" }, localStorage: { get length() { throw new Error("blocked"); }, getItem() { throw new Error("blocked"); } }, window: {}, document: { documentElement: de, createElement: () => ({}), head: { appendChild() {} }, querySelector: () => null } };
  try { vm.runInNewContext(SIGN_IN_PRELOAD_SCRIPT, ctx); return true; } catch { return false; }
})());
ok("the script is still ES5", !/=>|\blet\b|\bconst\b|`|\?\.|\?\?/.test(SIGN_IN_PRELOAD_SCRIPT));
// The script mirrors IvoryScope's theme rule; these are the two facts it copies.
ok("IvoryScope's next-themes key is the one the script reads (hec-theme-active)", /storageKey="hec-theme-active"/.test(read("src/components/theme/IvoryScope.tsx")) && SIGN_IN_PRELOAD_SCRIPT.includes("'hec-theme-active'"));
ok("the page's default theme is System, as the script assumes", /export const ROLLOUT_COMPLETE = true;/.test(read("src/lib/ivoryScope.ts")) && /DEFAULT_THEME: ThemeChoice = ROLLOUT_COMPLETE \? "system" : "light"/.test(read("src/lib/ivoryScope.ts")));

// ---------------------------------------------------------------- 4. the app removes it
const fp = read("src/lib/firstPaint.ts");
ok("firstPaint.ts uses the same id", fp.includes(`export const FIRST_PAINT_ID = "${FIRST_PAINT_ID}";`));
ok("dropFirstPaint removes the layer AND the mark (run against a real DOM in 4c)", /const layer = document\.getElementById\(FIRST_PAINT_ID\);[\s\S]{0,900}layer\.remove\(\);\s*\}\s*document\.documentElement\.removeAttribute\("data-hec-first-paint"\);/.test(fp));
ok("the layer stands only for /auth, /auth/ and the bare address", /pathname === "\/auth" \|\| pathname === "\/auth\/" \|\| pathname === "\/"/.test(fp));
const frame = read("src/components/auth/AuthFrame.tsx");
ok("the sign-in frame removes it in a layout effect (before the browser paints the real page), keeping what was typed", /useLayoutEffect\(\(\) => \{\s*dropFirstPaint\(true\);\s*\}, \[\]\)/.test(frame));
const app = read("src/App.tsx");
ok("App mounts the guard inside the router and the sign-in state", /<BrowserRouter>\s*<AuthProvider>\s*<FirstPaintGuard \/>/.test(app));
const guard = (app.match(/function FirstPaintGuard\(\) \{[\s\S]*?\r?\n\}/) ?? [""])[0];
ok("the guard drops it on any other page, and for anyone signed in (the role-less screen at the bare address)", /if \(user \|\| !isFirstPaintPath\(pathname\)\) dropFirstPaint\(\);/.test(guard) && /const \{ user \} = useAuth\(\);/.test(guard));
ok("and never lets the layer outstay its page: dropped 15 s after the app runs, keeping what was typed for the sign-in page", /setTimeout\(\(\) => dropFirstPaint\(true\), 15_000\)/.test(guard) && /clearTimeout/.test(guard));
ok("removed for another page or anyone signed in, it keeps nothing typed", /if \(user \|\| !isFirstPaintPath\(pathname\)\) dropFirstPaint\(\);/.test(guard));
ok("the error screen is never hidden under it", /componentDidCatch\([^)]*\) \{\s*(\/\/[^\n]*\n\s*)*dropFirstPaint\(\);/.test(read("src/components/ErrorBoundary.tsx")));
ok("the offline screen is never hidden under it", /useLayoutEffect\(\(\) => \{\s*dropFirstPaint\(\);\s*\}, \[\]\)/.test(read("src/components/OfflineFallback.tsx")));
const css = read("src/index.css");
ok("index.css hides the layer by default", /#hec-first-paint \{\s*display: none;\s*\}/.test(css));
ok("no tap reaches the copy's other buttons", /html\[data-hec-first-paint\] #hec-first-paint \{[^}]*pointer-events: none;/.test(css));
{
  const rule = (css.match(/((?:html\[data-hec-first-paint\] #hec-first-paint [^,{]+,\s*)+html\[data-hec-first-paint\] #hec-first-paint [^,{]+)\{\s*pointer-events: auto;\s*\}/) ?? [])[1] ?? "";
  const reached = rule.split(",").map((s) => s.replace("html[data-hec-first-paint] #hec-first-paint", "").trim());
  ok("taps reach its fields, labels, links and Sign in (and nothing else)", JSON.stringify(reached) === JSON.stringify(["input", "label", "a[href]", "[data-hec-submit]"]), JSON.stringify(reached));
}
ok("its fields can be typed in on older iOS Safari (user-select text inside a user-select: none box)", /#hec-first-paint input \{\s*-webkit-user-select: text;\s*user-select: text;/.test(css));
ok("a remembered press shows the button busy, as the real one looks while it works", /#hec-first-paint \[data-hec-submit\]\[aria-busy="true"\] \{\s*opacity: 0\.5;/.test(css));
ok("and shows it over the app only while the mark is on <html>", /html\[data-hec-first-paint\] #hec-first-paint \{[^}]*display: block;[^}]*position: fixed;[^}]*inset: 0;[^}]*z-index: 2147483000;/.test(css));

// ---------------------------------------------------------------- 4b. the app starts after the first paint (C16)
// Lighthouse counts every file that finishes before the largest paint as holding it back; the app's 200 kB entry used
// to finish first, so the sign-in screen's paint waited for it (deployed LCP 2.8 s). The entry is now tiny: it keeps
// the stylesheet (a link in index.html, so the layer is styled with no JavaScript) and imports the app itself.
const main = read("src/main.tsx");
const mainCode = main.split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join("\n");
ok("main.tsx keeps the stylesheet (index.html links it, the layer is styled before any JavaScript)", /^import "\.\/index\.css";/m.test(mainCode));
ok("main.tsx imports neither React nor the app statically (the entry stays tiny)", !/from "react|from "\.\/App|import App\b/.test(mainCode) && (mainCode.match(/^import /gm) ?? []).length === 3);
ok("main.tsx imports the app only once the first paint is on screen", /afterFirstPaint\(\)\s*\.then\(\(\) => import\("\.\/boot"\)\)/.test(mainCode));
ok("the entry listens for a press of Sign in on the copy before it waits", /hookPreloadErrors\(\);\s*listenOnFirstPaint\(\);\s*afterFirstPaint\(\)/.test(mainCode));
ok("a file from an older build reloads once, as for any lazy page; otherwise the copy is taken away",/isChunkLoadError\(e\) && reloadForNewVersion\(\)/.test(mainCode) && /dropFirstPaint\(\);\s*throw e;/.test(mainCode) && /hookPreloadErrors\(\);/.test(mainCode));
const boot = read("src/boot.tsx");
ok("boot.tsx renders the app into #root", /createRoot\(document\.getElementById\("root"\)!\)\.render\(<App \/>\);/.test(boot));
ok("boot.tsx registers the service worker on the load event as before, and 5 s later when it arrives after it (its install downloads about 200 kB that would compete with sign-in's chunks)", /document\.readyState === "complete"\) window\.setTimeout\(register, SW_DELAY_AFTER_LOAD_MS\);/.test(boot) && /const SW_DELAY_AFTER_LOAD_MS = 5000;/.test(boot) && /else window\.addEventListener\("load", register\);/.test(boot));
{
  const { transform } = await import("esbuild");
  const js = (await transform(read("src/lib/firstPaint.ts"), { loader: "ts", format: "esm" })).code;
  const fpm = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
  // `paint`: the browser reports paints (PerformanceObserver "paint"); false = an older browser, which waits a frame.
  const realObserver = Object.getOwnPropertyDescriptor(globalThis, "PerformanceObserver");
  const page = ({ marked = true, layer = true, files = "/assets/Auth-A.js,/assets/ui-U.js", raf = true, paint = false, pathname = "/auth", home = "/assets/Index-I.js", app = "/assets/boot-B.js" } = {}) => {
    const links = [], frames = [], timers = [], observers = [];
    const metas = { "hec-sign-in-preload": files, "hec-home-preload": home, "hec-app-preload": app };
    globalThis.document = {
      documentElement: { hasAttribute: (k) => k === "data-hec-first-paint" && marked, removeAttribute() {} },
      getElementById: (id) => (id === FIRST_PAINT_ID && layer ? { remove() {} } : null),
      querySelector: (sel) => {
        const name = (/^meta\[name="([^"]+)"\]$/.exec(sel) ?? [])[1];
        return name && metas[name] != null ? { getAttribute: () => metas[name] } : null;
      },
      createElement: () => ({}),
      head: { appendChild: (l) => links.push(l) },
    };
    globalThis.window = { location: { pathname }, setTimeout: (f, ms) => timers.push([f, ms]), ...(raf ? { requestAnimationFrame: (f) => frames.push(f) } : {}) };
    class FakeObserver {
      static supportedEntryTypes = paint ? ["mark", "paint"] : ["mark"];
      constructor(cb) { this.cb = cb; this.opts = null; this.off = false; observers.push(this); }
      observe(o) { this.opts = o; }
      disconnect() { this.off = true; }
      report(...names) { this.cb({ getEntriesByName: (n) => names.filter((x) => x === n).map((name) => ({ name })) }); }
    }
    Object.defineProperty(globalThis, "PerformanceObserver", { value: FakeObserver, configurable: true, writable: true });
    return { links, frames, timers, observers };
  };
  const settled = async (p) => { let done = false; p.then(() => { done = true; }); for (let i = 0; i < 5; i++) await Promise.resolve(); return done; };
  // C17: the app's own file first (the longest), then sign-in's chunks.
  const AUTH_LINKS = JSON.stringify([["modulepreload", "/assets/boot-B.js", ""], ["modulepreload", "/assets/Auth-A.js", ""], ["modulepreload", "/assets/ui-U.js", ""]]);
  const linksOf = (t) => JSON.stringify(t.links.map((l) => [l.rel, l.href, l.crossOrigin]));
  try {
    let t = page({ marked: false, paint: true });
    ok("no layer shown: the app is imported at once, nothing preloaded here (the head script did)", (await settled(fpm.afterFirstPaint())) && t.links.length === 0 && t.frames.length === 0 && t.observers.length === 0);
    t = page({ layer: false, paint: true });
    ok("marked but no layer in the page: at once", await settled(fpm.afterFirstPaint()));

    // A browser that reports paints: wait for the first contentful paint as presented.
    t = page({ paint: true });
    let p = fpm.afterFirstPaint();
    ok("the layer shown: the app waits for the browser's first contentful paint (buffered: it may already be past)", !(await settled(p)) && t.observers.length === 1 && t.observers[0].opts.type === "paint" && t.observers[0].opts.buffered === true && t.frames.length === 0 && t.links.length === 0);
    t.observers[0].report("first-paint");
    ok("a first paint with nothing contentful in it is not enough", !(await settled(p)) && !t.timers.some(([, ms]) => ms === 0));
    t.observers[0].report("first-contentful-paint");
    ok("on the first contentful paint, the wait ends in the task after it", !(await settled(p)) && t.timers.some(([, ms]) => ms === 0));
    t.timers.find(([, ms]) => ms === 0)[0]();
    ok("then the app's file, then sign-in's chunks are preloaded and the app imported, and the observer let go", (await settled(p)) && linksOf(t) === AUTH_LINKS && t.observers[0].off);
    t.timers.find(([, ms]) => ms === 1000)[0]();
    ok("the safety timer that follows changes nothing (preloaded once)", t.links.length === 3);
    t = page({ paint: true });
    const bg = fpm.afterFirstPaint();
    t.timers.find(([, ms]) => ms === 1000)[0]();
    ok("a tab in the background (nothing painted): the timer starts it within a second", (await settled(bg)) && t.links.length === 3);
    {
      // The paint was already reported before the entry ran (a browser that ignores `buffered` still finds it).
      const realPerf = Object.getOwnPropertyDescriptor(globalThis, "performance");
      Object.defineProperty(globalThis, "performance", { value: { getEntriesByName: (n) => (n === "first-contentful-paint" ? [{ name: n }] : []) }, configurable: true, writable: true });
      try {
        t = page({ paint: true });
        p = fpm.afterFirstPaint();
        ok("already painted: no observer, the wait ends in the next task", t.observers.length === 0 && t.timers.some(([, ms]) => ms === 0) && !(await settled(p)));
        t.timers.find(([, ms]) => ms === 0)[0]();
        ok("and the same preloads follow", (await settled(p)) && linksOf(t) === AUTH_LINKS);
      } finally {
        if (realPerf) Object.defineProperty(globalThis, "performance", realPerf);
      }
    }
    t = page({ paint: true, pathname: "/" });
    p = fpm.afterFirstPaint();
    t.observers[0].report("first-contentful-paint");
    t.timers.find(([, ms]) => ms === 0)[0]();
    ok("the bare address also preloads its own page (Index, which sends a signed-out visitor on to sign-in)", (await settled(p)) && t.links.map((l) => l.href).join() === "/assets/boot-B.js,/assets/Index-I.js,/assets/Auth-A.js,/assets/ui-U.js");

    // An older browser: the next frame, then the task after it.
    t = page();
    p = fpm.afterFirstPaint();
    ok("no paint timing: the app waits for a frame", !(await settled(p)) && t.frames.length === 1 && t.links.length === 0 && t.observers.length === 0);
    t.frames[0]();
    ok("after the frame, the wait ends in the task after its paint (not inside the frame)", !(await settled(p)) && t.timers.some(([, ms]) => ms === 0));
    t.timers.find(([, ms]) => ms === 0)[0]();
    ok("then the same preloads and the import", (await settled(p)) && linksOf(t) === AUTH_LINKS);
    t = page({ raf: false });
    ok("neither paint timing nor frames: at once", await settled(fpm.afterFirstPaint()));
  } finally {
    delete globalThis.document;
    delete globalThis.window;
    if (realObserver) Object.defineProperty(globalThis, "PerformanceObserver", realObserver);
    else delete globalThis.PerformanceObserver;
  }
  ok("the meta names the entry reads are the ones the build writes", fpm.SIGN_IN_PRELOAD_META === SIGN_IN_PRELOAD_META && fpm.HOME_PRELOAD_META === HOME_PRELOAD_META && fpm.APP_PRELOAD_META === APP_PRELOAD_META);
}

// ---------------------------------------------------------------- 4c. what is typed on the copy carries over (C17)
// Since the app's code starts only once the copy is on screen, a person on a slow line may type into the copy. The real
// firstPaint.ts runs here against the real layer (the block above) in jsdom: what was typed, the cursor and a press of
// Sign in reach the real page; a press is only Sign in or Enter in a field (not while an input method composes a word).
{
  const { JSDOM } = await import("jsdom");
  const { transform } = await import("esbuild");
  const js = (await transform(read("src/lib/firstPaint.ts"), { loader: "ts", format: "esm" })).code;
  let n = 0;
  // A fresh copy of the module per case: it keeps what was typed between the copy going and the page taking it.
  const load = () => import("data:text/javascript;base64," + Buffer.from(`${js}\n// case ${++n}`).toString("base64"));
  const APP = '<form><input id="email" type="email"><input id="password" type="password"><button type="submit">Sign in</button></form>';
  const setup = async ({ marked = true } = {}) => {
    const dom = new JSDOM(`<!doctype html><html${marked ? ' data-hec-first-paint=""' : ""}><head></head><body>${block}<div id="root"></div></body></html>`);
    globalThis.document = dom.window.document;
    globalThis.window = dom.window;
    const fpm = await load();
    const doc = dom.window.document;
    const layer = doc.getElementById(FIRST_PAINT_ID);
    return {
      dom, doc, fpm, layer,
      field: (id) => layer.querySelector(`#${id}`),
      press: () => layer.querySelector("[data-hec-submit]").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true, cancelable: true })),
      key: (el, init) => {
        const e = new dom.window.KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
        if ("keyCode" in init) Object.defineProperty(e, "keyCode", { value: init.keyCode });
        el.dispatchEvent(e);
      },
      mountPage: () => { doc.getElementById("root").innerHTML = APP; },
      appField: (id) => doc.getElementById("root").querySelector(`#${id}`),
    };
  };
  try {
    let s = await setup();
    s.fpm.listenOnFirstPaint();
    s.field("email").value = "parent@example.com";
    s.field("password").focus();
    s.field("password").value = "secret-1";
    s.press();
    ok("a press of Sign in on the copy is remembered and the button shows it is working", s.layer.querySelector("[data-hec-submit]").getAttribute("aria-busy") === "true");
    s.mountPage();
    s.fpm.dropFirstPaint(true);
    ok("the sign-in frame takes the copy away and the mark with it", !s.doc.getElementById(FIRST_PAINT_ID) && !s.doc.documentElement.hasAttribute("data-hec-first-paint"));
    ok("the cursor moves to the same field of the real page (a phone's keyboard stays up)", s.doc.activeElement === s.appField("password"));
    eq("the page is handed what was typed, where the cursor was and the press", s.fpm.takeFirstPaintTyping(), { values: { email: "parent@example.com", password: "secret-1" }, focus: "password", submit: true });
    ok("once: a second take is empty", s.fpm.takeFirstPaintTyping() === null);

    s = await setup();
    s.fpm.listenOnFirstPaint();
    s.field("email").focus();
    s.field("email").value = "parent@example.com";
    s.mountPage();
    s.fpm.dropFirstPaint(true);
    s.fpm.dropFirstPaint(true);
    eq("typed but not sent: the values and the cursor, no press; an empty field is not handed over; a second removal changes nothing", s.fpm.takeFirstPaintTyping(), { values: { email: "parent@example.com" }, focus: "email", submit: false });

    s = await setup();
    s.fpm.listenOnFirstPaint();
    s.key(s.field("email"), { key: "Enter", isComposing: true });
    s.key(s.field("email"), { key: "Enter", keyCode: 229 });
    s.layer.querySelector('button[aria-disabled="true"]').dispatchEvent(new s.dom.window.MouseEvent("click", { bubbles: true }));
    s.key(s.layer.querySelector('button[aria-disabled="true"]'), { key: "Enter" });
    s.mountPage();
    s.fpm.dropFirstPaint(true);
    ok("Enter while an input method composes a word, a tap on another button, Enter on a button: not a press", s.fpm.takeFirstPaintTyping()?.submit === false);

    s = await setup();
    s.fpm.listenOnFirstPaint();
    s.key(s.field("password"), { key: "Enter" });
    s.mountPage();
    s.fpm.dropFirstPaint(true);
    ok("Enter in a field is a press, as in the real form", s.fpm.takeFirstPaintTyping()?.submit === true);

    s = await setup();
    s.fpm.listenOnFirstPaint();
    s.field("password").focus();
    s.field("password").value = "secret-1";
    s.press();
    s.fpm.dropFirstPaint();
    ok("removed for any other reason (another page, signed in, an error): nothing typed is kept and the cursor is not moved", s.fpm.takeFirstPaintTyping() === null && s.doc.activeElement !== s.appField("password"));

    s = await setup({ marked: false });
    s.fpm.listenOnFirstPaint();
    s.press();
    ok("no mark on the page (the copy is not shown): no listening", !s.layer.querySelector("[data-hec-submit]").hasAttribute("aria-busy"));
  } finally {
    delete globalThis.document;
    delete globalThis.window;
  }
  const auth = read("src/pages/Auth.tsx");
  ok("the sign-in page takes what was typed in a layout effect (after the frame's, before the paint)", /useLayoutEffect\(\(\) => \{\s*const t = takeFirstPaintTyping\(\);/.test(auth));
  ok("it fills the fields, and a remembered press counts only on the Sign in form", /if \(t\.values\.email\) setEmail\(t\.values\.email\);/.test(auth) && /if \(t\.values\.password && mode !== "forgot"\) setPassword\(t\.values\.password\);/.test(auth) && /if \(t\.submit && mode === "login"\) setSendTyped\(true\);/.test(auth));
  ok("the press is sent once, through the form's own submit (its checks run, a second press is not made)", /if \(!sendTyped\) return;\s*setSendTyped\(false\);[\s\S]{0,160}form\.requestSubmit\(\)/.test(auth));
}

// ---------------------------------------------------------------- 5. startup work the sign-in page does not need
// Found by a CPU profile of /auth at 4x CPU (C12): both ran in the app's entry on every first paint.
const sound = read("src/lib/soundManager.ts");
const ctor = (sound.match(/constructor\(\) \{[\s\S]*?\r?\n  \}/) ?? [""])[0];
ok("soundManager makes no audio context when it loads (about 250 ms on a slowed phone)", ctor.length > 0 && !/AudioContext|ensureContext|initContext/.test(ctor));
ok("it makes one on the first sound, which only plays after a tap", /private ensureContext\(\): AudioContext \| null/.test(sound) && (sound.match(/this\.ensureContext\(\)/g) ?? []).length === 3 && /if \(!this\.tapped\) return;/.test(sound));
const band = read("src/hooks/useAgeBand.tsx");
const bandCode = band.split(/\r?\n/).filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
ok("the age band reads Hanoi's date without a time-zone lookup (about 130 ms on a slowed phone)", !/\.tz\(/.test(bandCode) && /new Date\(Date\.now\(\) \+ 7 \* 3_600_000\)/.test(band) && /getUTCFullYear\(\)/.test(band));
const mark = read("src/components/auth/SchoolMark.tsx");
const markFile = (mark.match(/export const SCHOOL_MARK_SRC = "([^"]+)";/) ?? [])[1] ?? "";
const markBytes = (() => { try { return readFileSync(join(ROOT, "public", markFile)); } catch { return null; } })();
ok("the school mark on the screens is the small WebP copy", markFile === "/images/hec-mark-gold-180.webp" && !!markBytes && markBytes.slice(8, 12).toString() === "WEBP", markFile);
ok("and it stays small (under 20 KB; the full PNG was 60 KB)", !!markBytes && markBytes.length < 20_000, String(markBytes && markBytes.length));

console.log(`\nsign-in-first-paint: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
