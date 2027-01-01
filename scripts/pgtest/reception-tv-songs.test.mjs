// Reception TV song copies (10 Dec 2026, "closing this app to free up memory"). The TV unpacks a whole song before
// it plays it; a 4-minute song at 44.1 kHz stereo needs about 190 MB for a moment, its copy at 24 kHz on one channel
// (the rate music.js plays every song at anyway) about 46 MB. scripts/reception-tv-songs.mjs makes the copies into
// reception-video/music-tv/ (name: the song's name, its size, .m4a), reception-music lists them (tv_url, tv_bytes),
// the PC helper bundles them (scripts/reception-tv-music.mjs) and music.js streams them.
//
// Runs the script against a fake Storage API (and real ffmpeg when this machine has it), the real reception-music
// bundled against a fake database, the helper's syncMusic with a fake fetch, and music.js's withLocal.
import { build, transform } from "esbuild";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel) => readFileSync(resolve(repo, rel), "utf8");
const tmp = mkdtempSync(join(tmpdir(), "reception-tv-songs-"));

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

const S = await import(pathToFileURL(resolve(repo, "scripts", "reception-tv-songs.mjs")).href);
const libOut = join(tmp, "lib.mjs");
writeFileSync(libOut, (await transform(read("supabase/functions/_lib/reception-music.ts"), { loader: "ts", format: "esm" })).code);
const L = await import(pathToFileURL(libOut).href);

const CAREFREE = "Carefree -- Kevin MacLeod (incompetech.com) -- CC BY 4.0.m4a";

console.log("the copy's name");
eq("the song's name, its size, .m4a", S.tvCopyName(CAREFREE, 3339003), "Carefree -- Kevin MacLeod (incompetech.com) -- CC BY 4.0.3339003.m4a");
eq("an mp3 song's copy is an .m4a too", S.tvCopyName("Our song.mp3", 10), "Our song.10.m4a");
eq("no copy for a non-song or an unknown size", [S.tvCopyName("cover.jpg", 10), S.tvCopyName("a.m4a", null), S.tvCopyName("a.m4a", 0), S.tvCopyName("", 5)], [null, null, null, null]);
{
  const cases = [[CAREFREE, 3339003], ["Our song.mp3", 10], ["x.AAC", 7], ["cover.jpg", 10], ["a.m4a", null], ["a.m4a", 1.5], ["a.m4a", -1]];
  eq("the script and reception-music name copies the same way", cases.map(([n, b]) => S.tvCopyName(n, b)), cases.map(([n, b]) => L.tvCopyName(n, b)));
  eq("same folders", [S.TV_FOLDER, S.MUSIC_FOLDER], [L.TV_FOLDER, L.MUSIC_FOLDER]);
}

console.log("what to make");
{
  const songs = [{ name: "A.m4a", bytes: 100 }, { name: "B.m4a", bytes: 200 }, { name: "C.m4a", bytes: 300 }, { name: ".emptyFolderPlaceholder", bytes: 0 }];
  const copies = ["A.100.m4a", "B.150.m4a", "Gone.42.m4a", ".emptyFolderPlaceholder"];
  const p = S.planCopies(songs, copies);
  eq("made: a song with no copy, and a song replaced under the same name (new size)", p.make.map((m) => m.copy), ["B.200.m4a", "C.300.m4a"]);
  eq("removed: the replaced song's old copy and a removed song's copy; placeholders left alone", p.remove, ["B.150.m4a", "Gone.42.m4a"]);
  eq("kept: the copy of an unchanged song", p.keep, 1);
  eq("nothing to do when every song has its copy", S.planCopies([{ name: "A.m4a", bytes: 100 }], ["A.100.m4a"]), { make: [], remove: [], keep: 1 });
}

