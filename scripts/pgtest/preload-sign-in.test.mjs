// Sign-in speed (Project Aurelia checkpoint 9, KNOWN_ISSUES A41).
// 1. scripts/vite/preload-sign-in.mjs: which files it preloads, and the inline script's rule (which addresses).
// 2. The sign-in path no longer needs framer-motion: Auth.tsx, UnderlineTabs.tsx and AuthMark.tsx import none,
//    and the mascot (PipImage, which does) is loaded lazily, on wide screens only.
// Pure: no database, no browser. The script is run in node:vm with a made-up location, localStorage and document.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { signInPreloads, signInPreloadScript, signInPreloadMeta, SIGN_IN_PRELOAD_SCRIPT, preloadSignIn, appPreloads, APP_MODULE } from "../vite/preload-sign-in.mjs";

const ROOT = new URL("../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; console.log(`  FAIL  ${name}${detail ? ` :: ${detail}` : ""}`); }
};
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// ---------------------------------------------------------------- 1. the files
const chunk = (fileName, extra = {}) => ({ type: "chunk", fileName, imports: [], ...extra });
const bundle = {
  "assets/index-E.js": chunk("assets/index-E.js", { isEntry: true, facadeModuleId: "E:\\app\\src\\main.tsx", imports: ["assets/vendor-V.js"] }),
  "assets/vendor-V.js": chunk("assets/vendor-V.js"),
  "assets/Auth-A.js": chunk("assets/Auth-A.js", { facadeModuleId: "/repo/src/pages/Auth.tsx", imports: ["assets/vendor-V.js", "assets/ui-U.js"] }),
  "assets/ui-U.js": chunk("assets/ui-U.js", { imports: ["assets/tabs-T.js", "assets/vendor-V.js"] }),
  "assets/tabs-T.js": chunk("assets/tabs-T.js", { imports: ["assets/ui-U.js"] }),
  "assets/Admin-X.js": chunk("assets/Admin-X.js", { facadeModuleId: "/repo/src/pages/Admin.tsx", imports: ["assets/big-B.js"] }),
  "assets/big-B.js": chunk("assets/big-B.js"),
  "assets/index-C.css": { type: "asset", fileName: "assets/index-C.css" },
};
eq("the Auth chunk and what it imports, minus the entry's own", signInPreloads(bundle).sort(), ["assets/Auth-A.js", "assets/tabs-T.js", "assets/ui-U.js"]);
ok("a Windows module path is found too", signInPreloads({ ...bundle, "assets/Auth-A.js": { ...bundle["assets/Auth-A.js"], facadeModuleId: "E:\\repo\\src\\pages\\Auth.tsx" } }).includes("assets/Auth-A.js"));
eq("no Auth chunk: nothing", signInPreloads({ "assets/index-E.js": bundle["assets/index-E.js"] }), []);
eq("no bundle (dev server): nothing", signInPreloads(undefined), []);
ok("an import cycle ends", signInPreloads(bundle).length === 3);

