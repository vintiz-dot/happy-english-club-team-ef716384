// 20261223110000_mic_first_names_children.sql (owner, 23 Dec 2026: "do 1 and 2", once the hand-checked test set
// passed): a child the lesson server's mic-first rule named (their own mic, and this lesson's own voice of theirs
// agreeing) is named by the database with no teacher's answer first. Held here, on the real chain:
//   * install: refuses without 20261210140000; safe to run twice; grants unchanged;
//   * before the file a 'mic_first' group cannot be saved (a newer lesson server on an older database);
//   * after it: a mic-first group of a consenting child is named (answer_source 'auto', its numbers kept); one of a
//     paused child, one suggested as another child and one whose consent was withdrawn keep waiting with their reason;
//   * its lines become the child's verified speech in the learning journey (how 'named');
//   * a roll call and a reading are judged exactly as before, and an ordinary voice group is never named by itself;
//   * the teacher's undo: clearing the automatic answer writes a tombstone and pauses the child, whose next mic-first
//     group waits ("paused");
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
  "20261210140000_roll_call_teaches_by_itself", "20261223110000_mic_first_names_children"];
const CHAIN = NAMES.map(find);
if (CHAIN.some((f) => !f)) {
  console.log(`usage: mic-first-names-children.test.mjs <its ${NAMES.length} migrations>; missing: ${NAMES.filter((n, i) => !CHAIN[i]).join(", ")}`);
  console.log("0 passed, 1 failed"); process.exit(1);
}
const MINE = readFileSync(CHAIN.at(-1), "utf8");
const TESTING = MIGS.find((f) => f.includes("20261231170000_mic_first_back_to_testing"));
if (!TESTING) { console.log("missing 20261231170000_mic_first_back_to_testing"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// The voice step's prelude (voice-daily-reading.test.mjs, read so the two never drift), plus the bell's table the
// lesson highlights need (as in roll-call-teaches-by-itself.test.mjs).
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
  const d = await build(CHAIN.length - 2);   // everything but 20261210140000
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  ok("refuses to install without 20261210140000", /Refusing to install: 20261210140000/.test(msg ?? ""), msg ?? "it installed");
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
const bee = await kid("Bee"), max = await kid("Max"), kim = await kid("Kim");

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const rpc = async (uid, s, p) => { try { return { out: (await as(uid, () => db.query(s, p))).rows, err: null }; } catch (e) { return { out: null, err: e.message }; } };

let dayN = 0;
/** One lesson with its report; `groups`: [{key, kind, suggested, wait}] saved as the lesson server saves them;
 * `lines`: the report's lines (each {t, e, text, g, src}). Returns {rec, rep, sid, err}. */
async function lesson(groups, lines = []) {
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
  const body = { lesson: { duration_s: 5400 }, mics: { teacher_worn: true }, lines,
    voice: { groups: groups.map((g) => ({ key: g.key, lines: [] })) } };
  const rep = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date,
    teacher_user_id, made_by, job_version, body) VALUES ($1,$2,$3,CURRENT_DATE - $6::int,$4,$5,'test',$7::jsonb) RETURNING id`,
    [rec, MARS, sid, VICTOR, ADMIN, dayN, JSON.stringify(body)])).id;
  await db.exec(`SET session_replication_role = origin`);
  const saved = await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`, [rec, JSON.stringify(groups.map((g) =>
    ({ key: g.key, seconds: 31, lines: 0, suggested: g.suggested ?? null, score: null, kind: g.kind, ...(g.wait ? { wait: g.wait } : {}) })))]);
  return { rec, rep, sid, err: saved.err };
}
const DETAIL = { mic: "mic2", model: "3dspeaker_eres2netv2", vec: [1, 2], note: "x y" };
const name = (uid, L, items) => rpc(uid, `SELECT public.lesson_monitor_auto_name_voice_groups($1,$2::jsonb) AS a,
  current_setting('speaking_journey.defer', true) AS after`,
  [L.rec, JSON.stringify(items.map(([key, student]) => ({ key, student, detail: DETAIL })))]);
const rows = async (L) => q(`SELECT group_key, kind, answer, student_id, answer_source, wait_reason, auto_detail
  FROM public.lesson_monitor_voice_groups WHERE report_id = $1 ORDER BY group_key`, [L.rep]);
