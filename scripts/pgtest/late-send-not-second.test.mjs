// A lesson another screen recorded in full is not recorded a second time by a late send:
// supabase/migrations/20261210233000_late_send_is_not_a_second_recording.sql (Jupiter, 10 Dec 2026: the HEC Classroom
// app recorded the lesson, a Chrome window on the same laptop sent its own copy a second after it, and the lesson
// had two complete recordings, two waits for Lark mics and two reports on the way).
//
// Runs the REAL recorder migrations in an in-process Postgres, then the late send (20261209000000) and this file:
//   - install: refuses without the late send, installs twice, the check is in recorder_late_begin once, grants kept;
//   - Jupiter's own times: refused for good, in words a page from before this change reads as final too;
//   - the other screen still recording or still saving: refused for now, in words no page reads as final, and only
//     for so long (a screen that died leaves its row as it was: this copy is then the only audio);
//   - taken as before when no other recording holds this audio's time: none, given up, deleted, stopped early,
//     begun late, another lesson's; the 2 minutes of slack at each end; pre-start audio counts;
//   - a late send that was already taken carries on.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build as esbuild } from "esbuild";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_laptop_first", "late_send_is_not_a_second_recording"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: late-send-not-second.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

// The same stand-ins for auth, roles and the school's tables as the late send's own test.
const sibling = readFileSync(resolve(here, "recorder-laptop-first.test.mjs"), "utf8");
const PRELUDE = (() => { const a = sibling.indexOf("const PRELUDE = `") + "const PRELUDE = `".length; return sibling.slice(a, sibling.indexOf("\n`;", a)); })();
if (!PRELUDE.includes("CREATE ROLE") || !PRELUDE.includes("auth.uid")) { console.log("could not read the prelude of recorder-laptop-first.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const MINE_AT = CHAIN.length - 1;
async function build(upTo) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  for (const f of CHAIN.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (const f of CHAIN.slice(2, upTo)) await d.exec(readFileSync(f, "utf8"));
  return d;
}
const MINE = readFileSync(CHAIN[MINE_AT], "utf8");
const SIG = "public.recorder_late_begin(uuid,uuid,text,integer,timestamptz,bigint,jsonb,uuid,jsonb)";

console.log("=== install ===");
{
  const d = await build(MINE_AT - 1);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; await d.exec("ROLLBACK").catch(() => {}); }
  refused("refuses to install without the late send (20261209000000)", msg, /Refusing to install: the late send/);
}
const db = await build(MINE_AT);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const before = (await one(`SELECT pg_get_functiondef('${SIG}'::regprocedure) d`)).d;
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs on the real chain, and a second time", again === null, again ?? "");
  const after = (await one(`SELECT pg_get_functiondef('${SIG}'::regprocedure) d`)).d;
  eq("the check is in the late send once after two installs", after.split("recorder__late_send_check").length - 1, 1);
  const line = "  PERFORM public.recorder__late_send_check(p_recording, v_sess.id, p_started_at, v_file_end, v_now);\n";
  eq("and nothing else of the late send changed", after.replace(line, "") === before, true);
  eq("the late send keeps its grants; the check itself is closed", await one(
    `SELECT has_function_privilege('anon', '${SIG}', 'EXECUTE') AS anon, has_function_privilege('authenticated', '${SIG}', 'EXECUTE') AS auth,
            has_function_privilege('authenticated', 'public.recorder__late_send_check(uuid,uuid,timestamptz,timestamptz,timestamptz)', 'EXECUTE') AS helper`),
    { anon: false, auth: true, helper: false });
  // 2 Jan 2027: two windows at once take turns (20270102071000).
  const TURNS = readFileSync(resolve(here, "../../supabase/migrations/20270102071000_late_send_one_at_a_time.sql"), "utf8");
  await db.exec(TURNS); await db.exec(TURNS);
  const turned = (await one(`SELECT pg_get_functiondef('${SIG}'::regprocedure) d`)).d;
  const lock = "  PERFORM pg_advisory_xact_lock(hashtextextended('recorder_late_begin:' || p_session::text, 0));\n";
  eq("one window at a time: the turn is there once after two installs, and nothing else changed", [turned.split(lock).length - 1, turned.replace(lock, "") === after], [1, true]);
  ok("the turn is taken before the lesson is read and the check is made", turned.indexOf(lock) < turned.indexOf("FROM public.sessions") && turned.indexOf(lock) < turned.indexOf("recorder__late_send_check"));
}

