// Admin > Fix it, "Is everything on main's code?" (src/lib/ops/versions.ts, 8 Dec 2026), in the owner's words.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  DEPLOYS_GUIDE_URL, DEPLOYS_URL, LAPTOP_INSTALLER_URL, LEVEL_WORDS, MAIN_CHECKS_URL, WORKER_DEPLOY_COMMAND, cleanVm, compareVersions, deployErrors,
  deploysLine, heldBackUpdateLine, laptopLines, parseWorkerTag, serverAddress, serverUpdateCommand, serverVersionLine, versionLines, versionsSummary, websiteLine,
  workerLine, type BuildStamp, type DeployRun, type MainChecksRun, type VersionsInput,
} from "../src/lib/ops/versions";
import { updateAnswerWords, updateLogWords, type ServerUpdate } from "../src/lib/ops/lessonHealth";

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

/** A commit or fingerprint in words the owner reads (8 Dec 2026, "what?"): 7 or more hex characters in a row. */
const HASHY = /\b[0-9a-f]{7,}\b/;
const words = (l: { title: string; why: string; fix: string }) => `${l.title} ${l.why} ${l.fix}`;

describe("website", () => {
  test("same commit as main: up to date", () => {
    expect(websiteLine({ build, main: { sha: A, at: ago(H) }, pages: null, now: NOW }).level).toBe("ok");
  });
  test("main moved on and Cloudflare built it: reload, no commit numbers", () => {
    const l = websiteLine({ build, main: { sha: B, at: ago(H) }, pages: { status: "completed", conclusion: "success", url: "https://x" }, now: NOW });
    expect([l.level, l.title, l.action?.kind]).toEqual(["act", "Website: a newer version is ready", "reload"]);
    expect(l.why).toBe("This page is an older version. It came out 60 min ago.");
  });
  test("main is being built: updating, nothing to do", () => {
    const l = websiteLine({ build, main: { sha: B, at: ago(60_000) }, pages: { status: "in_progress", conclusion: null, url: null }, now: NOW });
    expect([l.level, l.fix, l.action]).toEqual(["wait", "", undefined]);
    expect(l.why).toBe("It takes about 5 minutes; reload this page afterwards. It came out 1 min ago.");
  });
  test("Cloudflare failed to build main: the build log", () => {
    const l = websiteLine({ build, main: { sha: B, at: ago(H) }, pages: { status: "completed", conclusion: "failure", url: "https://dash/log" }, now: NOW });
    expect([l.level, l.title, l.action?.kind, l.action?.href]).toEqual(["act", "Website: the newer version didn't build", "link", "https://dash/log"]);
  });
  test("GitHub unreachable, a test copy, a build without git: said, never alarming", () => {
    expect(websiteLine({ build, main: null, pages: null, now: NOW })).toMatchObject({ level: "info", title: "Website: can't check right now" });
    expect(websiteLine({ build: { ...build, branch: "claude/x" }, main: { sha: B, at: null }, pages: null, now: NOW }).title).toBe("Website: this is a test copy");
    expect(websiteLine({ build: { ...build, sha: null }, main: { sha: B, at: null }, pages: null, now: NOW }).level).toBe("info");
  });
});

describe("file service Worker", () => {
  const v = (tag: string | null) => ({ reached: true, version: { id: "v1", tag, at: ago(2 * H) } });
  test("same fingerprint as main: up to date, without the fingerprint", () => {
    const l = workerLine({ build, worker: v("222222222222-abcdef0"), now: NOW });
    expect([l.level, l.title]).toEqual(["ok", "File service: up to date"]);
    expect(l.why).toStartWith("Updated ");
    expect(words(l)).not.toMatch(HASHY);
  });
  test("a different fingerprint: update, with the command (before automatic updates)", () => {
    const l = workerLine({ build, worker: v("333333333333-abcdef0"), now: NOW });
    expect([l.level, l.title, l.action?.kind, l.action?.text]).toEqual(["act", "File service: an older version is running", "copy", WORKER_DEPLOY_COMMAND]);
  });
  test("no version said yet: update once", () => {
    const l = workerLine({ build, worker: v(null), now: NOW });
    expect([l.level, l.title, l.action?.kind]).toEqual(["info", "File service: version not known yet", "copy"]);
    expect(workerLine({ build, worker: { reached: true, version: null }, now: NOW }).why).toBe("It says its version after its next update.");
  });
  test("no answer at all: act", () => {
    expect(workerLine({ build, worker: { reached: false, version: null }, now: NOW }).title).toBe("File service: not answering");
  });
  test("a build without main's fingerprint cannot compare", () => {
    expect(workerLine({ build: { ...build, worker: null }, worker: v("333333333333-abcdef0"), now: NOW }).level).toBe("info");
  });
});

