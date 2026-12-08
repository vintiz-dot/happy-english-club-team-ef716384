// Admin > Fix it: what this build of the website is (8 Dec 2026).
//
// The page compares it with what runs elsewhere: its commit with main's newest on GitHub ("reload" or "Cloudflare has
// not built main"), and the code fingerprints of the lesson server and the file service Worker (scripts/code-hash.mjs)
// with the fingerprints those report. Read once when the build starts, as the global __HEC_BUILD__.
// Cloudflare Pages names the commit and branch (CF_PAGES_COMMIT_SHA, CF_PAGES_BRANCH); elsewhere git does, if there.
import { execFileSync } from "node:child_process";
import { partHash } from "../code-hash.mjs";

function git(repo, args) {
  try {
    return execFileSync("git", args, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

function safeHash(repo, part) {
  try {
    return partHash(repo, part);
  } catch {
    return null;
  }
}

/** { sha, branch, at, server, worker }; anything unknown is null. */
export function buildInfo(repo, env = process.env, now = new Date()) {
  const sha = (env.CF_PAGES_COMMIT_SHA || git(repo, ["rev-parse", "HEAD"])).trim();
  const branch = (env.CF_PAGES_BRANCH || git(repo, ["rev-parse", "--abbrev-ref", "HEAD"])).trim();
  return {
    sha: /^[0-9a-f]{40}$/.test(sha) ? sha : null,
    branch: branch && branch !== "HEAD" ? branch.slice(0, 120) : null,
    at: now.toISOString(),
    server: safeHash(repo, "server"),
    worker: safeHash(repo, "worker"),
  };
}

export function buildStamp({ repo }) {
  return {
    name: "hec-build-stamp",
    config() {
      return { define: { __HEC_BUILD__: JSON.stringify(buildInfo(repo)) } };
    },
  };
}
