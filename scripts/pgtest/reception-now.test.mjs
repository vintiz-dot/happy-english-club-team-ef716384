// Reception TV, "Now on the TV" (owner, 3 Dec 2026: "the admin doesn't know
// what the screen is showing ... sync them"), and the clip check that keeps a
// fragmented MP4 from reaching the TV (it showed black). Runs
// src/lib/receptionNow.ts and isFragmentedMp4 from src/lib/video/shrinkForTv.ts.
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "reception-now-"));
async function load(rel, name) {
  const src = readFileSync(resolve(here, "..", "..", rel), "utf8");
  const out = join(dir, name);
  writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
}
const { describeTvNow, shortDuration, STALE_AFTER_SECONDS, announceTvNow } = await load("src/lib/receptionNow.ts", "now.mjs");
const { isFragmentedMp4, TV_MAX_BITS_PER_SECOND } = await load("src/lib/video/shrinkForTv.ts", "shrink.mjs");

let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};

const T0 = Date.parse("2026-12-03T10:40:00Z");
const report = {
  k: "h:clip-1", i: 4, n: 6, t: ["Class highlights · Stars", "Khoảnh khắc lớp Stars"], kind: "highlight", video: "playing",
  started: "2026-12-03T10:39:48Z", build: "2026-12-03T10:00Z",
  focus: [{ c: "Stars", m: "leave" }, { c: "Venus", m: "arrive" }],
  list: [["Great work, Stars#1", "Great work, Stars"], ["x#1", "Class Stars · Stars"], ["x#2", "Proud of today?"], ["x#3", "Bring a friend"], ["h:clip-1", "Class highlights · Stars"], ["x#4", "Why families choose HEC"]],
};

console.log("what the TV reported");
eq("no row read yet / no columns: not set up", describeTvNow({ display_token: "x" }, T0), { state: "unavailable" });
eq("columns there, nothing reported", describeTvNow({ tv_now: null, tv_now_at: null, last_seen_at: "2026-12-03T10:00:00Z" }, T0),
  { state: "none", lastSeenMs: Date.parse("2026-12-03T10:00:00Z") });
const live = describeTvNow({ tv_now: report, tv_now_at: "2026-12-03T10:39:55Z" }, T0);
eq("live", live.state, "live");
eq("title, Vietnamese and English", [live.titleVi, live.titleEn], ["Khoảnh khắc lớp Stars", "Class highlights · Stars"]);
eq("position counts from 1", live.position, "Scene 5 of 6");
eq("on for: since the scene began", live.onForSeconds, 12);
eq("class time: pick-up first, as the TV sent it", live.focus, "Pick-up: Stars · Drop-off: Venus");
eq("video playing", live.video, { tone: "ok", words: "Video playing" });
eq("up next wraps round the playlist", live.upNext, ["Why families choose HEC", "Great work, Stars", "Class Stars · Stars"]);
eq("build shown", live.build, "2026-12-03T10:00Z");
const failed = describeTvNow({ tv_now: { ...report, video: "failed" }, tv_now_at: "2026-12-03T10:39:55Z" }, T0);
eq("a clip the TV could not play says so", failed.video.tone, "bad");
const stale = describeTvNow({ tv_now: report, tv_now_at: new Date(T0 - (STALE_AFTER_SECONDS + 1) * 1000).toISOString() }, T0);
eq("an old report: stale", stale.state, "stale");
const plain = describeTvNow({ tv_now: { k: "Welcome#1", t: ["Welcome", "Chào mừng"], video: null, list: [] }, tv_now_at: "2026-12-03T10:39:59Z" }, T0);
eq("a scene without position, focus or video", [plain.position, plain.focus, plain.video, plain.upNext], [null, null, null, []]);
eq("durations", [shortDuration(45), shortDuration(180), shortDuration(7500)], ["45 s", "3 min", "2 h 5 min"]);

