// Admin > Control center (owner, 9 Dec 2026): the words and gauges of src/lib/ops/controlCenter.ts. The owner is not
// an engineer, so what each state says, and what it tells them to press, is what these check.
import { describe, expect, test } from "bun:test";
import {
  COMMAND_TEXT, FREE_DB_LIMIT_BYTES, RESTART_SHOWN_MS, agoWords, bytesWords, commandAnswerWords, commandProgress, controlLogWords,
  databaseGauges, databasePlace, databaseState, durationWords, lessonNowWords, levelTone, overallWords, parseView, parseVitals,
  pushPing, restartAnswerWords, runningForWords, serverGauges, serverPlace, serverState, serverVitals, setupWords, sparkPoints,
  standbyFixWords, updateProgress, worst,
  type DatabaseInput, type DbVitals, type Machine, type SupabaseView,
} from "../src/lib/ops/controlCenter";
import type { ServerCheckin } from "../src/lib/ops/lessonHealth";

const MB = 1024 * 1024;
const NOW = Date.parse("2026-12-09T12:00:00Z"); // 19:00 in Hanoi
const ago = (ms: number) => new Date(NOW - ms).toISOString();

const vitals = (o: Partial<DbVitals> = {}): DbVitals => ({
  at: ago(0), sizeBytes: 121 * MB, connections: 22, maxConnections: 60, active: 1, longestS: 0, startedAt: ago(5 * 3600_000),
  slotBehindBytes: 0, slotActive: true, recording: 0, uploading: 0, ...o,
});
const machine = (swapUsedMb = 20): Machine => ({
  memTotal: 420 * MB, memAvailable: 120 * MB, swapTotal: 1024 * MB, swapFree: (1024 - swapUsedMb) * MB, load1: 0.4, cores: 2, diskSize: 8e9, diskAvail: 7e9,
});
const view = (o: Partial<SupabaseView> = {}): SupabaseView => ({
  at: ago(0), mgmt: true, fallback: true, how: "db",
  project: { status: "ACTIVE_HEALTHY", region: "ap-southeast-1", version: "17.6" },
  services: ["db", "auth", "rest", "storage", "realtime", "pooler"].map((name) => ({ name, status: "ACTIVE_HEALTHY" })),
  machine: machine(), ...o,
});
const input = (o: Partial<DatabaseInput> = {}): DatabaseInput => ({
  vitals: vitals(), silent: false, silentSince: null, view: view(), pingMs: 86, restartedAt: null, now: NOW, ...o,
});
const checkin = (o: Partial<ServerCheckin> = {}): ServerCheckin => ({
  lastSeen: ago(60_000), state: "idle", version: "abc1234 2026-12-08T02:12:00Z", startedAt: ago(3 * 86400_000), detail: {}, ...o,
});

describe("small words", () => {
  test("sizes, durations and how long ago", () => {
    expect(bytesWords(121 * MB)).toBe("121 MB");
    expect(bytesWords(1.25 * 1024 * MB)).toBe("1.3 GB");
    expect(bytesWords(null)).toBe("0 MB");
    expect(durationWords(45)).toBe("45 s");
    expect(durationWords(12 * 60)).toBe("12 min");
    expect(durationWords(3 * 3600 + 5 * 60)).toBe("3 h 5 min");
    expect(durationWords(3 * 86400)).toBe("3 days");
    expect(agoWords(ago(20_000), NOW)).toBe("just now");
    expect(agoWords(ago(5 * 60_000), NOW)).toBe("5 min ago");
    expect(agoWords(null, NOW)).toBe("");
  });
  test("the worst level leads", () => {
    expect(worst(["ok", "watch", "ok"])).toBe("watch");
    expect(worst(["wait", "act"])).toBe("act");
    expect(worst([])).toBe("ok");
    expect(levelTone("act")).toBe("danger");
    expect(levelTone("watch")).toBe("warn");
    expect(levelTone("ok")).toBe("success");
    expect(levelTone("wait")).toBe("neutral");
  });
});

