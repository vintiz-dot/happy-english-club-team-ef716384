// A Lark file the voice engine left out waits for the teacher's decision:
// supabase/migrations/20261130180000_lark_file_decisions.sql (owner, 30 Nov 2026: the engine leaves a wrong file out
// and says so; the recording is KEPT until the teacher decides; "Delete it" really deletes that file's audio; "Use it
// anyway" makes the engine include it).
//
// Runs the REAL recorder + lesson monitor chain in an in-process Postgres, then this migration, and holds:
//   - install: refuses without the Lark tracks or when the deletion rule is not the one it patches; installs twice;
//   - the chunk rule on Sun Class's geometry (a 30-minute file at offset 0, 4-minute chunks): 0-6 wholly, 7 shared;
//   - who decides (the lesson's teacher, an admin) and who does not (another teacher, a family or student account,
//     anon, nobody signed in), every error code in the contract's order, use <-> delete until the deletion is done;
//   - the deletion done: service role only, the exact seqs, nothing while an object is in R2 or Supabase, final;
//   - the page's list (copy_of named by the other lesson's class and date, needs_decision, a teacher of another class
//     gets nothing) and the derived position of good files past the end of the room recording;
//   - the deletion rule: kept while a file waits or a 'use' is newer than the report, due again after;
//   - a complete recording missing some mic objects still takes updates, is listed for retention, is marked deleted
//     once everything is gone, and its row can be deleted.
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
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "lesson_monitor_report_voice_part",
  "recorder_audio_kept_for_voice_groups", "recorder_lark_tracks", "lesson_monitor_report_mics_part",
  "transcribe_stopped_late_recordings", "lark_mics_for_late_stopped", "cover_from_counts_late_stopped",
  "lark_file_decisions"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: recorder-lark-file-decisions.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
const LARK_TRACKS = 13, MINE_AT = CHAIN.length - 1;
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
// Compared with object keys sorted (jsonb orders keys its own way); arrays keep their order.
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) && !(x instanceof Date)
  ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

async function build(upTo) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  await d.exec(FILE_OBJECTS);
  for (const f of CHAIN.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (const f of CHAIN.slice(2, upTo)) await d.exec(readFileSync(f, "utf8"));
  return d;
}
const MINE = readFileSync(CHAIN[MINE_AT], "utf8");
const DELETABLE = "public.recorder_transcribed_audio_deletable(uuid,timestamptz)";

console.log("=== install ===");
{
  const d = await build(LARK_TRACKS);   // no Lark tracks yet
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; await d.exec("ROLLBACK").catch(() => {}); }
  refused("refuses to install without the Lark tracks (20261128120000)", msg, /Refusing to install: the Lark tracks/);
}
{
  const d = await build(MINE_AT);
  const def = (await d.query(`SELECT pg_get_functiondef($1::regprocedure) d`, [DELETABLE])).rows[0].d;
  await d.exec(def.replace("AND NOT public.recorder_mic_import_in_progress(r.id, p_now)", "AND true"));
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; await d.exec("ROLLBACK").catch(() => {}); }
  refused("refuses when the deletion rule is not the one it was written against", msg, /not the function this file was written against/);
  eq("and changed nothing", (await d.query(`SELECT to_regclass('public.recorder_lark_file_decisions') IS NULL AS none`)).rows[0].none, true);
}
const db = await build(MINE_AT);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const defBefore = (await one(`SELECT pg_get_functiondef($1::regprocedure) d`, [DELETABLE])).d;
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs on the real chain, and a second time", again === null, again ?? "");
  const def = (await one(`SELECT pg_get_functiondef($1::regprocedure) d`, [DELETABLE])).d;
  eq("the deletion rule asks recorder__lark_files_waiting once, after two installs", (def.match(/recorder__lark_files_waiting\(r\.id\)/g) || []).length, 1);
  eq("and nothing else in it changed", def.replace(/\s*AND NOT public\.recorder__lark_files_waiting\(r\.id\)/, ""), defBefore);
  eq("the mic-import line (where 20261130190000 patches next) is still there exactly once",
    def.split("AND NOT public.recorder_mic_import_in_progress(r.id, p_now)").length - 1, 1);
  {
    // As 20261130190000 will: append at that line; the result keeps both conditions, and a second paste of ours is a no-op.
    const d = await build(MINE_AT);
    await d.exec(MINE);
    const mine = (await d.query(`SELECT pg_get_functiondef($1::regprocedure) d`, [DELETABLE])).rows[0].d;
    await d.exec(mine.replace("AND NOT public.recorder_mic_import_in_progress(r.id, p_now)",
      "AND NOT public.recorder_mic_import_in_progress(r.id, p_now) AND (SELECT true)"));
    let again = null;
    try { await d.exec(MINE); } catch (e) { again = e.message; await d.exec("ROLLBACK").catch(() => {}); }
    const after = (await d.query(`SELECT pg_get_functiondef($1::regprocedure) d`, [DELETABLE])).rows[0].d;
    eq("after a later patch at the same line, pasting this file again changes nothing",
      [again, after.includes("AND (SELECT true)"), (after.match(/recorder__lark_files_waiting\(r\.id\)/g) || []).length], [null, true, 1]);
  }
  eq("it stays SECURITY INVOKER", (await one(`SELECT prosecdef FROM pg_proc WHERE oid = $1::regprocedure`, [DELETABLE])).prosecdef, false);
}
const raw = async (s, p) => { await db.exec(`SET session_replication_role = replica`); try { return await q(s, p); } finally { await db.exec(`SET session_replication_role = DEFAULT`); } };
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];

