// Lark mics, tick the drives, Read, Upload: the whole thing in a real window (owner, 10 Dec 2026: "test before
// asking to merge"). Not part of `npm test`: it needs Electron and a screen (xvfb in the cloud).
//
//   node test/e2e/run.mjs                 pretend transmitters (folders with real WAV headers), a pretend server
//   node test/e2e/run.mjs --real --lesson "Venus|2026-12-10T17:30+07:00|2026-12-10T19:00+07:00" [--lesson ...] [--no-upload]
//                                         THIS computer's real transmitters, read only: nothing is deleted from
//                                         them, nothing leaves the computer (the pretend server takes the bytes
//                                         and throws them away), and the installed HEC Classroom is not touched.
//   --page <folder>    use a page built earlier (index.html, bundle.js, style.css) instead of building it here
//   --build <folder>   only build the page into that folder
//   --electron <exe>   the Electron to run (default: this folder's node_modules)
//   --modules <folder> another checkout's node_modules to build the page with (when this checkout has none of its own)
//   --out <folder>     where the report, the pictures and the test app's log go (default: a temp folder)
//   --hidden           never show the test window (no pictures then): for a run beside a lesson on the school laptop
//   --work <folder>    where the pretend transmitters and the test app's data go (default: the temp folder); they
//                      are deleted at the end
//   --rate <Hz>        the pretend recordings' sample rate (default 48000: files as big as real ones, which take no
//                      room on a Linux disk; on Windows they may, so use 8000 there, the lowest a Lark file may
//                      have: 13 recordings in about 1.4 GB at most)
//
// What runs for real: the app's preload, its drive reading, its Lark handlers and the hand-off of recordings to the
// page (test/e2e/main.cjs uses the same modules as main.cjs); the site's Lark mics card, panel, rules, queue and
// whole-file upload. What is pretend: the server and the file service (test/e2e/page/fake*.ts), and the sign-in.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, "..", "..");
const repo = resolve(appDir, "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const opts = (n) => args.flatMap((a, i) => (a === n ? [args[i + 1]] : []));
const REAL = flag("--real");
const PORT = Number(opt("--port") ?? 47831);
if (opt("--work")) fs.mkdirSync(resolve(opt("--work")), { recursive: true });
const work = fs.mkdtempSync(join(opt("--work") ? resolve(opt("--work")) : tmpdir(), "hec-lark-e2e-"));
const out = resolve(opt("--out") ?? join(work, "out"));
fs.mkdirSync(out, { recursive: true });

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

// ---------------------------------------------------------------- the page
async function buildPage(to) {
  const modules = resolve(opt("--modules") ?? join(repo, "node_modules"));
  const { build } = await import(pathToFileURL(createRequire(join(modules, "x.js")).resolve("esbuild")).href);
  fs.mkdirSync(to, { recursive: true });
  await build({
    entryPoints: [join(here, "page", "entry.tsx")], bundle: true, outfile: join(to, "bundle.js"), format: "iife", platform: "browser", target: "chrome120",
    jsx: "automatic", logLevel: "error", nodePaths: [modules], define: { "import.meta.env": "{}", "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "stand-ins", setup(b) {
      const swap = { "@/integrations/supabase/client": "fakeSupabase.ts", "@/lib/files": "fakeFiles.ts", "@/hooks/useAuth": "fakeAuth.ts", "@/lib/studentChannel": "stubs.ts" };
      b.onResolve({ filter: /^@\// }, (a) => {
        if (swap[a.path]) return { path: join(here, "page", swap[a.path]) };
        const base = join(repo, "src", a.path.slice(2));
        for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return { path: base + ext };
        return null;
      });
    } }],
  });
  // The site's own look, so the pictures show what the teacher sees. Without it the page still works.
  const css = spawnSync(process.execPath, [join(modules, "tailwindcss", "lib", "cli.js"), "-c", join(repo, "tailwind.config.ts"), "-i", join(repo, "src", "index.css"), "-o", join(to, "style.css"), "--minify"], { cwd: repo, encoding: "utf8", env: { ...process.env, NODE_PATH: modules } });
  if (css.status !== 0) { fs.writeFileSync(join(to, "style.css"), "body{font-family:system-ui;margin:16px}"); console.log("  (the site's styles could not be built; the page is plain)"); }
  fs.writeFileSync(join(to, "index.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HEC Classroom test</title><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>`);
}
if (opt("--build")) { await buildPage(resolve(opt("--build"))); console.log(`page built in ${resolve(opt("--build"))}`); process.exit(0); }
const page = opt("--page") ? resolve(opt("--page")) : join(work, "page");
if (!opt("--page")) await buildPage(page);

// ---------------------------------------------------------------- pretend transmitters
const SR = Number(opt("--rate") ?? 48000), MIN = 60_000, MB = 1048576;
const sha = (file, start, len) => { const fd = fs.openSync(file, "r"); const b = Buffer.alloc(len); const n = fs.readSync(fd, b, 0, len, start); fs.closeSync(fd); return createHash("sha256").update(b.subarray(0, n)).digest("hex"); };
/** A Lark recording made from..to: a real 32-bit float WAV header, its length in bytes, a little sound at each end. */
function wav(file, from, to) {
  const dataBytes = Math.round(((to - from) / 1000) * SR) * 4;
  const b = Buffer.alloc(44);
  b.write("RIFF", 0); b.writeUInt32LE(36 + dataBytes, 4); b.write("WAVE", 8);
  b.write("fmt ", 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(32, 34);
  b.write("data", 36); b.writeUInt32LE(dataBytes, 40);
  const fd = fs.openSync(file, "w");
  fs.writeSync(fd, b, 0, 44, 0);
  fs.writeSync(fd, randomBytes(4096), 0, 4096, 44);
  // Windows gives a file all its room at once unless it is marked sparse first (it stays whole where that is refused).
  if (process.platform === "win32") spawnSync("fsutil", ["sparse", "setflag", file], { stdio: "ignore" });
  fs.ftruncateSync(fd, 44 + dataBytes);                    // the rest is silence, and takes no room on disk
  fs.writeSync(fd, randomBytes(4096), 0, 4096, 44 + dataBytes - 4096);
  fs.closeSync(fd);
  fs.utimesSync(file, to / 1000, to / 1000);
  const bytes = 44 + dataBytes;
  return { file, name: file.split(/[\\/]/).pop(), bytes, to, head: sha(file, 0, MB), tail: sha(file, Math.max(0, bytes - MB), MB) };
}
const stamp = (ms) => { const d = new Date(ms + 7 * 3600_000).toISOString(); return `${d.slice(0, 10).replace(/-/g, "")}_${d.slice(11, 16).replace(":", "")}`; };
const tagFile = (dir, id, transmitter) => fs.writeFileSync(join(dir, "HEC-LARK-MIC.json"), JSON.stringify({ kind: "hec-lark-transmitter", v: 1, id, transmitter }));

const now = Math.floor(Date.now() / MIN) * MIN;
const iso = (ms) => new Date(ms).toISOString();
let lessons, drivesDir = null, made = null;
if (REAL) {
  lessons = opts("--lesson").map((l, i) => { const [className, start, end] = l.split("|"); return { id: `lesson-${i + 1}`, className, date: start.slice(0, 10), start: iso(Date.parse(start)), end: iso(Date.parse(end)), status: "complete", here: true }; });
  if (!lessons.length) { console.log('--real needs at least one --lesson "Name|start|end"'); process.exit(1); }
} else {
  const V = { start: now - 300 * MIN, end: now - 210 * MIN }, J = { start: now - 180 * MIN, end: now - 75 * MIN };
  lessons = [
    { id: "venus", className: "Venus", date: iso(V.start + 7 * 3600_000).slice(0, 10), start: iso(V.start), end: iso(V.end), status: "complete", here: true },
    // Jupiter's recording is not saved yet (its last pieces are still being sent): its mics may go up all the same.
    { id: "jupiter", className: "Jupiter", date: iso(J.start + 7 * 3600_000).slice(0, 10), start: iso(J.start), end: iso(J.end), status: "uploading", here: true },
    // Recorded in another room: this laptop must never offer it, whatever is plugged in.
    { id: "other-room", className: "Mars", date: iso(V.start + 7 * 3600_000).slice(0, 10), start: iso(V.start), end: iso(V.end), status: "complete", here: false },
  ];
  drivesDir = join(work, "drives");
  made = { venus: [], jupiter: [], cut: [], empty: null, old: null, bare: null };
  const evening = (dir, tx, code) => {
    fs.mkdirSync(join(dir, "REC"), { recursive: true });
    const f = (from, to, n) => wav(join(dir, "REC", `${stamp(from)}_00${n}${tx}_32Float_${code}.wav`), from, to);
    made.venus.push({ tx, ...f(V.start + 5 * MIN, V.start + 50 * MIN, 6) }, { tx, ...f(V.start + 50 * MIN, V.start + 94 * MIN, 6) });
    made.jupiter.push({ tx, ...f(J.start + 22 * MIN, J.start + 60 * MIN, 7) }, { tx, ...f(J.start + 60 * MIN, J.start + 99 * MIN, 7) });
  };
  const d = (letter) => { const p = join(drivesDir, letter); fs.mkdirSync(p, { recursive: true }); return p; };
  tagFile(d("E"), "tag-1", 1); evening(d("E"), 1, "9KQ2");
  tagFile(d("G"), "tag-2", 2); evening(d("G"), 2, "5VHH");
  // Transmitter 3 as it was on 10 Dec 2026: a file it began and never wrote, and yesterday's recording still on it.
  tagFile(d("F"), "tag-3", 3); evening(d("F"), 3, "5T79");
  made.empty = join(d("F"), "REC", `${stamp(V.start + 6 * MIN)}_0066_32Float_5T79.wav`);
  fs.writeFileSync(made.empty, Buffer.alloc(11));
  made.old = wav(join(d("F"), "REC", `${stamp(now - 29 * 60 * MIN)}_0050_32Float_5T79.wav`), now - 29 * 60 * MIN, now - 28 * 60 * MIN);
  // Transmitter 4: only Jupiter, and left switched on for 40 minutes after class.
  tagFile(d("D"), "tag-4", 4); fs.mkdirSync(join(d("D"), "REC"));
  made.cut.push({ tx: 4, ...wav(join(d("D"), "REC", `${stamp(J.start + 22 * MIN)}_0074_32Float_H3L7.wav`), J.start + 22 * MIN, J.end + 40 * MIN) });
  // A transmitter that was never given a number.
  made.bare = wav(join(d("H"), `${stamp(V.start + 5 * MIN)}_0065_32Float_7XQ1.wav`), V.start + 5 * MIN, V.start + 50 * MIN);
}

// ---------------------------------------------------------------- the runner's little server, and the test app
const userData = join(work, "user-data");
fs.mkdirSync(userData, { recursive: true });
const dirBytes = (p) => { let n = 0; try { for (const e of fs.readdirSync(p, { withFileTypes: true })) n += e.isDirectory() ? dirBytes(join(p, e.name)) : fs.statSync(join(p, e.name)).size; } catch { /* not there */ } return n; };
let config = null, waiting = null, moved = null;
const http = createServer((req, res) => {
  if (process.env.HEC_E2E_DEBUG) console.log(`      ${req.method} ${req.url}`);
  const send = (code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  const u = new URL(req.url, "http://x").pathname;
  if (req.method === "GET") {
    if (u === "/config.json") return send(200, "application/json", JSON.stringify(config));
    const f = { "/": "index.html", "/bundle.js": "bundle.js", "/style.css": "style.css" }[u];
    return f ? send(200, f.endsWith(".js") ? "text/javascript" : f.endsWith(".css") ? "text/css" : "text/html", fs.readFileSync(join(page, f))) : send(404, "text/plain", "no");
  }
  let body = "";
  req.on("data", (c) => { body += c; });
  req.on("end", () => {
    const j = body ? JSON.parse(body) : {};
    if (u === "/log") { console.log(`    ${j.line}`); return send(200, "application/json", "{}"); }
    if (u === "/move-drive") {
      // A transmitter unplugged and plugged back in at another letter while the page reloads.
      // (Windows will not rename a folder while a file in it is being read; then the transmitter stays where it is.)
      if (drivesDir && !moved) {
        try { fs.renameSync(join(drivesDir, "E"), join(drivesDir, "K")); moved = { from: "E", to: "K" }; }
        catch (e) { moved = { from: "E", to: "E", note: `not moved: ${e.code ?? e.message}` }; }
      }
      return send(200, "application/json", JSON.stringify(moved));
    }
    if (u === "/result") { send(200, "application/json", "{}"); waiting?.(j); return; }
    send(404, "text/plain", "no");
  });
});
await new Promise((r) => http.listen(PORT, "127.0.0.1", r));

const electron = opt("--electron") ?? join(appDir, "node_modules", "electron", "dist", process.platform === "win32" ? "electron.exe" : process.platform === "darwin" ? "Electron.app/Contents/MacOS/Electron" : "electron");
async function launch(cfg, timeoutMs) {
  config = cfg;
  const cfgFile = join(work, "e2e-config.json");
  fs.writeFileSync(cfgFile, JSON.stringify({ url: `http://127.0.0.1:${PORT}/`, userData, rootsUnder: drivesDir, screenshotTo: out, show: !flag("--hidden"), readOnly: REAL, debug: !!process.env.HEC_E2E_DEBUG }));
  const headless = process.platform === "linux" && !process.env.DISPLAY;
  const cmd = headless ? "xvfb-run" : electron;
  const argv = [...(headless ? ["-a", electron] : []), ...(process.platform === "linux" ? ["--no-sandbox"] : []), join(here, "main.cjs")];
  const child = spawn(cmd, argv, { env: { ...process.env, HEC_E2E_CONFIG: cfgFile }, stdio: "ignore", detached: process.platform !== "win32" });
  let exited = false;
  const gone = new Promise((r) => child.on("exit", () => { exited = true; r(); }));
  const result = await new Promise((res) => {
    waiting = res;
    setTimeout(() => res({ ok: false, error: `no answer from the page in ${Math.round(timeoutMs / 1000)} s` }), timeoutMs);
    child.on("exit", (code) => setTimeout(() => res({ ok: false, error: `the test app closed (code ${code})` }), 500));
  });
  waiting = null;
  // The page asks the test app to close once it has answered; it is stopped from here only if it does not.
  await Promise.race([gone, new Promise((r) => setTimeout(r, 15_000))]);
  if (!exited) { try { if (process.platform === "win32") child.kill(); else process.kill(-child.pid, "SIGKILL"); } catch { /* gone */ } await Promise.race([gone, new Promise((r) => setTimeout(r, 5000))]); }
  await new Promise((r) => setTimeout(r, 1000));
  return result;
}
const base = { lessons, early: true, expectDrives: REAL ? 1 : 4, seedMegabytes: 90, uploadTimeoutMs: REAL ? 3 * 3600_000 : 100_000 };
const idbDir = join(userData, "IndexedDB");

let report = null;
try {
  if (REAL) {
    console.log("\nTHIS computer's transmitters, read only (nothing is deleted from them, nothing leaves the computer)");
    const r = await launch({ ...base, mode: "run", upload: !flag("--no-upload"), serverChecks: false, reloadMidway: false }, 4 * 3600_000);
    report = r.report ?? null;
    ok("the page finished", r.ok === true, r.error ?? "");
    if (report) {
      eq("nothing was sent before a press", [report.uploadsBeforeAnyPress, report.startedByItself, report.afterReadNothingSent], [0, 0, 0]);
      console.log("\n  plugged in:"); for (const l of report.plugged ?? []) console.log(`    ${l}`);
      console.log("  after Read:"); for (const l of report.before?.lessons ?? []) console.log(`    ${l}`);
      for (const l of report.before?.lines ?? []) console.log(`    ${l}`);
      console.log("  left out:"); for (const l of report.before?.leftOut ?? []) console.log(`    ${l}`);
      console.log(`  button: ${report.before?.button}`);
      if (report.received) {
        console.log("  read off the transmitters in full:");
        for (const g of report.received) console.log(`    ${g.path}: ${Math.round(g.bytes / MB)} MB in ${Math.round(g.ms / 1000)} s`);
        eq("every transmitter sent ended 'on the server', with no tap needed", [report.jobsNeededATap, report.rows.every((x) => x.state === "uploaded")], [false, true]);
        eq("no copy of a recording was kept on this computer", report.copiesAfterUpload.copies, 0);
      }
    }
  } else {
    console.log("\n1. the copies an older upload left on the laptop (the 25 GB on drive C)");
    const s = await launch({ ...base, mode: "seed" }, 45_000);
    if (flag("--only-seed")) { console.log(JSON.stringify(s)); console.log(fs.readFileSync(join(userData, "app.log"), "utf8")); process.exit(0); }
    ok("an upload saved the old way is on the disk", s.ok === true && s.seeded?.copies === 3, JSON.stringify(s));
    const before = dirBytes(idbDir);
    ok(`the browser's storage holds the recordings' bytes (${Math.round(before / MB)} MB for 90 MB of recordings)`, before > 80 * MB);

    // 11 Dec 2026, the real laptop: 7.5 GB of copies NO record pointed to stayed after the first clean-up (the app
    // had been closed in the middle of a save). The same here: bytes in the database's folder that nothing knows of.
    let orphan = null;
    try {
      const blobDir = join(idbDir, fs.readdirSync(idbDir).find((n) => n.endsWith(".indexeddb.blob")));
      const dbDir = fs.readdirSync(blobDir).map((n) => join(blobDir, n)).sort((x, y) => dirBytes(y) - dirBytes(x))[0];
      fs.mkdirSync(join(dbDir, "7f"), { recursive: true });
      orphan = join(dbDir, "7f", "7fff");
      fs.writeFileSync(orphan, randomBytes(40 * MB));
    } catch (e) { console.log(`  (could not plant a left-over copy: ${e.message})`); }
    ok(`a copy no record points to is on the disk too (${Math.round(dirBytes(idbDir) / MB)} MB now)`, !!orphan && fs.existsSync(orphan));

    console.log("\n2. plug in, tick, Read, Upload; a reload and a changed drive letter in the middle; the server checks; the transmitters are cleared");
    const r = await launch({ ...base, mode: "run", upload: true, serverChecks: true, reloadMidway: true }, 20 * 60_000);
    report = r.report ?? null;
    ok("the page went through every step", r.ok === true, `${r.error ?? ""} ${JSON.stringify(r.seen ?? "")}`.slice(0, 5000));
    const R = report ?? {};
    const log = (() => { try { return fs.readFileSync(join(userData, "app.log"), "utf8"); } catch { return ""; } })();
    fs.writeFileSync(join(out, "app.log"), log);

    const after = dirBytes(idbDir);
    eq("at the next start the app freed the old copies itself: none left in what it keeps", R.copiesAtStart?.copies, 0);
    ok("and says how much in its log", /lark: Lark mics: freed 90 MB of old copies/.test(log), (log.match(/freed[^\n]*/) ?? [""])[0]);
    ok(`the room is given back on the disk (${Math.round(before / MB)} MB before, ${Math.round(after / MB)} MB after)`, after < 5 * MB);
    ok("the copy no record pointed to is gone as well, and the app says so", !!orphan && !fs.existsSync(orphan) && /lark: Lark mics: left-over copies no upload pointed to were cleared/.test(log), (log.match(/Lark mics: left-over[^\n]*/) ?? [""])[0]);
    eq("the finished upload's own record is still there", R.copiesAtStart?.jobs, 1);

    eq("plugging in starts nothing: no upload, nothing read, until a press", [R.uploadsBeforeAnyPress, R.startedByItself, R.readShownBeforePress, R.afterReadNothingSent], [0, 0, 0, 0]);
    ok("four numbered transmitters are listed with their drive, and the one without a number asks for it", (R.plugged ?? []).filter((l) => /^Transmitter \d · drive/.test(l)).length === 4 && (R.plugged ?? []).some((l) => /no number yet/.test(l)), JSON.stringify(R.plugged));
    eq("Read: each recording under the lesson it was made in; another room's lesson is never offered",
      R.before?.lessons, ["Jupiter, " + lessons[1].date + ": 1 ready, 2 ready, 3 ready, 4 ready", "Venus, " + lessons[0].date + ": 1 ready, 2 ready, 3 ready"]);
    ok("the empty file and yesterday's recording are left out and said; the transmitter still goes", (R.before?.leftOut ?? []).some((l) => /Transmitter 3: 1 empty file skipped/.test(l)) && (R.before?.leftOut ?? []).some((l) => /Transmitter 3: 1 recording not made during a lesson/.test(l)), JSON.stringify(R.before?.leftOut));
    ok("the transmitter with no number is not read, sent or guessed at", !JSON.stringify([R.before?.lines, R.before?.leftOut, R.received ?? []]).includes(made.bare.name));
    ok("the transmitter left on after class is cut 15 minutes after the lesson, and says so", (R.before?.lines ?? []).some((l) => /^Transmitter 4: 1 recording, 98 min/.test(l)), JSON.stringify(R.before?.lines?.filter((l) => /Transmitter 4/.test(l))));
    eq("one button for everything", R.before?.button?.trim(), "Upload 7 mics for 2 lessons");

    // What reached the server, against what is on the drives.
    // On the server a recording is kept as {lesson}/{transmitter}/{n}-{its name}.
    const got = new Map((R.received ?? []).map((g) => [g.path.split("/").pop().replace(/^\d+-/, ""), g]));
    const whole = [...made.venus, ...made.jupiter];
    eq("every recording made during a lesson went up, and nothing else (not the empty file, yesterday's, or the unnumbered drive's)",
      [...got.keys()].sort(), [...whole, ...made.cut].map((f) => f.name).sort());
    const wrong = whole.filter((f) => { const g = got.get(f.name); return !g || g.bytes !== f.bytes || g.head !== f.head || g.tail !== f.tail; });
    ok("each arrived whole: its size, its first and its last megabyte are the transmitter's own", wrong.length === 0, wrong.map((f) => f.name).join(", "));
    const cutGot = got.get(made.cut[0].name);
    ok(`the cut recording sent only its first part (${Math.round((cutGot?.bytes ?? 0) / MB)} of ${Math.round(made.cut[0].bytes / MB)} MB)`, !!cutGot && cutGot.bytes < made.cut[0].bytes && cutGot.bytes > 0.6 * made.cut[0].bytes);
    eq("each lesson's rows name its own recordings", (R.rows ?? []).map((x) => `${x.lesson} ${x.transmitter} ${x.state} ${x.files.length}`).sort(),
      ["jupiter 1 done 2", "jupiter 2 done 2", "jupiter 3 done 2", "jupiter 4 done 1", "venus 1 done 2", "venus 2 done 2", "venus 3 done 2"].map((x) => x.replace(" done ", " uploaded ")).sort());

    const at1 = R.moved?.to ?? "E";
    if (R.moved?.note) console.log(`  (transmitter 1 could not be moved to another letter on this computer, ${R.moved.note}: the reload is still tested)`);
    ok(`the page was reloaded in the middle${at1 === "K" ? ", with transmitter 1 moved from E to K" : ""}`, R.landedBeforeReload >= 1 && !!R.moved, JSON.stringify([R.landedBeforeReload, R.moved]));
    eq("and the upload carried on by itself: no tap, no files to choose again", R.jobsNeededATap, false);
    ok("the app opened the recordings again for the page after the reload", (log.match(/lark files: \d+ of [^\n]*handed to the page/g) ?? []).length >= 8 && new RegExp(`lark files: \\d+ of [^\\n]*[\\\\/]${at1} handed to the page`).test(log));
    eq("after the upload: everything on the server, nothing left to send, no button", [R.after?.lessons, R.after?.button],
      [["Jupiter, " + lessons[1].date + ": 1 on_server, 2 on_server, 3 on_server, 4 on_server", "Venus, " + lessons[0].date + ": 1 on_server, 2 on_server, 3 on_server"], null]);
    eq("no copy of any recording is kept on the laptop by the new upload", [R.copiesAfterUpload?.copies, R.copiesAfterUpload?.bytes], [0, 0]);
    eq("each lesson's report was told to wait for its mics, and none was released by the laptop", [[...new Set(R.holds ?? [])].sort(), R.releasedByItself], [["jupiter", "venus"], 0]);

    eq("the server adds Venus's mics at once, and Jupiter's only when its recording is saved", [R.checkedWhileRecordingUnsaved, R.checkedOnceSaved], [3, 4]);
    eq("then each lesson says its mics are added and checked, with nothing left to send and no button", [R.checked?.lessons, R.checked?.nothingLeft, R.checked?.button],
      [["Jupiter, " + lessons[1].date + ": server added 1,2,3,4", "Venus, " + lessons[0].date + ": server added 1,2,3"], 1, null]);
    ok("the emptied transmitters stay listed as having no recordings; the one with left-out files stays tickable", (R.checked?.emptied ?? []).length === 3 && (R.checked?.emptied ?? []).every((l) => /no recordings on it/.test(l)) && (R.checked?.drives ?? []).length === 1 && /^Transmitter 3/.test(R.checked.drives[0]), JSON.stringify([R.checked?.emptied, R.checked?.drives]));
    ok("and the page says what it deleted from each transmitter", (R.checked?.said ?? []).length === 4 && (R.checked?.said ?? []).every((l) => /recordings? the server has checked \(\d+ MB\) deleted from it/.test(l)), JSON.stringify(R.checked?.said));
    const left = (letter) => { try { return fs.readdirSync(join(drivesDir, letter, "REC")).sort(); } catch { try { return fs.readdirSync(join(drivesDir, letter)).filter((n) => /wav$/i.test(n)).sort(); } catch { return ["(no such drive)"]; } } };
    eq("the checked recordings are gone from the transmitters", [left(at1), left("G"), left("D")], [[], [], []]);
    eq("what was never sent is still there: the empty file and yesterday's recording", left("F"), [made.empty, made.old.file].map((p) => p.split(/[\\/]/).pop()).sort());
    eq("the unnumbered drive was not touched", left("H"), [made.bare.name]);
    eq("every transmitter keeps its number file", [at1, "G", "F", "D"].map((l) => fs.existsSync(join(drivesDir, l, "HEC-LARK-MIC.json"))), [true, true, true, true]);
    ok("the window was never brought to the front by the page", !/asked for the window to come to the front/.test(log));
  }
} finally {
  http.close();
  if (report) fs.writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 2));
  try { fs.copyFileSync(join(userData, "app.log"), join(out, "app.log")); } catch { /* none */ }
  // The pretend transmitters and the test app's data are this run's own: they go. (The pictures and the report stay.)
  if (!out.startsWith(work)) { try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch { console.log(`  (could not delete ${work}; it is safe to delete by hand)`); } }
}
console.log(`\nreport, pictures and the test app's log: ${out}`);
console.log(`\nlark e2e: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
