// 20261210100000_roll_call_teaches_by_itself.sql (owner, 10 Dec 2026: "Yes, when the roll call is clean"): a voice roll
// call the lesson server found clean is named by the database with no teacher's answer first. Held here, on the real
// chain (the voice step, the speaking journey and 20261208100000):
//   * install: refuses without 20261208100000; safe to run twice; grants unchanged;
//   * before the file a roll call sent to be named is answered "not_reading" (a newer lesson server on an older
//     database: it waits for the teacher);
//   * after it: a clean roll call of a consenting child is named (answer_source 'auto', its numbers kept, mic 5
//     included) with NO confirmed readings; one saved as waiting, one of a child without consent, one of a paused
//     child and one suggested as another child all keep waiting with their reason;
//   * a reading is judged exactly as before (first_readings without trust, named with it), and an ordinary voice
//     group is never named by itself (the function refuses, and so does the table);
//   * the teacher's undo: clearing the automatic answer writes a tombstone and pauses the child, the child's next
//     roll call waits ("paused"), and two confirmations lift the pause;
//   * only an admin (the lesson server) may call it; one journey rebuild a call.
// Every child, name and number below is made up.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const NAMES = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261121140000_lesson_speaker_marks", "20261124120000_lesson_monitor_voiceprints",
  "recorder_delete_after_transcribed", "recorder_audio_grace_3h", "20261126090000_voice_admin_overview",
  "recorder_audio_kept_for_voice_groups", "20261128090000_lesson_mic_seats", "20261128190000_voice_stats_health",
  "20261130210000_voice_roll_call", "20261201170000_voice_daily_reading",
  "20261129090000_class_highlights", "20261130140000_transcribe_stopped_late_recordings", "20261201180000_lesson_highlights",
  "20261205140000_speaking_journey", "20261207090000_learning_journey", "20261207120000_learning_journey",
  "20261207150000_learning_journey_sentences", "20261208100000_voice_groups_save_one_refresh",
  "20261210100000_roll_call_teaches_by_itself"];
const CHAIN = NAMES.map(find);
if (CHAIN.some((f) => !f)) {
  console.log(`usage: roll-call-teaches-by-itself.test.mjs <its ${NAMES.length} migrations>; missing: ${NAMES.filter((n, i) => !CHAIN[i]).join(", ")}`);
  console.log("0 passed, 1 failed"); process.exit(1);
}
const MINE = readFileSync(CHAIN.at(-1), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// The voice step's prelude (voice-daily-reading.test.mjs, read so the two never drift), plus the bell's table the
// lesson highlights need (as in voice-groups-save-one-refresh.test.mjs).
const sib = readFileSync(resolve(here, "voice-daily-reading.test.mjs"), "utf8");
const start = sib.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sib.slice(start, sib.indexOf("\n`;", start)) + `
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
    journal_id uuid, type text NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb);
  ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
  CREATE POLICY own ON public.notifications FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
  GRANT SELECT, UPDATE ON public.notifications TO authenticated;
`;
if (!PRELUDE.includes("CREATE ROLE")) { console.log("could not read the prelude of voice-daily-reading.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }
const readableOnly = (sql) => {
  const from = sql.indexOf("CREATE OR REPLACE FUNCTION public.lesson_monitor__readable");
  const to = sql.indexOf("GRANT EXECUTE ON FUNCTION public.lesson_monitor__readable(uuid)");
  if (from < 0 || to < 0) throw new Error("lesson_monitor__readable not found in 20261130140000");
  return sql.slice(from, sql.indexOf(";", to) + 1);
};
async function build(upTo) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  for (const f of CHAIN.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (let i = 2; i < upTo; i++) {
    const sql = readFileSync(CHAIN[i], "utf8");
    await d.exec(CHAIN[i].includes("transcribe_stopped_late_recordings") ? readableOnly(sql) : sql);
  }
  return d;
}

{
  const d = await build(CHAIN.length - 2);   // everything but 20261208100000
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  ok("refuses to install without 20261208100000", /Refusing to install: 20261208100000/.test(msg ?? ""), msg ?? "it installed");
}

const db = await build(CHAIN.length - 1);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(`
  CREATE TABLE public.t_refreshes (report_id uuid);
  ALTER FUNCTION public.speaking_journey__refresh(uuid) RENAME TO speaking_journey__refresh_real;
  CREATE FUNCTION public.speaking_journey__refresh(p_report uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public AS $f$ BEGIN INSERT INTO public.t_refreshes VALUES (p_report);
    PERFORM public.speaking_journey__refresh_real(p_report); END $f$;`);
const refreshes = async () => (await one(`SELECT count(*)::int AS n FROM public.t_refreshes`)).n;

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher')`, [ADMIN, VICTOR]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tVictor])).id;
const kid = async (name, consent = true) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, MARS]);
  if (consent) await q(`INSERT INTO public.lesson_monitor_voiceprint_consents (student_id, status, note, recorded_by) VALUES ($1,'granted','form',$2)`, [id, ADMIN]);
  return id;
};
const bee = await kid("Bee"), max = await kid("Max"), kim = await kid("Kim"), noa = await kid("Noa", false);

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const rpc = async (uid, s, p) => { try { return { out: (await as(uid, () => db.query(s, p))).rows, err: null }; } catch (e) { return { out: null, err: e.message }; } };

