// The lesson report waits for the Lark mics by itself: supabase/migrations/20261210090000_report_waits_for_lark_mics.sql
// (10 Dec 2026: on seven lessons in a row the report was made before a transmitter was plugged in, and a person had to
// press "Transcribe again with the mics").
//
// Runs the REAL recorder + lesson monitor + Lark chain in an in-process Postgres, then this migration, and holds:
//   - install: refuses without the files-sent-whole table, installs twice, helpers closed, the old grants kept;
//   - expected: a lesson of a class that used Lark mics in one of its two previous recorded lessons is held from the
//     moment its recording finishes (source 'expected'); not the class's first lesson, not after two lessons without
//     mics, not for the students' mic alone, not with the class off; "Done, transcribe now" releases it;
//   - the mics are in: a hold (expected, import or the teacher's) is over 10 minutes after the last mic track is
//     complete with nothing on its way; a fresh upload, a file waiting for the server, an import, a newer track or a
//     newer hold keep it; the students' mic alone ends it only when no Lark mics are expected; no mic = 6 hours;
//   - made again: a report made before a mic was in is put back by itself (report deleted, run failed /
//     rerun_requested, audited with by late_mics); never for a mic in the report, a mic finished before the run
//     began, a person's voice answer, an approved lesson report, deleted audio, a class off, or mics still coming.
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
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "lark_mics_up_to_8",
  "report_waits_for_lark_mics"].map(find);
const TWO_LESSONS = find("lark_expected_two_lessons");
if (CHAIN.some((f) => !f) || !TWO_LESSONS) { console.log(`usage: report-waits-for-mics.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
  refused("refuses to install without 20261205170000 (files sent whole)", msg, /Refusing to install/);
  eq("and leaves the hold's rule as it was", (await d.query(`SELECT to_regprocedure('public.lesson_monitor__mics_in(uuid,timestamptz)') f`)).rows[0].f, null);
}
const db = await build();
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs on the real chain, and a second time", again === null, again ?? "");
}
await db.exec(readFileSync(TWO_LESSONS, "utf8"));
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
  eq("the new helpers are closed to signed-in users and anon", await Promise.all(["lesson_monitor__students_mic(jsonb)", "lesson_monitor__lark_used(uuid)",
    "lesson_monitor__lark_expected(uuid)", "lesson_monitor__mics_in(uuid,timestamptz)", "lesson_monitor__hold_for_expected_mics()",
    "lesson_monitor__redo_with_late_mics(timestamptz)"].map(async (f) => [await ex("authenticated", f), await ex("anon", f)])),
    Array(6).fill([false, false]));
  eq("the hold's end keeps its grants (the deletion rule calls it as the caller)",
    [await ex("authenticated", "lesson_monitor__hold_until(uuid,timestamptz)"), await ex("service_role", "lesson_monitor__hold_until(uuid,timestamptz)"),
      await ex("anon", "lesson_monitor__hold_until(uuid,timestamptz)")], [true, true, false]);
  eq("a hold may say 'expected'", (await one(`SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conname = 'lesson_monitor_holds_source_check'`)).d.includes("expected"), true);
}

// ---------------------------------------------------------------- people, classes, consent, the monitor switched on
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher')`, [ADMIN, VICTOR, OTHER]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const WORDING = (await one(`SELECT consent_wording_version v FROM public.lesson_monitor_settings`)).v;
const makeClass = async (name) => {
  const c = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ($1, $2) RETURNING id`, [name, tVictor])).id;
  const s = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [`${name} child`])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, c]);
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [s]);
  await callAs(ADMIN, `SELECT public.lesson_monitor_record_child_consent($1, 'granted', 'signed monitor lines')`, [s]);
  await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [c]);
  await callAs(ADMIN, `SELECT public.lesson_monitor_set_class($1, true, $2, 'paper forms', 28, $3)`, [c, WORDING, tVictor]);
  await raw(`UPDATE public.lesson_monitor_classes SET starts_on = public.lesson_monitor__today() - 21, ends_on = public.lesson_monitor__today() + 20 WHERE class_id = $1`, [c]);
  return c;
};

/** A recording of a 90-minute lesson `daysAgo` days ago, still uploading (the audio is all there, not yet complete). */
const uploading = async (cls, daysAgo, purpose = "lesson") => {
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, public.lesson_monitor__today() - $3::int, '17:30', '19:00', 'Held') RETURNING id`, [cls, tVictor, daysAgo])).id;
  const rid = (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, delete_after, purpose)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       'uploading', 'flac', 6300000, 1500, 15000, 600000, 0.5, $3,
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '4 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes',
       now() + interval '20 days', $4
     FROM public.sessions s WHERE s.id = $2 RETURNING id`, [cls, sid, VICTOR, purpose]))[0].id;
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec) VALUES ($1, 'room', 16000, 'flac'), ($1, 'teacher', 16000, 'flac')`, [rid]);
  return rid;
};
/** The recording finishes: the status flips with THIS migration's trigger firing (the recorder's own guards, which
 *  want real chunks and a manifest, are set aside for the flip). */