// ---------------------------------------------------------------- the script against a fake Storage API
console.log("scripts/reception-tv-songs.mjs");
function fakeStorage(files) {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url);
    const method = opts.method || "GET";
    calls.push({ method, path: decodeURIComponent(u.pathname), headers: opts.headers || {}, body: opts.body });
    if (opts.headers?.Authorization !== "Bearer service-key") return new Response("no", { status: 401 });
    if (method === "POST" && u.pathname === "/storage/v1/object/list/reception-video") {
      const { prefix } = JSON.parse(opts.body);
      const out = [...files.keys()].filter((k) => k.startsWith(prefix + "/")).map((k) => ({ name: k.slice(prefix.length + 1), id: k, metadata: { size: files.get(k).length } }));
      return new Response(JSON.stringify([{ name: "sub", id: null }, ...out]), { status: 200 });
    }
    const m = u.pathname.match(/^\/storage\/v1\/object\/reception-video\/(.+)$/);
    if (method === "GET" && m) {
      const k = decodeURIComponent(m[1]);
      return files.has(k) ? new Response(files.get(k), { status: 200 }) : new Response("missing", { status: 404 });
    }
    if (method === "POST" && m) { files.set(decodeURIComponent(m[1]), Buffer.from(opts.body)); return new Response("{}", { status: 200 }); }
    if (method === "DELETE" && u.pathname === "/storage/v1/object/reception-video") {
      for (const k of JSON.parse(opts.body).prefixes) files.delete(k);
      return new Response("[]", { status: 200 });
    }
    return new Response("?", { status: 400 });
  };
  return { calls, fetchImpl };
}
{
  const files = new Map([
    [`music/${CAREFREE}`, Buffer.from("song-one")],
    ["music/Broken.m4a", Buffer.from("bad")],
    ["music/Kept.m4a", Buffer.from("kept-song")],
    ["music-tv/Kept.9.m4a", Buffer.from("old-copy")],
    ["music-tv/Removed.5.m4a", Buffer.from("orphan")],
  ]);
  const { calls, fetchImpl } = fakeStorage(files);
  const api = S.storage("https://x.supabase.co", "service-key", fetchImpl);
  const converted = [];
  const convert = (src, dst) => {
    const data = readFileSync(src);
    if (String(data) === "bad") throw new Error("ffmpeg: Invalid data found when processing input");
    converted.push(String(data));
    writeFileSync(dst, Buffer.concat([Buffer.from("tv:"), data]));
    return { seconds: 3 };
  };
  const planned = await S.makeCopies({ api, convert, planOnly: true });
  eq("--plan changes nothing", [planned.plan.make.length, planned.plan.remove.length, calls.filter((c) => c.method !== "POST" || !/\/list\//.test(c.path)).length], [2, 1, 0]);
  const lines = [];
  const r = await S.makeCopies({ api, convert, log: (s) => lines.push(s) });
  eq("result", r, { songs: 3, made: 1, kept: 1, removed: 1, failed: ["Broken: ffmpeg: Invalid data found when processing input"] });
  eq("the copy is stored under its name in music-tv/", String(files.get(`music-tv/${S.tvCopyName(CAREFREE, 8)}`)), "tv:song-one");
  eq("the song itself is unchanged", String(files.get(`music/${CAREFREE}`)), "song-one");
  eq("a removed song's copy is deleted; a kept one stays", [files.has("music-tv/Removed.5.m4a"), files.has("music-tv/Kept.9.m4a")], [false, true]);
  const up = calls.find((c) => c.method === "POST" && c.path.startsWith("/storage/v1/object/reception-video/music-tv/"));
  eq("uploaded as audio/mp4, replacing a half-made one, cached for a year (the name changes with the song)",
    [up.headers["Content-Type"], up.headers["x-upsert"], up.headers["cache-control"]], ["audio/mp4", "true", "max-age=31536000"]);
  eq("one log line per copy made", lines.length, 1);
  eq("one summary line", S.describeCopies(r), "TV song copies: 3 songs, 1 made, 1 already there, 1 old removed; 1 failed (first: Broken: ffmpeg: Invalid data found when processing input)");
  eq("a song that will not download is named and the rest carry on",
    (await S.makeCopies({ api: { ...api, list: async (f) => (f === "music" ? [{ name: "Lost.m4a", bytes: 3 }] : []), download: async () => { throw new Error("download music/Lost.m4a: HTTP 404"); } }, convert })).failed,
    ["Lost: download music/Lost.m4a: HTTP 404"]);
  const wrongKey = S.storage("https://x.supabase.co", "anon", fetchImpl);
  let refused = null;
  try { await S.makeCopies({ api: wrongKey, convert }); } catch (e) { refused = e.message; }
  eq("without the service key it stops at the listing and says so", refused, "list music: HTTP 401 no");
  const seen = [];
  const spy = async (url, opts = {}) => { seen.push(opts.headers || {}); return new Response("[]", { status: 200 }); };
  await S.storage("https://x.supabase.co", "eyJ.service.jwt", spy).list("music");
  await S.storage("https://x.supabase.co", "sb_secret_abc", spy).list("music");
  eq("the service_role key goes on both headers; a new secret key on apikey only (it is not a JWT)",
    seen.map((h) => [h.Authorization ?? null, h.apikey]), [["Bearer eyJ.service.jwt", "eyJ.service.jwt"], [null, "sb_secret_abc"]]);
}

// real ffmpeg: a 3-second 44.1 kHz stereo AAC song in, a 24 kHz one-channel AAC copy out
{
  const have = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;
  if (!have) {
    console.log("  SKIP  real ffmpeg (not installed here; the workflow installs it)");
  } else {
    const src = join(tmp, "tone.m4a"), dst = join(tmp, "tone.tv.m4a");
    spawnSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=3",
      "-ac", "2", "-c:a", "aac", "-b:a", "128k", src]);
    const r = S.transcode(src, dst);
    const p = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels", "-of", "json", dst], { encoding: "utf8" }).stdout).streams[0];
    eq("ffmpeg makes AAC at 24 kHz on one channel, as long as the song", [p.codec_name, p.sample_rate, p.channels, Math.round(r.seconds)], ["aac", "24000", 1, 3]);
    eq("and smaller than the song", readFileSync(dst).length < readFileSync(src).length, true);
    let bad = null;
    writeFileSync(join(tmp, "junk.m4a"), "not a song");
    try { S.transcode(join(tmp, "junk.m4a"), join(tmp, "junk.tv.m4a")); } catch (e) { bad = e.message.slice(0, 7); }
    eq("a file that is not a song is refused", bad, "ffmpeg:");
  }
}

// ---------------------------------------------------------------- reception-music lists the copies
console.log("reception-music (the real function, a fake database)");
const TOKEN = "ab".repeat(24);
let listing = null;
globalThis.__fakeCreateClient = () => {
  const q = (data) => {
    const api = { select: () => api, eq: () => api, neq: () => api, maybeSingle: () => api, then: (res, rej) => Promise.resolve({ data, error: null }).then(res, rej) };
    return api;
  };
  return {
    from: (t) => q(t === "reception_settings" ? { id: true, display_token: TOKEN, music_enabled: true, music_volume: 40 } : []),
    storage: { from: () => ({ list: (folder) => listing(folder) }) },
  };
};
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => ({ SUPABASE_URL: "https://p.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" })[k] } };
const bundled = await build({
  entryPoints: [resolve(repo, "supabase/functions/reception-music/index.ts")],
  bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
  plugins: [{
    name: "remote-imports",
    setup(b) {
      b.onResolve({ filter: /^npm:/ }, (a) => ({ path: a.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ loader: "js", contents: "export const createClient = (...a) => globalThis.__fakeCreateClient(...a);" }));
    },
  }],
});
writeFileSync(join(tmp, "reception-music.mjs"), bundled.outputFiles[0].text);
await import(pathToFileURL(join(tmp, "reception-music.mjs")).href);
const music = async () => {
  const res = await handler(new Request("https://p.supabase.co/functions/v1/reception-music", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: TOKEN }) }));
  return { status: res.status, body: await res.json() };
};
{
  const file = (name, size) => ({ name, id: name, metadata: { size } });
  listing = async (folder) => (folder === "music"
    ? { data: [file(CAREFREE, 3339003), file("Replaced.m4a", 2000), file("Plain.m4a", 1000), { name: "sub", id: null }], error: null }
    : { data: [file(S.tvCopyName(CAREFREE, 3339003), 1500000), file("Replaced.1999.m4a", 500)], error: null });
  const { status, body } = await music();
  const by = Object.fromEntries(body.tracks.map((t) => [t.name, t]));
  eq("the feed answers", [status, body.tracks.length], [200, 3]);
  eq("a song with its copy: tv_url (public, in music-tv/) and tv_bytes; url and bytes stay the song's own", [by[CAREFREE].tv_url, by[CAREFREE].tv_bytes, by[CAREFREE].bytes, /\/music\//.test(by[CAREFREE].url)],
    [`https://p.supabase.co/storage/v1/object/public/reception-video/music-tv/${encodeURIComponent(S.tvCopyName(CAREFREE, 3339003))}`, 1500000, 3339003, true]);
  eq("a copy made from an older file of the same name is not used", "tv_url" in by["Replaced.m4a"], false);
  eq("a song with no copy plays its own file", "tv_url" in by["Plain.m4a"], false);
  listing = async (folder) => (folder === "music" ? { data: [file("Plain.m4a", 1000)], error: null } : { data: null, error: { message: "boom" } });
  const broken = await music();
  eq("a copies folder that cannot be read: every song plays its own file, the feed still answers", [broken.status, broken.body.tracks.length, "tv_url" in broken.body.tracks[0]], [200, 1, false]);
}

// ---------------------------------------------------------------- the helper bundles the copy
console.log("the PC helper bundles the copy (syncMusic)");
const bundle = await import(pathToFileURL(resolve(repo, "scripts", "reception-tv-music.mjs")).href);
{
  const dir = join(tmp, "music");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, bundle.localName("Old.m4a")), "x".repeat(10)); // the song's own file, bundled before copies existed
  const songs = [
    { name: "Old.m4a", title: "Old", url: "u/old", bytes: 10, tv_url: "tv/old", tv_bytes: 4 },
    { name: "Plain.m4a", title: "Plain", url: "u/plain", bytes: 5 },
    { name: "Big.m4a", title: "Big", url: "u/big", bytes: 90, tv_url: "tv/big", tv_bytes: 6 },
  ];
  const got = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    got.push(String(url));
    if (url === "music-fn") return new Response(JSON.stringify({ tracks: songs }), { status: 200 });
    const body = { "tv/old": "tvo!", "u/plain": "plain", "tv/big": "tvbig!" }[url];
    return body ? new Response(body, { status: 200 }) : new Response("no", { status: 404 });
  };
  const r = await bundle.syncMusic({ musicUrl: "music-fn", apiKey: "k", token: "t", dir, maxBytes: 20 });
  globalThis.fetch = realFetch;
  eq("copies are downloaded instead of the songs (the bundled original is replaced by its copy)", got, ["music-fn", "tv/old", "u/plain", "tv/big"]);
  eq("a long song fits by its copy's size (the cap counts what is bundled)", [r.songs, r.bytes, r.overCap], [3, 15, 0]);
  eq("bundled under the song's own name, so music/local.js and the TV need nothing new",
    [readFileSync(join(dir, bundle.localName("Old.m4a")), "utf8"), existsSync(join(dir, bundle.localName("Big.m4a")))], ["tvo!", true]);
  const again = [];
  globalThis.fetch = async (url) => { again.push(String(url)); return new Response(JSON.stringify({ tracks: songs }), { status: 200 }); };
  await bundle.syncMusic({ musicUrl: "music-fn", apiKey: "k", token: "t", dir, maxBytes: 20 });
  globalThis.fetch = realFetch;
  eq("the next sync downloads nothing (sizes match the copies)", again, ["music-fn"]);
}