describe("what comes in", () => {
  test("ops_db_vitals", () => {
    const v = parseVitals({ at: "x", size_bytes: "126877696", connections: 22, max_connections: 60, active: 1, longest_s: 2.5, started_at: "2026-12-09T21:17:00Z", slot_behind_bytes: null, slot_active: true, recording: 1, uploading: 0 });
    expect(v).toMatchObject({ sizeBytes: 126877696, connections: 22, maxConnections: 60, longestS: 2.5, slotBehindBytes: null, slotActive: true, recording: 1 });
    expect(parseVitals({ connections: 1 })).toBeNull();
    expect(parseVitals(null)).toBeNull();
  });
  test("ops-control's status", () => {
    const v = parseView({ at: "t", mgmt: true, fallback: false, how: "list", project: { status: "RESTARTING", region: "ap-southeast-1" }, services: [{ name: "db", status: "UNHEALTHY" }], machine: { memTotal: 1, memAvailable: "2" } });
    expect(v).toMatchObject({ mgmt: true, fallback: false, how: "list", project: { status: "RESTARTING", region: "ap-southeast-1", version: null }, services: [{ name: "db", status: "UNHEALTHY" }] });
    expect(v?.machine?.memAvailable).toBe(2);
    expect(v?.machine?.swapFree).toBeNull();
    expect(parseView({})).toMatchObject({ mgmt: false, fallback: false, how: "db", project: null, services: null, machine: null });
  });
  test("the lesson server's own figures ride in its check-in", () => {
    expect(serverVitals(checkin())).toBeNull();
    expect(serverVitals(checkin({ detail: { vm: { load: 3.1, cores: 4, mem_mb: 23998, mem_free_mb: 20000, disk_gb: 200, disk_free_gb: 186.4, up_s: 259200 } } })))
      .toEqual({ load: 3.1, cores: 4, memMb: 23998, memFreeMb: 20000, swapMb: null, diskGb: 200, diskFreeGb: 186.4, upS: 259200 });
  });
});

describe("the rings", () => {
  test("the database's memory turns red only when it borrows a lot of disk (the 8 Dec freeze)", () => {
    const [mem] = databaseGauges(vitals(), machine(20));
    expect(mem).toMatchObject({ key: "memory", figure: "71%", level: "ok", sub: "of 420 MB, plus 20 MB borrowed from disk" });
    expect(databaseGauges(vitals(), machine(650))[0].level).toBe("watch");
    expect(databaseGauges(vitals(), machine(900))[0].level).toBe("act");
    expect(databaseGauges(vitals(), null)[0]).toMatchObject({ value: null, figure: "–", level: "unknown" });
  });
  test("size against the free plan's 500 MB, connections against the limit", () => {
    const g = databaseGauges(vitals(), machine());
    expect(g[1]).toMatchObject({ key: "size", figure: "121 MB", sub: "of 500 MB on the free plan", level: "ok" });
    expect(databaseGauges(vitals({ sizeBytes: 460 * MB }), machine())[1].level).toBe("act");
    expect(databaseGauges(vitals({ sizeBytes: 380 * MB }), machine())[1].level).toBe("watch");
    expect(g[2]).toMatchObject({ key: "connections", figure: "22", sub: "of 60 allowed", level: "ok" });
    expect(databaseGauges(vitals({ connections: 54 }), machine())[2].level).toBe("act");
    expect(databaseGauges(null, machine()).slice(1).every((x) => x.level === "unknown")).toBe(true);
  });
  test("the lesson server: a lesson's busy processor is its job, a full disk is not", () => {
    expect(serverGauges(null).map((x) => x.level)).toEqual(["unknown", "unknown", "unknown"]);
    const g = serverGauges({ load: 3.2, cores: 4, memMb: 24 * 1024, memFreeMb: 1024, swapMb: 0, diskGb: 200, diskFreeGb: 10, upS: 1 });
    expect(g[0]).toMatchObject({ key: "cpu", figure: "80%", level: "ok", sub: "4 cores" });
    expect(g[1]).toMatchObject({ key: "memory", level: "act" });
    expect(g[2]).toMatchObject({ key: "disk", figure: "95%", level: "act", sub: "10 GB free of 200 GB" });
  });
});

