// Voice points: the record of every try (owner, 10 Dec 2026: "Every try is recorded").
// supabase/migrations/20261210120000_voice_point_tries.sql and src/lib/voiceAward/tryLog.ts.
//
// Why: from 27 Nov to 10 Dec 2026 voice points saved no point and nothing said why; every score and every
// refusal stayed on the teacher's device. Holds:
//   - the table installs, and a second time; a teacher or an admin adds rows for THEMSELVES only; a family,
//     a child and anon add and read nothing; an admin reads all, a teacher their own; nobody edits or deletes;
//     an unknown step or trigger and an oversized detail (a place to hide a recording) are refused;
//   - the writer batches: rows wait up to 20 s (3 s after a step that ends a try), 25 go at once, a failed
//     send is kept and tried again, never more than 200 kept; numbers are rounded and text is cut;
//   - the steps of a try fold into one plain line, and Admin > Fix it gets a verdict with what to do;
//   - no sound: the provider's "sent" step carries numbers, and the words heard only when a command was understood.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MINE_FILE = process.argv.slice(2).find((f) => f.includes("voice_point_tries"));
if (!MINE_FILE) { console.log("usage: voice-try-log.test.mjs <voice_point_tries.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const V = resolve(repo, "src/lib/voiceAward").replace(/\\/g, "/");
const work = mkdtempSync(join(tmpdir(), "hec-voice-trylog-"));
const out = await build({
  stdin: { contents: `export * from "${V}/tryLog";`, resolveDir: repo, sourcefile: "entry.ts", loader: "ts" },
  bundle: true, write: false, format: "esm", platform: "node", logLevel: "silent",
});
const bundle = join(work, "trylog.mjs");
writeFileSync(bundle, out.outputFiles[0].text);
const T = await import(pathToFileURL(bundle).href);

// ---------------------------------------------------------------- the table
console.log("the table");
const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid);
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const T1 = "22222222-2222-2222-2222-222222222222";
const T2 = "33333333-3333-3333-3333-333333333333";
const FAM = "44444444-4444-4444-4444-444444444444";
const KID = "55555555-5555-5555-5555-555555555555";
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'), ('${T1}','teacher'), ('${T2}','teacher'), ('${FAM}','family'), ('${KID}','student')`);
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
}
const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const r = await fn(); await db.exec("COMMIT"); return r; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const run = async (uid, s, p, role) => { try { return { rows: (await as(uid, () => db.query(s, p), role)).rows, err: null }; } catch (e) { return { rows: null, err: e.message }; } };
const [{ id: CLS }] = await q(`INSERT INTO public.classes (name) VALUES ('Sun') RETURNING id`);
const [{ id: SES }] = await q(`INSERT INTO public.sessions (class_id) VALUES ($1) RETURNING id`, [CLS]);
const INS = `INSERT INTO public.voice_point_tries (user_id, happened_at, try_id, step, trigger, class_id, session_id, detail)
  VALUES ($1, now(), $2, $3, $4, $5, $6, $7::jsonb) RETURNING id`;
const add = (as_, owner, step = "heard", trigger = "phrase", detail = {}, tryId = "t1", role) => run(as_, INS, [owner, tryId, step, trigger, CLS, SES, JSON.stringify(detail)], role);

ok("a teacher adds a row for themselves", (await add(T1, T1)).err === null);
ok("an admin adds a row for themselves", (await add(ADMIN, ADMIN, "saved", "key", { text: "Bella +5 Speaking" }, "a1")).err === null);
ok("the user defaults to the caller", (await run(T2, `INSERT INTO public.voice_point_tries (happened_at, try_id, step) VALUES (now(), 't2', 'listening') RETURNING user_id`)).rows?.[0]?.user_id === T2);
ok("a teacher cannot add a row in another teacher's name", (await add(T1, T2)).err !== null);
ok("an admin cannot add a row in a teacher's name either", (await add(ADMIN, T1)).err !== null);
ok("a family adds nothing", (await add(FAM, FAM)).err !== null);
ok("a child adds nothing", (await add(KID, KID)).err !== null);
ok("anon adds nothing", (await add(null, T1, "heard", "phrase", {}, "x", "anon")).err !== null);
ok("an unknown step is refused", (await add(T1, T1, "recording_saved")).err !== null);
ok("an unknown trigger is refused", (await add(T1, T1, "heard", "telepathy")).err !== null);
ok("no trigger is fine (a 'listening' row)", (await add(T1, T1, "listening", null)).err === null);
ok("a detail too big to be numbers and a sentence is refused (no place for a recording)", (await add(T1, T1, "sent", "phrase", { wav: "A".repeat(4000) })).err !== null);
ok("a detail that is not an object is refused", (await run(T1, INS, [T1, "t1", "sent", "phrase", CLS, SES, JSON.stringify("just a string")])).err !== null);
ok("every step the app writes is allowed by the table", (await Promise.all(T.TRY_STEPS.map((s) => add(T1, T1, s, "phrase", {}, `steps-${s}`)))).every((r) => r.err === null));

