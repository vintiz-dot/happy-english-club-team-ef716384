/**
 * Admin > Fix it, "Is everything on main's code?": the reads (the rules are in src/lib/ops/versions.ts, pure).
 *
 * GitHub's public API, without signing in (the repository is public; 60 reads an hour from one network, and one check
 * makes at most seven): main's newest commit, Cloudflare's check on it, the newest classroom app published from
 * main, and the newest automatic deploy (with what its failed steps said). The file service Worker's /healthz. The
 * laptops' check-ins (ops_device_checkins, admins only). Each read fails on its own: what could not be read is said on
 * its line, and nothing here throws.
 */
import type { ServerCheckin } from "@/lib/ops/lessonHealth";
import { DEPLOYS_URL, MAIN_CHECKS_URL, deployErrors, type BuildStamp, type DeployRun, type DeploysInfo, type DeviceCheckin, type LaptopRelease, type MainChecksRun, type MainInfo, type PagesCheck, type VersionsInput, type WorkerHealth } from "@/lib/ops/versions";
import { isMissingFunction } from "./data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

export const GITHUB_REPO = "vintiz-dot/happy-english-club-team-ef716384";
const GH = `https://api.github.com/repos/${GITHUB_REPO}`;
// The same address src/lib/files.ts uses (its own probe may pick a quicker route; this asks the Worker itself).
const WORKER = (import.meta.env.VITE_HEC_FILES_URL as string | undefined) ?? "https://hec-files.vintizfjes.workers.dev";

const UNKNOWN_BUILD: BuildStamp = { sha: null, branch: null, at: null, server: null, worker: null };

/**
 * What this page's build is: the <meta name="hec-build"> its own HTML carries (scripts/vite/build-stamp.mjs; not in the
 * JavaScript, so that a build does not rename every file). All unknown where the build did not stamp it.
 */
export function buildStamp(doc: Pick<Document, "querySelector"> | undefined = globalThis.document): BuildStamp {
  try {
    const b = JSON.parse(decodeURIComponent(doc?.querySelector('meta[name="hec-build"]')?.getAttribute("content") ?? ""));
    const text = (k: keyof BuildStamp) => (typeof b?.[k] === "string" ? b[k] : null);
    return { sha: text("sha"), branch: text("branch"), at: text("at"), server: text("server"), worker: text("worker") };
  } catch {
    return UNKNOWN_BUILD;
  }
}

class HttpError extends Error {
  constructor(readonly status: number) { super(`HTTP ${status}`); }
}

async function getJson(url: string, ms = 10_000): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store", signal: ctl.signal });
    if (!r.ok) throw new HttpError(r.status);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function readMain(): Promise<MainInfo | null> {
  const j: any = await getJson(`${GH}/branches/main`);
  const sha = j?.commit?.sha;
  return typeof sha === "string" && /^[0-9a-f]{40}$/.test(sha) ? { sha, at: j?.commit?.commit?.committer?.date ?? null } : null;
}

export async function readPagesCheck(sha: string): Promise<PagesCheck | null> {
  const j: any = await getJson(`${GH}/commits/${sha}/check-runs?check_name=${encodeURIComponent("Cloudflare Pages")}&per_page=5`);
  const run = (j?.check_runs ?? [])[0];
  return run ? { status: String(run.status ?? ""), conclusion: run.conclusion ?? null, url: run.details_url ?? null } : null;
}

export async function readRelease(): Promise<LaptopRelease | null> {
  const j: any = await getJson(`${GH}/actions/workflows/classroom-laptop.yml/runs?branch=main&status=success&per_page=1`);
  const run = (j?.workflow_runs ?? [])[0];
  return run && Number.isInteger(run.run_number) ? { version: `1.0.${run.run_number}`, at: run.updated_at ?? null } : null;
}