// ---------------------------------------------------------------- people, classes
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), PARENT = U(4), KID = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, PARENT, KID]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'family'),($5,'student')`, [ADMIN, VICTOR, OTHER, PARENT, KID]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const SUN = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Sun Class', $1) RETURNING id`, [tVictor])).id;
const PILOT = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pilot', $1) RETURNING id`, [tOther])).id;
const kid = (await one(`INSERT INTO public.students (full_name) VALUES ('A') RETURNING id`)).id;
await q(`INSERT INTO public.family_students VALUES ($1, $2)`, [PARENT, kid]);
await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1, $2)`, [kid, SUN]);

const sha = (s) => createHash("sha256").update(s).digest("hex");
/** A complete two-hour lesson recording of `cls`, `daysAgo` days ago, started by `user`. */
const recording = async (cls, teacherId, user, daysAgo, status = "complete") => {
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, CURRENT_DATE - $3::int, '13:00', '15:00', 'Held') RETURNING id`, [cls, teacherId, daysAgo])).id;
  const rid = (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose,
       audio_deleted_at)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       $4, 'flac', 8400000, 1500, 15000, 600000, 0.5, $3,
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '4 minutes',
       (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes',
       now(), now() + interval '20 days', 'lesson',
       CASE WHEN $4 = 'deleted' THEN now() END
     FROM public.sessions s WHERE s.id = $2 RETURNING id`, [cls, sid, user, status]))[0].id;
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec) VALUES ($1, 'room', 16000, 'flac'), ($1, 'teacher', 16000, 'flac')`, [rid]);
  return { rid, sid };
};
/** A mic track as recorder_lark_finish leaves it; files: [name, offset_ms, duration_ms]. */
const micTrack = (rid, track, files, state = "complete", by = VICTOR) => raw(
  `INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec, source, import_state, import_by,
     import_started_at, import_updated_at, import_completed_at, expected_ms)
   VALUES ($1, $2, 16000, 'flac', $3::jsonb, $4, $5, now() - interval '1 day', now() - interval '1 day',
     CASE WHEN $4 = 'complete' THEN now() - interval '1 day' END, $6)`,
  [rid, track, JSON.stringify({ kind: "lark", transmitter: Number(track.slice(3)),
    files: files.map(([name, offset_ms, duration_ms]) => ({ name, bytes: 1000, offset_ms, duration_ms })) }),
   state, by, files.reduce((m, f) => Math.max(m, f[1] + f[2]), 0)]);
const inR2 = (path) => q(`INSERT INTO public.file_objects (bucket_id, path, owner, size_bytes, mime_type)
  VALUES ('class-recorder-audio', $1, $2, 5000, 'audio/flac') ON CONFLICT (bucket_id, path) DO NOTHING`, [path, VICTOR]);
const inSupabase = (path) => q(`INSERT INTO storage.objects (bucket_id, name, owner, metadata)
  VALUES ('class-recorder-audio', $1, $2, '{"size":"5000"}'::jsonb)`, [path, VICTOR]);
/** 4-minute chunks over totalMs; even seqs' files in R2, odd ones in Supabase. */
const chunks = async (rid, cls, track, totalMs) => {
  const paths = [];
  for (let i = 0; i * 240000 < totalMs; i++) {
    const t0 = i * 240000, t1 = Math.min(t0 + 240000, totalMs);
    const p = `${cls}/${rid}/${track}/${String(i).padStart(6, "0")}.flac`;
    await raw(`INSERT INTO public.class_recording_chunks (recording_id, track, seq, storage_path, byte_size, sha256, t_start_ms, t_end_ms, stored_size, confirmed_at, registered_by)
       VALUES ($1, $2, $3, $4, 5000, $5, $6, $7, 5000, now(), $8)`, [rid, track, i, p, sha(p), t0, t1, VICTOR]);
    await (i % 2 === 0 ? inR2(p) : inSupabase(p));
    paths.push(p);
  }
  await raw(`UPDATE public.class_recording_tracks SET chunk_count = $3, total_ms = $4 WHERE recording_id = $1 AND track = $2`, [rid, track, paths.length, totalMs]);
  return paths;
};
const report = (rid, cls, sid, body, hoursAgo = 4) => raw(
  `INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date, teacher_user_id, made_by, made_at, job_version, body)
   SELECT r.id, r.class_id, r.session_id, r.session_date, $2, $2, now() - $3::int * interval '1 hour', 'pilot-0.1', $4::jsonb
   FROM public.class_recordings r WHERE r.id = $1`, [rid, VICTOR, hoursAgo, JSON.stringify(body)])
  .then(() => raw(`INSERT INTO public.lesson_monitor_runs (recording_id, class_id, outcome, by_user, at)
     VALUES ($1, $2, 'report_made', $3, now() - $4::int * interval '1 hour')`, [rid, cls, VICTOR, hoursAgo]));