const seen = async (uid, role) => (await run(uid, `SELECT user_id FROM public.voice_point_tries`, [], role));
const mine = (await seen(T1)).rows;
ok("a teacher reads only their own rows", mine.length > 0 && mine.every((r) => r.user_id === T1));
const all = (await seen(ADMIN)).rows;
ok("an admin reads everybody's", new Set(all.map((r) => r.user_id)).size === 3, String(all.length));
ok("a family reads none", ((await seen(FAM)).rows ?? []).length === 0);
ok("a child reads none", ((await seen(KID)).rows ?? []).length === 0);
ok("anon reads none", (await seen(null, "anon")).err !== null);
const upd = await run(T1, `UPDATE public.voice_point_tries SET step = 'saved' WHERE user_id = $1 RETURNING id`, [T1]);
ok("nobody edits a row", upd.err !== null || upd.rows.length === 0);
const del = await run(ADMIN, `DELETE FROM public.voice_point_tries RETURNING id`);
ok("nobody deletes a row, not even an admin", del.err !== null || del.rows.length === 0);
const before = (await q(`SELECT count(*)::int AS n FROM public.voice_point_tries`))[0].n;
await q(`DELETE FROM public.sessions WHERE id = $1`, [SES]);
const after = await q(`SELECT count(*)::int AS n, count(session_id)::int AS with_lesson FROM public.voice_point_tries`);
ok("a deleted lesson leaves the tries (without their lesson)", after[0].n === before && after[0].with_lesson === 0);
const grants = await q(`SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = 'voice_point_tries' AND grantee IN ('anon','authenticated','service_role')`);
const g = (who) => grants.filter((r) => r.grantee === who).map((r) => r.privilege_type).sort().join(",");
ok("grants: signed-in people may select and insert only, anon nothing, the service all", g("authenticated") === "INSERT,SELECT" && g("anon") === "" && g("service_role").includes("DELETE"), `${g("authenticated")} | ${g("anon")}`);

