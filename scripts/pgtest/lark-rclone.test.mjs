// rclone in the HEC Classroom app sends the Lark transmitters' files (owner, 7 Dec 2026: "Use rclone inside the app").
// The page side (src/lib/larkImports/rclone.ts) inside the REAL runLarkRaw, with a stand-in app bridge:
//   - each file gets its own keys and goes through rclone; the panel's part count follows rclone's bytes;
//   - a file already up is skipped; a Worker not set up (501) or a file on no plugged-in transmitter (the
//     students' mic kept in the browser) goes the page's own way; Pause stops rclone; an rclone failure sends that file the page's own way.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { makeRcloneUploader, rcloneConcurrency } from "../../src/lib/larkImports/rclone.ts";
import { runLarkRaw, FairGate, LARK_RAW_PART_BYTES } from "../../src/lib/recorder/larkRaw.ts";
import { makeUploadMeter, lastPartText } from "../../src/lib/uploadMeter.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const P = LARK_RAW_PART_BYTES;
const KEYS = { endpoint: "https://acct.r2.cloudflarestorage.com", bucket: "hec-files", key: "k", accessKeyId: "a", secretAccessKey: "s", sessionToken: "t" };
const blob = (size) => ({ size });

function bridge({ result = () => ({ ok: true }), hang = false } = {}) {
  const subs = new Set();
  const calls = [], stops = [];
  return {
    calls, stops,
    onProgress(cb) { subs.add(cb); return () => subs.delete(cb); },
    stop(id) { stops.push(id); this._release?.({ ok: false, error: "paused" }); },
    async upload(req) {
      calls.push(req);
      for (const cb of subs) cb({ id: req.id, bytes: Math.floor(req.bytes / 2), total: req.bytes, speed: 1 });
      if (hang) return new Promise((r) => { this._release = r; });
      return result(req);
    },
  };
}

function uploader(b, { keys, fallbacks }) {
  return makeRcloneUploader({
    bridge: b, partBytes: P, pollMs: 5,
    keys: keys ?? (async () => KEYS),
    fallback: async (path, file, o) => { fallbacks.push(path); o.onPart?.(1, 1); },
  });
}

console.log("=== each transmitter file through rclone, inside runLarkRaw ===");
{
  const b = bridge();
  const fallbacks = [], keyCalls = [];
  const up = uploader(b, { fallbacks, keys: async (path, bytes) => { keyCalls.push([path, bytes]); return KEYS; } });
  const local = new Map([
    ["rec/1/1-A.wav", { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: P * 3 }],
    ["rec/2/1-B.wav", { relativePath: "LARK2/REC/B.wav", transmitter: 2, bytes: P + 5 }],
  ]);
  const jobs = [
    { transmitter: 1, layout: { durationMs: 60000 }, files: [{ key: "a", path: "rec/1/1-A.wav", blob: blob(P * 3) }] },
    { transmitter: 2, layout: { durationMs: 60000 }, files: [{ key: "b", path: "rec/2/1-B.wav", blob: blob(P + 5) }] },
  ];
  const seen = [];
  const out = await runLarkRaw(jobs, {
    begin: async (tx) => ({ id: `row${tx}`, state: "uploading" }),
    uploadParts: (path, file, po) => up(path, file, po, local.get(path) ?? null),
    uploaded: async (id) => ({ id, state: "uploaded" }),
  }, { shouldStop: () => false, onState: (tx, s) => seen.push([tx, s.kind, s.done]), saved: () => null, save: () => {}, gate: new FairGate(12), pausedByTeacher: "Paused" });
  eq("both transmitters done", [out[1].kind, out[2].kind], ["done", "done"]);
  eq("keys asked for each file at its size", keyCalls, [["rec/1/1-A.wav", P * 3], ["rec/2/1-B.wav", P + 5]]);
  eq("rclone given where the file lies on its transmitter", b.calls.map((c) => [c.id, c.relativePath, c.transmitter, c.keys.key]), [["rec/1/1-A.wav", "LARK1/REC/A.wav", 1, "k"], ["rec/2/1-B.wav", "LARK2/REC/B.wav", 2, "k"]]);
  ok("the part count moved with rclone's bytes before the end", seen.some(([tx, k, d]) => tx === 1 && k === "working" && d === 1));
  eq("nothing went the page's own way", fallbacks, []);
}

