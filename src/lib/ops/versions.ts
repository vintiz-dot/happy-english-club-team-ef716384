/**
 * Admin > Fix it, "Is everything on main's code?" (owner, 8 Dec 2026: "i need every fix available through the app").
 *
 * A fix merged to main reaches the school only when each part takes it: the website (Cloudflare builds main), the
 * file service Worker (deployed by hand until CI does it), the lesson server (push_to_vm.ps1 from Victor, then a
 * restart) and the classroom laptop's app (it updates itself). Twice on 7 Dec a fix "did nothing" because one part
 * still ran the old code. These rules say, for each part, whether it runs main's code, and if not, why and the exact
 * step that brings it up. Pure: the reads are in src/components/admin/fixit/versionsData.ts.
 *
 * How each part is compared:
 *   - website: the commit this page was built from (__HEC_BUILD__) against main's newest on GitHub, and Cloudflare's
 *     own check on that commit (building, failed, live);
 *   - Worker and lesson server: code fingerprints (scripts/code-hash.mjs). This page's build carries main's; the
 *     Worker says its own at /healthz (its version tag, set by `npm run deploy`), the server in its check-in
 *     (detail.code, checkin.py). Equal = same code, whatever commit or route it came by;
 *   - laptop app: the version each laptop checked in with (ops_device_checkins) against the newest the
 *     classroom-laptop workflow published from main (1.0.<run number>);
 *   - automatic deploys: the newest run of .github/workflows/deploy.yml, which applies the database updates and
 *     deploys the Worker and the edge functions a change touched once main's checks pass. A failed run says why
 *     (its ::error:: lines).
 */
import { hanoiWhen, span, versionWords, type ServerCheckin } from "./lessonHealth";

export type VersionLevel = "ok" | "act" | "wait" | "info";

export interface VersionAction {
  kind: "reload" | "copy" | "link";
  label: string;
  /** copy: the text copied; link: the address. */
  text?: string;
  href?: string;
  /** copy: the text needs the lesson server's address typed in first. */
  needsVm?: boolean;
}

export interface VersionLine {
  key: string;
  part: "website" | "worker" | "server" | "laptop" | "deploys";
  level: VersionLevel;
  title: string;
  why: string;
  fix: string;
  action?: VersionAction;
}

export interface BuildStamp {
  sha: string | null;
  branch: string | null;
  at: string | null;
  server: string | null;
  worker: string | null;
}

export interface MainInfo {
  sha: string;
  at: string | null;
}

/** Cloudflare Pages' check run on a commit (GitHub check-runs, name "Cloudflare Pages"). */
export interface PagesCheck {
  status: string;
  conclusion: string | null;
  url: string | null;
}

/** What the Worker's /healthz said: reached false when it did not answer. */
export interface WorkerHealth {
  reached: boolean;
  version: { id: string | null; tag: string | null; at: string | null } | null;
}

export interface DeviceCheckin {
  device: string;
  version: string | null;
  lastSeen: string;
  firstSeen: string | null;
  detail: Record<string, unknown>;
}

export interface LaptopRelease {
  version: string;
  at: string | null;
}

/** The newest run of the automatic deploy (.github/workflows/deploy.yml) on main. */
export interface DeployRun {
  id: number;
  /** queued, in_progress, completed... */
  status: string;
  conclusion: string | null;
  /** The commit it deploys (its name is "Deploy <commit>"). */
  sha: string | null;
  at: string | null;
  url: string;
  /** Its jobs ("File service", "Edge functions"); null when not read. */
  jobs: { name: string; conclusion: string | null }[] | null;
  /** What its failed steps said (their ::error:: lines). */
  errors: string[];
}

/** null run: the workflow is on main but has not run yet. */
export interface DeploysInfo {
  run: DeployRun | null;
}

export interface VersionsInput {
  build: BuildStamp;
  /** null: GitHub could not be reached. */
  main: MainInfo | null;
  pages: PagesCheck | null;
  worker: WorkerHealth | null;
  /** undefined: the server row could not be read; null: it never checked in. */
  server: ServerCheckin | null | undefined;
  /** null: the laptops' table is not there yet (its migration) or could not be read. */
  devices: DeviceCheckin[] | null;
  release: LaptopRelease | null;
  /** undefined: not read (GitHub could not be reached); null: there is no automatic deploy on main yet. */
  deploys?: DeploysInfo | null;
  /** The lesson server's ssh address as the admin typed it ("ubuntu@1.2.3.4"), or "" when not typed. */
  vm: string;
  now: number;
}

