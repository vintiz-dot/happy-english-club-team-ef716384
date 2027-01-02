// The classroom laptop app's own logic (no Electron needed): node test/classroom-laptop.test.mjs
//   - a transmitter is found by its number file on any mounted drive, its WAVs counted three folders deep (system
//     folders and ._ files left out), a foreign or broken number file is not a tag, a new plug-in is noticed once;
//   - the lid setting is read from powercfg's own words; reasons are held and let go one by one;
//   - only the website's own pages stay in the app;
//   - the TV helper runs only with a config.json that holds the display token.
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const require = createRequire(import.meta.url);
const D = require("../lib/drives.cjs");
const P = require("../lib/power.cjs");
const S = require("../lib/settings.cjs");
const T = require("../lib/tvHelper.cjs");
const U = require("../lib/updater.cjs");
const SC = require("../lib/shortcuts.cjs");
const R = require("../lib/rclone.cjs");
const PR = require("../lib/printing.cjs");
const TK = require("../lib/talkKey.cjs");
import { EventEmitter } from "node:events";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const tag = (id, transmitter) => JSON.stringify({ kind: "hec-lark-transmitter", v: 1, id, transmitter });

console.log("\n1. transmitters");
{
  eq("our tag", D.parseTag(tag("abc", 3)), { id: "abc", transmitter: 3 });
  // 8 Dec 2026: the students' mic is 5 and mics go to 8 everywhere; the app's own reader stopped at 4 until 10 Dec.
  eq("numbers 5 and 8 are tags, 9 and 0 are not", [D.parseTag(tag("abc", 5)), D.parseTag(tag("abc", 8)), D.parseTag(tag("abc", 9)), D.parseTag(tag("abc", 0))],
    [{ id: "abc", transmitter: 5 }, { id: "abc", transmitter: 8 }, null, null]);
  eq("another app's file", D.parseTag(JSON.stringify({ kind: "x", id: "a", transmitter: 1 })), null);
  eq("broken file", D.parseTag("{"), null);

  const root = mkdtempSync(join(tmpdir(), "hec-classroom-drives-"));
  const tx1 = join(root, "LARK1"), tx2 = join(root, "LARK2"), stick = join(root, "STICK");
  for (const d of [tx1, tx2, stick]) mkdirSync(d);
  writeFileSync(join(tx1, D.TAG_FILE), tag("id-1", 1));
  mkdirSync(join(tx1, "REC", "2026", "12"), { recursive: true });
  writeFileSync(join(tx1, "REC", "a.WAV"), "x");
  writeFileSync(join(tx1, "REC", "._a.WAV"), "x");
  writeFileSync(join(tx1, "REC", "2026", "12", "b.wav"), "x");
  mkdirSync(join(tx1, "REC", "2026", "12", "deep"));
  writeFileSync(join(tx1, "REC", "2026", "12", "deep", "too-deep.wav"), "x");
  mkdirSync(join(tx1, "System Volume Information"));
  writeFileSync(join(tx1, "System Volume Information", "c.wav"), "x");
  writeFileSync(join(tx2, D.TAG_FILE), "not json");
  writeFileSync(join(stick, "song.wav"), "x");
  const found = await D.findTransmitters(fs, [tx1, tx2, stick, join(root, "gone")]);
  eq("only drives with a number file", found.map((d) => d.root), [tx1, tx2]);
  eq("its tag and WAVs (3 deep, no ._, no system folder)", [found[0].tag, found[0].wavs], [{ id: "id-1", transmitter: 1 }, 2]);
  eq("an unreadable number file: no tag", found[1].tag, null);

  const before = [{ root: "E:\\", tag: { id: "a", transmitter: 1 }, wavs: 2 }];
  const after = [...before, { root: "F:\\", tag: { id: "b", transmitter: 2 }, wavs: 4 }, { root: "G:\\", tag: { id: "c", transmitter: 3 }, wavs: 0 }];
  eq("a new transmitter with recordings is noticed once", D.newlyPlugged(before, after).map((d) => d.root), ["F:\\"]);
  eq("nothing new", D.newlyPlugged(after, after), []);
  ok("the key changes when the files change", D.drivesKey(before) !== D.drivesKey([{ ...before[0], wavs: 0 }]));

  // 7 Dec 2026: transmitter 4 had no number file and the app never saw it. A drive of Lark-named recordings with no
  // number file is listed as unnumbered (a USB stick of songs is not), and the teacher's choice writes the file.
  const tx4 = join(root, "LARK4");
  mkdirSync(tx4);
  writeFileSync(join(tx4, "20261207_1746_0047_32Float_5V44.wav"), "x");
  writeFileSync(join(tx4, "20261207_1801_0048_32Float_5V44.wav"), "x");
  const found2 = await D.findTransmitters(fs, [tx1, tx4, stick]);
  eq("an unnumbered Lark drive is listed, a stick of songs is not", found2.map((d) => [d.root, d.tag, d.wavs, !!d.unnumbered]),
    [[tx1, { id: "id-1", transmitter: 1 }, 2, false], [tx4, null, 2, true]]);
  eq("a teacher cannot give it a number already plugged in", (await D.numberDrive(fs, found2, tx4, 1, "id-4")).ok, false);
  eq("nor number a drive that is not an unnumbered transmitter", (await D.numberDrive(fs, found2, stick, 4, "id-4")).ok, false);
  eq("nor a number outside 1-8", [(await D.numberDrive(fs, found2, tx4, 9, "id-4")).ok, (await D.numberDrive(fs, found2, tx4, 0, "id-4")).ok, (await D.numberDrive(fs, found2, tx4, 2.5, "id-4")).ok], [false, false, false]);
  eq("numbering it 4 writes its number file", (await D.numberDrive(fs, found2, tx4, 4, "id-4")).ok, true);
  const found3 = await D.findTransmitters(fs, [tx4]);
  eq("the next look finds transmitter 4", [found3[0].tag, found3[0].wavs, !!found3[0].unnumbered], [{ id: "id-4", transmitter: 4 }, 2, false]);
  eq("the file is never written over", (await D.numberDrive(fs, found2, tx4, 3, "id-x")).error, "It has a number already");
  eq("an unnumbered drive is noticed once", D.newlyUnnumbered([], found2).map((d) => d.root), [tx4]);
  eq("and not again", D.newlyUnnumbered(found2, found2), []);


  // 10 Dec 2026: "Wrong number?" corrects a number file (the sticker says 3, the file says 4).
  const found4 = await D.findTransmitters(fs, [tx1, tx4]);
  eq("without the teacher's \"Wrong number?\" a numbered drive keeps its number", (await D.numberDrive(fs, found4, tx4, 3, "id-x")).error, "It has a number already");
  eq("corrected to a number another plugged-in transmitter has: refused", (await D.numberDrive(fs, found4, tx4, 1, "id-x", Date.now(), true)).ok, false);
  eq("corrected to 3", (await D.numberDrive(fs, found4, tx4, 3, "id-4b", Date.now(), true)).ok, true);
  eq("the next look finds transmitter 3", (await D.findTransmitters(fs, [tx4]))[0].tag, { id: "id-4b", transmitter: 3 });
  eq("a stick of songs cannot be made a transmitter that way either", (await D.numberDrive(fs, [...found4, { root: stick, tag: null, wavs: 0 }], stick, 5, "id-s", Date.now(), true)).ok, false);

  const media = mkdtempSync(join(tmpdir(), "hec-classroom-media-"));
  mkdirSync(join(media, "LARK"));
  const roots = await D.mountRoots(fs, "darwin");
  ok("mac/linux: mount roots read without error", Array.isArray(roots));
}

