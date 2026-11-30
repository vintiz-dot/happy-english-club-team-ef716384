// The teacher's hold and "Done, transcribe now": supabase/migrations/20261130190000_lesson_monitor_hold_and_start_now.sql
// (owner, 30 Nov 2026: "add a start now button or something that lets the vm know i'm done uploading so it starts").
//
// Runs the REAL recorder + lesson monitor chain in an in-process Postgres, then this migration, and holds:
//   - install refuses without its prerequisites, installs twice; grants, RLS, internal helpers closed;
//   - a hold: the lesson's teacher or an admin sets it; another teacher, a parent and anon cannot; the VM sees it
//     (lesson_monitor_on_hold); it lapses 6 hours after it was set; a mic import starting sets one too;
//   - start now: releases the hold; with no report nothing else changes; refused while the monitor works on the
//     lesson (audio_download newer than the last report_saved / run_recorded, under 4 h), once the audio is deleted,
//     and for a class switched off; with a report only after the page asked (has_report), then the report is
//     deleted (audited report_deleted, reason rerun_requested, its voice groups with it), the run is failed /
//     rerun_requested (audited run_recorded), the monitor takes the lesson again - and all of it works twice;
//   - a failed run becomes rerun_requested (the VM's watch loop re-admits that); a refused run stays refused;
//   - lesson_monitor_recording_states answers only for the caller's own lessons;
//   - the deletion rule waits while a hold is open.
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
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: lesson-monitor-hold.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
  const d = await build([CHAIN.indexOf(find("transcribe_stopped_late")), CHAIN.indexOf(find("lark_mics_for_late_stopped"))]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; await d.exec("ROLLBACK").catch(() => {}); }
  refused("refuses to install without 20261130140000 (lesson_monitor__readable)", msg, /Refusing to install/);
  eq("and leaves nothing behind", (await d.query(`SELECT to_regclass('public.lesson_monitor_holds') t`)).rows[0].t, null);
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

console.log("=== grants, policies, helpers ===");
{
  const priv = async (role, p) => (await one(`SELECT has_table_privilege($1, 'public.lesson_monitor_holds', $2) x`, [role, p])).x;
  eq("authenticated: select/insert/update/delete granted (RLS decides)", await Promise.all(["SELECT", "INSERT", "UPDATE", "DELETE"].map((p) => priv("authenticated", p))), [true, true, true, true]);
  eq("anon has nothing", [await priv("anon", "SELECT"), await priv("anon", "INSERT")], [false, false]);
  eq("service_role has all", [await priv("service_role", "SELECT"), await priv("service_role", "DELETE")], [true, true]);
  eq("row level security is on", (await one(`SELECT relrowsecurity r FROM pg_class WHERE oid = 'public.lesson_monitor_holds'::regclass`)).r, true);
  eq("exactly one policy: the read", await q(`SELECT policyname, cmd FROM pg_policies WHERE tablename = 'lesson_monitor_holds'`),
    [{ policyname: "lesson_monitor_holds_read", cmd: "SELECT" }]);
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  eq("internal helpers closed to signed-in users", [await ex("authenticated", "lesson_monitor__running(uuid,timestamptz)"),
    await ex("authenticated", "lesson_monitor__hold_on_mic_import()")], [false, false]);
  eq("the four RPCs: authenticated yes, anon no", await Promise.all(["lesson_monitor_hold(uuid)", "lesson_monitor_start_now(uuid,boolean)",
    "lesson_monitor_on_hold(uuid)", "lesson_monitor_recording_states(uuid[])"].map(async (f) => [await ex("authenticated", f), await ex("anon", f)])),
    [[true, false], [true, false], [true, false], [true, false]]);
}