// ---------------------------------------------------------------- the writer
console.log("the writer");
{
  let now = 1_800_000_000_000;
  const timers = [];
  const sent = [];
  let answer = true;
  const tl = new T.TryLog({
    send: async (rows) => { sent.push(rows); return answer; },
    now: () => now,
    setTimer: (fn, ms) => { const t = { fn, at: now + ms, live: true }; timers.push(t); return t; },
    clearTimer: (t) => { t.live = false; },
  });
  const advance = async (ms) => {
    now += ms;
    for (const t of timers.filter((x) => x.live && x.at <= now)) { t.live = false; t.fn(); }
    await new Promise((r) => setImmediate(r));
  };
  tl.add({ tryId: "a", step: "heard", trigger: "phrase", detail: { phrase: "HEC ADD", phraseProb: 0.39487470667864005 } });
  await advance(19_000);
  ok("a row waits (nothing sent after 19 s)", sent.length === 0 && tl.waiting === 1);
  await advance(1_100);
  ok("and goes after 20 s", sent.length === 1 && sent[0].length === 1 && tl.waiting === 0);
  ok("numbers are rounded to three places", sent[0][0].detail.phraseProb === 0.395 && sent[0][0].happened_at === new Date(1_800_000_000_000).toISOString());
  tl.add({ tryId: "b", step: "heard", trigger: "key" });
  tl.add({ tryId: "b", step: "sent", trigger: "key", classId: "c", sessionId: "s", detail: { durationMs: 2100 } });
  tl.add({ tryId: "b", step: "saved", trigger: "key", detail: { text: "Bella +5 Speaking" } });
  await advance(3_100);
  ok("a step that ends a try sends the batch 3 s later, as ONE request", sent.length === 2 && sent[1].length === 3 && sent[1][1].class_id === "c" && sent[1][1].session_id === "s");
  for (let i = 0; i < T.TRY_BATCH; i++) tl.add({ tryId: `c${i}`, step: "heard", trigger: "phrase" });
  await advance(1);
  ok("25 waiting rows go at once", sent.length === 3 && sent[2].length === T.TRY_BATCH);
  answer = false;
  tl.add({ tryId: "d", step: "not_sent", trigger: "phrase", detail: { reason: "too_short" } });
  await advance(3_100);
  ok("a send that fails keeps its rows", sent.length === 4 && tl.waiting === 1);
  answer = true;
  await advance(60_100);
  ok("and tries again a minute later", sent.length === 5 && tl.waiting === 0 && sent[4][0].try_id === "d");
  answer = false;
  for (let i = 0; i < 260; i++) tl.add({ tryId: `e${i}`, step: "heard", trigger: "phrase" });
  await advance(1);
  ok("with the server away, never more than 200 rows are kept", tl.waiting <= T.TRY_KEEP, String(tl.waiting));
  answer = true;
  const n = sent.length;
  await tl.flush();
  ok("flush (the page is hidden) sends now", sent.length === n + 1);
  tl.stop();
  const w = tl.waiting;
  tl.add({ tryId: "z", step: "heard" });
  ok("after stop nothing more is taken", tl.waiting === w);

  const tidy = T.tidyDetail({ a: 1.23456, b: "x".repeat(500), c: null, d: undefined, e: Number.NaN, f: true, g: { h: 0.1 + 0.2, i: "ok", j: { deep: 1 } }, k: [1, 2] });
  ok("text is cut, empty and unreadable values go, nothing deeper than one level stays",
    tidy.a === 1.235 && tidy.b.length === T.TRY_TEXT_MAX && !("c" in tidy) && !("d" in tidy) && !("e" in tidy) && tidy.f === true && tidy.g.h === 0.3 && tidy.g.i === "ok" && !("j" in tidy.g) && !("k" in tidy), JSON.stringify(tidy).slice(0, 80));
  ok("the biggest tidy detail fits the table's limit", Buffer.byteLength(JSON.stringify(T.tidyDetail({ text: "é".repeat(900), reason: "x".repeat(900), heard: "y".repeat(900) }))) < 2000);
  const ids = new Set(Array.from({ length: 200 }, (_, i) => T.newTryId(1_800_000_000_000 + i, Math.random())));
  ok("try ids are short and do not repeat", ids.size === 200 && [...ids].every((i) => i.length <= 40));
}