describe("the main database's state", () => {
  test("running: says how fast it answers", () => {
    expect(databaseState(input())).toMatchObject({ level: "ok", badge: "Running", why: "Answers in 86 ms." });
  });
  test("Supabase restarting it, or the page's own press in its first minute", () => {
    expect(databaseState(input({ view: view({ project: { status: "RESTARTING", region: null, version: null } }) })).badge).toBe("Restarting");
    expect(databaseState(input({ restartedAt: NOW - 30_000 }))).toMatchObject({ level: "wait", badge: "Restarting" });
    expect(databaseState(input({ restartedAt: NOW - 3 * 60_000, silent: true, silentSince: NOW - 60_000 })).badge).toBe("Restarting");
    // back and healthy: running again
    expect(databaseState(input({ restartedAt: NOW - 3 * 60_000 })).badge).toBe("Running");
    // silent long after the press: a freeze again, not "Restarting"
    expect(databaseState(input({ restartedAt: NOW - RESTART_SHOWN_MS - 1000, silent: true, silentSince: NOW - 60_000 })).badge).toBe("Not answering");
  });
  test("not answering: the 8 Dec freeze, with the restart named", () => {
    const s = databaseState(input({ silent: true, silentSince: NOW - 2 * 60_000 }));
    expect(s).toMatchObject({ level: "act", badge: "Not answering" });
    expect(s.why).toContain("No answer for 2 min.");
    expect(s.why).toContain("Supabase says the server is up");
    expect(databaseState(input({ silent: true, silentSince: NOW - 10_000 })).why).toContain("No answer in the last few seconds.");
    expect(s.why).toContain("restart");
  });
  test("paused by Supabase: restore, not restart", () => {
    const s = databaseState(input({ view: view({ project: { status: "INACTIVE", region: null, version: null } }) }));
    expect(s).toMatchObject({ level: "act", badge: "Paused" });
    expect(s.why).toContain("Restore project");
  });
  test("memory, services, size and speed, worst first", () => {
    expect(databaseState(input({ view: view({ machine: machine(900) }) }))).toMatchObject({ level: "act", badge: "Out of memory" });
    const down = view({ services: [{ name: "auth", status: "UNHEALTHY" }, { name: "db", status: "ACTIVE_HEALTHY" }] });
    expect(databaseState(input({ view: down }))).toMatchObject({ level: "watch", badge: "Part down", title: "Sign-in is not healthy" });
    expect(databaseState(input({ vitals: vitals({ sizeBytes: FREE_DB_LIMIT_BYTES * 0.92 }) })).badge).toBe("Nearly full");
    expect(databaseState(input({ pingMs: 2400 }))).toMatchObject({ level: "watch", badge: "Slow", why: "It takes 2.4 s to answer. Pages feel slow." });
    expect(databaseState(input({ vitals: vitals({ longestS: 45 }) })).why).toContain("45 s");
    expect(databaseState(input({ view: view({ machine: machine(650) }) })).badge).toBe("Short of memory");
    // 10 Dec 2026: 290 MB right after a restart and 450 MB after a day are this server's usual level, not a fault.
    expect(databaseState(input({ view: view({ machine: machine(453) }) })).level).toBe("ok");
    expect(databaseState(input({ vitals: null, view: null, pingMs: null }))).toMatchObject({ level: "unknown", badge: "Checking" });
  });
});

