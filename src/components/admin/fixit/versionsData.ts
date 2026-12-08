/**
 * Admin > Fix it, "Is everything on main's code?": the reads (the rules are in src/lib/ops/versions.ts, pure).
 *
 * GitHub's public API, without signing in (the repository is public; 60 reads an hour from one network, and one check
 * makes at most three): main's newest commit, Cloudflare's check on it, and the newest classroom app published from
 * main. The file service Worker's /healthz. The laptops' check-ins (ops_device_checkins, admins only). Each read
 * fails on its own: what could not be read is said on its line, and nothing here throws.
 */
import type { ServerCheckin } from "@/lib/ops/lessonHealth";
import type { BuildStamp, DeviceCheckin, LaptopRelease, MainInfo, PagesCheck, VersionsInput, WorkerHealth } from "@/lib/ops/versions";
import { isMissingFunction } from "./data";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

export const GITHUB_REPO = "vintiz-dot/happy-english-club-team-ef716384";
const GH = `https://api.github.com/repos/${GITHUB_REPO}`;
// The same address src/lib/files.ts uses (its own probe may pick a quicker route; this asks the Worker itself).
const WORKER = (import.meta.env.VITE_HEC_FILES_URL as string | undefined) ?? "https://hec-files.vintizfjes.workers.dev";

/** What this build is (scripts/vite/build-stamp.mjs); all unknown where the build did not stamp it. */
export function buildStamp(): BuildStamp {
  return typeof __HEC_BUILD__ !== "undefined" && __HEC_BUILD__
    ? __HEC_BUILD__
    : { sha: null, branch: null, at: null, server: null, worker: null };
}

async function getJson(url: string, ms = 10_000): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store", signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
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

export type VersionsRead = Omit<VersionsInput, "server" | "vm" | "now"> & { devicesMissing: boolean };

/** Everything but the lesson server (the page already reads it every minute) and the typed address. */
export async function readVersions(c: Client): Promise<VersionsRead> {
  const build = buildStamp();
  const [main, worker, devices, release] = await Promise.allSettled([readMain(), readWorkerHealth(), readDevices(c), readRelease()]);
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
  };
}

/** The server row as the versions rules take it: undefined when it could not be read. */
export function serverForVersions(d: { row: ServerCheckin | null; missing: boolean } | undefined, failed: boolean): ServerCheckin | null | undefined {
  if (failed) return undefined;
  if (!d) return undefined;
  return d.missing ? null : d.row;
}
