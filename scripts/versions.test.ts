// Admin > Fix it, "Is everything on main's code?" (src/lib/ops/versions.ts, 8 Dec 2026).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  DEPLOYS_GUIDE_URL, DEPLOYS_URL, LAPTOP_INSTALLER_URL, MAIN_CHECKS_URL, WORKER_DEPLOY_COMMAND, cleanVm, compareVersions, deployErrors,
  deploysLine, laptopLines, parseWorkerTag, serverUpdateCommand, serverVersionLine, versionLines, versionsSummary, websiteLine,
  workerLine, type BuildStamp, type DeployRun, type VersionsInput,
} from "../src/lib/ops/versions";

const NOW = Date.parse("2026-12-08T03:00:00Z");
const A = "a".repeat(40), B = "b".repeat(40);
const build: BuildStamp = { sha: A, branch: "main", at: "2026-12-08T02:00:00Z", server: "111111111111", worker: "222222222222" };
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const H = 3600_000;

describe("small rules", () => {
  test("versions compare by number, not text", () => {
    expect(compareVersions("1.0.9", "1.0.30")).toBeLessThan(0);
    expect(compareVersions("1.0.30", "1.0.30")).toBe(0);
    expect(compareVersions("1.1.0", "1.0.99")).toBeGreaterThan(0);
    expect(compareVersions("1.0.30-beta", "1.0.30")).toBeNull();
    expect(compareVersions(null, "1.0.30")).toBeNull();
  });
  test("the Worker's tag is <fingerprint>-<commit>, the commit optional", () => {
    expect(parseWorkerTag("0123456789ab-abcdef0")).toEqual({ code: "0123456789ab", commit: "abcdef0" });
    expect(parseWorkerTag("0123456789ab")).toEqual({ code: "0123456789ab", commit: null });
    expect(parseWorkerTag("v1.2")).toBeNull();
    expect(parseWorkerTag(null)).toBeNull();
  });
  test("the server's address: user@host only", () => {
    expect(cleanVm(" ubuntu@168.0.0.1 ")).toBe("ubuntu@168.0.0.1");
    expect(cleanVm("168.0.0.1")).toBe("");
    expect(cleanVm("ubuntu@x; rm -rf /")).toBe("");
    expect(cleanVm("ubuntu@$(whoami)")).toBe("");
  });
  test("the update command: main, push, restart, each only if the step before worked", () => {
    const c = serverUpdateCommand("ubuntu@1.2.3.4");
    expect(c.startsWith("git switch main; if ($?) { git pull --ff-only }; if ($?) { powershell -ExecutionPolicy Bypass -File scripts\\lesson-monitor\\server\\push_to_vm.ps1 -Vm ubuntu@1.2.3.4 -Key $HOME\\.ssh\\hec-oracle -SkipModels }")).toBe(true);
    expect(c).toContain('if ($?) { ssh -i $HOME\\.ssh\\hec-oracle ubuntu@1.2.3.4 "sudo bash /opt/hec-monitor/code/scripts/lesson-monitor/server/setup_oracle_vm.sh stop; sudo bash /opt/hec-monitor/code/scripts/lesson-monitor/server/setup_oracle_vm.sh start" }');
    expect(serverUpdateCommand("not an address")).toContain("ubuntu@<server address>");
    expect(WORKER_DEPLOY_COMMAND).toContain("Push-Location hec-files/worker; npm install; if ($?) { npm run deploy }; Pop-Location");
  });
});

describe("website", () => {
  test("same commit as main: up to date", () => {
    expect(websiteLine({ build, main: { sha: A, at: ago(H) }, pages: null, now: NOW }).level).toBe("ok");
  });
  test("main moved on and Cloudflare built it: reload", () => {
    const l = websiteLine({ build, main: { sha: B, at: ago(H) }, pages: { status: "completed", conclusion: "success", url: "https://x" }, now: NOW });
    expect([l.level, l.title, l.action?.kind]).toEqual(["act", "Website: a newer version is live", "reload"]);
    expect(l.why).toContain("aaaaaaa");
    expect(l.why).toContain("bbbbbbb");
  });
  test("main is being built: wait", () => {
    expect(websiteLine({ build, main: { sha: B, at: ago(60_000) }, pages: { status: "in_progress", conclusion: null, url: null }, now: NOW }).level).toBe("wait");
  });
  test("Cloudflare failed to build main: the build log", () => {
    const l = websiteLine({ build, main: { sha: B, at: ago(H) }, pages: { status: "completed", conclusion: "failure", url: "https://dash/log" }, now: NOW });
    expect([l.level, l.title, l.action?.kind, l.action?.href]).toEqual(["act", "Website: Cloudflare could not build main", "link", "https://dash/log"]);
  });
  test("GitHub unreachable, a branch preview, a build without git: said, never alarming", () => {
    expect(websiteLine({ build, main: null, pages: null, now: NOW }).level).toBe("info");
    expect(websiteLine({ build: { ...build, branch: "claude/x" }, main: { sha: B, at: null }, pages: null, now: NOW }).title).toBe("Website: a preview of the branch claude/x");
    expect(websiteLine({ build: { ...build, sha: null }, main: { sha: B, at: null }, pages: null, now: NOW }).level).toBe("info");
  });
});