// ---------------------------------------------------------------- music.js plays the copy
console.log("music.js");
{
  const box = { window: {} };
  vm.runInNewContext(read("public/reception-tv/music.js"), box);
  const M = box.window.HEC_MUSIC;
  const tracks = [
    { name: "A.m4a", url: "https://x/music/A", bytes: 3000000, tv_url: "https://x/music-tv/A.3000000.m4a", tv_bytes: 900000 },
    { name: "B.m4a", url: "https://x/music/B", bytes: 2000000, tv_url: "https://x/music-tv/B.2000000.m4a", tv_bytes: 600000 },
    { name: "C.m4a", url: "https://x/music/C", bytes: 1000000 },
  ];
  const played = M.withLocal(tracks, { "B.m4a": "music/b.m4a" });
  eq("not bundled: streams the copy; bundled: plays the package's file; no copy: the song's own file",
    played.map((t) => [t.src, t.local]), [["https://x/music-tv/A.3000000.m4a", false], ["music/b.m4a", true], ["https://x/music/C", false]]);
  eq("a bundled file that fails streams the copy, not the heavy song (url is the copy)", played[1].url, "https://x/music-tv/B.2000000.m4a");
  eq("the size check (MAX_BYTES, a song's length) still reads the song's own size", played.map((t) => t.bytes), [3000000, 2000000, 1000000]);
}

