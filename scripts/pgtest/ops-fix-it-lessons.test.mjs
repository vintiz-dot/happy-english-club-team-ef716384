// Admin > Fix it, the lessons part's two server functions: supabase/migrations/20261208140000_ops_fix_it_lessons.sql.
//
// Runs the REAL recorder + lesson monitor chain (the same as lesson-monitor-hold.test.mjs) in an in-process Postgres,
// then this migration, and holds:
//   - it refuses to install without the hold (20261130190000), installs twice; admin-only; anon has nothing;
//   - ops_consent_gaps names exactly the children lesson_monitor__children_without_consent counts (enrolled that day
//     or Present/Late that day), with why (missing / old_wording / withdrawn), and nobody with current consent;
//   - ops_retry_refused puts a refused lesson back ONLY when its cause is gone (Venus, 7 Dec 2026: consent; also
//     another teacher / no teacher), writes the run start_now writes (failed / rerun_requested), audits it with
//     source fix_it, ends the hold, and refuses everything else (not refused, audio deleted, a report, class off,
//     room track incomplete) without changing anything.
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
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "ops_fix_it_lessons"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: ops-fix-it-lessons.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
const HOLD_AT = CHAIN.length - 2;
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
  const d = await build([HOLD_AT]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused("refuses to install without the hold (20261130190000)", msg, /Refusing to install/);
  eq("and leaves nothing behind", (await d.query(`SELECT to_regprocedure('public.ops_retry_refused(uuid)') t`)).rows[0].t, null);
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
  eq("both functions: authenticated yes, anon no", await Promise.all(["ops_consent_gaps(uuid)", "ops_retry_refused(uuid)"]
    .map(async (f) => [await ex("authenticated", f), await ex("anon", f)])), [[true, false], [true, false]]);
}

