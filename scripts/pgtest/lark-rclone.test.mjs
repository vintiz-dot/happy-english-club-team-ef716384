// rclone in the HEC Classroom app sends the Lark transmitters' files (owner, 7 Dec 2026: "Use rclone inside the app").
// The page side (src/lib/larkImports/rclone.ts) inside the REAL runLarkRaw, with a stand-in app bridge:
//   - each file gets its own keys and goes through rclone; the panel's part count follows rclone's bytes;
//   - a file already up is skipped; a Worker not set up (501) or a file on no plugged-in transmitter (the
//     students' mic kept in the browser) goes the page's own way; Pause stops rclone; an rclone failure sends that file the page's own way.
import { FAILS_IN_A_ROW, KEY_TRIES, makeRcloneUploader } from "../../src/lib/larkImports/rclone.ts";
import { runLarkRaw, FairGate, LARK_RAW_PART_BYTES } from "../../src/lib/recorder/larkRaw.ts";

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

console.log("=== one request for keys without an answer (30 and 31 Dec 2026: every later file went the slow way) ===");
{
  const local = { relativePath: "LARK1/REC/A.wav", transmitter: 1, bytes: P };
  const make = (keys, b = bridge(), fallbacks = []) => ({ b, fallbacks, up: makeRcloneUploader({
    bridge: b, partBytes: P, pollMs: 5, sleep: async () => {}, keys, fallback: async (p) => { fallbacks.push(p); } }) });
  const late = () => { throw new Error("File service error (timed out after 30 s)"); };

  let n = 0;
  const a = make(async () => { if (++n === 1) late(); return KEYS; });
  await a.up("s1", blob(P), {}, local);
  eq("asked again, and the file goes by rclone", [n, a.b.calls.length, a.fallbacks], [2, 1, []]);

  n = 0;
  const c = make(async (p) => { n++; if (p === "s2") late(); return KEYS; });
  await c.up("s2", blob(P), {}, local); await c.up("s3", blob(P), {}, local);
  eq("never answered: only that file goes the slow way", [n, c.fallbacks, c.b.calls.map((x) => x.id)], [KEY_TRIES + 1, ["s2"], ["s3"]]);

  let stop = false;
  const d = make(async () => { stop = true; late(); });
  let err = null;
  try { await d.up("s4", blob(P), { shouldStop: () => stop }, local); } catch (e) { err = e.message; }
  ok("Pause while asking: no slow upload begun", err !== null && d.fallbacks.length === 0);

  const asked = [];
  const e = make(async (p) => { asked.push(p); if (p === "s6" && asked.filter((x) => x === p).length === 1) late(); return KEYS; });
  e.up.soon([{ path: "s5", bytes: P }, { path: "s6", bytes: P }]);
  await e.up("s5", blob(P), {}, local); await e.up("s6", blob(P), {}, local);
  eq("keys asked for early are used; an early request that failed is made again", [asked, e.b.calls.length, e.fallbacks], [["s5", "s6", "s6"], 2, []]);

  let bad = 0;
  const drop = make(async () => KEYS, bridge({ result: () => (++bad <= 2 ? { ok: false, error: "Failed to copy: connection reset" } : { ok: true }) }));
  for (const p of ["t1", "t2", "t3"]) await drop.up(p, blob(P), {}, local);
  eq("rclone lost the line on two files: the third still goes by rclone", [drop.fallbacks, drop.b.calls.length], [["t1", "t2"], 3]);
  const dead = make(async () => KEYS, bridge({ result: () => ({ ok: false, error: "Failed to copy: connection reset" }) }));
  for (const p of ["u1", "u2", "u3", "u4"]) await dead.up(p, blob(P), {}, local);
  eq("three in a row: rclone is left alone", [dead.fallbacks.length, dead.b.calls.length], [4, FAILS_IN_A_ROW]);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
