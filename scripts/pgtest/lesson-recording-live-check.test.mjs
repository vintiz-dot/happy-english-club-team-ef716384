// Before the voice roll call, is the recording carrying sound? supabase/migrations/20261211194000_lesson_recording_live_check.sql
// (owner, 11 Dec 2026, the outside review: recording health first, and a check before the lesson's voice work).
//
// Runs the real recorder + lesson reports + speaker marks chain in an in-process Postgres, then this migration, and holds:
//   - it installs, and a second time; anon cannot call it, the lesson's staff can;
//   - a lesson with no recording answers status null and no tracks;
//   - only the lesson's staff read it: its teacher, its TA and an admin; another teacher, a parent and a signed-out
//     caller are refused;
//   - a recording under way: status, seconds running, and per track the newest 4 pieces only (older ones do not
//     count), how many are quiet, whether the NEWEST is quiet, and how long ago it arrived;
//   - a teacher's microphone that is silent throughout (Venus, 10 Dec 2026) reads 4 quiet of 4;
//   - Lark tracks and anything but teacher / room are never in the answer;
//   - the answer carries numbers and the status only: no path, no hash, no id;
//   - a deleted recording is not the lesson's recording; a finished one answers its status with no running time.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261121140000_lesson_speaker_marks", "20261211194000_lesson_recording_live_check"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: lesson-recording-live-check.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// The stand-in for production's tables is the speaker marks suite's own (one copy to keep right).
const sibling = readFileSync(resolve(here, "lesson-speaker-marks.test.mjs"), "utf8");
const at = sibling.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sibling.slice(at, sibling.indexOf("\n`;", at));
if (!PRELUDE.includes("CREATE ROLE") || !PRELUDE.includes("session_participants")) { console.log("could not read the prelude of lesson-speaker-marks.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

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
const F = "public.lesson_recording_live_check(uuid)";
const ex = async (role) => (await one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, F])).x;
eq("authenticated and service_role may call it, anon may not", [await ex("authenticated"), await ex("service_role"), await ex("anon")], [true, true, false]);

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), TEACHER = U(2), OTHER = U(3), TAU = U(4), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, TEACHER, OTHER, TAU, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'teacher'),($5,'family')`, [ADMIN, TEACHER, OTHER, TAU, PARENT]);
const tMine = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [TEACHER])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const ta = (await one(`INSERT INTO public.teaching_assistants (user_id) VALUES ($1) RETURNING id`, [TAU])).id;
const CLASS_A = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Class A', $1) RETURNING id`, [tMine])).id;
const CLASS_B = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Class B', $1) RETURNING id`, [tOther])).id;
const lessonOf = async (cls, t) => (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time)
  VALUES ($1,$2, CURRENT_DATE, '16:15','17:45') RETURNING id`, [cls, t])).id;
const LESSON = await lessonOf(CLASS_A, tMine), LESSON_2 = await lessonOf(CLASS_A, tMine), LESSON_B = await lessonOf(CLASS_B, tOther);
await q(`INSERT INTO public.session_participants (session_id, teaching_assistant_id) VALUES ($1,$2)`, [LESSON, ta]);

async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const check = async (uid, lesson = LESSON) => (await as(uid, () => db.query(`SELECT public.lesson_recording_live_check($1) c`, [lesson]))).rows[0].c;
const tryCheck = async (uid, lesson = LESSON, role) => {
  try { await as(uid, () => db.query(`SELECT public.lesson_recording_live_check($1) c`, [lesson]), role); return null; } catch (e) { return e.message; }
};
// Set-up rows go in with the triggers off: this suite is about what the function READS.
const raw = async (s, p) => { await db.exec(`SET session_replication_role = replica`); try { return await q(s, p); } finally { await db.exec(`SET session_replication_role = origin`); } };
const recording = async (lesson, cls, status, startedAgo = "10 min") => (await raw(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id,
  session_date, scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec,
  clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
  VALUES ($1,$2,$2,CURRENT_DATE, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min', $3, 'opus-webm', 6000000,
  100, 5000, 600000, 0.5, $4, now() + interval '30 days', now() - $5::interval, 0) RETURNING id`, [cls, lesson, status, TEACHER, startedAgo]))[0].id;
let n = 0;
const sha = () => (++n).toString(16).padStart(64, "0");
/** Pieces of one track, oldest first: true = quiet (below the byte floor). The newest arrived `newestAgo` seconds ago. */
const pieces = async (rec, track, quiet, newestAgo = 5) => {
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [rec, track]);
  for (const [i, isQuiet] of quiet.entries()) {
    const ago = newestAgo + (quiet.length - 1 - i) * 30;
    await raw(`INSERT INTO public.class_recording_chunks (recording_id, track, seq, storage_path, byte_size, sha256, t_start_ms, t_end_ms, registered_at, below_floor)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now() - make_interval(secs => $9), $10)`,
      [rec, track, i, `recordings/${rec}/${track}/${i}.webm`, isQuiet ? 1300 : 300000, sha(), i * 30000, (i + 1) * 30000, ago, isQuiet]);
  }
};

