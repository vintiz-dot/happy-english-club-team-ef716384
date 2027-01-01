// Deploys a merged commit to the school's own server through /usr/local/sbin/hec-deploy-gate
// (.github/workflows/deploy.yml).
//
// - Sends only the 40-hex commit SHA (`deploy <commit>`) and any manual `--already-in` migration names
//   (`record-migration <file>`), with zero stdin data.
// - Before automatic server deploys are installed (no SSH credentials configured yet), website-only merges stay green
//   while changes touching supabase/migrations, supabase/functions, supabase/config.toml, or scripts/own-server fail
//   red with a clear reminder to update the server by hand.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GateNotConfiguredError, openGateClient } from "./own-server-gate.mjs";

const COMMIT_SHA_RE = /^[0-9a-f]{40}$/;
const MIGRATION_FILE_RE = /^[0-9]{14}_[A-Za-z0-9_.-]+\.sql$/;
export const OWN_SERVER_WATCH_PATHS = [
  "supabase/migrations",
  "supabase/functions",
  "supabase/config.toml",
  "scripts/own-server",
];

function annotate(kind, title, msg) {
  console.log(`::${kind} title=${title}::${String(msg).replace(/\r?\n/g, " ")}`);
}

function readArg(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx >= 0 ? String(argv[idx + 1] ?? "") : "";
}

/**
 * Extracts the final error reported by hec-deploy-gate so earlier warnings or progress lines never truncate it.
 * Prefers the last `hec-deploy-gate: ...` line; falls back to the tail (last 420 chars) of stderr/stdout.
 */
export function extractGateErrorDetail(stderr, stdout, fallback = "Own-server deploy failed") {
  const lines = `${String(stderr || "")}\n${String(stdout || "")}`
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /^hec-deploy-gate:\s*(.+)$/i.exec(lines[i]);
    if (m && m[1].trim()) {
      return m[1].replace(/\s+/g, " ").trim().slice(0, 420);
    }
  }
  const rawTail = String(stderr || stdout || fallback).replace(/\s+/g, " ").trim();
  if (!rawTail) return fallback;
  return rawTail.length > 420 ? rawTail.slice(-420).trim() : rawTail;
}

/** Lists server-relevant files changed in `target` compared to `base` (or `target^`). */
export function changedOwnServerPaths(repo, target, base = "") {
  const before = base && COMMIT_SHA_RE.test(base) ? base : `${target}^`;
  try {
    return execFileSync("git", ["diff", "--name-only", before, target, "--", ...OWN_SERVER_WATCH_PATHS], {
      cwd: repo,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 16 * 1024 * 1024,
    })
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  } catch {
    return ["(parent commit unavailable)"];
  }
}

