// The hand-checked test set for naming by voice: supabase/migrations/20261211213000_voice_gold_set.sql
// (owner, 11 Dec 2026, the outside review: 300 turns, two people, 99 % of the names right and none wrong).
//
// Runs the real recorder + lesson monitor + voiceprint chain in an in-process Postgres, then this migration, and holds:
//   - it installs, and a second time; the tables have row level security and NO policy; anon can call nothing;
//   - only an admin calls any of it (a teacher, a parent and a signed-out caller are refused everywhere);
//   - adding turns: counts only; refuses a bad mic, length, stratum, unknown recording, deleted audio, a lesson with
//     no report, a mic time that does not fit; the same turn twice is "already";
//   - the next turn: never one the caller answered, never one with two answers, one-answer turns first; the card has
//     the lesson's offset, the mic's own time and the consenting children of the class on that date only;
//   - an answer: the kinds; "a child" must be an enrolled, consenting child of that class; children are ticked only
//     for "several"; an answer can change only while it is the only one; nobody learns whether they agreed;
//   - two equal answers are final ("agreed"); two "several" agree whatever was ticked and the ticks are joined;
//   - two different answers are disputed: only someone who gave neither sees them (without who gave which) and
//     decides; the decision is final and cannot be changed; a labeller of the turn cannot decide it;
//   - audio that is deleted closes the turn for answers; progress still counts it;
//   - the export is the final turns only; progress is numbers only.
// Everybody below is made up.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "20261211213000_voice_gold_set"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: voice-gold-set.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
// jsonb comes back with its keys in its own order: compare with the keys sorted.
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// The stand-in for production's tables is the voice roll call suite's own (one copy to keep right).
const sibling = readFileSync(resolve(here, "voice-roll-call.test.mjs"), "utf8");
const at = sibling.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sibling.slice(at, sibling.indexOf("\n`;", at));
if (!PRELUDE.includes("CREATE ROLE") || !PRELUDE.includes("enrollments")) { console.log("could not read the prelude of voice-roll-call.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2)) await db.exec(readFileSync(f, "utf8"));
{
  let again = null;
  try { await db.exec(readFileSync(CHAIN[CHAIN.length - 1], "utf8")); } catch (e) { again = e.message; }
  ok("installs on the real chain, and a second time", again === null, again ?? "");
}

console.log("=== tables and grants ===");
{
  eq("both tables have row level security", (await q(`SELECT relrowsecurity r FROM pg_class WHERE oid IN ('public.voice_gold_turns'::regclass, 'public.voice_gold_labels'::regclass)`)).map((r) => r.r), [true, true]);
  eq("and no policy at all", (await q(`SELECT policyname FROM pg_policies WHERE tablename IN ('voice_gold_turns', 'voice_gold_labels')`)).length, 0);
  const FNS = ["voice_gold_add_turns(jsonb)", "voice_gold_next()", "voice_gold_label(uuid,text,uuid,uuid[])", "voice_gold_third_next()",
    "voice_gold_decide(uuid,text,uuid,uuid[])", "voice_gold_progress()", "voice_gold_export()"];
  const ex = async (role, f) => (await one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`])).x;
  eq("every function: authenticated yes, anon no", await Promise.all(FNS.map(async (f) => [await ex("authenticated", f), await ex("anon", f)])), FNS.map(() => [true, false]));
  const HELPERS = ["voice_gold__state(uuid)", "voice_gold__children(uuid)", "voice_gold__card(uuid)", "voice_gold__open_to_me(uuid)"];
  eq("the helpers cannot be called from outside", await Promise.all(HELPERS.map(async (f) => [await ex("authenticated", f), await ex("anon", f)])), HELPERS.map(() => [false, false]));
}

// ---------------------------------------------------------------- people, classes, children, lessons
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN_A = U(1), ADMIN_B = U(2), ADMIN_C = U(3), TEACHER = U(4), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN_A, ADMIN_B, ADMIN_C, TEACHER, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'admin'),($4,'teacher'),($5,'family')`, [ADMIN_A, ADMIN_B, ADMIN_C, TEACHER, PARENT]);
const tMine = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [TEACHER])).id;
const CLASS_A = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Class A', $1) RETURNING id`, [tMine])).id;
const CLASS_B = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Class B', $1) RETURNING id`, [tMine])).id;
const kid = async (name, cls, start = "2026-01-01", end = null) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date) VALUES ($1,$2,$3,$4)`, [id, cls, start, end]);
  return id;
};
const K1 = await kid("Child One", CLASS_A), K2 = await kid("Child Two", CLASS_A), K_NO = await kid("Child No Consent", CLASS_A);
const K_LEFT = await kid("Child Left", CLASS_A, "2026-01-01", "2026-01-02"), K_B = await kid("Child Of B", CLASS_B);
const K_OUT = await kid("Child Withdrawn", CLASS_A);
await q(`INSERT INTO public.lesson_monitor_voiceprint_consents (student_id, status, note, recorded_by) VALUES
  ($1,'granted','form',$6),($2,'granted','form',$6),($3,'granted','form',$6),($4,'granted','form',$6),($5,'withdrawn','form',$6)`,
  [K1, K2, K_LEFT, K_B, K_OUT, ADMIN_A]);
const lessonOf = async (cls) => (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '16:15','17:45') RETURNING id`, [cls, tMine])).id;
const raw = async (s, p) => { await db.exec(`SET session_replication_role = replica`); try { return await q(s, p); } finally { await db.exec(`SET session_replication_role = origin`); } };
const recording = async (cls, lesson) => (await raw(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id,
  session_date, scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec,
  clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
  VALUES ($1,$2,$2,CURRENT_DATE, now() - interval '3 h', now() - interval '90 min', now() - interval '4 h', now() - interval '1 h', 'complete', 'opus-webm', 6000000,
  100, 5000, 600000, 0.5, $3, now() + interval '30 days', now() - interval '3 h', 0) RETURNING id`, [cls, lesson, TEACHER]))[0].id;
const report = (rec, cls, lesson, offset) => raw(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date, teacher_user_id, made_by, job_version, body)
  VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,'test',$6::jsonb)`, [rec, cls, lesson, TEACHER, ADMIN_A, JSON.stringify({ lesson: { offset_s: offset, duration_s: 5400 }, lines: [] })]);
const LESSON = await lessonOf(CLASS_A), REC = await recording(CLASS_A, LESSON);
await report(REC, CLASS_A, LESSON, 299.5);
const REC_NO_REPORT = await recording(CLASS_A, await lessonOf(CLASS_A));
const REC_GONE = await recording(CLASS_B, await lessonOf(CLASS_B));
await report(REC_GONE, CLASS_B, null, 0);
await raw(`UPDATE public.class_recordings SET audio_deleted_at = now() WHERE id = $1`, [REC_GONE]);

async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const call = async (uid, f, args = [], role) => {
  const ph = args.map((_, i) => `$${i + 1}`).join(", ");
  return (await as(uid, () => db.query(`SELECT public.${f}(${ph}) v`, args), role)).rows[0].v;
};
const tryCall = async (uid, f, args = [], role) => { try { await call(uid, f, args, role); return null; } catch (e) { return e.message; } };
const turn = (a, e, mic = "mic1", stratum = "one_child_mic", extra = {}) => ({ rec: REC, mic, a, e, stratum, ...extra });
const add = (uid, turns) => call(uid, "voice_gold_add_turns", [JSON.stringify(turns)]);
const idOf = async (a) => (await one(`SELECT id FROM public.voice_gold_turns WHERE recording_id = $1 AND a_s = $2`, [REC, a])).id;
const label = (uid, t, kind, student = null, among = null) => tryCall(uid, "voice_gold_label", [t, kind, student, among]);
const decide = (uid, t, kind, student = null, among = null) => tryCall(uid, "voice_gold_decide", [t, kind, student, among]);
const stateOf = async (t) => one(`SELECT state, kind, student_id, how, among FROM public.voice_gold__state($1)`, [t]);

console.log("=== admins only ===");
for (const [who, uid] of [["a teacher", TEACHER], ["a parent", PARENT], ["a signed-out caller", null]]) {
  const msgs = [await tryCall(uid, "voice_gold_add_turns", ["[]"]), await tryCall(uid, "voice_gold_next"), await tryCall(uid, "voice_gold_third_next"),
    await tryCall(uid, "voice_gold_progress"), await tryCall(uid, "voice_gold_label", [U(9), "teacher", null, null]),
    await tryCall(uid, "voice_gold_decide", [U(9), "teacher", null, null])];
  ok(`${who} is refused everywhere`, msgs.every((m) => m !== null && /Admins only/.test(m)), JSON.stringify(msgs));
  let ex = null;
  try { await as(uid, () => db.query(`SELECT * FROM public.voice_gold_export()`)); } catch (e) { ex = e.message; }
  refused(`${who} cannot export`, ex, /Admins only/);
}
refused("anon cannot call it at all", await tryCall(null, "voice_gold_progress", [], "anon"), /permission denied/);
eq("a teacher reads no row of either table", [(await as(TEACHER, () => db.query(`SELECT * FROM public.voice_gold_turns`))).rows.length,
  (await as(TEACHER, () => db.query(`SELECT * FROM public.voice_gold_labels`))).rows.length], [0, 0]);

console.log("=== adding turns ===");
eq("an empty list adds nothing", await add(ADMIN_A, []), { added: 0, already: 0, refused: {} });
{
  const r = await add(ADMIN_A, [
    turn(100, 103.5, "mic1", "one_child_mic", { ma: 2301.7, me: 2305.2 }), turn(200, 202), turn(300, 301, "mic2", "short"), turn(400, 404, "mic3", "shared_mic"),
    turn(500, 503, "mic4", "many_mic"), turn(600, 603, "mic1", "teacher_near"), turn(700, 703, "mic2", "low_lead"), turn(800, 803),
    turn(100, 103.5, "mic1", "one_child_mic"),                                   // the same turn again
    turn(900, 903, "mic9"), turn(900, 903, "room"),                              // not a child's mic
    turn(900, 900.2), turn(900, 940), turn(-1, 2),                               // too short, too long, before the lesson
    turn(900, 903, "mic1", "easy"),                                              // unknown stratum
    { ...turn(900, 903), rec: U(8) },                                            // no such recording
    { ...turn(900, 903), rec: REC_GONE }, { ...turn(900, 903), rec: REC_NO_REPORT },
    turn(900, 903, "mic1", "other", { ma: 10 }), turn(910, 913, "mic1", "other", { ma: 10, me: 20 }),   // mic time: half given, wrong length
    { rec: "not-a-uuid", mic: "mic1", a: 1, e: 3 }, { mic: "mic1" }, "a string",
  ]);
  eq("counts only: added, already, refused by reason", r,
    { added: 8, already: 1, refused: { mic: 2, length: 3, stratum: 1, no_recording: 1, audio_gone: 1, no_report: 1, mic_time: 2, not_readable: 3 } });
  eq("eight turns are stored", Number((await one(`SELECT count(*) n FROM public.voice_gold_turns`)).n), 8);
  eq("with the mic's own time where it was given", await one(`SELECT mic_a_s::float a, mic_e_s::float e FROM public.voice_gold_turns WHERE a_s = 100`), { a: 2301.7, e: 2305.2 });
}
refused("more than 2000 in one call is refused", await tryCall(ADMIN_A, "voice_gold_add_turns", [JSON.stringify(Array.from({ length: 2001 }, (_, i) => turn(i, i + 1)))]), /At most 2000/);
refused("something that is not a list is refused", await tryCall(ADMIN_A, "voice_gold_add_turns", ['{"rec":1}']), /must be a list/);

console.log("=== the next turn and its card ===");
const T100 = await idOf(100), T200 = await idOf(200), T300 = await idOf(300), T400 = await idOf(400), T500 = await idOf(500), T600 = await idOf(600);
{
  const { turn: c } = await call(ADMIN_A, "voice_gold_next");
  ok("an admin gets a turn", !!c && typeof c.id === "string");
  eq("the card: lesson, mic, times, the report's offset", [c.recording_id, c.session_id, c.class_name, typeof c.session_date, Number(c.offset_s), Number(c.duration_s), /^mic[1-4]$/.test(c.mic)],
    [REC, LESSON, "Class A", "string", 299.5, 5400, true]);
  eq("its children: enrolled on the lesson's date with consent granted, by name; nobody else",
    c.children, [{ id: K1, name: "Child One" }, { id: K2, name: "Child Two" }]);
  eq("nothing of anyone's answer is on the card", Object.keys(c).sort(),
    ["a_s", "children", "class_name", "duration_s", "e_s", "id", "mic", "mic_a_s", "mic_e_s", "offset_s", "recording_id", "session_date", "session_id"]);
  const again = (await call(ADMIN_A, "voice_gold_next")).turn;
  eq("the order is fixed for one person", again.id, c.id);
}

console.log("=== answers ===");
refused("an unknown answer", await label(ADMIN_A, T100, "maybe"), /Unknown answer/);
refused("'a child' needs the child", await label(ADMIN_A, T100, "child"), /Choose the child/);
refused("another answer takes no child", await label(ADMIN_A, T100, "teacher", K1), /Choose the child/);
refused("a child without voiceprint consent cannot be named", await label(ADMIN_A, T100, "child", K_NO), /not in this lesson's class with voiceprint consent/);
refused("nor one whose consent was withdrawn", await label(ADMIN_A, T100, "child", K_OUT), /voiceprint consent/);
refused("nor one who left before the lesson", await label(ADMIN_A, T100, "child", K_LEFT), /voiceprint consent/);
refused("nor a child of another class", await label(ADMIN_A, T100, "child", K_B), /voiceprint consent/);
refused("children are ticked only for several", await label(ADMIN_A, T100, "teacher", null, [K1]), /only for several/);
refused("a ticked child must be eligible too", await label(ADMIN_A, T100, "several", null, [K1, K_NO]), /ticked child/);
refused("a turn that is not there", await label(ADMIN_A, U(9), "teacher"), /cannot be answered/);

eq("the first answer is taken", await label(ADMIN_A, T100, "child", K1), null);
eq("and says nothing but ok", await call(ADMIN_A, "voice_gold_label", [T100, "child", K2, null]), { ok: true });
eq("it could be changed while it was the only one", (await stateOf(T100)).state, "one");
eq("... and it is stored once", await q(`SELECT kind, student_id FROM public.voice_gold_labels WHERE turn_id = $1`, [T100]), [{ kind: "child", student_id: K2 }]);
eq("change it back", await label(ADMIN_A, T100, "child", K1), null);
{
  const mine = [];
  for (let i = 0; i < 12; i++) { const t = (await call(ADMIN_A, "voice_gold_next")).turn; if (t) mine.push(t.id); }
  ok("the person who answered a turn is never offered it again", !mine.includes(T100), JSON.stringify(mine));
  eq("the second person gets the one-answer turn first", (await call(ADMIN_B, "voice_gold_next")).turn.id, T100);
}
eq("the second person agrees", await call(ADMIN_B, "voice_gold_label", [T100, "child", K1, null]), { ok: true });
eq("two equal answers are final", await stateOf(T100), { state: "final", kind: "child", student_id: K1, how: "agreed", among: [] });
refused("the first answer can no longer be changed", await label(ADMIN_A, T100, "teacher"), /can no longer be changed/);
refused("nor the second", await label(ADMIN_B, T100, "teacher"), /can no longer be changed/);
refused("a third person cannot add an answer to it", await label(ADMIN_C, T100, "teacher"), /already has two answers/);
ok("it is offered to nobody any more", !(await Promise.all([ADMIN_A, ADMIN_B, ADMIN_C].map(async (u) => (await call(u, "voice_gold_next")).turn?.id))).includes(T100));
refused("an agreed turn needs no third look", await decide(ADMIN_C, T100, "teacher"), /two different answers/);

console.log("=== several at once ===");
eq("one ticks a child", await label(ADMIN_A, T400, "several", null, [K2, K2]), null);
eq("the other ticks nobody", await label(ADMIN_B, T400, "several"), null);
eq("they agree, and the ticks are joined", await stateOf(T400), { state: "final", kind: "several", student_id: null, how: "agreed", among: [K2] });

console.log("=== two different answers: the third look ===");
eq("A says a child", await label(ADMIN_A, T200, "child", K1), null);
eq("B says the teacher (and learns nothing)", await call(ADMIN_B, "voice_gold_label", [T200, "teacher", null, null]), { ok: true });
eq("the turn is disputed and final for nobody", await stateOf(T200), { state: "disputed", kind: null, student_id: null, how: null, among: [] });
eq("neither of the two is shown it for a third look", [(await call(ADMIN_A, "voice_gold_third_next")).turn, (await call(ADMIN_B, "voice_gold_third_next")).turn], [null, null]);
refused("and neither can decide it", await decide(ADMIN_A, T200, "child", K1), /someone who did not answer/);
{
  const d = await call(ADMIN_C, "voice_gold_third_next");
  eq("someone who gave neither answer sees the turn", d.turn.id, T200);
  eq("and the two answers, without who gave which", d.answers, [{ kind: "child", student_id: K1, among: [] }, { kind: "teacher", student_id: null, among: [] }]);
  ok("no person's id is in it", !JSON.stringify(d).includes(ADMIN_A) && !JSON.stringify(d).includes(ADMIN_B));
}
refused("the third look holds the same rules for a child", await decide(ADMIN_C, T200, "child", K_NO), /voiceprint consent/);
eq("the third look decides", await call(ADMIN_C, "voice_gold_decide", [T200, "child", K1, null]), { ok: true });
eq("the turn is final by the third look", await stateOf(T200), { state: "final", kind: "child", student_id: K1, how: "third", among: [] });
refused("it cannot be decided twice", await decide(ADMIN_C, T200, "teacher"), /two different answers/);
refused("nor answered again", await label(ADMIN_A, T200, "teacher"), /decided/);
eq("nothing is left for a third look", (await call(ADMIN_C, "voice_gold_third_next")).turn, null);

console.log("=== the other kinds; audio that is gone ===");
eq("not speech, twice", [await label(ADMIN_A, T300, "not_speech"), await label(ADMIN_B, T300, "not_speech")], [null, null]);
eq("a child without consent: no name is stored", [await label(ADMIN_A, T500, "no_consent_child"), await label(ADMIN_C, T500, "no_consent_child")], [null, null]);
eq("...", (await q(`SELECT student_id, among FROM public.voice_gold_labels WHERE turn_id = $1`, [T500])).map((r) => [r.student_id, r.among]), [[null, []], [null, []]]);
eq("cannot tell, once", await label(ADMIN_B, T600, "unclear"), null);
{
  const p = await call(ADMIN_A, "voice_gold_progress");
  eq("progress for A: numbers only", p, {
    target: 300, turns: 8, final: 5, agreed: 4, third: 1, disputed: 0, one: 1, none: 2, mine: 5, for_me: 3, audio_gone_open: 0, final_one_voice: 2,
    by_kind: { child: 2, several: 1, not_speech: 1, no_consent_child: 1 },
    by_stratum: { one_child_mic: { turns: 3, final: 2 }, short: { turns: 1, final: 1 }, shared_mic: { turns: 1, final: 1 }, many_mic: { turns: 1, final: 1 }, teacher_near: { turns: 1, final: 0 }, low_lead: { turns: 1, final: 0 } },
  });
  eq("for B, what is left for B", [(await call(ADMIN_B, "voice_gold_progress")).mine, (await call(ADMIN_B, "voice_gold_progress")).for_me], [5, 2]);
  ok("no id of a child or a person in it", !/[0-9a-f]{8}-0000-4000/.test(JSON.stringify(p)));
}
{
  const rows = (await as(ADMIN_A, () => db.query(`SELECT rec, mic, a::float a, e::float e, kind, who, among, stratum, how FROM public.voice_gold_export()`))).rows;
  eq("the export: the five final turns, in lesson order", rows, [
    { rec: REC, mic: "mic1", a: 100, e: 103.5, kind: "child", who: K1, among: [], stratum: "one_child_mic", how: "agreed" },
    { rec: REC, mic: "mic1", a: 200, e: 202, kind: "child", who: K1, among: [], stratum: "one_child_mic", how: "third" },
    { rec: REC, mic: "mic2", a: 300, e: 301, kind: "not_speech", who: null, among: [], stratum: "short", how: "agreed" },
    { rec: REC, mic: "mic3", a: 400, e: 404, kind: "several", who: null, among: [K2], stratum: "shared_mic", how: "agreed" },
    { rec: REC, mic: "mic4", a: 500, e: 503, kind: "no_consent_child", who: null, among: [], stratum: "many_mic", how: "agreed" },
  ]);
}
// The lesson's audio is deleted (its last day): open turns close, final ones stay in the export.
await raw(`UPDATE public.class_recordings SET audio_deleted_at = now() WHERE id = $1`, [REC]);
eq("with the audio gone nobody is offered a turn", [(await call(ADMIN_A, "voice_gold_next")).turn, (await call(ADMIN_C, "voice_gold_next")).turn], [null, null]);
refused("and an answer is refused", await label(ADMIN_A, T600, "unclear"), /audio is gone/);
{
  const p = await call(ADMIN_A, "voice_gold_progress");
  eq("progress says how many open turns lost their audio", [p.audio_gone_open, p.for_me, p.final], [3, 0, 5]);
  eq("the export keeps the final turns", (await as(ADMIN_A, () => db.query(`SELECT 1 FROM public.voice_gold_export()`))).rows.length, 5);
}
// A child is removed: their answers go with them, and the turns they decided are open again.
await raw(`DELETE FROM public.enrollments WHERE student_id = $1`, [K1]);
await q(`DELETE FROM public.students WHERE id = $1`, [K1]);
eq("a removed child's answers are gone and their turns are not final", [(await stateOf(T100)).state, (await stateOf(T200)).state], ["none", "one"]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
