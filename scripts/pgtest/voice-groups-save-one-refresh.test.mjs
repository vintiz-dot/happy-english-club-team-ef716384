// 20261208100000_voice_groups_save_one_refresh.sql (fix thread, 8 Dec 2026 Hanoi): saving a long lesson's voice groups
// rebuilt the learning journey once per group (40 x ~0.5 s on Sun Class 6 Dec), the 8 s statement timeout cancelled
// the save, and the audio was then deleted because no group was "waiting". Held here, on the real chain:
//   * install: refuses without the speaking journey; safe to paste twice;
//   * the cause, shown before the file: 40 groups = 40 rebuilds; after it: 1, for the save AND for readings the
//     engine names (auto-name), and the journey rows are exactly what a fresh rebuild gives;
//   * the deferral never leaks: after the save, in the same transaction, the setting is off, and a teacher's answer
//     still rebuilds at once; a refused save (already saved, bad kind) changes nothing;
//   * the save's answers are unchanged (groups, suggestions_dropped, kind, wait "check" stored as none);
//   * retention: a report whose body lists voice groups but has none saved keeps its audio (waiting = true); a report
//     with no voice groups, or all answered, is due as before; the 7-day limit and the other rules are untouched.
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
  "20261207150000_learning_journey_sentences", "20261208100000_voice_groups_save_one_refresh"];
const CHAIN = NAMES.map(find);
if (CHAIN.some((f) => !f)) {
  console.log(`usage: voice-groups-save-one-refresh.test.mjs <its ${NAMES.length} migrations>; missing: ${NAMES.filter((n, i) => !CHAIN[i]).join(", ")}`);
  console.log("0 passed, 1 failed"); process.exit(1);
}
const MINE = readFileSync(CHAIN.at(-1), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// The voice step's prelude (voice-daily-reading.test.mjs, read so the two never drift), plus the bell's table the
// lesson highlights need (as in learning-journey-highlights.test.mjs).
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
  const d = await build(16);   // the voice step, no speaking journey
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  ok("refuses to install without the speaking journey", /Refusing to install/.test(msg ?? ""), msg ?? "it installed");
}

const db = await build(CHAIN.length - 1);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
// Count the journey's rebuilds: the real function renamed, a counting one in its place under the same name.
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
const SUN = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Sun', $1) RETURNING id`, [tVictor])).id;
const kid = async (name) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, SUN]);
  return id;
};
const bee = await kid("Bee"), max = await kid("Max");

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const rpc = async (uid, s, p) => { try { return { out: (await as(uid, () => db.query(s, p))).rows, err: null }; } catch (e) { return { out: null, err: e.message }; } };