export function runOwnServerDeploy({
  repo = process.cwd(),
  target = "",
  base = "",
  alreadyIn = "",
  askedFunctions = "",
  env = process.env,
} = {}) {
  let commit = String(target || "").trim().toLowerCase();
  if (!commit) {
    try {
      commit = execFileSync("git", ["rev-parse", "HEAD"], {
        cwd: repo,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      })
        .trim()
        .toLowerCase();
    } catch {
      commit = "";
    }
  }
  if (!COMMIT_SHA_RE.test(commit)) {
    annotate("error", "Invalid deploy commit", `Expected a 40-character lowercase hex commit SHA, got "${commit.slice(0, 60)}".`);
    return 1;
  }

  const alreadyInList = String(alreadyIn || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const f of alreadyInList) {
    if (f.includes("..") || !MIGRATION_FILE_RE.test(f)) {
      annotate("error", "Not a database update", `"${f.slice(0, 80)}" is not a valid migration file name.`);
      return 1;
    }
  }

  const askedFnList = String(askedFunctions || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const summary = [];
  const finishSummary = () => {
    if (env.GITHUB_STEP_SUMMARY && summary.length) {
      try {
        appendFileSync(env.GITHUB_STEP_SUMMARY, `### Own-server deploy\n${summary.join("\n")}\n`);
      } catch {
        // log already carries full details
      }
    }
  };

  let gate;
  try {
    gate = openGateClient(env);
  } catch (e) {
    if (e instanceof GateNotConfiguredError || (e && e.code === "GATE_NOT_CONFIGURED")) {
      const touched = changedOwnServerPaths(repo, commit, base);
      if (touched.length === 0 && alreadyInList.length === 0 && askedFnList.length === 0) {
        annotate(
          "notice",
          "Own-server deploy not installed yet",
          "No database updates, edge functions or server files changed in this commit.",
        );
        summary.push("- Own-server deploy not installed yet; no server files changed in this commit.");
        finishSummary();
        return 0;
      }
      if (touched.length > 0) {
        console.log(touched.join("\n"));
      }
      annotate(
        "error",
        "Not on the server yet",
        "This change has database updates, edge functions or server files. Put them on the server by hand until automatic server deploys are installed. docs/OWN_SERVER_SWITCH.md",
      );
      summary.push("- Not on the server yet: update the server by hand until automatic server deploys are installed.");
      finishSummary();
      return 1;
    }
    annotate("error", "Missing own-server deploy credentials", e instanceof Error ? e.message : String(e));
    return 1;
  }

  try {
    if (askedFnList.length > 0) {
      annotate(
        "warning",
        "Functions input ignored on own server",
        `The "functions" workflow input (${askedFnList.join(", ")}) applies only to the old hosted project (HEC_DEPLOY_TARGET=supabase); own-server deploy compares main with the server's live commit.`,
      );
      summary.push(`- Ignored "functions" input (${askedFnList.join(" ")}): own-server deploy compares with the live commit`);
    }

    for (const migFile of alreadyInList) {
      const rec = gate.call(["record-migration", migFile]);
      if (rec.stderr.trim()) console.error(rec.stderr.trim());
      if (rec.status !== 0) {
        const detail = extractGateErrorDetail(rec.stderr, rec.stdout, "record-migration failed");
        annotate("error", "Database update not recorded", `${migFile}: ${detail}`);
        summary.push(`- ${migFile}: FAILED to record (${detail})`);
        finishSummary();
        return 1;
      }
      console.log(`${migFile}: recorded as already in.`);
      summary.push(`- ${migFile}: recorded as already in (pasted by hand)`);
    }

    const res = gate.call(["deploy", commit]);
    if (res.stderr.trim()) console.error(res.stderr.trim());
    if (res.status !== 0) {
      const detail = extractGateErrorDetail(res.stderr, res.stdout, "Own-server deploy failed");
      let title = "Own-server deploy failed";
      if (/a lesson is on, run again later/i.test(detail)) {
        title = "Database busy with lesson recording";
      } else if (/last good version was put back/i.test(detail)) {
        title = "Edge function put back";
      } else if (/Database update .* failed/i.test(detail) || /Hourly backup failed/i.test(detail)) {
        title = "Database update failed";
      }
      annotate("error", title, detail);
      summary.push(`- Deploy ${commit.slice(0, 12)}: FAILED (${detail})`);
      finishSummary();
      return 1;
    }

    const outLine = res.stdout.trim() || `deployed:${commit}`;
    console.log(`Own-server deploy succeeded: ${outLine}`);
    summary.push(`- Deployed ${commit.slice(0, 12)} (${outLine})`);
    finishSummary();
    return 0;
  } finally {
    gate.close();
  }
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const code = runOwnServerDeploy({
    repo: process.cwd(),
    base: readArg(process.argv, "--base") || process.env.BASE || "",
    target: readArg(process.argv, "--target") || process.env.TARGET || "",
    alreadyIn: readArg(process.argv, "--already-in") || process.env.ALREADY_IN || "",
    askedFunctions: readArg(process.argv, "--asked-functions") || process.env.ASKED_FUNCTIONS || "",
    env: process.env,
  });
  process.exit(code);
}