console.log("\n1b. tick the drives, Read, Upload (10 Dec 2026): what the app reads, hands over and deletes");
{
  const root = mkdtempSync(join(tmpdir(), "hec-classroom-select-"));
  const tx = join(root, "E"), bare = join(root, "F"), stick = join(root, "S");
  for (const d of [tx, bare, stick]) mkdirSync(d);
  writeFileSync(join(tx, D.TAG_FILE), tag("id-3", 3));
  mkdirSync(join(tx, "REC", "2026"), { recursive: true });
  mkdirSync(join(tx, "System Volume Information"));
  writeFileSync(join(tx, "System Volume Information", "x.wav"), "x");
  writeFileSync(join(tx, "REC", "20261210_1736_0066_32Float_5T79.wav"), "");                 // the empty file of 10 Dec
  writeFileSync(join(tx, "REC", "20261210_1803_0067_32Float_5T79.wav"), Buffer.alloc(5000));
  writeFileSync(join(tx, "REC", "2026", "20261210_1952_0070_32Float_5T79.WAV"), Buffer.alloc(7000));
  writeFileSync(join(tx, "REC", "._20261210_1803_0067_32Float_5T79.wav"), "x");
  writeFileSync(join(tx, "REC", "notes.txt"), "x");
  fs.utimesSync(join(tx, "REC", "20261210_1803_0067_32Float_5T79.wav"), 1796900000.4567, 1796900000.4567);
  writeFileSync(join(bare, "20261210_1803_0061_32Float_9KQ2.wav"), Buffer.alloc(10));
  writeFileSync(join(stick, "song.wav"), "x");
  const seen = await D.findTransmitters(fs, [tx, bare, stick]);

  const list = await D.listWavs(fs, tx);
  eq("every recording with its place on the drive, size and time; nothing else", list.map((f) => [f.rel, f.name, f.bytes]),
    [["REC/2026/20261210_1952_0070_32Float_5T79.WAV", "20261210_1952_0070_32Float_5T79.WAV", 7000], ["REC/20261210_1736_0066_32Float_5T79.wav", "20261210_1736_0066_32Float_5T79.wav", 0], ["REC/20261210_1803_0067_32Float_5T79.wav", "20261210_1803_0067_32Float_5T79.wav", 5000]]);
  eq("the time is in whole milliseconds, as a web page reads a file's time", list[2].lastModified, 1796900000456);

  const read = await D.readDrives(fs, seen, [tx, bare, stick, join(root, "gone"), tx]);
  eq("a read answers for each ticked drive once: its number and recordings; a stick or an unplugged drive is gone",
    read.map((d) => [d.root, d.gone === true, d.tag && d.tag.transmitter, d.files.length]), [[tx, false, 3, 3], [bare, false, null, 1], [stick, true, null, 0], [join(root, "gone"), true, null, 0]]);

  eq("a recording's place becomes a path under its drive", D.resolveFile(tx, "REC/2026/a.wav"), join(tx, "REC", "2026", "a.wav"));
  eq("never outside the drive, never a file that is not a recording",
    ["../E/REC/a.wav", "REC/../../a.wav", "/etc/passwd", "REC\\..\\a.wav", "C:/a.wav", "REC//a.wav", D.TAG_FILE, "REC/notes.txt", "REC/._a.wav", "System Volume Information/x.wav", "a/b/c/d/e/f.wav", "", null]
      .map((r) => D.resolveFile(tx, r)), Array(13).fill(null));

  // Handing the recordings to the page: Chromium's own "choose these files" call, on the page's input only.
  const P = require("../lib/pageFiles.cjs");
  const calls = [];
  const dbg = (o = {}) => { let on = !!o.attached; return {
    isAttached: () => on, attach: (v) => { calls.push(["attach", v]); on = true; }, detach: () => { calls.push(["detach"]); on = false; },
    sendCommand: async (m, a) => { calls.push([m, a]); if (o.fail === m) throw new Error("boom"); return m === "DOM.getDocument" ? { root: { nodeId: 1 } } : m === "DOM.querySelector" ? { nodeId: o.noInput ? 0 : 7 } : {}; } }; };
  const paths = [join(tx, "REC", "a.wav")];
  eq("given to the input that carries the page's token, then let go", [await P.giveFiles(dbg(), "abcd1234-token", paths), calls.map((c) => c[0])],
    [{ ok: true }, ["attach", "DOM.getDocument", "DOM.querySelector", "DOM.setFileInputFiles", "detach"]]);
  eq("the input is found by the token and nothing else", calls[2][1].selector, 'input[type="file"][data-hec-lark-files="abcd1234-token"]');
  eq("exactly the paths the app resolved", calls[3][1], { files: paths, nodeId: 7 });
  calls.length = 0;
  eq("a token that could break out of the selector is refused before anything is asked", [(await P.giveFiles(dbg(), 'x"],body,[a="', paths)).ok, calls.length], [false, 0]);
  eq("no files: refused", (await P.giveFiles(dbg(), "abcd1234-token", [])).ok, false);
  eq("the page is not waiting (it reloaded): said, and let go", [(await P.giveFiles(dbg({ noInput: true }), "abcd1234-token", paths)).error, calls.at(-1)[0]], ["The page is not waiting for these files", "detach"]);
  calls.length = 0;
  ok("a failure is an answer, not a crash", /could not open the recordings \(boom\)/.test((await P.giveFiles(dbg({ fail: "DOM.setFileInputFiles" }), "abcd1234-token", paths)).error));
  calls.length = 0;
  await P.giveFiles(dbg({ attached: true }), "abcd1234-token", paths);
  ok("a debugger someone else attached is left attached", !calls.some((c) => c[0] === "attach" || c[0] === "detach"));
  const order = [];
  const slow = { isAttached: () => true, sendCommand: async (m, a) => { if (m === "DOM.setFileInputFiles") { order.push(`start ${a.files[0]}`); await new Promise((r) => setTimeout(r, a.files[0] === "one" ? 30 : 1)); order.push(`end ${a.files[0]}`); } return m === "DOM.getDocument" ? { root: { nodeId: 1 } } : { nodeId: 7 }; } };
  const pf = P.makePageFiles();
  await Promise.all([pf.give(slow, "abcd1234-token", ["one"]), pf.give(slow, "abcd1234-token", ["two"])]);
  eq("two requests never overlap", order, ["start one", "end one", "start two", "end two"]);

  // Deleting from the transmitter: only what the page names AND is still the same file, only on a numbered drive.
  const keep = list.find((f) => f.bytes === 5000), other = list.find((f) => f.bytes === 7000);
  let r = await D.clearFiles(fs, seen, tx, [{ ...keep, bytes: 4999 }, { ...other, lastModified: other.lastModified + 1 }, { rel: D.TAG_FILE, bytes: 1, lastModified: 1 }, { rel: "../F/20261210_1803_0061_32Float_9KQ2.wav", bytes: 10, lastModified: 1 }]);
  eq("another size, another time, the number file, a path outside the drive: nothing is deleted", [r.cleared, r.failed.length, (await D.listWavs(fs, tx)).length, fs.existsSync(join(tx, D.TAG_FILE))], [0, 4, 3, true]);
  r = await D.clearFiles(fs, seen, bare, [(await D.listWavs(fs, bare))[0]]);
  eq("a drive with no number file is never deleted from", [r.cleared, (await D.listWavs(fs, bare)).length], [0, 1]);
  r = await D.clearFiles(fs, seen, tx, [keep]);
  eq("the same name, size and time: deleted, and counted", [r.cleared, r.bytes, r.failed, (await D.listWavs(fs, tx)).map((f) => f.bytes)], [1, 5000, [], [7000, 0]]);
  r = await D.clearFiles(fs, seen, tx, [keep]);
  eq("already gone counts as cleared", [r.cleared, r.bytes, r.failed], [1, 0, []]);
  eq("the number file and the other recordings stay", [fs.existsSync(join(tx, D.TAG_FILE)), fs.existsSync(join(tx, "REC", "notes.txt")), (await D.listWavs(fs, tx)).length], [true, true, 2]);

  // The app's wiring: nothing uploads by itself, and the page can reach only these calls.
  const main = fs.readFileSync(new URL("../main.cjs", import.meta.url), "utf8"), pre = fs.readFileSync(new URL("../preload.cjs", import.meta.url), "utf8");
  ok("the page is given read, files and clear", /lark:\s*\{[^}]*read[^}]*files[^}]*clear/s.test(pre));
  const ipc = fs.readFileSync(new URL("../lib/larkIpc.cjs", import.meta.url), "utf8");
  ok("the app answers the page's Lark calls through the one shared module", /registerLark\(\{/.test(main) && !/hec:lark-files/.test(main));
  // The handlers themselves, with stand-ins for Electron: only the app's own window, only a listed drive, only a recording.
  {
    const { registerLark } = require("../lib/larkIpc.cjs");
    const handlers = new Map(), given = [], said = [];
    let looks = 0;
    registerLark({
      ipcMain: { handle: (n, f) => handlers.set(n, f) }, fs, fromPage: (e) => e.mine === true, drives: () => seen,
      look: async () => { looks++; }, log: (l) => said.push(l),
      pageDebugger: () => ({ isAttached: () => true, sendCommand: async (m, a) => { if (m === "DOM.setFileInputFiles") given.push(a.files); return m === "DOM.getDocument" ? { root: { nodeId: 1 } } : { nodeId: 7 }; } }),
    });
    const call = (n, ...a) => handlers.get(n)({ mine: true }, ...a);
    eq("the four calls", [...handlers.keys()].sort(), ["hec:lark-clear", "hec:lark-files", "hec:lark-number", "hec:lark-read"]);
    eq("another window is answered with nothing", [await handlers.get("hec:lark-read")({ mine: false }, [tx]), (await handlers.get("hec:lark-files")({ mine: false }, "abcd1234-token", tx, ["REC/a.wav"])).ok,
      (await handlers.get("hec:lark-clear")({ mine: false }, tx, [other])).cleared, (await handlers.get("hec:lark-number")({ mine: false }, bare, 2)).ok], [[], false, 0, false]);
    const readNow = await call("hec:lark-read", [tx]);
    eq("read looks at the drives again first, then answers", [looks, readNow[0].tag.transmitter, readNow[0].files.length], [1, 3, 2]);
    eq("the recordings named are handed to the page by their real paths", [(await call("hec:lark-files", "abcd1234-token", tx, [other.rel])).ok, given], [true, [[join(tx, "REC", "2026", other.name)]]]);
    eq("a drive the app did not list: refused", (await call("hec:lark-files", "abcd1234-token", join(root, "elsewhere"), [other.rel])).ok, false);
    eq("a path that is not a recording on that drive: refused, nothing handed over", [(await call("hec:lark-files", "abcd1234-token", tx, [other.rel, "../F/x.wav"])).ok, (await call("hec:lark-files", "abcd1234-token", tx, ["REC/none.wav"])).ok, given.length], [false, false, 1]);
    eq("numbering goes through the same rule (a number already plugged in is refused), and says so in the log",
      [(await call("hec:lark-number", bare, 3)).ok, said.some((l) => /refused/.test(l))], [false, true]);
    eq("numbering the bare transmitter 2 works and the drives are looked at again", [(await call("hec:lark-number", bare, 2)).ok, looks], [true, 2]);
  }
  ok("plugging in says that nothing uploads by itself", /Nothing uploads by itself/.test(main) && !/upload by themselves|uploads by itself now/i.test(main));
}

console.log("\n2. keeping awake");
{
  const lid = `Power Setting GUID: 5ca83367-6e45-459f-a27b-476b1d01c936  (Lid close action)\n    Current AC Power Setting Index: 0x00000001\n    Current DC Power Setting Index: 0x00000001`;
  eq("lid AC value read", P.parseLidAc(lid), 1);
  eq("unreadable", P.parseLidAc("Access denied"), null);
  let started = 0, stopped = 0;
  const blocker = { start: () => { started++; return 7; }, stop: () => { stopped++; } };
  const p = P.makePower({ powerSaveBlocker: blocker, restoreFile: join(mkdtempSync(join(tmpdir(), "hec-lid-")), "r.json"), log: () => {}, platform: "linux" });
  p.set("lark-import", true);
  p.set("recorder", true);
  p.set("lark-import", true);
  eq("one blocker for two reasons", [started, p.busy(), p.reasons().sort()], [1, true, ["lark-import", "recorder"]]);
  p.set("lark-import", false);
  eq("still held by the other", [stopped, p.busy()], [0, true]);
  p.set("recorder", false);
  eq("let go when none is left", [stopped, p.busy()], [1, false]);
  p.set("recorder", true); p.clear();
  eq("a page load clears every reason", [p.busy(), started, stopped], [false, 2, 2]);

  // Printing and rclone run in the desktop process and outlive a page reload or renderer crash.
  p.set("printing", true, "app");
  p.set("lark-rclone", true, "app");
  p.set("recorder", true);
  p.set("lark-import", true);
  p.clear();
  eq("a page reload clears the page's reasons and keeps printing and rclone awake",
    [p.busy(), p.reasons().sort(), started, stopped], [true, ["lark-rclone", "printing"], 3, 2]);
  p.set("recorder-saving", true);
  p.clear("page");
  eq("a renderer crash also keeps printing and rclone awake",
    [p.busy(), p.reasons().sort(), started, stopped], [true, ["lark-rclone", "printing"], 3, 2]);
  p.set("printing", false);
  p.set("lark-rclone", false);
  eq("the page cannot drop reasons owned by the desktop process",
    [p.busy(), p.reasons().sort(), stopped], [true, ["lark-rclone", "printing"], 2]);
  p.set("printing", false, "app");
  eq("still held while rclone finishes", [p.busy(), p.reasons(), stopped], [true, ["lark-rclone"], 2]);
  p.set("lark-rclone", false, "app");
  eq("let go once both printing and rclone finish", [p.busy(), p.reasons(), stopped], [false, [], 3]);
  p.set("printing", true, "app");
  p.set("recorder", true);
  await p.shutdown();
  eq("quitting the app releases both desktop and page reasons", [p.busy(), p.reasons(), stopped], [false, [], 4]);
  const mainSrc = fs.readFileSync(new URL("../main.cjs", import.meta.url), "utf8");
  ok("main marks rclone and printing as app-owned reasons",
    mainSrc.includes('power.set("lark-rclone", on, "app")') && mainSrc.includes('power.set("printing", on, "app")'));
}

console.log("\n3. which pages stay in the app");
{
  const site = "https://user.hanoienglish.com";
  ok("the website", S.sameSite("https://user.hanoienglish.com/teacher/recorder", site));
  ok("another site opens in the browser", !S.sameSite("https://hanoienglish.com/", site));
  ok("a look-alike host", !S.sameSite("https://user.hanoienglish.com.evil.example/", site));
  ok("not a URL", !S.sameSite("javascript:alert(1)", site));
  // Security review, 12 Dec 2026: only web, mail and phone links go out to Windows.
  for (const u of ["https://hanoienglish.com/", "http://example.com/x", "mailto:a@b.c", "tel:+84123"]) ok(`goes out: ${u}`, S.externalOk(u));
  for (const u of ["file:///C:/Windows/System32/calc.exe", "search-ms:query=x", "ms-settings:privacy", "ms-msdt:/id x",
    "\\\\server\\share\\x.exe", "javascript:alert(1)", "vbscript:x", "", "not a url"]) ok(`stays in: ${u}`, !S.externalOk(u));
  const d = mkdtempSync(join(tmpdir(), "hec-settings-"));
  const f = join(d, "settings.json");
  S.saveSettings(f, { ...S.loadSettings(f), startWithWindows: false });
  eq("settings saved and read back over the defaults", [S.loadSettings(f).startWithWindows, S.loadSettings(f).site], [false, site]);
}

console.log("\n4. TV helper settings");
eq("with the display token", T.configReady(JSON.stringify({ token: "t", tvIp: "1" })), true);
eq("defaults only (no token)", T.configReady(JSON.stringify({ tvIp: "1", token: "" })), false);
eq("broken", T.configReady("{"), false);

console.log("\n5. updating itself");
eq("installs when idle and hidden", U.mayInstall({ downloaded: "1.0.9", busy: false, windowVisible: false }), true);
eq("never while a lesson or upload is going", U.mayInstall({ downloaded: "1.0.9", busy: true, windowVisible: false }), false);
eq("never while someone uses the window", U.mayInstall({ downloaded: "1.0.9", busy: false, windowVisible: true }), false);
eq("window open but nobody has touched the laptop for 10 min", U.mayInstall({ downloaded: "1.0.9", busy: false, windowVisible: true, idleSeconds: 600 }), true);
eq("window open, laptop used 2 min ago", U.mayInstall({ downloaded: "1.0.9", busy: false, windowVisible: true, idleSeconds: 120 }), false);
eq("idle but a lesson is going", U.mayInstall({ downloaded: "1.0.9", busy: true, windowVisible: true, idleSeconds: 3600 }), false);
{
  const want = SC.wantedLink({ exe: "C:\\P\\HEC Classroom.exe", appId: "club.happyenglish.classroom" });
  eq("shortcut: missing one is made", SC.needsRepair(null, want), true);
  eq("shortcut: a correct one is left alone", SC.needsRepair({ ...want, target: "c:\\p\\hec classroom.exe" }, want), false);
  eq("shortcut: a broken icon path is repaired", SC.needsRepair({ ...want, icon: "sers\\Dell\\HEC Classroom.exe?" }, want), true);
  eq("shortcut: a missing app id is repaired", SC.needsRepair({ ...want, appUserModelId: undefined }, want), true);
  const ico = "C:\\Users\\Dell\\AppData\\Roaming\\HEC Classroom\\taskbar-icon.ico";
  const stable = SC.wantedLink({ exe: "C:\\P\\HEC Classroom.exe", appId: "club.happyenglish.classroom", icon: ico });
  eq("shortcut: icon comes from the kept copy, not the exe an update replaces", stable.icon, ico);
  eq("shortcut: an old one pointing at the exe is moved to the kept icon", SC.needsRepair(want, stable), true);
  eq("taskbar pin: ours by exe", SC.isOurs({ target: "c:\\p\\hec classroom.exe" }, { exe: "C:\\P\\HEC Classroom.exe", appId: "x" }), true);
  eq("taskbar pin: ours by app id", SC.isOurs({ target: "D:\\old.exe", appUserModelId: "club.happyenglish.classroom" }, { exe: "C:\\P\\HEC Classroom.exe", appId: "club.happyenglish.classroom" }), true);
  eq("taskbar pin: someone else's is left alone", SC.isOurs({ target: "C:\\Chrome\\chrome.exe" }, { exe: "C:\\P\\HEC Classroom.exe", appId: "club.happyenglish.classroom" }), false);
  eq("icon cache: refreshed on the first start of a new version", SC.shouldRefresh({ rewritten: 0, version: "1.0.40", lastRefreshed: "1.0.33" }), true);
  eq("icon cache: not again on the next start", SC.shouldRefresh({ rewritten: 0, version: "1.0.40", lastRefreshed: "1.0.40\n" }), false);
  eq("icon cache: always when the tray button asks", SC.shouldRefresh({ rewritten: 0, version: "1.0.40", lastRefreshed: "1.0.40", force: true }), true);
  {
    const { mkdtempSync, readFileSync: rf, writeFileSync: wf } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "hec-ico-"));
    const src = join(dir, "icon.ico");
    wf(src, Buffer.from([0, 0, 1, 0, 9]));
    const dest = join(dir, "data", "taskbar-icon.ico");
    eq("kept icon: copied into the data folder", [SC.stableIcon({ source: src, dest }), rf(dest).length], [dest, 5]);
    eq("kept icon: a missing logo falls back (null)", SC.stableIcon({ source: join(dir, "nope.ico"), dest: join(dir, "x.ico") }), null);
  }
}
eq("nothing downloaded", U.mayInstall({ downloaded: null, busy: false, windowVisible: false }), false);
eq("a real https address", U.feedUsable("https://pub-abc.r2.dev/"), true);
eq("a build without an address", U.feedUsable("https://updates.invalid/"), false);
eq("plain http refused", U.feedUsable("http://pub-abc.r2.dev/"), false);

