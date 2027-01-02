// One message whose note fails must not stop the ones behind it, and must not go out twice (17D G2). The real
// parent-push and zalo-bot functions, bundled, with pretend phones, a pretend Zalo and a pretend database that obeys
// the claim's own rule: a row is handed out once, 'sending' until its note, never handed out again by itself.
//   node scripts/pgtest/message-batch.test.mjs
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
let pass = 0, fail = 0;
const eq = (n, got, want) => {
  const c = JSON.stringify(got) === JSON.stringify(want);
  console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${c ? "" : ` :: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
  c ? pass++ : fail++;
};
console.error = () => {};

const b64url = (b) => Buffer.from(b).toString("base64url");
const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const P256 = b64url(await crypto.subtle.exportKey("raw", pair.publicKey)), AUTH = b64url(crypto.getRandomValues(new Uint8Array(16)));

const world = { rows: [], notes: [], failNotes: () => false, posts: [], signals: 0 };
const job = (i) => ({ id: `job-${i}`, report_id: `rep-${i}`, student_name: "Ruby", class_name: "Maple", lesson_date: "2027-01-02", lesson_title: "", points: 0, clips: 0,
  token: "0123456789abcdef0123456789abcdef", link: "https://example.test/r/x",
  subs: [{ id: `sub-${i}`, endpoint: `https://fcm.googleapis.com/fcm/send/phone-${i}`, p256dh: P256, auth: AUTH }], chats: [{ id: `chat-${i}`, bot: 1, chat_id: `phone-${i}` }] });
const tables = { schedule_runner: { token: "runner" }, zalo_bots: [{ id: 1, token: "bot-token-1", secret: "s" }], parent_push_keys: null };
globalThis.__client = () => ({
  from: (t) => {
    let one = false, put = null;
    const b = new Proxy({}, { get: (_, p) => {
      if (p === "then") return (res) => { if (put) tables[t] = put; const d = tables[t] ?? (one ? null : []); return res({ data: d, error: null }); };
      if (p === "maybeSingle") return () => { one = true; return b; };
      if (p === "upsert") return (v) => { if (t === "parent_push_keys") put = v; return b; };
      return () => b;
    } });
    return b;
  },
  rpc: async (fn, a) => {
    if (fn === "parent_push_claim" || fn === "zalo_bot_claim") {
      const out = world.rows.filter((r) => r.state === "waiting");
      out.forEach((r) => { r.state = "sending"; });
      return { data: out.map((r) => r.job), error: null };
    }
    if (fn === "parent_push_done" || fn === "zalo_bot_done") {
      world.notes.push(a.p_id);
      const bad = world.failNotes(a.p_id);
      if (bad === "throws") throw new TypeError("fetch failed");
      if (bad) return { data: null, error: { message: "the database is busy" } };
      const r = world.rows.find((x) => x.job.id === a.p_id);
      if (r.state === "sending") r.state = a.p_ok.length ? "sent" : a.p_retry ? "waiting" : "failed";
      return { data: null, error: null };
    }
    return { data: fn.endsWith("_claim") ? [] : null, error: null };
  },
});
globalThis.fetch = async (url, o) => {
  if (o?.signal) world.signals++;
  const phone = /phone-\d/.exec(String(url))?.[0] ?? /phone-\d/.exec(String(o?.body))?.[0];
  if (phone) world.posts.push(phone);
  return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
};
let handler = null;
globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => ({ SUPABASE_URL: "https://x.test", SUPABASE_SERVICE_ROLE_KEY: "k" })[k] } };
const stubs = { name: "stubs", setup(b) {
  b.onResolve({ filter: /^(https?:|npm:|jsr:)/ }, (a) => ({ path: a.path, namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "module.exports = { createClient: (...a) => globalThis.__client(...a), rgb: () => null, StandardFonts: {}, PDFDocument: {}, default: {} };", loader: "js" }));
} };
const dir = resolve(tmpdir(), `message-batch-${process.pid}`);
mkdirSync(dir, { recursive: true });

for (const fn of ["parent-push", "zalo-bot"]) {
  console.log(`=== ${fn} ===`);
  const out = await build({ entryPoints: [resolve(repo, `supabase/functions/${fn}/index.ts`)], bundle: true, format: "esm", platform: "node", write: false, logLevel: "error", plugins: [stubs] });
  writeFileSync(resolve(dir, `${fn}.mjs`), out.outputFiles[0].text);
  await import(pathToFileURL(resolve(dir, `${fn}.mjs`)).href);
  const run = async () => {
    const r = await handler(new Request("http://x/fn", { method: "POST", headers: { "x-schedule-runner-secret": "runner", "content-type": "application/json" }, body: JSON.stringify({ action: "run" }) }));
    return r.status;
  };
  const start = (failNotes) => Object.assign(world, { rows: [1, 2, 3].map((i) => ({ state: "waiting", job: job(i) })), notes: [], posts: [], signals: 0, failNotes });

  start((id) => id === "job-1");
  eq("the first note fails: the run still ends well", await run(), 200);
  eq("every phone got its message, once", world.posts, ["phone-1", "phone-2", "phone-3"]);
  eq("the two behind it are written down; the first stays as it was", world.rows.map((r) => r.state), ["sending", "sent", "sent"]);
  eq("the next run sends nothing again", [await run(), world.posts.length], [200, 3]);
  eq("each message had a time limit", world.signals >= 3, true);

  let n = 0;
  start((id) => (id === "job-2" && n++ === 0 ? "throws" : false));
  eq("a line that drops during one note: the note is tried once more", [await run(), world.rows.map((r) => r.state), world.posts.length], [200, ["sent", "sent", "sent"], 3]);
}
console.log(`message batch: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