describe("lesson server", () => {
  const row = (code: string | null, state = "idle", addr: string | null = "168.1.2.3") => ({
    lastSeen: ago(60_000), state, version: `${A} 2026-12-07T10:00:00+07:00`, startedAt: ago(H), detail: code ? { code } : {}, addr,
  });
  test("the address it checked in from fills in the command: IPv4 only, never typed", () => {
    expect(serverAddress(row("1"))).toBe("ubuntu@168.1.2.3");
    expect(serverAddress(row("1", "idle", "2001:db8::5"))).toBe("");
    expect(serverAddress(row("1", "idle", "300.1.2.3"))).toBe("");
    expect(serverAddress(row("1", "idle", null))).toBe("");
    expect(serverAddress(null)).toBe("");
  });
  test("same fingerprint: up to date, with the version's date and no numbers", () => {
    const l = serverVersionLine({ build, server: row("111111111111"), now: NOW });
    expect([l.level, l.title, l.why]).toEqual(["ok", "Lesson server: up to date", "Its version is from 7 Dec 10:00."]);
  });
  test("different and idle: act, with the command already filled in", () => {
    const l = serverVersionLine({ build, server: row("999999999999"), now: NOW });
    expect([l.level, l.title, l.action?.kind]).toEqual(["act", "Lesson server: an older version is running", "copy"]);
    expect(l.action?.text).toContain("-Vm ubuntu@168.1.2.3");
    expect(l.fix).toBe("Between lessons, on Victor open PowerShell in the HEC folder, paste the command and press Enter. It takes about 2 minutes. After this one update, a button here does it.");
    expect(words(l)).not.toMatch(HASHY);
  });
  test("different while making a report: wait for it, then the same command", () => {
    const l = serverVersionLine({ build, server: row("999999999999", "working"), now: NOW });
    expect([l.level, l.title, l.action?.kind]).toEqual(["act", "Lesson server: an older version, busy now", "copy"]);
    expect(l.fix).toStartWith("It is making a lesson's report now.");
  });
  test("no address yet: no command to copy, update it once", () => {
    const l = serverVersionLine({ build, server: row("999999999999", "idle", null), now: NOW });
    expect([l.level, l.action]).toEqual(["act", undefined]);
    expect(l.fix).toStartWith("Update it once from Victor");
  });
  test("older code that does not say its fingerprint: update once", () => {
    const l = serverVersionLine({ build, server: row(null), now: NOW });
    expect([l.level, l.title]).toEqual(["info", "Lesson server: version not known yet"]);
    expect(words(l)).not.toMatch(HASHY);
  });
  test("never checked in, or not readable", () => {
    expect(serverVersionLine({ build, server: null, now: NOW }).title).toBe("Lesson server: not reporting yet");
    expect(serverVersionLine({ build, server: undefined, now: NOW }).title).toBe("Lesson server: not checked");
  });

  // "Update the server" (20261208220000): the button where the server has its updater, refused while it is busy.
  const withUpdater = (code: string | null, state = "idle", doing?: string) => {
    const r = row(code, state);
    return { ...r, detail: { ...r.detail, updater: true, ...(doing ? { doing } : {}) } };
  };
  const ask = (state: string, extra: Partial<ServerUpdate> = {}): ServerUpdate => ({
    id: "u1", state, askedAt: ago(5 * 60_000), takenAt: null, finishedAt: null, note: null, ...extra,
  });
  test("an older version on a server with its updater: the Update button, not the command", () => {
    const l = serverVersionLine({ build, server: withUpdater("999999999999"), now: NOW, update: null });
    expect([l.level, l.title, l.action?.kind, l.action?.label]).toEqual(["act", "Lesson server: an older version is running", "update", "Update the server"]);
    expect(l.fix).toStartWith("Press Update the server.");
    expect(words(l)).not.toMatch(HASHY);
  });
  test("busy with a lesson: no button, and why", () => {
    const l = serverVersionLine({ build, server: withUpdater("999999999999", "working", "lesson"), now: NOW, update: null });
    expect([l.level, l.title, l.action]).toEqual(["act", "Lesson server: an older version, busy now", undefined]);
    expect(l.fix).toStartWith("It is busy now, so it can't update.");
  });
  test("version not known yet but the updater is there: the button too", () => {
    expect(serverVersionLine({ build, server: withUpdater(null), now: NOW, update: null }).action?.kind).toBe("update");
  });
  test("asked: updating by itself, nothing to do", () => {
    const w = serverVersionLine({ build, server: withUpdater("999999999999"), now: NOW, update: ask("waiting") });
    expect([w.level, w.title, w.action, w.fix]).toEqual(["wait", "Lesson server: update asked for", undefined, ""]);
    expect(w.why).toBe("Asked at 09:55. It starts when the server next looks for work, within a few minutes.");
    const busy = serverVersionLine({ build, server: withUpdater("999999999999", "working", "lesson"), now: NOW, update: ask("waiting") });
    expect(busy.why).toContain("after the work it is doing now");
    const t = serverVersionLine({ build, server: withUpdater("999999999999", "working", "update"), now: NOW, update: ask("taken") });
    expect([t.level, t.title, t.action]).toEqual(["wait", "Lesson server: updating itself", undefined]);
    expect(LEVEL_WORDS[t.level]).toBe("Updating, nothing to do");
  });
  test("an update that did not work says why, and the button is back", () => {
    const l = serverVersionLine({ build, server: withUpdater("999999999999"), now: NOW, update: ask("failed", { finishedAt: ago(60_000), note: "download_failed" }) });
    expect(l.why).toStartWith("The last update did not work: it could not download the newest version from GitHub");
    expect(l.action?.kind).toBe("update");
    const old = serverVersionLine({ build, server: withUpdater("999999999999"), now: NOW, update: ask("failed", { finishedAt: ago(25 * H), note: "download_failed" }) });
    expect(old.why).not.toContain("did not work");
  });
  test("after an update: up to date, and when it updated", () => {
    const l = serverVersionLine({ build, server: withUpdater("111111111111"), now: NOW, update: ask("done", { finishedAt: ago(10 * 60_000) }) });
    expect([l.level, l.why]).toEqual(["ok", "Its version is from 7 Dec 10:00. It updated itself at 09:50."]);
  });
});

