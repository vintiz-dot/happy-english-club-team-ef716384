// Reception TV, 10 Dec 2026 (owner): "if a video doesn't play, then clean up the audio, find a nice thumbnail from
// the video, hold it still and use nice audio animation and subtitles to display what the speaker is talking. Then
// also play the audio." The lesson monitor server makes each approved clip's backup (highlight_backup.py, tested
// with pytest there); reception-feed signs it (_lib/reception-highlight-backup.ts); the TV switches to it
// (app.js videoScene, backup.js). The real path (a clip that fails, then its backup) was run in a browser.
import * as acorn from "acorn";
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(resolve(repo, p), "utf8");
let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  console.log(`  ${g === w ? "PASS" : "FAIL"}  ${n}${g === w ? "" : ` :: got ${g}, want ${w}`}`);
  g === w ? pass++ : fail++;
};
const tmp = mkdtempSync(join(tmpdir(), "reception-backup-"));
const load = async (p, name) => {
  const out = join(tmp, name);
  writeFileSync(out, (await transform(read(p), { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
};

// ---------------------------------------------------------------- the feed
const { backupPaths, tvBackup } = await load("supabase/functions/_lib/reception-highlight-backup.ts", "b.mjs");
const ready = { backup_state: "ready", backup: { v: 1, poster: "c/backup/h/v1-poster.jpg", audio: "c/backup/h/v1-audio.m4a",
  bg: "data:image/jpeg;base64,AAAA", level: "0123456789", portrait: true, secs: 12.5,
  lines: [{ s: 0.2, e: 1.5, t: "Hello Lan", w: [[0.2, 0.6, "Hello"], [0.7, 1.5, "Lan"]] }, { s: "bad" }] } };
const urls = new Map([["c/backup/h/v1-poster.jpg", "https://x/p"], ["c/backup/h/v1-audio.m4a", "https://x/a"]]);
eq("a ready backup's still and sound are signed with the clip", backupPaths(ready), ["c/backup/h/v1-poster.jpg", "c/backup/h/v1-audio.m4a"]);
eq("nothing is signed for a backup not made, or failed", [backupPaths({ backup_state: null }), backupPaths({ backup_state: "failed", backup: ready.backup })], [[], []]);
const tv = tvBackup(ready, urls);
eq("the TV gets links, backdrop, loudness, shape and the well-formed subtitle lines only",
  tv && [tv.audio_url, tv.poster_url, tv.bg, tv.level, tv.portrait, tv.secs, tv.lines.length, tv.lines[0].w.length], ["https://x/a", "https://x/p", "data:image/jpeg;base64,AAAA", "0123456789", true, 12.5, 1, 2]);
eq("no sound link: no backup (a still alone is not a scene)", tvBackup(ready, new Map([["c/backup/h/v1-poster.jpg", "https://x/p"]])), null);
eq("a backdrop that is not a JPEG data URL, or a level that is not digits, is dropped",
  (({ bg, level }) => [bg, level])(tvBackup({ backup_state: "ready", backup: { ...ready.backup, bg: "javascript:alert(1)", level: "9<x" } }, urls)), [null, ""]);
const feed = read("supabase/functions/reception-feed/index.ts");
eq("reception-feed signs the backup files and hands each clip its backup",
  /\.\.\.backupPaths\(h\)/.test(feed) && /backup: tvBackup\(h, urlOf\)/.test(feed), true);
eq("the TV's report may carry the clip's clock/frames (clip)", /clip: s\(r\.clip, 40\)/.test(feed), true);

// ---------------------------------------------------------------- backup.js: rules
const backupJs = read("public/reception-tv/backup.js");
const appJs = read("public/reception-tv/app.js");
const css = read("public/reception-tv/styles.css");
let es5 = true;
try { acorn.parse(backupJs, { ecmaVersion: 5 }); acorn.parse(appJs, { ecmaVersion: 5 }); } catch (e) { es5 = e.message; }
eq("backup.js and app.js parse as ES5 (Chromium 38)", es5, true);
const code = backupJs.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
eq("backup.js never makes an <audio> element (one media element on this TV)", /createElement\(\s*["']audio["']/.test(code) || /<audio\b/.test(code), false);
eq("backup.js makes exactly one <video>, the sound's", (code.match(/createElement\(\s*["']video["']/g) || []).length, 1);
eq("backup.js never touches #keepawake", /keepawake/.test(code), false);
const html = read("public/reception-tv/index.html");
const at = (s) => html.indexOf(s);
eq("index.html loads backup.js before app.js", at('src="backup.js"') > 0 && at('src="backup.js"') < at('src="app.js"'), true);
eq("styles: no CSS variables or grid (Chromium 38)", /var\(--|display:\s*grid/.test(css), false);

// ---------------------------------------------------------------- app.js: when the backup takes over
const vs = appJs.slice(appJs.indexOf("function videoScene("), appJs.indexOf("function root_BACKUP()"));
eq("highlights hand their backup and id to the video scene", /clip: h\.id,\s*\n\s*backup: h\.backup && h\.backup\.audio_url/.test(appJs), true);
eq("the picture is checked by decoded frames, trusted only once the TV has counted some",
  /webkitDecodedFrameCount/.test(vs) && /framesSeen && t > lastT \+ 0\.3 && f === frames/.test(vs), true);
eq("an error, no start in 8 s, a stopped clock or a frozen picture go to the backup",
  ["fail(\"error\")", "fail(\"no-start\")", "fail(\"stalled\")", "fail(\"frozen\")"].every((s) => vs.includes(s)) && /v\.backup \? 8000 : 15000/.test(vs), true);
const failFn = vs.slice(vs.indexOf("var fail = function"), vs.indexOf("if (v.backup && root_BACKUP().isBad"));
eq("the clip's video is emptied and removed BEFORE the backup's sound starts",
  failFn.indexOf('removeAttribute("src")') > 0 && failFn.indexOf("removeChild(vid)") > failFn.indexOf('removeAttribute("src")')
  && failFn.indexOf("root_BACKUP().start(") > failFn.indexOf("removeChild(vid)") && /setTimeout\(function \(\) \{\s*if \(finished\) return;\s*back = root_BACKUP\(\)\.start/.test(failFn), true);
eq("a clip that failed before goes straight to its backup", /if \(v\.backup && root_BACKUP\(\)\.isBad\(v\.clip\)\) \{ fail\("known"\); return; \}/.test(vs), true);
eq("without a backup a failing clip still moves on as before", /if \(!v\.backup\) \{ end\(why\); return; \}/.test(failFn), true);
eq("a clip whose picture stops part-way plays to there, then its backup from that second, and is not marked bad",
  /t >= v\.backup\.picture_end - 0\.3\) \{ goodT = v\.backup\.picture_end; fail\("picture-end"\)/.test(vs) && /if \(why !== "picture-end"\) root_BACKUP\(\)\.markBad/.test(failFn)
  && /why === "picture-end" \? goodT/.test(failFn), true);
eq("one report 5 s into a clip shows its frame count once", /if \(!midSaid && t >= 5\) \{ midSaid = true; report\("playing"\); \}/.test(vs), true);
eq("the feed passes picture_end", tvBackup({ backup_state: "ready", backup: { ...ready.backup, picture_end: 17.2 } }, urls).picture_end, 17.2);
eq("leaving the scene stops the backup", /if \(back\) \{ back\.stop\(\); back = null; \}/.test(vs), true);

// ---------------------------------------------------------------- backup.js: logic, in a sandbox
const store = {};
const sandbox = { localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, Date, Math, JSON, String };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(backupJs.replace("})(this);", "})(window);"), sandbox);
const B = sandbox.HEC_BACKUP;
eq("a clip is not known bad until it fails", B.isBad("h1"), false);
B.markBad("h1");
eq("a clip that failed is remembered", B.isBad("h1"), true);
store["hec-bad-clips-v1"] = JSON.stringify({ h1: Date.now() - 1000 });
eq("... for 3 days, not for ever", B.isBad("h1"), false);
const lines = [{ s: 1, e: 2, t: "a" }, { s: 2.3, e: 4, t: "b" }, { s: 9, e: 10, t: "c" }];
eq("subtitles: the line being said, a moment early and a moment after, none in a long pause",
  [0.5, 0.9, 1.5, 2.1, 2.2, 3, 4.5, 5, 8.9].map((t) => B.lineAt(lines, t)), [-1, 0, 0, 0, 1, 1, 1, -1, 2]);
const h = B.html({ poster_url: "https://x/p?a=1&b='2'", bg: "data:image/jpeg;base64,AA", portrait: true }, { title_vi: "<b>Lớp</b>" });
eq("the backup's HTML: picture in single-quoted url(), no quote can break out, titles escaped",
  [/url\('https:\/\/x\/p\?a=1&b=2'\)/.test(h), h.includes("<b>"), h.includes("hlback portrait")], [true, false, true]);

// ---------------------------------------------------------------- Admin "Now on the TV"
const nowTs = read("src/lib/receptionNow.ts");
eq("Admin's Now on the TV has words for each backup state",
  ["backup:playing", "backup:picture-end", "backup:error", "backup:no-start", "backup:stalled", "backup:frozen", "backup:known", "backup:failed"].every((k) => nowTs.includes(`"${k}"`)), true);

// ---------------------------------------------------------------- the database
const mig = read("supabase/migrations/20261210050000_class_highlight_backup.sql");
eq("the bucket takes the still and the sound", /allowed_mime_types = ARRAY\[[^\]]*'image\/jpeg', 'audio\/mp4'\]/.test(mig), true);
eq("subtitles only with the lesson monitor's own consent rule", /lesson_monitor__children_without_consent\(h\.class_id, v_day\)/.test(mig) && /lesson_monitor__class_on/.test(mig), true);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