export const LAPTOP_INSTALLER_URL = "https://pub-d50c1c7f5d86471992449f9cc53a2e5f.r2.dev/HEC-Classroom-Setup.exe";
export const PAGES_DEPLOYMENTS_URL = "https://dash.cloudflare.com/f677f0174394a2cc2bdd5db598551083/pages/view/happy-class-mate";
/** A laptop not seen for this long is listed only as "last open"; past 30 days it is left out. */
export const LAPTOP_QUIET_MS = 24 * 3600_000;
export const LAPTOP_FORGET_MS = 30 * 24 * 3600_000;
/** An app this long behind the newest release has had its chance to update itself. */
export const LAPTOP_UPDATE_GRACE_MS = 2 * 3600_000;
export const DEPLOYS_URL = "https://github.com/vintiz-dot/happy-english-club-team-ef716384/actions/workflows/deploy.yml";
export const MAIN_CHECKS_URL = "https://github.com/vintiz-dot/happy-english-club-team-ef716384/actions/workflows/website.yml?query=branch%3Amain";
/** docs/DEPLOYS.md on GitHub: how to make and add each key the deploy needs. */
export const DEPLOYS_GUIDE_URL = "https://github.com/vintiz-dot/happy-english-club-team-ef716384/blob/main/docs/DEPLOYS.md#the-three-keys-it-needs-once";
/** A deploy starts when main's checks pass, about 10 minutes after a merge; past this, a missing one is a problem. */
export const DEPLOY_LATE_MS = 45 * 60_000;
const VM_PLACEHOLDER = "ubuntu@<server address>";
const VM_SCRIPT = "/opt/hec-monitor/code/scripts/lesson-monitor/server/setup_oracle_vm.sh";

const short = (sha: string | null | undefined) => (sha ? sha.slice(0, 7) : "unknown");
const ageOf = (iso: string | null | undefined, now: number) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? now - t : null;
};