// ---------------------------------------------------------------- the lessons
// The pilot (28 Nov): its mic4 file was later uploaded again as Sun Class's mic1.
const P = await recording(PILOT, tOther, OTHER, 3);
const pDate = (await one(`SELECT session_date::text AS d FROM public.class_recordings WHERE id = $1`, [P.rid])).d;
// Sun Class: mic1 = the copied pilot file (0-30 min) then the lesson's own file; mic2 and mic4 for the other rules.
const { rid: R, sid: RS } = await recording(SUN, tVictor, VICTOR, 1);
const COPY = "20251008_2228_0005_32Float.wav", OWN = "20251008_2258_0006_32Float.wav";
await micTrack(R, "mic1", [[COPY, 0, 1800000], [OWN, 1800000, 3600000]]);
const mic1 = await chunks(R, SUN, "mic1", 5400000);
await micTrack(R, "mic2", [["M2_A.wav", 0, 1800000], ["M2_B.wav", 1800000, 1800000], ["M2_C.wav", 3600000, 600000]]);
await micTrack(R, "mic4", [["M4_A.wav", 0, 1800000], ["M4_B.wav", 1800000, 60000], ["M4_C.wav", 1860000, 1800000], ["M4_D.wav", 3660000, 1800000]]);
const BODY = {
  schema: "hec-lesson-monitor/1", lines: [],
  lesson: { duration_s: 7200, transcribed_track: "composite" },
  flags: [{ kind: "room_missing", t: 5526, text: "Room recording stops at 92:06." }],
  mics: { teacher_worn: true, alignment: { reference: "room", tracks: {
    mic1: { ok: true, files: [
      { file: COPY, ok: false, reason: "copy_of_another_lesson", room_from_s: null, room_to_s: null, copy_of: { recording: P.rid, track: "mic4" } },
      { file: OWN, ok: true, reason: null, room_from_s: 1500, room_to_s: 5100 }] },
    mic2: { ok: true, files: [
      { file: "M2_A.wav", ok: true, room_from_s: 3521, room_to_s: 5321 },
      { file: "M2_B.wav", ok: false, reason: "windows_disagree" },
      { file: "M2_C.wav", ok: false, reason: "too_few_shared_windows" }] } } } },
  // The engine's fallback names every mic's files; a mic with alignment lines is read from those.
  settings: { lark: { files: {
    mic1: [{ file: OWN, ok: false, reason: "no_line" }],
    mic4: [
      { file: "M4_A.wav", ok: false, reason: "windows_disagree", room_from_s: 2000, room_to_s: 3800 },
      { file: "M4_B.wav", ok: false, reason: "track_too_short" },
      { file: "M4_C.wav", ok: true, room_from_s: 3860, room_to_s: 5660 },
      { file: "M4_D.wav", ok: false, reason: "mostly_outside_the_room_recording", room_from_s: 5360, room_to_s: 7160 }] } } },
};
await report(R, SUN, RS, BODY);

const DECIDE = `SELECT public.recorder_lark_file_decide($1, $2, $3, $4) AS r`;
const decide = async (uid, track, file, d, rid = R) => (await callAs(uid, DECIDE, [rid, track, file, d])).r;
const tryDecide = (uid, track, file, d, rid = R, role) => tryAs(uid, DECIDE, [rid, track, file, d], role);
const CHUNKS = `SELECT seq, wholly FROM public.recorder_lark_file_chunks($1, $2, $3)`;
const MARK = `SELECT public.recorder_lark_file_mark_deleted($1, $2, $3, $4::int[], $5::int[]) AS r`;
const mark = async (file, del, kept, track = "mic1") => (await callAs(null, MARK, [R, track, file, del, kept], "service_role")).r;
const LIST = `SELECT public.recorder_lark_left_out_files($1) AS r`;
const list = async (uid, sid = RS) => (await callAs(uid, LIST, [sid])).r;
const deletable = async (rid) => (await callAs(null, `SELECT public.recorder_transcribed_audio_deletable($1) AS d`, [rid], "service_role")).d;
const waiting = async (rid) => (await callAs(null, `SELECT public.recorder__lark_files_waiting($1) AS w`, [rid], "service_role")).w;
const due = async (rid) => (await as(null, () => db.query(`SELECT recording_id FROM public.recorder_retention_due() WHERE recording_id = $1`, [rid]), "service_role")).rows.length;
const row = (file, track = "mic1") => one(`SELECT decision, decided_by, deleted_at, deleted_seqs, kept_seqs FROM public.recorder_lark_file_decisions WHERE recording_id = $1 AND track = $2 AND file_name = $3`, [R, track, file]);

console.log("=== the table ===");
eq("authenticated has SELECT, INSERT, UPDATE, DELETE on it (PostgREST would call it missing otherwise)",
  (await one(`SELECT has_table_privilege('authenticated', 'public.recorder_lark_file_decisions', 'SELECT') AND has_table_privilege('authenticated', 'public.recorder_lark_file_decisions', 'INSERT')
     AND has_table_privilege('authenticated', 'public.recorder_lark_file_decisions', 'UPDATE') AND has_table_privilege('authenticated', 'public.recorder_lark_file_decisions', 'DELETE') AS g`)).g, true);
eq("the service role has all of it",
  (await one(`SELECT has_table_privilege('service_role', 'public.recorder_lark_file_decisions', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS g`)).g, true);
