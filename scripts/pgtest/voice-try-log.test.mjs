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
//
// 11 Dec 2026 (the owner pasted Fix it: "6 of 13 voice commands were saved ... the listening service failed (2).
// What to do: Check the internet connection in the classroom"). The record was right about the 13 tries and wrong
// in what it made of them. Holds now:
//   - a try when no lesson was open, a talk key press with nothing said and a "yes" to a card are not misses;
//   - "the listening service was too slow" is told apart from "failed" and "could not be reached", and only the
//     last one sends anybody to check the classroom's internet;
//   - the verdict is on the tries made since the last change to voice points (TRY_RULES on the "heard" row);
//   - each step names its own try, so a command said during the countdown of the one before does not take its "saved";
//   - the "listening" rows say how long it listened, how much speech it heard and how often a spoken command;
//   - the 13 tries of 10 Dec 2026 themselves, as a fixture.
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
  ok("refused by the service: no child is on the register", by("b").outcome === "refused" && /No child is on this lesson's register/.test(by("b").why) && by("f").outcome === "refused");
  ok("dropped on the device: did not sound like the teacher", by("c").outcome === "dropped" && /did not sound like the teacher/i.test(by("c").why));
  ok("not understood, with the service's reason", by("d").outcome === "not_understood" && by("d").why === "I did not catch a command.");
  ok("cancelled by the teacher (talk key)", by("e").outcome === "cancelled" && by("e").trigger === "key");
  ok("saved then undone counts as undone", by("g").outcome === "undone");
  ok("heard and nothing more", by("h").outcome === "open");
  ok("the same try id of another teacher is its own try", by("a", T2).outcome === "dropped" && /No lesson/.test(by("a", T2).why));
  const counts = T.countTries(sum);
  ok("counts: 8 tries, 1 saved; cancelled and undone are not misses; the try outside a lesson is counted apart", counts.tries === 8 && counts.saved === 1 && counts.outside === 1 && counts.reasons.reduce((a, r) => a + r.count, 0) === 5, JSON.stringify(counts));
  ok("the most frequent reason comes first", counts.reasons[0].count === 2 && /register/.test(counts.reasons[0].why));
  const w = T.triesWords(counts, 7);
  ok("Fix it: most commands missed, the top reason, and what to do", w.level === "act" && /misses most/.test(w.title) && /1 of 8/.test(w.why) && /no child is on this lesson's register \(2\)/.test(w.why) && /1 more was tried when no lesson was open/.test(w.why) && /children enrolled/.test(w.fix), JSON.stringify(w));
  const none = T.triesWords(T.countTries([]), 7);
  ok("Fix it: nothing tried says how to switch it on", none.level === "info" && /switch it On/.test(none.fix));
  const zero = T.triesWords({ tries: 3, saved: 0, outside: 0, reasons: [{ why: "The lesson is not open for points", count: 3 }] }, 1);
  ok("Fix it: tries but nothing saved needs a look, whatever the number", zero.level === "act" && /saved nothing/.test(zero.title) && /today/.test(zero.why) && /timetable/.test(zero.fix));
  const good = T.triesWords({ tries: 20, saved: 17, outside: 0, reasons: [{ why: "No command was understood", count: 3 }] }, 7);
  ok("Fix it: most saved is 'works', and still names the most frequent miss", good.level === "ok" && good.fix === null && /17 of 20/.test(good.why) && /\(3\)/.test(good.why));
  const some = T.triesWords({ tries: 10, saved: 6, outside: 2, reasons: [{ why: "The listening service was too slow", count: 2 }] }, 7);
  ok("Fix it: 6 of 10 is 'misses some', not 'most', and not 'works'", some.level === "act" && /misses some/.test(some.title) && /6 of 10/.test(some.why) && /2 more were tried when no lesson was open/.test(some.why), JSON.stringify(some));
  ok("a slow listening service does not send anybody to check the classroom's internet", !/internet/i.test(some.fix) && /Nothing to do in the classroom/.test(some.fix));
  const cut = T.triesWords({ tries: 6, saved: 1, outside: 0, reasons: [{ why: "The listening service could not be reached", count: 5 }] }, 7);
  ok("only 'could not be reached' does", /internet connection/.test(cut.fix));
  const few = T.triesWords({ tries: 3, saved: 2, outside: 0, reasons: [{ why: "No command was understood", count: 1 }] }, 7);
  ok("under five tries one miss is not a verdict", few.level === "ok");
  const out = T.triesWords({ tries: 0, saved: 0, outside: 2, reasons: [] }, 7);
  ok("tries only outside lessons: said plainly, nothing 'needs a look'", out.level === "info" && /only tried outside lessons/.test(out.title) && /10 minutes before/.test(out.fix));
}

// ---------------------------------------------------------------- what is not a miss, and why the service failed
console.log("what is not a miss; slow is not broken");
{
  let t = Date.parse("2026-12-11T12:00:00Z");
  const row = (try_id, step, detail = {}, trigger = "button") => ({ user_id: T1, try_id, step, trigger, class_id: null, session_id: null, happened_at: new Date((t += 1000)).toISOString(), detail });
  const rows = [
    row("n1", "heard", { v: 2 }), row("n1", "not_sent", { reason: "no_lesson", atPress: true }),
    row("n2", "heard", { v: 2 }), row("n2", "not_sent", { reason: "nothing_said" }),
    row("n3", "heard", { v: 2 }, "phrase"), row("n3", "sent", {}, "phrase"), row("n3", "answer", { ok: true, intent: "confirm", confidence: "high" }, "phrase"),
    row("n4", "heard", { v: 2 }), row("n4", "not_sent", { reason: "busy", atPress: true }),
    row("s1", "heard", { v: 2 }), row("s1", "sent"), row("s1", "answer", { ok: false, code: "model_failed", why: "timeout", asks: 3, ms: 11400 }), row("s1", "error", { text: "The listening service was too slow just now, so nothing was done. Please say it again." }),
    row("s2", "heard", { v: 2 }), row("s2", "sent"), row("s2", "answer", { ok: false, code: "model_failed", why: "http_503", asks: 3 }), row("s2", "error", { text: "x" }),
    row("s3", "heard", { v: 2 }), row("s3", "sent"), row("s3", "answer", { ok: false, code: "model_failed", why: "cut_off", asks: 3 }),
    row("s4", "heard", { v: 2 }), row("s4", "sent"), row("s4", "answer", { ok: false, code: "unreachable" }),
    row("s5", "heard"), row("s5", "sent"), row("s5", "answer", { ok: false, code: "model_failed" }),
  ];
  const sum = T.summariseTries(rows);
  const by = (id) => sum.find((x) => x.tryId === id);
  ok("no lesson open: listed, not counted", by("n1").outcome === "dropped" && by("n1").counts === false);
  ok("the talk key and nothing said: not counted", by("n2").counts === false && /nothing said/i.test(by("n2").why));
  ok("'HEC yes' to a card: not a try of its own", by("n3").counts === false && /yes/i.test(by("n3").why));
  ok("a press while the last command was still being worked on IS a miss", by("n4").counts === true && /Still working/.test(by("n4").why));
  {
    const u = T.summariseTries([
      row("u1", "heard", { v: 2 }, "phrase"), row("u1", "sent", {}, "phrase"), row("u1", "answer", { ok: true, intent: "undo", confidence: "high" }, "phrase"), row("u1", "undone", { text: "Bella +5 Speaking" }, "phrase"),
      row("u2", "undone", { text: "Tom +5 Speaking" }, null),
      row("u3", "heard", { v: 2 }, "phrase"), row("u3", "sent", {}, "phrase"), row("u3", "answer", { ok: true, intent: "undo", confidence: "high" }, "phrase"), row("u3", "ignored", { text: "Undo: nothing to undo" }, "phrase"),
    ]);
    ok("'HEC undo' and a tap on Undo are listed, and are not awards that failed to save", u.length === 3 && u.every((x) => x.counts === false) && u.find((x) => x.tryId === "u1").outcome === "undone" && T.countTries(u).tries === 0);
  }
  ok("no answer in time reads 'too slow'", by("s1").outcome === "refused" && by("s1").why === "The listening service was too slow");
  ok("an error from the service reads 'failed'", by("s2").why === "The listening service failed");
  ok("a cut-off answer reads 'no usable answer'", /no usable answer/.test(by("s3").why));
  ok("no connection reads 'could not be reached'", /could not be reached/.test(by("s4").why));
  ok("a row from before the reason was recorded still reads 'failed'", by("s5").why === "The listening service failed" && by("s5").v === 1 && by("s1").v === 2);
  const c = T.countTries(sum);
  ok("counted: six commands, none saved, one outside a lesson", c.tries === 6 && c.saved === 0 && c.outside === 1, JSON.stringify(c));
}

// ---------------------------------------------------------------- the 13 tries of 10 Dec 2026
console.log("the tries of 10 Dec 2026, and the verdict since the update");
{
  let t = Date.parse("2026-12-10T09:11:00Z");
  const R = [];
  const add = (id, step, detail = {}) => R.push({ user_id: T1, try_id: id, step, trigger: step === "listening" ? null : "button", class_id: null, session_id: null, happened_at: new Date((t += 900)).toISOString(), detail });
  const savedTry = (id, text) => { add(id, "heard"); add(id, "sent", { durationMs: 2400 }); add(id, "answer", { ok: true, intent: "award", ms: 5200, confidence: "high" }); add(id, "saved", { text }); };
  add("l1", "listening", { mode: "phrase", mic: "Microphone Array (Realtek(R) Audio)", clipOn: false });
  for (const id of ["o1", "o2"]) { add(id, "heard"); add(id, "not_sent", { reason: "no_lesson", durationMs: 5124 }); add(id, "ignored", { text: "You have no lesson today yet, so I did nothing." }); }
  savedTry("a", "famous +20 Speaking"); savedTry("b", "Cherry +20 Speaking"); savedTry("c", "Robot +10 Speaking");
  add("d", "heard"); add("d", "sent", { durationMs: 4195 }); add("d", "answer", { ok: true, intent: "none", reason: "I could not understand that. Please say it again.", heardChars: 0 }); add("d", "ignored", { text: "I could not understand that. Please say it again." });
  add("e", "heard"); add("e", "not_sent", { reason: "nothing_said" });
  savedTry("f", "Brian +20 Speaking");
  add("g", "heard"); add("g", "sent", { durationMs: 2835 }); add("g", "answer", { ok: false, code: "model_failed" }); add("g", "error", { text: "I could not understand that just now. Please say it again." });
  add("h", "heard"); add("h", "not_sent", { reason: "too_short", durationMs: 485 }); add("h", "ignored", { text: "Heard HEC, then nothing I could use" });
  savedTry("i", "Baby Chicken +20 Speaking");
  add("j", "heard"); add("j", "sent", { durationMs: 955 }); add("j", "answer", { ok: false, code: "model_failed" }); add("j", "error", { text: "I could not understand that just now. Please say it again." });
  savedTry("k", "Cute Baby +100 Speaking");
  const sum = T.summariseTries(R);
  const c = T.countTries(sum);
  ok("13 tries: 10 were commands in a lesson, 6 saved; 2 were before the day's first lesson, 1 was a press with nothing said",
    sum.length === 13 && c.tries === 10 && c.saved === 6 && c.outside === 2 && sum.filter((x) => !x.counts).length === 3, JSON.stringify(c));
  ok("why the four were missed: the service (2), too short (1), not understood (1)", c.reasons[0].count === 2 && /listening service failed/.test(c.reasons[0].why) && c.reasons.length === 3);
  ok("all of them are from before the update", sum.every((x) => x.v === 1) && T.TRY_RULES === 3);

  const since = T.triesWordsSince(sum, 7);
  ok("Fix it, after the update and before any new try: nothing to judge yet, and what was before",
    since.level === "info" && /No voice command was tried since the update of 1 Jan 2027/.test(since.title) && /Before the update of 1 Jan 2027: 6 of 10 were saved, most often: the listening service failed \(2\)/.test(since.why) && /next lesson/.test(since.fix), JSON.stringify(since));

  // new tries under the new rules
  const fresh = (id, ok_) => { R.push({ user_id: T1, try_id: id, step: "heard", trigger: "phrase", class_id: null, session_id: null, happened_at: new Date((t += 900)).toISOString(), detail: { v: T.TRY_RULES } }); R.push({ user_id: T1, try_id: id, step: ok_ ? "saved" : "error", trigger: "phrase", class_id: null, session_id: null, happened_at: new Date((t += 900)).toISOString(), detail: { text: ok_ ? "Bella +5 Speaking" : "x" } }); };
  for (let i = 0; i < 9; i++) fresh(`n${i}`, true);
  fresh("n9", false);
  const now = T.triesWordsSince(T.summariseTries(R), 7);
  ok("with new tries the verdict is theirs alone: 9 of 10, works", now.level === "ok" && /9 of 10 voice commands were saved/.test(now.why) && /Counted since the update of 1 Jan 2027/.test(now.why) && /Before the update of 1 Jan 2027: 6 of 10/.test(now.why), JSON.stringify(now));
  const onlyNew = T.triesWordsSince(T.summariseTries(R).filter((x) => x.v >= T.TRY_RULES), 7);
  ok("with no older try in the window nothing is said about an update", onlyNew.level === "ok" && !/update/.test(onlyNew.why));
}

// ---------------------------------------------------------------- the listening record
console.log("the listening record");
{
  const beat = (detail) => ({ user_id: T1, try_id: "L", step: "listening", trigger: null, class_id: null, session_id: null, happened_at: "2026-12-11T12:00:00Z", detail });
  const none = T.sumListening([beat({ mode: "phrase", mic: "Microphone (BOYALINK)" })]);
  ok("a start row alone is no beat: nothing to say", none.mins === 0 && T.listeningWords(none) === null);
  const sum = T.sumListening([
    beat({ mode: "phrase" }),
    beat({ beat: true, mins: 15, speechS: 400, hits: 2, lessonNow: true }),
    beat({ beat: true, mins: 15, speechS: 380, hits: 1, lessonNow: true }),
    beat({ beat: true, mins: 15, speechS: 20, hits: 0, lessonNow: false }),
    { ...beat({ beat: true, mins: 99 }), step: "heard" },
  ]);
  ok("beats add up: minutes, speech, spoken commands heard", sum.mins === 45 && sum.speechS === 800 && sum.hits === 3 && sum.deafMins === 0, JSON.stringify(sum));
  ok("one sentence for Fix it", T.listeningWords(sum) === "It listened for 45 minutes, heard 13 minutes of speech and heard a spoken HEC command 3 times.", T.listeningWords(sum));
  const deaf = T.sumListening([beat({ beat: true, mins: 15, speechS: 0, hits: 0, lessonNow: true }), beat({ beat: true, mins: 15, speechS: 2, hits: 0, lessonNow: true }), beat({ beat: true, mins: 90, speechS: 0, hits: 0, lessonNow: false })]);
  ok("a lesson in which its microphone heard almost nobody is named, and never hearing HEC is said", deaf.deafMins === 30 && /never heard "HEC add \.\.\." said/.test(T.listeningWords(deaf)) && /check which microphone it uses/.test(T.listeningWords(deaf)) && /2 hours/.test(T.listeningWords(deaf)), T.listeningWords(deaf));
  const part = T.sumListening([beat({ beat: true, mins: 15, speechS: 0, hits: 0, lessonNow: true, partial: true })]);
  ok("a note cut short by a restart of the listener is not called deaf", part.deafMins === 0 && part.mins === 15);
}

// ---------------------------------------------------------------- wiring
console.log("wiring");
{
  const ctx = readFileSync(resolve(repo, "src/contexts/VoiceAwardContext.tsx"), "utf8");
  ok("rows are written as the signed-in person, to the tries table", /from\("voice_point_tries"\)\.insert\(rows\.map\(\(r\) => \(\{ \.\.\.r, user_id: userId \}\)\)\)/.test(ctx));
  ok("every line the teacher sees is a step of the record", /setCommands\([\s\S]{0,160}track\(kind, \{ text, \.\.\.\(more \?\? \{\}\) \}, of\);/.test(ctx));
  ok("heard, not sent, sent and the answer are steps too", ['track("heard"', 'track("not_sent"', 'track("sent"', 'track("answer"', 'track("listening"'].every((s) => ctx.includes(s)));
  const sentBlock = (/track\("sent", \{[\s\S]*?\}, mine\);/.exec(ctx) ?? [""])[0];
  ok("the 'sent' step carries numbers, never the clip", !/wav|audio|base64/i.test(sentBlock) && /durationMs/.test(sentBlock) && /quieterByDb/.test(sentBlock), sentBlock.slice(0, 60));
  ok("the words heard are kept only when a command was understood", ctx.includes('res.parse.intent !== "none" ? { heard: res.parse.heard } : { heardChars: (res.parse.heard ?? "").length }'));
  ok("what waits is sent when the page is hidden", /visibilityState === "hidden"\) void tl\.flush\(\)/.test(ctx) && ctx.includes('window.addEventListener("pagehide", leaving)'));
  // 11 Dec 2026
  ok("a step names its own try: the answer, the card and its save or cancel", /track\("answer", \{[\s\S]*?\}, mine\);/.test(ctx) && ctx.includes('log("saved", cardTitle(a), c.tryInfo);') && ctx.includes("...(tryInfo ? { tryInfo } : {}),") && ctx.includes("tryInfo: mine, waitedMs: Date.now() - sentAt"));
  ok("the try is taken before anything is awaited", /let mine: TryInfo = tryRef\.current;\s*if \(busyRef\.current === "asking"\)/.test(ctx));
  ok("a 'listening' row never becomes the try in hand", !/tryRef\.current = \{ id: newTryId\(\), trigger: null/.test(ctx.slice(ctx.indexOf("const beginStart"))));
  ok("'heard' carries the version of the rules", /track\("heard", \{ phrase: info\.phrase, phraseProb: info\.prob,.* v: TRY_RULES \}\);/.test(ctx));
  ok("the answer row says how the ask went, and a failure why", ctx.includes("askMs: res.svc.askMs") && ctx.includes("why: bad.why, asks: bad.tries"));
  ok("Talk with no lesson open says so at the press, and the press is in the record", /if \(rows && !lessonsOpenForPoints\(rows, hanoiNow\(\)\)\.length\) \{\s*pressOnly\("no_lesson", NO_LESSON_SENTENCE, "error"\);/.test(ctx) && ctx.includes('track("not_sent", { reason, atPress: true }, t);'));
  ok("a press while the last command is being worked on is in the record too", ctx.includes('pressOnly("busy", "Still working on the last command.", "info");'));
  ok("while it listens, a row every 15 minutes says what it heard, in counts", /LISTEN_BEAT_MS = 15 \* 60_000/.test(ctx) && /\{ beat: true, mins, speechS, hits, hitsUnused, dropped,/.test(ctx) && ctx.includes("window.setInterval(noteListening, LISTEN_BEAT_MS)"));
  ok("nothing is written about a silent room outside lessons", ctx.includes("if (mins < 1 || (speechS < 1 && !hits && !lessonNow)) return;"));
  ok("an undo and what the voice learnt name their own try", ctx.includes("void doUndo(asked.sessionId, mine);") && ctx.includes("void learnVoice(c.learn, c.tryInfo);") && ctx.includes('log("undone", cardTitle(found), of);'));
  const fix = readFileSync(resolve(repo, "src/components/admin/tabs/FixItTab.tsx"), "utf8");
  ok("Admin > Fix it shows the voice points line", fix.includes("<VoicePointsTries />"));
  const panel = readFileSync(resolve(repo, "src/components/admin/fixit/VoicePointsTries.tsx"), "utf8");
  ok("the panel says nothing until the table is there", /if \(error\) return null;/.test(panel) && /q\.data == null\) return null;/.test(panel));
  ok("the panel judges by the tries since the last update and says what it heard", panel.includes("triesWordsSince(tries, DAYS)") && panel.includes("listeningWords(sumListening(q.data.rows))"));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