describe("the lesson server's state", () => {
  test("checking, never checked in, stopped", () => {
    expect(serverState(undefined, NOW).badge).toBe("Checking");
    expect(serverState(null, NOW).badge).toBe("Not known");
    expect(serverState(checkin({ state: "stopping" }), NOW)).toMatchObject({ level: "act", badge: "Stopped" });
  });
  test("silent for 25 minutes between lessons: not reporting, with where to reboot it", () => {
    const s = serverState(checkin({ lastSeen: ago(25 * 60_000) }), NOW, { own: false });
    expect(s).toMatchObject({ level: "act", badge: "Not reporting" });
    expect(s.why).toContain("Oracle Cloud");
    // On our own server that restart would take the whole app offline.
    const own = serverState(checkin({ lastSeen: ago(25 * 60_000) }), NOW);
    expect(own.badge).toBe("Not reporting");
    expect(own.why).toContain("takes the app offline");
    expect(own.why).not.toContain("Reboot");
  });
  test("working on a lesson for an hour is fine", () => {
    const s = serverState(checkin({ state: "working", lastSeen: ago(60 * 60_000), detail: { doing: "lark" } }), NOW);
    expect(s).toMatchObject({ level: "ok", badge: "Working", title: "The lesson server is making Lark mic tracks" });
  });
  test("between lessons", () => {
    expect(serverState(checkin(), NOW)).toMatchObject({ level: "ok", badge: "Running" });
  });
  test("while the main database is frozen, its silence is not the server's fault", () => {
    const s = serverState(checkin({ lastSeen: ago(25 * 60_000) }), NOW, { dbSilent: true });
    expect(s).toMatchObject({ level: "unknown", badge: "Not known", title: "Waiting for the main database" });
    expect(s.why).toContain("Last heard from it 25 min ago.");
    expect(serverState(undefined, NOW, { dbSilent: true }).title).toBe("Waiting for the main database");
    expect(serverState(null, NOW, { dbSilent: true }).title).toBe("Waiting for the main database");
    // a fresh check-in still reads as running
    expect(serverState(checkin(), NOW, { dbSilent: true }).badge).toBe("Running");
  });
});

describe("the line at the top", () => {
  test("says what needs the owner, or that everything runs", () => {
    expect(overallWords(["ok", "ok", "ok"])).toEqual({ level: "ok", title: "Everything is running" });
    expect(overallWords(["act", "ok"]).title).toBe("One thing needs you");
    expect(overallWords(["act", "act", "watch"]).title).toBe("2 things need you");
    expect(overallWords(["watch", "ok"]).title).toBe("Running, with something to watch");
    expect(overallWords(["wait", "ok"]).title).toBe("Restarting, back in a few minutes");
    expect(overallWords(["unknown", "unknown"]).title).toBe("Checking…");
  });
});