eq("RLS is on, with one SELECT policy and no write policy",
  [(await one(`SELECT relrowsecurity FROM pg_class WHERE oid = 'public.recorder_lark_file_decisions'::regclass`)).relrowsecurity,
   (await q(`SELECT cmd FROM pg_policies WHERE tablename = 'recorder_lark_file_decisions'`)).map((p) => p.cmd)], [true, ["SELECT"]]);
refused("a teacher cannot write a decision directly", await tryAs(VICTOR, `INSERT INTO public.recorder_lark_file_decisions (recording_id, class_id, track, file_name, decision, decided_by) VALUES ($1, $2, 'mic1', $3, 'use', $4)`, [R, SUN, COPY, VICTOR]), /row-level security/);
eq("the functions are closed to anon", (await q(`SELECT bool_or(has_function_privilege('anon', p.oid, 'EXECUTE')) AS a FROM pg_proc p
  WHERE proname IN ('recorder_lark_file_chunks','recorder_lark_file_decide','recorder_lark_file_mark_deleted','recorder_lark_left_out_files',
                    'recorder__lark_files_waiting','recorder__lark_report_lines','recorder__lark_file_span','recorder__lark_file_decision_before_update')`))[0].a, false);
eq("a signed-in person may decide and list, and nothing else", (await q(`SELECT proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS a FROM pg_proc p
  WHERE proname IN ('recorder_lark_file_chunks','recorder_lark_file_decide','recorder_lark_file_mark_deleted','recorder_lark_left_out_files',
                    'recorder__lark_report_lines','recorder__lark_file_span') ORDER BY 1`)).map((r) => [r.proname, r.a]),
  [["recorder__lark_file_span", false], ["recorder__lark_report_lines", false], ["recorder_lark_file_chunks", false],
   ["recorder_lark_file_decide", true], ["recorder_lark_file_mark_deleted", false], ["recorder_lark_left_out_files", true]]);

console.log("=== the chunk rule (Sun Class: a 30-minute file at offset 0, 4-minute chunks) ===");
{
  const c = (await as(null, () => db.query(CHUNKS, [R, "mic1", COPY]), "service_role")).rows;
  eq("chunks 0-7 overlap the copied file; 0-6 lie wholly inside, 7 (28-32 min) is shared with the next file",
    c.map((x) => [x.seq, x.wholly]), [[0, true], [1, true], [2, true], [3, true], [4, true], [5, true], [6, true], [7, false]]);
  const o = (await as(null, () => db.query(CHUNKS, [R, "mic1", OWN]), "service_role")).rows;
  eq("the lesson's own file: 7 shared, 8-22 wholly (the last one shorter)", [o[0].seq, o[0].wholly, o.length, o.slice(1).every((x) => x.wholly), o.at(-1).seq], [7, false, 16, true, 22]);
  eq("an unknown file has no chunks", (await as(null, () => db.query(CHUNKS, [R, "mic1", "nope.wav"]), "service_role")).rows.length, 0);
  refused("only the service role asks it", await tryAs(VICTOR, CHUNKS, [R, "mic1", COPY]), /permission denied/);
}

console.log("=== the lines the page and the deletion rule read (reports saved before 'mostly outside') ===");
{
  const L = async (body) => (await q(`SELECT track, file, reason, reason_derived AS d, room_from_s AS a, room_to_s AS b, needs_decision AS w
     FROM public.recorder__lark_report_lines($1, $2::jsonb)`, [R, JSON.stringify(body)]));
  const A = { file: "M2_A.wav", ok: true, room_from_s: 3521, room_to_s: 5321 };
  const B = { file: "M2_B.wav", ok: false, reason: "windows_disagree" };
  const mk = (files, top = {}) => ({ lesson: { duration_s: 7200 }, flags: [{ kind: "room_missing", t: 5526 }], mics: { alignment: { tracks: { mic2: { files } } } }, ...top });
  const pick = async (body, file = "M2_B.wav") => { const r = (await L(body)).find((x) => x.file === file); return r && [r.reason, r.d, r.a, r.b, r.w]; };
  eq("Sun Class numbers: after its neighbour at 3521 s it spans 5321-7121 s, the room ends at 5526 s: mostly outside",
    await pick(mk([A, B])), ["mostly_outside_the_room_recording", true, 5321, 7121, false]);
  eq("too_few_shared_windows is placed the same way", await pick(mk([A, { ...B, reason: "too_few_shared_windows" }])), ["mostly_outside_the_room_recording", true, 5321, 7121, false]);
  eq("past the room's end entirely: outside_the_room_recording", await pick(mk([A, B], { flags: [{ kind: "room_missing", t: 5300 }] })), ["outside_the_room_recording", true, 5321, 7121, false]);
  eq("room_missing without a t: the lesson's length (7200 s) is the end, 1800 s inside: the reason stands and it waits",
    await pick(mk([A, B], { flags: [{ kind: "room_missing", text: "Room missing" }] })), ["windows_disagree", false, null, null, true]);
  eq("no room end known: the reason stands", await pick(mk([A, B], { flags: [], lesson: {} })), ["windows_disagree", false, null, null, true]);
  eq("a line WITH room_from_s is never re-derived", await pick(mk([A, { ...B, room_from_s: 6000, room_to_s: 7800 }])), ["windows_disagree", false, 6000, 7800, true]);
  eq("nor a copy of another lesson", await pick(mk([A, { ...B, reason: "copy_of_another_lesson" }])), ["copy_of_another_lesson", false, null, null, true]);
  eq("nor a file that overlaps another", await pick(mk([A, { ...B, reason: "overlaps_another_file" }])), ["overlaps_another_file", false, null, null, true]);
  eq("no lined-up neighbour on the track: the reason stands", await pick(mk([{ ...A, ok: false, reason: "no_line" }, B])), ["windows_disagree", false, null, null, true]);
  eq("the engine's own mostly_outside_the_room_recording does not wait", await pick(mk([A, { ...B, reason: "mostly_outside_the_room_recording", room_from_s: 5321, room_to_s: 7121 }])),
    ["mostly_outside_the_room_recording", false, 5321, 7121, false]);
  eq("nor outside_the_room_recording, track_too_short, not_in_track, deleted_by_teacher",
    await Promise.all(["outside_the_room_recording", "track_too_short", "not_in_track", "deleted_by_teacher"].map((reason) => pick(mk([A, { ...B, reason, room_from_s: 1 }])).then((x) => x[4]))),
    [false, false, false, false]);
  eq("the first line of a file counts", await pick(mk([A, { ...B, reason: "no_line", room_from_s: 1 }, B])), ["no_line", false, 1, null, true]);
  eq("settings.lark.files is read for a mic the alignment does not list", (await L({ settings: { lark: { files: { mic2: [B] } } } })).map((x) => [x.track, x.file, x.w]), [["mic2", "M2_B.wav", true]]);
  eq("and ignored for one it does", (await L({ mics: { alignment: { tracks: { mic2: { files: [A] } } } }, settings: { lark: { files: { mic2: [B] } } } })).map((x) => x.file), ["M2_A.wav"]);
  eq("a body with no lines has none", (await L({ schema: "hec-lesson-monitor/1" })).length, 0);
}