console.log("\n6. rclone sends the transmitters' files");
{
  const keys = { endpoint: "https://acct.r2.cloudflarestorage.com", bucket: "hec-files", key: "lark-raw/rec/2/1-A.wav", accessKeyId: "AK", secretAccessKey: "SECRET", sessionToken: "TOKEN" };
  const args = R.rcloneArgs("E:\\REC\\A.wav", keys, "C:\\cfg\\rclone.conf");
  eq("copies the one file to its R2 key", args.slice(0, 3), ["copyto", "E:\\REC\\A.wav", ":s3:hec-files/lark-raw/rec/2/1-A.wav"]);
  ok("never makes or asks about the bucket", args.includes("--s3-no-check-bucket"));
  ok("every file in 8 MB parts, 8 at once", args[args.indexOf("--s3-upload-cutoff") + 1] === "8M" && args[args.indexOf("--s3-chunk-size") + 1] === "8M" && args[args.indexOf("--s3-upload-concurrency") + 1] === "8");
  ok("a connection for each part (HTTP/2 would put them all on one)", args.includes("--s3-disable-http2"));
  eq("how a file went, for the log", R.speedWords(345628844, 96000), "96 s, 28.8 Mbit/s");
  ok("no secret on the command line", !args.some((a) => /SECRET|TOKEN|\bAK\b/.test(a)));
  const env = R.rcloneEnv(keys, { PATH: "x" });
  eq("the keys go in rclone's environment", [env.RCLONE_S3_ACCESS_KEY_ID, env.RCLONE_S3_SECRET_ACCESS_KEY, env.RCLONE_S3_SESSION_TOKEN, env.PATH], ["AK", "SECRET", "TOKEN", "x"]);

  eq("progress from a stats line", R.readLogLine(JSON.stringify({ level: "info", msg: "x", stats: { bytes: 5, totalBytes: 10, speed: 2 } })), { kind: "stats", bytes: 5, total: 10, speed: 2 });
  eq("an error line", R.readLogLine(JSON.stringify({ level: "error", msg: "Failed to copy: denied" })), { kind: "error", msg: "Failed to copy: denied" });
  eq("anything else is skipped", [R.readLogLine("not json"), R.readLogLine(JSON.stringify({ level: "info", msg: "hi" }))], [null, null]);

  const root = mkdtempSync(join(tmpdir(), "hec-classroom-rclone-"));
  const d1 = join(root, "E"), d2 = join(root, "F");
  mkdirSync(join(d1, "REC"), { recursive: true }); mkdirSync(join(d2, "REC"), { recursive: true });
  writeFileSync(join(d1, "REC", "A.wav"), "12345");
  writeFileSync(join(d2, "REC", "A.wav"), "123");
  const drives = [{ root: d1, tag: { id: "a", transmitter: 1 }, wavs: 1 }, { root: d2, tag: { id: "b", transmitter: 2 }, wavs: 1 }];
  eq("found on its transmitter's drive", await R.findSource(fs, drives, { relativePath: "LARK2/REC/A.wav", transmitter: 2, bytes: 3 }), join(d2, "REC", "A.wav"));
  eq("the tick-and-upload panel's name for it (its number, then its place on the drive) finds the same file", await R.findSource(fs, drives, { relativePath: "lark-mic-2/REC/A.wav", transmitter: 2, bytes: 3 }), join(d2, "REC", "A.wav"));
  eq("a moved transmitter: found by name and size on another drive", await R.findSource(fs, drives, { relativePath: "X/REC/A.wav", transmitter: 2, bytes: 5 }), join(d1, "REC", "A.wav"));
  eq("another size: not that file", await R.findSource(fs, drives, { relativePath: "X/REC/A.wav", transmitter: 2, bytes: 4 }), null);
  eq("no climbing out of the drive", await R.findSource(fs, drives, { relativePath: "X/../E/REC/A.wav", transmitter: 1, bytes: 5 }), null);

  // A stand-in rclone: answers with stats lines, then ends with the code the test asks for.
  const spawned = [];
  let endWith = 0;
  const spawn = (bin, a, o) => {
    const c = new EventEmitter();
    c.stdout = new EventEmitter(); c.stderr = new EventEmitter();
    c.kill = () => setImmediate(() => c.emit("close", null));
    spawned.push({ bin, a, env: o.env, c });
    setImmediate(() => {
      c.stderr.emit("data", JSON.stringify({ level: "info", stats: { bytes: 2, totalBytes: 5 } }) + "\n");
      if (endWith === "hang") return;
      if (endWith) c.stderr.emit("data", JSON.stringify({ level: "error", msg: "Failed to copy: AccessDenied" }) + "\n");
      c.emit("close", endWith);
    });
    return c;
  };
  const progress = [];
  const busy = [];
  const rc = R.makeRclone({ bin: "rclone.exe", spawn, fs, configFile: "c.conf", onProgress: (p) => progress.push(p), onBusy: (b) => busy.push(b) });
  const req = { id: "rec/1/1-A.wav", relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: 5, keys };
  let r = await rc.upload(req, drives);
  eq("done", r, { ok: true });
  eq("progress, then the whole file", progress.map((p) => [p.id, p.bytes, p.total]), [["rec/1/1-A.wav", 2, 5], ["rec/1/1-A.wav", 5, 5]]);
  eq("busy while it runs, then not", busy, [true, false]);
  eq("ran rclone on the drive's file with the keys in its environment", [spawned[0].bin, spawned[0].a[1], spawned[0].env.RCLONE_S3_SESSION_TOKEN], ["rclone.exe", join(d1, "REC", "A.wav"), "TOKEN"]);
  endWith = 1;
  eq("rclone's own error is passed on", await rc.upload(req, drives), { ok: false, error: "Failed to copy: AccessDenied" });
  eq("a file on no plugged-in drive: not started", await rc.upload({ ...req, relativePath: "X/none.wav" }, drives), { ok: false, error: "The transmitter with that file is not plugged in" });
  endWith = "hang";
  spawned.length = 0;
  const p1 = rc.upload(req, drives);
  const p2 = rc.upload(req, drives);
  ok("the same file asked twice (a reloaded page) runs once", p1 === p2);
  await new Promise((res) => setTimeout(res, 20));
  eq("it is running", [rc.running(), spawned.length], [["rec/1/1-A.wav"], 1]);
  rc.stop("rec/1/1-A.wav");
  eq("stopped: paused", await p1, { ok: false, error: "paused" });
  eq("nothing left running", rc.running(), []);
}

