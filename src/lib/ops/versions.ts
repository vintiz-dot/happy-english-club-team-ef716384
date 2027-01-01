/**
 * Admin > Fix it, "Is everything on main's code?" (owner, 8 Dec 2026: "i need every fix available through the app").
 *
 * A fix merged to main reaches the school only when each part takes it: the website (Cloudflare builds main), the
 * file service Worker (deployed by hand until CI does it), the lesson server (push_to_vm.ps1 from Victor, then a
 * restart) and the classroom laptop's app (it updates itself). Twice on 7 Dec a fix "did nothing" because one part
 * still ran the old code. These rules say, for each part, whether it runs main's code, and if not, why and the exact
 * step that brings it up. Pure: the reads are in src/components/admin/fixit/versionsData.ts.
 *
 * The words are for the owner, not an engineer (owner, 8 Dec 2026, at the first version: "what?"): no commits or
 * fingerprints, "the newest version" for main, "automatic updates" for the deploy workflow, and a part that is on its
 * way by itself says so ("Updating, nothing to do") instead of asking for anything. The lesson server updates itself
 * from a button here ("Update the server", ops_server_update_request, owner 8 Dec 2026), refused while it is busy;
 * a server without its updater yet gets the command for Victor, filled in with the address it checked in from
 * (ops_server_checkins.addr), never typed.
 *
 * How each part is compared:
 *   - website: the commit this page was built from (<meta name="hec-build">) against main's newest on GitHub, and Cloudflare's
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
import { hanoiWhen, span, updateNoteWords, versionWhen, type ServerCheckin, type ServerUpdate } from "./lessonHealth";

export type VersionLevel = "ok" | "act" | "wait" | "info";

export interface VersionAction {
  /** update: the lesson server's "Update the server" (ops_server_update_request). */
  kind: "reload" | "copy" | "link" | "update";
  label: string;
  /** copy: the text copied; link: the address. */
  text?: string;
  href?: string;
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

/** The newest run of main's automatic checks (.github/workflows/website.yml on push to main). */
export interface MainChecksRun {
  id: number;
  /** queued, in_progress, completed... */
  status: string;
  conclusion: string | null;
  sha: string | null;
  at: string | null;
  url: string;
}