console.log("=== the deletion rule, before any decision ===");
eq("files wait (the copy and M4_A)", await waiting(R), true);
eq("so the audio is not deletable 4 hours after the report", await deletable(R), false);
eq("and not listed as due", await due(R), 0);
eq("a teacher may still ask the retention list (the helper is granted)", await tryAs(VICTOR, `SELECT * FROM public.recorder_retention_due()`, []), null);

console.log("=== the page's list ===");
{
  const l = await list(VICTOR);
  eq("one recording, with its report and lesson length", [l.recordings.length, l.recordings[0].recording_id, l.recordings[0].lesson_s, l.recordings[0].audio_deleted, !!l.recordings[0].report_made_at],
    [1, R, 7200, false, true]);
  const f = l.recordings[0].files;
  eq("the files left out, in track order (ok lines and the ignored fallback are not listed)",
    f.map((x) => [x.track, x.file, x.reason, x.needs_decision]),
    [["mic1", COPY, "copy_of_another_lesson", true], ["mic2", "M2_B.wav", "mostly_outside_the_room_recording", false],
     ["mic2", "M2_C.wav", "outside_the_room_recording", false], ["mic4", "M4_A.wav", "windows_disagree", true],
     ["mic4", "M4_B.wav", "track_too_short", false], ["mic4", "M4_D.wav", "mostly_outside_the_room_recording", false]]);
  eq("the copy names the lesson it came from: class and date, nothing else", f[0].copy_of, { class_name: "Pilot", session_date: pDate });
  eq("its line otherwise as the engine wrote it, no decision yet",
    [f[0].ok, f[0].forced_by_teacher, f[0].room_from_s, f[0].decision, f[0].decided_at, f[0].deleted_at, f[0].deleted_chunks, f[0].kept_chunks, f[0].reason_derived],
    [false, false, null, null, null, null, 0, 0, false]);
  eq("derived positions are rounded to 0.1 s and marked", [f[1].room_from_s, f[1].room_to_s, f[1].reason_derived, f[2].room_from_s, f[2].room_to_s, f[2].reason_derived],
    [5321, 7121, true, 7121, 7721, true]);
  eq("an engine reason is not marked derived", [f[5].reason_derived, f[5].room_from_s], [false, 5360]);
  eq("an admin sees the same list", JSON.stringify((await list(ADMIN)).recordings[0].files), JSON.stringify(f));
  eq("a teacher of another class gets nothing", await list(OTHER), { recordings: [] });
  eq("nor a family or a student account", [await list(PARENT), await list(KID)], [{ recordings: [] }, { recordings: [] }]);
  eq("nor a lesson without a report or a decision (the pilot, asked by its own teacher)", await list(OTHER, P.sid), { recordings: [] });
  refused("anon may not ask", await tryAs(null, LIST, [RS], "anon"), /permission denied/);
}

