// A Lark mic sent whole waits until its parts may be added: supabase/migrations/
// 20261210210000_lark_mic_waits_until_it_may_be_added.sql (Venus, 10 Dec 2026: three mics in storage minutes after
// class, all refused "Too soon after the lesson to add this part", none tried again).
//
// Runs the REAL recorder + Lark chain in an in-process Postgres, then the files-sent-whole table and this migration,
// and holds:
//   - install: refuses without the files-sent-whole table, installs twice, the helper closed, the old grants kept;
//   - the rule that made the refusal is untouched: a part the evidence view would count as live is still refused;
//   - the server is not handed a row before its last part may be added (the row stays 'uploaded'), and is handed
//     it after; a row handed out is one whose last part recorder_lark_chunk takes;
//   - a "too soon" answer puts the row back in line with no error; any other answer is as before;
//   - once: rows that failed "too soon" go back in line, never a complete mic's row or a lesson whose audio is gone.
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
  "lark_chunk_path_free", "lark_chunk_free_path_shape", "lark_import_handover", "lark_mic_waits_until_it_may_be_added"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: lark-mic-waits.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
  const d = await build([CHAIN.indexOf(find("lark_raw_uploads")), CHAIN.indexOf(find("lark_mics_up_to_8"))]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; await d.exec("ROLLBACK").catch(() => {}); }
  refused("refuses to install without 20261205170000 (files sent whole)", msg, /are not installed/);
}
const db = await build();
const before = (await db.query(`SELECT pg_get_functiondef('public.recorder_lark_chunk(uuid,integer,integer,bigint,text,bigint,bigint)'::regprocedure) d,
  pg_get_viewdef('public.recorder_session_evidence'::regclass) v`)).rows[0];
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
  const after = await one(`SELECT pg_get_functiondef('public.recorder_lark_chunk(uuid,integer,integer,bigint,text,bigint,bigint)'::regprocedure) d,
    pg_get_viewdef('public.recorder_session_evidence'::regclass) v`);
  eq("the mic part's own checks and the evidence view are not touched", [after.d === before.d, after.v === before.v], [true, true]);
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  eq("the helper is closed to signed-in users and anon", [await ex("authenticated", "lark_raw__ready_at(uuid)"), await ex("anon", "lark_raw__ready_at(uuid)")], [false, false]);
  eq("claim and done keep their grants", [await ex("authenticated", "lark_raw_claim(uuid)"), await ex("anon", "lark_raw_claim(uuid)"),
    await ex("authenticated", "lark_raw_done(uuid,text,boolean)"), await ex("anon", "lark_raw_done(uuid,text,boolean)")], [true, false, true, false]);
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
/** A complete recording of a 20-minute lesson, started `startedMinAgo` minutes ago (late_after 10 minutes, no pre-start). */
const recording = async (startedMinAgo) => {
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
  return rid;
};
const MIC_MS = 9 * 60000;                 // the mic's files, laid from the recording's start: three parts, the last ends at 9 min
const SRC = JSON.stringify({ kind: "lark", transmitter: 1, files: [{ name: "20261210_1735_0060_32Float_H3L7.wav", bytes: 1000 }] });
/** A files-sent-whole row as the laptop leaves it once every file is up. */
const rawRow = async (rid, tx, state = "uploaded", error = null) => (await raw(
  `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, duration_ms, source, layout, state, error, uploaded_at)
   VALUES ($1, $2, $3, $4, $5::jsonb, '{"files":[]}'::jsonb, $6, $7, now()) RETURNING id`, [rid, tx, VICTOR, MIC_MS, SRC, state, error]))[0].id;
