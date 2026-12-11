// A Lark mic sent while its lesson's recording is still being saved waits on the server for the recording:
// supabase/migrations/20261211010000_lark_mic_waits_for_the_recording.sql (owner, 10 Dec 2026: "uploading is more
// important than transcribing": the teacher uploads the transmitters as soon as the lesson is over and leaves).
//
// Runs the REAL recorder + Lark chain in an in-process Postgres, then the files-sent-whole table, the "too soon" wait
// and this migration, and holds:
//   - install: refuses without 20261210210000, installs twice, the grants kept, nothing about a mic part touched;
//   - the laptop may send a transmitter's files whole while the recording is still being recorded or sent;
//   - the server is not handed such a row (it stays 'uploaded', nothing said against it) until the recording is
//     saved, and then only when its last part may be added (the 20261210210000 rule, kept);
//   - without this wait the server's first step is refused for good ("a complete recording"): what the wait prevents;
//   - a recording that ends abandoned is handed out, to be answered by the mic import's own rule as before;
//   - the laptop's question "does the server wait for the recording?" answers true to a signed-in person only.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "recorder_audio_kept_for_voice_groups",
  "recorder_lark_tracks", "lark_mics_for_late_stopped", "lark_raw_uploads", "recorder_lark_cut", "lark_mics_up_to_8",
  "lark_chunk_path_free", "lark_chunk_free_path_shape", "lark_import_handover", "lark_mic_waits_until_it_may_be_added",
  "lark_mic_waits_for_the_recording"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: lark-mic-waits-for-recording.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const MINE_AT = CHAIN.length - 1;
async function build(skip = []) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  await d.exec(FILE_OBJECTS);
  for (const f of CHAIN.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (const [i, f] of CHAIN.entries()) if (i >= 2 && i < MINE_AT && !skip.includes(i)) await d.exec(readFileSync(f, "utf8"));
  return d;
}
const MINE = readFileSync(CHAIN[MINE_AT], "utf8");


console.log("=== install ===");
{
  const d = await build([CHAIN.indexOf(find("lark_mic_waits_until_it_may_be_added"))]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; await d.exec("ROLLBACK").catch(() => {}); }
  refused("refuses to install without 20261210210000 (a mic waits until it may be added)", msg, /Refusing to install/);
}
const db = await build();
const SIG = `pg_get_functiondef('public.recorder_lark_chunk(uuid,integer,integer,bigint,text,bigint,bigint)'::regprocedure) d,
  pg_get_functiondef('public.recorder_lark_begin(uuid,integer,bigint,jsonb)'::regprocedure) b,
  pg_get_functiondef('public.lark_raw__ready_at(uuid)'::regprocedure) r,
  pg_get_functiondef('public.lark_raw_done(uuid,text,boolean)'::regprocedure) n,
  pg_get_viewdef('public.recorder_session_evidence'::regclass) v`;
const before = (await db.query(`SELECT ${SIG}`)).rows[0];
{
  let early = null;
  try { await db.query(`SELECT public.lark_raw_waits_for_recording()`); } catch (e) { early = e.message; }
  ok("before the migration the laptop's question fails (so it keeps waiting for the saved recording)", early !== null);
}
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs on the real chain, and a second time", again === null, again ?? "");
}
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const raw = async (s, p) => { await db.exec(`SET session_replication_role = replica`); try { return await q(s, p); } finally { await db.exec(`SET session_replication_role = DEFAULT`); } };
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];

{
  const after = await one(`SELECT ${SIG}`);
  eq("a mic part's checks, the mic import's first step, the 'too soon' wait and the evidence view are not touched",
    [after.d === before.d, after.b === before.b, after.r === before.r, after.n === before.n, after.v === before.v], [true, true, true, true, true]);
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  eq("claim keeps its grants; the question is for signed-in people only",
    [await ex("authenticated", "lark_raw_claim(uuid)"), await ex("anon", "lark_raw_claim(uuid)"),
     await ex("authenticated", "lark_raw_waits_for_recording()"), await ex("anon", "lark_raw_waits_for_recording()")], [true, false, true, false]);
}

// ---------------------------------------------------------------- people, class, consent
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher')`, [ADMIN, VICTOR]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
{
  const s = (await one(`INSERT INTO public.students (full_name) VALUES ('A') RETURNING id`)).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, VENUS]);
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [s]);
}
await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [VENUS]);