console.log("=== who decides ===");
refused("a teacher of another class may not", await tryDecide(OTHER, "mic1", COPY, "delete"), /^LARK_FILE: not_allowed$/);
refused("nor a family account", await tryDecide(PARENT, "mic1", COPY, "delete"), /^LARK_FILE: not_allowed$/);
refused("nor a student account", await tryDecide(KID, "mic1", COPY, "use"), /^LARK_FILE: not_allowed$/);
refused("nor anon", await tryDecide(null, "mic1", COPY, "delete", R, "anon"), /permission denied/);
refused("nobody signed in", await tryDecide(null, "mic1", COPY, "delete"), /^LARK_FILE: not_signed_in$/);
refused("the service role without a person", await tryDecide(null, "mic1", COPY, "delete", R, "service_role"), /^LARK_FILE: not_signed_in$/);
{
  const e = await as(OTHER, () => db.query(DECIDE, [R, "mic1", COPY, "delete"])).catch((x) => x);
  eq("not_allowed is SQLSTATE 42501", e.code, "42501");
}
refused("unknown recording", await tryDecide(VICTOR, "mic1", COPY, "delete", U(9)), /^LARK_FILE: unknown_recording$/);
refused("not_allowed comes before a bad decision", await tryDecide(OTHER, "mic1", COPY, "maybe"), /^LARK_FILE: not_allowed$/);
refused("a bad decision", await tryDecide(VICTOR, "mic1", COPY, "maybe"), /^LARK_FILE: bad_decision$/);
refused("a mic the lesson does not have", await tryDecide(VICTOR, "mic3", COPY, "delete"), /^LARK_FILE: unknown_track$/);
refused("the room track", await tryDecide(VICTOR, "room", COPY, "delete"), /^LARK_FILE: unknown_track$/);
refused("mic5", await tryDecide(VICTOR, "mic5", COPY, "delete"), /^LARK_FILE: unknown_track$/);
refused("a file that is not on the track", await tryDecide(VICTOR, "mic1", "M2_A.wav", "delete"), /^LARK_FILE: unknown_file$/);
refused("no file", await tryDecide(VICTOR, "mic1", null, "delete"), /^LARK_FILE: unknown_file$/);
{
  const I = await recording(SUN, tVictor, VICTOR, 5);
  await micTrack(I.rid, "mic1", [["TX1_0001.WAV", 0, 600000]], "importing");
  refused("a mic still importing", await tryDecide(VICTOR, "mic1", "TX1_0001.WAV", "delete", I.rid), /^LARK_FILE: import_not_finished$/);
  const D = await recording(SUN, tVictor, VICTOR, 6, "deleted");
  await micTrack(D.rid, "mic1", [["TX1_0001.WAV", 0, 600000]]);
  refused("a recording whose audio is already deleted", await tryDecide(VICTOR, "mic1", "TX1_0001.WAV", "use", D.rid), /^LARK_FILE: audio_already_deleted$/);
}
{
  const a = await decide(ADMIN, "mic4", "M4_A.wav", "delete");
  eq("an admin may decide", [a.ok, a.decision, a.track, a.file], [true, "delete", "mic4", "M4_A.wav"]);
  eq("the copy still waits", await waiting(R), true);
  const u = await decide(VICTOR, "mic1", COPY, "use");
  eq("the lesson's teacher: 'use' answers no chunks", [u.ok, u.decision, u.recording_id, u.class_id, u.offset_ms, u.duration_ms, u.chunks], [true, "use", R, SUN, 0, 1800000, []]);
  eq("a 'use' newer than the report keeps the audio", [await waiting(R), await deletable(R)], [true, false]);
  const d = await decide(ADMIN, "mic1", COPY, "delete");
  eq("'delete' answers the overlapping chunks, wholly or shared", d.chunks.map((c) => [c.seq, c.wholly, c.path === mic1[c.seq]]),
    [[0, true, true], [1, true, true], [2, true, true], [3, true, true], [4, true, true], [5, true, true], [6, true, true], [7, false, true]]);
  eq("the row: delete, by the admin", [(await row(COPY)).decision, (await row(COPY)).decided_by], ["delete", ADMIN]);
  await decide(VICTOR, "mic1", COPY, "use");
  eq("use -> delete -> use: the row follows, by the teacher", [(await row(COPY)).decision, (await row(COPY)).decided_by, (await row(COPY)).deleted_seqs], ["use", VICTOR, null]);
  eq("one row per file", (await one(`SELECT count(*)::int n FROM public.recorder_lark_file_decisions WHERE recording_id = $1`, [R])).n, 2);
  eq("the teacher reads the decisions (RLS), another teacher none", [
    (await as(VICTOR, () => db.query(`SELECT count(*)::int n FROM public.recorder_lark_file_decisions`))).rows[0].n,
    (await as(OTHER, () => db.query(`SELECT count(*)::int n FROM public.recorder_lark_file_decisions`))).rows[0].n,
    (await as(PARENT, () => db.query(`SELECT count(*)::int n FROM public.recorder_lark_file_decisions`))).rows[0].n], [2, 0, 0]);
  await as(VICTOR, () => db.query(`UPDATE public.recorder_lark_file_decisions SET decision = 'delete'`));
  eq("a teacher's direct UPDATE changes nothing (no write policy)", (await row(COPY)).decision, "use");
}