// ---------------------------------------------------------------- people, class, consent
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher')`, [ADMIN, VICTOR]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const JUPITER = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Jupiter', $1) RETURNING id`, [tVictor])).id;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const raw = async (s, p) => { await db.exec(`SET session_replication_role = replica`); try { return await q(s, p); } finally { await db.exec(`SET session_replication_role = DEFAULT`); } };
{
  const s = (await one(`INSERT INTO public.students (full_name) VALUES ('A') RETURNING id`)).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, JUPITER]);
  await as(ADMIN, () => db.query(`SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [s]));
}
await as(ADMIN, () => db.query(`SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [JUPITER]));

let days = 0;
/** A held 19:30-21:00 lesson on its own day (1 to 6 days ago, then again from 1: each call is another lesson). */
const lesson = async () => (await one(
  `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
   VALUES ($1, $2, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $3::int, '19:30', '21:00', 'Held') RETURNING id`,
  [JUPITER, tVictor, 1 + (days++ % 6)])).id;
/** hh:mm:ss on the lesson's day, Hanoi time, as a Date. */
const at = async (sid, hms) => (await one(
  `SELECT ((s.date + $2::time) AT TIME ZONE 'Asia/Ho_Chi_Minh') AS t FROM public.sessions s WHERE s.id = $1`, [sid, hms])).t;
/** Another screen's recording of the lesson, as the app leaves it. */
const other = async (sid, from, to, status = "complete") => (await raw(
  `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
     capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
     late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose)
   SELECT s.class_id, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time + CASE WHEN s.end_time <= s.start_time THEN interval '1 day' ELSE interval '0' END) AT TIME ZONE 'Asia/Ho_Chi_Minh',
     (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time + CASE WHEN s.end_time <= s.start_time THEN interval '1 day' ELSE interval '0' END) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
     $4, 'flac', 6300000, 1500, 15000, 600000, 0.5, $5, $2::timestamptz, $3::timestamptz,
     CASE WHEN $4 = 'complete' THEN now() END, now() + interval '20 days', 'lesson'
   FROM public.sessions s WHERE s.id = $1 RETURNING id`, [sid, from, to, status, VICTOR]))[0].id;
const set = (id, sql) => raw(`UPDATE public.class_recordings SET ${sql} WHERE id = $1`, [id]);
const LATE = `SELECT public.recorder_late_begin($1, $2, 'flac', 30000, $3, $4, $5::jsonb, NULL, '{"install_id":"chrome"}'::jsonb) AS r`;
const TRACKS = JSON.stringify([{ track: "teacher", device_label: "BOYALINK", device_hash: "a", sample_rate: 16000 },
  { track: "room", device_label: "Anker PowerConf S500", device_hash: "b", sample_rate: 16000 }]);
const newId = async () => (await one(`SELECT gen_random_uuid() AS id`)).id;
/** The Chrome window's late send: 19:36:17 to 21:09:54 unless said. Returns {error} or {r}. */
const late = async (sid, rid, from = "19:36:17", to = "21:09:54") => lateAt(sid, rid, await at(sid, from), await at(sid, to));
const lateAt = async (sid, rid, a, b) => {
  try { return { r: (await as(VICTOR, () => db.query(LATE, [rid, sid, a, b.getTime() - a.getTime(), TRACKS]))).rows[0].r }; }
  catch (e) { return { error: e.message }; }
};
const rowOf = async (rid) => (await one(`SELECT status FROM public.class_recordings WHERE id = $1`, [rid]))?.status ?? null;
const NOT_NEEDED = /already recorded from another screen.*takes no more audio/;
const WAIT = /still saving it: this copy waits/;

// The page's own reading of the two answers (src/lib/recorder/errors.ts).
const out = resolve(tmpdir(), `hec-late-send-errors-${process.pid}.mjs`);
await esbuild({ entryPoints: [resolve(here, "../../src/lib/recorder/errors.ts")], bundle: true, format: "esm", outfile: out, logLevel: "silent" });
const { classifyRefusal } = await import(pathToFileURL(out).href);

console.log("=== Jupiter, 10 Dec 2026: the app recorded the lesson; the Chrome window's copy is not a second recording ===");
{
  const S = await lesson(), RID = await newId();
  await other(S, await at(S, "19:25:00"), await at(S, "21:09:45"));
  const a = await late(S, RID);
  refused("the late send is refused: the lesson is already recorded", a.error ?? null, NOT_NEEDED);
  eq("no second recording of the lesson", [await rowOf(RID), (await one(`SELECT count(*)::int n FROM public.class_recordings WHERE armed_session_id = $1`, [S])).n], [null, 1]);
  eq("the page reads it as 'not needed'; a page from before this change reads its last words as final",
    [classifyRefusal(a.error), /takes no more audio/.test(a.error)], ["already_recorded", true]);
  refused("asked again, refused again", (await late(S, RID)).error ?? null, NOT_NEEDED);
}

console.log("=== both windows send the next day: one at a time, for two hours (2 Jan 2027) ===");
{
  const S = await lesson(), A = await newId(), B = await newId();
  ok("the first window's copy is taken", !!(await late(S, A)).r);
  refused("the second window's copy waits while the first is still being sent", (await late(S, B)).error ?? null, WAIT);
  ok("the first carries on", (await late(S, A)).r?.resumed === true);
  await set(A, `imported_at = now() - interval '121 minutes'`);
  ok("two hours on and the first never finished: the second is taken, no audio is stranded", !!(await late(S, B)).r);
}

console.log("=== the other screen has not finished: the copy waits ===");
{
  // A lesson that ended 5 minutes ago (the server reads its own clock).
  const S = (await one(
    `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     SELECT $1, $2, (t - interval '95 minutes')::date, (t - interval '95 minutes')::time(0), (t - interval '5 minutes')::time(0), 'Held'
       FROM (SELECT now() AT TIME ZONE 'Asia/Ho_Chi_Minh' AS t) x RETURNING id`, [JUPITER, tVictor])).id;
  const RID = await newId(), now = Date.now(), min = 60000;
  const from = new Date(now - 90 * min), to = new Date(now - 2 * min);
  const o = await other(S, new Date(now - 100 * min), null, "recording");
  await set(o, `capture_closes_at = now() + interval '5 minutes'`);
  const a = await lateAt(S, RID, from, to);
  refused("still recording: refused for now", a.error ?? null, WAIT);
  eq("in words no page reads as final", classifyRefusal(a.error), "unknown");
  eq("and nothing is made of the copy yet", await rowOf(RID), null);
  await set(o, `status = 'uploading', ended_at = now() - interval '3 minutes'`);
  refused("stopped and still saving: refused for now", (await lateAt(S, RID, from, to)).error ?? null, WAIT);
  await set(o, `status = 'complete', completed_at = now()`);
  refused("complete: not needed", (await lateAt(S, RID, from, to)).error ?? null, NOT_NEEDED);
}
{
  const S = await lesson(), RID = await newId();
  await other(S, await at(S, "19:25:00"), await at(S, "20:10:00"), "uploading");
  eq("a screen that stopped 60 minutes early and is still saving is not waited for: this copy is taken", (await late(S, RID)).r?.resumed, false);
  eq("as a recording of its own, sent late", await rowOf(RID), "uploading");
}

console.log("=== the wait has an end: a screen that died does not hold the only audio back ===");
{
  // The check itself, at chosen times (the lesson's window closes 21:10; late_after is 10 minutes).
  const S = await lesson(), RID = await newId();
  const from = await at(S, "19:36:17"), to = await at(S, "21:09:54");
  const check = async (hms) => { try { await q(`SELECT public.recorder__late_send_check($1, $2, $3, $4, $5)`, [RID, S, from, to, await at(S, hms)]); return null; } catch (e) { return e.message; } };
  const o = await other(S, await at(S, "19:25:00"), null, "recording");
  refused("a screen still 'recording' is waited for while the server would take its Stop (21:19)", await check("21:19:00"), WAIT);
  eq("and no longer (21:21): the copy is taken", await check("21:21:00"), null);
  await set(o, `status = 'uploading', ended_at = '${(await at(S, "21:09:45")).toISOString()}'`);
  refused("a screen that stopped and is still saving is waited for (1 h 59 min on)", await check("23:08:45"), WAIT);
  eq("for 2 hours, no longer", await check("23:10:00"), null);
  await set(o, `status = 'complete', completed_at = now()`);
  refused("a complete one is 'not needed' whenever it is asked", await check("23:59:00"), NOT_NEEDED);
}
{
  // Through the late send itself, days later: the app died mid-lesson and its row was left 'recording'.
  const S = await lesson(), RID = await newId();
  await other(S, await at(S, "19:25:00"), null, "recording");
  eq("the other screen died while recording: this copy is taken, it is the only audio", (await late(S, RID)).r?.resumed, false);
  const S2 = await lesson(), RID2 = await newId();
  await other(S2, await at(S2, "19:25:00"), await at(S2, "21:09:45"), "uploading");
  eq("or stopped and never finished saving", (await late(S2, RID2)).r?.resumed, false);
}

console.log("=== taken as before when nothing else holds this audio's time ===");
{
  const S = await lesson(), RID = await newId();
  eq("no other recording", (await late(S, RID)).r?.resumed, false);
}
{
  const S = await lesson(), RID = await newId();
  const o = await other(S, await at(S, "19:25:00"), await at(S, "21:09:45"));
  await set(o, `status = 'abandoned'`);
  eq("the other was given up", (await late(S, RID)).r?.resumed, false);
}
{
  const S = await lesson(), RID = await newId();
  const o = await other(S, await at(S, "19:25:00"), await at(S, "21:09:45"));
  await set(o, `audio_deleted_at = now()`);
  eq("the other's audio is deleted", (await late(S, RID)).r?.resumed, false);
  const S2 = await lesson(), RID2 = await newId();
  const o2 = await other(S2, await at(S2, "19:25:00"), await at(S2, "21:09:45"));
  await set(o2, `deletion_requested_at = now()`);
  eq("or its deletion was asked for", (await late(S2, RID2)).r?.resumed, false);
}
{
  const S = await lesson(), RID = await newId();
  await other(S, await at(S, "19:25:00"), await at(S, "20:59:00"));
  eq("the other stopped 10 minutes before this audio ends: this copy holds lesson time it lacks", (await late(S, RID)).r?.resumed, false);
}
{
  const S = await lesson(), RID = await newId();
  await other(S, await at(S, "19:46:00"), await at(S, "21:09:45"));
  eq("the other began 10 minutes after this audio: taken", (await late(S, RID)).r?.resumed, false);
}
{
  const S = await lesson(), RID = await newId(), elsewhere = await lesson();
  await other(elsewhere, await at(elsewhere, "19:25:00"), await at(elsewhere, "21:09:45"));
  eq("another lesson's recording is no reason", (await late(S, RID)).r?.resumed, false);
}

console.log("=== the 2 minutes of slack, and audio from before the server's start ===");
{
  const S = await lesson(), RID = await newId();
  await other(S, await at(S, "19:37:47"), await at(S, "21:08:24"));   // 90 s inside at each end
  refused("the other lacks 90 seconds at each end: still not needed", (await late(S, RID)).error ?? null, NOT_NEEDED);
}
{
  const S = await lesson(), RID = await newId();
  await other(S, await at(S, "19:38:47"), await at(S, "21:09:45"));   // 150 s late
  eq("the other lacks the first 150 seconds: taken", (await late(S, RID)).r?.resumed, false);
}
{
  const S = await lesson(), RID = await newId();
  const o = await other(S, await at(S, "19:40:00"), await at(S, "21:09:45"));
  await set(o, `pre_start_ms = 5 * 60000`);                           // its first sample is 19:35
  refused("the other's audio from before its server start counts", (await late(S, RID)).error ?? null, NOT_NEEDED);
}

console.log("=== a late send that was already taken carries on ===");
{
  const S = await lesson(), RID = await newId();
  const first = (await late(S, RID)).r;
  eq("taken while nothing else had the lesson", [first?.recording_id, first?.resumed], [RID, false]);
  await other(S, await at(S, "19:25:00"), await at(S, "21:09:45"));
  const again = (await late(S, RID)).r;
  eq("the same send again resumes, whatever exists by now", [again?.recording_id, again?.resumed], [RID, true]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
