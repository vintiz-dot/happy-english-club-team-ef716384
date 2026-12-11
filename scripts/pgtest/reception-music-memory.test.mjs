// Reception TV, 10 Dec 2026: "closing this app to free up memory". On 9 Dec
// webOS closed the display five times (11:43, 12:03, 12:04, 13:13, 13:54 UTC,
// seen as fresh feed loads in the TV's request log), each time while a video
// loaded or about 20 s after one ended. music.js then decoded the whole song
// again (about 90 MB at the TV's 48 kHz, more while decoding) in a new
// context, while the buffer of the context it had just let go of waited for
// the garbage collector.
//
// Now a song is decoded ONCE, by an offline context made by the display's
// own window (it holds no sound output, so it never has to go for a video),
// at half the output's rate and mixed to mono: about a quarter of the memory.
// The buffer stays through every video; after the video a new iframe context
// plays it on from where it stopped. No copy of the song's file is kept.
//
// Runs the TV's own public/reception-tv/music.js in a fake TV: Web Audio with
// an offline decoder, XHR, timers and a clock driven by the test.
import * as acorn from "acorn";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const musicJs = readFileSync(resolve(repo, "public", "reception-tv", "music.js"), "utf8");

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

const code = musicJs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
let es5 = true;
try { acorn.parse(musicJs, { ecmaVersion: 5 }); } catch (e) { es5 = e.message; }
eq("music.js parses as ES5 (Chromium 38)", es5, true);
eq("no copy of the song's file is kept (no raw slice to decode again)", /\.slice\(0\)/.test(code) || /\braw\b/.test(code), false);
eq("the decoder is an offline context made by the display's window, never the iframe's",
  /root\.OfflineAudioContext \|\| root\.webkitOfflineAudioContext/.test(code) && !/contentWindow[\s\S]{0,80}OfflineAudioContext/.test(code), true);
eq("a song over 6 MB (about 6 minutes) is skipped", /MAX_BYTES = 6 \* 1024 \* 1024/.test(code), true);