// ---------------------------------------------------------------- the workflow
{
  const wf = read(".github/workflows/reception-tv-songs.yml");
  eq("the workflow runs on main and by hand, masks the key, and installs ffmpeg only when there is work",
    [/push:\s*\n\s*branches: \[main\]/.test(wf), /workflow_dispatch:/.test(wf), /::add-mask::\$KEY/.test(wf), /reception-tv-songs\.mjs --plan/.test(wf),
      /if: steps\.plan\.outputs\.work != '' && steps\.plan\.outputs\.work != '0'\s*\n\s*run: sudo apt-get/.test(wf)], [true, true, true, true, true]);
  eq("the key is masked before it is written anywhere", wf.indexOf("::add-mask::") < wf.indexOf('SUPABASE_SERVICE_ROLE_KEY=$KEY'), true);
  // the key picker, run on the Management API's answer in either order
  const picker = wf.match(/node -e '([^']+)'/)[1];
  const pick = (keys) => spawnSync(process.execPath, ["-e", picker], { input: JSON.stringify(keys), encoding: "utf8" }).stdout;
  const legacy = [{ name: "anon", type: "legacy", api_key: "eyJ.anon" }, { name: "service_role", type: "legacy", api_key: "eyJ.service" }];
  const fresh = [{ name: "default", type: "publishable", api_key: "sb_publishable_x" }, { name: "default", type: "secret", api_key: "sb_secret_y" }];
  eq("the workflow picks the service_role key whatever the order, else a secret key, never the anon or publishable one",
    [pick([...legacy, ...fresh]), pick([...fresh, ...legacy]), pick(fresh), pick(legacy.slice(0, 1))], ["eyJ.service", "eyJ.service", "sb_secret_y", ""]);
  eq("the workflow follows SUPABASE_UPSTREAM_URL when set, with today's project address as the default",
    [/SUPABASE_UPSTREAM_URL:\s*\$\{\{\s*vars\.SUPABASE_UPSTREAM_URL\s*\}\}/.test(wf),
      /BASE="\$\{SUPABASE_UPSTREAM_URL:-https:\/\/\$PROJECT_REF\.supabase\.co\}"/.test(wf),
      /SUPABASE_URL=\$BASE/.test(wf)],
    [true, true, true]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
