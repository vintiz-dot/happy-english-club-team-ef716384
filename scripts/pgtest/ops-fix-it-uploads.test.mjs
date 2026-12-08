// Admin > Fix it, the uploads part: supabase/migrations/20261208150000_ops_fix_it_uploads.sql.
//
// Runs the REAL recorder + lesson monitor chain (as ops-fix-it-lessons.test.mjs), the whole-file uploads
// (20261205170000), then this migration, and holds:
//   - it refuses to install without the whole-file uploads, installs twice; admin-only; anon has nothing; the log is
//     read by admins only and written by nobody directly;
//   - ops_lark_tidy only touches an upload whose mic track is COMPLETE: row done (error, processed_at kept), answers
//     the paths still recorded so the page deletes them; refuses a fresh 'processing' row and an incomplete track;
//   - ops_lark_resend (Venus, 7 Dec 2026, "HTTP 404: No such file", records someone else's): the records go to the
//     row's uploader, the row goes back to 'uploading' and opens to the laptop at once; it refuses a complete track,
//     a row already uploading, a fresh claim, a row the server has not looked at, deleted audio;
//   - ops_lark_retry puts a FAILED row back in the queue only when its files are all recorded at their sizes,
//     recording is on and every child has recording consent; the server can claim it again;
//   - every press, refused or not, is in ops_fix_log; ops_fix_note logs the older buttons and refuses anything else.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "report_voice_part",
  "recorder_audio_kept_for_voice_groups", "recorder_lark_tracks", "report_mics_part", "transcribe_stopped_late",
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "ops_fix_it_uploads"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: ops-fix-it-uploads.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
// jsonb answers come back with their keys in jsonb's order: compare with the keys sorted.
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const MINE_AT = CHAIN.length - 1;
const RAW_AT = CHAIN.length - 2;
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
  const d = await build([RAW_AT]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused("refuses to install without the whole-file uploads (20261205170000)", msg, /Refusing to install/);
  eq("and leaves nothing behind", (await d.query(`SELECT to_regclass('public.ops_fix_log') t`)).rows[0].t, null);
}
const db = await build();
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
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;

console.log("=== grants ===");
{
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  const pub = ["ops_lark_tidy(uuid)", "ops_lark_resend(uuid)", "ops_lark_retry(uuid)", "ops_fix_note(text,uuid,integer,jsonb)"];
  eq("the four buttons: authenticated yes, anon no", await Promise.all(pub.map(async (f) => [await ex("authenticated", f), await ex("anon", f)])),
    pub.map(() => [true, false]));
  eq("the helpers: nobody signed in may call them", await Promise.all(["ops_fix__admin()", "ops_fix__log(text,uuid,integer,jsonb,jsonb)"]
    .map(async (f) => [await ex("authenticated", f), await ex("anon", f)])), [[false, false], [false, false]]);
}

// ---------------------------------------------------------------- people, the class, consent, recording on
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), LAPTOP = U(3), OUTSIDER = U(4);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, LAPTOP, OUTSIDER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'teacher')`, [ADMIN, VICTOR, LAPTOP, OUTSIDER]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tLaptop = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [LAPTOP])).id;
await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OUTSIDER]);
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
for (const n of ["Ann", "Bo"]) {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [n])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [id, VENUS]);
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [id]);
}
await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [VENUS]);

let day = 0;
/** A complete recording of a 90-minute Venus lesson some days ago, taught by the laptop's account. */
const recording = async () => {
  day++;
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, public.lesson_monitor__today() - $3::int, '17:30', '19:00', 'Held') RETURNING id`, [VENUS, tLaptop, day])).id;
  const rid = (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       'complete', 'flac', 6300000, 1500, 15000, 600000, 0.5, $3,
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '4 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes',
       now(), now() + interval '20 days', 'lesson'
     FROM public.sessions s WHERE s.id = $2 RETURNING id`, [VENUS, sid, LAPTOP]))[0].id;
  return rid;
};
/** The laptop begins sending transmitter `tx` whole (the real lark_raw_begin), files of 100 and 50 bytes. */
const upload = async (rid, tx = 3) => {
  const layout = { files: [{ path: `${rid}/${tx}/1-A.wav`, bytes: 100 }, { path: `${rid}/${tx}/2-B.wav`, bytes: 50 }] };
  const row = await callAs(LAPTOP, `SELECT * FROM public.lark_raw_begin($1, $2, 5400000, '{"files":[{"name":"A.wav","bytes":100}]}'::jsonb, $3::jsonb)`,
    [rid, tx, JSON.stringify(layout)]);
  return { id: row.id, paths: layout.files.map((f) => f.path) };
};
/** The Worker's records of the files (who sent them, at what size). */
const record = (path, owner, size) => q(`INSERT INTO public.file_objects (bucket_id, path, owner, size_bytes, mime_type) VALUES ('lark-raw', $1, $2, $3, 'audio/wav')`, [path, owner, size]);
const track = (rid, tx, state, by = LAPTOP) => raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec, source, import_state, import_by, import_updated_at)
  VALUES ($1, 'mic' || $2, 16000, 'flac', '{"files":[]}'::jsonb, $3, $4, now())`, [rid, tx, state, by]);
