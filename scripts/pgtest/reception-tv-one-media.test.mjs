// Reception TV, 8 Dec 2026: class highlights showed black while the music
// played, and the screensaver still came on. This TV (LG 43UH610T, webOS 3.0)
// plays ONE HTML media element at a time (LG: "only one video or audio can
// play at a time; use the Web Audio API for background music"). The music's
// <audio> element took the media pipeline from the highlight <video> and from
// the black keep-awake clip. Now the music plays through Web Audio, so the one
// media element is left to #keepawake and the videos.
//
// Runs the TV's own public/reception-tv/music.js in a fake TV: a Web Audio
// context, XHR, timers and a clock driven by the test.
import * as acorn from "acorn";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tv = resolve(repo, "public", "reception-tv");
const musicJs = readFileSync(resolve(tv, "music.js"), "utf8");
const appJs = readFileSync(resolve(tv, "app.js"), "utf8");

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

// ---------------------------------------------------------------- the rule
const code = musicJs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
eq("music.js never makes an <audio> or <video> element", /createElement\(\s*["'](audio|video)["']\s*\)/.test(code), false);
eq("music.js never plays or touches #keepawake", /getElementById\(\s*["']keepawake["']/.test(code), false);
eq("highlights play with sound (so families hear the children)", /videoScene\(\{ video_url: h\.video_url, sound: true/.test(appJs), true);
eq("music.js plays through Web Audio (decodeAudioData + a buffer source)", /decodeAudioData\(/.test(code) && /createBufferSource\(/.test(code), true);
let es5 = true;
try { acorn.parse(musicJs, { ecmaVersion: 5 }); acorn.parse(appJs, { ecmaVersion: 5 }); } catch (e) { es5 = e.message; }
eq("music.js and app.js parse as ES5 (Chromium 38)", es5, true);

// ---------------------------------------------------------------- a fake TV
function fakeTv({ lessons = [], nowUtc, tracks, decodeFails = false, songStatus = 200, local = null }) {
  let clock = nowUtc, seq = 0;
  const timers = [];
  const addTimer = (fn, ms, every) => { const id = ++seq; timers.push({ id, at: clock + ms, fn, every: every ? ms : 0 }); return id; };
  const clear = (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); };
  const sources = [], xhrs = [];
  let ctxCount = 0, decodes = 0;
  const ctx = {
    currentTime: 0, destination: {},
    createGain() { return (ctx.gainNode = { gain: { value: 1 }, connect() {} }); },
    createBufferSource() {
      const s = { buffer: null, started: null, stopped: false, connect() {}, disconnect() {},
        start(when, off) { s.started = off; }, stop() { s.stopped = true; } };
      sources.push(s); return s;
    },
    decodeAudioData(data, ok, bad) { decodes++; setTimeoutF(() => (decodeFails ? bad() : ok({ duration: 120, from: data.from })), 50); },
  };
  function setTimeoutF(fn, ms) { return addTimer(fn, ms, false); }
  class XHR {
    constructor() { xhrs.push(this); this.readyState = 0; }
    open(m, url) { this.method = m; this.url = url; }
    setRequestHeader() {}
    send(body) {
      setTimeoutF(() => {
        this.readyState = 4;
        if (this.method === "POST") { this.status = 200; this.responseText = JSON.stringify({ enabled: true, volume: 40, tracks, lessons, today: day(clock) }); }
        else { this.status = /^music\//.test(this.url) ? 0 : songStatus; this.response = this.status === 404 ? null : { byteLength: 1000, from: this.url, slice() { return this; } }; }
        this.onreadystatechange && this.onreadystatechange();
      }, 100);
    }
  }
  const day = (ms) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10);
  const elements = [];
  const document = {
    hidden: false,
    createElement(tag) { const e = { tag, style: {}, innerHTML: "" }; elements.push(e); return e; },
    getElementsByTagName: (t) => (t === "video" ? document.videos : []),
    getElementById: () => null,
    addEventListener() {},
    head: { appendChild() {} }, body: { appendChild() {} },
    videos: [],
  };
  const win = {
    HEC_RECEPTION: { screen: "tv", feedUrl: "https://x/functions/v1/reception-feed", apiKey: "k", token: "t" },
    HEC_MUSIC_LOCAL: local,
    AudioContext: function () { ctxCount++; return ctx; },
    // The TV's offline context, which decodes every song once (10 Dec 2026, memory;
    // reception-music-memory.test.mjs covers it in full).
    OfflineAudioContext: function () { return { decodeAudioData: ctx.decodeAudioData }; },
  };
  const box = {
    window: win, document, XMLHttpRequest: XHR, location: { search: "" }, localStorage: { getItem: () => "" },
    setTimeout: (fn, ms) => addTimer(fn, ms, false), setInterval: (fn, ms) => addTimer(fn, ms, true),
    clearTimeout: clear, clearInterval: clear, Math, String, JSON, parseInt, Date: class extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } },
  };
  vm.runInNewContext(musicJs, box);
  const run = (ms) => {
    const end = clock + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > end) break;
      clock = t.at; ctx.currentTime = (clock - nowUtc) / 1000;
      if (t.every) t.at += t.every; else timers.shift();
      t.fn();
    }
    clock = end; ctx.currentTime = (clock - nowUtc) / 1000;
  };
  return { run, win, ctx, sources, xhrs, elements, document, ctxCount: () => ctxCount, decodes: () => decodes, playing: () => sources.filter((s) => s.started != null && !s.stopped) };
}
const H = (hm) => Date.UTC(2026, 11, 8, +hm.slice(0, 2) - 7, +hm.slice(3, 5));
const songs = [{ name: "A.m4a", title: "A", url: "https://x/A.m4a", bytes: 1000 }, { name: "B.m4a", title: "B", url: "https://x/B.m4a", bytes: 1000 }];

{
  const t = fakeTv({ nowUtc: H("17:00"), tracks: songs, lessons: [{ start: "17:30", end: "19:00" }] });
  t.run(10000);
  eq("between lessons a song plays, from Web Audio", [t.playing().length, t.win.HEC_MUSIC_STATE], [1, "playing"]);
  eq("no <audio> or <video> element was made", t.elements.filter((e) => e.tag === "audio" || e.tag === "video").length, 0);
  eq("the song was downloaded as data (XHR GET)", t.xhrs.filter((x) => x.method === "GET").length, 1);
  // A class highlight (muted or not) comes on: the music stops and lets go of the sound output
  // (9 Dec 2026: with music under it a highlight played for a second, then froze).
  t.document.videos = [{ id: "keepawake", src: "assets/keepawake.mp4" }, { src: "https://x/h.mp4", muted: false, paused: false, ended: false, volume: 1 }];
  t.run(3000);
  eq("a video on screen: no music source plays, and it says why", [t.playing().length, t.win.HEC_MUSIC_STATE], [0, "off for a video"]);
  eq("its context was let go (made again afterwards)", t.ctxCount(), 1);
  const decodesBefore = t.decodes();
  t.document.videos = [{ id: "keepawake", src: "assets/keepawake.mp4" }];
  t.run(5000);
  const again = t.playing()[0];
  // 10 Dec 2026: decoding the song again after every video ran the TV out of memory
  // ("closing this app to free up memory"); the decoded song now stays through the video.
  eq("after the video the same song plays on in a new context, not decoded again, not from the start",
    [!!again, t.ctxCount(), t.decodes() - decodesBefore, t.xhrs.filter((x) => x.method === "GET").length, !!again && again.started > 5], [true, 2, 0, 1, true]);
  eq("and plays at its volume again", [Math.round(t.ctx.gainNode.gain.value * 100), t.win.HEC_MUSIC_STATE], [40, "playing"]);
  // The lesson starts at 17:30.
  t.run(30 * 60 * 1000);
  eq("quiet for the lesson", [t.playing().length, t.win.HEC_MUSIC_STATE], [0, "quiet: lesson"]);
}
{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs });
  t.run(10000);
  const first = t.playing()[0];
  t.run(125 * 1000); // past the 120 s song: its source ends
  first.stopped = true; // it ran out
  first.onended && first.onended();
  t.run(5000);
  eq("when a song ends the next one plays", [t.playing().length, t.xhrs.filter((x) => x.method === "GET").length >= 2], [1, true]);
}
{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs, decodeFails: true });
  t.run(30000);
  eq("songs the TV cannot decode: quiet, and it says so (never an <audio> fallback)", [t.playing().length, t.win.HEC_MUSIC_STATE, t.elements.filter((e) => e.tag === "audio").length], [0, "every song failed", 0]);
}
{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: [songs[0]], local: { "A.m4a": "music/a.m4a" } });
  t.run(10000);
  eq("a bundled song loads from the package", t.xhrs.filter((x) => x.method === "GET").map((x) => x.url), ["music/a.m4a"]);
}
{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: [{ ...songs[0], bytes: 40 * 1024 * 1024 }] });
  t.run(10000);
  eq("a song over 6 MB is skipped (decoded it would not fit the TV's memory)", [t.playing().length, t.xhrs.filter((x) => x.method === "GET").length], [0, 0]);
}