// ---------------------------------------------------------------- people, class, consent, the monitor switched on
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), PARENT = U(4);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'family')`, [ADMIN, VICTOR, OTHER, PARENT]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [tVictor])).id;
const kid = {};
for (const n of ["Ann", "Bo"]) {
  kid[n] = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [n])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [kid[n], VENUS]);
  await callAs(ADMIN, `SELECT public.recorder_record_child_consent($1, 'granted', 'ZALO')`, [kid[n]]);
  await callAs(ADMIN, `SELECT public.lesson_monitor_record_child_consent($1, 'granted', 'signed monitor lines')`, [kid[n]]);
}
await callAs(ADMIN, `SELECT public.recorder_set_class_recording($1, true, 'v1-2026-11', 'ZALO')`, [VENUS]);
const WORDING = (await one(`SELECT consent_wording_version v FROM public.lesson_monitor_settings`)).v;
await callAs(ADMIN, `SELECT public.lesson_monitor_set_class($1, true, $2, 'paper forms', 28, $3)`, [VENUS, WORDING, tVictor]);
await raw(`UPDATE public.lesson_monitor_classes SET starts_on = public.lesson_monitor__today() - 20, ends_on = public.lesson_monitor__today() + 20 WHERE class_id = $1`, [VENUS]);

let day = 0;
/** A complete recording of a 90-minute Venus lesson some days ago (taught by `teacher`, Victor by default). */
const recording = async (teacher = tVictor) => {
  day++;
  const sid = (await one(`INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
     VALUES ($1, $2, public.lesson_monitor__today() - $3::int, '17:30', '19:00', 'Held') RETURNING id`, [VENUS, teacher, day])).id;
  const rid = (await raw(
    `INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, ended_at, completed_at, delete_after, purpose)
     SELECT $1, s.id, s.id, s.date, (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh',
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '5 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '10 minutes',
       'complete', 'flac', 6300000, 1500, 15000, 600000, 0.5, $3,
       (s.date + s.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' - interval '4 minutes', (s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh' + interval '5 minutes',
       now(), now() + interval '20 days', 'lesson'
     FROM public.sessions s WHERE s.id = $2 RETURNING id`, [VENUS, sid, VICTOR]))[0].id;
  await raw(`INSERT INTO public.class_recording_tracks (recording_id, track, sample_rate, codec) VALUES ($1, 'room', 16000, 'flac'), ($1, 'teacher', 16000, 'flac')`, [rid]);
  return { rid, sid };
};
const refuse = (rid, why) => callAs(ADMIN, `SELECT public.lesson_monitor_record_run($1, 'refused', $2)`, [rid, why]);
const run = async (rid) => (await one(`SELECT outcome, reason FROM public.lesson_monitor_runs WHERE recording_id = $1`, [rid])) ?? null;
const RETRY = `SELECT public.ops_retry_refused($1) AS j`;
const GAPS = `SELECT full_name, state FROM public.ops_consent_gaps($1) ORDER BY full_name`;

console.log("=== who may call ===");
{
  const { rid } = await recording();
  refused("a teacher cannot list consent gaps", await tryAs(VICTOR, GAPS, [rid]), /Only an admin/);
  refused("a parent cannot", await tryAs(PARENT, GAPS, [rid]), /Only an admin/);
  refused("anon cannot", await tryAs(null, GAPS, [rid], "anon"), /permission denied/);
  refused("a teacher cannot retry a refused lesson", await tryAs(VICTOR, RETRY, [rid]), /Only an admin/);
  refused("signed out cannot", await tryAs(null, RETRY, [rid]), /Only an admin/);
  refused("an unknown recording", await tryAs(ADMIN, RETRY, ["99999999-0000-4000-8000-000000000000"]), /No such recording/);
  eq("a lesson that is not refused: not_refused, nothing written", [(await callAs(ADMIN, RETRY, [rid])).j, await run(rid)], [{ ok: false, reason: "not_refused" }, null]);
}

console.log("=== Venus, 7 Dec: a new child without consent ===");
{
  const { rid, sid } = await recording();
  const spider = (await one(`INSERT INTO public.students (full_name) VALUES ('Spider baby') RETURNING id`)).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, public.lesson_monitor__today() - 30)`, [spider, VENUS]);
  const guest = (await one(`INSERT INTO public.students (full_name) VALUES ('Guest') RETURNING id`)).id;
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1, $2, 'Present')`, [sid, guest]);
  const absentGuest = (await one(`INSERT INTO public.students (full_name) VALUES ('Absent guest') RETURNING id`)).id;
  await q(`INSERT INTO public.attendance (session_id, student_id, status) VALUES ($1, $2, 'Absent')`, [sid, absentGuest]);
  const counted = (await one(`SELECT public.lesson_monitor__children_without_consent(class_id, session_date) n FROM public.class_recordings WHERE id = $1`, [rid])).n;
  const gaps = await rowsAs(ADMIN, GAPS, [rid]);
  eq("the gaps are the new child and the present guest, not the absent one or children with consent", gaps,
    [{ full_name: "Guest", state: "missing" }, { full_name: "Spider baby", state: "missing" }]);
  eq("as many as the monitor counts", gaps.length, counted);

  await refuse(rid, "consent_missing");
  await callAs(VICTOR, `SELECT public.lesson_monitor_hold($1)`, [rid]);
  eq("retry while a child still has none: refused with the count, still refused", [(await callAs(ADMIN, RETRY, [rid])).j, await run(rid)],
    [{ ok: false, reason: "consent_missing", missing: 2 }, { outcome: "refused", reason: "consent_missing" }]);
  await callAs(ADMIN, `SELECT public.lesson_monitor_record_child_consent($1, 'granted', 'Zalo, 8 Dec')`, [spider]);
  eq("one of two recorded: still one missing", (await callAs(ADMIN, RETRY, [rid])).j, { ok: false, reason: "consent_missing", missing: 1 });
  await callAs(ADMIN, `SELECT public.lesson_monitor_record_child_consent($1, 'granted', 'Zalo, 8 Dec')`, [guest]);
  eq("no gaps left", await rowsAs(ADMIN, GAPS, [rid]), []);
  eq("retry now: ok, back in the queue as start_now writes it", [(await callAs(ADMIN, RETRY, [rid])).j, await run(rid)],
    [{ ok: true, was: "consent_missing" }, { outcome: "failed", reason: "rerun_requested" }]);
  const a = await one(`SELECT actor, action, detail FROM public.lesson_monitor_audit WHERE recording_id = $1 AND detail ->> 'source' = 'fix_it'`, [rid]);
  eq("audited: who, run_recorded, was consent_missing", [a?.actor, a?.action, a?.detail?.was], [ADMIN, "run_recorded", "consent_missing"]);
  eq("the hold is let go", (await one(`SELECT count(*)::int n FROM public.lesson_monitor_holds WHERE recording_id = $1 AND released_at IS NULL`, [rid])).n, 0);
  eq("a second press: not refused any more", (await callAs(ADMIN, RETRY, [rid])).j, { ok: false, reason: "not_refused" });
  ok("the lesson is pending for the monitor again", (await one(`SELECT count(*)::int n FROM public.lesson_monitor_runs WHERE recording_id = $1 AND outcome = 'failed' AND reason = 'rerun_requested'`, [rid])).n === 1);
}

console.log("=== why the gaps are listed ===");
{
  const { rid } = await recording();
  const old = (await one(`INSERT INTO public.students (full_name) VALUES ('Old form') RETURNING id`)).id;
  const gone = (await one(`INSERT INTO public.students (full_name) VALUES ('Withdrawn') RETURNING id`)).id;
  for (const s of [old, gone]) await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, '2026-01-01')`, [s, VENUS]);
  await raw(`INSERT INTO public.lesson_monitor_child_consents (student_id, status, wording_version, note, recorded_by, recorded_at)
    VALUES ($1, 'granted', 'v0-older', 'old form', $3, now()), ($2, 'withdrawn', $4, 'parents said no', $3, now())`, [old, gone, ADMIN, WORDING]);
  eq("older wording and withdrawn are named as such", await rowsAs(ADMIN, GAPS, [rid]),
    [{ full_name: "Old form", state: "old_wording" }, { full_name: "Withdrawn", state: "withdrawn" }]);
  await raw(`DELETE FROM public.enrollments WHERE student_id = ANY($1::uuid[])`, [[old, gone]]);
}