describe("file service Worker", () => {
  const v = (tag: string | null) => ({ reached: true, version: { id: "v1", tag, at: ago(2 * H) } });
  test("same fingerprint as main: up to date", () => {
    const l = workerLine({ build, worker: v("222222222222-abcdef0"), now: NOW });
    expect([l.level, l.title]).toEqual(["ok", "File service: up to date"]);
    expect(l.why).toContain("abcdef0");
  });
  test("a different fingerprint: deploy, with the command", () => {
    const l = workerLine({ build, worker: v("333333333333-abcdef0"), now: NOW });
    expect([l.level, l.action?.kind, l.action?.text]).toEqual(["act", "copy", WORKER_DEPLOY_COMMAND]);
  });
  test("deployed before it said its version, or without npm run deploy: deploy once", () => {
    expect(workerLine({ build, worker: { reached: true, version: null }, now: NOW }).why).toContain("before it could say its version");
    const l = workerLine({ build, worker: v(null), now: NOW });
    expect([l.level, l.action?.kind]).toEqual(["info", "copy"]);
    expect(l.why).toContain("not with npm run deploy");
  });
  test("no answer at all: act", () => {
    expect(workerLine({ build, worker: { reached: false, version: null }, now: NOW }).title).toBe("File service: did not answer");
  });
  test("a build without main's fingerprint cannot compare", () => {
    expect(workerLine({ build: { ...build, worker: null }, worker: v("333333333333-abcdef0"), now: NOW }).level).toBe("info");
  });
});

describe("lesson server", () => {
  const row = (code: string | null, state = "idle") => ({
    lastSeen: ago(60_000), state, version: `${A} 2026-12-07T10:00:00+07:00`, startedAt: ago(H), detail: code ? { code } : {},
  });
  test("same fingerprint: up to date", () => {
    expect(serverVersionLine({ build, server: row("111111111111"), vm: "", now: NOW }).level).toBe("ok");
  });
  test("different and idle: act, with the update command for the typed address", () => {
    const l = serverVersionLine({ build, server: row("999999999999"), vm: "ubuntu@1.2.3.4", now: NOW });
    expect([l.level, l.action?.kind, l.action?.needsVm]).toEqual(["act", "copy", true]);
    expect(l.action?.text).toContain("-Vm ubuntu@1.2.3.4");
    expect(l.fix).toContain("between lessons");
  });
  test("different while working on a lesson: wait for it", () => {
    const l = serverVersionLine({ build, server: row("999999999999", "working"), vm: "", now: NOW });
    expect(l.level).toBe("wait");
    expect(l.fix).toContain("Wait until it says it is waiting for work");
  });
  test("older code that does not say its fingerprint: update once", () => {
    const l = serverVersionLine({ build, server: row(null), vm: "", now: NOW });
    expect(l.level).toBe("info");
    expect(l.title).toContain("aaaaaaa");
  });
  test("never checked in, or not readable", () => {
    expect(serverVersionLine({ build, server: null, vm: "", now: NOW }).title).toBe("Lesson server's code: not known yet");
    expect(serverVersionLine({ build, server: undefined, vm: "", now: NOW }).title).toBe("Lesson server's code: not checked");
  });
});

