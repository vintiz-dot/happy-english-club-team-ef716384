// Admin > Fix it, the lesson server part: supabase/migrations/20261208160000_ops_server_checkin.sql.
//
// Runs the REAL recorder chain, the whole-file uploads, the Fix it uploads part, then this migration, and holds:
//   - it refuses to install without the uploads part, installs twice; anon has nothing;
//   - ops_server_checkin: only an admin account (the server's) checks in; one row per server, replaced each time,
//     with the account, the code version and the state; admins read it, teachers do not;
//   - ops_lark_hand_to_server, Mars 7 Dec 2026: the laptop began mic 3 in parts (real recorder_lark_begin), then
//     sent it whole, and the server was refused "Someone else is adding transmitter 3". The button gives the track to
//     the account that checked in, puts the row back in the queue, and the server's own recorder_lark_begin then
//     RESUMES it (parts kept). Refused: no recent check-in, a track added to in the last 30 min, a file not at its
//     size, a complete track, a row that is not failed, deleted audio, the server's own track; logged each time.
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
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "ops_fix_it_uploads", "ops_server_checkin"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: ops-server-checkin.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
const PREV_AT = CHAIN.length - 2;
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
  const d = await build([PREV_AT]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused("refuses to install without the Fix it uploads part (20261208150000)", msg, /Refusing to install/);
  eq("and leaves nothing behind", (await d.query(`SELECT to_regclass('public.ops_server_checkins') t`)).rows[0].t, null);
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
  const pub = ["ops_server_checkin(text,text,timestamptz,text,jsonb)", "ops_lark_hand_to_server(uuid)"];
  eq("both: authenticated yes, anon no", await Promise.all(pub.map(async (f) => [await ex("authenticated", f), await ex("anon", f)])), [[true, false], [true, false]]);
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), SERVER = U(5), LAPTOP = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, SERVER, LAPTOP]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'teacher')`, [ADMIN, SERVER, LAPTOP]);
const tLaptop = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [LAPTOP])).id;
const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tLaptop])).id;
for (const n of ["Ann", "Bo"]) {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [n])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [id, MARS]);
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [id]);
}
await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [MARS]);

let day = 0;
const recording = async () => {
  day++;
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, public.lesson_monitor__today() - $3::int, '17:30', '19:00', 'Held') RETURNING id`, [MARS, tLaptop, day])).id;
  return (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       'complete', 'flac', 6300000, 1500, 15000, 600000, 0.5, $3,
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '4 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes',
       now(), now() + interval '20 days', 'lesson'
     FROM public.sessions s WHERE s.id = $2 RETURNING id`, [MARS, sid, LAPTOP]))[0].id;
};
const SOURCE = JSON.stringify({ files: [{ name: "A.wav", bytes: 100 }, { name: "B.wav", bytes: 50 }] });
/** Mars 7 Dec: the laptop begins mic `tx` in parts, then sends it whole; the server is refused. */
const marsCase = async (tx = 3) => {
  const rid = await recording();
  await callAs(LAPTOP, `SELECT public.recorder_lark_begin($1, $2, 5400000, $3::jsonb)`, [rid, tx, SOURCE]);
  await raw(`UPDATE public.class_recording_tracks SET import_updated_at = now() - interval '2 hours' WHERE recording_id = $1 AND track = 'mic' || $2`, [rid, tx]);
  const paths = [`${rid}/${tx}/1-A.wav`, `${rid}/${tx}/2-B.wav`];
  const layout = JSON.stringify({ files: [{ path: paths[0], bytes: 100 }, { path: paths[1], bytes: 50 }] });
  const row = await callAs(LAPTOP, `SELECT * FROM public.lark_raw_begin($1, $2, 5400000, $3::jsonb, $4::jsonb)`, [rid, tx, SOURCE, layout]);
  await q(`INSERT INTO public.file_objects (bucket_id, path, owner, size_bytes, mime_type) VALUES ('lark-raw', $1, $3, 100, 'audio/wav'), ('lark-raw', $2, $3, 50, 'audio/wav')`, [paths[0], paths[1], LAPTOP]);
  await raw(`UPDATE public.lark_raw_uploads SET state = 'failed', error = 'HTTP 400: Someone else is adding transmitter ' || $2 || ' to this lesson', processed_at = now() WHERE id = $1`, [row.id, tx]);
  return { rid, id: row.id, paths, tx };
};
const HAND = `SELECT public.ops_lark_hand_to_server($1) AS j`;
const hand = async (id) => (await callAs(ADMIN, HAND, [id])).j;
const CHECK = `SELECT public.ops_server_checkin('lesson-monitor', 'abc123 2026-12-08T01:00:00+00:00', now() - interval '1 hour', $1, $2::jsonb)`;

console.log("=== hand to server before the server ever checked in ===");
{
  const m = await marsCase();
  eq("no check-in yet: refused, nothing changes", await hand(m.id), { ok: false, reason: "no_server" });
  eq("the track is still the laptop's", (await one(`SELECT import_by FROM public.class_recording_tracks WHERE recording_id = $1 AND track = 'mic3'`, [m.rid])).import_by, LAPTOP);
}

console.log("=== the server checks in ===");
{
  refused("a teacher cannot check in", await tryAs(LAPTOP, CHECK, ["idle", "{}"]), /Only the lesson server/);
  refused("anon cannot", await tryAs(null, CHECK, ["idle", "{}"], "anon"), /permission denied/);
  await callAs(SERVER, CHECK, ["working", JSON.stringify({ doing: "lesson", recording: "r1" })]);
  const row = await one(`SELECT server, user_id, version, state, detail, last_seen > now() - interval '1 minute' AS fresh FROM public.ops_server_checkins`);
  eq("one row: the server's account, its code, working on a lesson", [row.server, row.user_id, row.version, row.state, row.detail, row.fresh],
    ["lesson-monitor", SERVER, "abc123 2026-12-08T01:00:00+00:00", "working", { doing: "lesson", recording: "r1" }, true]);
  await callAs(SERVER, CHECK, ["idle", "{}"]);
  eq("checked in again: still one row, now idle", (await q(`SELECT state FROM public.ops_server_checkins`)).map((r) => r.state), ["idle"]);
  refused("a state it does not know", await tryAs(SERVER, CHECK, ["dancing", "{}"]), /idle, working or stopping/);
  refused("a bad name", await tryAs(SERVER, `SELECT public.ops_server_checkin('Bad Name!', NULL, NULL, 'idle', '{}')`), /Name the server/);
  refused("a big detail", await tryAs(SERVER, CHECK, ["idle", JSON.stringify({ x: "a".repeat(3000) })]), /small object/);
  eq("an admin reads it", (await rowsAs(ADMIN, `SELECT count(*)::int n FROM public.ops_server_checkins`))[0].n, 1);
  eq("a teacher does not", (await rowsAs(LAPTOP, `SELECT count(*)::int n FROM public.ops_server_checkins`))[0].n, 0);
  refused("nobody writes it directly", await tryAs(ADMIN, `UPDATE public.ops_server_checkins SET state = 'idle'`), /permission denied|row-level security/) ;
}

console.log("=== hand to server: Mars, 7 Dec 2026 ===");
{
  const m = await marsCase();
  refused("a teacher cannot press it", await tryAs(LAPTOP, HAND, [m.id]), /Only an admin/);
  eq("handed over", await hand(m.id), { ok: true });
  const t = await one(`SELECT import_by, import_state FROM public.class_recording_tracks WHERE recording_id = $1 AND track = 'mic3'`, [m.rid]);
  eq("the track is the server's now, still importing", [t.import_by, t.import_state], [SERVER, "importing"]);
  const r = await one(`SELECT state, error, processed_at FROM public.lark_raw_uploads WHERE id = $1`, [m.id]);
  eq("the row is back in the queue", [r.state, r.error, r.processed_at], ["uploaded", null, null]);
  eq("the server claims it", (await callAs(SERVER, `SELECT public.lark_raw_claim($1) c`, [m.id])).c, true);
  const begun = (await callAs(SERVER, `SELECT public.recorder_lark_begin($1, 3, 5400000, $2::jsonb) j`, [m.rid, SOURCE])).j;
  eq("and its own recorder_lark_begin resumes the laptop's track", begun.resumed, true);
  const log = await one(`SELECT action, ok, mic, detail ->> 'from' AS f, detail ->> 'to' AS t FROM public.ops_fix_log WHERE action = 'lark_hand_to_server' AND ok ORDER BY id DESC LIMIT 1`);
  eq("logged with who had it and who has it now", [log.mic, log.f, log.t], [3, LAPTOP, SERVER]);
  eq("pressed again: the row is not failed any more", await hand(m.id), { ok: false, reason: "not_failed", state: "processing" });
  await raw(`UPDATE public.lark_raw_uploads SET state = 'failed' WHERE id = $1`, [m.id]);
  eq("the server's own track: refused", await hand(m.id), { ok: false, reason: "already_server" });
}
{
  const m = await marsCase(2);
  await raw(`UPDATE public.class_recording_tracks SET import_updated_at = now() - interval '5 minutes' WHERE recording_id = $1 AND track = 'mic2'`, [m.rid]);
  eq("the laptop added a part 5 min ago: refused", await hand(m.id), { ok: false, reason: "busy" });
  await raw(`UPDATE public.class_recording_tracks SET import_updated_at = now() - interval '2 hours' WHERE recording_id = $1 AND track = 'mic2'`, [m.rid]);
  await q(`UPDATE public.file_objects SET size_bytes = 49 WHERE path = $1`, [m.paths[1]]);
  eq("a file not at its size: refused", await hand(m.id), { ok: false, reason: "files_missing", missing: 1 });
  await q(`UPDATE public.file_objects SET size_bytes = 50 WHERE path = $1`, [m.paths[1]]);
  await raw(`UPDATE public.ops_server_checkins SET last_seen = now() - interval '2 days'`);
  eq("the server last checked in 2 days ago: refused", await hand(m.id), { ok: false, reason: "no_server" });
  await raw(`UPDATE public.ops_server_checkins SET last_seen = now()`);
  await raw(`UPDATE public.class_recording_tracks SET import_state = 'complete' WHERE recording_id = $1 AND track = 'mic2'`, [m.rid]);
  eq("a complete track: refused (tidy it instead)", await hand(m.id), { ok: false, reason: "track_complete" });
  await raw(`UPDATE public.class_recording_tracks SET import_state = 'importing' WHERE recording_id = $1 AND track = 'mic2'`, [m.rid]);
  await raw(`UPDATE public.class_recordings SET audio_deleted_at = now() WHERE id = $1`, [m.rid]);
  eq("deleted audio: refused", await hand(m.id), { ok: false, reason: "audio_gone" });
  eq("every refusal is logged", (await one(`SELECT count(*)::int n FROM public.ops_fix_log WHERE action = 'lark_hand_to_server' AND NOT ok`)).n >= 7, true);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