// ---------------------------------------------------------------- a fake TV
// A song decodes to `frames` stereo frames at the decoder's rate; channel 0
// holds 1.0 and channel 1 holds 0.5, so mono must hold 0.75.
// restarted: the TV has just restarted the page (app.js sets HEC_RESTARTED), so the first song waits (music.js HOLD_MS).
function fakeTv({ nowUtc, tracks, rate = 48000, offline = true, refuseForeign = false, frames = 450000, restarted = false }) {
  let clock = nowUtc, seq = 0;
  const timers = [];
  const addTimer = (fn, ms, every) => { const id = ++seq; timers.push({ id, at: clock + ms, fn, every: every ? ms : 0 }); return id; };
  const clear = (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); };
  const sources = [], xhrs = [], contexts = [], decoders = [];
  let decodes = 0;
  const makeBuffer = (owner, channels, length, sampleRate, fill) => {
    const data = [];
    for (let c = 0; c < channels; c++) data.push(new Float32Array(length).fill(fill ? fill[c] : 0));
    return { owner, numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] };
  };
  function Realtime() {
    const ctx = {
      sampleRate: rate, currentTime: (clock - nowUtc) / 1000, destination: {},
      createGain() { return (ctx.gainNode = { gain: { value: 1 }, connect() {}, disconnect() {} }); },
      createBufferSource() {
        let buf = null;
        const s = { started: null, stopped: false, ctx, connect() {}, disconnect() {},
          get buffer() { return buf; },
          set buffer(b) { if (refuseForeign && b && b.owner !== ctx) throw new TypeError("The provided value is not of type 'AudioBuffer'"); buf = b; },
          start(when, off) { s.started = off; }, stop() { s.stopped = true; } };
        sources.push(s); return s;
      },
      createBuffer(ch, len, sr) { return makeBuffer(ctx, ch, len, sr); },
      decodeAudioData(data, ok) { decodes++; setTimeoutF(() => ok(makeBuffer(ctx, 2, frames, rate, [1, 0.5])), 50); },
    };
    contexts.push(ctx);
    return ctx;
  }
  function Offline(ch, len, sr) {
    if (sr < 22050 || sr > 96000) throw new Error("sample rate out of range");
    const d = { sampleRate: sr, args: [ch, len, sr],
      createBuffer(c, l, r) { return makeBuffer(d, c, l, r); },
      decodeAudioData(data, ok) { decodes++; setTimeoutF(() => ok(makeBuffer(d, 2, frames, sr, [1, 0.5])), 50); } };
    decoders.push(d);
    return d;
  }
  function setTimeoutF(fn, ms) { return addTimer(fn, ms, false); }
  class XHR {
    constructor() { xhrs.push(this); this.readyState = 0; }
    open(m, url) { this.method = m; this.url = url; }
    setRequestHeader() {}
    send() {
      setTimeoutF(() => {
        this.readyState = 4;
        if (this.method === "POST") { this.status = 200; this.responseText = JSON.stringify({ enabled: true, volume: 40, tracks, lessons: [], today: day(clock) }); }
        else { this.status = 200; this.response = { byteLength: 1000, from: this.url, slice() { this.sliced = true; return this; } }; }
        this.onreadystatechange && this.onreadystatechange();
      }, 100);
    }
  }
  const day = (ms) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10);
  const frames_ = [];
  const document = {
    hidden: false,
    createElement(tag) { const e = { tag, style: {}, innerHTML: "", parentNode: null }; if (tag === "iframe") { e.contentWindow = { AudioContext: Realtime }; frames_.push(e); } return e; },
    getElementsByTagName: (t) => (t === "video" ? document.videos : []),
    getElementById: () => null,
    addEventListener() {},
    head: { appendChild() {} },
    body: { appendChild(e) { e.parentNode = document.body; }, removeChild(e) { e.parentNode = null; e.removed = true; } },
    videos: [],
  };
  const win = {
    HEC_RECEPTION: { screen: "tv", feedUrl: "https://x/functions/v1/reception-feed", apiKey: "k", token: "t" },
    AudioContext: Realtime,
  };
  if (restarted) win.HEC_RESTARTED = true;
  if (offline) win.OfflineAudioContext = Offline;
  const box = {
    window: win, document, XMLHttpRequest: XHR, location: { search: "" }, localStorage: { getItem: () => "" },
    setTimeout: (fn, ms) => addTimer(fn, ms, false), setInterval: (fn, ms) => addTimer(fn, ms, true),
    clearTimeout: clear, clearInterval: clear, Math, String, JSON, parseInt, Float32Array,
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [clock])); } static now() { return clock; } },
  };
  vm.runInNewContext(musicJs, box);
  const run = (ms) => {
    const end = clock + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0];
      if (!t || t.at > end) break;
      clock = t.at;
      for (const c of contexts) c.currentTime = (clock - nowUtc) / 1000;
      if (t.every) t.at += t.every; else timers.shift();
      t.fn();
    }
    clock = end;
    for (const c of contexts) c.currentTime = (clock - nowUtc) / 1000;
  };
  const playing = () => sources.filter((s) => s.started != null && !s.stopped);
  return { run, win, document, sources, xhrs, contexts, decoders, frames: frames_, decodes: () => decodes, playing, gets: () => xhrs.filter((x) => x.method === "GET") };
}
const H = (hm) => Date.UTC(2026, 11, 10, +hm.slice(0, 2) - 7, +hm.slice(3, 5));
const songs = [{ name: "A.m4a", title: "A", url: "https://x/A.m4a", bytes: 4024066 }, { name: "B.m4a", title: "B", url: "https://x/B.m4a", bytes: 3997076 }];
const VIDEO = [{ id: "keepawake", src: "assets/keepawake.mp4" }, { src: "https://x/h.mp4", muted: false, paused: false, ended: false }];
const AWAKE = [{ id: "keepawake", src: "assets/keepawake.mp4" }];

