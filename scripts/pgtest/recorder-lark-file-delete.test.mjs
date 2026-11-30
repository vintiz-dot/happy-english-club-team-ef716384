// recorder-lark-file-delete, end to end, with no Deno and no Supabase.
//
// supabase/functions/recorder-lark-file-delete/index.ts is bundled with its
// remote import stubbed and run in Node against small fakes: the two stores
// (Supabase Storage + R2 through the hec-files Worker), and the three database
// functions it calls, which here follow the migration's contract
// (20261130180000_lark_file_decisions.sql): decide as the CALLER (refusals as
// `LARK_FILE: <code>`), chunks by the chunk rule, mark_deleted service-role only
// and refused while an object is still present.
// Checked: 401 without a token; every refusal maps to its status and deletes
// nothing; exactly the wholly-inside chunks go (R2 and Supabase); the partly
// covered one is kept; a chunk of another track or another lesson is never
// touched; a bad path deletes nothing; a failed delete is not marked; twice is
// safe; logs carry no child data.
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { build } from "esbuild";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); ok(n, g === w, g === w ? "" : `got ${g}, want ${w}`); };

const BUCKET = "class-recorder-audio";
const SERVICE_KEY = "service-role-key", ANON_KEY = "anon-key";
const CLASS = "11111111-1111-4111-8111-111111111111";
const REC = "d0000000-0000-4000-8000-000000000001";
const OTHER_REC = "d0000000-0000-4000-8000-000000000002";
const TEACHER = "22222222-2222-4222-8222-222222222222";
const FILE = "20251008_2228_0005_32Float.wav";
const CH = 240000;

// ---- the world
let w = null;
function reset() {
  w = {
    supa: new Set(), r2rows: new Set(), r2obj: new Set(), workerCalls: [], workerFail: false, removeFail: false, ghostRemove: false,
    decision: { decision: null, deleted_at: null }, recStatus: "complete", rpcLog: [], markCalls: [],
    off: 0, dur: 1800000, trackExists: true, fileExists: true, canListen: true, importDone: true, mutate: null,
  };
  const p = (rec, track, seq) => `${CLASS}/${rec}/${track}/${String(seq).padStart(6, "0")}.flac`;
  w.p = p;
  // mic1 of REC: chunks 0..7 (8 x 4 min); the file covers 0-1800 s, so 0-6 wholly (7 ends at 1920 s), 7 partly.
  for (let s = 0; s < 8; s++) (s % 2 ? w.supa : w.r2rows).add(p(REC, "mic1", s));
  for (const x of w.r2rows) w.r2obj.add(`${BUCKET}/${x}`);
  // neighbours that must never go: another track, another lesson
  w.supa.add(p(REC, "mic2", 0)); w.supa.add(p(OTHER_REC, "mic1", 0)); w.r2rows.add(p(REC, "room", 0)); w.r2obj.add(`${BUCKET}/${p(REC, "room", 0)}`);
}
reset();
const chunkList = () => {
  const out = [];
  for (let s = 0; s < 8; s++) {
    const t0 = s * CH, t1 = Math.min((s + 1) * CH, 1920000 + 0);
    const end = s === 7 ? 1920000 : t1;
    if (!(t0 < w.off + w.dur && end > w.off)) continue;
    out.push({ seq: s, path: w.p(REC, "mic1", s), wholly: t0 >= w.off && end <= w.off + w.dur });
  }
  return out;
};
const present = (path) => w.supa.has(path) || w.r2rows.has(path) || w.r2obj.has(`${BUCKET}/${path}`);

