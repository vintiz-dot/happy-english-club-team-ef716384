// Which Supabase edge functions a push to main must deploy (owner, 8 Dec 2026: every merged fix live without anyone
// running a command). Used by .github/workflows/deploy.yml.
//
// A function is deployed when the push changed the code it runs: a file in its own folder, or any file it imports by
// a relative path (../_lib/*.ts and what those import, followed to the end), or its own [functions.<name>] settings
// in supabase/config.toml (verify_jwt). Only what the push changed, never "everything that might differ": on 8 Dec
// 2026 main's history makes every function look changed on 5 Dec, and redeploying 80 functions at once is a risk
// nobody asked for. A deploy that fails is caught up by re-running the failed job.
//
// A function whose index.ts is empty is never deployed: it would replace the live code with nothing (generate-sessions
// is empty in the repo on 8 Dec 2026 while version 4 runs live). It is named on stderr and the exit code is 3, so the
// workflow deploys the others and then goes red with the reason.
//
//   node scripts/ci/function-deploys.mjs <before> <after>              names to deploy, one per line
//   node scripts/ci/function-deploys.mjs <before> <after> --explain    and why, to stderr
//   node scripts/ci/function-deploys.mjs --only "name name"            the named ones (Run workflow), checked
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const FN_DIR = "supabase/functions";
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']+)["']/g;

const posix = (p) => p.split(sep).join("/");

/** The function folders: each folder of supabase/functions with an index.ts, less the shared ones (_lib, _*). */
export function functionNames(repo) {
  const root = join(repo, FN_DIR);
  return readdirSync(root)
    .filter((n) => !n.startsWith("_") && !n.startsWith(".") && statSync(join(root, n)).isDirectory() && existsSync(join(root, n, "index.ts")))
    .sort();
}

function walk(abs, out) {
  for (const n of readdirSync(abs)) {
    const p = join(abs, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (st.isFile()) out.push(p);
  }
}

/** True when the function's index.ts holds no code (deploying it would replace the live function with nothing). */
export function emptyEntry(repo, name) {
  const p = join(repo, FN_DIR, name, "index.ts");
  if (!existsSync(p)) return true;
  const code = readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  return !code.trim();
}

/** Names typed for a manual run: each must be a function folder here. Returns { names, unknown }. */
export function onlyNames(repo, typed, names = functionNames(repo)) {
  const out = [], unknown = [];
  for (const t of String(typed ?? "").split(/[\s,]+/).filter(Boolean)) {
    if (/^[a-z0-9][a-z0-9_-]{0,62}$/.test(t) && names.includes(t)) { if (!out.includes(t)) out.push(t); }
    else unknown.push(t);
  }
  return { names: out, unknown };
}

/** The relative imports a source file makes, as repo paths. */
export function importsOf(repo, file, text = readFileSync(join(repo, file), "utf8")) {
  const out = [];
  for (const m of text.matchAll(IMPORT_RE)) {
    const target = posix(normalize(join(dirname(file), m[1])));
    if (!target.startsWith("../")) out.push(target);
  }
  return out;
}

/** Every repo file the function's code is made of: its folder, then relative imports followed to the end. */
export function filesOf(repo, name) {
  const own = [];
  walk(join(repo, FN_DIR, name), own);
  const seen = new Set(own.map((p) => posix(relative(repo, p))));
  const queue = [...seen].filter((f) => /\.(m?[jt]sx?)$/.test(f));
  while (queue.length) {
    const f = queue.shift();
    for (const t of importsOf(repo, f)) {
      if (seen.has(t) || !existsSync(join(repo, t))) continue;
      seen.add(t);
      if (/\.(m?[jt]sx?)$/.test(t)) queue.push(t);
    }
  }
  return [...seen].sort();
}

/** Each [functions.<name>] block of a config.toml, as text, by name. */
export function functionSettings(toml) {
  const out = new Map();
  let name = null;
  for (const line of String(toml ?? "").split(/\r?\n/)) {
    const h = /^\s*\[([^\]]+)\]\s*(#.*)?$/.exec(line);
    if (h) {
      const m = /^functions\.("?)([A-Za-z0-9_-]+)\1$/.exec(h[1].trim());
      name = m ? m[2] : null;
      if (name) out.set(name, "");
      continue;
    }
    if (name && line.trim() && !line.trim().startsWith("#")) out.set(name, `${out.get(name)}${line.trim()}\n`);
  }
  return out;
}

/**
 * The functions to deploy and why, given the files the push changed (repo paths) and config.toml before and after.
 * `names` are the functions that exist after the push; their files are read from `repo` (the pushed code).
 */
export function affected(repo, changed, { names = functionNames(repo), configBefore = "", configAfter = "" } = {}) {
  const set = new Set(changed);
  const before = functionSettings(configBefore), after = functionSettings(configAfter);
  const out = [];
  for (const name of names) {
    const files = filesOf(repo, name).filter((f) => set.has(f));
    const settings = (before.get(name) ?? null) !== (after.get(name) ?? null);
    if (files.length || settings) out.push({ name, files, settings });
  }
  return out;
}

function git(repo, args) {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
const say = (msg) => console.error(process.env.GITHUB_ACTIONS ? `::error title=Edge function not deployed::${msg}` : msg);

/** Prints the names that can be deployed; names an empty one on stderr. Returns the exit code. */
function emit(repo, names) {
  let code = 0;
  for (const n of names) {
    if (emptyEntry(repo, n)) { say(`${n}: its index.ts is empty in the repo, so it was not deployed (the live one is kept). Put its code back, or delete the folder if it is not used.`); code = 3; }
    else console.log(n);
  }
  return code;
}

if (isMain && process.argv[2] === "--only") {
  const repo = process.cwd();
  const { names, unknown } = onlyNames(repo, process.argv[3]);
  for (const u of unknown) say(`"${u.slice(0, 80)}" is not an edge function in supabase/functions.`);
  const code = emit(repo, names);
  process.exit(unknown.length ? 2 : code);
} else if (isMain) {
  const [before, after] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!/^[0-9a-f]{7,40}$/.test(before ?? "") || !/^[0-9a-f]{7,40}$/.test(after ?? "")) {
    console.error("usage: function-deploys.mjs <before sha> <after sha> [--explain]");
    process.exit(2);
  }
  const repo = process.cwd();
  if (/^0+$/.test(before)) {
    console.error("No earlier commit to compare with (a new branch): nothing deployed.");
    process.exit(0);
  }
  const changed = git(repo, ["diff", "--name-only", before, after, "--", "supabase/functions", "supabase/config.toml"]).split("\n").filter(Boolean);
  const show = (rev) => { try { return git(repo, ["show", `${rev}:supabase/config.toml`]); } catch { return ""; } };
  const rows = affected(repo, changed, { configBefore: show(before), configAfter: show(after) });
  if (process.argv.includes("--explain")) {
    if (!rows.length) console.error("No function's code changed.");
    for (const r of rows) console.error(`${r.name}: ${[...r.files, ...(r.settings ? ["its settings in supabase/config.toml"] : [])].join(", ")}`);
  }
  process.exit(emit(repo, rows.map((r) => r.name)));
}