console.log("\n7. printing a lesson's papers");
{
  const canon = { name: PR.CLUB_PRINTER, displayName: PR.CLUB_PRINTER };
  const other = { name: "M426f-middle school 1", displayName: "HP at another school" };
  eq("the printer a teacher chose", PR.pickPrinter([other, canon], "M426f-middle school 1"), { name: "M426f-middle school 1", why: "chosen", missing: null });
  eq("nobody chose: the club's own queue", PR.pickPrinter([other, canon], null), { name: PR.CLUB_PRINTER, why: "club", missing: null });
  eq("the chosen one is gone: the club's queue, and it says which is missing", PR.pickPrinter([canon], "Old printer"), { name: PR.CLUB_PRINTER, why: "club", missing: "Old printer" });
  eq("neither is there: NO printer (never Windows' default)", PR.pickPrinter([other], null), { name: null, why: null, missing: null });
  eq("no list at all", PR.pickPrinter(null, "X"), { name: null, why: null, missing: "X" });

  const html = "<!doctype html><html><body>page</body></html>";
  eq("an empty job", PR.cleanJob({ docs: [] }), { ok: false, error: "Nothing to print" });
  eq("too many documents", PR.cleanJob({ docs: Array.from({ length: PR.MAX_DOCS + 1 }, () => ({ title: "t", html })) }).ok, false);
  eq("an empty document", PR.cleanJob({ docs: [{ title: "t", html: "" }] }), { ok: false, error: "A document is empty or too large" });
  eq("a title is made safe for the queue", PR.cleanJob({ docs: [{ title: 'Venus "quiz"\n<x>', html }] }).docs[0].title, "Venus  quiz   x ");
  eq("both sides unless switched off", [PR.cleanJob({ docs: [{ title: "t", html }] }).twoSided, PR.cleanJob({ docs: [{ title: "t", html }], twoSided: false }).twoSided], [true, false]);
  eq("A4, black and white, both sides, the named printer, no dialog", PR.printOptions("Canon", true),
    { silent: true, deviceName: "Canon", printBackground: true, color: false, pageSize: "A4", margins: { marginType: "default" }, landscape: false, copies: 1, duplexMode: "longEdge" });
  eq("one side", PR.printOptions("Canon", false).duplexMode, "simplex");

  eq("no jobs", PR.parseJobs(""), []);
  eq("one job is an object", PR.parseJobs('{"Id":7,"DocumentName":"HEC pack · Venus cover"}'), [{ id: 7, name: "HEC pack · Venus cover" }]);
  eq("several are a list", PR.parseJobs('[{"Id":7,"DocumentName":"a"},{"Id":8,"DocumentName":null}]'), [{ id: 7, name: "a" }, { id: 8, name: "" }]);
  eq("not JSON", PR.parseJobs("Get-PrintJob : The spooler is not running"), []);
  eq("the watch: three minutes and ten seconds a document", PR.watchMs(12), 300000);

  // A pretend laptop: printers, a queue that empties (or does not), a clock that moves when the code sleeps.
  const rig = ({ printers = [other, canon], chosen = null, fail = null, queueStays = false, queueBroken = false, leftover = [] } = {}) => {
    const sent = [], removed = [], busy = [], said = [];
    let t = 0, q = [...leftover], id = 100, looks = 0;
    const p = PR.makePrinting({
      listPrinters: async () => printers,
      printHtml: async ({ title, options }) => {
        if (fail && sent.length === fail.at) return { ok: false, error: fail.error };
        sent.push({ title, printer: options.deviceName, duplex: options.duplexMode });
        q.push({ id: id++, name: title });
        return { ok: true };
      },
      queue: {
        list: async () => { if (queueBroken) return null; looks++; if (!queueStays && looks > 2) q = q.filter((j) => !j.name.startsWith(PR.JOB_PREFIX)); return [...q]; },
        remove: async (_printer, jobId) => { removed.push(jobId); q = q.filter((j) => j.id !== jobId); return true; },
      },
      getChosen: () => chosen, setChosen: (n) => { chosen = n; },
      log: (m) => said.push(m), sleep: async (ms) => { t += ms; }, now: () => t, onBusy: (b) => busy.push(b),
    });
    return { p, sent, removed, busy, said, chosen: () => chosen, queue: () => q };
  };
  const job = { label: "Venus 17:30", docs: [{ title: "Venus cover", html }, { title: "Venus quiz · An", html }, { title: "Venus quiz · Binh", html }] };

  let r = rig();
  const listed = await r.p.list();
  eq("the list: Windows' queues, nothing chosen, the club's queue ready", [listed.printers.map((x) => x.name), listed.chosen, listed.ready, listed.why], [["M426f-middle school 1", PR.CLUB_PRINTER], null, PR.CLUB_PRINTER, "club"]);
  let out = await r.p.run(job);
  eq("a pile: every document sent, in order, to the club's printer, both sides", [out.ok, out.printer, out.printed, out.total, out.stuck], [true, PR.CLUB_PRINTER, 3, 3, 0]);
  eq("each is its own job, named so the watch knows it", r.sent.map((x) => x.title), ["HEC pack · Venus cover", "HEC pack · Venus quiz · An", "HEC pack · Venus quiz · Binh"]);
  ok("to the named printer only", r.sent.every((x) => x.printer === PR.CLUB_PRINTER && x.duplex === "longEdge"));
  eq("Windows kept awake while it prints, then let go", r.busy, [true, false]);
  eq("nothing cancelled", r.removed, []);

  r = rig();
  eq("a teacher chooses another printer", [await r.p.choose("M426f-middle school 1"), r.chosen()], [{ ok: true }, "M426f-middle school 1"]);
  eq("a printer Windows does not know is refused", await r.p.choose("Nope"), { ok: false, error: "Windows does not know that printer" });
  out = await r.p.run(job);
  ok("the pile goes to the chosen one", out.ok && r.sent.every((x) => x.printer === "M426f-middle school 1"));

  r = rig({ printers: [other] });
  out = await r.p.run(job);
  eq("no chosen printer and no club queue: nothing is sent anywhere", [out, r.sent.length], [{ ok: false, error: "Choose the printer first", noPrinter: true }, 0]);

  r = rig({ fail: { at: 1, error: "Invalid printer settings" } });
  out = await r.p.run(job);
  eq("the printer refuses the second document: it stops there and says so", [out.ok, out.printed, out.total, out.error], [false, 1, 3, "Invalid printer settings"]);

  r = rig({ queueStays: true });
  out = await r.p.run(job);
  eq("the queue never empties (printer off): the pages are cancelled, not left to print later", [out.ok, out.stuck, out.printed, r.removed.length, r.queue().length], [false, 3, 0, 3, 0]);
  ok("and the reason is in plain words", /did not take 3 of 3 documents/.test(out.error) && /nothing prints later/.test(out.error), out.error);

  r = rig({ queueBroken: true });
  out = await r.p.run(job);
  eq("the queue cannot be read: sent, and nothing is claimed about the queue", [out.ok, out.printed, out.watched], [true, 3, false]);

  r = rig({ leftover: [{ id: 5, name: "HEC pack · Mars cover" }, { id: 6, name: "Someone's essay" }] });
  out = await r.p.run(job);
  eq("an earlier pile still waiting is cancelled first; other people's jobs are never touched", [out.ok, r.removed, r.queue().map((x) => x.name)], [true, [5], ["Someone's essay"]]);

  r = rig();
  const [a, b] = await Promise.all([r.p.run(job), r.p.run(job)]);
  eq("two piles at once: the second waits its turn by being refused", [a.ok, b], [true, { ok: false, error: "The laptop is already printing" }]);
  eq("not on Windows: no queue to watch", [await PR.windowsQueue("linux").list("x"), await PR.windowsQueue("linux").remove("x", 1)], [[], true]);
}