const refuse = (code, errcode) => ({ data: null, error: { message: `LARK_FILE: ${code}`, code: errcode ?? "P0001" } });
function rpc(fn, args, who) {
  w.rpcLog.push({ fn, who });
  if (fn === "recorder_lark_file_decide") {
    if (who === "anon-none") return refuse("not_signed_in");
    if (args.p_recording !== REC) return refuse("unknown_recording");
    if (!w.canListen) return refuse("not_allowed", "42501");
    if (args.p_decision !== "delete" && args.p_decision !== "use") return refuse("bad_decision");
    if (!w.trackExists) return refuse("unknown_track");
    if (!w.fileExists || args.p_file !== FILE) return refuse("unknown_file");
    if (!w.importDone) return refuse("import_not_finished");
    if (w.recStatus === "deleted") return refuse("audio_already_deleted");
    if (w.decision.deleted_at) return refuse("already_deleted");
    w.decision.decision = "delete";
    const chunks = chunkList().map((c) => ({ ...c }));
    if (w.mutate) w.mutate(chunks[1]);
    return { data: { ok: true, recording_id: REC, class_id: CLASS, track: args.p_track, file: args.p_file, decision: "delete", decided_at: "x", offset_ms: w.off, duration_ms: w.dur, chunks }, error: null };
  }
  if (fn === "recorder_lark_file_mark_deleted") {
    if (who !== "service") return { data: null, error: { message: "permission denied" } };
    w.markCalls.push(args);
    if (w.decision.decision !== "delete") return { data: false, error: null };
    if (w.decision.deleted_at) return { data: true, error: null };
    const wholly = new Set(chunkList().filter((c) => c.wholly).map((c) => c.seq));
    for (const s of args.p_deleted) {
      if (!wholly.has(s)) return { data: null, error: { message: "LARK_FILE: not_inside" } };
      if (present(w.p(REC, "mic1", s))) return { data: null, error: { message: "LARK_FILE: object_still_present" } };
    }
    w.decision.deleted_at = "now"; w.decision.deleted_seqs = args.p_deleted; w.decision.kept_seqs = args.p_kept;
    return { data: true, error: null };
  }
  return { data: null, error: { message: "no such function" } };
}
function r2Query() {
  const q = { op: "select", eq: [] };
  const rows = () => [...w.r2rows].filter((path) => q.eq.every(([c, v]) => (c === "bucket_id" ? v === BUCKET : path === v)));
  const b = {
    select() { return b; }, eq(c, v) { q.eq.push([c, v]); return b; }, delete() { q.op = "delete"; return b; },
    then(ok, no) {
      let res;
      if (q.op === "select") res = { data: rows().map((path) => ({ path })), error: null };
      else { for (const r of rows()) w.r2rows.delete(r); res = { data: null, error: null }; }
      return Promise.resolve(res).then(ok, no);
    },
  };
  return b;
}
globalThis.__fakeCreateClient = (_url, key, opts) => {
  const service = key === SERVICE_KEY;
  const hdr = opts?.global?.headers?.Authorization;
  const who = service ? "service" : hdr === `Bearer jwt-${TEACHER}` ? "teacher" : "anon-none";
  return {
    rpc: async (fn, args) => rpc(fn, args, who),
    from: (t) => { if (t !== "file_objects" || !service) throw new Error(`unexpected table ${t} for ${who}`); return r2Query(); },
    storage: {
      from: (bucket) => {
        if (bucket !== BUCKET || !service) throw new Error("unexpected storage use");
        return {
          remove: async (paths) => {
            if (w.removeFail) return { data: null, error: { message: "storage is down" } };
            if (!w.ghostRemove) for (const p of paths) w.supa.delete(p);
            return { data: paths.map((name) => ({ name })), error: null };
          },
          list: async (dir, o) => ({ data: [...w.supa].filter((p) => p.startsWith(`${dir}/`) && p.slice(dir.length + 1).includes(o?.search ?? "")).map((p) => ({ name: p.slice(dir.length + 1), id: "x" })), error: null }),
        };
      },
    },
  };
};
globalThis.fetch = async (url, init) => {
  const h = init?.headers ?? {}, body = JSON.parse(init?.body ?? "{}");
  w.workerCalls.push({ auth: h.Authorization, as: h["x-hec-as"], body });
  const reply = (status, j) => ({ ok: status < 400, status, json: async () => j });
  if (h.Authorization !== `Bearer ${SERVICE_KEY}` || h["x-hec-as"] !== "service") return reply(401, { error: "Not the service key" });
  if (body.op !== "delete" || body.bucket !== BUCKET) return reply(400, { error: "bad request" });
  if (w.workerFail) return reply(502, { error: "R2 is down" });
  w.r2obj.delete(`${body.bucket}/${body.path}`);
  return reply(200, { deleted: true });
};
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: ANON_KEY };
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => env[k] } };