const trust = async (id) => (await one(`SELECT confirmed, auto_since IS NOT NULL AS auto, paused_at IS NOT NULL AS paused, paused_reason
  FROM public.lesson_monitor_voice_reading_trust WHERE student_id = $1`, [id])) ?? null;

// ---- before the file: a newer lesson server on this database
const old = await lesson([{ key: "G1", kind: "mic_first", suggested: bee }]);
refused("before the file, a mic-first group cannot be saved", old.err, /kind is voice, enrol, roll_call or reading/);

// ---- install
for (const round of ["installs on the real chain", "and a second time"]) {
  let err = null;
  try { await db.exec(MINE); } catch (e) { err = e.message; }
  ok(round, err === null, err ?? "");
}
eq("the functions keep their grants", await one(`SELECT
  has_function_privilege('anon', 'public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)', 'EXECUTE') AS auto_anon,
  has_function_privilege('authenticated', 'public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)', 'EXECUTE') AS auto_auth,
  has_function_privilege('anon', 'public.lesson_monitor_save_voice_groups(uuid,jsonb)', 'EXECUTE') AS save_anon,
  has_function_privilege('authenticated', 'public.lesson_monitor_save_voice_groups(uuid,jsonb)', 'EXECUTE') AS save_auth`),
  { auto_anon: false, auto_auth: true, save_anon: false, save_auth: true });

// ---- a mic-first group is named; the doubtful ones wait
const LINES = [
  { t: 100, e: 104, text: "I like the red one because it is big.", g: "G1", src: "mic2" },
  { t: 200, e: 203, text: "Can I go next?", g: "G5", src: "mic3" },
];
const L = await lesson([
  { key: "G1", kind: "mic_first", suggested: bee },                      // the rule named Bee
  { key: "G2", kind: "mic_first", suggested: max },                      // sent as another child
  { key: "G3", kind: "mic_first", suggested: kim, wait: "paused" },      // saved waiting
  { key: "G4", kind: "roll_call", suggested: kim },                      // a clean roll call, as before
  { key: "G5", kind: "voice", suggested: max },                          // an ordinary voice group
  { key: "G6", kind: "reading", suggested: kim },                        // a reading: needs its confirmed readings
], LINES);
eq("a mic-first group saves now", L.err, null);
refused("a teacher cannot call it", (await name(VICTOR, L, [["G1", bee]])).err, /Admins only/);
let r0 = await refreshes();
const got = await name(ADMIN, L, [["G1", bee], ["G2", bee], ["G3", kim], ["G4", kim], ["G5", max], ["G6", kim]]);
eq("the mic-first group and the roll call are named; every other one is refused with its reason", got.out?.[0]?.a, {
  named: ["G1", "G4"],
  refused: [{ key: "G2", why: "not_suggested" }, { key: "G3", why: "paused" }, { key: "G5", why: "not_reading" },
            { key: "G6", why: "first_readings" }] });
eq("... with ONE journey rebuild", (await refreshes()) - r0, 1);
ok("... and the deferral is off again", !got.out?.[0]?.after, JSON.stringify(got.out?.[0]?.after));
const after = Object.fromEntries((await rows(L)).map((x) => [x.group_key, x]));
eq("G1 is answered as Bee, by itself", [after.G1.kind, after.G1.answer, after.G1.student_id, after.G1.answer_source],
  ["mic_first", "child", bee, "auto"]);
eq("... with its numbers and codes only", after.G1.auto_detail, { mic: "mic2", model: "3dspeaker_eres2netv2" });
eq("the waiting ones say why; the voice group is left as it was",
  ["G2", "G3", "G5", "G6"].map((k) => [after[k].answer, after[k].wait_reason]),
  [[null, "not_suggested"], [null, "paused"], [null, null], [null, "first_readings"]]);
eq("the audit row counts the mic-first name apart", (await one(`SELECT detail FROM public.lesson_monitor_audit
  WHERE action = 'voice_groups_auto_named' AND report_id = $1 ORDER BY at DESC LIMIT 1`, [L.rep]))?.detail,
  { why: { paused: 1, not_reading: 1, not_suggested: 1, first_readings: 1 }, named: 2, refused: 4, mic_first: 1, roll_calls: 1 });