describe("the lesson server's buttons", () => {
  test("only the ones that interrupt or replace something ask first", () => {
    expect(Object.entries(COMMAND_TEXT).filter(([, t]) => t.confirm).map(([k]) => k).sort()).toEqual(["fresh_copy", "reboot"]);
    expect(COMMAND_TEXT.reboot.tone).toBe("danger");
  });
  test("every answer is a sentence that says what to do", () => {
    expect(commandAnswerWords({ ok: true, id: "x" })).toEqual({ ok: true, text: "Asked. The server takes it within a minute, between lessons." });
    expect(commandAnswerWords({ ok: true, already: true, state: "taken" }).text).toContain("doing it now");
    expect(commandAnswerWords({ ok: false, reason: "busy", doing: "lark" }).text).toContain("making Lark mic tracks");
    expect(commandAnswerWords({ ok: false, reason: "other_open", command: "fresh_copy" }).text).toContain("Make a fresh backup copy is still on its way");
    expect(commandAnswerWords({ ok: false, reason: "no_control" }).text).toContain("press Update the server first");
    expect(commandAnswerWords({ ok: false, reason: "not_reporting" }).text).toContain("Oracle Cloud");
    expect(commandAnswerWords({ ok: false, reason: "updating" }).ok).toBe(false);
    expect(commandAnswerWords({ ok: false, reason: "stopped" }).ok).toBe(false);
    expect(commandAnswerWords({ ok: false, reason: "never_checked_in" }).ok).toBe(false);
    expect(commandAnswerWords({ ok: false, reason: "odd" }).text).toBe("Not done (odd).");
    expect(commandAnswerWords(null).ok).toBe(false);
  });
  test("a press's progress, while it matters", () => {
    const row = (o: Record<string, unknown>) => ({ id: "1", command: "restart_monitor", state: "waiting", askedAt: ago(30_000), takenAt: null, finishedAt: null, note: null, ...o });
    expect(commandProgress(row({}), NOW)?.level).toBe("wait");
    expect(commandProgress(row({ state: "taken" }), NOW)?.text).toContain("doing it now");
    expect(commandProgress(row({ state: "done", finishedAt: ago(10 * 60_000), note: "restarted" }), NOW)).toEqual({ level: "ok", text: "Restart the lesson monitor: done 10 min ago." });
    expect(commandProgress(row({ command: "fresh_copy", state: "done", finishedAt: ago(60_000), note: "copying" }), NOW)?.text).toContain("turns green");
    expect(commandProgress(row({ command: "run_backup", state: "done", finishedAt: ago(60_000), note: "backing_up" }), NOW)?.text).toContain("Make a nightly backup now");
    expect(commandProgress(row({ command: "sync_gdrive", state: "done", finishedAt: ago(60_000), note: "syncing_gdrive" }), NOW)?.text).toContain("Google Drive");
    expect(commandProgress(row({ command: "sync_gdrive", state: "failed", finishedAt: ago(60_000), note: "no_gdrive" }), NOW)?.text).toContain("Update the server");
    expect(commandProgress(row({ state: "failed", finishedAt: ago(60_000), note: "helper_missing" }), NOW)).toMatchObject({ level: "act" });
    expect(commandProgress(row({ state: "failed", finishedAt: ago(60_000), note: "helper_missing" }), NOW)?.text).toContain("press Update the server");
    expect(commandProgress(row({ state: "expired", finishedAt: ago(60_000) }), NOW)?.level).toBe("watch");
    expect(commandProgress(row({ state: "done", finishedAt: ago(3 * 3600_000) }), NOW)).toBeNull();
    expect(commandProgress(row({ command: "rm -rf" }), NOW)).toBeNull();
    expect(commandProgress(null, NOW)).toBeNull();
  });
  test("an update's progress", () => {
    const u = (o: Record<string, unknown>) => ({ id: "1", state: "waiting", askedAt: ago(60_000), takenAt: null, finishedAt: null, note: null, ...o });
    expect(updateProgress(u({}), NOW)?.level).toBe("wait");
    expect(updateProgress(u({ state: "done", finishedAt: ago(5 * 60_000), note: "already" }), NOW)?.text).toContain("already had the newest version");
    expect(updateProgress(u({ state: "failed", finishedAt: ago(5 * 60_000), note: "download_failed" }), NOW)?.text).toContain("could not download");
    expect(updateProgress(u({ state: "done", finishedAt: ago(5 * 3600_000) }), NOW)).toBeNull();
    expect(updateProgress(null, NOW)).toBeNull();
  });
});

describe("the database restart's answers", () => {
  test("done, or why not, in words", () => {
    expect(restartAnswerWords({ ok: true }).text).toContain("about 4 minutes");
    const lesson = restartAnswerWords({ ok: false, reason: "lesson_now", recording: 1, uploading: 2 });
    expect(lesson.needsYes).toBe(true);
    expect(lesson.text).toContain("1 lesson is recording and 2 Lark uploads are moving");
    expect(restartAnswerWords({ ok: false, reason: "just_restarted" }).text).toContain("less than 10 minutes ago");
    expect(restartAnswerWords({ ok: false, reason: "no_token" }).text).toContain("Restart in Supabase");
    expect(restartAnswerWords({ ok: false, reason: "asleep" }).text).toContain("Restore project");
    expect(restartAnswerWords({ ok: false, reason: "refused", status: 403 }).text).toContain("403");
    expect(restartAnswerWords({ ok: false, reason: "db_silent", error: "Use Restart in Supabase this time." }).text).toBe("Use Restart in Supabase this time.");
    expect(restartAnswerWords(null).ok).toBe(false);
  });
});

