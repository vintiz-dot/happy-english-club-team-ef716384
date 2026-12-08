// `npm run deploy`: wrangler deploy, tagged with what is being deployed (8 Dec 2026).
//
// The Worker reads its own tag ([version_metadata] in wrangler.toml) and says it at /healthz, so Admin > Fix it can
// tell whether the file service runs main's code or needs deploying again. The tag is "<fingerprint>-<commit>":
// the fingerprint of the files wrangler bundles from this folder (scripts/code-hash.mjs, part "worker"; the website's
// build carries main's, and the page compares the two), then the first 7 characters of the commit, for people.
// Outside the repo, or without git, whatever cannot be known is left out, and with neither it deploys untagged as
// before. Extra arguments go to wrangler. HEC_WRANGLER names another wrangler entry (scripts/workerDeploy.test.ts).
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");

function git(args) {
  try {
    return execFileSync("git", args, { cwd: here, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

let hash = null;
try {
  const { partHash } = await import(pathToFileURL(join(repo, "scripts", "code-hash.mjs")).href);
  hash = partHash(repo, "worker", { useGit: false });
} catch {
  hash = null;
}
const sha = git(["rev-parse", "HEAD"]);
const commit = /^[0-9a-f]{40}$/.test(sha) ? sha.slice(0, 7) : null;
const tagText = hash ? (commit ? `${hash}-${commit}` : hash) : null;
const tag = tagText ? ["--tag", tagText] : [];
const dirty = commit && git(["status", "--porcelain", "--", "."]) !== "";
console.log(tagText
  ? `Deploying the file service: code ${hash}${commit ? `, commit ${commit}` : ""}${dirty ? " (with changes not committed)" : ""}`
  : "Deploying the file service without a version tag (not inside the repo).");
const wrangler = process.env.HEC_WRANGLER || join(here, "node_modules", "wrangler", "bin", "wrangler.js");
const r = spawnSync(process.execPath, [wrangler, "deploy", ...tag, ...process.argv.slice(2)], { cwd: here, stdio: "inherit" });
process.exit(r.status ?? 1);
