// Reception TV background music (owner, 30 Nov 2026): kids' music whenever no
// lesson is running, quiet for lessons, for a video with sound and when the
// display is not in front. Runs public/reception-tv/music.js (ES5, the TV's
// own file) in Node, the reception-music rules in
// supabase/functions/_lib/reception-music.ts, and the admin's file naming in
// src/lib/receptionMusic.ts, and checks the pieces are wired in.
import { transform } from "esbuild";
import * as acorn from "acorn";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tv = resolve(repo, "public", "reception-tv");
const musicJs = readFileSync(resolve(tv, "music.js"), "utf8");
const box = { window: {} };
vm.runInNewContext(musicJs, box);
const M = box.window.HEC_MUSIC;

const tmp = mkdtempSync(join(tmpdir(), "reception-music-"));
async function loadTs(rel, name) {
  const out = join(tmp, name);
  writeFileSync(out, (await transform(readFileSync(resolve(repo, rel), "utf8"), { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
}
const lib = await loadTs("supabase/functions/_lib/reception-music.ts", "lib.mjs");
const admin = await loadTs("src/lib/receptionMusic.ts", "admin.mjs");

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

// ---------------------------------------------------------------- music.js is ES5
let es5 = true;
try { acorn.parse(musicJs, { ecmaVersion: 5 }); } catch (e) { es5 = String(e.message); }
eq("music.js parses as ES5 (Chromium 38)", es5, true);
eq("music.js never touches #keepawake or makes a <video>", /createElement\(\s*"video"/.test(musicJs) || /getElementById\(\s*"keepawake"/.test(musicJs), false);

// ---------------------------------------------------------------- when it plays
const DAY = "2026-11-30";
const at = (hm) => ({ day: DAY, minutes: M.mins(hm) });
const lessons = [{ start: "17:30", end: "19:00" }, { start: "19:15", end: "20:45" }, { start: "18:00", end: "19:30" }];
const s = (extra) => Object.assign({ loaded: true, enabled: true, tracks: [{ url: "a" }], lessons, day: DAY, hidden: false, videoSound: false }, extra || {});

eq("plays before the first lesson (17:15)", M.decide(s(), at("17:15")), "play");
eq("quiet from the minute a lesson starts (17:30)", M.decide(s(), at("17:30")), "lesson");
eq("quiet through overlapping lessons (19:10, one ended at 19:00, another runs to 19:30)", M.decide(s(), at("19:10")), "lesson");
eq("quiet at 19:29 (the 18:00 lesson runs to 19:30)", M.decide(s(), at("19:29")), "lesson");
eq("quiet at 19:30 because the 19:15 lesson runs", M.decide(s(), at("19:30")), "lesson");
eq("plays the minute the last lesson ends (20:45)", M.decide(s(), at("20:45")), "play");
eq("plays all day when there are no lessons", M.decide(s({ lessons: [] }), at("10:00")), "play");
eq("a break between lessons plays", M.decide(s({ lessons: [{ start: "17:30", end: "19:00" }, { start: "19:15", end: "20:45" }] }), at("19:05")), "play");
eq("off when the admin switched it off", M.decide(s({ enabled: false }), at("17:15")), "off");
eq("nothing to play without songs", M.decide(s({ tracks: [] }), at("17:15")), "no-songs");
eq("stops for any video on screen (a class highlight)", M.decide(s({ videoSound: true }), at("17:15")), "video");
eq("a lesson outranks a video with sound", M.decide(s({ videoSound: true }), at("18:00")), "lesson");
eq("quiet when the display is not in front", M.decide(s({ hidden: true }), at("17:15")), "hidden");
eq("quiet on yesterday's list (lesson times unknown)", M.decide(s({ day: "2026-11-29" }), at("17:15")), "stale");
eq("quiet before the first list arrives", M.decide(s({ loaded: false }), at("17:15")), "loading");
eq("a lesson with seconds in its times ('17:30:00')", M.inLesson([{ start: "17:30:00", end: "19:00:00" }], DAY, at("18:59")), true);
eq("a lesson with a broken time is ignored", M.inLesson([{ start: "", end: "19:00" }], DAY, at("18:00")), false);
eq("Hanoi clock: 10:20 UTC is 17:20 in Hanoi", M.hanoiNow(Date.UTC(2026, 10, 30, 10, 20)), { day: "2026-11-30", minutes: 17 * 60 + 20 });
eq("Hanoi clock: 18:00 UTC is the next day in Hanoi", M.hanoiNow(Date.UTC(2026, 10, 30, 18, 0)).day, "2026-12-01");

// ---------------------------------------------------------------- order
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const order = M.shuffle(20, rnd, -1);
eq("a shuffle plays every song once", order.slice().sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i));
let repeats = 0;
for (let k = 0; k < 200; k++) { const o = M.shuffle(5, rnd, 3); if (o[0] === 3) repeats++; }
eq("the next round never starts with the song that just ended", repeats, 0);
eq("one song still plays", M.shuffle(1, rnd, 0), [0]);
eq("credit line", M.credit({ title: "Carefree", artist: "Kevin MacLeod (incompetech.com)", licence: "CC BY 4.0" }), "Carefree · Kevin MacLeod (incompetech.com) · CC BY 4.0");
eq("credit without artist or licence", M.credit({ title: "Our song", artist: null, licence: null }), "Our song");

// ---------------------------------------------------------------- names, lessons, volume (reception-music)
eq("a song's name", lib.parseTrackName("Carefree -- Kevin MacLeod (incompetech.com) -- CC BY 4.0.m4a"),
  { name: "Carefree -- Kevin MacLeod (incompetech.com) -- CC BY 4.0.m4a", title: "Carefree", artist: "Kevin MacLeod (incompetech.com)", licence: "CC BY 4.0" });
eq("a title alone", lib.parseTrackName("Our school song.mp3"), { name: "Our school song.mp3", title: "Our school song", artist: null, licence: null });
eq("not a song: a folder placeholder", lib.parseTrackName(".emptyFolderPlaceholder"), null);
eq("not a song: a picture", lib.parseTrackName("cover.jpg"), null);
eq("lesson times as HH:MM, sorted", lib.lessonTimes([{ start_time: "19:15:00", end_time: "20:45:00" }, { start_time: "9:05:00", end_time: "10:35:00" }, { start_time: null, end_time: "1:00" }]),
  [{ start: "09:05", end: "10:35" }, { start: "19:15", end: "20:45" }]);
eq("volume: unset is 35", [lib.musicVolume(undefined), lib.musicVolume(null), lib.musicVolume("")], [35, 35, 35]);
eq("volume: kept within 0-100", [lib.musicVolume(0), lib.musicVolume(140), lib.musicVolume(-3), lib.musicVolume("60")], [0, 100, 0, 60]);

// ---------------------------------------------------------------- the admin's names parse back
const named = admin.trackFileName("Bé yêu ơi / Đi học", "Nhóm Mầm Non?", "CC BY 4.0", "MP3");
eq("admin file name drops marks and refused characters", named, "Be yeu oi Di hoc -- Nhom Mam Non -- CC BY 4.0.mp3");
eq("and the TV reads it back", lib.parseTrackName(named), { name: named, title: "Be yeu oi Di hoc", artist: "Nhom Mam Non", licence: "CC BY 4.0" });
eq("a licence without an artist keeps its place", lib.parseTrackName(admin.trackFileName("Song", null, "CC0", "m4a")), { name: "Song --  -- CC0.m4a", title: "Song", artist: null, licence: "CC0" });
eq("'--' in a title cannot split it", lib.parseTrackName(admin.trackFileName("A -- B", null, null, "m4a")).title, "A - B");
eq("upload types: m4a as video/mp4 (accepted before the migration)", admin.songUpload({ name: "x.m4a", type: "audio/x-m4a" }), { ext: "m4a", contentType: "video/mp4" });
eq("upload types: mp3 as audio/mpeg", admin.songUpload({ name: "x.mp3", type: "" }), { ext: "mp3", contentType: "audio/mpeg" });
eq("upload types: a WAV is refused", admin.songUpload({ name: "x.wav", type: "audio/wav" }), null);
eq("title from a file name", admin.titleFromFile("01 - Happy_Song.mp3"), "Happy Song");

// ---------------------------------------------------------------- bundled songs (owner: bundle, do not stream)
const local = { "B.m4a": "music/abc.m4a" };
const played = M.withLocal([{ name: "A.m4a", url: "https://x/A" }, { name: "B.m4a", url: "https://x/B" }], local);
eq("a bundled song plays from the package, the others stream", played.map((t) => [t.src, t.local]), [["https://x/A", false], ["music/abc.m4a", true]]);
eq("without a manifest everything streams", M.withLocal([{ name: "B.m4a", url: "https://x/B" }], null)[0].src, "https://x/B");
eq("music.js streams a song whose bundled file fails", /if \(song\.local && song\.url\) \{ song\.local = false; song\.src = song\.url; load\(song, mine(, keep)?\)/.test(musicJs), true);

const bundle = await import(pathToFileURL(resolve(repo, "scripts", "reception-tv-music.mjs")).href);
eq("a song's bundled file name is stable and keeps its extension", [bundle.localName("A b.m4a") === bundle.localName("A b.m4a"), /^[0-9a-f]{16}\.mp3$/.test(bundle.localName("x.mp3"))], [true, true]);
const mbox = { window: {} };
vm.runInNewContext(bundle.manifest({ "A b.m4a": "music/1.m4a" }), mbox);
eq("music/local.js is ES5 the TV can run", mbox.window.HEC_MUSIC_LOCAL, { "A b.m4a": "music/1.m4a" });
let manifestEs5 = true;
try { acorn.parse(bundle.manifest({ "x": "music/y.m4a" }), { ecmaVersion: 5 }); } catch (e) { manifestEs5 = e.message; }
eq("music/local.js parses as ES5", manifestEs5, true);

{
  const { mkdirSync: mk, existsSync: ex, readdirSync: ls } = await import("node:fs");
  const dir = join(tmp, "music");
  mk(dir, { recursive: true });
  writeFileSync(join(dir, "stale0000000000.m4a"), "old");             // a song an admin removed
  writeFileSync(join(dir, bundle.localName("Keep.m4a")), "1234");      // already downloaded, right size
  const songs = [
    { name: "Keep.m4a", title: "Keep", url: "u/keep", bytes: 4 },
    { name: "New.m4a", title: "New", url: "u/new", bytes: 5 },
    { name: "Broken.m4a", title: "Broken", url: "u/broken", bytes: 3 },
    { name: "Huge.m4a", title: "Huge", url: "u/huge", bytes: 50 },
  ];
  const got = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    got.push(String(url));
    if (url === "music-fn") return new Response(JSON.stringify({ tracks: songs }), { status: 200 });
    if (url === "u/new") return new Response("12345", { status: 200 });
    if (url === "u/broken") return new Response("no", { status: 404 });
    throw new Error(`unexpected fetch ${url}`);
  };
  const r = await bundle.syncMusic({ musicUrl: "music-fn", apiKey: "k", token: "t", dir, maxBytes: 20 });
  globalThis.fetch = realFetch;
  eq("only the missing song is downloaded (not the one already there, not one over the cap)", got, ["music-fn", "u/new", "u/broken"]);
  eq("sync result", { songs: r.songs, bytes: r.bytes, downloaded: r.downloaded, removed: r.removed, failed: r.failed.length, overCap: r.overCap },
    { songs: 2, bytes: 9, downloaded: 1, removed: 1, failed: 1, overCap: 1 });
  const mf = { window: {} };
  vm.runInNewContext(readFileSync(join(dir, "local.js"), "utf8"), mf);
  eq("the manifest names exactly the bundled songs", Object.keys(mf.window.HEC_MUSIC_LOCAL).sort(), ["Keep.m4a", "New.m4a"]);
  eq("a removed song's file is deleted", ex(join(dir, "stale0000000000.m4a")), false);
  eq("the folder holds the bundled songs and the manifest only", ls(dir).length, 3);
  const line = bundle.describeSync(r);
  eq("a sync is ONE log line, naming what streams instead", [line.split("\n").length, /1 over the 100 MB cap/.test(line), /1 that would not download \(first: Broken: HTTP 404\)/.test(line)], [1, true, true]);
  // A song whose size changed in storage is downloaded again.
  songs.splice(0, songs.length, { name: "Keep.m4a", title: "Keep", url: "u/keep2", bytes: 6 });
  globalThis.fetch = async (url) => url === "music-fn" ? new Response(JSON.stringify({ tracks: songs }), { status: 200 }) : new Response("123456", { status: 200 });
  const r2 = await bundle.syncMusic({ musicUrl: "music-fn", apiKey: "k", token: "t", dir, maxBytes: 20 });
  globalThis.fetch = realFetch;
  eq("a song replaced in storage (new size) is downloaded again", [r2.downloaded, r2.songs], [1, 1]);
}

const tvScript = readFileSync(resolve(repo, "scripts", "reception-tv.mjs"), "utf8");
eq("package / install / install-later bundle the music first", /cmd === "package"\) \{ await bundleMusic\(\); pkg\(\); \}/.test(tvScript) && /cmd === "install"\) \{ await bundleMusic\(\); install\(\); \}/.test(tvScript) && /await bundleMusic\(\);\s*\n\s*const ipk = pkg\(\);/.test(tvScript), true);
eq("the music module is loaded on demand (the helper copy runs without it)", /await import\(pathToFileURL\(join\(REPO, "scripts", "reception-tv-music\.mjs"\)\)/.test(tvScript) && !/^import .*reception-tv-music/m.test(tvScript), true);
eq("pkg() copies the bundled songs into the package's music/ folder", /cpSync\(music, join\(app, "music"\)/.test(tvScript), true);
eq("an install that fails with the music retries without it", /ipk = pkg\(false\)/.test(tvScript), true);
eq("music.js loads music/local.js on the TV", /s\.src = "music\/local\.js"/.test(musicJs), true);

// ---------------------------------------------------------------- wiring
const html = readFileSync(resolve(tv, "index.html"), "utf8");
const i = (f) => html.indexOf(`src="${f}"`);
eq("index.html loads music.js after config.js and before focus.js and app.js", i("config.js") > 0 && i("config.js") < i("music.js") && i("music.js") < i("focus.js") && i("focus.js") < i("app.js"), true);
const toml = readFileSync(resolve(repo, "supabase", "config.toml"), "utf8");
eq("reception-music runs without a sign-in (verify_jwt = false)", /\[functions\.reception-music\]\s*\nverify_jwt\s*=\s*false/.test(toml), true);
const fn = readFileSync(resolve(repo, "supabase", "functions", "reception-music", "index.ts"), "utf8");
eq("reception-music checks the display token before anything else", fn.indexOf("sameToken(") > 0 && fn.indexOf("sameToken(") < fn.indexOf("storage.from"), true);
eq("reception-music sends lesson times only, never class or child names", /full_name|class_name|student/.test(fn.replace(/\/\*[\s\S]*?\*\//g, "")), false);
const tab = readFileSync(resolve(repo, "src", "components", "admin", "tabs", "ReceptionTab.tsx"), "utf8");
eq("Admin > Reception > The screen shows the music panel", /<ReceptionMusic token=\{data\.settings\.display_token\}/.test(tab), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