console.log("=== the deletion done ===");
refused("only the service role marks a file deleted", await tryAs(VICTOR, MARK, [R, "mic1", COPY, [0, 1, 2, 3, 4, 5, 6], [7]]), /permission denied/);
eq("refused (false) while the decision is 'use'", await mark(COPY, [0, 1, 2, 3, 4, 5, 6], [7]), false);
eq("refused (false) for a file with no decision", await mark(OWN, [], []), false);
await decide(VICTOR, "mic1", COPY, "delete");
eq("with every file decided, nothing waits: deletable 3 hours after the report", [await waiting(R), await deletable(R), await due(R)], [false, true, 1]);
eq("refused (false) when a wholly-inside chunk is missing from the list", await mark(COPY, [0, 1, 2, 3, 4, 5], [7]), false);
eq("refused (false) when the shared chunk is listed as deleted", await mark(COPY, [0, 1, 2, 3, 4, 5, 6, 7], []), false);
eq("refused (false) when the kept list is wrong", await mark(COPY, [0, 1, 2, 3, 4, 5, 6], []), false);
refused("refused while the files are still in storage", await tryAs(null, MARK, [R, "mic1", COPY, [6, 5, 4, 3, 2, 1, 0], [7]], "service_role"), /^LARK_FILE: object_still_present$/);
await q(`DELETE FROM public.file_objects WHERE path = ANY($1)`, [mic1.slice(0, 7)]);
refused("...in Supabase (the odd seqs) as well as in R2", await tryAs(null, MARK, [R, "mic1", COPY, [0, 1, 2, 3, 4, 5, 6], [7]], "service_role"), /^LARK_FILE: object_still_present$/);
await inR2(mic1[4]);
await q(`DELETE FROM storage.objects WHERE name = ANY($1)`, [mic1.slice(0, 7)]);
refused("...and when one is back in R2", await tryAs(null, MARK, [R, "mic1", COPY, [0, 1, 2, 3, 4, 5, 6], [7]], "service_role"), /^LARK_FILE: object_still_present$/);
await q(`DELETE FROM public.file_objects WHERE path = $1`, [mic1[4]]);
eq("marked once the file's own chunks are gone from both stores (seqs in any order)", await mark(COPY, [6, 5, 4, 3, 2, 1, 0, 0], [7]), true);
{
  const r = await row(COPY);
  eq("the row: deleted, chunks 0-6 deleted, 7 kept", [!!r.deleted_at, r.deleted_seqs, r.kept_seqs], [true, [0, 1, 2, 3, 4, 5, 6], [7]]);
  eq("no chunk ROW is touched, and the shared chunk's file stays", [(await one(`SELECT count(*)::int n FROM public.class_recording_chunks WHERE recording_id = $1 AND track = 'mic1'`, [R])).n,
    (await one(`SELECT public.recorder__object_present($1) AS p`, [mic1[7]])).p], [23, true]);
  const a = await one(`SELECT actor, student_id, detail FROM public.recorder_audit_log WHERE recording_id = $1 AND action = 'audio_deleted'`, [R]);
  eq("logged as audio_deleted, kind lark_file, no child", a, { actor: null, student_id: null, detail: { kind: "lark_file", track: "mic1", file: COPY, chunks: 7 } });
  eq("marking again says true and changes nothing", [await mark(COPY, [0, 1, 2, 3, 4, 5, 6], [7]), (await row(COPY)).deleted_at.getTime()], [true, r.deleted_at.getTime()]);
  refused("then the decision is final: 'use' is refused", await tryDecide(VICTOR, "mic1", COPY, "use"), /^LARK_FILE: already_deleted$/);
  refused("and 'delete' again", await tryDecide(ADMIN, "mic1", COPY, "delete"), /^LARK_FILE: already_deleted$/);
  refused("a direct UPDATE by the service role is refused by the trigger", await tryAs(null, `UPDATE public.recorder_lark_file_decisions SET decision = 'use', deleted_at = NULL WHERE recording_id = $1 AND file_name = $2`, [R, COPY], "service_role"), /already_deleted/);
  refused("by anyone (the table's owner too)", await tryAs(null, `UPDATE public.recorder_lark_file_decisions SET kept_seqs = '{}' WHERE recording_id = $1 AND file_name = $2`, [R, COPY], null), /already_deleted/);
  refused("a decision stays about its own file", await tryAs(null, `UPDATE public.recorder_lark_file_decisions SET file_name = 'x.wav' WHERE recording_id = $1 AND file_name = 'M4_A.wav'`, [R], "service_role"), /its own file/);
  const f = (await list(VICTOR)).recordings[0].files.find((x) => x.file === COPY);
  eq("the page shows it deleted: 7 chunks gone, 1 kept, nothing to decide", [f.decision, !!f.deleted_at, f.deleted_chunks, f.kept_chunks, f.needs_decision], ["delete", true, 7, 1, false]);
}