const setRow = (id, sql, p = []) => raw(`UPDATE public.lark_raw_uploads SET ${sql} WHERE id = $1`, [id, ...p]);
const row = (id) => one(`SELECT state, error, uploaded_at, processed_at, uploaded_by, round(extract(epoch FROM now() - updated_at) / 60) AS mins FROM public.lark_raw_uploads WHERE id = $1`, [id]);
const TIDY = `SELECT public.ops_lark_tidy($1) AS j`, RESEND = `SELECT public.ops_lark_resend($1) AS j`, RETRY = `SELECT public.ops_lark_retry($1) AS j`;
const press = async (sql, id) => (await callAs(ADMIN, sql, [id])).j;
const logs = () => q(`SELECT action, ok, detail ->> 'reason' AS reason FROM public.ops_fix_log ORDER BY id`);

console.log("=== who may press ===");
{
  const rid = await recording();
  const u = await upload(rid);
  for (const [name, sql] of [["tidy", TIDY], ["resend", RESEND], ["retry", RETRY]]) {
    refused(`a teacher cannot ${name}`, await tryAs(LAPTOP, sql, [u.id]), /Only an admin/);
    refused(`anon cannot ${name}`, await tryAs(null, sql, [u.id], "anon"), /permission denied/);
  }
  refused("a teacher cannot write the log", await tryAs(LAPTOP, `SELECT public.ops_fix_note('start_now', $1, NULL, '{"ok":true}')`, [rid]), /Only an admin/);
  refused("an admin cannot write the log directly", await tryAs(ADMIN, `INSERT INTO public.ops_fix_log (action, ok) VALUES ('x', true)`), /row-level security|permission denied/);
  eq("nothing was logged by refused callers", (await logs()).length, 0);
}

console.log("=== tidy: a complete track's leftover upload ===");
{
  const rid = await recording();
  const u = await upload(rid);
  await record(u.paths[0], LAPTOP, 100);
  eq("an incomplete track: refused, nothing changes", await press(TIDY, u.id), { ok: false, reason: "track_not_complete" });
  eq("the row is still uploading", (await row(u.id)).state, "uploading");
  await track(rid, 3, "complete", ADMIN);
  const j = await press(TIDY, u.id);
  eq("complete track: done, and the one recorded file to delete", [j.ok, j.was, j.paths, j.bytes], [true, "uploading", [u.paths[0]], 100]);
  eq("the row is done", (await row(u.id)).state, "done");
  eq("pressed again (the delete failed): the same file still to delete", (await press(TIDY, u.id)).paths, [u.paths[0]]);
  await q(`DELETE FROM public.file_objects WHERE path = $1`, [u.paths[0]]);
  eq("once deleted: nothing left", (await press(TIDY, u.id)).paths, []);

  // Mars mic 3, 7 Dec 2026: failed "Someone else is adding transmitter 3", track complete anyway.
  const rid2 = await recording();
  const v = await upload(rid2);
  await setRow(v.id, `state = 'failed', error = 'HTTP 400: Someone else is adding transmitter 3 to this lesson', processed_at = now() - interval '1 day'`);
  await track(rid2, 3, "complete");
  const before = await row(v.id);
  ok("a failed row: tidied", (await press(TIDY, v.id)).ok === true);
  const after = await row(v.id);
  eq("its error and processed_at are kept", [after.state, after.error, String(after.processed_at)], ["done", before.error, String(before.processed_at)]);

  const rid3 = await recording();
  const w = await upload(rid3);
  await track(rid3, 3, "complete");
  await setRow(w.id, `state = 'processing', updated_at = now() - interval '10 minutes'`);
  eq("the server is on it right now: refused", await press(TIDY, w.id), { ok: false, reason: "busy" });
  await setRow(w.id, `updated_at = now() - interval '3 hours'`);
  eq("a claim gone stale: tidied", (await press(TIDY, w.id)).ok, true);
  eq("an unknown upload", await press(TIDY, "99999999-0000-4000-8000-000000000000"), { ok: false, reason: "not_found" });
}

