// Builds docs/project-aurelia/AGENT_ASSIGNMENTS.md from git and the files in this project folder.
// Run from the repo root: node docs/project-aurelia/registry/build-agent-assignments.mjs
// Every figure is counted from git; the roles and scopes are the lead's, written below.
import { execFileSync } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..");
const git = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const BASE = "a553c4d7";
const INTEGRATION = "claude/project-aurelia-hec-transformation-6d741d";

// scope and model of each builder branch family (the lead's assignments)
const SCOPE = [
  [/^design-system/, "T02 Design system: tokens, type, primitives in `src/components/aurelia`", "Opus"],
  [/^motion/, "T03 Motion: timing tokens, signature components in `src/components/fx`", "Opus"],
  [/^navigation/, "T11 Navigation: menu groups, reachability, breadcrumbs, family and student bars", "Opus"],
  [/^adm-home/, "T04 Admin home", "Opus"],
  [/^adm-people-classes/, "T04 Admin directories, profiles, classes (corrective)", "Opus"],
  [/^adm-people/, "T04 Admin directories and create flows", "Sonnet"],
  [/^adm-profiles/, "T04 Admin profiles", "Sonnet"],
  [/^adm-classes/, "T04 Class workspace, schedule, session dialogs", "Sonnet"],
  [/^adm-teaching/, "T04 Assignments overview, journal, Level Defence, student work", "Sonnet, r2 Opus"],
  [/^adm-sys-ops/, "T04/T08 Account, data tools, reception, automation, shell items (corrective)", "Opus"],
  [/^adm-system/, "T04 Account, users, data tools, announcements", "Sonnet"],
  [/^ops/, "T08 Reception, admissions, access cards, Stars Sync, automation", "Sonnet"],
  [/^tch-daily/, "T05 Teacher home, attendance page, register", "Opus"],
  [/^tch-grading/, "T05 Assignments and grading", "Opus"],
  [/^tch-classroom/, "T05 Class page and in-lesson tools", "Sonnet"],
  [/^tch-materials/, "T05 Materials and records", "Sonnet"],
  [/^tch-pages/, "T05 Teacher pages (corrective)", "Opus"],
  [/^fam-home/, "T06 Family home and child portrait", "Opus"],
  [/^fam-shell/, "T06 Child picker, announcements, assistant", "Sonnet"],
  [/^stu-home/, "T07 Student home in four age bands", "Opus"],
  [/^stu-doing/, "T07 Homework, record, defend, vocabulary", "Sonnet"],
  [/^stu-looking/, "T07 Lessons, reports, work, gallery and the rest", "Sonnet"],
  [/^stu-pages/, "T07 Student pages (corrective)", "Opus"],
  [/^fin-payroll-reports/, "T09 Payroll and reports (corrective)", "Opus"],
  [/^fin-tuition-pay/, "T09 Tuition and payments (corrective)", "Opus"],
  [/^fin-payroll/, "T09 Payroll screens", "Opus"],
  [/^fin-pay/, "T09 Payments, ledgers, expenditures, discounts", "Opus"],
  [/^fin-tuition/, "T09 Finance overview, tuition lists, family statement", "Opus"],
  [/^fin-reports/, "T09 Reports and Checks", "Sonnet"],
  [/^li-workspace/, "T10 Lesson workspace: data and recording panels", "Opus"],
  [/^li-integration/, "T10 Workspace mounted in the one lesson report page", "Opus"],
  [/^li-r/, "T10 Lesson Intelligence and voice (corrective)", "Opus"],
  [/^voice/, "T10 Voice recognition administration", "Opus"],
  [/^auth/, "T12 Sign-in, reset, claim, system screens", "Opus"],
  [/^qa-harness/, "T14 Preview coverage: every rebuilt page and state over a fake database", "Opus"],
];
const scopeOf = (name) => SCOPE.find(([re]) => re.test(name)) ?? [null, "(scope not recorded)", "?"];

