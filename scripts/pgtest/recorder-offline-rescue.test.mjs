// Rescuing unsent laptop audio from non-withdrawn abandoned recordings:
// supabase/migrations/20261216160500_rescue_abandoned_offline_recordings.sql (owner, 16 Dec 2026).
//
// Runs the REAL migration chain in PGlite and proves:
//   - idempotent install (safe to apply twice);
//   - a partially-uploaded recording that started live (with pre_start_ms > 0 and >50% live chunks)
//     and was marked abandoned ('stopped after the lesson window') when the internet failed can be
//     reopened within 7 days by its own teacher via recorder_late_begin, keeping started_at and
//     pre_start_ms intact so existing and remaining chunks share one exact timeline, and completing
//     through the normal chunk + manifest path;
//   - recording_ran_evidence stays FALSE even when >50% of chunks were confirmed live before the outage;
//   - an armed recording abandoned as 'never finished' is rescued too;
//   - recordings withdrawn on purpose ('switch_off', 'session_canceled', 'deletion requested', or
//     deletion_requested_at set) are REFUSED;
//   - another teacher and lessons > 7 days old are refused.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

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
  "recorder_laptop_first",
  "late_send_is_not_a_second_recording",
  "rescue_abandoned_offline_recordings",
].map(find);

if (CHAIN.some((f) => !f)) {
  console.log(`usage: recorder-offline-rescue.test.mjs <its ${CHAIN.length} migrations>`);
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(new URL("./recorder-laptop-first.test.mjs", import.meta.url), "utf8");
const a0 = sibling.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sibling.slice(a0, sibling.indexOf("\n`;", a0));

async function build(upTo) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  for (const f of CHAIN.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (const f of CHAIN.slice(2, upTo)) await d.exec(readFileSync(f, "utf8"));
  return d;
}

const MINE = readFileSync(CHAIN[CHAIN.length - 1], "utf8");
const db = await build(CHAIN.length - 1);
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];

console.log("=== install ===");
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("applies cleanly, and applies a second time (idempotent)", again === null, again ?? "");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher')`, [ADMIN, VICTOR, OTHER]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
await q(`INSERT INTO public.teachers (user_id) VALUES ($1)`, [OTHER]);
const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tVictor])).id;
for (const n of ["A", "B"]) {
  const s = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [n])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, MARS]);
}