console.log("=== when it goes the page's own way ===");
{
  const fallbacks = [];
  const local = { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: 10 };
  await uploader(null, { fallbacks })("p0", blob(10), {}, local);
  eq("an app from before this: the page's upload", fallbacks, ["p0"]);

  const b = bridge();
  let keyCalls = 0;
  const up = uploader(b, { fallbacks, keys: async () => { keyCalls++; throw new Error("Direct upload not set up"); } });
  await up("p1", blob(10), {}, local);
  await up("p2", blob(10), {}, local);
  eq("Worker not set up: the page's upload, asked only once", [fallbacks.slice(1), keyCalls, b.calls.length], [["p1", "p2"], 1, 0]);

  fallbacks.length = 0;
  await uploader(b, { fallbacks })("p3", blob(10), {}, null);
  eq("a file kept in the browser (students' mic): the page's upload", fallbacks, ["p3"]);

  fallbacks.length = 0;
  const gone = bridge({ result: () => ({ ok: false, error: "The transmitter with that file is not plugged in" }) });
  await uploader(gone, { fallbacks })("p4", blob(10), {}, local);
  eq("not on a plugged-in transmitter: the page's upload", fallbacks, ["p4"]);

  fallbacks.length = 0;
  const parts = [];
  await uploader(bridge(), { fallbacks, keys: async () => ({ there: true, size: 10 }) })("p5", blob(10), { onPart: (n, of) => parts.push([n, of]) }, local);
  eq("already up: counted whole, rclone not run", [parts, fallbacks], [[[1, 1]], []]);
}

console.log("=== Pause and errors ===");
{
  const fallbacks = [];
  const local = { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: P * 2 };
  const b = bridge({ hang: true });
  let stop = false;
  const p = uploader(b, { fallbacks })("p6", blob(P * 2), { shouldStop: () => stop }, local);
  await new Promise((r) => setTimeout(r, 15));
  stop = true;
  let err = null;
  try { await p; } catch (e) { err = e.message; }
  eq("Pause stops rclone and says paused (no onPart given: progress still ends)", [b.stops, err], [["p6"], "paused"]);

  const bad = bridge({ result: () => ({ ok: false, error: "Failed to copy: AccessDenied" }) });
  err = null;
  try { await uploader(bad, { fallbacks })("p7", blob(P), {}, local); } catch (e) { err = e.message; }
  eq("rclone fails (keys refused, gave up): that file goes the page's own way", [err, fallbacks], [null, ["p7"]]);
}

console.log("=== the Worker cannot give keys (SKY 1, 8 Dec 2026: paused at 0 of 56) ===");
{
  const fallbacks = [], logs = [];
  const local = { relativePath: "LARK2/REC/A.wav", transmitter: 2, bytes: P };
  const b = bridge();
  let keyCalls = 0;
  const up = makeRcloneUploader({
    bridge: b, partBytes: P, pollMs: 5, log: (m) => logs.push(m),
    keys: async () => { keyCalls++; throw new Error("Could not get upload keys"); },
    fallback: async (path, file, o) => { fallbacks.push(path); o.onPart?.(1, 1); },
  });
  let err = null;
  try { await up("q1", blob(P), {}, local); await up("q2", blob(P), {}, local); } catch (e) { err = e.message; }
  eq("keys refused: no pause, the page's own upload, keys asked once, rclone never run", [err, fallbacks, keyCalls, b.calls.length], [null, ["q1", "q2"], 1, 0]);
  ok("the reason is in the log", logs.some((m) => m.includes("Could not get upload keys")));

  const fb2 = [];
  const signIn = makeRcloneUploader({ bridge: bridge(), partBytes: P, keys: async () => { throw new Error("Sign in again"); }, fallback: async (p) => { fb2.push(p); } });
  err = null;
  try { await signIn("q3", blob(P), {}, local); } catch (e) { err = e.message; }
  eq("signed out: passed on (the page's own upload would be refused too)", [err, fb2], ["Sign in again", []]);

  const fb3 = [];
  const b3 = bridge({ result: () => ({ ok: false, error: "Failed to copy: AccessDenied" }) });
  const up3 = makeRcloneUploader({ bridge: b3, partBytes: P, pollMs: 5, keys: async () => KEYS, fallback: async (p) => { fb3.push(p); } });
  await up3("q4", blob(P), {}, local); await up3("q5", blob(P), {}, local);
  eq("rclone failed once: later files skip it", [fb3, b3.calls.length], [["q4", "q5"], 1]);

  const fb4 = [];
  const b4 = bridge({ result: () => ({ ok: false, error: "The transmitter with that file is not plugged in" }) });
  const up4 = makeRcloneUploader({ bridge: b4, partBytes: P, pollMs: 5, keys: async () => KEYS, fallback: async (p) => { fb4.push(p); } });
  await up4("q6", blob(P), {}, local); await up4("q7", blob(P), {}, local);
  eq("an unplugged transmitter: rclone still tried for the next file", [fb4, b4.calls.length], [["q6", "q7"], 2]);
}

