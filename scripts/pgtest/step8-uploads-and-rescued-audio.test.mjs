// Step 8 (HEC app check, 31 December 2026):
//   1. Set a failing Lark upload aside after 3 tries; with 4 broken test uploads in the queue, a 5th good one finishes
//      without waiting behind them.
//   2. Clear the upload stuck since 22 December, and ensure no open upload is older than 24 hours.
//   3. Keep rescued audio until it is transcribed (recorder_transcribed_audio_deletable answers false until a fresh
//      lesson_monitor_reports row transcribes the rescued chunks, and lesson_monitor__redo_with_late_mics re-queues an
//      unapproved pre-rescue partial report).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));

const CHAIN = [
  "20260717090000",
  "20261111110000",
  "class_recorder",
  "lesson_monitor_pilot",
  "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints",
  "recorder_delete_after_transcribed",
  "recorder_byte_floor_16khz",
  "recorder_import_recording",
  "recorder_audio_grace_3h",
  "recorder_audio_in_r2",
  "report_voice_part",
  "recorder_audio_kept_for_voice_groups",
  "recorder_lark_tracks",
  "report_mics_part",
  "transcribe_stopped_late",
  "lark_mics_for_late_stopped",
  "lesson_monitor_hold_and_start_now",
  "lark_raw_uploads",
  "ops_fix_it_uploads",
  "lark_mics_up_to_8",
  "report_waits_for_lark_mics",
  "lark_mic_waits_until_it_may_be_added",
  "lark_mic_waits_for_the_recording",
  "20261211150000_recorder_audio_hold",
  "20261231111000_lark_upload_tries_and_rescued_audio",
].map(find);

if (CHAIN.some((f) => !f)) {
  console.log(`usage: step8-uploads-and-rescued-audio.test.mjs <its ${CHAIN.length} migrations>`);
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");

const MINE_AT = CHAIN.length - 1;
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(FILE_OBJECTS);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const [i, f] of CHAIN.entries()) {
  if (i >= 2 && i < MINE_AT) await db.exec(readFileSync(f, "utf8"));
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
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher')`, [ADMIN, VICTOR]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tVictor])).id;
const CHILD = (await one(`INSERT INTO public.students (full_name) VALUES ('Child A') RETURNING id`)).id;
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [CHILD, MARS]);
await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [CHILD]);
await callAs(ADMIN, `SELECT public.lesson_monitor_record_child_consent($1, 'granted', 'signed monitor lines')`, [CHILD]);
await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [MARS]);
const WORDING = (await one(`SELECT consent_wording_version v FROM public.lesson_monitor_settings`)).v;
await callAs(ADMIN, `SELECT public.lesson_monitor_set_class($1, true, $2, 'paper forms', 28, $3)`, [MARS, WORDING, tVictor]);
await raw(`UPDATE public.lesson_monitor_classes SET starts_on = public.lesson_monitor__today() - 20, ends_on = public.lesson_monitor__today() + 20 WHERE class_id = $1`, [MARS]);

let daySeq = 0;
async function makeRecording(daysAgo = 2) {
  daySeq++;
  const sid = (await one(
    `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, public.lesson_monitor__today() - $3::int, $4::time, $5::time, 'Held') RETURNING id`,
    [MARS, tVictor, daysAgo, `${String(8 + (daySeq % 10)).padStart(2, "0")}:00`, `${String(9 + (daySeq % 10)).padStart(2, "0")}:30`],
  )).id;
  const rid = (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       'complete', 'flac', 6300000, 1500, 15000, 600000, 0.5, $3,
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '4 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes',
       now() - interval '6 hours', now() + interval '20 days', 'lesson'
     FROM public.sessions s WHERE s.id = $2 RETURNING id`,
    [MARS, sid, VICTOR],
  ))[0].id;
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec) VALUES ($1, 'room', 16000, 'flac'), ($1, 'teacher', 16000, 'flac')`, [rid]);
  return rid;
}