let dayN = 0;
/** One lesson with its report; `groups`: [{key, kind, suggested, wait}] saved as the lesson server saves them. */
async function lesson(groups) {
  dayN++;
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
    VALUES ($1,$2, CURRENT_DATE - $3::int, '16:15','17:45') RETURNING id`, [MARS, tVictor, dayN])).id;
  await db.exec(`SET session_replication_role = replica`);
  const rec = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
    scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
    min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
    VALUES ($1,$2,$2,CURRENT_DATE - $4::int, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
    'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $3, now() + interval '30 days', now() - interval '60 s', 5000) RETURNING id`,
    [MARS, sid, VICTOR, dayN])).id;
  const body = { lesson: { duration_s: 5400 }, mics: { teacher_worn: true }, lines: [],
    voice: { groups: groups.map((g) => ({ key: g.key, lines: [] })) } };
  const rep = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date,
    teacher_user_id, made_by, job_version, body) VALUES ($1,$2,$3,CURRENT_DATE - $6::int,$4,$5,'test',$7::jsonb) RETURNING id`,
    [rec, MARS, sid, VICTOR, ADMIN, dayN, JSON.stringify(body)])).id;
  await db.exec(`SET session_replication_role = origin`);
  const saved = await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`, [rec, JSON.stringify(groups.map((g) =>
    ({ key: g.key, seconds: 31, lines: 0, suggested: g.suggested ?? null, score: 0.9, kind: g.kind, ...(g.wait ? { wait: g.wait } : {}) })))]);
  if (saved.err) throw new Error(`groups not saved: ${saved.err}`);
  return { rec, rep, sid };
}
const DETAIL = { clean_s: 31.2, mic: "mic5", one_voice: 0.91, model: "ecapa", calibration: "roll_call", vec: [1, 2], note: "x y" };
const name = (uid, L, items) => rpc(uid, `SELECT public.lesson_monitor_auto_name_voice_groups($1,$2::jsonb) AS a,
  current_setting('speaking_journey.defer', true) AS after`,
  [L.rec, JSON.stringify(items.map(([key, student]) => ({ key, student, detail: DETAIL })))]);
const rows = async (L) => q(`SELECT group_key, kind, answer, student_id, answer_source, wait_reason, auto_detail
  FROM public.lesson_monitor_voice_groups WHERE report_id = $1 ORDER BY group_key`, [L.rep]);
const trust = async (id) => (await one(`SELECT confirmed, auto_since IS NOT NULL AS auto, paused_at IS NOT NULL AS paused, paused_reason
  FROM public.lesson_monitor_voice_reading_trust WHERE student_id = $1`, [id])) ?? null;

