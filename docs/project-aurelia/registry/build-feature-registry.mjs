// Builds docs/project-aurelia/FEATURE_REGISTRY.json from the five inventory registries in this folder.
// Run from the repo root: node docs/project-aurelia/registry/build-feature-registry.mjs
//
// What is copied and what is worked out:
//   - every inventory field is copied as the investigators wrote it on 29 Nov 2026, BEFORE any change
//     (`status`, `states`, `ivory`, `design_notes`, `reachable_without_url` describe the app as it was);
//   - `reachable_now` is worked out from the code as it stands: the role's visible navigation
//     (src/lib/navGraph.ts) plus the contextual and public pages the reachability test names
//     (scripts/pgtest/navigation-reachability.test.mjs holds the same lists; they are read from it);
//   - `aurelia.packages` is worked out from git: the merged aurelia/* branches whose changed files
//     include one of the feature's `components`;
//   - `aurelia.reviews` names the independent review files for those packages.
// Nothing here is a score or a pass: scores are in QUALITY_SCORECARD.md.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..");
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();

// ---- inventory -------------------------------------------------------------------------------------------
const SOURCES = ["A2-admin", "A3-finance-ops", "A4-teacher", "A5-family-student-auth", "A6-lesson-intelligence"];
const seen = new Set();
const features = [];
for (const s of SOURCES) {
  for (const f of JSON.parse(readFileSync(join(here, `${s}.json`), "utf8"))) {
    // five ids were used by two investigators; the later file's entry gets its source as a prefix
    const id = seen.has(f.id) ? `${s.split("-")[0]}:${f.id}` : f.id;
    seen.add(id);
    features.push({ ...f, id, inventory_source: s });
  }
}