// ---------------------------------------------------------------- people, class, consent, the monitor switched on
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), PARENT = U(4);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'family')`, [ADMIN, VICTOR, OTHER, PARENT]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
await q(`INSERT INTO public.teachers (user_id) VALUES ($1)`, [OTHER]);
const MARS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [tVictor])).id;
for (const n of ["A", "B"]) {
  const s = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [n])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, MARS]);
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [s]);
  await callAs(ADMIN, `SELECT public.lesson_monitor_record_child_consent($1, 'granted', 'signed monitor lines')`, [s]);
}
await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [MARS]);
const WORDING = (await one(`SELECT consent_wording_version v FROM public.lesson_monitor_settings`)).v;
await callAs(ADMIN, `SELECT public.lesson_monitor_set_class($1, true, $2, 'paper forms', 28, $3)`, [MARS, WORDING, tVictor]);
await raw(`UPDATE public.lesson_monitor_classes SET starts_on = public.lesson_monitor__today() - 20, ends_on = public.lesson_monitor__today() + 20 WHERE class_id = $1`, [MARS]);

let day = 0;
/** A complete recording of a 90-minute lesson some days ago, taught by Victor (complete = readable by the monitor). */
const recording = async () => {
  day++;
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, public.lesson_monitor__today() - $3::int, '17:30', '19:00', 'Held') RETURNING id`, [MARS, tVictor, day])).id;
  const rid = (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       'complete', 'flac', 6300000, 1500, 15000, 600000, 0.5, $3,
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '4 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes',
       now(), now() + interval '20 days', 'lesson'
     FROM public.sessions s WHERE s.id = $2 RETURNING id`, [MARS, sid, VICTOR]))[0].id;
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec) VALUES ($1, 'room', 16000, 'flac'), ($1, 'teacher', 16000, 'flac')`, [rid]);
  return rid;
};

const HOLD = `SELECT public.lesson_monitor_hold($1) AS j`;
const START = `SELECT public.lesson_monitor_start_now($1, $2) AS j`;
const ON_HOLD = `SELECT public.lesson_monitor_on_hold($1) AS b`;
const STATES = `SELECT recording_id, hold_until IS NOT NULL AS held, running, has_report, report_mic_tracks, mic_tracks, importing, monitor_on
                  FROM public.lesson_monitor_recording_states($1::uuid[])`;
const onHold = async (rid) => (await callAs(ADMIN, ON_HOLD, [rid])).b;     // the VM signs in as an admin
const state = async (uid, rid) => (await rowsAs(uid, STATES, [[rid]]))[0] ?? null;
const BODY = (extra = {}) => ({
  schema: "hec-lesson-monitor/1", lesson: { duration_s: 5400 }, notes: ["Vietnamese is not transcribed."],
  lines: [{ t: 12.5, e: 15.0, text: "Good afternoon, everyone.", u: false, f: false }], unwritten: [], targets: { source: "none", words: [] },
  patterns: {}, flags: [], coverage: {}, settings: {}, ...extra,
});
/** The VM: begin (audio_download), then save the report (report_saved, run report_made). */
const begin = async (rid) => (await callAs(ADMIN, `SELECT public.lesson_monitor_begin($1) j`, [rid])).j;
const saveReport = (rid, body = BODY()) => tryAs(ADMIN, `SELECT public.lesson_monitor_save_report($1,'pilot-0.1',$2::jsonb,5400,7000)`, [rid, JSON.stringify(body)]);
const pending = async () => (await rowsAs(ADMIN, `SELECT recording_id FROM public.lesson_monitor_pending(50)`)).map((r) => r.recording_id);
const run = async (rid) => (await one(`SELECT outcome, reason FROM public.lesson_monitor_runs WHERE recording_id = $1`, [rid])) ?? null;
const audit = async (rid) => (await q(`SELECT action, detail FROM public.lesson_monitor_audit WHERE recording_id = $1 ORDER BY id`, [rid]))
  .map((a) => `${a.action}${a.detail?.reason ? ":" + a.detail.reason : ""}`);