describe("the Update button's words (src/lib/ops/lessonHealth.ts)", () => {
  test("each answer in plain words", () => {
    expect(updateAnswerWords({ ok: true, id: "u" }).text).toStartWith("Asked.");
    expect(updateAnswerWords({ ok: true, already: true, state: "taken" }).text).toStartWith("It is updating now.");
    expect(updateAnswerWords({ ok: false, reason: "busy", doing: "lesson" }).text).toBe("Not now: the server is making a lesson's report. Press again when it is done (a lesson takes up to 2 hours).");
    expect(updateAnswerWords({ ok: false, reason: "busy", doing: "lark" }).text).toContain("making Lark mic tracks");
    expect(updateAnswerWords({ ok: false, reason: "no_updater" }).text).toStartWith("This server can't update itself yet.");
    expect(updateAnswerWords({ ok: false, reason: "stopped" }).ok).toBe(false);
  });
  test("the history says what happened", () => {
    expect(updateLogWords("server_update", true, undefined, undefined)).toBe("Asked");
    expect(updateLogWords("server_update", false, "busy", "lesson")).toStartWith("Not now: the server is making");
    expect(updateLogWords("server_update_done", true, undefined, undefined)).toBe("Updated");
    expect(updateLogWords("server_update_done", true, "already", undefined)).toBe("It already had the newest version");
    expect(updateLogWords("server_update_done", false, "install_failed", undefined)).toBe("Installing the new version failed, so it went back to the one it had");
  });
});