console.log("=== resend: files counted as sent, not in storage (Venus, 7 Dec 2026) ===");
{
  const rid = await recording();
  const u = await upload(rid, 2);
  // The teacher's account had made the records (the Worker said "already there" to the laptop), no file behind.
  await record(u.paths[0], VICTOR, 100);
  await record(u.paths[1], LAPTOP, 50);
  await setRow(u.id, `state = 'uploaded', uploaded_at = now() - interval '5 hours', error = 'HTTP 404: No such file', updated_at = now() - interval '4 hours'`);
  await track(rid, 2, "importing", ADMIN);
  const j = await press(RESEND, u.id);
  eq("sent back: one record given to the uploader", [j.ok, j.was, j.records_given], [true, "uploaded", 1]);
  eq("both records are the laptop's now", (await q(`SELECT owner FROM public.file_objects WHERE path = ANY($1) ORDER BY path`, [u.paths])).map((r) => r.owner), [LAPTOP, LAPTOP]);
  const r = await row(u.id);
  eq("the row: uploading, no error, not uploaded, open to another account", [r.state, r.error, r.uploaded_at, r.mins >= 31], ["uploading", null, null, true]);
  const again = await callAs(LAPTOP, `SELECT id, state FROM public.lark_raw_begin($1, 2, 5400000, '{"files":[{"name":"A.wav","bytes":100}]}'::jsonb,
    jsonb_build_object('files', jsonb_build_array(jsonb_build_object('path', $2::text, 'bytes', 100), jsonb_build_object('path', $3::text, 'bytes', 50))))`, [rid, u.paths[0], u.paths[1]]);
  eq("the laptop carries on with the same row", [again.id, again.state], [u.id, "uploading"]);
  eq("and may write its files again", (await callAs(LAPTOP, `SELECT public.lark_raw_can($1, 'write') c`, [u.paths[0]])).c, true);
  eq("pressed again while it uploads: refused", await press(RESEND, u.id), { ok: false, reason: "already_waiting" });

  await setRow(u.id, `state = 'uploaded', error = NULL`);
  eq("files in, the server has not looked yet: refused", await press(RESEND, u.id), { ok: false, reason: "waiting_for_server" });
  await setRow(u.id, `state = 'processing', updated_at = now() - interval '5 minutes'`);
  eq("the server is on it: refused", await press(RESEND, u.id), { ok: false, reason: "busy" });
  await setRow(u.id, `state = 'failed', error = 'HTTP 404: No such file'`);
  ok("a failed row: sent back", (await press(RESEND, u.id)).ok === true);

  const rid2 = await recording();
  const v = await upload(rid2, 1);
  await setRow(v.id, `state = 'failed', error = 'HTTP 404: No such file'`);
  await track(rid2, 1, "complete");
  eq("the track is complete: refused (tidy it instead)", await press(RESEND, v.id), { ok: false, reason: "track_complete" });

  const rid3 = await recording();
  const w = await upload(rid3, 4);
  await setRow(w.id, `state = 'failed', error = 'HTTP 404: No such file'`);
  await raw(`UPDATE public.class_recordings SET audio_deleted_at = now() WHERE id = $1`, [rid3]);
  eq("the audio is deleted: refused", await press(RESEND, w.id), { ok: false, reason: "audio_gone" });
  eq("and nothing changed", (await row(w.id)).state, "failed");
}