const finish = async (rid, status = "complete") => {
  const others = (await q(`SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.class_recordings'::regclass AND NOT tgisinternal AND tgname <> 'zz_lesson_monitor_expect_lark'`)).map((t) => t.tgname);
  for (const t of others) await db.exec(`ALTER TABLE public.class_recordings DISABLE TRIGGER ${t}`);
  try { await q(`UPDATE public.class_recordings SET status = $2, completed_at = now() WHERE id = $1`, [rid, status]); }
  finally { for (const t of others) await db.exec(`ALTER TABLE public.class_recordings ENABLE TRIGGER ${t}`); }
  return rid;
};
const recording = async (cls, daysAgo) => finish(await uploading(cls, daysAgo));
const LARK = (tx, name = `2026_${tx}_32Float.wav`) => JSON.stringify({ kind: "lark", transmitter: tx, files: [{ name, bytes: 1000 }] });
/** A mic track as the import leaves it: complete `minAgo` minutes ago (no trigger: the state is what is tested). */
const mic = (rid, tx, minAgo = 60, source = LARK(tx), state = "complete") => raw(
  `INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec, source, import_state, import_by, import_started_at, import_updated_at, import_completed_at)
   VALUES ($1, $2, 16000, 'flac', $3::jsonb, $4, $5, now() - make_interval(mins => $6::int + 3), now() - make_interval(mins => $6::int),
           CASE WHEN $4 = 'complete' THEN now() - make_interval(mins => $6::int) END)
   ON CONFLICT (recording_id, track) DO UPDATE SET source = EXCLUDED.source, import_state = EXCLUDED.import_state,
     import_updated_at = EXCLUDED.import_updated_at, import_completed_at = EXCLUDED.import_completed_at`, [rid, `mic${tx}`, source, state, ADMIN, minAgo]);
const STUDENTS = (rid) => LARK(5, `students-mic-${rid.slice(0, 8)}.wav`);
const rawRow = (rid, tx, state, minAgo = 1, source = LARK(tx)) => raw(
  `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, duration_ms, source, layout, state, updated_at)
   VALUES ($1, $2, $3, 5400000, $4::jsonb, '{}'::jsonb, $5, now() - make_interval(mins => $6::int))
   ON CONFLICT (recording_id, transmitter) DO UPDATE SET state = EXCLUDED.state, updated_at = EXCLUDED.updated_at`, [rid, tx, VICTOR, source, state, minAgo]);
const hold = async (rid) => (await one(`SELECT source, set_by, released_at IS NOT NULL AS released FROM public.lesson_monitor_holds WHERE recording_id = $1`, [rid])) ?? null;
const holdAge = (rid, min) => raw(`UPDATE public.lesson_monitor_holds SET set_at = now() - make_interval(mins => $2::int) WHERE recording_id = $1`, [rid, min]);
const onHold = async (rid) => (await callAs(ADMIN, `SELECT public.lesson_monitor_on_hold($1) AS b`, [rid])).b;     // the lesson server signs in as an admin
const HOLD = `SELECT public.lesson_monitor_hold($1) AS j`;
const START = `SELECT public.lesson_monitor_start_now($1, $2) AS j`;
const BODY = (extra = {}) => ({
  schema: "hec-lesson-monitor/1", lesson: { duration_s: 5400 }, notes: ["Vietnamese is not transcribed."],
  lines: [{ t: 12.5, e: 15.0, text: "Good afternoon, everyone.", u: false, f: false }], unwritten: [], targets: { source: "none", words: [] },
  patterns: {}, flags: [], coverage: {}, settings: {}, ...extra,
});
const begin = async (rid) => (await callAs(ADMIN, `SELECT public.lesson_monitor_begin($1) j`, [rid])).j;
const saveReport = (rid, body = BODY()) => tryAs(ADMIN, `SELECT public.lesson_monitor_save_report($1,'pilot-0.1',$2::jsonb,5400,7000)`, [rid, JSON.stringify(body)]);
const pending = async () => (await rowsAs(ADMIN, `SELECT recording_id FROM public.lesson_monitor_pending(50)`)).map((r) => r.recording_id);
const run = async (rid) => (await one(`SELECT outcome, reason FROM public.lesson_monitor_runs WHERE recording_id = $1`, [rid])) ?? null;
const hasReport = async (rid) => (await one(`SELECT count(*)::int n FROM public.lesson_monitor_reports WHERE recording_id = $1`, [rid])).n === 1;
const audit = async (rid) => (await q(`SELECT action, detail FROM public.lesson_monitor_audit WHERE recording_id = $1 ORDER BY id`, [rid]))
  .map((a) => `${a.action}${a.detail?.reason ? ":" + a.detail.reason : ""}${a.detail?.by ? ":" + a.detail.by : ""}`);