let dayN = 0;
async function lesson(nGroups) {
  dayN++;
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
    VALUES ($1,$2, CURRENT_DATE - $3::int, '16:15','17:45') RETURNING id`, [SUN, tVictor, dayN])).id;
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1,$2,'Present'),($1,$3,'Present')`, [sid, bee, max]);
  await db.exec(`SET session_replication_role = replica`);
  const rec = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
    scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
    min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
    VALUES ($1,$2,$2,CURRENT_DATE - $4::int, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
    'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $3, now() + interval '30 days', now() - interval '60 s', 5000) RETURNING id`,
    [SUN, sid, VICTOR, dayN])).id;
  const lines = [];
  const groups = [];
  for (let i = 1; i <= nGroups; i++) {
    lines.push({ t: i * 10, e: i * 10 + 4, text: `Line number ${i} about my red bike.`, src: `mic${1 + (i % 2)}`, g: `G${i}` });
    groups.push({ key: `G${i}`, lines: [lines.length - 1] });
  }
  lines.push({ t: 2, e: 5, text: "I like it.", src: "mic1", m: max });
  const body = { lesson: { duration_s: 5400 }, mics: { teacher_worn: true }, lines, voice: { groups } };
  const rep = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date,
    teacher_user_id, made_by, job_version, body) VALUES ($1,$2,$3,CURRENT_DATE - $6::int,$4,$5,'test',$7::jsonb) RETURNING id`,
    [rec, SUN, sid, VICTOR, ADMIN, dayN, JSON.stringify(body)])).id;
  await db.exec(`SET session_replication_role = origin`);
  await q(`SELECT public.speaking_journey__refresh_real($1)`, [rep]);
  await q(`INSERT INTO public.lesson_mic_seats (session_id, student_id, mic, set_by) VALUES ($1,$2,1,$3)`, [sid, bee, VICTOR]);
  return { rec, rep, sid };
}
const groupsJson = (n, extra = () => ({})) => JSON.stringify(Array.from({ length: n }, (_, i) =>
  ({ key: `G${i + 1}`, seconds: 4, lines: 1, suggested: null, score: null, ...extra(i + 1) })));
const journey = async (rep) => (await q(`SELECT student_id, confirmed_s::float, named_s::float, tapped_s::float, seat_s::float,
  turns, words, lesson_groups, lesson_groups_answered FROM public.speaking_journey_lessons WHERE report_id = $1 ORDER BY student_id`, [rep]));
const waiting = async (rep) => (await one(`SELECT public.recorder__voice_groups_waiting($1) AS w`, [rep])).w;

// ---- the cause, before the file
const old = await lesson(40);
eq("before the file, a report listing groups with none saved does not wait (Sun Class's audio went)", await waiting(old.rep), false);
let r0 = await refreshes();
eq("before the file, the 40 groups save", (await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb) AS s`, [old.rec, groupsJson(40)])).err, null);
eq("... with one journey rebuild PER GROUP (the cause)", (await refreshes()) - r0, 40);

// ---- install
for (const round of ["installs on the real chain", "and a second time"]) {
  let err = null;
  try { await db.exec(MINE); } catch (e) { err = e.message; }
  ok(round, err === null, err ?? "");
}
eq("the functions keep their grants", await one(`SELECT
  has_function_privilege('anon', 'public.lesson_monitor_save_voice_groups(uuid,jsonb)', 'EXECUTE') AS save_anon,
  has_function_privilege('authenticated', 'public.lesson_monitor_save_voice_groups(uuid,jsonb)', 'EXECUTE') AS save_auth,
  has_function_privilege('anon', 'public.lesson_monitor_auto_name_voice_groups(uuid,jsonb)', 'EXECUTE') AS auto_anon,
  has_function_privilege('anon', 'public.recorder__voice_groups_waiting(uuid)', 'EXECUTE') AS wait_anon,
  has_function_privilege('service_role', 'public.recorder__voice_groups_waiting(uuid)', 'EXECUTE') AS wait_svc,
  has_function_privilege('authenticated', 'public.speaking_journey__on_groups()', 'EXECUTE') AS trig_auth`),
  { save_anon: false, save_auth: true, auto_anon: false, wait_anon: false, wait_svc: true, trig_auth: false });

// ---- the save: one rebuild, the same journey
const L = await lesson(40);
eq("after the file, a report listing groups with none saved WAITS (its audio stays)", await waiting(L.rep), true);
refused("a teacher still cannot save groups", (await rpc(VICTOR, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`, [L.rec, groupsJson(40)])).err, /Admins only/);
refused("a bad kind is still refused", (await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`,
  [L.rec, groupsJson(3, (i) => (i === 3 ? { kind: "song" } : {}))])).err, /kind is voice/);