let day = 0;
/** A recording of a 20-minute lesson in `status`, started `startedMinAgo` minutes ago (late_after 10 minutes, no pre-start). */
const recording = async (status, startedMinAgo = 600) => {
  day++;
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, CURRENT_DATE - $3::int, '17:30', '17:50', 'Held') RETURNING id`, [VENUS, tVictor, 2 + day])).id;
  const rid = (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       'complete', 'flac', 6300000, 1500, 15000, 600000, 0.5, $3, now() - $4::numeric * interval '1 minute',
       (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes', now(), now() + interval '20 days', 'lesson'
     FROM public.sessions s WHERE s.id = $2 RETURNING id`, [VENUS, sid, VICTOR, startedMinAgo]))[0].id;
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec) VALUES ($1, 'room', 16000, 'flac'), ($1, 'teacher', 16000, 'flac')`, [rid]);
  await setStatus(rid, status);
  return rid;
};
/** The recording's status as the recorder would leave it (set directly: the recorder's own steps are tested elsewhere). */
const setStatus = (rid, status) => raw(
  `UPDATE public.class_recordings SET status = $2,
     ended_at = CASE WHEN $2 IN ('armed', 'recording') THEN NULL ELSE COALESCE(ended_at, now()) END,
     completed_at = CASE WHEN $2 = 'complete' THEN now() ELSE NULL END,
     abandon_reason = CASE WHEN $2 = 'abandoned' THEN 'never finished' ELSE NULL END
   WHERE id = $1`, [rid, status]);
const MIC_MS = 9 * 60000;
const SRC = JSON.stringify({ kind: "lark", transmitter: 1, files: [{ name: "20261210_1735_0060_32Float_H3L7.wav", bytes: 1000 }] });
const LAYOUT = JSON.stringify({ files: [{ path: "x/1/20261210_1735_0060_32Float_H3L7.wav", bytes: 1000 }] });
const rawRow = async (rid, tx, state = "uploaded") => (await raw(
  `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, duration_ms, source, layout, state, uploaded_at)
   VALUES ($1, $2, $3, $4, $5::jsonb, '{"files":[]}'::jsonb, $6, now()) RETURNING id`, [rid, tx, VICTOR, MIC_MS, SRC, state]))[0].id;
const stateOf = (id) => one(`SELECT state, error, processed_at IS NULL AS unprocessed FROM public.lark_raw_uploads WHERE id = $1`, [id]);
const CLAIM = `SELECT public.lark_raw_claim($1) AS r`;
const RAW_BEGIN = `SELECT (public.lark_raw_begin($1, $2, $3, $4::jsonb, $5::jsonb)).state AS r`;
const BEGIN = `SELECT public.recorder_lark_begin($1, $2, $3, $4::jsonb) AS r`;

console.log("=== the laptop may send a transmitter while the recording is still being saved ===");
{
  const R = await recording("recording");
  eq("still being recorded (the recorder runs past the lesson's end): the files may be sent whole", (await callAs(VICTOR, RAW_BEGIN, [R, 1, MIC_MS, SRC, LAYOUT])).r, "uploading");
  await setStatus(R, "uploading");
  eq("its last pieces still being sent: the same", (await callAs(VICTOR, RAW_BEGIN, [R, 2, MIC_MS, SRC, LAYOUT])).r, "uploading");
  eq("the laptop's question answers true", (await callAs(VICTOR, `SELECT public.lark_raw_waits_for_recording() AS r`)).r, true);
}

console.log("=== the server is not handed a mic before its lesson's recording is saved ===");
{
  // Started 10 hours ago, so the "too soon" wait is long over: only the recording's state decides here.
  const R = await recording("recording");
  const row = await rawRow(R, 1);
  refused("what the wait prevents: asked now, the mic import refuses for good", await tryAs(ADMIN, BEGIN, [R, 1, MIC_MS, SRC]), /complete recording/);
  eq("still being recorded: the server is not handed the row", (await callAs(ADMIN, CLAIM, [row])).r, false);
  eq("it stays in line, with nothing said against it", await stateOf(row), { state: "uploaded", error: null, unprocessed: true });
  await setStatus(R, "uploading");
  eq("last pieces still being sent: not handed out", (await callAs(ADMIN, CLAIM, [row])).r, false);
  await setStatus(R, "armed");
  eq("armed and never started: not handed out", (await callAs(ADMIN, CLAIM, [row])).r, false);
  refused("only an admin (the lesson server's account) takes a row, as before", await tryAs(VICTOR, CLAIM, [row]), /Admins only/);
  await setStatus(R, "complete");
  eq("the recording is saved: the server is handed the row", (await callAs(ADMIN, CLAIM, [row])).r, true);
  eq("the row is the server's now", (await stateOf(row)).state, "processing");
  eq("a second look is not handed the same row", (await callAs(ADMIN, CLAIM, [row])).r, false);
  ok("and the mic import's first step is taken", (await callAs(ADMIN, BEGIN, [R, 1, MIC_MS, SRC])).r != null);
}
{
  // Saved, but its last part may not be added yet (started 15 min ago, 9 min of audio, late_after 10): still waits.
  const R = await recording("complete", 15);
  const row = await rawRow(R, 5);
  eq("saved a moment ago: the 'too soon' wait still holds the row", (await callAs(ADMIN, CLAIM, [row])).r, false);
  await raw(`UPDATE public.class_recordings SET started_at = started_at - interval '5 minutes' WHERE id = $1`, [R]);
  eq("and hands it out once that time has passed", (await callAs(ADMIN, CLAIM, [row])).r, true);
}
{
  const R = await recording("uploading");
  const stale = await rawRow(R, 3, "processing");
  await raw(`UPDATE public.lark_raw_uploads SET updated_at = now() - interval '3 hours' WHERE id = $1`, [stale]);
  eq("a stale claim is not taken again either while the recording is not saved", (await callAs(ADMIN, CLAIM, [stale])).r, false);
  await setStatus(R, "complete");
  eq("and is taken again once it is", (await callAs(ADMIN, CLAIM, [stale])).r, true);
}
{
  // A recording that never finished: the row is handed out and the mic import answers, as before this migration.
  const R = await recording("abandoned");
  const row = await rawRow(R, 1);
  eq("an abandoned recording does not hold its mics back", (await callAs(ADMIN, CLAIM, [row])).r, true);
  refused("the mic import answers with its own reason", await tryAs(ADMIN, BEGIN, [R, 1, MIC_MS, SRC]), /abandoned|complete recording/);
  eq("a row that does not exist is not handed out", (await callAs(ADMIN, CLAIM, ["99999999-0000-4000-8000-000000000000"])).r, false);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