describe("classroom laptop", () => {
  const dev = (device: string, version: string | null, seenAgo: number) => ({ device, version, lastSeen: ago(seenAgo), firstSeen: ago(10 * 24 * H), detail: {} });
  const release = { version: "1.0.33", at: ago(5 * H) };
  test("no table yet: no line (the database note asks for it); no laptop yet: said", () => {
    expect(laptopLines({ devices: null, release, now: NOW })).toEqual([]);
    expect(laptopLines({ devices: [], release, now: NOW })[0].title).toBe("Classroom laptop: has not checked in yet");
  });
  test("newest version: up to date", () => {
    const [l] = laptopLines({ devices: [dev("d-12345678", "1.0.33", 60_000)], release, now: NOW });
    expect([l.level, l.title, l.why]).toEqual(["ok", "Classroom laptop: app up to date (1.0.33)", "The app is open now."]);
  });
  test("behind, open, release hours old: act, with the tray step and the installer", () => {
    const [l] = laptopLines({ devices: [dev("d-12345678", "1.0.9", 60_000)], release, now: NOW });
    expect([l.level, l.title, l.action?.href]).toEqual(["act", "Classroom laptop: app 1.0.9, the newest is 1.0.33", LAPTOP_INSTALLER_URL]);
    expect(l.fix).toContain("Restart to update");
  });
  test("behind but the release is new, or the laptop is closed: it catches up by itself", () => {
    expect(laptopLines({ devices: [dev("d-12345678", "1.0.30", 60_000)], release: { version: "1.0.33", at: ago(30 * 60_000) }, now: NOW })[0].level).toBe("wait");
    const [closed] = laptopLines({ devices: [dev("d-12345678", "1.0.30", 3 * 24 * H)], release, now: NOW });
    expect(closed.level).toBe("wait");
    expect(closed.why).toContain("last open 3 days ago");
  });
  test("two laptops are numbered, newest first; one silent for 30 days is left out", () => {
    const lines = laptopLines({ devices: [dev("old-12345678", "1.0.20", 40 * 24 * H), dev("b-12345678", "1.0.33", 2 * H), dev("a-12345678", "1.0.33", 60_000)], release, now: NOW });
    expect(lines.map((l) => l.key)).toEqual(["laptop:a-12345678", "laptop:b-12345678"]);
    expect(lines[0].title).toStartWith("Classroom laptop 1:");
  });
  test("GitHub unreachable: the version and when, no verdict", () => {
    expect(laptopLines({ devices: [dev("d-12345678", "1.0.30", 2 * H)], release: null, now: NOW })[0]).toMatchObject({ level: "info", title: "Classroom laptop: app 1.0.30, last open 2 h ago" });
  });
});

describe("summary", () => {
  const input: VersionsInput = {
    build, main: { sha: A, at: ago(H) }, pages: null, worker: { reached: true, version: { id: "v", tag: "222222222222-abcdef0", at: null } },
    server: { lastSeen: ago(60_000), state: "idle", version: A, startedAt: null, detail: { code: "111111111111" } },
    devices: [{ device: "d-12345678", version: "1.0.33", lastSeen: ago(60_000), firstSeen: null, detail: {} }],
    release: { version: "1.0.33", at: ago(5 * H) }, vm: "", now: NOW,
    deploys: { run: { id: 1, status: "completed", conclusion: "success", sha: A, at: ago(H), url: "https://github.com/run/1", jobs: null, errors: [] } },
  };
  test("all on main", () => {
    const lines = versionLines(input);
    expect(lines.map((l) => l.part)).toEqual(["website", "worker", "deploys", "server", "laptop"]);
    expect(versionsSummary(lines)).toEqual({ level: "ok", title: "Everything runs main's code" });
  });
  test("counts what is behind first, then what is catching up", () => {
    const behind = versionLines({ ...input, worker: { reached: true, version: { id: "v", tag: "333333333333", at: null } }, server: { ...input.server!, detail: { code: "x".repeat(12) } } });
    expect(versionsSummary(behind)).toEqual({ level: "act", title: "2 parts are not on main's code" });
    const catching = versionLines({ ...input, main: { sha: B, at: ago(60_000) }, pages: { status: "queued", conclusion: null, url: null } });
    // The website is building main and the deploy waits for main's checks: both catching up.
    expect(versionsSummary(catching)).toEqual({ level: "wait", title: "2 parts are catching up with main" });
    expect(versionsSummary(versionLines({ ...input, main: null })).level).toBe("info");
  });
});