console.log("=== no recording; who may read ===");
{
  const c = await check(TEACHER);
  eq("a lesson with no recording: status null, no tracks", [c.status, c.running_s, c.window, c.tracks], [null, null, 4, {}]);
}
refused("another teacher is refused", await tryCheck(OTHER), /Only the staff of this lesson/);
refused("a parent is refused", await tryCheck(PARENT), /Only the staff of this lesson/);
refused("a signed-out caller is refused", await tryCheck(null), /Only the staff of this lesson/);
refused("anon cannot call it at all", await tryCheck(null, LESSON, "anon"), /permission denied/);
eq("the lesson's TA and an admin read it", [(await check(TAU)).status, (await check(ADMIN)).status], [null, null]);

console.log("=== a recording under way ===");
const REC = await recording(LESSON, CLASS_A, "recording");
{
  const c = await check(TEACHER);
  eq("just started, nothing sent yet: recording, no tracks", [c.status, c.tracks, c.window], ["recording", {}, 4]);
  ok("and about ten minutes running", c.running_s >= 595 && c.running_s <= 660, String(c.running_s));
}
// The teacher's microphone: six pieces, the oldest two quiet (before it was switched on), the newest four with sound.
await pieces(REC, "teacher", [true, true, false, false, false, false], 7);
// The room: quiet only in the newest piece.
await pieces(REC, "room", [false, false, false, false, true], 40);
{
  const c = await check(TAU);
  eq("the teacher's track: the newest 4 only, none quiet", [c.tracks.teacher.pieces, c.tracks.teacher.quiet, c.tracks.teacher.newest_quiet], [4, 0, false]);
  ok("its newest piece arrived a few seconds ago", c.tracks.teacher.last_s_ago >= 7 && c.tracks.teacher.last_s_ago <= 20, String(c.tracks.teacher.last_s_ago));
  eq("the room's track: 1 quiet of 4, and it is the newest", [c.tracks.room.pieces, c.tracks.room.quiet, c.tracks.room.newest_quiet], [4, 1, true]);
  ok("its newest piece arrived about 40 s ago", c.tracks.room.last_s_ago >= 40 && c.tracks.room.last_s_ago <= 55, String(c.tracks.room.last_s_ago));
  eq("only numbers and the status come back", [Object.keys(c).sort(), Object.keys(c.tracks).sort(), Object.keys(c.tracks.teacher).sort()],
    [["running_s", "status", "tracks", "window"], ["room", "teacher"], ["last_s_ago", "newest_quiet", "pieces", "quiet"]]);
  ok("no path, hash or id anywhere in it", !/recordings\/|\.webm|[0-9a-f]{8}-[0-9a-f]{4}/.test(JSON.stringify(c)), JSON.stringify(c));
}
// A Lark track (they arrive after the lesson; the tracks table refuses other names until the Lark migration, so only
// the chunk row is made): never part of the answer.
await raw(`INSERT INTO public.class_recording_chunks (recording_id, track, seq, storage_path, byte_size, sha256, t_start_ms, t_end_ms, below_floor)
  VALUES ($1,'mic1',0,'recordings/x/mic1/0.webm',1300,$2,0,30000,true)`, [REC, sha()]);
eq("a mic track is not in the answer", Object.keys((await check(TEACHER)).tracks).sort(), ["room", "teacher"]);

console.log("=== a teacher's microphone silent all lesson (Venus, 10 Dec 2026) ===");
const REC_2 = await recording(LESSON_2, CLASS_A, "recording", "20 min");
await pieces(REC_2, "teacher", [true, true, true, true, true, true, true, true]);
await pieces(REC_2, "room", [false, false, false, false, false, false, false, false]);
{
  const c = await check(TEACHER, LESSON_2);
  eq("teacher 4 quiet of 4, room none", [c.tracks.teacher.quiet, c.tracks.teacher.pieces, c.tracks.teacher.newest_quiet, c.tracks.room.quiet], [4, 4, true, 0]);
}
// It comes back: two new pieces with sound.
await raw(`UPDATE public.class_recording_chunks SET below_floor = false WHERE recording_id = $1 AND track = 'teacher' AND seq >= 6`, [REC_2]);
{
  const c = await check(TEACHER, LESSON_2);
  eq("after it comes back: 2 quiet of 4, the newest with sound", [c.tracks.teacher.quiet, c.tracks.teacher.newest_quiet], [2, false]);
}

console.log("=== which recording, and after the lesson ===");
await raw(`UPDATE public.class_recordings SET status = 'complete' WHERE id = $1`, [REC_2]);
{
  const c = await check(TEACHER, LESSON_2);
  eq("a finished recording: its status, no running time", [c.status, c.running_s], ["complete", null]);
}
await raw(`UPDATE public.class_recordings SET status = 'deleted' WHERE id = $1`, [REC_2]);
eq("a deleted recording is not the lesson's recording", (await check(TEACHER, LESSON_2)).status, null);
{
  // An abandoned earlier try beside the one under way: the one under way is read.
  const OLD = await recording(LESSON, CLASS_A, "abandoned", "30 min");
  await pieces(OLD, "teacher", [true, true, true, true]);
  const c = await check(TEACHER);
  eq("the recording under way wins over an abandoned one", [c.status, c.tracks.teacher.quiet], ["recording", 0]);
}
refused("the teacher of class A cannot read class B's lesson", await tryCheck(TEACHER, LESSON_B), /Only the staff of this lesson/);
eq("its own teacher can", (await check(OTHER, LESSON_B)).status, null);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