// ---- before the file: a newer lesson server on this database
const old = await lesson([{ key: "G1", kind: "roll_call", suggested: bee }]);
const before = await name(ADMIN, old, [["G1", bee]]);
eq("before the file, a roll call sent to be named is answered not_reading", before.out?.[0]?.a, { named: [], refused: [{ key: "G1", why: "not_reading" }] });
eq("... and keeps waiting, untouched", (await rows(old)).map((x) => [x.answer, x.wait_reason]), [[null, null]]);
{
  let msg = null;
  try { await q(`UPDATE public.lesson_monitor_voice_groups SET answer = 'child', student_id = $2, answer_source = 'auto', answered_at = now()
    WHERE report_id = $1`, [old.rep, bee]); } catch (e) { msg = e.message; }
  refused("... and the table refuses an automatic answer on a roll call", msg, /lesson_monitor_voice_groups_auto/);
}

// ---- install
for (const round of ["installs on the real chain", "and a second time"]) {
  let err = null;
  try { await db.exec(MINE); } catch (e) { err = e.message; }
  ok(round, err === null, err ?? "");
}
eq("the functions keep their grants", await one(`SELECT
  has_function_privilege('anon', 'public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)', 'EXECUTE') AS auto_anon,
  has_function_privilege('authenticated', 'public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)', 'EXECUTE') AS auto_auth,
  has_function_privilege('authenticated', 'public.lesson_monitor__auto_detail(jsonb)', 'EXECUTE') AS detail_auth`),
  { auto_anon: false, auto_auth: true, detail_auth: false });

// ---- a clean roll call is named; the doubtful ones wait
const L = await lesson([
  { key: "G1", kind: "roll_call", suggested: bee },                       // clean
  { key: "G2", kind: "roll_call", suggested: max, wait: "same_voice" },   // the lesson server found a doubt
  { key: "G3", kind: "roll_call", suggested: noa },                       // no voiceprint consent: the suggestion is dropped
  { key: "G4", kind: "roll_call", suggested: kim },                       // sent as another child
  { key: "G5", kind: "voice", suggested: kim },                           // an ordinary voice group
  { key: "G6", kind: "reading", suggested: kim },                         // a reading: needs its confirmed readings
]);
refused("a teacher cannot call it", (await name(VICTOR, L, [["G1", bee]])).err, /Admins only/);
eq("Bee has no reading trust at all", await trust(bee), null);
let r0 = await refreshes();
const got = await name(ADMIN, L, [["G1", bee], ["G2", max], ["G3", noa], ["G4", bee], ["G5", kim], ["G6", kim], ["G9", bee]]);
eq("the clean roll call is named; every other one is refused with its reason", got.out?.[0]?.a, {
  named: ["G1"],
  refused: [{ key: "G2", why: "same_voice" }, { key: "G3", why: "not_suggested" }, { key: "G4", why: "not_suggested" },
            { key: "G5", why: "not_reading" }, { key: "G6", why: "first_readings" }, { key: "G9", why: "not_reading" }] });
eq("... with ONE journey rebuild", (await refreshes()) - r0, 1);
ok("... and the deferral is off again", !got.out?.[0]?.after, JSON.stringify(got.out?.[0]?.after));
const after = Object.fromEntries((await rows(L)).map((x) => [x.group_key, x]));
eq("G1 is answered as Bee, by itself", [after.G1.answer, after.G1.student_id, after.G1.answer_source, after.G1.wait_reason], ["child", bee, "auto", null]);
eq("... with its numbers and codes only, mic 5 included", after.G1.auto_detail,
  { mic: "mic5", model: "ecapa", clean_s: 31.2, one_voice: 0.91, calibration: "roll_call" });
eq("the waiting ones say why; the voice group is left as it was",
  ["G2", "G3", "G4", "G5", "G6"].map((k) => [after[k].answer, after[k].wait_reason]),
  [[null, "same_voice"], [null, "not_suggested"], [null, "not_suggested"], [null, null], [null, "first_readings"]]);
eq("naming a roll call by itself is not a teacher's confirmation", await trust(bee), null);
eq("the audit row counts the roll call", (await one(`SELECT detail FROM public.lesson_monitor_audit
  WHERE action = 'voice_groups_auto_named' AND report_id = $1 ORDER BY at DESC LIMIT 1`, [L.rep]))?.detail,
  { why: { same_voice: 1, not_reading: 2, not_suggested: 2, first_readings: 1 }, named: 1, refused: 6, roll_calls: 1 });