console.log("=== retry: a refusal whose reason is gone ===");
{
  const rid = await recording();
  const u = await upload(rid, 1);
  eq("not failed: refused", await press(RETRY, u.id), { ok: false, reason: "not_failed", state: "uploading" });
  await record(u.paths[0], LAPTOP, 100);
  await record(u.paths[1], LAPTOP, 49);
  await setRow(u.id, `state = 'failed', error = '1 child(ren) enrolled that day have no recording consent on record', processed_at = now()`);
  eq("a file at the wrong size: refused", await press(RETRY, u.id), { ok: false, reason: "files_missing", missing: 1 });
  await q(`UPDATE public.file_objects SET size_bytes = 50 WHERE path = $1`, [u.paths[1]]);
  // A child without consent joining switches recording off for the class (recorder_enrollment_consent).
  const cara = (await one(`INSERT INTO public.students (full_name) VALUES ('Cara') RETURNING id`)).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [cara, VENUS]);
  eq("a child joined without consent, recording went off: refused", await press(RETRY, u.id), { ok: false, reason: "recording_off" });
  eq("still failed", (await row(u.id)).state, "failed");
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO 8 Dec')`, [cara]);
  eq("her consent recorded, recording still off: refused", await press(RETRY, u.id), { ok: false, reason: "recording_off" });
  await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [VENUS]);
  // A child counted that day without consent while recording stayed on (enrolled past the switch).
  const dan = (await one(`INSERT INTO public.students (full_name) VALUES ('Dan') RETURNING id`)).id;
  await raw(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [dan, VENUS]);
  eq("a child without recording consent: refused", await press(RETRY, u.id), { ok: false, reason: "consent_missing", missing: 1 });
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO 8 Dec')`, [dan]);
  eq("everything in order: back in the queue", await press(RETRY, u.id), { ok: true });
  const r = await row(u.id);
  eq("the row: uploaded, no error, not processed", [r.state, r.error, r.processed_at], ["uploaded", null, null]);
  eq("the server can take it again", (await callAs(ADMIN, `SELECT public.lark_raw_claim($1) c`, [u.id])).c, true);

  const rid2 = await recording();
  const v = await upload(rid2, 2);
  await setRow(v.id, `state = 'failed', error = 'stopped'`);
  await track(rid2, 2, "complete");
  eq("the track is complete: refused", await press(RETRY, v.id), { ok: false, reason: "track_complete" });
}

console.log("=== the log ===");
{
  const rid = await recording();
  await callAs(ADMIN, `SELECT public.ops_fix_note('start_now', $1, NULL, '{"ok":true}')`, [rid]);
  await callAs(ADMIN, `SELECT public.ops_fix_note('lark_tidy_files', $1, 3, '{"ok":false,"deleted":1,"of":2}')`, [rid]);
  refused("a name that is not a button", await tryAs(ADMIN, `SELECT public.ops_fix_note('drop_table', $1, NULL, '{"ok":true}')`, [rid]), /Not a Fix it button/);
  refused("mic 5", await tryAs(ADMIN, `SELECT public.ops_fix_note('start_now', $1, 5, '{"ok":true}')`, [rid]), /1 to 4/);
  refused("a long answer", await tryAs(ADMIN, `SELECT public.ops_fix_note('start_now', $1, NULL, jsonb_build_object('ok', true, 'x', repeat('a', 5000)))`, [rid]), /small object/);
  const last = await q(`SELECT action, ok, mic, detail, by_user FROM public.ops_fix_log ORDER BY id DESC LIMIT 2`);
  eq("notes logged, by the admin, with the answer", last.map((l) => [l.action, l.ok, l.mic, l.detail.deleted ?? null, l.by_user]),
    [["lark_tidy_files", false, 3, 1, ADMIN], ["start_now", true, null, null, ADMIN]]);
  const all = await logs();
  ok("every press of the three buttons is logged, refusals too", all.filter((l) => l.action.startsWith("lark_")).length >= 20 && all.some((l) => l.ok === false && l.reason === "busy"),
    `${all.length} rows`);
  eq("an admin reads the log", (await rowsAs(ADMIN, `SELECT count(*)::int n FROM public.ops_fix_log`))[0].n, all.length);
  eq("a teacher reads nothing", (await rowsAs(LAPTOP, `SELECT count(*)::int n FROM public.ops_fix_log`))[0].n, 0);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