console.log("=== per-file rclone concurrency across simultaneous transmitters ===");
{
  eq("1..4 transmitters scale concurrency 4, 3, 2, 2", [1, 2, 3, 4].map(rcloneConcurrency), [4, 3, 2, 2]);
  eq("invalid or larger counts stay within bounds", [0, -1, NaN, 5].map(rcloneConcurrency), [4, 4, 4, 2]);

  const b = bridge();
  const up = uploader(b, { fallbacks: [] });
  const local = { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: P * 2 };
  await up("c-none", blob(P * 2), {}, local);
  await up("c-1", blob(P * 2), {}, local, rcloneConcurrency(1));
  await up("c-2", blob(P * 2), {}, local, rcloneConcurrency(2));
  await up("c-4", blob(P * 2), {}, local, rcloneConcurrency(4));
  eq("concurrency passed to bridge.upload when given", b.calls.map((c) => [c.id, "concurrency" in c, c.concurrency ?? null]), [
    ["c-none", false, null],
    ["c-1", true, 4],
    ["c-2", true, 3],
    ["c-4", true, 2],
  ]);
}

console.log("=== upload speed meter: monotonic live progress, flush on finish, no double-count ===");
{
  let clock = 10_000;
  const meter = makeUploadMeter(() => clock);
  const moved = [], sent = [], fallbacks = [];
  const subs = new Set();
  let midRate = null;
  const b = {
    onProgress(cb) { subs.add(cb); return () => subs.delete(cb); },
    stop() {},
    async upload(req) {
      const emit = (id, bytes) => { for (const cb of subs) cb({ id, bytes, total: req.bytes, speed: 500_000 }); };
      clock = 12_000; emit("other-file", 999_999);
      emit(req.id, 3_000_000);
      midRate = meter.rate();
      clock = 14_000; emit(req.id, 3_000_000); // stalled tick
      clock = 16_000; emit(req.id, 1_500_000); // chunk retry dropped bytes back
      clock = 18_000; emit(req.id, 4_500_000); // only the 1.5 MB past 3.0 MB counts
      clock = 20_000; emit(req.id, 9_000_000);
      clock = 40_000;
      return { ok: true }; // finishes between 2 s ticks with 1.0 MB left to flush
    },
  };
  const local = { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: 10_000_000 };
  const up = makeRcloneUploader({
    bridge: b, partBytes: P, pollMs: 5,
    keys: async () => KEYS,
    fallback: async (p) => { fallbacks.push(p); },
    now: () => clock,
    onMoved: (n) => { moved.push(n); meter.moved(n); },
    onSent: (n, how) => { sent.push([n, how]); meter.sent(n, how); },
  });
  await up("m1", blob(10_000_000), {}, local, 2);

  eq("monotonic deltas ignore other files, stalls and retry drops, then flush remainder", moved, [3_000_000, 1_500_000, 4_500_000, 1_000_000]);
  eq("moved deltas sum to exact file size", moved.reduce((a, x) => a + x, 0), 10_000_000);
  ok("uploadMeter already has a live speed during rclone progress (before the file lands)", midRate !== null && midRate > 0, String(midRate));
  eq("onSent records whole file with live: true and proto: rclone", sent, [[10_000_000, { ms: 30_000, proto: "rclone", colo: null, live: true }]]);
  eq("live: true avoids counting the finished file twice in uploadMeter", Math.round(meter.rate()), Math.round(10_000_000 / 30));
  eq("last part text names rclone", lastPartText(meter.last()), " · last part: 10.0 MB in 30 s by rclone");

  // Over-reported progress clamps to local.bytes with no extra flush at finish.
  const movedClamp = [];
  const subs2 = new Set();
  const bClamp = {
    onProgress(cb) { subs2.add(cb); return () => subs2.delete(cb); },
    stop() {},
    async upload(req) { for (const cb of subs2) cb({ id: req.id, bytes: req.bytes + 500, total: req.bytes, speed: 1 }); return { ok: true }; },
  };
  await makeRcloneUploader({
    bridge: bClamp, partBytes: P, keys: async () => KEYS, fallback: async () => {},
    onMoved: (n) => movedClamp.push(n),
  })("m-clamp", blob(1000), {}, { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: 1000 });
  eq("progress above local.bytes is clamped and not flushed again", movedClamp, [1000]);

  // Fallback on rclone error must NOT call onSent (fallback reports its own bytes).
  const fbMoved = [], fbSent = [], fbPaths = [];
  const subs3 = new Set();
  const bFail = {
    onProgress(cb) { subs3.add(cb); return () => subs3.delete(cb); },
    stop() {},
    async upload(req) {
      for (const cb of subs3) cb({ id: req.id, bytes: 200, total: req.bytes, speed: 1 });
      return { ok: false, error: "Failed to copy: connection reset" };
    },
  };
  await makeRcloneUploader({
    bridge: bFail, partBytes: P, keys: async () => KEYS,
    fallback: async (p) => { fbPaths.push(p); },
    onMoved: (n) => fbMoved.push(n),
    onSent: (n, how) => fbSent.push([n, how]),
  })("m-fail", blob(1000), {}, { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: 1000 });
  eq("on rclone failure, fallback runs and onSent is NOT called by rclone", [fbPaths, fbMoved, fbSent], [["m-fail"], [200], []]);

  // Already on the server ("there" in keys): neither onMoved nor onSent is called.
  const thereCalls = [];
  await makeRcloneUploader({
    bridge: bridge(), partBytes: P, keys: async () => ({ there: true, size: 1000 }), fallback: async () => {},
    onMoved: (n) => thereCalls.push(["moved", n]),
    onSent: (n) => thereCalls.push(["sent", n]),
  })("m-there", blob(1000), {}, { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: 1000 });
  eq("already on server: no meter bytes reported", thereCalls, []);
}

