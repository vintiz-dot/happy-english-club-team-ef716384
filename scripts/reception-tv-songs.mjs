// Reception TV: the TV's own copy of each background song (10 Dec 2026, "closing this app to free up memory").
//
// The TV unpacks a whole song into memory before it plays it: a 4-minute song at 44.1 kHz stereo needs about 190 MB
// for a moment (decoded at its own rate, converted, copied, mixed to one channel). On 10 Dec webOS closed the display
// three times in 30 s while new pages started. The TV plays every song at 24 kHz on one channel anyway (music.js,
// since PR 93), so a copy made at that rate sounds the same there and needs about 46 MB to unpack.
//
// For every song in reception-video/music/ this makes music-tv/<name without extension>.<its size>.m4a (AAC,
// 24 kHz, one channel, 64 kbit/s) when it is missing, and deletes copies whose song is gone or was replaced (the
// size in the name no longer matches). The songs themselves are never changed. reception-music lists the copies
// (tv_url, tv_bytes), the PC helper bundles them into the TV app (scripts/reception-tv-music.mjs) and music.js
// streams them for a song not bundled yet.
//
// Run: SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/reception-tv-songs.mjs
//   --plan   only say what it would do (one JSON line: {"make":n,"remove":n,"keep":n}), nothing changes
// .github/workflows/reception-tv-songs.yml runs it on main. Needs ffmpeg and ffprobe for anything to make.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const BUCKET = "reception-video";
export const MUSIC_FOLDER = "music";
export const TV_FOLDER = "music-tv";
export const TV_RATE = 24000;
export const TV_BITRATE = "64k";
const AUDIO_EXT = /\.(m4a|mp4|mp3|aac)$/i;

/** The copy's name: the song's name without its extension, its size, ".m4a". Same rule as tvCopyName in supabase/functions/_lib/reception-music.ts. */
export function tvCopyName(name, bytes) {
  if (!name || !AUDIO_EXT.test(name) || typeof bytes !== "number" || !Number.isInteger(bytes) || bytes <= 0) return null;
  return `${name.replace(AUDIO_EXT, "")}.${bytes}.m4a`;
}

/**
 * What to do. songs: the files in music/ ({ name, bytes }); copies: the file names in music-tv/.
 * { make: [{ name, bytes, copy }], remove: [copy name], keep: n }. A file that is not a song (a folder placeholder,
 * a picture) is left alone in both folders.
 */
export function planCopies(songs, copies) {
  const have = new Set(copies);
  const wanted = new Set();
  const make = [];
  let keep = 0;
  for (const s of songs) {
    const copy = tvCopyName(s.name, s.bytes);
    if (!copy) continue;
    wanted.add(copy);
    if (have.has(copy)) keep++;
    else make.push({ name: s.name, bytes: s.bytes, copy });
  }
  const remove = copies.filter((c) => AUDIO_EXT.test(c) && !c.startsWith(".") && !wanted.has(c));
  return { make, remove, keep };
}

/** ffmpeg: the song at 24 kHz, one channel, AAC in an .m4a whose index comes first; then ffprobe checks it. */
export function transcode(input, output, { ffmpeg = "ffmpeg", ffprobe = "ffprobe" } = {}) {
  const run = spawnSync(ffmpeg, ["-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", input, "-vn", "-map_metadata", "-1",
    "-ac", "1", "-ar", String(TV_RATE), "-c:a", "aac", "-b:a", TV_BITRATE, "-movflags", "+faststart", output], { encoding: "utf8", timeout: 300000 });
  if (run.error) throw new Error(`ffmpeg did not run: ${run.error.message}`);
  if (run.status !== 0) throw new Error(`ffmpeg: ${String(run.stderr || "").trim().split("\n").pop()}`);
  const probe = (f) => {
    const p = spawnSync(ffprobe, ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name,sample_rate,channels:format=duration",
      "-of", "json", f], { encoding: "utf8", timeout: 60000 });
    if (p.status !== 0) throw new Error(`ffprobe: ${String(p.stderr || "").trim().split("\n").pop()}`);
    const j = JSON.parse(p.stdout);
    const s = (j.streams || [])[0] || {};
    return { codec: s.codec_name, rate: +s.sample_rate, channels: +s.channels, seconds: +((j.format || {}).duration || 0) };
  };
  const a = probe(input), b = probe(output);
  if (b.codec !== "aac" || b.rate !== TV_RATE || b.channels !== 1) throw new Error(`copy is ${b.codec} ${b.rate} Hz, ${b.channels} channel(s)`);
  if (!(a.seconds > 0) || Math.abs(b.seconds - a.seconds) > 1.5) throw new Error(`copy lasts ${b.seconds.toFixed(1)} s, the song ${a.seconds.toFixed(1)} s`);
  return { seconds: b.seconds };
}