console.log("fragmented MP4 check (the TV cannot play one)");
const box = (type, ...parts) => {
  const body = Buffer.concat(parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p))));
  const h = Buffer.alloc(8); h.writeUInt32BE(8 + body.length); h.write(type, 4, "ascii");
  return Buffer.concat([h, body]);
};
const ftyp = box("ftyp", "isom\0\0\0\0isomiso2");
const plainMp4 = new Blob([ftyp, box("moov", box("mvhd", Buffer.alloc(100)), box("trak", Buffer.alloc(40))), box("mdat", Buffer.alloc(500))]);
const fragMp4 = new Blob([ftyp, box("moov", box("mvhd", Buffer.alloc(100)), box("mvex", box("trex", Buffer.alloc(24)))), box("moof", Buffer.alloc(30)), box("mdat", Buffer.alloc(200))]);
const moofOnly = new Blob([ftyp, box("moov", box("mvhd", Buffer.alloc(100))), box("moof", Buffer.alloc(30)), box("mdat", Buffer.alloc(200))]);
// "mvex" bytes inside sample data must not count
const mvexInData = new Blob([ftyp, box("moov", box("mvhd", Buffer.from("....mvex....".repeat(9)))), box("mdat", Buffer.from("mvexmoof".repeat(20)))]);
eq("a normal MP4", await isFragmentedMp4(plainMp4), false);
eq("moov with mvex + moof", await isFragmentedMp4(fragMp4), true);
eq("a moof box", await isFragmentedMp4(moofOnly), true);
eq("the letters mvex inside data", await isFragmentedMp4(mvexInData), false);
eq("an empty file", await isFragmentedMp4(new Blob([])), false);
eq("bitrate ceiling is 8 Mbit/s", TV_MAX_BITS_PER_SECOND, 8_000_000);

// C11 lead (R14-ADMIN R1, R2): one sentence per change of state, never a counter; a failed read is the admin's own.
{
  const row = { tv_now: report, tv_now_at: "2026-12-03T10:39:55Z" };
  const a1 = announceTvNow(describeTvNow(row, T0));
  const a2 = announceTvNow(describeTvNow(row, T0 + 1_000));
  eq("R1: a live report is announced as such", a1, "The TV is reporting.");
  eq("R1: two reads a second apart in one scene announce the same sentence", a1, a2);
  eq("R1: ...and it holds no number", /\d/.test(a1), false);
  eq("R1: a video the TV could not play is announced once", announceTvNow(describeTvNow({ tv_now: { ...report, video: "failed" }, tv_now_at: "2026-12-03T10:39:55Z" }, T0)), "A video did not play on the TV, so it moved on.");
  eq("R1: a stale report is announced once, without minutes", announceTvNow(describeTvNow(row, T0 + (STALE_AFTER_SECONDS + 600) * 1000)), "The TV has stopped reporting.");
  eq("R1: ...the same sentence a minute later", announceTvNow(describeTvNow(row, T0 + (STALE_AFTER_SECONDS + 660) * 1000)), "The TV has stopped reporting.");
  const unread = describeTvNow(row, T0 + 3_600_000, { failed: true, lastReadMs: T0 });
  eq("R2: a failed read is 'unread', never stale", unread.state, "unread");
  eq("R2: ...and keeps when the last report was read", unread.lastReadMs, T0);
  eq("R2: ...announced as the admin's own read", announceTvNow(unread), "Could not read the TV's report.");
  const card = readFileSync(resolve(here, "..", "..", "src/components/admin/reception/NowOnTv.tsx"), "utf8");
  eq("R1: the card is not a live region", /aria-live/.test(card), false);
  eq("R1: one status sentence, from announceTvNow", /role="status"[^>]*>\{said\}/.test(card) && /announceTvNow\(v\)/.test(card), true);
  eq("R2: English first, the Vietnamese beneath", /\{v\.titleEn \|\| v\.titleVi\}/.test(card), true);
  eq("R2: the build time on Hanoi's clock", /dateTimeText\(v\.build\)/.test(card) && !/replace\("Z"/.test(card), true);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