eq("the lesson server reads it as an automatic answer to learn", (await rpc(ADMIN, `SELECT group_key, answer, student_id, answer_source, kind, may_learn
  FROM public.lesson_monitor_voice_answers(50) WHERE recording_id = $1`, [L.rec])).out,
  [{ group_key: "G1", answer: "child", student_id: bee, answer_source: "auto", kind: "roll_call", may_learn: true }]);
eq("sent again, it is already answered", (await name(ADMIN, L, [["G1", bee]])).out?.[0]?.a?.refused, [{ key: "G1", why: "answered" }]);
{
  let msg = null;
  try { await q(`UPDATE public.lesson_monitor_voice_groups SET answer = 'child', student_id = $2, answer_source = 'auto', answered_at = now()
    WHERE report_id = $1 AND group_key = 'G5'`, [L.rep, kim]); } catch (e) { msg = e.message; }
  refused("the table still refuses an automatic answer on an ordinary voice group", msg, /lesson_monitor_voice_groups_auto/);
}

// ---- consent withdrawn between the save and the naming
const C = await lesson([{ key: "G1", kind: "roll_call", suggested: max }]);
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'withdrawn' WHERE student_id = $1`, [max]);
eq("a child whose consent was withdrawn meanwhile is not named", (await name(ADMIN, C, [["G1", max]])).out?.[0]?.a, { named: [], refused: [{ key: "G1", why: "no_consent" }] });
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'granted' WHERE student_id = $1`, [max]);

// ---- a reading is judged as before
await q(`INSERT INTO public.lesson_monitor_voice_reading_trust (student_id, confirmed, auto_since) VALUES ($1, 2, now())`, [kim]);
const R = await lesson([{ key: "G1", kind: "reading", suggested: kim }, { key: "G2", kind: "reading", suggested: max }]);
eq("a trusted child's reading is named and an untrusted child's waits, as before", (await name(ADMIN, R, [["G1", kim], ["G2", max]])).out?.[0]?.a,
  { named: ["G1"], refused: [{ key: "G2", why: "first_readings" }] });

// ---- the teacher's undo
const tomb0 = (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_untrain`)).n;
eq("the teacher takes Bee's automatic roll call back", (await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G1','unknown',NULL)`, [L.rep])).err, null);
eq("... a tombstone tells the lesson server to take the samples out", (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_untrain`)).n - tomb0, 1);
eq("... and Bee is paused", await trust(bee), { confirmed: 0, auto: false, paused: true, paused_reason: "teacher_corrected" });
const P = await lesson([{ key: "G1", kind: "roll_call", suggested: bee }]);
eq("Bee's next roll call waits: paused", (await name(ADMIN, P, [["G1", bee]])).out?.[0]?.a, { named: [], refused: [{ key: "G1", why: "paused" }] });
eq("... with the reason on the group", (await rows(P)).map((x) => [x.answer, x.wait_reason]), [[null, "paused"]]);
eq("the teacher confirms it", (await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G1','child',$2)`, [P.rep, bee])).err, null);
const P2 = await lesson([{ key: "G1", kind: "roll_call", suggested: bee }]);
eq("after one confirmation Bee is still paused", (await name(ADMIN, P2, [["G1", bee]])).out?.[0]?.a?.refused, [{ key: "G1", why: "paused" }]);
eq("the teacher confirms a second one", (await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G1','child',$2)`, [P2.rep, bee])).err, null);
eq("... which lifts the pause", await trust(bee), { confirmed: 2, auto: true, paused: false, paused_reason: null });
const P3 = await lesson([{ key: "G1", kind: "roll_call", suggested: bee }]);
eq("and Bee's next clean roll call teaches by itself again", (await name(ADMIN, P3, [["G1", bee]])).out?.[0]?.a, { named: ["G1"], refused: [] });

// ---- a teacher confirming an automatic roll call makes it their own
eq("the teacher confirms an automatic roll call", (await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G1','child',$2)`, [P3.rep, bee])).err, null);
eq("... it is now the teacher's answer, learned again as theirs", (await rows(P3)).map((x) => [x.answer, x.answer_source, x.auto_detail]), [["child", "teacher", null]]);
eq("... and counts as a confirmation", (await trust(bee)).confirmed, 3);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