// 1. Insert an upload stuck since 22 December BEFORE running 20261231111000 -> verify migration clears it immediately!
const stuckRec = await makeRecording(9);
const stuckRow = (await q(
  `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, duration_ms, source, layout, state, created_at, updated_at)
   VALUES ($1, 1, $2, 1800000, '{"files":[]}'::jsonb, '{"files":[{"path":"x/1/a.wav","bytes":100}]}'::jsonb,
           'uploading', '2026-12-22T12:00:00Z'::timestamptz, '2026-12-22T12:05:00Z'::timestamptz)
   RETURNING id`,
  [stuckRec, VICTOR],
))[0];

const MINE = readFileSync(CHAIN[MINE_AT], "utf8");
await db.exec(MINE);
await db.exec(MINE); // idempotent second run

const afterInstall = await one(`SELECT state, error, processed_at IS NOT NULL AS done_at FROM public.lark_raw_uploads WHERE id = $1`, [stuckRow.id]);
eq("upload stuck since 22 December is cleared on migration install", [afterInstall.state, afterInstall.done_at], ["failed", true]);
ok("its reason explains the 24-hour cutoff", /24 hours/.test(afterInstall.error), afterInstall.error);

// 2. Four broken test uploads + fifth good upload in the queue: set aside after 3 tries, fifth finishes, 0 >24h open uploads
const recQueue = await makeRecording(1);
const ids = [];
for (let tx = 1; tx <= 5; tx++) {
  const path = `${recQueue}/${tx}/1-A.wav`;
  await q(`INSERT INTO public.file_objects (bucket_id, path, size_bytes, owner) VALUES ('lark-raw', $1, 100, $2)`, [path, VICTOR]);
  const r = (await callAs(VICTOR,
    `SELECT * FROM public.lark_raw_begin($1, $2, 120000, '{"files":[{"name":"1-A.wav","bytes":100}]}'::jsonb, $3::jsonb)`,
    [recQueue, tx, JSON.stringify({ files: [{ path, bytes: 100 }] })],
  ));
  await callAs(VICTOR, `SELECT * FROM public.lark_raw_uploaded($1)`, [r.id]);
  ids.push(r.id);
}

// Simulate 3 monitor passes across the 4 broken uploads + 1 fifth good upload
for (let passNo = 1; passNo <= 3; passNo++) {
  for (let i = 0; i < 4; i++) {
    const claimed = (await callAs(ADMIN, `SELECT public.lark_raw_claim($1) AS c`, [ids[i]])).c;
    eq(`pass ${passNo}: broken upload ${i + 1} claimed`, claimed, true);
    await callAs(ADMIN, `SELECT public.lark_raw_done($1, 'network: short read of a raw Lark file', true)`, [ids[i]]);
  }
  if (passNo === 1) {
    const goodClaimed = (await callAs(ADMIN, `SELECT public.lark_raw_claim($1) AS c`, [ids[4]])).c;
    eq("pass 1: fifth good upload is claimed and finishes on pass 1 without waiting for the 4 broken ones", goodClaimed, true);
    await callAs(ADMIN, `SELECT public.lark_raw_done($1, NULL, false)`, [ids[4]]);
  }
}

const statesAfter3 = await q(`SELECT transmitter, state, tries FROM public.lark_raw_uploads WHERE recording_id = $1 ORDER BY transmitter`, [recQueue]);
eq("after 3 tries: all 4 broken uploads are set aside ('failed', tries=3) and the 5th good upload is 'done'",
  statesAfter3,
  [
    { transmitter: 1, state: "failed", tries: 3 },
    { transmitter: 2, state: "failed", tries: 3 },
    { transmitter: 3, state: "failed", tries: 3 },
    { transmitter: 4, state: "failed", tries: 3 },
    { transmitter: 5, state: "done", tries: 0 },
  ]);
eq("a set-aside upload is not claimed on pass 4", (await callAs(ADMIN, `SELECT public.lark_raw_claim($1) AS c`, [ids[0]])).c, false);