{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs });
  t.run(10000);
  const first = t.playing()[0];
  eq("a song plays", [t.playing().length, t.win.HEC_MUSIC_STATE], [1, "playing"]);
  eq("one offline decoder, made by the display's window at half the output's rate (48 kHz -> 24 kHz)",
    [t.decoders.length, t.decoders[0] && t.decoders[0].sampleRate], [1, 24000]);
  const b = first && first.buffer;
  eq("the song was decoded by that decoder and mixed to mono: a quarter of the memory of 48 kHz stereo",
    [b && b.owner === t.decoders[0], b && b.numberOfChannels, b && b.sampleRate, b && b.length], [true, 1, 24000, 450000]);
  eq("mono is the two channels' average", b && [b.getChannelData(0)[0], b.getChannelData(0)[449999]], [0.75, 0.75]);
  eq("nothing sliced or kept from the downloaded file", t.gets().map((x) => !!(x.response && x.response.sliced)), [false]);

  // Three highlights back to back, as at pick-up, with a few seconds between them.
  for (let v = 0; v < 3; v++) {
    t.document.videos = VIDEO; t.run(4000);
    eq(`video ${v + 1}: the music stops and its iframe context goes (the sound output is free)`,
      [t.playing().length, t.win.HEC_MUSIC_STATE, t.frames.filter((f) => !f.removed).length], [0, "off for a video", 0]);
    t.document.videos = AWAKE; t.run(5000);
  }
  const again = t.playing()[0];
  eq("after the videos: the SAME buffer plays on in a new context, from where it stopped",
    [!!again, again && again.buffer === b, again && again.ctx !== first.ctx, again && again.started > 5], [true, true, true, true]);
  eq("and nothing was downloaded or decoded again", [t.gets().length, t.decodes()], [1, 1]);
  eq("one live iframe context at a time (four made in all)", [t.frames.filter((f) => !f.removed).length, t.frames.length], [1, 4]);
}
{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs, rate: 44100 });
  t.run(10000);
  eq("a 44.1 kHz TV decodes at 22050 (the lowest rate Chromium 38's offline context accepts)", t.decoders[0] && t.decoders[0].sampleRate, 22050);
}
{
  // A TV whose iframe context will not play a buffer another context made.
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs, refuseForeign: true });
  t.run(10000);
  const s = t.playing()[0];
  eq("if the iframe context refuses the decoder's buffer, it plays a copy made in itself",
    [!!s, s && s.buffer && s.buffer.owner === s.ctx, s && s.buffer && s.buffer.getChannelData(0)[0]], [true, true, 0.75]);
  t.document.videos = VIDEO; t.run(4000);
  t.document.videos = AWAKE; t.run(5000);
  const s2 = t.playing()[0];
  eq("that copy goes with its context; after a video a new copy plays, still nothing decoded again",
    [!!s2, s2 && s2.buffer !== (s && s.buffer), s2 && s2.buffer.owner === s2.ctx, t.decodes(), t.gets().length], [true, true, true, 1, 1]);
}
{
  // A TV without OfflineAudioContext: the song is decoded in the iframe context
  // and goes with it; afterwards it is loaded from its file again (a bundled song
  // costs no download), never from a kept copy, and carries on where it stopped.
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs, offline: false });
  t.run(10000);
  eq("no offline decoder: plays, decoded in its own context", [t.playing().length, t.playing()[0] && t.playing()[0].buffer.owner === t.playing()[0].ctx], [1, true]);
  t.document.videos = VIDEO; t.run(4000);
  t.document.videos = AWAKE; t.run(5000);
  const again = t.playing()[0];
  const g = t.gets();
  eq("after a video it loads the same song again and carries on (not from the start)",
    [!!again, g.length, g.length === 2 && g[1].url === g[0].url, t.decodes(), again && again.started > 5], [true, 2, true, 2, true]);
}
{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: [{ ...songs[0], bytes: 7 * 1024 * 1024 }] });
  t.run(10000);
  eq("a 7 MB song is skipped before it is downloaded", [t.playing().length, t.gets().length], [0, 0]);
}
{
  // A song ends: the next one is decoded; the finished one is let go first.
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs });
  t.run(10000);
  const first = t.playing()[0];
  t.run(20000);
  first.stopped = true; first.onended && first.onended();
  t.run(5000);
  const next = t.playing()[0];
  eq("when a song ends the next one is decoded by the same decoder and plays",
    [!!next, next && next.buffer !== first.buffer, t.decoders.length, t.decodes(), t.gets().length], [true, true, 1, 2, 2]);
}

{
  // 10 Dec 2026: three restarts in 30 s at the 21:00 pick-up, each about 12 s after the page started. A page the TV
  // has just restarted builds its first scenes before it decodes a song (the biggest single use of memory).
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs, restarted: true });
  t.run(30000);
  eq("restarted by the TV: nothing downloaded or decoded for the first minute, and it says why",
    [t.gets().length, t.decodes(), t.win.HEC_MUSIC_STATE], [0, 0, "waiting: just started"]);
  t.run(40000);
  eq("after the minute the first song is decoded and plays", [t.gets().length, t.decodes(), t.playing().length], [1, 1, 1]);
  const first = t.playing()[0];
  t.document.videos = VIDEO; t.run(4000);
  t.document.videos = AWAKE; t.run(5000);
  eq("the wait is once per page: after a video the song plays on at once, not decoded again",
    [t.playing().length, t.playing()[0] && t.playing()[0].buffer === (first && first.buffer), t.decodes()], [1, true, 1]);
}
{
  const t = fakeTv({ nowUtc: H("10:00"), tracks: songs });
  t.run(10000);
  eq("a page started normally (morning, the 6-hourly fresh page) plays at once", [t.playing().length, t.decodes()], [1, 1]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