describe("automatic deploys", () => {
  test("the key guide link points at a heading that exists in docs/DEPLOYS.md", () => {
    const anchor = DEPLOYS_GUIDE_URL.split("#")[1];
    // GitHub's heading anchor: lower case, punctuation dropped, spaces to dashes.
    const slugs = readFileSync(new URL("../docs/DEPLOYS.md", import.meta.url), "utf8")
      .split("\n").filter((l) => /^#{1,6} /.test(l))
      .map((l) => l.replace(/^#+ /, "").trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/ /g, "-"));
    expect(slugs).toContain(anchor);
  });
  const run = (over: Partial<DeployRun> = {}): DeployRun => ({
    id: 7, status: "completed", conclusion: "success", sha: A, at: ago(H), url: "https://github.com/x/actions/runs/7", jobs: null, errors: [], ...over,
  });
  const main = { sha: A, at: ago(2 * H) };

  test("not read, not on main yet, never ran: said plainly, nothing to do", () => {
    expect(deploysLine({ deploys: undefined, main, now: NOW })).toMatchObject({ level: "info", title: "Automatic deploys: not checked" });
    expect(deploysLine({ deploys: null, main, now: NOW })).toMatchObject({ level: "info", title: "Automatic deploys: not on main yet" });
    const none = deploysLine({ deploys: { run: null }, main, now: NOW });
    expect([none.level, none.action?.href]).toEqual(["info", DEPLOYS_URL]);
  });
  test("the last deploy is main's newest and worked: ok", () => {
    const l = deploysLine({ deploys: { run: run() }, main, now: NOW });
    expect([l.level, l.title]).toEqual(["ok", "Automatic deploys: the last one worked"]);
    expect(l.why).toStartWith("aaaaaaa");
  });
  test("running now: wait, with a link to it", () => {
    const l = deploysLine({ deploys: { run: run({ status: "in_progress", conclusion: null }) }, main, now: NOW });
    expect([l.level, l.title, l.action?.href]).toEqual(["wait", "Automatic deploys: deploying aaaaaaa now", "https://github.com/x/actions/runs/7"]);
  });
  test("main moved on: on its way for 45 minutes, then main's checks probably failed", () => {
    const soon = deploysLine({ deploys: { run: run() }, main: { sha: B, at: ago(10 * 60_000) }, now: NOW });
    expect([soon.level, soon.title]).toEqual(["wait", "Automatic deploys: main's newest change is on its way"]);
    const late = deploysLine({ deploys: { run: run() }, main: { sha: B, at: ago(2 * H) }, now: NOW });
    expect([late.level, late.title, late.action?.href]).toEqual(["act", "Automatic deploys: main's newest change was not deployed", MAIN_CHECKS_URL]);
    expect(late.why).toContain("bbbbbbb");
  });
  test("a missing key: what the deploy said, and the guide to adding it", () => {
    const said = "The file service was not deployed: add the repository secret CLOUDFLARE_WORKERS_TOKEN (a Cloudflare API token with Workers Scripts: Edit), then press Re-run failed jobs. docs/DEPLOYS.md";
    const l = deploysLine({
      deploys: { run: run({ conclusion: "failure", jobs: [{ name: "File service", conclusion: "failure" }, { name: "Edge functions", conclusion: "success" }], errors: [said] }) },
      main, now: NOW,
    });
    expect([l.level, l.title, l.why, l.action?.href]).toEqual(["act", "Automatic deploys: a key is missing", said, DEPLOYS_GUIDE_URL]);
  });
  test("any other failure: what it said, else which part, and the run", () => {
    const l = deploysLine({ deploys: { run: run({ conclusion: "failure", errors: ["chat: Supabase refused the deploy."] }) }, main, now: NOW });
    expect([l.level, l.title, l.why, l.action?.href]).toEqual(["act", "Automatic deploys: the deploy of aaaaaaa failed", "chat: Supabase refused the deploy.", "https://github.com/x/actions/runs/7"]);
    const bare = deploysLine({ deploys: { run: run({ conclusion: "failure", jobs: [{ name: "Edge functions", conclusion: "failure" }] }) }, main, now: NOW });
    expect(bare.why).toBe("The Edge functions part failed.");
  });
  test("cancelled: said, with a way to start one", () => {
    expect(deploysLine({ deploys: { run: run({ conclusion: "cancelled" }) }, main, now: NOW })).toMatchObject({ level: "info", title: 'Automatic deploys: the last one ended "cancelled"' });
  });
  test("the deploy's ::error:: lines, without GitHub's exit-code line, each once", () => {
    expect(deployErrors([
      { annotation_level: "failure", message: "Process completed with exit code 1." },
      { annotation_level: "failure", message: " chat: refused. " },
      { annotation_level: "failure", message: "chat: refused." },
      { annotation_level: "warning", message: "a warning" },
      null,
      { annotation_level: "failure", message: "x".repeat(500) },
    ])).toEqual(["chat: refused.", "x".repeat(400)]);
  });
  test("the file service line points to the automatic deploy once it is on main", () => {
    const worker = { reached: true, version: { id: "v", tag: "333333333333-abcdef0", at: null } };
    const byHand = workerLine({ build, worker, now: NOW });
    expect(byHand.action).toEqual({ kind: "copy", label: "Copy the deploy command", text: WORKER_DEPLOY_COMMAND });
    const auto = workerLine({ build, worker, now: NOW, deploys: { run: null } });
    expect(auto.action).toEqual({ kind: "link", label: "Open the automatic deploy", href: DEPLOYS_URL });
    expect(auto.fix).toContain("Run workflow");
    expect(workerLine({ build, worker, now: NOW, deploys: null }).action?.kind).toBe("copy");
  });
});