// ---- reachability as the code stands ----------------------------------------------------------------------
const tmp = mkdtempSync(join(tmpdir(), "aurelia-registry-"));
const out = await build({ entryPoints: [resolve(repo, "src/lib/navGraph.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
writeFileSync(join(tmp, "navGraph.mjs"), out.outputFiles[0].text);
const G = await import(pathToFileURL(join(tmp, "navGraph.mjs")).href);
const test = readFileSync(resolve(repo, "scripts/pgtest/navigation-reachability.test.mjs"), "utf8");
const literal = (name) => {
  const start = test.indexOf(`const ${name} = {`);
  if (start < 0) throw new Error(`reachability test: ${name} not found`);
  let i = test.indexOf("{", start), depth = 0, inStr = null;
  for (let j = i; j < test.length; j++) {
    const c = test[j];
    if (inStr) { if (c === "\\") j++; else if (c === inStr) inStr = null; continue; }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "/" && test[j + 1] === "/") { j = test.indexOf("\n", j); continue; }
    if (c === "{") depth++;
    if (c === "}" && --depth === 0) return new Function(`return (${test.slice(i, j + 1)});`)();
  }
  throw new Error(`reachability test: ${name} not closed`);
};
const PUBLIC = literal("PUBLIC"), CONTEXT = literal("CONTEXT");
const ROLES = ["admin", "teacher", "student", "family"];
const NOT_FOR = literal("NOT_FOR");
// the same options the test walks: a pilot teacher; every student band with a Picture Reader set switched on
const OPTS = { admin: [{}], teacher: [{ pilot: true }], student: ["early", "young", "junior", "teen"].map((band) => ({ band, pictureReader: true })), family: [{}] };
const menu = Object.fromEntries(ROLES.map((r) => [r, new Set(OPTS[r].flatMap((o) => [...G.navRoutes(r, o)]))]));
const same = (pattern, route) => {
  const a = pattern.split("/").filter(Boolean), b = route.split("/").filter(Boolean);
  return a.length === b.length && a.every((x, i) => x.startsWith(":") || b[i].startsWith(":") || x === b[i]);
};
// An inventory `route` may name several pages or carry a note ("/students /families", "/x (Create tab)",
// "/a -> /b"): every token that starts with "/" is tried, and the best answer per role is kept.
const reachOne = (r, role) => {
  if ([...menu[role]].some((p) => same(p, r))) return "menu";
  const k = Object.keys(CONTEXT[role] || {}).find((p) => same(p, r));
  if (k) return `context: ${CONTEXT[role][k]}`;
  const n = Object.keys(NOT_FOR[role] || {}).find((p) => same(p, r));
  return n ? `served elsewhere: ${NOT_FOR[role][n]}` : "not offered";
};
const reach = (route, roles) => {
  const tokens = [...String(route || "").matchAll(/(?:^|[\s(>])(\/[^\s,()]*)/g)].map((m) => G.routeOf(m[1]));
  if (!tokens.length) return null; // no page of its own (a component, a dead file, "(none)")
  const pub = tokens.map((r) => Object.keys(PUBLIC).find((p) => same(p, r))).find(Boolean);
  if (pub) return { how: "public", by: PUBLIC[pub] };
  const per = {};
  for (const role of (roles || []).filter((x) => ROLES.includes(x))) {
    const answers = tokens.map((r) => reachOne(r, role));
    per[role] = answers.find((x) => x === "menu") ?? answers.find((x) => x !== "not offered") ?? "not offered";
  }
  return Object.keys(per).length ? { how: "by role", roles: per } : null;
};

// ---- which merged package touched which file ---------------------------------------------------------------
const merges = git("log", "--merges", "--first-parent", "--format=%H %s").split("\n")
  .map((l) => /^(\w+) Merge (aurelia\/[\w-]+)/.exec(l)).filter(Boolean)
  .map(([, sha, branch]) => ({ sha, branch, files: new Set(git("diff", "--name-only", `${sha}^1...${sha}^2`).split("\n")) }));
const REVIEW_OF = [
  [/^aurelia\/adm-home/, "ADMIN-HOME"], [/^aurelia\/navigation/, "ADMIN-HOME, FAMILY-HOME, STUDENT-HOME, TEACHER-DAILY (navigation sections)"],
  [/^aurelia\/tch-daily/, "TEACHER-DAILY"], [/^aurelia\/fam-home/, "FAMILY-HOME"], [/^aurelia\/stu-home/, "STUDENT-HOME"],
  [/^aurelia\/(fin-pay$|fin-tuition|fin-tuition-pay)/, "FINANCE-TUITION"], [/^aurelia\/(fin-payroll|fin-reports)/, "FINANCE-PAYROLL-REPORTS"],
  [/^aurelia\/(adm-people|adm-profiles|adm-classes)/, "ADMIN-PEOPLE-CLASSES"], [/^aurelia\/(adm-system|adm-sys-ops|ops|adm-teaching|fam-shell)/, "ADMIN-SYSTEM-OPS"],
  [/^aurelia\/auth/, "AUTH"], [/^aurelia\/(li-|voice)/, "LESSON-INTELLIGENCE"],
  [/^aurelia\/(tch-grading|tch-classroom|tch-materials|tch-pages)/, "TEACHER-PAGES"], [/^aurelia\/(stu-doing|stu-looking|stu-pages)/, "STUDENT-PAGES"],
];
const reviewFiles = readdirSync(resolve(here, "..", "reviews"));
const reviewsFor = (branch) => {
  const hit = REVIEW_OF.find(([re]) => re.test(branch));
  if (!hit) return [];
  return hit[1].split(",").map((s) => s.trim().split(" ")[0]).flatMap((area) => reviewFiles.filter((f) => f.includes(`-${area}.md`)));
};

const tracked = new Set(git("ls-files").split(/\r?\n/));
// a component given as a folder or pattern ("src/x/**") exists when any tracked file is under it
const exists = (p) => { const base = p.replace(/\/?\*+$/, ""); return tracked.has(p) || [...tracked].some((x) => x.startsWith(base + "/") || x.startsWith(base + ".")); };
const rows = features.map((f) => {
  const comps = (f.components || []).map((c) => String(c).split(":")[0].split(" ")[0]).filter((c) => c.startsWith("src/"));
  const packages = [...new Set(merges.filter((m) => comps.some((c) => m.files.has(c))).map((m) => m.branch))].sort();
  const gone = comps.filter((c) => !exists(c));
  return {
    ...f,
    reachable_now: reach(f.route, f.roles),
    aurelia: {
      packages,
      reviews: [...new Set(packages.flatMap(reviewsFor))].sort(),
      components_removed_or_moved: gone,
    },
  };
});

const count = (fn) => rows.filter(fn).length;
const doc = {
  meta: {
    project: "Project Aurelia - HEC 2.0",
    generated_by: "docs/project-aurelia/registry/build-feature-registry.mjs",
    integration_commit: git("rev-parse", "--short", "HEAD"),
    read_this_first: [
      "status, states, ivory, design_notes and reachable_without_url are the INVENTORY of 29 Nov 2026, before any change.",
      "reachable_now and aurelia.* are worked out from the code and git history at integration_commit.",
      "A feature with no aurelia.packages was not changed by this project.",
      "No field here is a quality score or a pass; see QUALITY_SCORECARD.md.",
    ],
    counts: {
      features: rows.length,
      touched_by_a_merged_package: count((r) => r.aurelia.packages.length > 0),
      not_touched: count((r) => r.aurelia.packages.length === 0),
      with_a_page_of_their_own: count((r) => r.reachable_now),
      offered_from_a_menu_or_a_named_control_or_served_elsewhere_or_public: count((r) => r.reachable_now && (r.reachable_now.how === "public" || Object.values(r.reachable_now.roles).some((v) => v !== "not offered"))),
      page_not_offered_to_any_of_its_roles: rows.filter((r) => r.reachable_now && r.reachable_now.how === "by role" && Object.values(r.reachable_now.roles).every((v) => v === "not offered")).map((r) => `${r.id} ${r.route} (${r.status})`),
      unreachable_at_inventory: count((r) => r.reachable_without_url === false),
    },
    merged_packages: merges.map((m) => m.branch).reverse(),
  },
  features: rows,
};
writeFileSync(resolve(here, "..", "FEATURE_REGISTRY.json"), JSON.stringify(doc, null, 1) + "\n");
console.log(JSON.stringify(doc.meta.counts, null, 1));