describe("the history", () => {
  test("presses and outcomes, in words", () => {
    const at = ago(60_000);
    expect(controlLogWords({ at, action: "server_control", ok: true, detail: { command: "restart_backup" } }, NOW))
      .toMatchObject({ what: "Restart the backup copy", result: "Asked", ok: true });
    expect(controlLogWords({ at, action: "server_control", ok: false, detail: { command: "reboot", reason: "busy", doing: "lesson" } }, NOW).result)
      .toContain("making a lesson report");
    expect(controlLogWords({ at, action: "server_control_done", ok: true, detail: { command: "fresh_copy", reason: "copying" } }, NOW))
      .toMatchObject({ what: "Make a fresh backup copy", result: "Started a fresh copy" });
    expect(controlLogWords({ at, action: "server_control_done", ok: false, detail: { command: "restart_monitor", reason: "restart_failed" } }, NOW).result)
      .toBe("The restart did not start");
    expect(controlLogWords({ at, action: "db_restart", ok: true, detail: { how: "list" } }, NOW).result).toBe("Restarted while it was not answering");
    expect(controlLogWords({ at, action: "db_restart", ok: false, detail: { reason: "just_restarted" } }, NOW).result).toContain("less than 10 minutes");
    expect(controlLogWords({ at, action: "server_update", ok: true, detail: {} }, NOW)).toMatchObject({ what: "Update the server", result: "Done" });
    expect(controlLogWords({ at, action: "server_update", ok: true, detail: {} }, NOW).when).toBe("18:59");
    expect(controlLogWords({ at, action: "server_control_done", ok: true, detail: { command: "sync_gdrive", reason: "syncing_gdrive" } }, NOW))
      .toMatchObject({ what: "Upload backup to Google Drive", result: "Started the Google Drive upload" });
    expect(controlLogWords({ at, action: "gdrive_config_save", ok: true, detail: { configured: true, mode: "oauth" } }, NOW))
      .toMatchObject({ what: "Google Drive backup settings", ok: true });
  });
});

describe("the response-time line", () => {
  test("keeps the last 24 answers", () => {
    let list: number[] = [];
    for (let i = 0; i < 30; i++) list = pushPing(list, i);
    expect(list.length).toBe(24);
    expect(list[0]).toBe(6);
    expect(list[23]).toBe(29);
  });
  test("a calm line stays low and flat; a slow answer rises to the top", () => {
    expect(sparkPoints([80], 100, 30)).toBe("");
    const calm = sparkPoints([80, 80], 100, 30).split(" ").map((p) => Number(p.split(",")[1]));
    expect(calm[0]).toBeGreaterThan(20);
    expect(calm[0]).toBe(calm[1]);
    const slow = sparkPoints([80, 3000], 100, 30).split(" ").map((p) => Number(p.split(",")[1]));
    expect(slow[1]).toBe(1);
  });
});

describe("the cards' small lines", () => {
  test("where, what is using it, since when", () => {
    expect(databasePlace(view())).toBe("Supabase · Singapore · free plan");
    expect(databasePlace(null)).toBe("Supabase · free plan");
    expect(serverPlace({ load: 1, cores: 4, memMb: 23998, memFreeMb: 1, swapMb: 0, diskGb: 1, diskFreeGb: 1, upS: 1 })).toBe("Oracle Cloud · 4 cores · 24 GB");
    expect(serverPlace(null)).toBe("Oracle Cloud");
    expect(lessonNowWords(vitals())).toBe("None");
    expect(lessonNowWords(vitals({ recording: 1, uploading: 2 }))).toBe("1 lesson recording, 2 Lark uploads moving");
    expect(lessonNowWords(null)).toBe("Not known");
    expect(runningForWords(ago(5 * 3600_000 + 12 * 60_000), NOW)).toBe("5 h 12 min (since 13:48)");
    expect(runningForWords(null, NOW)).toBe("Not known");
  });
  test("the backup copy's red line points at this page's buttons", () => {
    expect(standbyFixWords("act")).toContain("Restart the backup copy");
    expect(standbyFixWords("ok")).toBeNull();
  });
  test("the restart button's set-up", () => {
    expect(setupWords(null)).toMatchObject({ ready: false, text: "Not known yet" });
    expect(setupWords(view())).toMatchObject({ ready: true });
    expect(setupWords(view({ fallback: false })).text).toBe("Ready, but not while the database is frozen");
    expect(setupWords(view({ mgmt: false, fallback: false })).text).toBe("Not set up");
  });
});