const enc = (path) => path.split("/").map(encodeURIComponent).join("/");

/**
 * The Storage API with the service key. fetchImpl: for tests. The project's service_role key is a JWT and goes on
 * both headers; a new secret key (sb_secret_...) is not a JWT, and Supabase says to send it on apikey only.
 */
export function storage(base, key, fetchImpl = fetch) {
  const h = String(key).startsWith("sb_") ? { apikey: key } : { Authorization: `Bearer ${key}`, apikey: key };
  const ok = async (r, what) => {
    if (!r.ok) throw new Error(`${what}: HTTP ${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`);
    return r;
  };
  return {
    async list(folder) {
      const r = await ok(await fetchImpl(`${base}/storage/v1/object/list/${BUCKET}`, {
        method: "POST", headers: { ...h, "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: folder, limit: 1000, offset: 0, sortBy: { column: "name", order: "asc" } }),
      }), `list ${folder}`);
      // folders come back with id null
      return (await r.json()).filter((f) => f && f.id && f.name).map((f) => ({ name: f.name, bytes: f.metadata?.size ?? null }));
    },
    async download(path) {
      const r = await ok(await fetchImpl(`${base}/storage/v1/object/${BUCKET}/${enc(path)}`, { headers: h }), `download ${path}`);
      return Buffer.from(await r.arrayBuffer());
    },
    async upload(path, data) {
      await ok(await fetchImpl(`${base}/storage/v1/object/${BUCKET}/${enc(path)}`, {
        method: "POST", headers: { ...h, "Content-Type": "audio/mp4", "x-upsert": "true", "cache-control": "max-age=31536000" }, body: data,
      }), `upload ${path}`);
    },
    async remove(paths) {
      if (!paths.length) return;
      await ok(await fetchImpl(`${base}/storage/v1/object/${BUCKET}`, {
        method: "DELETE", headers: { ...h, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: paths }),
      }), "remove");
    },
  };
}

/**
 * Bring music-tv/ in line with music/. { songs, made, kept, removed, failed: ["<title>: why"] }; one song that fails
 * never stops the others (it plays from its own file, as before).
 */
export async function makeCopies({ api, convert = transcode, log = () => {}, planOnly = false }) {
  const songs = await api.list(MUSIC_FOLDER);
  const copies = (await api.list(TV_FOLDER)).map((c) => c.name);
  const plan = planCopies(songs, copies);
  if (planOnly) return { plan };
  const out = { songs: plan.make.length + plan.keep, made: 0, kept: plan.keep, removed: 0, failed: [] };
  const work = mkdtempSync(join(tmpdir(), "hec-tv-songs-"));
  try {
    for (const m of plan.make) {
      const title = m.name.replace(AUDIO_EXT, "").split(" -- ")[0];
      try {
        const data = await api.download(`${MUSIC_FOLDER}/${m.name}`);
        if (data.length !== m.bytes) throw new Error(`got ${data.length} bytes, expected ${m.bytes}`);
        const src = join(work, "song" + (m.name.match(AUDIO_EXT) || [".m4a"])[0].toLowerCase());
        const dst = join(work, "copy.m4a");
        writeFileSync(src, data);
        const r = convert(src, dst);
        const copy = readFileSync(dst);
        await api.upload(`${TV_FOLDER}/${m.copy}`, copy);
        out.made++;
        log(`made ${m.copy} (${(copy.length / 1048576).toFixed(1)} MB from ${(m.bytes / 1048576).toFixed(1)} MB${r && r.seconds ? `, ${Math.round(r.seconds)} s` : ""})`);
      } catch (e) {
        out.failed.push(`${title}: ${String(e.message).split("\n")[0]}`);
      } finally {
        rmSync(join(work, "copy.m4a"), { force: true });
      }
    }
    if (plan.remove.length) {
      try {
        await api.remove(plan.remove.map((c) => `${TV_FOLDER}/${c}`));
        out.removed = plan.remove.length;
      } catch (e) {
        out.failed.push(`old copies: ${String(e.message).split("\n")[0]}`);
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return out;
}

/** One line for the log. */
export function describeCopies(r) {
  return `TV song copies: ${r.songs} songs, ${r.made} made, ${r.kept} already there, ${r.removed} old removed` +
    (r.failed.length ? `; ${r.failed.length} failed (first: ${r.failed[0]})` : "");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!/^https:\/\//.test(base) || !key) {
    console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(2);
  }
  const api = storage(base, key);
  if (process.argv.includes("--plan")) {
    const { plan } = await makeCopies({ api, planOnly: true });
    console.log(JSON.stringify({ make: plan.make.length, remove: plan.remove.length, keep: plan.keep }));
  } else {
    const r = await makeCopies({ api, log: (s) => console.log(s) });
    console.log(describeCopies(r));
    if (r.failed.length) process.exit(1);
  }
}