const sweep = async () => (await one(`SELECT public.lesson_monitor__redo_with_late_mics() AS ids`)).ids;
/** The run that made the report began `min` minutes ago (its audio_download), and the report was saved after it. */
const runBegan = async (rid, min) => {
  await db.exec(`ALTER TABLE public.lesson_monitor_audit DISABLE TRIGGER lesson_monitor_audit_no_change`);
  try { await q(`UPDATE public.lesson_monitor_audit SET at = now() - make_interval(mins => $2::int) WHERE recording_id = $1 AND action = 'audio_download'`, [rid, min]); }
  finally { await db.exec(`ALTER TABLE public.lesson_monitor_audit ENABLE TRIGGER lesson_monitor_audit_no_change`); }
};

console.log("=== expected: held from the moment the recording finishes ===");
const MARS = await makeClass("Mars");
const m1 = await recording(MARS, 9);
{
  eq("the class's first recorded lesson is not held (nothing says Lark mics are used)", [await hold(m1), await onHold(m1)], [null, false]);
  eq("…and waits for the lesson server as before", (await pending()).includes(m1), true);
  await mic(m1, 1);
  const m2 = await uploading(MARS, 7);
  eq("while it is still uploading nothing is held", await hold(m2), null);
  await finish(m2);
  eq("the next lesson is held as soon as it is complete: Lark mics are expected", await hold(m2), { source: "expected", set_by: null, released: false });
  eq("the lesson server sees the hold and waits", await onHold(m2), true);
  eq("the teacher's page sees it too", (await rowsAs(VICTOR, `SELECT hold_until IS NOT NULL AS held FROM public.lesson_monitor_recording_states($1::uuid[])`, [[m2]]))[0].held, true);
  eq("no mics today: 'Done, transcribe now' releases it", [(await callAs(VICTOR, START, [m2, false])).j, await onHold(m2)], [{ ok: true, replaced: false }, false]);
  eq("…and it stays released when the status is written again", [await finish(m2) && null, await hold(m2).then((h) => h.released)], [null, true]);

  const m3 = await recording(MARS, 5);
  eq("one lesson without mics does not end it (the lesson before had them)", (await hold(m3))?.source, "expected");
  await holdAge(m3, 6 * 60 + 1);
  eq("with no mic at all it lapses after 6 hours, like every hold", await onHold(m3), false);
  const m4 = await recording(MARS, 3);
  eq("two lessons in a row without mics: no longer expected", await hold(m4), null);

  // Each lesson recorded twice: the newest lesson's two recordings must not fill both places.
  const TWICE = await makeClass("Twice");
  const again = async (rid) => (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status,
       format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, delete_after, purpose)
     SELECT class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status,
       format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, started_at + interval '1 minute', ended_at, delete_after, purpose
       FROM public.class_recordings WHERE id = $1 RETURNING id`, [rid]))[0].id;
  const t1 = await recording(TWICE, 9);
  await mic(t1, 1);
  await again(await recording(TWICE, 7));
  const t3 = await recording(TWICE, 5);
  eq("a lesson recorded twice without mics counts as one lesson", (await hold(t3))?.source, "expected");
  await again(t3);
  eq("two such lessons in a row: no longer expected", await hold(await recording(TWICE, 3)), null);

  const JUP = await makeClass("Jupiter");
  const j1 = await recording(JUP, 6);
  await mic(j1, 5, 60, STUDENTS(j1));
  const j2 = await recording(JUP, 4);
  eq("the students' mic of the two-channel kit alone is not 'Lark mics used'", await hold(j2), null);
  await rawRow(j2, 2, "uploaded");
  const j3 = await recording(JUP, 2);
  eq("files sent whole count as used, before their track exists", (await hold(j3))?.source, "expected");
  await rawRow(j3, 3, "failed");
  const j4a = await uploading(JUP, 1);
  await raw(`DELETE FROM public.lark_raw_uploads WHERE recording_id = $1`, [j2]);
  await finish(j4a);
  eq("a failed upload alone does not count", await hold(j4a), null);

  const VEN = await makeClass("Venus");
  const v1 = await recording(VEN, 30); await mic(v1, 1);
  const v2 = await recording(VEN, 2);
  eq("mics more than 21 days ago are not expected today", await hold(v2), null);
  await mic(v2, 2);
  const v3 = await uploading(VEN, 1);
  await callAs(VICTOR, HOLD, [v3]).catch(() => null);
  await raw(`INSERT INTO public.lesson_monitor_holds (recording_id, class_id, source, set_by) VALUES ($1, $2, 'teacher', $3) ON CONFLICT (recording_id) DO NOTHING`, [v3, VEN, VICTOR]);
  await finish(v3);
  eq("a hold that is there already stands as it is", await hold(v3), { source: "teacher", set_by: VICTOR, released: false });
  const v4 = await uploading(VEN, 0);
  await raw(`UPDATE public.lesson_monitor_classes SET enabled = false WHERE class_id = $1`, [VEN]);
  await finish(v4);
  eq("class switched off for the monitor: nothing is held", await hold(v4), null);
  await raw(`UPDATE public.lesson_monitor_classes SET enabled = true WHERE class_id = $1`, [VEN]);
  const v5 = await uploading(VEN, 0, "evaluation");
  await finish(v5);
  eq("an evaluation recording is never held", await hold(v5), null);
  const v6 = await uploading(VEN, 0);
  await finish(v6, "abandoned");
  eq("a failed recording with no audio the monitor can read is not held", await hold(v6), null);
}

console.log("=== the mics are in: the hold ends by itself ===");
const SKY = await makeClass("SKY 1");
const s0 = await recording(SKY, 8); await mic(s0, 1); await mic(s0, 2);
{
  const r = await recording(SKY, 6);
  await holdAge(r, 60);
  eq("held, nothing in yet", [(await hold(r)).source, await onHold(r)], ["expected", true]);
  await rawRow(r, 1, "uploading");
  eq("a transmitter is being sent: held", await onHold(r), true);
  await rawRow(r, 1, "uploaded");
  eq("sent, waiting for the server: held", await onHold(r), true);
  await rawRow(r, 1, "processing");
  await mic(r, 1, 0, LARK(1), "importing");
  eq("the server is making the track: held", await onHold(r), true);
  await mic(r, 1, 2); await rawRow(r, 1, "done");
  eq("the track was finished 2 minutes ago: still held (another may be plugged in)", await onHold(r), true);
  await mic(r, 1, 11);
  eq("10 minutes after the last mic, nothing on its way: the hold is over, nobody pressed anything", await onHold(r), false);
  eq("the page no longer shows a hold", (await rowsAs(VICTOR, `SELECT hold_until IS NOT NULL AS held FROM public.lesson_monitor_recording_states($1::uuid[])`, [[r]]))[0].held, false);
  eq("the row itself is untouched (not released, not lapsed)", await hold(r), { source: "expected", set_by: null, released: false });
  await rawRow(r, 2, "uploading", 1);
  eq("a second transmitter starts: held again", await onHold(r), true);
  await rawRow(r, 2, "uploading", 6 * 60 + 1);
  eq("an upload nobody touched for 6 hours is given up on", await onHold(r), false);
  await rawRow(r, 2, "uploaded", 6 * 60 + 1);
  eq("but one that is all sent waits for the server however long", await onHold(r), true);
  await mic(r, 2, 0, LARK(2), "importing");
  eq("a raw row whose track exists is the import's business: importing holds", await onHold(r), true);
  await mic(r, 2, 12); await rawRow(r, 2, "done");
  eq("both in for 10 minutes: over", await onHold(r), false);
  await raw(`UPDATE public.lesson_monitor_holds SET source = 'import' WHERE recording_id = $1`, [r]);
  eq("the same for a hold an import set (no 'Done' needed any more)", await onHold(r), false);
  eq("the teacher opens 'Add Lark mics' with everything in: held again", [(await callAs(VICTOR, HOLD, [r])).j.ok, await onHold(r)], [true, true]);
  await holdAge(r, 11);
  eq("…for 10 minutes, then it goes by itself", await onHold(r), false);

  const t = await recording(SKY, 4);
  await callAs(VICTOR, HOLD, [t]);
  await holdAge(t, 5 * 60);
  eq("the teacher's hold with no mic in waits the full 6 hours for 'Done'", await onHold(t), true);

  const k = await recording(SKY, 2);
  await mic(k, 5, 30, STUDENTS(k));
  await holdAge(k, 60);
  eq("only the students' mic is in while Lark mics are expected: still held", await onHold(k), true);
  await mic(k, 3, 30);
  eq("a transmitter is in as well: over", await onHold(k), false);

  const BOYA = await makeClass("Sun Class");
  const b = await recording(BOYA, 1);
  await raw(`INSERT INTO public.lesson_monitor_holds (recording_id, class_id, source, set_by, set_at) VALUES ($1, $2, 'import', $3, now() - interval '30 minutes')`, [b, BOYA, VICTOR]);
  eq("a class with no Lark mics: its import hold holds", await onHold(b), true);
  await mic(b, 5, 15, STUDENTS(b));
  eq("…and ends 10 minutes after the students' mic is in (no 6-hour wait when the page was closed)", await onHold(b), false);

  // The deletion rule follows the same answer.
  const d = await recording(SKY, 1);
  await begin(d); await saveReport(d, BODY({ mics: { teacher_worn: true, tracks: ["mic1"] } }));
  await raw(`UPDATE public.lesson_monitor_reports SET made_at = now() - interval '4 hours' WHERE recording_id = $1`, [d]);
  const deletable = async () => (await one(`SELECT public.recorder_transcribed_audio_deletable($1) x`, [d])).x;
  eq("held for expected mics: the audio is kept", [await onHold(d), await deletable()], [true, false]);
  await mic(d, 1, 300); await holdAge(d, 300);
  eq("mics in (and in the report): the audio may go as before", [await onHold(d), await deletable()], [false, true]);
  eq("the deletion rule is still callable as a signed-in teacher", await tryAs(VICTOR, `SELECT public.recorder_transcribed_audio_deletable($1)`, [d]), null);
}

console.log("=== a report made before its mics is made again by itself ===");
{
  refused("a signed-in user cannot run the sweep", await tryAs(VICTOR, `SELECT public.lesson_monitor__redo_with_late_mics()`), /permission denied/);
  refused("nor anon", await tryAs(null, `SELECT public.lesson_monitor__redo_with_late_mics()`, [], "anon"), /permission denied/);
  eq("nothing to do so far", await sweep(), []);

  // Mars, 9 Dec 2026: the report was made 21:10-22:40, the mics became tracks 22:43-22:53.
  const VM = await makeClass("Mars B");
  const r = await recording(VM, 1);
  await begin(r); await runBegan(r, 120); await saveReport(r);
  eq("report made without mics", [await hasReport(r), await run(r)], [true, { outcome: "report_made", reason: null }]);
  await rawRow(r, 1, "processing"); await mic(r, 1, 0, LARK(1), "importing");
  eq("a mic is being made into a track: not yet", await sweep(), []);
  await mic(r, 1, 3); await rawRow(r, 1, "done");
  eq("finished 3 minutes ago: not yet (the others follow)", await sweep(), []);
  await mic(r, 1, 14); await mic(r, 2, 11);
  const before = (await audit(r)).length;
  eq("10 minutes after the last one: the lesson is put back", await sweep(), [r]);
  eq("the report is gone, the run asks for another go", [await hasReport(r), await run(r)], [false, { outcome: "failed", reason: "rerun_requested" }]);
  eq("audited as 'Transcribe again with the mics' is, marked late_mics", (await audit(r)).slice(before), ["report_deleted:rerun_requested:late_mics", "run_recorded:rerun_requested:late_mics"]);
  eq("the run is in the server's name (the account that made the report)", (await one(`SELECT by_user FROM public.lesson_monitor_runs WHERE recording_id = $1`, [r])).by_user, ADMIN);
  eq("the lesson server finds it waiting, and no hold stops it", [(await pending()).includes(r), await onHold(r)], [true, false]);
  eq("a second sweep does nothing", await sweep(), []);
  eq("the server makes it again, with the mics", [await begin(r), await saveReport(r, BODY({ mics: { teacher_worn: true, tracks: ["mic1", "mic2"] } }))], [{ ok: true }, null]);
  eq("and that report stands", [await sweep(), await hasReport(r)], [[], true]);
  await runBegan(r, 60); await mic(r, 3, 12);
  eq("a third transmitter plugged in the next morning: once more", await sweep(), [r]);
  await begin(r); await saveReport(r, BODY());   // the engine left the mics out (they did not line up)
  eq("mics that were there when the run began are never a reason again (no loop)", [await sweep(), await hasReport(r)], [[], true]);

  const mk = async (minBegan = 120) => { const x = await recording(VM, 1); await begin(x); await runBegan(x, minBegan); await saveReport(x); return x; };
  const a = await mk();
  const rep = (await one(`SELECT id FROM public.lesson_monitor_reports WHERE recording_id = $1`, [a])).id;
  await mic(a, 1, 20);
  await raw(`INSERT INTO public.lesson_monitor_voice_groups (report_id, group_key, recording_id, class_id, session_date, seconds, line_count, answer, answered_by, answered_at)
     VALUES ($1, 'G1', $2, $3, CURRENT_DATE, 12, 3, 'unknown', $4, now())`, [rep, a, VM, VICTOR]);
  eq("the teacher has answered a voice question: the report is left alone (the button stays)", [await sweep(), await hasReport(a)], [[], true]);
  await db.exec(`ALTER TABLE public.lesson_monitor_voice_groups ADD COLUMN IF NOT EXISTS answer_source text`);
  await raw(`UPDATE public.lesson_monitor_voice_groups SET answer_source = 'auto' WHERE report_id = $1`, [rep]);
  eq("an answer the database gave by itself (a trusted reading) is not a person's work", await sweep(), [a]);

  const p = await mk();
  await mic(p, 1, 20);
  await db.exec(`CREATE TABLE IF NOT EXISTS public.lesson_reports (session_id uuid PRIMARY KEY)`);
  await q(`INSERT INTO public.lesson_reports SELECT session_id FROM public.class_recordings WHERE id = $1`, [p]);
  eq("the parents' lesson report is approved: left alone", [await sweep(), await hasReport(p)], [[], true]);
  await q(`DELETE FROM public.lesson_reports`);

  await rawRow(p, 2, "uploaded");
  eq("another transmitter is waiting for the server: not yet", await sweep(), []);
  await raw(`DELETE FROM public.lark_raw_uploads WHERE recording_id = $1`, [p]);
  await raw(`UPDATE public.lesson_monitor_classes SET enabled = false WHERE class_id = $1`, [VM]);
  eq("class switched off: nothing is deleted", [await sweep(), await hasReport(p)], [[], true]);
  await raw(`UPDATE public.lesson_monitor_classes SET enabled = true WHERE class_id = $1`, [VM]);
  await raw(`UPDATE public.class_recordings SET audio_deleted_at = now() WHERE id = $1`, [p]);
  eq("audio deleted: the report could not be made again, so it stays", [await sweep(), await hasReport(p)], [[], true]);
  await raw(`UPDATE public.class_recordings SET audio_deleted_at = NULL, deletion_requested_at = now() WHERE id = $1`, [p]);
  eq("deletion asked for: stays", [await sweep(), await hasReport(p)], [[], true]);
  await raw(`UPDATE public.class_recordings SET deletion_requested_at = NULL WHERE id = $1`, [p]);
  eq("with all of that gone it is put back", await sweep(), [p]);

  const e = await mk(5);
  await mic(e, 1, 30);
  eq("a mic finished before the run began, and left out by the engine: never", [await sweep(), await hasReport(e)], [[], true]);

  const sm = await mk();   // a later lesson than the ones above, which all had Lark mics
  await raw(`UPDATE public.class_recordings SET scheduled_start = scheduled_start + interval '1 minute' WHERE id = $1`, [sm]);
  await mic(sm, 5, 20, STUDENTS(sm));
  eq("only the students' mic came late, Lark mics expected and not in: waits for them", await sweep(), []);
  await mic(sm, 1, 20);
  eq("…then both go into the new report", await sweep(), [sm]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
