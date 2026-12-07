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

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const tag = (id, transmitter) => JSON.stringify({ kind: "hec-lark-transmitter", v: 1, id, transmitter });

console.log("\n1. transmitters");
{
  eq("our tag", D.parseTag(tag("abc", 3)), { id: "abc", transmitter: 3 });
  eq("number 5 is not a tag", D.parseTag(tag("abc", 5)), null);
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

  const media = mkdtempSync(join(tmpdir(), "hec-classroom-media-"));
  mkdirSync(join(media, "LARK"));
  const roots = await D.mountRoots(fs, "darwin");
  ok("mac/linux: mount roots read without error", Array.isArray(roots));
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
  await p.shutdown();
}

console.log("\n3. which pages stay in the app");
{
  const site = "https://user.hanoienglish.com";
  ok("the website", S.sameSite("https://user.hanoienglish.com/teacher/recorder", site));
  ok("another site opens in the browser", !S.sameSite("https://hanoienglish.com/", site));
  ok("a look-alike host", !S.sameSite("https://user.hanoienglish.com.evil.example/", site));
  ok("not a URL", !S.sameSite("javascript:alert(1)", site));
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
}
eq("nothing downloaded", U.mayInstall({ downloaded: null, busy: false, windowVisible: false }), false);
eq("a real https address", U.feedUsable("https://pub-abc.r2.dev/"), true);
eq("a build without an address", U.feedUsable("https://updates.invalid/"), false);
eq("plain http refused", U.feedUsable("http://pub-abc.r2.dev/"), false);

console.log(`\nclassroom laptop: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