eq("Bee's line is Bee's verified speech now; the unanswered group's line is nobody's",
  (await q(`SELECT text, who, how FROM public.speaking_journey__lines($1) ORDER BY ord`, [L.rep])).map((x) => [x.who, x.how]),
  [[bee, "named"], [null, null]]);
eq("the lesson server reads it as an automatic mic-first answer", (await rpc(ADMIN, `SELECT group_key, answer_source, kind
  FROM public.lesson_monitor_voice_answers(50) WHERE recording_id = $1 ORDER BY group_key`, [L.rec])).out,
  [{ group_key: "G1", answer_source: "auto", kind: "mic_first" }, { group_key: "G4", answer_source: "auto", kind: "roll_call" }]);
eq("sent again, it is already answered", (await name(ADMIN, L, [["G1", bee]])).out?.[0]?.a?.refused, [{ key: "G1", why: "answered" }]);
{
  let msg = null;
  try { await q(`UPDATE public.lesson_monitor_voice_groups SET answer = 'child', student_id = $2, answer_source = 'auto', answered_at = now()
    WHERE report_id = $1 AND group_key = 'G5'`, [L.rep, max]); } catch (e) { msg = e.message; }
  refused("the table still refuses an automatic answer on an ordinary voice group", msg, /lesson_monitor_voice_groups_auto/);
}
{
  let msg = null;
  try { await q(`UPDATE public.lesson_monitor_voice_groups SET answer = 'teacher', student_id = NULL, answer_source = 'auto', answered_at = now()
    WHERE report_id = $1 AND group_key = 'G2'`, [L.rep]); } catch (e) { msg = e.message; }
  refused("... and any automatic answer but \"this child\" on a mic-first group", msg, /lesson_monitor_voice_groups_auto/);
}

// ---- consent withdrawn between the save and the naming
const C = await lesson([{ key: "G1", kind: "mic_first", suggested: max }]);
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'withdrawn' WHERE student_id = $1`, [max]);
eq("a child whose consent was withdrawn meanwhile is not named", (await name(ADMIN, C, [["G1", max]])).out?.[0]?.a, { named: [], refused: [{ key: "G1", why: "no_consent" }] });
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'granted' WHERE student_id = $1`, [max]);

// ---- the teacher's undo
const tomb0 = (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_untrain`)).n;
eq("the teacher says G1 is not Bee", (await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G1','unknown',NULL)`, [L.rep])).err, null);
eq("... a tombstone is written", (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_untrain`)).n - tomb0, 1);
eq("... and Bee is paused", await trust(bee), { confirmed: 0, auto: false, paused: true, paused_reason: "teacher_corrected" });
eq("... the line is nobody's any more", (await q(`SELECT who FROM public.speaking_journey__lines($1) ORDER BY ord`, [L.rep])).map((x) => x.who), [null, null]);
const P = await lesson([{ key: "G1", kind: "mic_first", suggested: bee }]);
eq("Bee's next mic-first group waits: paused", (await name(ADMIN, P, [["G1", bee]])).out?.[0]?.a, { named: [], refused: [{ key: "G1", why: "paused" }] });

// ---- back to silent testing (20261231170000, owner's decision list, 31 Dec 2026)
for (const round of ["back to testing: installs", "... and a second time"]) {
  let err = null;
  try { await db.exec(readFileSync(TESTING, "utf8")); } catch (e) { err = e.message; }
  ok(round, err === null, err ?? "");
}
const T = await lesson([{ key: "G1", kind: "mic_first", suggested: max }, { key: "G2", kind: "roll_call", suggested: kim }]);
eq("in testing a mic-first group is not named by itself; a clean roll call still is", (await name(ADMIN, T, [["G1", max], ["G2", kim]])).out?.[0]?.a,
  { named: ["G2"], refused: [{ key: "G1", why: "silent_testing" }] });
eq("... it waits, with the reason", (await rows(T)).map((x) => [x.answer, x.wait_reason]), [[null, "silent_testing"], ["child", null]]);
eq("... and a teacher can still answer it", (await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G1','child',$2)`, [T.rep, max])).err, null);
eq("nobody signed in can call the switch itself", (await one(`SELECT has_function_privilege('authenticated', 'public.lesson_monitor__mic_first_live()', 'EXECUTE') AS a`)).a, false);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