const stateOf = (id) => one(`SELECT state, error, processed_at IS NULL AS unprocessed FROM public.lark_raw_uploads WHERE id = $1`, [id]);
const CLAIM = `SELECT public.lark_raw_claim($1) AS r`;
const DONE = `SELECT public.lark_raw_done($1, $2, $3)`;
const BEGIN = `SELECT public.recorder_lark_begin($1, $2, $3, $4::jsonb) AS r`;
const CH = `SELECT public.recorder_lark_chunk($1, $2, $3, $4, $5, $6, $7) AS r`;
const audio = (i) => Buffer.from(`fLaC lark ${i} `.repeat(30000));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const TOO_SOON = "HTTP 400: Too soon after the lesson to add this part: try again in a few minutes";

console.log("=== the server is not handed a mic before its last part may be added ===");
{
  // Venus, 10 Dec: the students' mic was in storage a minute after class. Here: started 15 min ago, 9 min of audio,
  // so the last part may be added 19 min after the start (9 + late_after 10): 4 minutes from now.
  const R = await recording(15);
  const row = await rawRow(R, 5);
  refused("only an admin (the lesson server's account) takes a row", await tryAs(VICTOR, CLAIM, [row]), /Admins only/);
  eq("too early: the server is not handed the row", (await callAs(ADMIN, CLAIM, [row])).r, false);
  eq("and it stays in line, with nothing said against it", await stateOf(row), { state: "uploaded", error: null, unprocessed: true });
  // What happened on 10 Dec, with the row handed out at once: the first parts go in, the last is refused.
  await callAs(ADMIN, BEGIN, [R, 5, MIC_MS, SRC]);
  ok("the first part's time has passed: it is taken", (await callAs(ADMIN, CH, [R, 5, 0, audio(0).length, sha(audio(0)), 0, 240000])).r.storage_path.includes("/mic5/"));
  refused("the last part is still refused as too soon (the rule itself is as it was)",
    await tryAs(ADMIN, CH, [R, 5, 2, audio(2).length, sha(audio(2)), 480000, MIC_MS]), /Too soon after the lesson/);
  const at = (await one(`SELECT (public.lark_raw__ready_at($1) - (SELECT started_at FROM public.class_recordings WHERE id = $2)) = interval '19 minutes 30 seconds' AS x`, [row, R])).x;
  eq("the row is ready 30 seconds after its last part may be added", at, true);

  // Five minutes later (the start moved back instead of waiting): handed out, and the last part goes in.
  await raw(`UPDATE public.class_recordings SET started_at = started_at - interval '5 minutes' WHERE id = $1`, [R]);
  eq("after that time the server is handed the row", (await callAs(ADMIN, CLAIM, [row])).r, true);
  eq("the row is the server's now", (await stateOf(row)).state, "processing");
  eq("a second look is not handed the same row", (await callAs(ADMIN, CLAIM, [row])).r, false);
  ok("and the last part is taken", (await callAs(ADMIN, CH, [R, 5, 2, audio(2).length, sha(audio(2)), 480000, MIC_MS])).r.storage_path.includes("/mic5/"));
}
{
  // A transmitter switched on long before a recording that started late: its files are laid from the recording's
  // start, so its last part ends after the recording does and it waits that much longer.
  const R = await recording(25);
  const short = await rawRow(R, 5), long = await rawRow(R, 4);
  await raw(`UPDATE public.lark_raw_uploads SET duration_ms = 24 * 60000 WHERE id = $1`, [long]);
  eq("the mic whose time has passed is handed out; the longer one waits", [(await callAs(ADMIN, CLAIM, [short])).r, (await callAs(ADMIN, CLAIM, [long])).r], [true, false]);
  await raw(`UPDATE public.class_recordings SET pre_start_ms = 20 * 60000 WHERE id = $1`, [R]);
  eq("audio from before the server's Start counts from the first sample (pre_start_ms)", (await callAs(ADMIN, CLAIM, [long])).r, true);
}
{
  const R = await recording(1);
  const row = await rawRow(R, 2);
  await raw(`UPDATE public.class_recordings SET started_at = NULL WHERE id = $1`, [R]);
  eq("a recording with no start waits for nothing (as before)", (await callAs(ADMIN, CLAIM, [row])).r, true);
  const R2 = await recording(600);
  const stale = await rawRow(R2, 2, "processing");
  await raw(`UPDATE public.lark_raw_uploads SET updated_at = now() - interval '3 hours' WHERE id = $1`, [stale]);
  eq("a claim that went stale is still taken again", (await callAs(ADMIN, CLAIM, [stale])).r, true);
  const failed = await rawRow(R2, 3, "failed", "consent");
  eq("a failed row is not handed out", (await callAs(ADMIN, CLAIM, [failed])).r, false);
}

