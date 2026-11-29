// A second device carries on recording a lesson when the first has gone offline:
// supabase/migrations/20261130140000_recorder_device_takeover.sql (owner, 30 Nov 2026).
//
// Runs the REAL recorder chain, then this migration, and holds:
//   - a live recording that is still sending is NOT taken over (the unique index still refuses the second arm);
//   - a 'recording' one silent for 2 minutes becomes 'uploading' / 'device_lost' and the new device arms;
//   - an 'armed' one that never started is abandoned once its window has been open 2 minutes, with its reason;
//   - a chunk that arrived lately counts as life; a person who may not record the lesson takes nothing over;
//   - the old row and its audio stay (nothing is deleted), and the new recording is a separate row.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "recorder_audio_kept_for_voice_groups",
  "recorder_device_takeover"].map(find);
if (CHAIN.some((f) => !f)) { console.log("usage: recorder-device-takeover.test.mjs <its 13 migrations>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(FILE_OBJECTS);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2, 12)) await db.exec(readFileSync(f, "utf8"));
await db.exec(readFileSync(CHAIN[12], "utf8"));
{
  let again = null;
  try { await db.exec(readFileSync(CHAIN[12], "utf8")); } catch (e) { again = e.message; }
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
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher')`, [ADMIN, VICTOR, OTHER]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
await q(`INSERT INTO public.teachers (user_id) VALUES ($1)`, [OTHER]);
const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tVictor])).id;
{
  const s = (await one(`INSERT INTO public.students (full_name) VALUES ('A') RETURNING id`)).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, MARS]);
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [s]);
}
await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [MARS]);

// A lesson running now (Hanoi wall-clock), as recorder.test.mjs makes one.
const lesson = async () => (await one(`
  WITH n AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AS lt)
  INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  SELECT $1, $2, lt::date,
         CASE WHEN lt::time < time '00:05' THEN time '00:00' ELSE lt::time - interval '5 minutes' END,
         CASE WHEN lt::time > time '22:25' THEN time '23:59:59' ELSE lt::time + interval '90 minutes' END
  FROM n RETURNING id`, [MARS, tVictor])).id;
const arm = (uid, session) => as(uid, async () => (await db.query(
  `INSERT INTO public.class_recordings (session_id, class_id, started_by, format, max_duration_ms, session_date, scheduled_start, scheduled_end, delete_after)
   VALUES ($1, $2, $3, 'flac', 1, '2000-01-01', now(), now() + interval '1 hour', now()) RETURNING *`, [session, MARS, uid])).rows[0]);
const tryArm = async (uid, s) => { try { await arm(uid, s); return null; } catch (e) { return e.message; } };
const row = (id) => one(`SELECT status, stop_reason, abandon_reason, started_by FROM public.class_recordings WHERE id = $1`, [id]);
// Make a recording look like it is running (started) and age every sign of life by `mins` minutes.
const startedAndQuiet = async (id, mins) => {
  await raw(`UPDATE public.class_recordings SET status = 'recording', started_at = now() - $2::int * interval '1 minute',
               armed_at = now() - ($2::int + 1) * interval '1 minute' WHERE id = $1`, [id, mins]);
};

console.log("=== a recording still sending is not taken over ===");
{
  const s = await lesson();
  const a = await arm(VICTOR, s);
  await startedAndQuiet(a.id, 1);   // quiet for 1 minute only
  refused("silent for 1 minute: the second device is refused as before", await tryArm(VICTOR, s), /class_recordings_one_live_per_session|duplicate/);
  eq("and the first is untouched", (await row(a.id)).status, "recording");
}

console.log("=== a recording that went quiet is handed over, its audio kept ===");
{
  const s = await lesson();
  const a = await arm(VICTOR, s);
  await startedAndQuiet(a.id, 5);
  const b = await arm(VICTOR, s);
  ok("the second device arms", b.id !== a.id && b.status === "armed");
  eq("the first is closed for upload as device_lost, not deleted", await row(a.id).then((r) => [r.status, r.stop_reason]), ["uploading", "device_lost"]);
  eq("one live recording of the lesson now", (await one(`SELECT count(*)::int n FROM public.class_recordings WHERE armed_session_id = $1 AND status IN ('armed','recording')`, [s])).n, 1);
  refused("a third device is refused while the new one is fresh", await tryArm(VICTOR, s), /class_recordings_one_live_per_session|duplicate/);
}

console.log("=== a chunk that arrived lately is a sign of life ===");
{
  const s = await lesson();
  const a = await arm(VICTOR, s);
  await startedAndQuiet(a.id, 10);
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate) VALUES ($1, 'room', 16000)`, [a.id]);
  await raw(`INSERT INTO public.class_recording_chunks (recording_id, track, seq, storage_path, byte_size, sha256, t_start_ms, t_end_ms, registered_by, registered_at)
             VALUES ($1, 'room', 0, 'x/y/room/000000.flac', 100000, repeat('a', 64), 0, 30000, $2, now() - interval '30 seconds')`, [a.id, VICTOR]);
  refused("a chunk 30 s ago: the first device is alive", await tryArm(VICTOR, s), /class_recordings_one_live_per_session|duplicate/);
  await raw(`UPDATE public.class_recording_chunks SET registered_at = now() - interval '3 minutes' WHERE recording_id = $1`, [a.id]);
  ok("the same chunk 3 minutes ago: it has gone offline, the second device arms", (await tryArm(VICTOR, s)) === null);
  eq("the first one's chunk is still there", (await one(`SELECT count(*)::int n FROM public.class_recording_chunks WHERE recording_id = $1`, [a.id])).n, 1);
}

console.log("=== armed but never started ===");
{
  const s = await lesson();
  const a = await arm(VICTOR, s);
  refused("just armed: not taken over", await tryArm(VICTOR, s), /class_recordings_one_live_per_session|duplicate/);
  await raw(`UPDATE public.class_recordings SET armed_at = now() - interval '10 minutes', capture_opens_at = now() - interval '5 minutes', scheduled_start = now() - interval '4 minutes' WHERE id = $1`, [a.id]);
  ok("armed 10 minutes ago and window open 5 minutes: replaced", (await tryArm(VICTOR, s)) === null);
  eq("the old arming is abandoned with its reason", await row(a.id).then((r) => [r.status, r.abandon_reason]), ["abandoned", "replaced by another device"]);
}

console.log("=== a person who may not record the lesson takes nothing over ===");
{
  const s = await lesson();
  const a = await arm(VICTOR, s);
  await startedAndQuiet(a.id, 10);
  refused("another teacher is refused by the usual check", await tryArm(OTHER, s), /Only a teacher of this class|row-level security/);
  eq("and the quiet recording is left as it was", (await row(a.id)).status, "recording");
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