console.log("=== other refusals ===");
{
  const t = await recording(tOther);
  await refuse(t.rid, "other_teacher");
  eq("another teacher still on the Schedule: still refused, unchanged", [(await callAs(ADMIN, RETRY, [t.rid])).j, await run(t.rid)],
    [{ ok: false, reason: "still_refused" }, { outcome: "refused", reason: "other_teacher" }]);
  await q(`UPDATE public.sessions SET teacher_id = $1 WHERE id = $2`, [tVictor, t.sid]);
  eq("the Schedule corrected: ok", [(await callAs(ADMIN, RETRY, [t.rid])).j, await run(t.rid)],
    [{ ok: true, was: "other_teacher" }, { outcome: "failed", reason: "rerun_requested" }]);

  const r = await recording();
  await refuse(r.rid, "room_track_incomplete");
  eq("room track incomplete: cannot retry, unchanged", [(await callAs(ADMIN, RETRY, [r.rid])).j, await run(r.rid)],
    [{ ok: false, reason: "cannot_retry" }, { outcome: "refused", reason: "room_track_incomplete" }]);

  const g = await recording();
  await refuse(g.rid, "consent_missing");
  await raw(`UPDATE public.class_recordings SET audio_deleted_at = now(), status = 'deleted' WHERE id = $1`, [g.rid]);
  eq("audio deleted: audio_gone, unchanged", [(await callAs(ADMIN, RETRY, [g.rid])).j, await run(g.rid)],
    [{ ok: false, reason: "audio_gone" }, { outcome: "refused", reason: "consent_missing" }]);

  const off = await recording();
  await refuse(off.rid, "consent_missing");
  await raw(`UPDATE public.lesson_monitor_classes SET starts_on = public.lesson_monitor__today() + 1, ends_on = public.lesson_monitor__today() + 20 WHERE class_id = $1`, [VENUS]);
  eq("the pilot did not cover that day: class_off, unchanged", [(await callAs(ADMIN, RETRY, [off.rid])).j, await run(off.rid)],
    [{ ok: false, reason: "class_off" }, { outcome: "refused", reason: "consent_missing" }]);
  await raw(`UPDATE public.lesson_monitor_classes SET starts_on = public.lesson_monitor__today() - 20 WHERE class_id = $1`, [VENUS]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