console.log("=== 'too soon' is a wait, not a failure ===");
{
  const R = await recording(600);
  const a = await rawRow(R, 1, "processing"), b = await rawRow(R, 2, "processing"), c = await rawRow(R, 3, "processing"), d = await rawRow(R, 4, "processing");
  await callAs(ADMIN, DONE, [a, TOO_SOON, false]);   // what the server's code of 10 Dec sends: final
  eq("'too soon' sent as final goes back in line, with no error", await stateOf(a), { state: "uploaded", error: null, unprocessed: true });
  await callAs(ADMIN, DONE, [b, "HTTP 400: 1 child(ren) enrolled that day have no recording consent on record", false]);
  eq("a real refusal is final and said, as before", await stateOf(b), { state: "failed", error: "HTTP 400: 1 child(ren) enrolled that day have no recording consent on record", unprocessed: false });
  await callAs(ADMIN, DONE, [c, "stopped", true]);
  eq("a dropped line goes back in line with its note, as before", await stateOf(c), { state: "uploaded", error: "stopped", unprocessed: true });
  await callAs(ADMIN, DONE, [d, null, false]);
  eq("done is done, as before", await stateOf(d), { state: "done", error: null, unprocessed: false });
  refused("only an admin says a row is done", await tryAs(VICTOR, DONE, [a, null, false]), /Admins only/);
}

console.log("=== once: the rows 'too soon' already stopped go back in line ===");
{
  const venus = await recording(600), complete = await recording(600), gone = await recording(600), asked = await recording(600);
  const v1 = await rawRow(venus, 1, "failed", TOO_SOON), v4 = await rawRow(venus, 4, "failed", TOO_SOON), v5 = await rawRow(venus, 5, "failed", TOO_SOON);
  const other = await rawRow(venus, 2, "failed", "HTTP 400: Someone else is adding transmitter 2 to this lesson");
  const c1 = await rawRow(complete, 1, "failed", TOO_SOON);
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec, import_state, import_by, import_started_at, import_updated_at, import_completed_at, expected_ms)
             VALUES ($1, 'mic1', 16000, 'flac', 'complete', $2, now(), now(), now(), $3)`, [complete, ADMIN, MIC_MS]);
  const g1 = await rawRow(gone, 1, "failed", TOO_SOON);
  await raw(`UPDATE public.class_recordings SET audio_deleted_at = now() WHERE id = $1`, [gone]);
  const a1 = await rawRow(asked, 1, "failed", TOO_SOON);
  await raw(`UPDATE public.class_recordings SET deletion_requested_at = now() WHERE id = $1`, [asked]);
  await raw(`UPDATE public.lark_raw_uploads SET processed_at = now() WHERE state = 'failed'`);
  await db.exec(MINE);
  eq("Venus's three mics are back in line, with no error", [await stateOf(v1), await stateOf(v4), await stateOf(v5)], Array(3).fill({ state: "uploaded", error: null, unprocessed: true }));
  eq("a row that failed for another reason is left", (await stateOf(other)).state, "failed");
  eq("a complete mic's row, a lesson whose audio is deleted and one asked to be deleted are left",
    [(await stateOf(c1)).state, (await stateOf(g1)).state, (await stateOf(a1)).state], ["failed", "failed", "failed"]);
  eq("the server is handed a row put back (its time passed long ago)", (await callAs(ADMIN, CLAIM, [v4])).r, true);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