const merged = new Set(git("branch", "--merged", INTEGRATION, "--list", "aurelia/*", "--format=%(refname:short)").split("\n").filter(Boolean));
const branches = git("branch", "--list", "aurelia/*", "--format=%(refname:short)").split("\n").filter(Boolean).sort();
const rows = branches.map((b) => {
  const name = b.replace("aurelia/", "");
  const own = git("log", "--no-merges", "--format=%h", `${b}`, "--not", ...(() => {
    // parents of the merge that brought it in, if merged: the integration side before the merge
    const m = git("log", "--merges", "--first-parent", "--format=%H %s", INTEGRATION).split("\n").find((l) => new RegExp(`Merge ${b.replace(/[/.]/g, "\\$&")}( |$)`).test(l));
    return m ? [`${m.split(" ")[0]}^1`] : [INTEGRATION];
  })()).split("\n").filter(Boolean);
  const mergeLine = git("log", "--merges", "--first-parent", "--format=%H %s", INTEGRATION).split("\n").find((l) => new RegExp(`Merge ${b.replace(/[/.]/g, "\\$&")}( |$)`).test(l));
  const files = mergeLine ? git("diff", "--name-only", `${mergeLine.split(" ")[0]}^1...${mergeLine.split(" ")[0]}^2`).split("\n").filter(Boolean) : git("diff", "--name-only", `${INTEGRATION}...${b}`).split("\n").filter(Boolean);
  const [, scope, model] = scopeOf(name);
  return { b, name, scope, model, commits: own.length, files: files.length, src: files.filter((f) => f.startsWith("src/")).length, state: mergeLine ? "merged" : merged.has(b) ? "merged" : "not merged (running or waiting)" };
});

const reviews = readdirSync(resolve(here, "..", "reviews")).filter((f) => f.endsWith(".md")).sort();
const investigations = readdirSync(resolve(here, "..", "inventory")).filter((f) => f.endsWith(".md")).sort();

const md = `# Agent assignments

Generated by \`registry/build-agent-assignments.mjs\` from git at \`${git("rev-parse", "--short", "HEAD")}\`. Commit and file counts are counted, not estimated. "Sonnet" and "Opus" are the models the lead asked for when launching each agent. Every builder worked in its own git worktree on its own branch, ran no type-check, build or suite, and never reviewed its own work; the lead (Fable) merged, checked and judged.

## Builders (${rows.length} branches)

| Branch | Scope | Model | Commits | Files changed (of them under src/) | State |
|---|---|---|---|---|---|
${rows.map((r) => `| \`${r.b}\` | ${r.scope} | ${r.model} | ${r.commits} | ${r.files} (${r.src}) | ${r.state} |`).join("\n")}

Evidence for each builder: its status file in \`status/\` (what it changed, what it did not, what it left for the lead) and its merge commit on the integration branch.

## Investigators (wave A, read-only, one document each)

${investigations.map((f) => `- \`inventory/${f}\``).join("\n")}

Their machine-readable output is in \`registry/\` and, consolidated, \`FEATURE_REGISTRY.json\`.

## Independent reviewers (read-only, one review file each; never the builder of what they judged)

${reviews.map((f) => `- \`reviews/${f}\``).join("\n")}

Each review scores from rendered screenshots of the preview and from the code, on the owner's rubric (\`REVIEW_BRIEF.md\`). Scores are in \`QUALITY_SCORECARD.md\`.

## The lead

Fable 5.2: brief and rulings for every agent, every merge, the reading of each diff near a write, a money figure or an auth call, the type-check and suite runs, the preview fixtures and screenshots, the fixes in shared files (listed in \`IMPLEMENTATION_LEDGER.md\`, integration log), and these documents.
`;
writeFileSync(resolve(here, "..", "AGENT_ASSIGNMENTS.md"), md);
console.log(rows.length, "branches;", rows.filter((r) => r.state === "merged").length, "merged;", rows.reduce((a, r) => a + r.commits, 0), "commits");
