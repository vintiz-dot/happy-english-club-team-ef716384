// One fingerprint of the code a part of the system runs (Admin > Fix it, 8 Dec 2026).
//
// "Is the lesson server / the file service Worker on main's code?" is answered by comparing fingerprints, without
// asking GitHub: the website's build makes each part's fingerprint from the repo (scripts/vite/build-stamp.mjs), the
// part makes the same one from the files it runs (the Worker at deploy, hec-files/worker/deploy.mjs; the lesson server
// at start, checkin.py code_hash), and Fix it shows "same" or "different". A different one means the part was deployed
// from other code: older, a branch, or changes not committed.
//
// The fingerprint: for each file, sorted by its path from the repo root (with /), the line
// "<path>\0<sha256 of its bytes, CRLF read as LF>\n"; the sha256 of all the lines; its first 12 hex characters.
// checkin.py's code_hash is the same in Python; scripts/codeHash.test.ts checks they agree on this repo.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** Which files make each part. Paths from the repo root, with /. */
export const PARTS = {
  // What push_to_vm.ps1 sends (git archive of these two), less what does not run: tests, notes, the version stamp,
  // and what running it leaves behind (__pycache__, .pytest_cache and any other hidden folder).
  server: {
    roots: ["scripts/lesson-monitor", "scripts/lesson-eval/common.py"],
    keep: (p) => {
      const dirs = p.split("/").slice(0, -1);
      return !dirs.some((d) => d === "tests" || d === "__pycache__" || d.startsWith("."))
        && !p.endsWith(".md") && !p.endsWith(".pyc") && p !== "scripts/lesson-monitor/CODE_VERSION";
    },
  },
  // What wrangler deploys: the source and its settings (vars, bindings).
  worker: {
    roots: ["hec-files/worker/src", "hec-files/worker/wrangler.toml"],
    keep: (p) => !p.endsWith(".test.ts"),
  },
};

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** CRLF read as LF, so a Windows checkout and the VM's copy of the same commit agree. */
export function lf(buf) {
  if (buf.indexOf(0x0d) < 0) return buf;
  const out = Buffer.allocUnsafe(buf.length);
  let j = 0;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x0d && buf[i + 1] === 0x0a) continue;
    out[j++] = buf[i];
  }
  return out.subarray(0, j);
}

/** The fingerprint of [{ path, bytes }]. */
export function fingerprint(files) {
  const lines = files
    .map((f) => ({ path: f.path, h: sha256(lf(f.bytes)) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map((f) => `${f.path}\0${f.h}\n`)
    .join("");
  return sha256(lines).slice(0, 12);
}

function walk(repo, rel, out) {
  const abs = join(repo, rel);
  if (!existsSync(abs)) return;
  const st = statSync(abs);
  if (st.isFile()) { out.push(rel); return; }
  if (!st.isDirectory()) return;
  for (const name of readdirSync(abs)) walk(repo, `${rel}/${name}`, out);
}

/**
 * The part's files. With useGit (the website's build): the ones git tracks, which is what git archive sends to the
 * lesson server, so a stray local folder (.venv, caches) changes nothing. Without (the Worker's deploy): what is in the
 * folder, which is what wrangler bundles, committed or not.
 */
export function partFiles(repo, part, { useGit = true } = {}) {
  const def = PARTS[part];
  if (!def) throw new Error(`no part ${part}`);
  let paths = null;
  if (useGit) {
    try {
      const out = execFileSync("git", ["ls-files", "-z", "--", ...def.roots], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      paths = out.split("\0").filter(Boolean);
      if (!paths.length) paths = null;
    } catch {
      paths = null;
    }
  }
  if (!paths) {
    paths = [];
    for (const r of def.roots) walk(repo, r, paths);
  }
  return paths.filter(def.keep).filter((p) => existsSync(join(repo, p)) && statSync(join(repo, p)).isFile());
}

/** The part's fingerprint from the repo at `repo`, or null when none of its files are there. */
export function partHash(repo, part, opts) {
  const paths = partFiles(repo, part, opts);
  if (!paths.length) return null;
  return fingerprint(paths.map((p) => ({ path: p, bytes: readFileSync(join(repo, p)) })));
}
