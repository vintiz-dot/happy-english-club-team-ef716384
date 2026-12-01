// Sign-in speed (Project Aurelia checkpoint 9, KNOWN_ISSUES A41).
// 1. scripts/vite/preload-sign-in.mjs: which files it preloads, and the inline script's rule (which addresses).
// 2. The sign-in path no longer needs framer-motion: Auth.tsx, UnderlineTabs.tsx and AuthMark.tsx import none,
//    and the mascot (PipImage, which does) is loaded lazily, on wide screens only.
// Pure: no database, no browser. The script is run in node:vm with a made-up location, localStorage and document.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { signInPreloads, signInPreloadScript, preloadSignIn } from "../vite/preload-sign-in.mjs";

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
const script = signInPreloadScript(["assets/Auth-A.js", "assets/ui-U.js"]);
function run(pathname, storage = {}) {
  const added = [];
  const keys = Object.keys(storage);
  const ctx = {
    location: { pathname },
    localStorage: { length: keys.length, key: (i) => keys[i] ?? null },
    document: {
      createElement: () => ({}),
      head: { appendChild: (l) => added.push(l) },
    },
  };
  vm.runInNewContext(script, ctx);
  return added;
}
const SESSION = { "sb-aswgmbefikhsnhogtryv-auth-token": "{}" };
eq("/auth: both files, as module preloads", run("/auth").map((l) => [l.rel, l.href, l.crossOrigin]), [["modulepreload", "/assets/Auth-A.js", ""], ["modulepreload", "/assets/ui-U.js", ""]]);
ok("/auth with a saved session still preloads (the page may be shown)", run("/auth", SESSION).length === 2);
ok("the bare address, signed out: preloads (it sends the visitor to sign-in)", run("/").length === 2);
ok("the bare address with a saved session: nothing (it goes to the person's home)", run("/").length === 2 && run("/", SESSION).length === 0);
ok("another page: nothing", run("/admin").length === 0 && run("/teacher/dashboard", SESSION).length === 0);
ok("the reset page: nothing (its own chunk)", run("/auth/reset-password").length === 0);
ok("storage that throws does not stop the page", (() => {
  const ctx = { location: { pathname: "/" }, localStorage: { get length() { throw new Error("blocked"); } }, document: { createElement: () => ({}), head: { appendChild() {} } } };
  try { vm.runInNewContext(script, ctx); return true; } catch { return false; }
})());
ok("the script is ES5 (no arrow, let, const, template string)", !/=>|\blet\b|\bconst\b|`/.test(script));
ok("a base path is honoured", signInPreloadScript(["a.js"], "/app/").includes('"/app/a.js"'));

// ---------------------------------------------------------------- 3. the plugin writes it into the page
const plugin = preloadSignIn();
const html = "<html><head><title>x</title></head><body></body></html>";
const out = plugin.transformIndexHtml.handler(html, { bundle });
ok("the plugin is build-only and runs after Vite's own html work", plugin.apply === "build" && plugin.transformIndexHtml.order === "post");
ok("the page gets one inline script in its head", (out.match(/data-hec-preload="sign-in"/g) ?? []).length === 1 && out.indexOf("data-hec-preload") < out.indexOf("</head>"));
ok("without a bundle the page is untouched", plugin.transformIndexHtml.handler(html, {}) === html);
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