/** "1.0.30" -> [1, 0, 30]; null when it is not a plain version number. */
export function versionParts(v: string | null | undefined): number[] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** <0 when a is older than b, 0 the same, >0 newer; null when either is not a plain version number. */
export function compareVersions(a: string | null | undefined, b: string | null | undefined): number | null {
  const x = versionParts(a), y = versionParts(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** The Worker's version tag "<fingerprint>-<commit>" (hec-files/worker/deploy.mjs); null for anything else. */
export function parseWorkerTag(tag: string | null | undefined): { code: string; commit: string | null } | null {
  const m = /^([0-9a-f]{12})(?:-([0-9a-f]{7}))?$/.exec(String(tag ?? "").trim());
  return m ? { code: m[1], commit: m[2] ?? null } : null;
}

/** The lesson server's ssh address as typed: "ubuntu@1.2.3.4" or a host name; "" when it is not one. */
export function cleanVm(typed: string): string {
  const s = typed.trim();
  return /^[A-Za-z0-9._-]{1,32}@[A-Za-z0-9.-]{1,253}$/.test(s) ? s : "";
}

/** PowerShell on Victor, in the repo folder: main's newest, then deploy the Worker (stops at the first failure). */
export const WORKER_DEPLOY_COMMAND =
  "git switch main; if ($?) { git pull --ff-only }; if ($?) { Push-Location hec-files/worker; npm install; if ($?) { npm run deploy }; Pop-Location }";

/** PowerShell on Victor, in the repo folder: main's newest, send it to the server, then restart the service. */
export function serverUpdateCommand(vm: string): string {
  const at = cleanVm(vm) || VM_PLACEHOLDER;
  return [
    "git switch main",
    "if ($?) { git pull --ff-only }",
    `if ($?) { powershell -ExecutionPolicy Bypass -File scripts\\lesson-monitor\\server\\push_to_vm.ps1 -Vm ${at} -Key $HOME\\.ssh\\hec-oracle -SkipModels }`,
    `if ($?) { ssh -i $HOME\\.ssh\\hec-oracle ${at} "sudo bash ${VM_SCRIPT} stop; sudo bash ${VM_SCRIPT} start" }`,
  ].join("; ");
}

export function websiteLine(i: Pick<VersionsInput, "build" | "main" | "pages" | "now">): VersionLine {
  const { build, main, pages, now } = i;
  const base = { key: "website", part: "website" as const };
  const built = build.at ? hanoiWhen(build.at, now) : "";
  if (!build.sha) return {
    ...base, level: "info", title: "Website: this build does not say its commit",
    why: "It was built without git (a local preview), so it cannot be compared with main.", fix: "",
  };
  if (build.branch && build.branch !== "main") return {
    ...base, level: "info", title: `Website: a preview of the branch ${build.branch}`,
    why: `Built from ${short(build.sha)}${built ? ` at ${built}` : ""}. The lines below compare the other parts with this branch, not with main.`,
    fix: "Open the live site (user.hanoienglish.com) to check against main.",
  };
  if (!main) return {
    ...base, level: "info", title: `Website: built from ${short(build.sha)}${built ? ` at ${built}` : ""}`,
    why: "GitHub could not be reached, so this page cannot tell whether main has changed since.", fix: "Press Check again in a few minutes.",
  };
  if (main.sha === build.sha) return {
    ...base, level: "ok", title: "Website: up to date",
    why: `Built from main's newest commit (${short(main.sha)}${main.at ? `, ${hanoiWhen(main.at, now)}` : ""}).`, fix: "",
  };
  const changed = main.at ? ` (changed ${span(Math.max(0, now - (Date.parse(main.at) || now)))} ago)` : "";
  const older = `This page was built from ${short(build.sha)}; main is now ${short(main.sha)}${changed}.`;
  const reload: VersionAction = { kind: "reload", label: "Reload this page" };
  if (!pages) return {
    ...base, level: "act", title: "Website: older than main", why: older,
    fix: "Reload this page. If it is still older 10 minutes after main changed, Cloudflare has not built main: open Cloudflare Pages and look at the newest deployment.",
    action: reload,
  };
  if (pages.status !== "completed") return {
    ...base, level: "wait", title: "Website: Cloudflare is building main now", why: `${older} A build takes about 5 minutes.`,
    fix: "Reload this page in a few minutes.", action: reload,
  };
  if (pages.conclusion === "success") return {
    ...base, level: "act", title: "Website: a newer version is live", why: `${older} Cloudflare has built it.`,
    fix: "Reload this page to use it. Other open pages (the classroom laptop, the TV) take it when they are reloaded or reopened.",
    action: reload,
  };
  return {
    ...base, level: "act", title: "Website: Cloudflare could not build main",
    why: `${older} Its build ${pages.conclusion ? `ended "${pages.conclusion}"` : "did not finish"}, so the site still runs the older version.`,
    fix: "Open the build log: it names the error. The site keeps working on the older version until a fix is merged to main.",
    action: { kind: "link", label: "Open the build log", href: pages.url || PAGES_DEPLOYMENTS_URL },
  };
}

export function workerLine(i: Pick<VersionsInput, "build" | "worker" | "now" | "deploys">): VersionLine {
  const { build, worker, now } = i;
  const base = { key: "worker", part: "worker" as const };
  // Once the automatic deploy is on main, it is the way: one press on GitHub instead of a command on Victor.
  const auto = !!i.deploys;
  const deploy: VersionAction = auto
    ? { kind: "link", label: "Open the automatic deploy", href: DEPLOYS_URL }
    : { kind: "copy", label: "Copy the deploy command", text: WORKER_DEPLOY_COMMAND };
  const how = auto
    ? "Open the automatic deploy, press Run workflow, then the green Run workflow (branch main). It deploys the file service in about 2 minutes; then press Check again here."
    : "On Victor, open PowerShell in the repo folder, paste the command and press Enter. It takes about a minute.";
  if (!worker) return { ...base, level: "info", title: "File service: not checked", why: "Its check did not run.", fix: "Press Check again." };
  if (!worker.reached) return {
    ...base, level: "act", title: "File service: did not answer",
    why: "Uploads and downloads of recordings, homework and media go through it (Cloudflare Worker hec-files).",
    fix: `Open Cloudflare, Workers & Pages, hec-files, and look at its errors. If it was changed by mistake, deploy main again: ${how}`,
    action: deploy,
  };
  const tag = parseWorkerTag(worker.version?.tag);
  const when = worker.version?.at ? hanoiWhen(worker.version.at, now) : "";
  if (!tag) return {
    ...base, level: "info", title: "File service: running, version not known yet",
    why: worker.version
      ? `It was deployed${when ? ` at ${when}` : ""} without its version (not with npm run deploy).`
      : "It was deployed before it could say its version (8 Dec 2026).",
    fix: `Deploy it once and this line will compare it with main from then on. ${how}`,
    action: deploy,
  };
  if (!build.worker) return {
    ...base, level: "info", title: `File service: deployed${when ? ` at ${when}` : ""} from ${tag.commit ?? "unknown"}`,
    why: "This build of the page does not carry main's fingerprint, so it cannot compare.", fix: "",
  };
  if (tag.code === build.worker) return {
    ...base, level: "ok", title: "File service: up to date",
    why: `Same code as main${when ? `, deployed ${when}` : ""}${tag.commit ? ` from ${tag.commit}` : ""}.`, fix: "",
  };
  return {
    ...base, level: "act", title: "File service: not on main's code",
    why: `It was deployed${when ? ` at ${when}` : ""}${tag.commit ? ` from ${tag.commit}` : ""}, and its code differs from main's. Usually a change to it was merged and not deployed yet.`,
    fix: how, action: deploy,
  };
}

export function serverVersionLine(i: Pick<VersionsInput, "build" | "server" | "vm" | "now">): VersionLine {
  const { build, server, vm, now } = i;
  const base = { key: "server", part: "server" as const };
  if (server === undefined) return { ...base, level: "info", title: "Lesson server's code: not checked", why: "Its check-in could not be read.", fix: "Press Check again." };
  if (server === null) return {
    ...base, level: "info", title: "Lesson server's code: not known yet",
    why: "It says which code it runs once it runs the code from 8 Dec 2026 or later.",
    fix: `Update it once: on Victor, open PowerShell in the repo folder, paste the command and press Enter (first type the server's address below). Do it between lessons.`,
    action: { kind: "copy", label: "Copy the update command", text: serverUpdateCommand(vm), needsVm: true },
  };
  const runs = server.version ? versionWords(server.version, now) : "unknown code";
  const code = typeof server.detail?.code === "string" ? server.detail.code : null;
  const update: VersionAction = { kind: "copy", label: "Copy the update command", text: serverUpdateCommand(vm), needsVm: true };
  const busy = server.state === "working";
  const fix = busy
    ? "It is working on something now. Wait until it says it is waiting for work (a lesson takes up to 2 hours), then on Victor open PowerShell in the repo folder, paste the command and press Enter."
    : "On Victor, open PowerShell in the repo folder, paste the command and press Enter: it sends main's code and restarts the server (about 2 minutes). Do it between lessons.";
  if (!code) return {
    ...base, level: "info", title: `Lesson server runs ${runs}`,
    why: "That code does not say its fingerprint yet, so it cannot be compared with main. Updating once makes it say it.",
    fix, action: update,
  };
  if (!build.server) return { ...base, level: "info", title: `Lesson server runs ${runs}`, why: "This build of the page does not carry main's fingerprint, so it cannot compare.", fix: "" };
  if (code === build.server) return { ...base, level: "ok", title: "Lesson server: up to date", why: `Same code as main (${runs}).`, fix: "" };
  return {
    ...base, level: busy ? "wait" : "act", title: "Lesson server: not on main's code",
    why: `It runs ${runs}, which differs from main. Fixes to transcripts, reports and Lark mic tracks reach it only after an update.`,
    fix, action: update,
  };
}

export function laptopLines(i: Pick<VersionsInput, "devices" | "release" | "now">): VersionLine[] {
  const { devices, release, now } = i;
  if (devices === null) return [];
  const recent = devices.filter((d) => (ageOf(d.lastSeen, now) ?? Infinity) < LAPTOP_FORGET_MS);
  if (!recent.length) return [{
    key: "laptop", part: "laptop", level: "info", title: "Classroom laptop: has not checked in yet",
    why: "The HEC Classroom app says its version once it is open and signed in, after this update reaches it.",
    fix: "",
  }];
  const sorted = [...recent].sort((a, b) => (Date.parse(b.lastSeen) || 0) - (Date.parse(a.lastSeen) || 0));
  return sorted.map((d, n) => {
    const name = sorted.length > 1 ? `Classroom laptop ${n + 1}` : "Classroom laptop";
    const seen = ageOf(d.lastSeen, now) ?? 0;
    const lastOpen = seen < 15 * 60_000 ? "open now" : `last open ${span(seen)} ago`;
    const key = `laptop:${d.device}`;
    const v = d.version ?? "unknown";
    const cmp = release ? compareVersions(d.version, release.version) : null;
    if (!release || cmp === null) return {
      key, part: "laptop" as const, level: "info" as const, title: `${name}: app ${v}, ${lastOpen}`,
      why: release ? "Its version could not be compared." : "GitHub could not be reached, so the newest version is not known.", fix: "",
    };
    if (cmp >= 0) return {
      key, part: "laptop" as const, level: "ok" as const, title: `${name}: app up to date (${v})`,
      why: lastOpen === "open now" ? "The app is open now." : `The app was ${lastOpen}.`, fix: "",
    };
    const sinceRelease = release.at ? ageOf(release.at, now) ?? 0 : Infinity;
    const level = sinceRelease < LAPTOP_UPDATE_GRACE_MS || seen > LAPTOP_QUIET_MS ? "wait" as const : "act" as const;
    return {
      key, part: "laptop" as const, level, title: `${name}: app ${v}, the newest is ${release.version}`,
      why: seen > LAPTOP_QUIET_MS
        ? `The app was ${lastOpen}; it updates itself the next time it is open and nobody uses it for 10 minutes.`
        : "It updates itself when no lesson or upload is going and its window is closed or nobody has used the laptop for 10 minutes.",
      fix: "To update now, on the laptop: right-click the HEC icon by the clock and choose Restart to update. If that is not there yet, download and run the newest installer.",
      action: { kind: "link", label: "Download the newest installer", href: LAPTOP_INSTALLER_URL },
    };
  });
}

const MISSING_SECRET = /add the repository secret/i;
/** GitHub's own line at the end of a failed step; it says nothing the step's ::error:: did not. */
const EXIT_LINE = /^Process completed with exit code \d+\.?$/;

/** What a deploy's failed jobs said: their ::error:: annotations (GitHub's check-run annotations), without the
 * "exit code" lines, each once, at most 400 characters. */
export function deployErrors(annotations: ReadonlyArray<{ annotation_level?: unknown; message?: unknown } | null | undefined>): string[] {
  const out: string[] = [];
  for (const a of annotations ?? []) {
    const msg = String(a?.message ?? "").trim();
    if (a?.annotation_level !== "failure" || !msg || EXIT_LINE.test(msg) || out.includes(msg.slice(0, 400))) continue;
    out.push(msg.slice(0, 400));
  }
  return out;
}

export function deploysLine(i: Pick<VersionsInput, "deploys" | "main" | "now">): VersionLine {
  const { deploys, main, now } = i;
  const base = { key: "deploys", part: "deploys" as const };
  const open: VersionAction = { kind: "link", label: "Open the automatic deploy", href: DEPLOYS_URL };
  const runNow = "To start one now: open the automatic deploy, press Run workflow, then the green Run workflow (branch main).";
  if (deploys === undefined) return {
    ...base, level: "info", title: "Automatic deploys: not checked", why: "GitHub could not be reached.", fix: "Press Check again in a few minutes.",
  };
  if (deploys === null) return {
    ...base, level: "info", title: "Automatic deploys: not on main yet",
    why: "Until they are, a database update, or a change to the file service or an edge function, is live only after someone puts it there by hand.", fix: "",
  };
  const run = deploys.run;
  if (!run) return {
    ...base, level: "info", title: "Automatic deploys: none yet",
    why: "The first one starts when main's next change passes its checks, about 10 minutes after the merge.", fix: runNow, action: open,
  };
  const of = run.sha ? short(run.sha) : "main";
  const when = run.at ? hanoiWhen(run.at, now) : "";
  const link: VersionAction = { kind: "link", label: "Open this deploy", href: run.url };
  if (run.status !== "completed") return {
    ...base, level: "wait", title: `Automatic deploys: deploying ${of} now`,
    why: "It applies the new database updates and deploys the file service and the edge functions that changed. It takes a few minutes.", fix: "Press Check again when it is done.", action: link,
  };
  if (run.conclusion === "success") {
    if (main && run.sha && main.sha !== run.sha) {
      const since = ageOf(main.at, now);
      const done = `The last deploy (${of}${when ? `, ${when}` : ""}) worked. Main is now ${short(main.sha)}`;
      if (since !== null && since < DEPLOY_LATE_MS) return {
        ...base, level: "wait", title: "Automatic deploys: main's newest change is on its way",
        why: `${done}: it is deployed once its checks pass, about 10 minutes after the merge.`, fix: "Press Check again in a few minutes.",
      };
      return {
        ...base, level: "act", title: "Automatic deploys: main's newest change was not deployed",
        why: `${done}${since !== null ? `, changed ${span(since)} ago` : ""}. A deploy starts only when main's checks pass, so they probably failed.`,
        fix: `Open main's checks: the red one names the error, and the fix goes to main like any other. ${runNow}`,
        action: { kind: "link", label: "Open main's checks", href: MAIN_CHECKS_URL },
      };
    }
    return {
      ...base, level: "ok", title: "Automatic deploys: the last one worked",
      why: `${of}${when ? `, ${when}` : ""}: its database updates, the file service and the edge functions that changed are live.`, fix: "",
    };
  }
  if (run.conclusion === "failure" || run.conclusion === "timed_out") {
    const failed = (run.jobs ?? []).filter((j) => j.conclusion === "failure" || j.conclusion === "timed_out").map((j) => j.name);
    const said = run.errors.slice(0, 3).join(" ");
    const why = said || (failed.length ? `The ${failed.join(" and ")} part failed.` : "It failed.");
    if (run.errors.some((e) => MISSING_SECRET.test(e))) return {
      ...base, level: "act", title: "Automatic deploys: a key is missing",
      why, fix: "Make the key it names and add it on GitHub (Settings, Secrets and variables, Actions, New repository secret): the guide shows each step. Then on GitHub open Actions, deploy, the newest run, and press Re-run failed jobs.",
      action: { kind: "link", label: "How to add the key", href: DEPLOYS_GUIDE_URL },
    };
    return {
      ...base, level: "act", title: `Automatic deploys: the deploy of ${of} failed`,
      why, fix: "Open the deploy: the red step says what went wrong. What did not deploy keeps running its older version. Press Re-run failed jobs there once it is fixed, or if it was a hiccup.",
      action: link,
    };
  }
  return {
    ...base, level: "info", title: `Automatic deploys: the last one ended "${run.conclusion ?? "unknown"}"`,
    why: `${of}${when ? `, ${when}` : ""}.`, fix: runNow, action: open,
  };
}

/** Every part, in the order they are listed. */
export function versionLines(i: VersionsInput): VersionLine[] {
  return [websiteLine(i), workerLine(i), deploysLine(i), serverVersionLine(i), ...laptopLines(i)];
}

/** The panel's headline. */
export function versionsSummary(lines: VersionLine[]): { level: VersionLevel; title: string } {
  const act = lines.filter((l) => l.level === "act").length;
  const wait = lines.filter((l) => l.level === "wait").length;
  if (act) return { level: "act", title: act === 1 ? "One part is not on main's code" : `${act} parts are not on main's code` };
  if (wait) return { level: "wait", title: wait === 1 ? "One part is catching up with main" : `${wait} parts are catching up with main` };
  if (lines.every((l) => l.level === "ok")) return { level: "ok", title: "Everything runs main's code" };
  return { level: "info", title: "Some parts cannot be compared yet" };
}
