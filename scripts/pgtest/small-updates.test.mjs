// Run with node scripts/pgtest/small-updates.test.mjs (after npx vite build; the website workflow builds first).
//
// A small change must be a small download (owner, 2 Jan 2027, on the app being slow after every update). Measured then:
// one word changed on one page renamed 469 of 1,110 files, 13 MB; now it renames 3. This reads the ONE build in dist/
// and holds what makes that true: nothing imports from the file that lists the lazy pages, no script holds the build's
// commit or time, and every file in /assets has a hash in its name (they are kept for a year, public/_headers).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const dist = process.argv[2] ? resolve(process.argv[2]) : join(repo, "dist");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${c || !x ? "" : ` :: ${x}`}`); c ? pass++ : fail++; };
const done = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

// ---- the rules, in the source
const headers = readFileSync(join(repo, "public/_headers"), "utf8");
ok("_headers keeps /assets for a year", /^\/assets\/\*\r?\n  Cache-Control: public, max-age=31536000, immutable$/m.test(headers));
ok("a missing file in /assets has its own not-found page", existsSync(join(repo, "public/assets/404.html")));
ok("nothing else without a hash sits in public/assets", readdirSync(join(repo, "public/assets")).join() === "404.html");

// ---- the build
if (!existsSync(join(dist, "index.html"))) {
  if (process.env.CI) ok("the site was built before this suite", false, `${dist} is missing`);
  else console.log("  (no build in dist/: run npx vite build to check the built files too)");
  done();
}
const html = readFileSync(join(dist, "index.html"), "utf8");
const names = readdirSync(join(dist, "assets"));
const js = new Map(names.filter((f) => f.endsWith(".js")).map((f) => [f, readFileSync(join(dist, "assets", f), "utf8")]));
const importsOf = (f) => [...js.get(f).matchAll(/(?:\bfrom|\bimport) ?["']\.\/([^"']+\.js)["']/g)].map((m) => m[1]).filter((n) => js.has(n));
const only = (start) => { const l = [...js.keys()].filter((f) => new RegExp(`^${start}-[\\w-]{8}\\.js$`).test(f)); ok(`there is one ${start} file`, l.length === 1, l.join(" ")); return l[0]; };

const boot = only("boot"), core = only("core"), vendor = only("vendor"), start = only("start");
const entry = html.match(/<script type="module"[^>]* src="\/assets\/([^"]+\.js)"/)?.[1];
ok("the page names its entry", !!entry && js.has(entry));
const from = (target) => [...js.keys()].filter((f) => importsOf(f).includes(target));
ok("no file imports from boot", from(boot).length === 0, `${from(boot).length} do: ${from(boot).slice(0, 5).join(" ")}`);
ok("no file imports from the entry", from(entry).length === 0, from(entry).slice(0, 5).join(" "));
ok("the shared code is shared from core (the reading of imports works)", from(core).length > 50, `${from(core).length}`);
// A circle between these would break the page as it starts ("Cannot access X before initialization").
ok("start imports nothing", importsOf(start).length === 0, importsOf(start).join(" "));
ok("vendor imports at most start", importsOf(vendor).every((f) => f === start), importsOf(vendor).join(" "));
ok("core imports at most start and vendor", importsOf(core).every((f) => f === start || f === vendor), importsOf(core).join(" "));

let build = {};
try { build = JSON.parse(decodeURIComponent(html.match(/<meta name="hec-build" content="([^"]*)"/)?.[1] ?? "")); } catch { /* said below */ }
ok("the page itself says which build it is", typeof build.at === "string" && "sha" in build && "server" in build && "worker" in build, JSON.stringify(build));
const holds = (text) => (text ? [...js].filter(([, s]) => s.includes(text)).map(([f]) => f) : []);
ok("no script holds the build's time", holds(build.at).length === 0, holds(build.at).join(" "));
ok("no script holds the build's commit", holds(build.sha).length === 0, holds(build.sha).join(" "));

const bare = names.filter((f) => f !== "404.html" && !/-[\w-]{8}\.[a-z0-9]+$/.test(f));
ok("every file in /assets has a hash in its name", bare.length === 0, bare.slice(0, 5).join(" "));
done();