console.log("=== 'Use it anyway' holds the audio until the lesson is made again ===");
{
  await decide(VICTOR, "mic2", "M2_B.wav", "use");
  eq("a 'use' newer than the report: not deletable", [await waiting(R), await deletable(R), await due(R)], [true, false, 0]);
  // The lesson made again: the engine includes the file (forced) and names the deleted one.
  const remade = structuredClone(BODY);
  remade.mics.alignment.tracks.mic1.files[0] = { file: COPY, ok: false, reason: "deleted_by_teacher" };
  remade.mics.alignment.tracks.mic2.files[1] = { file: "M2_B.wav", ok: true, forced_by_teacher: true, forced_reason: "windows_disagree", room_from_s: 5321, room_to_s: 7121 };
  await raw(`UPDATE public.lesson_monitor_reports SET body = $2::jsonb WHERE recording_id = $1`, [R, JSON.stringify(remade)]);
  await raw(`UPDATE public.recorder_lark_file_decisions SET decided_at = now() - interval '5 hours' WHERE recording_id = $1 AND file_name = 'M2_B.wav'`, [R]);
  eq("the report newer than the 'use': deletable again", [await waiting(R), await deletable(R), await due(R)], [false, true, 1]);
  const f = (await list(VICTOR)).recordings[0].files;
  const b = f.find((x) => x.file === "M2_B.wav"), c = f.find((x) => x.file === COPY);
  eq("the forced file is listed: ok, forced by the teacher, decided 'use'", [b.ok, b.forced_by_teacher, b.decision, b.needs_decision, b.room_from_s], [true, true, "use", false, 5321]);
  eq("the deleted file reads deleted_by_teacher", [c.reason, c.needs_decision, c.deleted_chunks], ["deleted_by_teacher", false, 7]);
}

console.log("=== a complete recording missing some mic files (the job and retention go on) ===");
{
  const e1 = await tryAs(ADMIN, `UPDATE public.class_recordings SET delete_after = delete_after + interval '1 day' WHERE id = $1`, [R]);
  eq("an admin's ordinary UPDATE is not refused (objects are checked only on the way to 'complete')", e1, null);
  eq("nor the service role's", await tryAs(null, `UPDATE public.class_recordings SET client_info = '{"x":1}' WHERE id = $1`, [R], "service_role"), null);
  eq("the status is still complete", (await one(`SELECT status FROM public.class_recordings WHERE id = $1`, [R])).status, "complete");
  eq("an UPDATE of the mic track is not refused either", await tryAs(null, `UPDATE public.class_recording_tracks SET import_updated_at = now() WHERE recording_id = $1 AND track = 'mic1'`, [R], "service_role"), null);
  eq("finishing the import again answers already_complete without recounting", (await callAs(VICTOR, `SELECT public.recorder_lark_finish($1, 1) AS r`, [R])).r.already_complete, true);
  eq("retention lists it, under the prefix", (await as(null, () => db.query(`SELECT storage_prefix FROM public.recorder_retention_due() WHERE recording_id = $1`, [R]), "service_role")).rows.map((x) => x.storage_prefix), [`${SUN}/${R}/`]);
  refused("not marked deleted while the rest of its files are there", await tryAs(null, `SELECT public.recorder_mark_audio_deleted($1)`, [R], "service_role"), /Audio is still in storage/);
  await q(`DELETE FROM public.file_objects WHERE path LIKE $1`, [`${SUN}/${R}/%`]);
  await q(`DELETE FROM storage.objects WHERE name LIKE $1`, [`${SUN}/${R}/%`]);
  eq("marked deleted once everything is gone", (await callAs(null, `SELECT public.recorder_mark_audio_deleted($1) AS r`, [R], "service_role")).r, true);
  refused("then nothing more is decided", await tryDecide(VICTOR, "mic2", "M2_C.wav", "delete"), /^LARK_FILE: audio_already_deleted$/);
  eq("the page says the audio is deleted", (await list(VICTOR)).recordings[0].audio_deleted, true);
  eq("the row can be deleted, and its decisions go with it", [await tryAs(null, `DELETE FROM public.class_recordings WHERE id = $1`, [R], "service_role"),
    (await one(`SELECT count(*)::int n FROM public.recorder_lark_file_decisions WHERE recording_id = $1`, [R])).n], [null, 0]);
}

console.log("=== a deletion request still deletes a recording whose file waits ===");
{
  const W = await recording(SUN, tVictor, VICTOR, 7);
  await micTrack(W.rid, "mic1", [["TX1_0001.WAV", 0, 1800000]]);
  await chunks(W.rid, SUN, "mic1", 1800000);
  await report(W.rid, SUN, W.sid, { schema: "hec-lesson-monitor/1", lines: [], lesson: { duration_s: 7200 },
    mics: { teacher_worn: true, alignment: { tracks: { mic1: { files: [{ file: "TX1_0001.WAV", ok: false, reason: "copy_of_another_lesson" }] } } } } });
  eq("the file waits: not due", [await waiting(W.rid), await due(W.rid)], [true, 0]);
  await callAs(VICTOR, `SELECT public.recorder_request_deletion($1, 'parent asked')`, [W.rid]);
  eq("after a deletion request it is due at once", await due(W.rid), 1);
  const X = await recording(SUN, tVictor, VICTOR, 8);
  await micTrack(X.rid, "mic1", [["TX1_0001.WAV", 0, 1800000]]);
  await report(X.rid, SUN, X.sid, { schema: "hec-lesson-monitor/1", lines: [], lesson: { duration_s: 7200 },
    mics: { teacher_worn: true, alignment: { tracks: { mic1: { files: [{ file: "TX1_0001.WAV", ok: false, reason: "copy_of_another_lesson" }] } } } } });
  eq("and at delete_after whatever waits", (await as(null, () => db.query(`SELECT 1 FROM public.recorder_retention_due(now() + interval '30 days') WHERE recording_id = $1`, [X.rid]), "service_role")).rows.length, 1);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