describe("classroom laptop", () => {
  const dev = (device: string, version: string | null, seenAgo: number) => ({ device, version, lastSeen: ago(seenAgo), firstSeen: ago(10 * 24 * H), detail: {} });
  const release = { version: "1.0.33", at: ago(5 * H) };
  test("no table yet: no line; no laptop yet: said", () => {
    expect(laptopLines({ devices: null, release, now: NOW })).toEqual([]);
    expect(laptopLines({ devices: [], release, now: NOW })[0].title).toBe("Classroom laptop: not reporting yet");
  });
  test("newest version: up to date", () => {
    const [l] = laptopLines({ devices: [dev("d-12345678", "1.0.33", 60_000)], release, now: NOW });
    expect([l.level, l.title, l.why]).toEqual(["ok", "Classroom laptop: app up to date (1.0.33)", "The app is open now."]);
  });
  test("behind, open, release hours old: needs you, with the tray step and the installer", () => {
    const [l] = laptopLines({ devices: [dev("d-12345678", "1.0.9", 60_000)], release, now: NOW });
    expect([l.level, l.title, l.action?.href]).toEqual(["act", "Classroom laptop: app needs an update", LAPTOP_INSTALLER_URL]);
    expect(l.why).toBe("It has 1.0.9; 1.0.33 is out. The app is open now.");
    expect(l.fix).toContain("Restart to update");
  });
  test("behind but the release is new, or the laptop is closed: it updates by itself", () => {
    const [fresh] = laptopLines({ devices: [dev("d-12345678", "1.0.30", 60_000)], release: { version: "1.0.33", at: ago(30 * 60_000) }, now: NOW });
    expect([fresh.level, fresh.title, fresh.action]).toEqual(["wait", "Classroom laptop: app updating by itself", undefined]);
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
    expect(laptopLines({ devices: [dev("d-12345678", "1.0.30", 2 * H)], release: null, now: NOW })[0]).toMatchObject({ level: "info", title: "Classroom laptop: app 1.0.30" });
  });
});