// ---------------------------------------------------------------- 2. the script's rule
// The script reads the file list from <meta name="hec-sign-in-preload"> (R10-LI-AUTH Major 1: its text must not change
// between builds, so the Content-Security-Policy can pin its hash).
const script = signInPreloadScript();
const FILES = "/assets/Auth-A.js,/assets/ui-U.js";
const APP = "/assets/boot-B.js,/assets/vendor-V.js";
// `app`: the build's app list (C16), null = no such meta. `layer`: the build put the HTML first paint into the page.
function run(pathname, storage = {}, meta = FILES, { app = null, layer = false } = {}) {
  const added = [];
  const keys = Object.keys(storage);
  const metas = { "hec-sign-in-preload": meta, "hec-app-preload": app, "hec-first-paint": layer ? "on" : null };
  const ctx = {
    location: { pathname },
    localStorage: { length: keys.length, key: (i) => keys[i] ?? null, getItem: () => null },
    window: {},
    document: {
      documentElement: { setAttribute() {}, hasAttribute: () => false, classList: { add() {} } },
      createElement: () => ({}),
      head: { appendChild: (l) => added.push(l) },
      querySelector: (sel) => {
        const name = (sel.match(/^meta\[name="([^"]+)"\]$/) ?? [])[1];
        return name && metas[name] != null ? { getAttribute: () => metas[name] } : null;
      },
    },
  };
  vm.runInNewContext(script, ctx);
  return added;
}
const SESSION = { "sb-aswgmbefikhsnhogtryv-auth-token": "{}" };
eq("/auth: both files, as module preloads", run("/auth").map((l) => [l.rel, l.href, l.crossOrigin]), [["modulepreload", "/assets/Auth-A.js", ""], ["modulepreload", "/assets/ui-U.js", ""]]);
ok("/auth with a saved session still preloads (the page may be shown)", run("/auth", SESSION).length === 2);
ok("the bare address, signed out: preloads (it sends the visitor to sign-in)", run("/").length === 2);
ok("the bare address with a saved session: no sign-in chunks (it goes to the person's home)", run("/").length === 2 && run("/", SESSION).length === 0);
ok("another page: no sign-in chunks", run("/admin").length === 0 && run("/teacher/dashboard", SESSION).length === 0);
ok("the reset page: no sign-in chunks (its own chunk)", run("/auth/reset-password").length === 0);
ok("no meta tag (a dev build): nothing, no error", run("/auth", {}, null).length === 0);
ok("an empty list: nothing", run("/auth", {}, "").length === 0);
ok("storage that throws does not stop the page", (() => {
  const ctx = { location: { pathname: "/" }, localStorage: { get length() { throw new Error("blocked"); } }, document: { createElement: () => ({}), head: { appendChild() {} }, querySelector: () => null } };
  try { vm.runInNewContext(script, ctx); return true; } catch { return false; }
})());
// C16 (A41): the entry (src/main.tsx) is tiny and imports the app (src/boot.tsx). Where the HTML first paint is shown,
// the script preloads NOTHING: the entry preloads sign-in's chunks and imports the app one frame after the layer is
// painted (src/lib/firstPaint.ts, afterFirstPaint; held in sign-in-first-paint.test.mjs). Everywhere else the script
// preloads the app at once, as the entry's own tag used to fetch it, and on sign-in sign-in's chunks too.
const hrefs = (l) => l.map((x) => x.href);
eq("/auth, signed out, the layer in the page: nothing now (the entry does it after the first paint)", hrefs(run("/auth", {}, FILES, { app: APP, layer: true })), []);
eq("the bare address, signed out, the layer in the page: nothing now either", hrefs(run("/", {}, FILES, { app: APP, layer: true })), []);
eq("/auth with a saved session (no layer shown): the app and sign-in's chunks at once", hrefs(run("/auth", SESSION, FILES, { app: APP, layer: true })), ["/assets/boot-B.js", "/assets/vendor-V.js", "/assets/Auth-A.js", "/assets/ui-U.js"]);
eq("another page: the app at once, not sign-in's chunks", hrefs(run("/admin", SESSION, FILES, { app: APP, layer: true })), ["/assets/boot-B.js", "/assets/vendor-V.js"]);
eq("the bare address with a saved session: the app at once", hrefs(run("/", SESSION, FILES, { app: APP, layer: true })), ["/assets/boot-B.js", "/assets/vendor-V.js"]);
eq("the reset page: the app at once (its own chunk follows)", hrefs(run("/auth/reset-password", {}, FILES, { app: APP, layer: true })), ["/assets/boot-B.js", "/assets/vendor-V.js"]);
eq("a build without the layer: /auth signed out preloads as before (app, then sign-in)", hrefs(run("/auth", {}, FILES, { app: APP })), ["/assets/boot-B.js", "/assets/vendor-V.js", "/assets/Auth-A.js", "/assets/ui-U.js"]);
ok("no link is held back by a fetch-priority hint any more (they start after the first paint, or at once off sign-in)", run("/admin", SESSION, FILES, { app: APP }).every((x) => !("fetchPriority" in x)));
// The app's list: its chunk and imports, minus the entry's; sign-in's list leaves the app's files out (the entry's
// import of the app preloads those itself).
{
  const split = {
    "assets/index-E.js": chunk("assets/index-E.js", { isEntry: true, facadeModuleId: "/repo/src/main.tsx", imports: ["assets/tiny-T.js"], dynamicImports: ["assets/boot-B.js"] }),
    "assets/tiny-T.js": chunk("assets/tiny-T.js"),
    "assets/boot-B.js": chunk("assets/boot-B.js", { facadeModuleId: "E:\\repo\\src\\boot.tsx", imports: ["assets/vendor-V.js", "assets/tiny-T.js"] }),
    "assets/vendor-V.js": chunk("assets/vendor-V.js"),
    "assets/Auth-A.js": chunk("assets/Auth-A.js", { facadeModuleId: "/repo/src/pages/Auth.tsx", imports: ["assets/boot-B.js", "assets/vendor-V.js", "assets/ui-U.js"] }),
    "assets/ui-U.js": chunk("assets/ui-U.js"),
  };
  eq("appPreloads: the app's chunk and what it imports, minus the entry's own", appPreloads(split).sort(), ["assets/boot-B.js", "assets/vendor-V.js"]);
  eq("signInPreloads: sign-in's own chunks only, not the app's", signInPreloads(split).sort(), ["assets/Auth-A.js", "assets/ui-U.js"]);
  eq("no app chunk (an older build): no app list", appPreloads(bundle), []);
  // As Rollup really writes it: src/boot.tsx exports nothing, so its chunk has no facade id, only the module list.
  const real = { ...split, "assets/boot-B.js": chunk("assets/boot-B.js", { facadeModuleId: null, isDynamicEntry: true, moduleIds: ["E:/repo/src/App.tsx", "E:/repo/src/boot.tsx"], imports: ["assets/vendor-V.js", "assets/tiny-T.js"] }) };
  eq("the app's chunk is found by its module list when it has no facade id", appPreloads(real).sort(), ["assets/boot-B.js", "assets/vendor-V.js"]);
  eq("and sign-in's list still leaves it out", signInPreloads(real).sort(), ["assets/Auth-A.js", "assets/ui-U.js"]);
  ok("the app is src/boot.tsx", APP_MODULE === "/src/boot.tsx");
}
ok("the script is ES5 (no arrow, let, const, template string)", !/=>|\blet\b|\bconst\b|`/.test(script));
ok("the script is the same text whatever the files (one hash for every build)", signInPreloadScript() === SIGN_IN_PRELOAD_SCRIPT && !/assets\//.test(script));
ok("a base path is honoured in the meta", signInPreloadMeta(["a.js"], "/app/").includes('content="/app/a.js"'));
ok("the meta escapes quotes", !signInPreloadMeta(['a".js']).includes('a".js'));

// The Content-Security-Policy pins the script's hash (public/_headers, script-src); without it the policy reports, and
// once enforced blocks, the preload on every page.
const sha = "sha256-" + createHash("sha256").update(SIGN_IN_PRELOAD_SCRIPT, "utf8").digest("base64");
const headers = read("public/_headers");
const policy = headers.split(/\r?\n/).find((l) => /Content-Security-Policy(-Report-Only)?:/.test(l)) ?? "";
ok(`public/_headers' script-src allows the preload script (${sha})`, policy.includes(`'${sha}'`) && /script-src [^;]*'sha256-/.test(policy));
ok("the policy line stays under Cloudflare's 2,000 characters", policy.length < 2000, String(policy.length));

// ---------------------------------------------------------------- 3. the plugin writes it into the page
const plugin = preloadSignIn();
const html = "<html><head><title>x</title></head><body></body></html>";
const out = await plugin.transformIndexHtml.handler(html, { bundle });
ok("the plugin is build-only and runs after Vite's own html work", plugin.apply === "build" && plugin.transformIndexHtml.order === "post");
ok("the page gets one inline script in its head", (out.match(/data-hec-preload="sign-in"/g) ?? []).length === 1 && out.indexOf("data-hec-preload") < out.indexOf("</head>"));
ok("the meta comes before the script, with this build's files", out.indexOf('name="hec-sign-in-preload"') > 0 && out.indexOf('name="hec-sign-in-preload"') < out.indexOf("data-hec-preload") && out.includes('content="/assets/Auth-A.js,'));
ok("the script written into the page is exactly the hashed text", out.includes(`<script data-hec-preload="sign-in">${SIGN_IN_PRELOAD_SCRIPT}</script>`));
ok("without a bundle the page is untouched", (await plugin.transformIndexHtml.handler(html, {})) === html);
// C16: the script sits BEFORE the entry's tag (Vite links the stylesheet after it): after a stylesheet, a browser runs
// an inline script only once that stylesheet is in, and the app's preloads would wait for it.
{
  const withEntry = '<html><head><title>x</title>\n    <script type="module" crossorigin src="/assets/index-E.js"></script>\n    <link rel="stylesheet" crossorigin href="/assets/index-C.css">\n  </head><body></body></html>';
  const o = await plugin.transformIndexHtml.handler(withEntry, { bundle });
  ok("the metas and the script go before the entry's tag and the stylesheet", o.indexOf("data-hec-preload") > 0 && o.indexOf("data-hec-preload") < o.indexOf('src="/assets/index-E.js"') && o.indexOf('name="hec-app-preload"') < o.indexOf("data-hec-preload") && o.indexOf("data-hec-preload") < o.indexOf("index-C.css"));
  ok("the entry's tag and the stylesheet are kept as they were", o.includes('<script type="module" crossorigin src="/assets/index-E.js"></script>') && o.includes('<link rel="stylesheet" crossorigin href="/assets/index-C.css">') && !o.includes("fetchpriority"));
  ok("no layer in this page: no first-paint meta, so the script never marks it", !o.includes('<meta name="hec-first-paint"'));
  ok("the bare address's page is listed for the entry (hec-home-preload)", o.includes('<meta name="hec-home-preload"'));
  const withIndex = { ...bundle, "assets/Index-I.js": chunk("assets/Index-I.js", { facadeModuleId: "/repo/src/pages/Index.tsx", imports: ["assets/vendor-V.js", "assets/loading-L.js"] }), "assets/loading-L.js": chunk("assets/loading-L.js") };
  const oi = await plugin.transformIndexHtml.handler(withEntry, { bundle: withIndex });
  ok("its own chunks, minus the entry's", oi.includes('<meta name="hec-home-preload" content="/assets/Index-I.js,/assets/loading-L.js">'));
}
ok("vite.config.ts uses it", /preloadSignIn\(\)/.test(read("vite.config.ts")) && /from "\.\/scripts\/vite\/preload-sign-in\.mjs"/.test(read("vite.config.ts")));

// ---------------------------------------------------------------- 4. no animation library on the sign-in path
const noFramer = (f) => !/from "framer-motion"/.test(read(f));
ok("Auth.tsx imports no framer-motion", noFramer("src/pages/Auth.tsx"));
ok("Auth.tsx fades with Web Animations, not on first paint", /el\.animate\(\[\{ opacity: 0 \}, \{ opacity: 1 \}\]/.test(read("src/pages/Auth.tsx")) && /if \(!switched\.current \|\| level === "off"\) return;/.test(read("src/pages/Auth.tsx")));
ok("UnderlineTabs imports no framer-motion", noFramer("src/components/aurelia/UnderlineTabs.tsx"));
const tabs = read("src/components/aurelia/UnderlineTabs.tsx");
ok("UnderlineTabs: the underline moves with a FLIP within the tab budget", /line\.animate\(/.test(tabs) && /motionDur\.tab \* 1000/.test(tabs));
ok("UnderlineTabs: still under motion off or a reduced-motion device", /const still = level === "off" \|\| locked;/.test(tabs) && /if \(!from \|\| still/.test(tabs));
const mark = read("src/components/auth/AuthMark.tsx");
ok("AuthMark loads PipImage lazily", /lazy\(\(\) => import\("@\/components\/fx\/PipImage"\)/.test(mark) && !/^import \{ PipImage \}/m.test(mark));
ok("AuthMark renders it only from lg (the brand side), with a box of his size first", /\(min-width: 1024px\)/.test(mark) && /if \(!wide\) return box;/.test(mark) && /fallback=\{box\}/.test(mark));
ok("the brand side still appears at lg", /hidden[^"]*lg:flex/.test(read("src/components/auth/AuthFrame.tsx")));

console.log(`\npreload-sign-in: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