eq("... and saved nothing", (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_groups WHERE report_id = $1`, [L.rep])).n, 0);
r0 = await refreshes();
const saved = await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb) AS s,
  current_setting('speaking_journey.defer', true) AS after`,
  [L.rec, groupsJson(40, (i) => (i === 1 ? { kind: "reading", wait: "check" } : i === 2 ? { kind: "roll_call", wait: "first_readings" } : {}))]);
eq("40 groups save, with the same answer as before", saved.out?.[0]?.s, { groups: 40, suggestions_dropped: 0 });
eq("... and ONE journey rebuild", (await refreshes()) - r0, 1);
ok("the deferral is off again within the same call's transaction", !saved.out?.[0]?.after, JSON.stringify(saved.out?.[0]?.after));
eq("kind and wait stored as before (the engine's check is not stored)", await q(`SELECT group_key, kind, wait_reason FROM public.lesson_monitor_voice_groups
  WHERE report_id = $1 AND group_key IN ('G1','G2','G3') ORDER BY group_key`, [L.rep]),
  [{ group_key: "G1", kind: "reading", wait_reason: null }, { group_key: "G2", kind: "roll_call", wait_reason: "first_readings" },
   { group_key: "G3", kind: "voice", wait_reason: null }]);
const afterSave = await journey(L.rep);
eq("the journey counts the 40 groups", afterSave.map((x) => x.lesson_groups), [40, 40]);
await q(`SELECT public.speaking_journey__refresh_real($1)`, [L.rep]);
eq("and is exactly what a fresh rebuild gives", await journey(L.rep), afterSave);
refused("saving again is still refused", (await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`, [L.rec, groupsJson(40)])).err, /already saved/);
eq("a report with unanswered groups waits, as before", await waiting(L.rep), true);
eq("an audit row says they were saved", (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_audit WHERE action = 'voice_groups_saved' AND report_id = $1`, [L.rep])).n, 1);

// ---- a teacher's answer still rebuilds at once
r0 = await refreshes();
eq("the teacher names G5 as Max", (await rpc(VICTOR, `SELECT public.lesson_monitor_name_voice_group($1,'G5','child',$2)`, [L.rep, max])).err, null);
eq("... which rebuilds the journey at once", (await refreshes()) - r0, 1);
const maxRow = (await journey(L.rep)).find((x) => x.student_id === max);
ok("and Max's named line is counted", maxRow?.named_s > 0 && maxRow?.lesson_groups_answered === 1, JSON.stringify(maxRow));

// ---- readings the engine names: one rebuild
const R = await lesson(6);
eq("six readings save", (await rpc(ADMIN, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`,
  [R.rec, groupsJson(6, () => ({ kind: "reading" }))])).err, null);
r0 = await refreshes();
const auto = await rpc(ADMIN, `SELECT public.lesson_monitor_auto_name_voice_groups($1,$2::jsonb) AS a,
  current_setting('speaking_journey.defer', true) AS after`,
  [R.rec, JSON.stringify(Array.from({ length: 6 }, (_, i) => ({ key: `G${i + 1}`, student: bee, detail: { score: 0.8 } })))]);
eq("auto-name answers as before (none suggested, so each waits with its reason)",
  auto.out?.[0]?.a?.refused?.map((x) => x.why), Array(6).fill("not_suggested"));
eq("... the six readings' wait reasons are written", (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_groups
  WHERE report_id = $1 AND wait_reason = 'not_suggested'`, [R.rep])).n, 6);
eq("... with ONE journey rebuild (was one per reading)", (await refreshes()) - r0, 1);
ok("and the deferral is off again", !auto.out?.[0]?.after, JSON.stringify(auto.out?.[0]?.after));

// ---- retention's question
const E = await lesson(0);
eq("a report with no voice groups does not wait (due after 3 h, as before)", await waiting(E.rep), false);
await q(`UPDATE public.lesson_monitor_reports SET body = body - 'voice' WHERE id = $1`, [E.rep]);
eq("nor does one with no voice part at all", await waiting(E.rep), false);
await q(`UPDATE public.lesson_monitor_voice_groups SET answer = 'unknown', answer_source = 'teacher', answered_at = now(), answered_by = $2
  WHERE report_id = $1`, [R.rep, VICTOR]);
eq("a report whose groups are all answered does not wait", await waiting(R.rep), false);
eq("the old report (saved before the file) is answered by the same rule", await waiting(old.rep), true);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