const bundled = await build({
  entryPoints: [resolve(repo, "supabase/functions/recorder-lark-file-delete/index.ts")],
  bundle: true, format: "esm", platform: "neutral", write: false, logLevel: "silent",
  plugins: [{
    name: "remote-imports",
    setup(b) {
      b.onResolve({ filter: /^https?:\/\// }, (args) => ({ path: args.path, namespace: "remote" }));
      b.onLoad({ filter: /.*/, namespace: "remote" }, () => ({ contents: "export const createClient = (...args) => globalThis.__fakeCreateClient(...args);", loader: "js" }));
    },
  }],
});
const bundlePath = resolve(tmpdir(), `recorderLarkFileDelete.${process.pid}.mjs`);
writeFileSync(bundlePath, bundled.outputFiles[0].text);
const mod = await import(pathToFileURL(bundlePath).href);
ok("the function registered its handler", typeof handler === "function");
{
  const src = (await import("node:fs")).readFileSync(resolve(repo, "src/lib/recorder/backend.ts"), "utf8");
  ok("its bucket is the recorder's own", mod.BUCKET === BUCKET && src.includes(`export const BUCKET = "${BUCKET}"`));
}

const logs = [];
const realLog = console.log, realErr = console.error;
const call = async (headers, body, method = "POST") => {
  console.log = (...a) => logs.push(a.join(" ")); console.error = (...a) => logs.push(a.join(" "));
  try {
    const res = await handler(new Request("https://example.supabase.co/functions/v1/recorder-lark-file-delete", { method, headers: { "content-type": "application/json", ...headers }, body: method === "POST" ? JSON.stringify(body) : undefined }));
    return { status: res.status, body: await res.json().catch(() => null) };
  } finally { console.log = realLog; console.error = realErr; }
};
const TEACHER_H = { authorization: `Bearer jwt-${TEACHER}` };
const BODY = { recording_id: REC, track: "mic1", file: FILE };
const everything = () => [...w.supa, ...w.r2rows].sort();
const snapshot = () => JSON.stringify([everything(), [...w.r2obj].sort()]);

console.log("=== who may call it ===");
{
  reset(); const before = snapshot();
  eq("no token: 401", (await call({}, BODY)).status, 401);
  eq("a header that is not a bearer token: 401", (await call({ authorization: "Basic abc" }, BODY)).status, 401);
  eq("GET is refused", (await call(TEACHER_H, {}, "GET")).status, 405);
  eq("an unsigned-in key (the database says not_signed_in): 401", (await call({ authorization: `Bearer ${ANON_KEY}` }, BODY)).status, 401);
  ok("nothing was removed by any of those", snapshot() === before && w.markCalls.length === 0);
  ok("the decision is asked as the caller, never with the service key", w.rpcLog.filter((l) => l.fn === "recorder_lark_file_decide").every((l) => l.who !== "service"));
}

console.log("=== refusals map to their status and delete nothing ===");
{
  const cases = [
    ["not_allowed", 403, () => { w.canListen = false; }],
    ["unknown_recording", 400, () => { }, { ...BODY, recording_id: OTHER_REC }],
    ["unknown_track", 400, () => { w.trackExists = false; }],
    ["unknown_file", 400, () => { w.fileExists = false; }],
    ["import_not_finished", 409, () => { w.importDone = false; }],
    ["audio_already_deleted", 409, () => { w.recStatus = "deleted"; }],
    ["already_deleted", 409, () => { w.decision.deleted_at = "earlier"; }],
  ];
  for (const [code, status, setup, body] of cases) {
    reset(); setup(); const before = snapshot();
    const r = await call(TEACHER_H, body ?? BODY);
    eq(`${code}: ${status}, body names the code`, [r.status, r.body], [status, { error: code }]);
    ok(`${code}: nothing removed, nothing marked, Worker never called`, snapshot() === before && w.markCalls.length === 0 && w.workerCalls.length === 0);
  }
  reset(); const before = snapshot();
  eq("a bad uuid or track in the body: 400 before the database", [(await call(TEACHER_H, { ...BODY, recording_id: "../x" })).status, (await call(TEACHER_H, { ...BODY, track: "room" })).status, (await call(TEACHER_H, { ...BODY, file: "" })).status], [400, 400, 400]);
  ok("and nothing happened", snapshot() === before && w.rpcLog.length === 0);
}

console.log("=== a delete removes exactly the wholly-inside chunks ===");
{
  reset();
  const r = await call(TEACHER_H, BODY);
  eq("answers deleted 7, kept [7]", [r.status, r.body], [200, { ok: true, deleted_chunks: 7, kept_chunks: [7] }]);
  const left = everything();
  ok("chunks 0-6 of mic1 are gone from both stores (objects and rows)", [0, 1, 2, 3, 4, 5, 6].every((s) => !present(w.p(REC, "mic1", s))));
  ok("the partly covered chunk 7 is kept", present(w.p(REC, "mic1", 7)));
  ok("another track, another lesson, the room track: untouched", w.supa.has(w.p(REC, "mic2", 0)) && w.supa.has(w.p(OTHER_REC, "mic1", 0)) && w.r2rows.has(w.p(REC, "room", 0)) && w.r2obj.has(`${BUCKET}/${w.p(REC, "room", 0)}`));
  eq("exactly 4 chunk objects were in R2, so 4 Worker calls (rows 0,2,4,6), as the service role", [w.workerCalls.length, w.workerCalls.every((c) => c.auth === `Bearer ${SERVICE_KEY}` && c.as === "service" && c.body.op === "delete")], [4, true]);
  eq("marked deleted with the right seq lists", [w.markCalls.length, w.markCalls[0].p_deleted, w.markCalls[0].p_kept, w.decision.deleted_at !== null], [1, [0, 1, 2, 3, 4, 5, 6], [7], true]);
  ok("the mark was made by the service role", w.rpcLog.filter((l) => l.fn === "recorder_lark_file_mark_deleted").every((l) => l.who === "service"));
  eq("what is left: chunk 7, the other track, the other lesson, the room track", left.length, 4);

  const again = await call(TEACHER_H, BODY);
  eq("running it twice is safe: 409 already_deleted, nothing more removed", [again.status, again.body, w.workerCalls.length, w.markCalls.length], [409, { error: "already_deleted" }, 4, 1]);
}

console.log("=== a file that covers only whole chunks, and one that covers none ===");
{
  reset(); w.off = CH; w.dur = 2 * CH; // exactly chunks 1 and 2
  let r = await call(TEACHER_H, BODY);
  eq("exact boundaries: chunks 1 and 2 go, no neighbour touched", [r.body.deleted_chunks, r.body.kept_chunks, present(w.p(REC, "mic1", 0)), present(w.p(REC, "mic1", 3)), present(w.p(REC, "mic1", 1))], [2, [], true, true, false]);
  reset(); w.off = 1000; w.dur = 5000; // inside chunk 0 only: partly covered, nothing wholly inside
  const before = snapshot();
  r = await call(TEACHER_H, BODY);
  eq("a file inside one chunk: nothing deleted, that chunk kept, decision marked", [r.status, r.body.deleted_chunks, r.body.kept_chunks, snapshot() === before, w.decision.deleted_at !== null], [200, 0, [0], true, true]);
}

console.log("=== a bad path deletes nothing ===");
for (const [label, mutate] of [
  ["another lesson's prefix", (c) => { c.path = w.p(OTHER_REC, "mic1", 0); }],
  ["another track's prefix", (c) => { c.path = w.p(REC, "mic2", 0); }],
  ["a nested path", (c) => { c.path = `${CLASS}/${REC}/mic1/sub/000000.flac`; }],
  ["a dot-dot path", (c) => { c.path = `${CLASS}/${REC}/mic1/..`; }],
  ["no file name", (c) => { c.path = `${CLASS}/${REC}/mic1/`; }],
]) {
  reset(); w.mutate = mutate; const before = snapshot();
  const r = await call(TEACHER_H, BODY);
  eq(`${label}: refused (500), nothing removed (not even the good first chunk), nothing marked`, [r.status, snapshot() === before, w.markCalls.length, w.workerCalls.length], [500, true, 0, 0]);
}

console.log("=== failures are not marked deleted ===");
{
  reset(); w.workerFail = true;
  let r = await call(TEACHER_H, BODY);
  eq("a failed R2 delete: 500, not marked", [r.status, r.body, w.markCalls.length, w.decision.deleted_at], [500, { error: "delete_failed" }, 0, null]);
  ok("the chunk whose delete failed still has its row (names what is left)", w.r2rows.has(w.p(REC, "mic1", 0)));
  w.workerFail = false;
  r = await call(TEACHER_H, BODY);
  eq("the retry finishes the job", [r.status, r.body.deleted_chunks, w.decision.deleted_at !== null], [200, 7, true]);

  reset(); w.removeFail = true;
  r = await call(TEACHER_H, BODY);
  eq("a failed Supabase remove: 500, not marked", [r.status, w.markCalls.length, w.decision.deleted_at], [500, 0, null]);

  reset(); w.ghostRemove = true;
  r = await call(TEACHER_H, BODY);
  eq("storage says yes but the object is still listed: 500, not marked", [r.status, w.markCalls.length, w.decision.deleted_at], [500, 0, null]);

  reset();
  const realMark = rpc;
  w.decision.deleted_at = null;
  const orig = globalThis.__fakeCreateClient;
  globalThis.__fakeCreateClient = (u, k, o) => { const c = orig(u, k, o); const f = c.rpc; c.rpc = async (fn, a) => (fn === "recorder_lark_file_mark_deleted" ? { data: false, error: null } : f(fn, a)); return c; };
  r = await call(TEACHER_H, BODY);
  globalThis.__fakeCreateClient = orig;
  eq("the database refusing the mark: 500, never reported as done", [r.status, r.body], [500, { error: "delete_failed" }]);
  void realMark;
}

console.log("=== logs carry no child data ===");
{
  reset(); logs.length = 0;
  await call(TEACHER_H, BODY);
  w.workerFail = true; reset(); w.workerFail = true;
  await call(TEACHER_H, BODY);
  const text = logs.join(String.fromCharCode(10));
  ok("logs name ids and counts", text.includes(REC) && text.includes('"deleted_chunks":7'));
  ok("no file name, no path, no token", !/\.wav|\.flac|Float|jwt-|service-role-key/.test(text), text.slice(0, 300));
}

console.log(`
${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