// ---------------------------------------------------------------- reading it
console.log("reading the record");
{
  let t = Date.parse("2026-12-10T12:00:00Z");
  const row = (try_id, step, detail = {}, extra = {}) => ({ user_id: T1, try_id, step, trigger: "phrase", class_id: null, session_id: null, happened_at: new Date((t += 1000)).toISOString(), detail, ...extra });
  const rows = [
    row("x", "listening", { mode: "phrase", mic: "Microphone (BOYALINK)", clipOn: true }, { trigger: null }),
    row("a", "heard"), row("a", "sent", {}, { class_id: "c1", session_id: "s1" }), row("a", "answer", { ok: true, intent: "award", heard: "add five to Bella" }), row("a", "saved", { text: "Bella +5 Participation" }),
    row("b", "heard"), row("b", "sent"), row("b", "answer", { ok: false, code: "no_attendance" }), row("b", "error", { text: "No child is marked present yet." }),
    row("c", "heard"), row("c", "not_sent", { reason: "not_teacher" }), row("c", "ignored", { text: "Heard HEC, but it did not sound like you." }),
    row("d", "heard"), row("d", "sent"), row("d", "answer", { ok: true, intent: "none", reason: "I did not catch a command." }), row("d", "ignored", { text: "I did not catch a command." }),
    row("e", "heard", {}, { trigger: "key" }), row("e", "sent", {}, { trigger: "key" }), row("e", "answer", { ok: true, intent: "award" }, { trigger: "key" }), row("e", "cancelled", { text: "Tom -5 Focus" }, { trigger: "key" }),
    row("f", "heard"), row("f", "sent"), row("f", "answer", { ok: false, code: "no_attendance" }),
    row("g", "heard"), row("g", "sent"), row("g", "answer", { ok: true, intent: "award" }), row("g", "saved", { text: "Bao +10 Reading" }), row("g", "undone", { text: "Bao +10 Reading" }),
    row("h", "heard"),
    // another teacher's try with the same id is a different try
    row("a", "heard", {}, { user_id: T2 }), row("a", "not_sent", { reason: "no_lesson" }, { user_id: T2 }),
  ];
  const sum = T.summariseTries(rows);
  const by = (id, u = T1) => sum.find((s) => s.tryId === id && s.userId === u);
  ok("one line a try, newest first, 'listening' is not a try", sum.length === 9 && sum[0].at > sum[sum.length - 1].at, String(sum.length));
  ok("saved, with the lesson it went to", by("a").outcome === "saved" && by("a").why === "Bella +5 Participation" && by("a").sessionId === "s1");
  ok("refused by the service: the register was not taken", by("b").outcome === "refused" && /register was not taken/.test(by("b").why) && by("f").outcome === "refused");
  ok("dropped on the device: did not sound like the teacher", by("c").outcome === "dropped" && /did not sound like the teacher/i.test(by("c").why));
  ok("not understood, with the service's reason", by("d").outcome === "not_understood" && by("d").why === "I did not catch a command.");
  ok("cancelled by the teacher (talk key)", by("e").outcome === "cancelled" && by("e").trigger === "key");
  ok("saved then undone counts as undone", by("g").outcome === "undone");
  ok("heard and nothing more", by("h").outcome === "open");
  ok("the same try id of another teacher is its own try", by("a", T2).outcome === "dropped" && /No lesson/.test(by("a", T2).why));
  const counts = T.countTries(sum);
  ok("counts: 9 tries, 1 saved; cancelled and undone are not misses", counts.tries === 9 && counts.saved === 1 && counts.reasons.reduce((a, r) => a + r.count, 0) === 6, JSON.stringify(counts));
  ok("the most frequent reason comes first", counts.reasons[0].count === 2 && /register/.test(counts.reasons[0].why));
  const w = T.triesWords(counts, 7);
  ok("Fix it: most commands missed, the top reason, and what to do", w.level === "act" && /1 of 9/.test(w.why) && /register was not taken yet \(2\)/.test(w.why) && /Take the register/.test(w.fix), JSON.stringify(w));
  const none = T.triesWords(T.countTries([]), 7);
  ok("Fix it: nothing tried says how to switch it on", none.level === "info" && /switch it On/.test(none.fix));
  const zero = T.triesWords({ tries: 3, saved: 0, reasons: [{ why: "No lesson open for points", count: 3 }] }, 1);
  ok("Fix it: tries but nothing saved needs a look, whatever the number", zero.level === "act" && /saved nothing/.test(zero.title) && /today/.test(zero.why) && /timetable/.test(zero.fix));
  const good = T.triesWords({ tries: 20, saved: 17, reasons: [{ why: "No command was understood", count: 3 }] }, 7);
  ok("Fix it: most saved is 'works', and still names the most frequent miss", good.level === "ok" && good.fix === null && /17 of 20/.test(good.why) && /\(3\)/.test(good.why));
}

// ---------------------------------------------------------------- wiring
console.log("wiring");
{
  const ctx = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
  ok("rows are written as the signed-in person, to the tries table", /from\("voice_point_tries"\)\.insert\(rows\.map\(\(r\) => \(\{ \.\.\.r, user_id: userId \}\)\)\)/.test(ctx));
  ok("every line the teacher sees is a step of the record", /setCommands\([\s\S]{0,160}track\(kind, \{ text \}\);/.test(ctx));
  ok("heard, not sent, sent and the answer are steps too", ['track("heard"', 'track("not_sent"', 'track("sent"', 'track("answer"', 'track("listening"'].every((s) => ctx.includes(s)));
  const sentBlock = (/track\("sent", \{[\s\S]*?\}\);/.exec(ctx) ?? [""])[0];
  ok("the 'sent' step carries numbers, never the clip", !/wav|audio|base64/i.test(sentBlock) && /durationMs/.test(sentBlock) && /quieterByDb/.test(sentBlock), sentBlock.slice(0, 60));
  ok("the words heard are kept only when a command was understood", ctx.includes('res.parse.intent !== "none" ? { heard: res.parse.heard } : { heardChars: (res.parse.heard ?? "").length }'));
  ok("what waits is sent when the page is hidden", /visibilityState === "hidden"\) void tl\.flush\(\)/.test(ctx) && ctx.includes('window.addEventListener("pagehide", leaving)'));
  const fix = readFileSync(resolve(repo, "src/components/admin/tabs/FixItTab.tsx"), "utf8");
  ok("Admin > Fix it shows the voice points line", fix.includes("<VoicePointsTries />"));
  const panel = readFileSync(resolve(repo, "src/components/admin/fixit/VoicePointsTries.tsx"), "utf8");
  ok("the panel says nothing until the table is there", /if \(error\) return null;/.test(panel) && /q\.data == null\) return null;/.test(panel));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