// ---------------------------------------------------------------- what the TV reports
eq("the TV's report says what the music and the keep-awake clip are doing", /music: window\.HEC_MUSIC_STATE/.test(appJs) && /awake: awakeState\(\)/.test(appJs), true);
const feed = readFileSync(resolve(repo, "supabase", "functions", "reception-feed", "index.ts"), "utf8");
eq("reception-feed keeps music and awake in the report", /music: s\(r\.music, 40\)/.test(feed) && /awake: s\(r\.awake, 20\)/.test(feed), true);

// ---------------------------------------------------------------- updates reach the TV by themselves
const helper = readFileSync(resolve(repo, "scripts", "reception-tv.mjs"), "utf8");
eq("the helper packages new display files before installing (check)", /await autoUpdate\(\);\s*\n\s*if \(installPending\(\)\) return;/.test(helper), true);
eq("an install records which display files went on", /if \(state\.pendingFp\) state\.installedFp = state\.pendingFp;/.test(helper) && /state\.installedFp = displayFingerprint\(\);/.test(helper), true);
const fpFn = helper.slice(helper.indexOf("function displayFingerprint"), helper.indexOf("async function autoUpdate"));
eq("the fingerprint leaves out the demo files and bundled songs", fpFn.includes("demo-(feed") && fpFn.includes('name.name !== "music"'), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