// Explicit retry resets tries to 0
const retried = (await callAs(ADMIN, `SELECT public.ops_lark_retry($1) AS j`, [ids[0]])).j;
eq("ops_lark_retry puts a fixed upload back in queue and resets tries = 0",
  [retried.ok, (await one(`SELECT state, tries FROM public.lark_raw_uploads WHERE id = $1`, [ids[0]]))],
  [true, { state: "uploaded", tries: 0 }]);

// No open upload older than 24 hours survives lark_raw_claim
await q(`UPDATE public.lark_raw_uploads SET uploaded_at = now() - interval '25 hours', updated_at = now() - interval '25 hours' WHERE id = $1`, [ids[0]]);
await callAs(ADMIN, `SELECT public.lark_raw_claim($1) AS c`, [ids[0]]);
eq("no open upload older than 24 hours remains open",
  (await one(`SELECT count(*)::int AS n FROM public.lark_raw_uploads WHERE state IN ('uploading', 'uploaded', 'processing') AND COALESCE(updated_at, created_at) < now() - interval '24 hours'`)).n,
  0);

// 3. Rescued audio is kept until it is transcribed
const BODY = JSON.stringify({
  schema: "hec-lesson-monitor/1", lesson: { duration_s: 5400 }, notes: ["Vietnamese is not transcribed."],
  lines: [{ t: 12.5, e: 15.0, text: "Good afternoon, everyone.", u: false, f: false }], unwritten: [],
  targets: { source: "none", words: [] }, patterns: {}, flags: [], coverage: {}, settings: {},
});
const rescuedRec = await makeRecording(1);
await callAs(ADMIN, `SELECT public.lesson_monitor_begin($1)`, [rescuedRec]);
eq("initial partial report saved before rescue", await tryAs(ADMIN, `SELECT public.lesson_monitor_save_report($1, 'pilot-0.1', $2::jsonb, 1200, 1500)`, [rescuedRec, BODY]), null);
await raw(`UPDATE public.lesson_monitor_reports SET made_at = now() - interval '5 hours' WHERE recording_id = $1`, [rescuedRec]);
eq("before rescue: 5-hour-old report would be deletable",
  (await one(`SELECT public.recorder_transcribed_audio_deletable($1, now()) AS d`, [rescuedRec])).d, true);

// Now simulate laptop rescue completing 10 minutes ago (after the 5-hour-old partial report!)
await raw(`UPDATE public.class_recordings SET imported_at = now() - interval '12 minutes', completed_at = now() - interval '10 minutes' WHERE id = $1`, [rescuedRec]);
eq("after rescue completes: rescued audio is NOT deletable before it is transcribed",
  (await one(`SELECT public.recorder_transcribed_audio_deletable($1, now()) AS d`, [rescuedRec])).d, false);
eq("retention list excludes the untranscribed rescued recording",
  (await as(null, () => db.query(`SELECT 1 FROM public.recorder_retention_due(now()) WHERE recording_id = $1`, [rescuedRec]), "service_role")).rows.length, 0);

// Automatic redo sweep re-queues the unapproved pre-rescue partial report so lesson-monitor transcribes the rescued audio
const redone = (await one(`SELECT public.lesson_monitor__redo_with_late_mics(now()) AS ids`)).ids;
eq("redo sweep re-queues the pre-rescue partial report for full transcription", redone, [rescuedRec]);

// Once the rescued audio IS transcribed (fresh report saved now), audio stays for its 3h grace and is deletable 4h later
await callAs(ADMIN, `SELECT public.lesson_monitor_begin($1)`, [rescuedRec]);
eq("fresh report saved after rescue", await tryAs(ADMIN, `SELECT public.lesson_monitor_save_report($1, 'pilot-0.1', $2::jsonb, 5400, 6000)`, [rescuedRec, BODY]), null);
eq("immediately after fresh transcription: kept during 3h grace",
  (await one(`SELECT public.recorder_transcribed_audio_deletable($1, now()) AS d`, [rescuedRec])).d, false);
eq("4 hours after fresh transcription of the rescued audio: deletable as normal",
  (await one(`SELECT public.recorder_transcribed_audio_deletable($1, now() + interval '4 hours') AS d`, [rescuedRec])).d, true);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