console.log("=== wiring in larkImports and LarkDrivesUpload ===");
{
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const idx = readFileSync(resolve(repo, "src/lib/larkImports/index.ts"), "utf8");
  const drives = readFileSync(resolve(repo, "src/components/recorder/LarkDrivesUpload.tsx"), "utf8");
  const imp = readFileSync(resolve(repo, "src/components/recorder/LarkImport.tsx"), "utf8");
  ok("larkImports wires onMoved and onSent to uploadMeter", /onMoved:\s*\(n\)\s*=>\s*uploadMeter\.moved\(n\)/.test(idx) && /onSent:\s*\(n,\s*how\)\s*=>\s*uploadMeter\.sent\(n,\s*how\)/.test(idx));
  ok("larkImports passes rcloneConcurrency(jobs.length) to rcloneUpload", /perFileConcurrency\s*=\s*rcloneConcurrency\(jobs\.length\)/.test(idx) && /rcloneUpload\(path,\s*file,\s*po,\s*local\.get\(path\)\s*\?\?\s*null,\s*perFileConcurrency\)/.test(idx));
  ok("LarkImport exports LarkUploadSpeed with data-lark-speed intact", /export function LarkUploadSpeed/.test(imp) && /data-lark-speed=""/.test(imp));
  ok("LarkUploadSpeed uses LARK_RAW_PART_BYTES during rclone (lanes.encoders === 0 when job.raw is empty)", /const whole = job\.lanes\?\.encoders === 0 \|\| Object\.keys\(job\.raw \?\? \{\}\)\.length > 0;/.test(imp));
  ok("LarkDrivesUpload renders LarkUploadSpeed in JobLine when running", /job\.phase === "running" && <LarkUploadSpeed job=\{job\} \/>/.test(drives));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
