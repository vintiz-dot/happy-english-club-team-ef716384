// Sign-in's HTML first paint (Project Aurelia C12, KNOWN_ISSUES A41; the owner's review of checkpoint 13: LCP 2.93 s).
// 1. scripts/vite/prerender-sign-in.mjs renders the REAL sign-in page (src/pages/Auth.tsx) to HTML, in the Ivory scope,
//    with no script in it, and wraps it in an inert, hidden-from-assistive-technology layer.
// 2. preload-sign-in.mjs puts that layer into the built index.html, before #root, once.
// 3. The inline head script marks the page only for a signed-out visitor on the sign-in address, and gives the layer
//    the theme the page will choose a moment later (so a dark phone never sees a light flash).
// 4. The app removes the layer: the sign-in frame when it mounts, any other page, the error and offline screens.
// Pure apart from one esbuild bundle of the page: no database, no browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { renderSignInHtml, firstPaintBlock, FIRST_PAINT_ID } from "../vite/prerender-sign-in.mjs";
import { preloadSignIn, SIGN_IN_PRELOAD_SCRIPT } from "../vite/preload-sign-in.mjs";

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
ok("the layer is inert and hidden from assistive technology (the real page replaces it before use)", /^<div [^>]*\binert\b/.test(block) && /^<div [^>]*aria-hidden="true"/.test(block));
ok("the layer is in the Ivory scope so its tokens resolve before the app sets the theme", /^<div [^>]*data-hec-theme="ivory"/.test(block));
let threw = false;
try { firstPaintBlock("<p>x</p><script>alert(1)</script>"); } catch { threw = true; }
ok("a script in the render is refused", threw);

const chunk = (fileName, extra = {}) => ({ type: "chunk", fileName, imports: [], ...extra });
const bundle = {
  "assets/index-E.js": chunk("assets/index-E.js", { isEntry: true, facadeModuleId: "/repo/src/main.tsx" }),
  "assets/Auth-A.js": chunk("assets/Auth-A.js", { facadeModuleId: "/repo/src/pages/Auth.tsx" }),
};
const page = '<html><head><title>x</title></head><body>\n    <div id="root"></div>\n  </body></html>';
const plugin = preloadSignIn();
plugin.configResolved({ base: "/", root: ROOT });
console.error = (...a) => { if (!String(a[0]).includes("useLayoutEffect does nothing on the server")) quiet(...a); };
let built = "";
try { built = await plugin.transformIndexHtml.handler(page, { bundle }); } finally { console.error = quiet; }
ok("the build puts the layer into index.html once", (built.match(/id="hec-first-paint"/g) ?? []).length === 1);
ok("the layer comes before #root and after the head", built.indexOf('id="hec-first-paint"') > built.indexOf("</head>") && built.indexOf('id="hec-first-paint"') < built.indexOf('<div id="root">'));
const off = await preloadSignIn({ firstPaint: false }).transformIndexHtml.handler(page, { bundle });
ok("firstPaint: false keeps the old output (no layer)", !off.includes("hec-first-paint\"") && off.includes("data-hec-preload"));
ok("no bundle (dev server): untouched", (await preloadSignIn().transformIndexHtml.handler(page, {})) === page);

// ---------------------------------------------------------------- 3. the head script: when, and which theme
const SESSION = { "sb-aswgmbefikhsnhogtryv-auth-token": "{}" };
function run(pathname, { storage = {}, prefersDark = false, bootDecided = false, bootDark = false } = {}) {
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
    document: { documentElement: de, createElement: () => ({}), head: { appendChild() {} }, querySelector: () => null },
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
ok("dropFirstPaint removes the layer AND the mark", /getElementById\(FIRST_PAINT_ID\)\?\.remove\(\)/.test(fp) && /removeAttribute\("data-hec-first-paint"\)/.test(fp));
ok("the layer stands only for /auth, /auth/ and the bare address", /pathname === "\/auth" \|\| pathname === "\/auth\/" \|\| pathname === "\/"/.test(fp));
const frame = read("src/components/auth/AuthFrame.tsx");
ok("the sign-in frame removes it in a layout effect (before the browser paints the real page)", /useLayoutEffect\(\(\) => \{\s*dropFirstPaint\(\);\s*\}, \[\]\)/.test(frame));
const app = read("src/App.tsx");
ok("App mounts the guard inside the router and the sign-in state", /<BrowserRouter>\s*<AuthProvider>\s*<FirstPaintGuard \/>/.test(app));
const guard = (app.match(/function FirstPaintGuard\(\) \{[\s\S]*?\r?\n\}/) ?? [""])[0];
ok("the guard drops it on any other page, and for anyone signed in (the role-less screen at the bare address)", /if \(user \|\| !isFirstPaintPath\(pathname\)\) dropFirstPaint\(\);/.test(guard) && /const \{ user \} = useAuth\(\);/.test(guard));
ok("and never lets the inert layer outstay its page: dropped 15 s after the app runs", /setTimeout\(dropFirstPaint, 15_000\)/.test(guard) && /clearTimeout/.test(guard));
ok("the error screen is never hidden under it", /componentDidCatch\([^)]*\) \{\s*(\/\/[^\n]*\n\s*)*dropFirstPaint\(\);/.test(read("src/components/ErrorBoundary.tsx")));
ok("the offline screen is never hidden under it", /useLayoutEffect\(\(\) => \{\s*dropFirstPaint\(\);\s*\}, \[\]\)/.test(read("src/components/OfflineFallback.tsx")));
const css = read("src/index.css");
ok("index.css hides the layer by default", /#hec-first-paint \{\s*display: none;\s*\}/.test(css));
ok("no tap reaches the copy even where `inert` is unknown (Safari before 15.5)", /html\[data-hec-first-paint\] #hec-first-paint \{[^}]*pointer-events: none;/.test(css));
ok("and shows it over the app only while the mark is on <html>", /html\[data-hec-first-paint\] #hec-first-paint \{[^}]*display: block;[^}]*position: fixed;[^}]*inset: 0;[^}]*z-index: 2147483000;/.test(css));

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
