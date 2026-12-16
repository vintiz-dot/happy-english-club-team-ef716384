// The commit the edge functions were last deployed from by .github/workflows/deploy.yml (8 Dec 2026).
//
// The functions job deploys what changed between that commit and the one it deploys now, so a push whose checks
// failed, or a deploy that failed, is caught up by the next one that works. The commit is read from earlier runs of
// the workflow: the newest one, other than this run, whose "Edge functions" job succeeded. Each run is named
// "Deploy <commit>" (run-name), which is the commit it deployed; a run named otherwise uses its head commit.
//
//   node scripts/ci/deploy-base.mjs     prints that commit, or nothing when no run has deployed yet
// Needs GITHUB_TOKEN (actions: read), GITHUB_REPOSITORY and GITHUB_RUN_ID, as Actions sets them.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const FUNCTIONS_JOB = "Edge functions";
export const PLAN_STEP = "Which functions changed since the last deploy";
const WORKFLOW = "deploy.yml";

/**
 * True only when the Edge functions job succeeded AND actually evaluated/deployed (not superseded by a newer commit
 * on main, where main-newest.sh outputs go=no, PLAN_STEP is skipped, and GitHub still marks the job success).
 */
export function didFunctionsRun(job) {
  if (!job || job.name !== FUNCTIONS_JOB || job.conclusion !== "success") return false;
  if (!Array.isArray(job.steps)) return true;
  const plan = job.steps.find((s) => s.name === PLAN_STEP);
  return !!plan && plan.conclusion === "success";
}

/** The commit a run deployed: from its name "Deploy <40 hex>", else its head commit. */
export function runCommit(run) {
  const m = /\b([0-9a-f]{40})\b/.exec(String(run?.display_title ?? run?.name ?? ""));
  return m ? m[1] : /^[0-9a-f]{40}$/.test(String(run?.head_sha ?? "")) ? run.head_sha : null;
}

/**
 * The newest run (other than `current`) whose functions job succeeded, and its commit.
 * `runs` newest first, as the API lists them; `jobsOf(run)` returns that run's jobs (async).
 */
export async function pickBase(runs, jobsOf, current) {
  for (const run of runs) {
    if (String(run.id) === String(current)) continue;
    const jobs = await jobsOf(run);
    if (jobs.some(didFunctionsRun)) {
      const sha = runCommit(run);
      if (sha) return { sha, run: run.id };
    }
  }
  return null;
}

async function gh(path) {
  const api = process.env.GITHUB_API_URL || "https://api.github.com";
  const r = await fetch(`${api}${path}`, {
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
  });
  if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${path}`);
  return r.json();
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !process.env.GITHUB_TOKEN) { console.error("Needs GITHUB_REPOSITORY and GITHUB_TOKEN"); process.exit(2); }
  const jobsOf = async (run) => (await gh(`/repos/${repo}/actions/runs/${run.id}/jobs?per_page=50`)).jobs ?? [];
  let found = null;
  for (let page = 1; page <= 5 && !found; page++) {
    const { workflow_runs: runs = [] } = await gh(`/repos/${repo}/actions/workflows/${WORKFLOW}/runs?branch=main&status=completed&per_page=100&page=${page}`);
    if (!runs.length) break;
    found = await pickBase(runs, jobsOf, process.env.GITHUB_RUN_ID);
    if (runs.length < 100) break;
  }
  if (found) { console.error(`Edge functions were last deployed from ${found.sha.slice(0, 7)} (run ${found.run}).`); console.log(found.sha); }
  else console.error("No earlier run deployed the edge functions.");
}