describe("summary", () => {
  const input: VersionsInput = {
    build, main: { sha: A, at: ago(H) }, pages: null, worker: { reached: true, version: { id: "v", tag: "222222222222-abcdef0", at: null } },
    server: { lastSeen: ago(60_000), state: "idle", version: A, startedAt: null, detail: { code: "111111111111" }, addr: "168.1.2.3" },
    devices: [{ device: "d-12345678", version: "1.0.33", lastSeen: ago(60_000), firstSeen: null, detail: {} }],
    release: { version: "1.0.33", at: ago(5 * H) }, now: NOW,
    deploys: { run: { id: 1, status: "completed", conclusion: "success", sha: A, at: ago(H), url: "https://github.com/run/1", jobs: null, errors: [] } },
  };
  test("all on the newest version", () => {
    const lines = versionLines(input);
    expect(lines.map((l) => l.part)).toEqual(["website", "worker", "deploys", "server", "laptop"]);
    expect(versionsSummary(lines)).toEqual({ level: "ok", title: "Everything is on the newest version" });
  });
  test("counts what needs the owner first, then what is updating by itself", () => {
    const behind = versionLines({ ...input, deploys: null, worker: { reached: true, version: { id: "v", tag: "333333333333", at: null } }, server: { ...input.server!, detail: { code: "x".repeat(12) } } });
    expect(versionsSummary(behind)).toEqual({ level: "act", title: "2 parts need you" });
    const updating = versionLines({ ...input, main: { sha: B, at: ago(60_000) }, pages: { status: "queued", conclusion: null, url: null } });
    // The website is building the change and the automatic update waits for its checks: both by themselves.
    expect(versionsSummary(updating)).toEqual({ level: "wait", title: "2 parts are updating by themselves" });
    expect(versionsSummary(versionLines({ ...input, main: null })).level).toBe("info");
  });
  test("a file service change on its way with the automatic update is not the owner's job", () => {
    const l = versionLines({ ...input, main: { sha: B, at: ago(5 * 60_000) }, worker: { reached: true, version: { id: "v", tag: "333333333333", at: null } } })
      .find((x) => x.part === "worker")!;
    expect([l.level, l.title, l.action]).toEqual(["wait", "File service: updating by itself", undefined]);
  });
  test("the badges say what each level means", () => {
    expect(LEVEL_WORDS).toEqual({ ok: "Up to date", act: "Needs you", wait: "Updating, nothing to do", info: "Not known yet" });
  });
  test("no line, in any state, shows a commit or fingerprint", () => {
    const states: VersionsInput[] = [
      input,
      { ...input, main: { sha: B, at: ago(2 * H) }, pages: { status: "completed", conclusion: "failure", url: "u" } },
      { ...input, main: { sha: B, at: ago(5 * 60_000) }, pages: null, worker: { reached: true, version: { id: "v", tag: "333333333333-abcdef0", at: ago(H) } } },
      { ...input, server: { ...input.server!, detail: { code: "999999999999" }, state: "working" } },
      { ...input, deploys: { run: { ...input.deploys!.run!, status: "in_progress", conclusion: null } } },
      { ...input, deploys: { run: { ...input.deploys!.run!, conclusion: "failure", errors: [] } } },
      { ...input, deploys: { run: { ...input.deploys!.run!, conclusion: "skipped" } } },
      { ...input, checks: { id: 9, status: "completed", conclusion: "failure", sha: A, at: ago(5 * 60_000), url: "https://github.com/run/9" } },
      { ...input, main: { sha: B, at: ago(3 * H) } },
    ];
    for (const st of states) for (const l of versionLines(st)) expect(words(l)).not.toMatch(HASHY);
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

  test("not read, not set up yet, never ran: said plainly, nothing to do", () => {
    expect(deploysLine({ deploys: undefined, main, now: NOW })).toMatchObject({ level: "info", title: "Automatic updates: can't check right now" });
    expect(deploysLine({ deploys: null, main, now: NOW })).toMatchObject({ level: "info", title: "Automatic updates: not set up yet" });
    const none = deploysLine({ deploys: { run: null }, main, now: NOW });
    expect([none.level, none.title, none.action]).toEqual(["info", "Automatic updates: none yet", undefined]);
  });
  test("the last one is the newest change and worked: ok, with when", () => {
    const l = deploysLine({ deploys: { run: run() }, main, now: NOW });
    expect([l.level, l.title]).toEqual(["ok", "Automatic updates: working"]);
    expect(l.why).toStartWith("The last one went out ");
  });
  test("running now: updating, nothing to do", () => {
    const l = deploysLine({ deploys: { run: run({ status: "in_progress", conclusion: null }) }, main, now: NOW });
    expect([l.level, l.title, l.fix, l.action]).toEqual(["wait", "Automatic updates: updating now", "", undefined]);
  });
  test("a newer change: on its way for 45 minutes, then its checks probably failed", () => {
    const soon = deploysLine({ deploys: { run: run() }, main: { sha: B, at: ago(10 * 60_000) }, now: NOW });
    expect([soon.level, soon.title, soon.fix]).toEqual(["wait", "Automatic updates: a new change is on its way", ""]);
    const late = deploysLine({ deploys: { run: run() }, main: { sha: B, at: ago(2 * H) }, now: NOW });
    expect([late.level, late.title, late.action?.href]).toEqual(["act", "Automatic updates: the newest change did not go out", MAIN_CHECKS_URL]);
    expect(late.why).toBe("A change goes out only when its checks pass, and the one from 2 h ago did not pass.");
  });
  test("a missing key: what the update said, and the guide to adding it", () => {
    const said = "The file service was not deployed: add the repository secret CLOUDFLARE_WORKERS_TOKEN (a Cloudflare API token with Workers Scripts: Edit), then press Re-run failed jobs. docs/DEPLOYS.md";
    const l = deploysLine({
      deploys: { run: run({ conclusion: "failure", jobs: [{ name: "File service", conclusion: "failure" }, { name: "Edge functions", conclusion: "success" }], errors: [said] }) },
      main, now: NOW,
    });
    expect([l.level, l.title, l.why, l.action?.href]).toEqual(["act", "Automatic updates: a key is missing", said, DEPLOYS_GUIDE_URL]);
  });
  test("any other failure: what it said, else which part, and the run", () => {
    const l = deploysLine({ deploys: { run: run({ conclusion: "failure", errors: ["chat: Supabase refused the deploy."] }) }, main, now: NOW });
    expect([l.level, l.title, l.action?.href]).toEqual(["act", "Automatic updates: the last one failed", "https://github.com/x/actions/runs/7"]);
    expect(l.why).toBe("chat: Supabase refused the deploy. What it did not update keeps running the version before.");
    const bare = deploysLine({ deploys: { run: run({ conclusion: "failure", jobs: [{ name: "Edge functions", conclusion: "failure" }] }) }, main, now: NOW });
    expect(bare.why).toStartWith("The Edge functions part failed.");
  });
  test("cancelled: held back in red (act), with a way to start one", () => {
    const l = deploysLine({ deploys: { run: run({ conclusion: "cancelled" }) }, main, now: NOW });
    expect([l.level, l.title, l.action?.href]).toEqual(["act", "Automatic updates: the last one was stopped", DEPLOYS_URL]);
    expect(heldBackUpdateLine({ deploys: { run: run({ conclusion: "cancelled" }) }, main, now: NOW })?.level).toBe("act");
  });
  test("skipped deploy (when website checks failed): immediately red (act), not info, even within 5 minutes", () => {
    const freshMain = { sha: B, at: ago(5 * 60_000) };
    const skipped = run({ conclusion: "skipped", sha: B, at: ago(4 * 60_000) });
    const l = deploysLine({ deploys: { run: skipped }, main: freshMain, now: NOW });
    expect([l.level, l.title, l.action?.href]).toEqual(["act", "Automatic updates: held back by a failed check", MAIN_CHECKS_URL]);
    expect(l.why).toContain("held back");
    expect(heldBackUpdateLine({ deploys: { run: skipped }, main: freshMain, now: NOW })?.title).toBe(l.title);
    // If a brand-new commit C came in 2 minutes after B's skipped deploy, C is still on its way.
    const newer = deploysLine({ deploys: { run: skipped }, main: { sha: "c".repeat(40), at: ago(2 * 60_000) }, now: NOW });
    expect([newer.level, newer.title]).toEqual(["wait", "Automatic updates: a new change is on its way"]);
  });
  test("failed or stopped main checks turn Fix it red immediately (under 15 minutes), and wait while running", () => {
    const freshMain = { sha: B, at: ago(8 * 60_000) };
    const prevOk = run({ conclusion: "success", sha: A, at: ago(2 * H) });
    const check = (over: Partial<MainChecksRun> = {}): MainChecksRun => ({
      id: 99, status: "completed", conclusion: "failure", sha: B, at: ago(2 * 60_000), url: "https://github.com/x/actions/runs/99", ...over,
    });
    const failed = deploysLine({ deploys: { run: prevOk }, main: freshMain, checks: check(), now: NOW });
    expect([failed.level, failed.title, failed.action?.href]).toEqual([
      "act", "Automatic updates: held back by a failed check", "https://github.com/x/actions/runs/99",
    ]);
    expect(heldBackUpdateLine({ deploys: { run: prevOk }, main: freshMain, checks: check(), now: NOW })).toEqual(failed);

    const stopped = deploysLine({ deploys: { run: prevOk }, main: freshMain, checks: check({ conclusion: "cancelled" }), now: NOW });
    expect([stopped.level, stopped.title]).toEqual(["act", "Automatic updates: held back because checks were stopped"]);

    const running = deploysLine({ deploys: { run: prevOk }, main: freshMain, checks: check({ status: "in_progress", conclusion: null }), now: NOW });
    expect([running.level, running.title]).toEqual(["wait", "Automatic updates: a new change is on its way"]);
    expect(heldBackUpdateLine({ deploys: { run: prevOk }, main: freshMain, checks: check({ status: "in_progress", conclusion: null }), now: NOW })).toBeNull();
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
  test("the file service line points to the automatic updates once they are on main", () => {
    const worker = { reached: true, version: { id: "v", tag: "333333333333-abcdef0", at: null } };
    const byHand = workerLine({ build, worker, now: NOW });
    expect(byHand.action).toEqual({ kind: "copy", label: "Copy the update command", text: WORKER_DEPLOY_COMMAND });
    const auto = workerLine({ build, worker, now: NOW, deploys: { run: null } });
    expect(auto.action).toEqual({ kind: "link", label: "Open the automatic updates", href: DEPLOYS_URL });
    expect(auto.fix).toContain("Run workflow");
    expect(workerLine({ build, worker, now: NOW, deploys: null }).action?.kind).toBe("copy");
  });
});

describe("which build the open page is", () => {
  test("read from the page's own HTML, written by the build; unknown where it is missing or broken", async () => {
    const { buildStamp } = await import("../src/components/admin/fixit/versionsData");
    const { buildStamp: plugin, BUILD_META } = await import("./vite/build-stamp.mjs");
    const [tag] = plugin({ repo: new URL("..", import.meta.url).pathname }).transformIndexHtml();
    expect(tag.attrs.name).toBe(BUILD_META);
    expect(tag.attrs.content).not.toMatch(/["<>\\]/);
    const page = (content: string | null) => ({ querySelector: (q: string) => (q === `meta[name="${BUILD_META}"]` && content !== null ? { getAttribute: () => content } : null) }) as unknown as Document;
    const got = buildStamp(page(tag.attrs.content));
    expect(Date.parse(got.at ?? "")).toBeGreaterThan(0);
    expect(got.server).toMatch(/^[0-9a-f]{12}$/);
    const none = { sha: null, branch: null, at: null, server: null, worker: null };
    for (const broken of [null, "", "%", "{}", "%5B1%5D"]) expect(buildStamp(page(broken))).toEqual(none);
  });
});