/** The newest automatic deploy on main; null when the workflow is not on main yet (GitHub answers 404). */
export async function readDeploys(): Promise<DeploysInfo | null> {
  let j: any;
  try {
    j = await getJson(`${GH}/actions/workflows/deploy.yml/runs?branch=main&per_page=1`);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
  const r = (j?.workflow_runs ?? [])[0];
  if (!r) return { run: null };
  const sha = /\b([0-9a-f]{40})\b/.exec(String(r.display_title ?? ""))?.[1] ?? (typeof r.head_sha === "string" ? r.head_sha : null);
  const run: DeployRun = {
    id: Number(r.id), status: String(r.status ?? ""), conclusion: r.conclusion ?? null, sha,
    at: r.updated_at ?? r.run_started_at ?? null, jobs: null, errors: [],
    url: typeof r.html_url === "string" && r.html_url.startsWith("https://github.com/") ? r.html_url : DEPLOYS_URL,
  };
  if (run.status === "completed" && (run.conclusion === "failure" || run.conclusion === "timed_out") && Number.isFinite(run.id)) {
    try {
      const jobs: any = await getJson(`${GH}/actions/runs/${run.id}/jobs?per_page=20`);
      run.jobs = (jobs?.jobs ?? []).map((x: any) => ({ name: String(x.name ?? ""), conclusion: x.conclusion ?? null }));
      const failed = (jobs?.jobs ?? []).filter((x: any) => x.conclusion === "failure" || x.conclusion === "timed_out").slice(0, 3);
      const notes = await Promise.all(failed.map((x: any) => getJson(`${GH}/check-runs/${x.id}/annotations?per_page=20`).catch(() => [])));
      run.errors = deployErrors(notes.flat() as any[]);
    } catch {
      // The run's own page says it all; the line links to it.
    }
  }
  return { run };
}

/** The newest automatic check run on main (.github/workflows/website.yml on push); null when absent (404). */
export async function readMainChecks(): Promise<MainChecksRun | null> {
  let j: any;
  try {
    j = await getJson(`${GH}/actions/workflows/website.yml/runs?branch=main&event=push&per_page=1`);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
  const r = (j?.workflow_runs ?? [])[0];
  if (!r) return null;
  return {
    id: Number(r.id),
    status: String(r.status ?? ""),
    conclusion: r.conclusion ?? null,
    sha: typeof r.head_sha === "string" ? r.head_sha : null,
    at: r.updated_at ?? r.run_started_at ?? null,
    url: typeof r.html_url === "string" && r.html_url.startsWith("https://github.com/") ? r.html_url : MAIN_CHECKS_URL,
  };
}

export async function readWorkerHealth(base = WORKER): Promise<WorkerHealth> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 10_000);
    try {
      const r = await fetch(`${base}/healthz`, { cache: "no-store", signal: ctl.signal });
      const j: any = await r.json().catch(() => null);
      if (!r.ok || j?.ok !== true) return { reached: false, version: null };
      const v = j.version;
      return { reached: true, version: v && typeof v === "object" ? { id: v.id ?? null, tag: v.tag ?? null, at: v.at ?? null } : null };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return { reached: false, version: null };
  }
}

/** The laptops' check-ins, newest first; null when the table is not there yet (its migration). */
export async function readDevices(c: Client): Promise<{ rows: DeviceCheckin[] | null; missing: boolean }> {
  const { data, error } = await c.from("ops_device_checkins").select("device, version, last_seen, first_seen, detail").order("last_seen", { ascending: false }).limit(20);
  if (error) {
    if (isMissingFunction(error)) return { rows: null, missing: true };
    throw new Error(String(error.message ?? error));
  }
  return {
    rows: (data ?? []).map((r: any) => ({
      device: String(r.device), version: r.version ?? null, lastSeen: String(r.last_seen), firstSeen: r.first_seen ?? null, detail: r.detail ?? {},
    })),
    missing: false,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export type VersionsRead = Omit<VersionsInput, "server" | "now"> & { devicesMissing: boolean };

/** Everything but the lesson server (the page already reads it every minute). */
export async function readVersions(c: Client): Promise<VersionsRead> {
  const build = buildStamp();
  const [main, worker, devices, release, deploys, checks] = await Promise.allSettled([
    readMain(), readWorkerHealth(), readDevices(c), readRelease(), readDeploys(), readMainChecks(),
  ]);
  const m = main.status === "fulfilled" ? main.value : null;
  let pages: PagesCheck | null = null;
  if (m && build.sha && m.sha !== build.sha) {
    try { pages = await readPagesCheck(m.sha); } catch { pages = null; }
  }
  return {
    build,
    main: m,
    pages,
    worker: worker.status === "fulfilled" ? worker.value : { reached: false, version: null },
    devices: devices.status === "fulfilled" ? devices.value.rows : null,
    devicesMissing: devices.status === "fulfilled" && devices.value.missing,
    release: release.status === "fulfilled" ? release.value : null,
    deploys: deploys.status === "fulfilled" ? deploys.value : undefined,
    checks: checks.status === "fulfilled" ? checks.value : undefined,
  };
}

/** The server row as the versions rules take it: undefined when it could not be read. */
export function serverForVersions(d: { row: ServerCheckin | null; missing: boolean } | undefined, failed: boolean): ServerCheckin | null | undefined {
  if (failed) return undefined;
  if (!d) return undefined;
  return d.missing ? null : d.row;
}