export interface VersionsInput {
  build: BuildStamp;
  /** null: GitHub could not be reached. */
  main: MainInfo | null;
  pages: PagesCheck | null;
  worker: WorkerHealth | null;
  /** undefined: the server row could not be read; null: it never checked in. */
  server: ServerCheckin | null | undefined;
  /** The newest "Update the server" ask; null: none (or its table is not there yet); undefined: not read. */
  update?: ServerUpdate | null;
  /** null: the laptops' table is not there yet (its migration) or could not be read. */
  devices: DeviceCheckin[] | null;
  release: LaptopRelease | null;
  /** undefined: not read (GitHub could not be reached); null: there is no automatic deploy on main yet. */
  deploys?: DeploysInfo | null;
  /** The newest automatic check run on main (website.yml); null/undefined when not read. */
  checks?: MainChecksRun | null;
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

const reload: VersionAction = { kind: "reload", label: "Reload this page" };

export function websiteLine(i: Pick<VersionsInput, "build" | "main" | "pages" | "now">): VersionLine {
  const { build, main, pages, now } = i;
  const base = { key: "website", part: "website" as const };
  if (!build.sha) return {
    ...base, level: "info", title: "Website: can't tell its version",
    why: "This is a test copy of the site, not the live one.", fix: "",
  };
  if (build.branch && build.branch !== "main") return {
    ...base, level: "info", title: "Website: this is a test copy",
    why: "It shows a change that isn't live yet, so the lines below compare with that change.",
    fix: "Open user.hanoienglish.com to check the live site.",
  };
  if (!main) return {
    ...base, level: "info", title: "Website: can't check right now",
    why: "GitHub didn't answer.", fix: "Press Check again in a few minutes.",
  };
  if (main.sha === build.sha) return {
    ...base, level: "ok", title: "Website: up to date",
    why: main.at ? `The newest version, from ${hanoiWhen(main.at, now)}.` : "The newest version.", fix: "",
  };
  const out = main.at ? ` It came out ${span(Math.max(0, now - (Date.parse(main.at) || now)))} ago.` : "";
  if (!pages) return {
    ...base, level: "act", title: "Website: a newer version is out",
    why: `This page is an older version.${out}`,
    fix: "Reload this page. If it is still older 10 minutes later, the new version did not build: open Cloudflare Pages.",
    action: reload,
  };
  if (pages.status !== "completed") return {
    ...base, level: "wait", title: "Website: the newer version is being built",
    why: `It takes about 5 minutes; reload this page afterwards.${out}`, fix: "",
  };
  if (pages.conclusion === "success") return {
    ...base, level: "act", title: "Website: a newer version is ready",
    why: `This page is an older version.${out}`,
    fix: "Reload this page. The classroom laptop and the TV get it when they are reloaded or reopened.",
    action: reload,
  };
  return {
    ...base, level: "act", title: "Website: the newer version didn't build",
    why: `The site keeps working on the version before it.${out}`,
    fix: "It needs a fix in the code. Open the build log and pass it on: it names the error.",
    action: { kind: "link", label: "Open the build log", href: pages.url || PAGES_DEPLOYMENTS_URL },
  };
}

/** On GitHub: the automatic updates' page, then Run workflow. Said the same way on each line that needs it. */
const RUN_IT = "Open the automatic updates, press Run workflow, then the green Run workflow button. It takes a few minutes; then press Check again here.";
const openUpdates: VersionAction = { kind: "link", label: "Open the automatic updates", href: DEPLOYS_URL };

export function workerLine(i: Pick<VersionsInput, "build" | "worker" | "now" | "deploys" | "main" | "checks">): VersionLine {
  const { build, worker, now } = i;
  const base = { key: "worker", part: "worker" as const };
  // Before the automatic updates were on main, the only way was a command on Victor.
  const auto = !!i.deploys;
  const action: VersionAction = auto ? openUpdates : { kind: "copy", label: "Copy the update command", text: WORKER_DEPLOY_COMMAND };
  const how = auto ? RUN_IT : "On Victor, open PowerShell in the HEC folder, paste the command and press Enter. It takes about a minute.";
  if (!worker) return { ...base, level: "info", title: "File service: not checked", why: "", fix: "Press Check again." };
  if (!worker.reached) return {
    ...base, level: "act", title: "File service: not answering",
    why: "Recordings, homework and photos are uploaded and downloaded through it.",
    fix: `Update it again: ${how} If it still does not answer, open Cloudflare, Workers & Pages, hec-files, and look at its errors.`,
    action,
  };
  const tag = parseWorkerTag(worker.version?.tag);
  const when = worker.version?.at ? hanoiWhen(worker.version.at, now) : "";
  if (!tag) return {
    ...base, level: "info", title: "File service: version not known yet",
    why: "It says its version after its next update.", fix: how, action,
  };
  if (!build.worker) return {
    ...base, level: "info", title: "File service: running", why: "This copy of the page can't compare versions.", fix: "",
  };
  if (tag.code === build.worker) return {
    ...base, level: "ok", title: "File service: up to date", why: when ? `Updated at ${when}.` : "", fix: "",
  };
  // A change to it was merged: the automatic update puts it out by itself, unless that is late or failed.
  if (auto && deploysLine(i).level === "wait") return {
    ...base, level: "wait", title: "File service: updating by itself", why: "A newer version is on its way with the automatic update.", fix: "",
  };
  return {
    ...base, level: "act", title: "File service: an older version is running",
    why: "A newer version is out and it was not updated.", fix: how, action,
  };
}

/** "ubuntu@1.2.3.4" from the address the lesson server checked in from; "" when it has not said one. */
export function serverAddress(server: ServerCheckin | null | undefined): string {
  const a = String(server?.addr ?? "").trim();
  return /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(a) && a.split(".").every((n) => Number(n) <= 255) ? `ubuntu@${a}` : "";
}

/** An update that went wrong is mentioned on the line for this long. */
export const UPDATE_FAILED_SHOWN_MS = 24 * 3600_000;

export function serverVersionLine(i: Pick<VersionsInput, "build" | "server" | "now" | "update">): VersionLine {
  const { build, server, now, update } = i;
  const base = { key: "server", part: "server" as const };
  if (server === undefined) return { ...base, level: "info", title: "Lesson server: not checked", why: "Its report could not be read.", fix: "Press Check again." };
  const once = "Update it once from Victor; after that it reports here, and a button here updates it.";
  if (server === null) return {
    ...base, level: "info", title: "Lesson server: not reporting yet",
    why: "It starts reporting here after one update.", fix: once,
  };
  const busy = server.state === "working" && server.detail?.doing !== "update";
  // An ask on its way: nothing to do but wait.
  if (update && (update.state === "waiting" || update.state === "taken")) {
    return update.state === "taken" || server.detail?.doing === "update"
      ? { ...base, level: "wait", title: "Lesson server: updating itself", why: "It is installing the newest version and will restart. This takes a few minutes; this line changes when it is back.", fix: "" }
      : {
        ...base, level: "wait", title: "Lesson server: update asked for",
        why: busy
          ? `Asked at ${hanoiWhen(update.askedAt, now)}. It starts after the work it is doing now (a lesson takes up to 2 hours).`
          : `Asked at ${hanoiWhen(update.askedAt, now)}. It starts when the server next looks for work, within a few minutes.`,
        fix: "",
      };
  }
  const updater = server.detail?.updater === true;
  const vm = serverAddress(server);
  const copy: VersionAction | undefined = vm ? { kind: "copy", label: "Copy the update command", text: serverUpdateCommand(vm) } : undefined;
  const steps = "on Victor open PowerShell in the HEC folder, paste the command and press Enter. It takes about 2 minutes.";
  const viaVictor = !vm
    ? once
    : busy
      ? `It is making a lesson's report now. When that is done (up to 2 hours), ${steps} After this one update, a button here does it.`
      : `Between lessons, ${steps} After this one update, a button here does it.`;
  const press: { fix: string; action?: VersionAction } = busy
    ? { fix: "It is busy now, so it can't update. The Update button comes back when it is done (a lesson takes up to 2 hours)." }
    : { fix: "Press Update the server. It installs the newest version and restarts by itself, between lessons, in a few minutes.", action: { kind: "update", label: "Update the server" } };
  const how = updater ? press : { fix: viaVictor, action: copy };
  const failed = update && (update.state === "failed" || update.state === "expired")
    && (ageOf(update.finishedAt ?? update.askedAt, now) ?? Infinity) < UPDATE_FAILED_SHOWN_MS
    ? `The last update did not work: ${updateNoteWords(update.note)}. `
    : "";
  const code = typeof server.detail?.code === "string" ? server.detail.code : null;
  if (!code) return {
    ...base, level: "info", title: "Lesson server: version not known yet",
    why: `${failed}It says its version after its next update.`, ...how,
  };
  if (!build.server) return { ...base, level: "info", title: "Lesson server: running", why: "This copy of the page can't compare versions.", fix: "" };
  const since = server.version ? versionWhen(server.version, now) : "";
  if (code === build.server) {
    const updated = update?.state === "done" && (ageOf(update.finishedAt, now) ?? Infinity) < UPDATE_FAILED_SHOWN_MS
      ? ` It updated itself at ${hanoiWhen(update.finishedAt, now)}.` : "";
    return { ...base, level: "ok", title: "Lesson server: up to date", why: `${since ? `Its version is from ${since}.` : ""}${updated}`.trim(), fix: "" };
  }
  return {
    ...base, level: "act", title: busy ? "Lesson server: an older version, busy now" : "Lesson server: an older version is running",
    why: `${failed}Fixes to transcripts, reports and Lark mics reach it only after an update.`,
    ...how,
  };
}

export function laptopLines(i: Pick<VersionsInput, "devices" | "release" | "now">): VersionLine[] {
  const { devices, release, now } = i;
  if (devices === null) return [];
  const recent = devices.filter((d) => (ageOf(d.lastSeen, now) ?? Infinity) < LAPTOP_FORGET_MS);
  if (!recent.length) return [{
    key: "laptop", part: "laptop", level: "info", title: "Classroom laptop: not reporting yet",
    why: "The HEC Classroom app reports here once it is open and signed in.", fix: "",
  }];
  const sorted = [...recent].sort((a, b) => (Date.parse(b.lastSeen) || 0) - (Date.parse(a.lastSeen) || 0));
  return sorted.map((d, n) => {
    const name = sorted.length > 1 ? `Classroom laptop ${n + 1}` : "Classroom laptop";
    const seen = ageOf(d.lastSeen, now) ?? 0;
    const openNow = seen < 15 * 60_000;
    const lastOpen = openNow ? "The app is open now." : `The app was last open ${span(seen)} ago.`;
    const key = `laptop:${d.device}`;
    const v = d.version ?? "unknown";
    const cmp = release ? compareVersions(d.version, release.version) : null;
    if (!release || cmp === null) return {
      key, part: "laptop" as const, level: "info" as const, title: `${name}: app ${v}`,
      why: `${lastOpen} ${release ? "Its version could not be compared." : "GitHub didn't answer, so the newest version is not known."}`, fix: "",
    };
    if (cmp >= 0) return {
      key, part: "laptop" as const, level: "ok" as const, title: `${name}: app up to date (${v})`, why: lastOpen, fix: "",
    };
    const sinceRelease = release.at ? ageOf(release.at, now) ?? 0 : Infinity;
    const itself = sinceRelease < LAPTOP_UPDATE_GRACE_MS || seen > LAPTOP_QUIET_MS;
    const behind = `It has ${v}; ${release.version} is out.`;
    if (itself) return {
      key, part: "laptop" as const, level: "wait" as const, title: `${name}: app updating by itself`,
      why: `${behind} It updates when no lesson or upload is running and nobody has used the laptop for 10 minutes. ${lastOpen}`, fix: "",
    };
    return {
      key, part: "laptop" as const, level: "act" as const, title: `${name}: app needs an update`,
      why: `${behind} ${lastOpen}`,
      fix: "On the laptop: right-click the HEC icon by the clock and choose Restart to update. If that is not there, download and run the newest installer.",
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

export function deploysLine(i: Pick<VersionsInput, "deploys" | "main" | "checks" | "now">): VersionLine {
  const { deploys, main, checks, now } = i;
  const base = { key: "deploys", part: "deploys" as const };
  if (deploys === undefined) return {
    ...base, level: "info", title: "Automatic updates: can't check right now", why: "GitHub didn't answer.", fix: "Press Check again in a few minutes.",
  };
  if (deploys === null) return {
    ...base, level: "info", title: "Automatic updates: not set up yet",
    why: "Until they are, database changes, the file service and the server functions are updated by hand.", fix: "",
  };
  const run = deploys.run;
  const when = run?.at ? hanoiWhen(run.at, now) : "";
  if (run && run.status !== "completed") return {
    ...base, level: "wait", title: "Automatic updates: updating now",
    why: "The database, the file service and the server functions. It takes a few minutes.", fix: "",
  };
  const currentCheck = checks && (!main || !checks.sha || checks.sha === main.sha) ? checks : null;
  const mainDeployed = !!run && run.status === "completed" && run.conclusion === "success"
    && ((!!main && !!run.sha && run.sha === main.sha) || (!main && !!currentCheck?.sha && run.sha === currentCheck.sha));
  if (currentCheck && !mainDeployed) {
    if (currentCheck.status !== "completed") return {
      ...base, level: "wait", title: "Automatic updates: a new change is on its way",
      why: "Its automatic checks are running now; it goes out by itself once they pass.", fix: "",
    };
    if (currentCheck.conclusion === "cancelled") return {
      ...base, level: "act", title: "Automatic updates: held back because checks were stopped",
      why: "Pages still update, but database, file service and server updates wait for the automatic checks, and the newest check was stopped before it finished.",
      fix: "Open the stopped check and press Re-run all jobs so the update can go out.",
      action: { kind: "link", label: "Open the check", href: currentCheck.url || MAIN_CHECKS_URL },
    };
    if (currentCheck.conclusion && currentCheck.conclusion !== "success") {
      const failedWhen = currentCheck.at ? ` Failed at ${hanoiWhen(currentCheck.at, now)}.` : "";
      return {
        ...base, level: "act", title: "Automatic updates: held back by a failed check",
        why: `Pages still update, but database, file service and server updates are held back until the automatic checks pass.${failedWhen}`,
        fix: "It needs a fix in the code. Open the failed check: the red step names the error; pass it on.",
        action: { kind: "link", label: "Open the failed check", href: currentCheck.url || MAIN_CHECKS_URL },
      };
    }
  }
  if (!run) return {
    ...base, level: "info", title: "Automatic updates: none yet",
    why: "The first one starts by itself about 10 minutes after the next change.", fix: "",
  };
  const link: VersionAction = { kind: "link", label: "Open this update", href: run.url };
  if (run.conclusion === "success") {
    if (main && run.sha && main.sha !== run.sha) {
      const since = ageOf(main.at, now);
      if (since !== null && since < DEPLOY_LATE_MS) return {
        ...base, level: "wait", title: "Automatic updates: a new change is on its way",
        why: "It goes out by itself about 10 minutes after it was made.", fix: "",
      };
      return {
        ...base, level: "act", title: "Automatic updates: the newest change did not go out",
        why: `A change goes out only when its checks pass${since !== null ? `, and the one from ${span(since)} ago` : ", and the newest"} did not pass.`,
        fix: "It needs a fix in the code. Open the checks: the red one names the error; pass it on.",
        action: { kind: "link", label: "Open the checks", href: MAIN_CHECKS_URL },
      };
    }
    return {
      ...base, level: "ok", title: "Automatic updates: working", why: when ? `The last one went out at ${when}.` : "", fix: "",
    };
  }
  if (run.conclusion === "failure" || run.conclusion === "timed_out") {
    const failed = (run.jobs ?? []).filter((j) => j.conclusion === "failure" || j.conclusion === "timed_out").map((j) => j.name);
    const said = run.errors.slice(0, 3).join(" ");
    const why = said || (failed.length ? `The ${failed.join(" and ")} part failed.` : "It failed.");
    if (run.errors.some((e) => MISSING_SECRET.test(e))) return {
      ...base, level: "act", title: "Automatic updates: a key is missing",
      why, fix: "Add the key it names on GitHub (the guide shows each step). Then open the update and press Re-run failed jobs.",
      action: { kind: "link", label: "How to add the key", href: DEPLOYS_GUIDE_URL },
    };
    return {
      ...base, level: "act", title: "Automatic updates: the last one failed",
      why: `${why} What it did not update keeps running the version before.`,
      fix: "Open the update and press Re-run failed jobs. If it fails again, it needs a fix: the red step says why; pass it on.",
      action: link,
    };
  }
  if (run.conclusion === "skipped") {
    if (main && run.sha && main.sha !== run.sha) {
      const since = ageOf(main.at, now);
      if (since !== null && since < DEPLOY_LATE_MS) return {
        ...base, level: "wait", title: "Automatic updates: a new change is on its way",
        why: "It goes out by itself about 10 minutes after it was made.", fix: "",
      };
    }
    return {
      ...base, level: "act", title: "Automatic updates: held back by a failed check",
      why: `Pages still update, but database, file service and server updates are held back because the automatic checks did not pass.${when ? ` Held back since ${when}.` : ""}`,
      fix: "It needs a fix in the code. Open the checks: the red step names the error; pass it on.",
      action: { kind: "link", label: "Open the checks", href: MAIN_CHECKS_URL },
    };
  }
  return {
    ...base, level: "act", title: "Automatic updates: the last one was stopped",
    why: `${when ? `It started ${when} and was stopped before finishing. ` : ""}Database, file service and server updates are held back until it runs.`,
    fix: RUN_IT, action: openUpdates,
  };
}

/** When automatic server/database updates are held back ("act"), returns that red warning line; else null. */
export function heldBackUpdateLine(i: Pick<VersionsInput, "deploys" | "main" | "checks" | "now">): VersionLine | null {
  const line = deploysLine(i);
  return line.level === "act" ? line : null;
}

/** Every part, in the order they are listed. */
export function versionLines(i: VersionsInput): VersionLine[] {
  return [websiteLine(i), workerLine(i), deploysLine(i), serverVersionLine(i), ...laptopLines(i)];
}

/** What a level means, on its badge. */
export const LEVEL_WORDS: Record<VersionLevel, string> = { ok: "Up to date", act: "Needs you", wait: "Updating, nothing to do", info: "Not known yet" };

/** The panel's headline. */
export function versionsSummary(lines: VersionLine[]): { level: VersionLevel; title: string } {
  const act = lines.filter((l) => l.level === "act").length;
  const wait = lines.filter((l) => l.level === "wait").length;
  if (act) return { level: "act", title: act === 1 ? "One part needs you" : `${act} parts need you` };
  if (wait) return { level: "wait", title: wait === 1 ? "One part is updating by itself" : `${wait} parts are updating by themselves` };
  if (lines.every((l) => l.level === "ok")) return { level: "ok", title: "Everything is on the newest version" };
  return { level: "info", title: "Some parts can't be checked yet" };
}