console.log("=== a hold: who may set it, the VM sees it, it lapses ===");
const r1 = await recording();
{
  eq("the recording is waiting for the monitor", (await pending()).includes(r1), true);
  eq("no hold yet", await onHold(r1), false);
  const j = (await callAs(VICTOR, HOLD, [r1])).j;
  eq("Victor (the lesson's teacher) holds it", [j.ok, typeof j.until, j.running], [true, "string", false]);
  eq("the VM sees the hold", await onHold(r1), true);
  eq("the hold says who and why", await one(`SELECT source, set_by FROM public.lesson_monitor_holds WHERE recording_id = $1`, [r1]), { source: "teacher", set_by: VICTOR });
  eq("Victor reads his hold through the table's policy", (await rowsAs(VICTOR, `SELECT recording_id FROM public.lesson_monitor_holds`)).map((r) => r.recording_id), [r1]);
  eq("another teacher reads nothing", (await rowsAs(OTHER, `SELECT recording_id FROM public.lesson_monitor_holds`)).length, 0);
  refused("another teacher cannot hold it", await tryAs(OTHER, HOLD, [r1]), /Only the lesson's teacher or an admin/);
  refused("a parent cannot hold it", await tryAs(PARENT, HOLD, [r1]), /Only the lesson's teacher or an admin/);
  refused("anon cannot call it", await tryAs(null, HOLD, [r1], "anon"), /permission denied/);
  refused("signed out cannot call it", await tryAs(null, HOLD, [r1]), /Sign in first/);
  refused("nobody writes the table directly", await tryAs(VICTOR, `UPDATE public.lesson_monitor_holds SET released_at = now() WHERE recording_id = $1 RETURNING 1`, [r1])
    .then((m) => m ?? "no error"), /no error|permission|policy/);
  eq("…and a direct update changed nothing", await onHold(r1), true);
  eq("another teacher asking the VM's question gets false", (await callAs(OTHER, ON_HOLD, [r1])).b, false);
  eq("the admin may hold it too", (await callAs(ADMIN, HOLD, [r1])).j.ok, true);
  await raw(`UPDATE public.lesson_monitor_holds SET set_at = now() - interval '6 hours 1 minute' WHERE recording_id = $1`, [r1]);
  eq("6 hours after it was set the hold has lapsed", await onHold(r1), false);
  eq("the states say no hold", (await state(VICTOR, r1)).held, false);
  await raw(`UPDATE public.lesson_monitor_holds SET set_at = now() - interval '5 hours 59 minutes' WHERE recording_id = $1`, [r1]);
  eq("just under 6 hours it still holds", await onHold(r1), true);
  eq("holding again renews it", [(await callAs(VICTOR, HOLD, [r1])).j.ok,
    (await one(`SELECT set_at > now() - interval '1 minute' AS fresh FROM public.lesson_monitor_holds WHERE recording_id = $1`, [r1])).fresh], [true, true]);
}

console.log("=== done, transcribe now: no report yet ===");
{
  refused("another teacher cannot start it", await tryAs(OTHER, START, [r1, false]), /Only the lesson's teacher or an admin/);
  refused("a parent cannot start it", await tryAs(PARENT, START, [r1, false]), /Only the lesson's teacher or an admin/);
  refused("anon cannot start it", await tryAs(null, START, [r1, false], "anon"), /permission denied/);
  eq("the hold is still there", await onHold(r1), true);
  eq("Victor: done", (await callAs(VICTOR, START, [r1, false])).j, { ok: true, replaced: false });
  eq("the hold is released", await onHold(r1), false);
  eq("released by Victor", (await one(`SELECT released_by = $2 AS me, released_at IS NOT NULL AS at FROM public.lesson_monitor_holds WHERE recording_id = $1`, [r1, VICTOR])), { me: true, at: true });
  eq("no run is invented for a lesson the monitor never touched", await run(r1), null);
  eq("it is still waiting for the monitor", (await pending()).includes(r1), true);
  eq("pressing it twice is harmless", (await callAs(VICTOR, START, [r1, false])).j, { ok: true, replaced: false });
}

console.log("=== while the monitor works on it ===");
{
  eq("the VM begins it", await begin(r1), { ok: true });
  eq("Victor sees it running", (await state(VICTOR, r1)).running, true);
  eq("start now is refused while it runs", (await callAs(VICTOR, START, [r1, true])).j, { ok: false, reason: "running" });
  eq("a hold may still be set (the mics come later)", (await callAs(VICTOR, HOLD, [r1])).j.running, true);
  eq("the report is saved", await saveReport(r1), null);
  eq("no longer running, report there", [(await state(VICTOR, r1)).running, (await state(VICTOR, r1)).has_report], [false, true]);
  await q(`INSERT INTO public.lesson_monitor_audit (actor, action, class_id, recording_id, at) VALUES ($1, 'audio_download', $2, $3, now() - interval '4 hours 1 minute')`, [ADMIN, MARS, r1]);
  // (an older download than the report: still not running)
  eq("an older download does not count", (await state(VICTOR, r1)).running, false);
}

console.log("=== a report exists: transcribe again with the mics ===");
{
  eq("without the page's confirmation: has_report, nothing changed", (await callAs(VICTOR, START, [r1, false])).j, { ok: false, reason: "has_report" });
  eq("the report is still there", (await state(VICTOR, r1)).has_report, true);
  eq("the hold too", await onHold(r1), true);
  refused("another teacher cannot replace it", await tryAs(OTHER, START, [r1, true]), /Only the lesson's teacher or an admin/);
  refused("a parent cannot", await tryAs(PARENT, START, [r1, true]), /Only the lesson's teacher or an admin/);
  refused("anon cannot", await tryAs(null, START, [r1, true], "anon"), /permission denied/);
  const before = (await audit(r1)).length;
  eq("Victor confirms: replaced", (await callAs(VICTOR, START, [r1, true])).j, { ok: true, replaced: true });
  eq("the report is gone", (await one(`SELECT count(*)::int n FROM public.lesson_monitor_reports WHERE recording_id = $1`, [r1])).n, 0);
  eq("the run is failed / rerun_requested", await run(r1), { outcome: "failed", reason: "rerun_requested" });
  eq("audited as the delete-now path does, plus the run", (await audit(r1)).slice(before), ["report_deleted:rerun_requested", "run_recorded:rerun_requested"]);
  eq("the hold is released", await onHold(r1), false);
  eq("the monitor will take it again", (await pending()).includes(r1), true);
  eq("and begin lets it", await begin(r1), { ok: true });
  eq("a new report is saved", await saveReport(r1, BODY({ mics: { teacher_worn: true, tracks: ["mic1", "mic2"] } })), null);
  eq("the states count the mics the report used", (await state(VICTOR, r1)).report_mic_tracks, 2);
  eq("works twice: replaced again", (await callAs(VICTOR, START, [r1, true])).j, { ok: true, replaced: true });
  eq("…run failed / rerun_requested again", await run(r1), { outcome: "failed", reason: "rerun_requested" });
  eq("…and the admin may do it too, after another report", [await begin(r1), await saveReport(r1), (await callAs(ADMIN, START, [r1, true])).j],
    [{ ok: true }, null, { ok: true, replaced: true }]);
}

console.log("=== voice groups go with the report ===");
{
  const r = await recording();
  await begin(r); await saveReport(r);
  const rep = (await one(`SELECT id FROM public.lesson_monitor_reports WHERE recording_id = $1`, [r])).id;
  await raw(`INSERT INTO public.lesson_monitor_voice_groups (report_id, group_key, recording_id, class_id, session_date, seconds, line_count)
     VALUES ($1, 'G1', $2, $3, CURRENT_DATE, 12, 3)`, [rep, r, MARS]);
  eq("replacing the report takes its voice groups with it", [(await callAs(VICTOR, START, [r, true])).j.ok,
    (await one(`SELECT count(*)::int n FROM public.lesson_monitor_voice_groups WHERE report_id = $1`, [rep])).n], [true, 0]);
}

console.log("=== refusals: no audio, class off, refused run, failed run ===");
{
  const r = await recording();
  await begin(r); await saveReport(r);
  await callAs(VICTOR, HOLD, [r]);
  await raw(`UPDATE public.lesson_monitor_classes SET enabled = false WHERE class_id = $1`, [MARS]);
  eq("class switched off: refused, report kept", [(await callAs(VICTOR, START, [r, true])).j,
    (await state(VICTOR, r)).has_report], [{ ok: false, reason: "class_off" }, true]);
  eq("the states say the monitor is off for it", (await state(VICTOR, r)).monitor_on, false);
  await raw(`UPDATE public.lesson_monitor_classes SET enabled = true WHERE class_id = $1`, [MARS]);
  await raw(`UPDATE public.class_recordings SET audio_deleted_at = now() WHERE id = $1`, [r]);
  eq("audio deleted: start now refused, report kept", [(await callAs(VICTOR, START, [r, true])).j,
    (await state(VICTOR, r)).has_report], [{ ok: false, reason: "audio_gone" }, true]);
  eq("audio deleted: no hold either", (await callAs(VICTOR, HOLD, [r])).j, { ok: false, reason: "audio_gone" });
  const r2 = await recording();
  await raw(`UPDATE public.class_recordings SET deletion_requested_at = now() WHERE id = $1`, [r2]);
  eq("deletion requested: refused", (await callAs(VICTOR, START, [r2, false])).j, { ok: false, reason: "audio_gone" });

  const r3 = await recording();
  await callAs(ADMIN, `SELECT public.lesson_monitor_record_run($1, 'refused', 'consent_missing')`, [r3]);
  await callAs(VICTOR, HOLD, [r3]);
  eq("a refused run stays refused (the hold is let go)", [(await callAs(VICTOR, START, [r3, false])).j, await run(r3), await onHold(r3)],
    [{ ok: false, reason: "refused" }, { outcome: "refused", reason: "consent_missing" }, false]);

  const r4 = await recording();
  await begin(r4);
  await callAs(ADMIN, `SELECT public.lesson_monitor_record_run($1, 'failed', 'oom')`, [r4]);
  eq("a failed run is not running", (await state(VICTOR, r4)).running, false);
  eq("start now on a failed run asks the VM to try again now", [(await callAs(VICTOR, START, [r4, false])).j, await run(r4)],
    [{ ok: true, replaced: false }, { outcome: "failed", reason: "rerun_requested" }]);

  const r5 = await recording();
  await begin(r5);
  await raw(`UPDATE public.lesson_monitor_audit SET at = now() - interval '4 hours 1 minute' WHERE recording_id = $1 AND action = 'audio_download'`, [r5]);
  eq("a run begun over 4 hours ago and never finished (VM restarted) no longer counts as running", [(await state(VICTOR, r5)).running,
    (await callAs(VICTOR, START, [r5, false])).j.ok], [false, true]);
}

console.log("=== the states answer only for the caller's own lessons ===");
{
  eq("Victor sees his lesson", (await state(VICTOR, r1))?.recording_id, r1);
  eq("…with the monitor on for it", (await state(VICTOR, r1)).monitor_on, true);
  eq("the admin sees it", (await state(ADMIN, r1))?.recording_id, r1);
  eq("another teacher sees nothing", await state(OTHER, r1), null);
  eq("a parent sees nothing", await state(PARENT, r1), null);
  refused("anon cannot ask", await tryAs(null, STATES, [[r1]], "anon"), /permission denied/);
  eq("signed out: nothing", (await rowsAs(null, STATES, [[r1]])).length, 0);
}

console.log("=== a mic import holds the lesson; the audio is kept while held ===");
{
  const r = await recording();
  eq("no hold", await onHold(r), false);
  const src = JSON.stringify({ kind: "lark", transmitter: 1, files: [{ name: "TX1_0001.WAV", bytes: 1000 }] });
  const b = await tryAs(VICTOR, `SELECT public.recorder_lark_begin($1, 1, $2, $3::jsonb)`, [r, 90 * 60000, src]);
  eq("Victor starts importing transmitter 1", b, null);
  eq("the import holds the lesson", await onHold(r), true);
  eq("source import, set by Victor", await one(`SELECT source, set_by FROM public.lesson_monitor_holds WHERE recording_id = $1`, [r]), { source: "import", set_by: VICTOR });
  eq("the states show the import running", (await state(VICTOR, r)).importing, true);
  await raw(`UPDATE public.class_recording_tracks SET import_state = 'complete' WHERE recording_id = $1 AND track = 'mic1'`, [r]);
  eq("a complete mic track is counted", (await state(VICTOR, r)).mic_tracks, 1);
  eq("done releases it", [(await callAs(VICTOR, START, [r, false])).j.ok, await onHold(r)], [true, false]);
  await q(`UPDATE public.class_recording_tracks SET import_state = 'importing' WHERE recording_id = $1 AND track = 'mic1'`, [r]);
  eq("an import starting again (state back to importing) holds it again", await onHold(r), true);
  await raw(`UPDATE public.class_recording_tracks SET import_state = 'complete' WHERE recording_id = $1 AND track = 'mic1'`, [r]);

  // The deletion rule: a report 4 hours old with a report_made run is deletable, unless a hold is open.
  await begin(r); await saveReport(r);
  await raw(`UPDATE public.lesson_monitor_reports SET made_at = now() - interval '4 hours' WHERE recording_id = $1`, [r]);
  const deletable = async () => (await one(`SELECT public.recorder_transcribed_audio_deletable($1) d`, [r])).d;
  eq("held: the audio is not deletable", await deletable(), false);
  await callAs(VICTOR, START, [r, false]);   // has_report: nothing changes ...
  eq("…start now without the confirmation keeps the hold", await onHold(r), true);
  await raw(`UPDATE public.lesson_monitor_holds SET released_at = now(), released_by = $2 WHERE recording_id = $1`, [r, VICTOR]);
  eq("released: deletable again", await deletable(), true);
  await raw(`UPDATE public.lesson_monitor_holds SET released_at = NULL, released_by = NULL, set_at = now() - interval '7 hours' WHERE recording_id = $1`, [r]);
  eq("a lapsed hold does not keep it", await deletable(), true);
  eq("the deletion rule is callable as a signed-in teacher (triggers call it as the caller)",
    await tryAs(VICTOR, `SELECT public.recorder_transcribed_audio_deletable($1)`, [r]), null);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