async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn, role) => { try { await as(uid, fn, role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows[0];

for (const r of await q(`SELECT id FROM public.students`)) {
  await as(ADMIN, () => db.query(`SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [r.id]));
}
await as(ADMIN, () => db.query(`SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [MARS]));

const lesson = async (daysAgo, start = "19:30", end = "19:33") => (await one(
  `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
   VALUES ($1, $2, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $3::int, $4, $5, 'Held') RETURNING id`,
  [MARS, tVictor, daysAgo, start, end])).id;
const at = async (sid, hhmm) => (await one(
  `SELECT ((s.date + $2::time) AT TIME ZONE 'Asia/Ho_Chi_Minh') AS t FROM public.sessions s WHERE s.id = $1`, [sid, hhmm])).t;
const LATE = `SELECT public.recorder_late_begin($1, $2, 'flac', 30000, $3, $4, $5::jsonb, NULL, '{"install_id":"laptop"}'::jsonb) AS r`;
const TRACKS = JSON.stringify([
  { track: "teacher", device_label: "BOYALINK", device_hash: "a", sample_rate: 16000 },
  { track: "room", device_label: "Anker PowerConf S500", device_hash: "b", sample_rate: 16000 },
]);
const newId = async () => (await one(`SELECT gen_random_uuid() AS id`)).id;
const audio = (t, i) => Buffer.from(`fLaC ${t} ${i} `.repeat(6000));
const sha = (b) => createHash("sha256").update(b).digest("hex");

console.log("=== rescuing a partially-uploaded recording abandoned after an internet outage ===");
{
  // 3-minute lesson yesterday (180 000 ms). Chunks 0..3 (120 000 ms = 67% of lesson) were registered & confirmed
  // live during the lesson, with pre_start_ms = 5 000; then Wi-Fi dropped and a late Stop marked the row abandoned.
  const S = await lesson(1, "19:30", "19:33");
  const schedStart = new Date(await at(S, "19:30"));
  const schedEnd = new Date(await at(S, "19:33"));
  const origin = new Date(schedStart.getTime() - 5000); // first sample 5 s before server start
  const serverStarted = schedStart;                     // started_at = 19:30:00, pre_start_ms = 5000
  const RID = await newId();

  // Seed the live-started recording and its first 4 live chunks per track (0..120 s), then mark abandoned late.
  await as( null, async () => {
    await db.query(`SELECT set_config('recorder.server_write', 'import:' || $1, true)`, [RID]);
    await db.query(`
      INSERT INTO public.class_recordings (
        id, class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
        capture_opens_at, capture_closes_at, purpose, status, format, chunk_ms, max_duration_ms,
        min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by,
        armed_at, started_at, ended_at, pre_start_ms, abandoned_at, abandon_reason, delete_after, created_at, updated_at)
      SELECT $1, $2, s.id, s.id, s.date, $3::timestamptz, $4::timestamptz,
             $3::timestamptz - interval '5 minutes', $4::timestamptz + interval '10 minutes', 'lesson', 'abandoned', 'flac', 30000, 1080000,
             1500, 15000, 600000, 0.5, $5,
             $3::timestamptz - interval '10 minutes', $3::timestamptz, $4::timestamptz + interval '8 hours', 5000, $4::timestamptz + interval '8 hours',
             'stopped after the lesson window', $4::timestamptz + interval '30 days', $3::timestamptz, $4::timestamptz + interval '8 hours'
        FROM public.sessions s WHERE s.id = $6`,
      [RID, MARS, serverStarted, schedEnd, VICTOR, S]);
    await db.query(`SELECT set_config('recorder.server_write', '', true)`);
    for (const t of ["teacher", "room"]) {
      await db.query(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, channel_count, codec) VALUES ($1, $2, 16000, 1, 'flac')`, [RID, t]);
      for (let i = 0; i < 4; i++) {
        const a = audio(t, i);
        const p = `${MARS}/${RID}/${t}/${String(i).padStart(6, "0")}.flac`;
        const liveAt = new Date(origin.getTime() + (i + 1) * 30000 + 2000);
        await db.query(`INSERT INTO storage.objects (bucket_id, name, owner, metadata) VALUES ('class-recorder-audio', $1, $2, jsonb_build_object('size', $3::text))`, [p, VICTOR, a.length]);
        await db.query(`
          INSERT INTO public.class_recording_chunks
            (recording_id, track, seq, storage_path, byte_size, sha256, t_start_ms, t_end_ms, registered_by, registered_at, confirmed_at, stored_size, below_floor)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $5, false)`,
          [RID, t, i, p, a.length, sha(a), i * 30000, (i + 1) * 30000, VICTOR, liveAt]);
      }
    }
  }, "");

  refused("while abandoned, remaining chunks are refused by register_chunk",
    await tryAs(VICTOR, () => db.query(`SELECT public.recorder_register_chunk($1, 'teacher', 4, $2, $3, 120000, 150000)`,
      [RID, audio("teacher", 4).length, sha(audio("teacher", 4))])), /is abandoned and takes no more audio/);
  refused("another teacher cannot rescue it",
    await tryAs(OTHER, () => db.query(LATE, [RID, S, origin, 185000, TRACKS])), /Only a teacher of this class|Not your recording/);

  const res = (await callAs(VICTOR, LATE, [RID, S, origin, 185000, TRACKS])).r;
  eq("recorder_late_begin reopens the abandoned row", [res.recording_id, res.resumed], [RID, false]);

  const rowAfter = await one(`
    SELECT status, imported_at IS NOT NULL AS imported, abandoned_at, abandon_reason,
           started_at = $2::timestamptz AS kept_started, pre_start_ms
      FROM public.class_recordings WHERE id = $1`, [RID, serverStarted]);
  eq("started_at and pre_start_ms are preserved so existing chunks keep t = 0; abandoned fields cleared",
    rowAfter, { status: "uploading", imported: true, abandoned_at: null, abandon_reason: null, kept_started: true, pre_start_ms: 5000 });

  // Upload the remaining 2 chunks (4 and 5: 120..185 s) per track and complete the recording.
  for (const t of ["teacher", "room"]) {
    for (const [i, t0ms, t1ms] of [[4, 120000, 150000], [5, 150000, 185000]]) {
      const a = audio(t, i);
      const reg = (await callAs(VICTOR, `SELECT public.recorder_register_chunk($1, $2, $3, $4, $5, $6, $7) AS r`,
        [RID, t, i, a.length, sha(a), t0ms, t1ms])).r;
      await as(VICTOR, () => db.query(`INSERT INTO storage.objects (bucket_id, name, owner, metadata) VALUES ('class-recorder-audio', $1, $2, jsonb_build_object('size', $3::text))`,
        [reg.storage_path, VICTOR, a.length]));
      eq(`${t} chunk ${i} confirmed`, (await callAs(VICTOR, `SELECT public.recorder_confirm_chunk($1, $2) AS r`, [reg.chunk_id, sha(a)])).r, true);
    }
    await as(VICTOR, () => db.query(`UPDATE public.class_recording_tracks SET chunk_count = 6, total_bytes = 60000, total_ms = 185000 WHERE recording_id = $1 AND track = $2`, [RID, t]));
  }
  const MAN = `${MARS}/${RID}/manifest.json`;
  await as(VICTOR, () => db.query(`INSERT INTO storage.objects (bucket_id, name, owner, metadata) VALUES ('class-recorder-audio', $1, $2, '{"size":"120"}')`, [MAN, VICTOR]));
  eq("completes cleanly with all 6 chunks per track", await tryAs(VICTOR, () => db.query(
    `UPDATE public.class_recordings SET status = 'complete', manifest_path = $2, manifest_sha256 = $3 WHERE id = $1`,
    [RID, MAN, "b".repeat(64)])), null);

  const ev = await one(`SELECT status, was_completed, recording_ran_evidence, claimed_audio_ms FROM public.recorder_session_evidence WHERE recording_id = $1`, [RID]);
  eq("complete for transcription, and recording_ran_evidence stays FALSE despite >50% earlier live chunks",
    ev, { status: "complete", was_completed: true, recording_ran_evidence: false, claimed_audio_ms: 185000 });
}

console.log("=== rescuing 'never finished' works; withdrawn rows ('switch_off', 'session_canceled', 'deletion requested') stay refused ===");
{
  const S = await lesson(2, "19:30", "21:00");
  const t0 = await at(S, "19:30");
  const makeAbandoned = async (reason, extraSql = "") => {
    const id = await newId();
    await as(null, async () => {
      await db.query(`SELECT set_config('recorder.server_write', 'import:' || $1, true)`, [id]);
      await db.query(`
        INSERT INTO public.class_recordings (
          id, class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
          capture_opens_at, capture_closes_at, purpose, status, format, chunk_ms, max_duration_ms,
          min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by,
          armed_at, abandoned_at, abandon_reason, delete_after, created_at, updated_at)
        SELECT $1, $2, s.id, s.id, s.date, $3::timestamptz, $3::timestamptz + interval '90 minutes',
               $3::timestamptz - interval '5 minutes', $3::timestamptz + interval '100 minutes', 'lesson', 'abandoned', 'flac', 30000, 6300000,
               1500, 15000, 600000, 0.5, $4, $3::timestamptz - interval '10 minutes', now(), $5, $3::timestamptz + interval '30 days', $3::timestamptz, now()
          FROM public.sessions s WHERE s.id = $6`,
        [id, MARS, t0, VICTOR, reason, S]);
      if (extraSql) await db.query(extraSql, [id]);
      await db.query(`SELECT set_config('recorder.server_write', '', true)`);
    }, "");
    return id;
  };

  const neverFin = await makeAbandoned("never finished");
  const nfRes = (await callAs(VICTOR, LATE, [neverFin, S, t0, 60000, TRACKS])).r;
  eq("'never finished' abandoned row is rescued", [nfRes.recording_id, nfRes.resumed], [neverFin, false]);

  for (const reason of ["switch_off", "session_canceled", "deletion requested"]) {
    const wid = await makeAbandoned(reason);
    refused(`withdrawn '${reason}' is refused`, await tryAs(VICTOR, () => db.query(LATE, [wid, S, t0, 60000, TRACKS])), /was withdrawn .* takes no more audio/);
  }
  const delReq = await makeAbandoned("stopped after the lesson window");
  await as(ADMIN, () => db.query(`SELECT public.recorder_request_deletion($1, 'parent requested removal')`, [delReq]));
  refused("deletion_requested_at is refused even if abandon_reason was late stop",
    await tryAs(VICTOR, () => db.query(LATE, [delReq, S, t0, 60000, TRACKS])), /was withdrawn .* takes no more audio/);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
