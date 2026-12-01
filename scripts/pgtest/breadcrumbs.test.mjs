// Every breadcrumb opens a page that exists (owner, 23 Nov 2026: "many
// breadcrumbs give a 404").
//
// The trail is built by src/lib/breadcrumbs.ts (AdminTopBar renders it). This
// reads the real <Route path>s out of src/App.tsx, builds the trail of every
// route (and of the admin tabs), and fails when a crumb links to a URL no
// route matches - or when the module's own route list drifts from App.tsx,
// or when another file starts drawing breadcrumb links of its own.
import { build } from "esbuild";
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/breadcrumbs.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "breadcrumbs-")), "module.mjs");
writeFileSync(file, out.outputFiles[0].text);
const B = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

// The routes as App.tsx declares them.
const app = readFileSync(resolve(repo, "src/App.tsx"), "utf8");
const routes = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "*");
ok("App.tsx declares routes", routes.length > 30, String(routes.length));
const missing = routes.filter((r) => !B.APP_ROUTES.includes(r)), extra = B.APP_ROUTES.filter((r) => !routes.includes(r));
eq("breadcrumbs.ts lists exactly App.tsx's routes (add a new page to APP_ROUTES)", { missing, extra }, { missing: [], extra: [] });

// An independent matcher (not the module's): the test must not trust the code it tests.
const matches = (href) => {
  const segs = href.split(/[?#]/)[0].split("/").filter(Boolean);
  return routes.some((r) => { const rs = r.split("/").filter(Boolean); return rs.length === segs.length && rs.every((x, i) => x.startsWith(":") || x === segs[i]); });
};
const sample = (r) => r.replace(/:[^/]+/g, "4b489a92-59f0-4878-b866-5b3aa48715fe");

const broken = [];
for (const r of routes) {
  for (const tab of [null, "classes", "finance", "payroll", "stars-sync"]) {
    const crumbs = B.buildCrumbs(sample(r), tab);
    for (const c of crumbs) if (c.href && !matches(c.href)) broken.push(`${sample(r)}${tab ? "?tab=" + tab : ""} -> ${c.label} (${c.href})`);
    if (crumbs.length && crumbs[crumbs.length - 1].href) broken.push(`${r}: the last crumb (this page) is a link`);
  }
}
eq("no crumb on any page links to a URL without a route", broken, []);
eq("every stand-in parent page is a route", Object.entries(B.PARENT_PAGES).filter(([, to]) => !matches(to)), []);

// The trails the owner met.
eq("enrolment changes uses its menu name", B.buildCrumbs("/classes/", null), [{ label: "Enrolment changes" }]);
eq("a teacher's class: Teacher goes home; Classes is plain text (no list of classes to go to)", B.buildCrumbs("/teacher/classes/abc-1234567890abcdef1234", null).map((c) => c.href ?? null), ["/teacher/dashboard", null, null]);
eq("an admin's class: Admin, then Classes on the classes tab", B.buildCrumbs("/admin/classes/abc-1234567890abcdef1234", null).map((c) => c.href ?? null), ["/admin", "/admin?tab=classes", null]);
eq("a lesson report: back to the list of lesson reports", B.buildCrumbs("/teacher/lesson-report/abc-1234567890abcdef1234", null).map((c) => c.href ?? null), ["/teacher/dashboard", "/teacher/class-reports", null]);
// R2-LESSON-INTELLIGENCE F12: an admin on a page under /teacher starts from the admin's Home, not "Teacher".
eq("an admin's lesson report: Home (admin), then the list", B.buildCrumbs("/teacher/lesson-report/abc-1234567890abcdef1234", null, "", undefined, "admin").map((c) => [c.label, c.href ?? null]), [["Home", "/admin"], ["Lesson report", "/teacher/class-reports"], ["Detail", null]]);
eq("a teacher's lesson report keeps Teacher", B.buildCrumbs("/teacher/lesson-report/abc-1234567890abcdef1234", null, "", undefined, "teacher").map((c) => c.label)[0], "Teacher");
eq("a lesson's highlights: under the list of lesson reports", B.buildCrumbs("/teacher/lesson-highlights/abc-1234567890abcdef1234", null, "", undefined, "teacher").map((c) => [c.label, c.href ?? null]), [["Teacher", "/teacher/dashboard"], ["Lesson highlights", "/teacher/class-reports"], ["Detail", null]]);
eq("a level with no page is plain text", B.buildCrumbs("/watch/sometoken", null).map((c) => c.href ?? null), [null, null]);
// A page's own name stands for the id in its address (R4-ADMIN-HOME: the class page read "Detail").
eq("a class page is called by the class's name", B.buildCrumbs("/admin/classes/abc-1234567890abcdef1234", null, "", "Movers Sparks").map((c) => c.label), ["Home", "Classes", "Movers Sparks"]);
eq("with no name given, the id still reads Detail", B.buildCrumbs("/admin/classes/abc-1234567890abcdef1234", null).at(-1).label, "Detail");
eq("a page that passes its kind as its title does not repeat it for the id", B.buildCrumbs("/teacher/lesson-report/abc-1234567890abcdef1234", null, "", "Lesson report").map((c) => c.label).filter((l) => l === "Lesson report").length, 1);
eq("the shell's page title is the name too", B.pageTitle("/students/abc-1234567890abcdef1234", "", "Nguyễn Gia Hân"), "Nguyễn Gia Hân");
eq("a student's tuition: Students and the student link, the page does not", B.buildCrumbs("/students/abc-1234567890abcdef1234/tuition", null).map((c) => c.href ?? null), ["/students", "/students/abc-1234567890abcdef1234", null]);
// Round 2: /admin is the admin's Home (one name per page); tabs and views the pages keep in the address are named.
eq("an admin tab is the leaf, under Home", B.buildCrumbs("/admin", "finance").map((c) => [c.label, c.href ?? null]), [["Home", "/admin"], ["Finance", null]]);
eq("every home page is one crumb, Home", ["/admin", "/teacher/dashboard", "/family/dashboard", "/student/dashboard"].map((p) => B.buildCrumbs(p, null)), [[{ label: "Home" }], [{ label: "Home" }], [{ label: "Home" }], [{ label: "Home" }]]);
eq("the admin's Overview tab is Home too", B.buildCrumbs("/admin", "overview"), [{ label: "Home" }]);
eq("a view inside a tab: Finance links back, Audit is the leaf", B.buildCrumbs("/admin", "finance", "?tab=finance&sub=audit").map((c) => [c.label, c.href ?? null]), [["Home", "/admin"], ["Finance", "/admin?tab=finance"], ["Audit", null]]);
eq("Reports > Checks", B.buildCrumbs("/admin", "reports", "?tab=reports&view=checks").map((c) => c.label), ["Home", "Reports", "Checks"]);
eq("a profile tab is named", B.buildCrumbs("/students/abc-1234567890abcdef1234", "tuition").map((c) => c.label), ["Students", "Detail", "Tuition"]);
eq("an unknown tab adds nothing", B.buildCrumbs("/students", "finance").map((c) => c.label), ["Students"]);
eq("a teacher's grading tab", B.buildCrumbs("/teacher/assignments", "grade").map((c) => c.label), ["Teacher", "Assignments", "Grade"]);
eq("page titles: one name per page", [
  B.pageTitle("/admin", ""), B.pageTitle("/admin", "?tab=overview"), B.pageTitle("/teacher/dashboard", "", "Dashboard"),
  B.pageTitle("/family/dashboard", "", "Family Dashboard"), B.pageTitle("/student/dashboard", "", "Dashboard"),
  B.pageTitle("/admin", "?tab=finance"), B.pageTitle("/student/dashboard", "?tab=schedule", "Dashboard"), B.pageTitle("/students", "", "Students"),
], ["Home", "Home", "Home", "Home", "Home", "Finance", "My classes", "Students"]); // C4: the student's own word (R7-STUDENT N6)
ok("the module's matcher agrees: /teacher is not a page", !B.isAppRoute("/teacher") && B.isAppRoute("/teacher/dashboard") && B.isAppRoute("/admin?tab=classes"));

// Nobody else draws breadcrumb links by hand: every file that renders BreadcrumbLink builds its trail with buildCrumbs.
const walk = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) ? [p] : []; });
const own = walk(resolve(repo, "src")).filter((p) => !/[\\/]components[\\/]ui[\\/]breadcrumb\.tsx$/.test(p))
  .filter((p) => { const s = readFileSync(p, "utf8"); return /<BreadcrumbLink\b/.test(s) && !/\bbuildCrumbs\(/.test(s); })
  .map((p) => p.slice(repo.length + 1));
eq("every breadcrumb trail comes from src/lib/breadcrumbs.ts", own, []);

// R10-TEACHER N3: only the LAST crumb is the current page (BreadcrumbPage, aria-current); a level with no page of its
// own is plain text. AdminTopBar draws BreadcrumbPage once per trail.
{
  const bar = readFileSync(new URL("../../src/components/AdminTopBar.tsx", import.meta.url), "utf8");
  ok("AdminTopBar: BreadcrumbPage only for the last crumb", /\) : isLast \? \(\s*<BreadcrumbPage/.test(bar) && (bar.match(/<BreadcrumbPage/g) ?? []).length === 2);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