console.log("\n8. talk key in another window of the app");
{
  const makeRig = (code = "KeyB") => {
    const sent = [];
    let t = 10_000;
    const held = new Map();
    const globalShortcut = {
      register: (accel, cb) => { held.set(accel, cb); return true; },
      unregister: (accel) => { held.delete(accel); },
    };
    const k = TK.makeTalkKey({ globalShortcut, send: (c, w) => sent.push(`${c}@${w}`), now: () => t });
    k.set(code);
    return { k, sent, step: (ms = 2000) => { t += ms; } };
  };

  const r1 = makeRig("KeyB");
  r1.step();
  eq("captured when no text field is active", [r1.k.fromWindow({ type: "keyDown", code: "KeyB" }), r1.sent], [true, ["KeyB@window"]]);
  r1.step();
  eq("captured when a button or checkbox is active", [
    r1.k.fromWindow({ type: "keyDown", code: "KeyB", target: { tagName: "BUTTON" } }),
    (r1.step(), r1.k.fromWindow({ type: "keyDown", code: "KeyB", target: { tagName: "INPUT", type: "checkbox" } })),
    (r1.step(), r1.k.fromWindow({ type: "keyDown", code: "KeyB", target: { tagName: "INPUT", type: "text", disabled: true } })),
    r1.sent.length,
  ], [true, true, true, 4]);

  const textFields = [
    ["input (default)", { tagName: "INPUT" }],
    ["input text", { tagName: "INPUT", type: "text" }],
    ["input search", { tagName: "INPUT", type: "search" }],
    ["input number", { tagName: "INPUT", type: "number" }],
    ["input email", { tagName: "INPUT", type: "email" }],
    ["input password", { tagName: "INPUT", type: "password" }],
    ["input tel", { tagName: "INPUT", type: "tel" }],
    ["input url", { tagName: "INPUT", type: "url" }],
    ["textarea", { tagName: "TEXTAREA" }],
    ["select", { tagName: "SELECT" }],
    ["contenteditable", { tagName: "DIV", isContentEditable: true }],
    ["contenteditable attr", { tagName: "DIV", contentEditable: "true" }],
    ["role textbox", { tagName: "DIV", role: "textbox" }],
  ];
  for (const [label, target] of textFields) {
    const r = makeRig("KeyB");
    r.step();
    eq(`let through to ${label}`, [r.k.fromWindow({ type: "keyDown", code: "KeyB", target }), r.sent], [false, []]);
  }

  const r2 = makeRig("PageDown");
  r2.step();
  eq("let through when typing flag or IME composition is active", [
    r2.k.fromWindow({ type: "keyDown", code: "PageDown", typing: true }),
    r2.k.fromWindow({ type: "keyDown", code: "PageDown", isComposing: true }),
    r2.sent,
  ], [false, false, []]);

  const r3 = makeRig("F9");
  r3.k.setTyping?.(true, 2);
  r3.step();
  r3.k.atWindow?.(2);
  eq("child window with an active text field lets the key reach the field",
    [r3.k.fromWindow({ type: "keyDown", code: "F9" }), r3.sent], [false, []]);
  r3.step();
  r3.k.atWindow?.(3);
  eq("another child window without an active text field still takes the talk key",
    [r3.k.fromWindow({ type: "keyDown", code: "F9" }), r3.sent], [true, ["F9@window"]]);
  r3.k.setTyping?.(false, 2);
  r3.step();
  r3.k.atWindow?.(2);
  eq("leaving the text field gives the talk key back in that child window",
    [r3.k.fromWindow({ type: "keyDown", code: "F9" }), r3.sent], [true, ["F9@window", "F9@window"]]);

  // The child window's sandboxed preload reports active text fields without exposing window.hecDesktop.
  {
    const preSrc = fs.readFileSync(new URL("../preload.cjs", import.meta.url), "utf8");
    const sent = [], winListeners = new Map();
    let exposed = 0, activeEl = { tagName: "BODY" }, hasDocFocus = true;
    const fakeWin = {
      addEventListener: (ev, fn) => { if (!winListeners.has(ev)) winListeners.set(ev, []); winListeners.get(ev).push(fn); },
    };
    const fakeDoc = {
      get activeElement() { return activeEl; },
      hasFocus: () => hasDocFocus,
      addEventListener: (ev, fn) => fakeWin.addEventListener(ev, fn),
    };
    class FakeObserver { observe() {} disconnect() {} }
    const sandboxRequire = (mod) => {
      if (mod !== "electron") throw new Error(`sandbox blocks ${mod}`);
      return {
        contextBridge: { exposeInMainWorld: () => { exposed++; } },
        ipcRenderer: {
          sendSync: (ch) => (ch === "hec:is-main" ? false : null),
          send: (ch, val) => sent.push([ch, val]),
          invoke: async () => ({}),
          on: () => {},
          removeListener: () => {},
        },
      };
    };
    const runPreload = new Function("require", "window", "document", "MutationObserver", preSrc);
    runPreload(sandboxRequire, fakeWin, fakeDoc, FakeObserver);
    const fire = (ev) => { for (const fn of winListeners.get(ev) || []) fn(); };
    eq("board window gets no window.hecDesktop", exposed, 0);
    activeEl = { tagName: "INPUT", type: "text" };
    fire("focusin");
    eq("entering a text input tells the app typing is active", sent, [["hec:talk-typing", true]]);
    activeEl = { tagName: "INPUT", type: "checkbox" };
    fire("focusin");
    eq("moving to a checkbox clears typing", sent, [["hec:talk-typing", true], ["hec:talk-typing", false]]);
    activeEl = { tagName: "TEXTAREA" };
    fire("focusin");
    hasDocFocus = false;
    fire("blur");
    eq("window blur clears typing", sent, [["hec:talk-typing", true], ["hec:talk-typing", false], ["hec:talk-typing", true], ["hec:talk-typing", false]]);
  }
}

console.log(`\nclassroom laptop: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
