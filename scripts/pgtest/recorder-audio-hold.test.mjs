// An admin keeps one lesson's audio past the early deletion: supabase/migrations/20261211150000_recorder_audio_hold.sql
// (owner, 11 Dec 2026, the outside review: a hand-checked test set needs lessons whose audio still exists).
//
// Runs the REAL recorder + lesson monitor chain in an in-process Postgres, then this migration, and holds:
//   - install refuses when the early rule has lost its marker, leaves nothing behind, installs twice; the rule and
//     the retention list stay SECURITY INVOKER; grants, RLS, one read policy;
//   - by itself it changes nothing: a lesson with no hold is due exactly as before;
//   - a hold: only an admin sets it (a teacher, a parent, anon and signed-out cannot), with a reason; it is cut to
//     the recording's delete_after; refused for deleted audio, after a deletion request, for a past date;
//   - while held the early rule says no, the retention list leaves the lesson out and the job cannot mark it deleted;
//   - at delete_after the lesson is due whatever the hold says; a deletion request deletes a held lesson;
//   - holding again replaces the open hold and keeps the old row; release ends it at once; a lapsed hold keeps nothing;
//   - 20261211150100 (the two lessons of 3 Dec 2026, the owner's decision): holds exactly those two until their own
//     last day, adds nothing on a database without them, nothing the second time, never brings back an ended hold,
//     and leaves a lesson alone whose audio is gone or whose deletion was asked for;
//   - 20261211150200 (three more lessons, the owner's second decision): the same rule, exactly those three.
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
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "20261211150000_recorder_audio_hold"].map(find);
const THREE_DEC = find("hold_3dec_lesson_audio"), THREE_MORE = find("hold_three_more_lessons_audio");
if (CHAIN.some((f) => !f) || !THREE_DEC || !THREE_MORE) { console.log(`usage: recorder-audio-hold.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
  const d = await build();
  // The early rule without its marker (as if a later migration rewrote it): refuse, install nothing.
  await d.exec(`CREATE OR REPLACE FUNCTION public.recorder_transcribed_audio_deletable(p_recording uuid, p_now timestamptz DEFAULT now())
    RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$`);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; await d.exec("ROLLBACK").catch(() => {}); }
  refused("refuses to install when the early rule has no marker", msg, /Refusing to install: recorder_transcribed_audio_deletable has the marker/);
  eq("and leaves nothing behind", (await d.query(`SELECT to_regclass('public.recorder_audio_holds') t`)).rows[0].t, null);
}
const db = await build();
const BEFORE = (await db.query(`SELECT pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure) d`)).rows[0].d;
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


console.log("=== the rule, grants, policy ===");
{
  const AFTER = (await one(`SELECT pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure) d`)).d;
  const LINE = "\n      AND NOT public.recorder__audio_held(r.id, p_now)";
  eq("the early rule is the installed one plus exactly one line", AFTER.replace(LINE, ""), BEFORE);
  eq("that line is there once", AFTER.split("recorder__audio_held").length - 1, 1);
  eq("the rule and the retention list stay SECURITY INVOKER", (await q(`SELECT prosecdef FROM pg_proc WHERE oid IN
    ('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure, 'public.recorder_retention_due(timestamptz)'::regprocedure)`)).map((r) => r.prosecdef), [false, false]);
  const priv = async (role, p) => (await one(`SELECT has_table_privilege($1, 'public.recorder_audio_holds', $2) x`, [role, p])).x;
  eq("anon has nothing on the table", [await priv("anon", "SELECT"), await priv("anon", "INSERT")], [false, false]);
  eq("service_role has all", [await priv("service_role", "SELECT"), await priv("service_role", "DELETE")], [true, true]);
  eq("row level security is on", (await one(`SELECT relrowsecurity r FROM pg_class WHERE oid = 'public.recorder_audio_holds'::regclass`)).r, true);
  eq("exactly one policy: the admin's read", await q(`SELECT policyname, cmd FROM pg_policies WHERE tablename = 'recorder_audio_holds'`),
    [{ policyname: "recorder_audio_holds_admin_read", cmd: "SELECT" }]);
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  eq("hold / release: authenticated yes, anon no", await Promise.all(["recorder_hold_audio(uuid,timestamptz,text)", "recorder_release_audio_hold(uuid)"]
    .map(async (f) => [await ex("authenticated", f), await ex("anon", f)])), [[true, false], [true, false]]);
  eq("the yes/no helper: authenticated and service_role (the rule asks it as its caller), not anon",
    [await ex("authenticated", "recorder__audio_held(uuid,timestamptz)"), await ex("service_role", "recorder__audio_held(uuid,timestamptz)"),
     await ex("anon", "recorder__audio_held(uuid,timestamptz)")], [true, true, false]);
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

const BODY = (extra = {}) => ({
  schema: "hec-lesson-monitor/1", lesson: { duration_s: 5400 }, notes: ["Vietnamese is not transcribed."],
  lines: [{ t: 12.5, e: 15.0, text: "Good afternoon, everyone.", u: false, f: false }], unwritten: [], targets: { source: "none", words: [] },
  patterns: {}, flags: [], coverage: {}, settings: {}, ...extra,
});
/** The VM: begin (audio_download), then save the report (report_saved, run report_made). */
const begin = async (rid) => (await callAs(ADMIN, `SELECT public.lesson_monitor_begin($1) j`, [rid])).j;
const saveReport = (rid, body = BODY()) => tryAs(ADMIN, `SELECT public.lesson_monitor_save_report($1,'pilot-0.1',$2::jsonb,5400,7000)`, [rid, JSON.stringify(body)]);

const KEEP = `SELECT public.recorder_hold_audio($1, $2::timestamptz, $3) AS j`;
const FREE = `SELECT public.recorder_release_audio_hold($1) AS j`;
const deletable = async (rid, at = "now()") => (await one(`SELECT public.recorder_transcribed_audio_deletable($1, ${at}) d`, [rid])).d;
const due = async (rid, at = "now()") => (await as(null, () => db.query(`SELECT 1 FROM public.recorder_retention_due(${at}) WHERE recording_id = $1`, [rid]), "service_role")).rows.length;
const mark = async (rid) => { try { return (await as(null, () => db.query(`SELECT public.recorder_mark_audio_deleted($1) AS d`, [rid]), "service_role")).rows[0].d; } catch (e) { return `refused: ${e.message}`; } };
const holds = (rid) => q(`SELECT reason, set_by, released_at IS NOT NULL AS released, released_by FROM public.recorder_audio_holds WHERE recording_id = $1 ORDER BY id`, [rid]);
const iso = async (expr) => (await one(`SELECT (${expr})::text AS t`)).t;
/** A lesson whose report was made `age` ago: the early rule takes it after 3 hours (no voice group waits here). */
const transcribed = async (age) => {
  const r = await recording();
  await begin(r);
  const saved = await saveReport(r);
  if (saved !== null) throw new Error(`could not save a report: ${saved}`);
  await raw(`UPDATE public.lesson_monitor_reports SET made_at = now() - $2::interval WHERE recording_id = $1`, [r, age]);
  return r;
};

console.log("=== by itself: nothing changes ===");
const r1 = await transcribed("4 hours");
{
  eq("a report 4 hours old: deletable, as before", await deletable(r1), true);
  eq("and listed for retention", await due(r1), 1);
  eq("a report 2 hours old: not yet, as before", await deletable(await transcribed("2 hours")), false);
  eq("no hold rows exist", (await one(`SELECT count(*)::int n FROM public.recorder_audio_holds`)).n, 0);
}

console.log("=== who may keep a lesson's audio ===");
{
  const until = await iso(`now() + interval '5 days'`);
  refused("the lesson's own teacher cannot", await tryAs(VICTOR, KEEP, [r1, until, "test set"]), /Only an admin/);
  refused("a parent cannot", await tryAs(PARENT, KEEP, [r1, until, "test set"]), /Only an admin/);
  refused("anon cannot call it", await tryAs(null, KEEP, [r1, until, "test set"], "anon"), /permission denied/);
  refused("signed out cannot", await tryAs(null, KEEP, [r1, until, "test set"]), /Sign in first/);
  refused("an admin must say why", await tryAs(ADMIN, KEEP, [r1, until, "  "]), /Say why/);
  refused("a date in the past is refused", await tryAs(ADMIN, KEEP, [r1, await iso(`now() - interval '1 minute'`), "test set"]), /must end in the future/);
  refused("an unknown recording is refused", await tryAs(ADMIN, KEEP, [U(9), until, "test set"]), /No such recording/);
  refused("nobody inserts a row directly", await tryAs(ADMIN, `INSERT INTO public.recorder_audio_holds (recording_id, hold_until, reason) VALUES ($1, now() + interval '1 day', 'direct')`, [r1]), /row-level security|permission denied/);
  eq("none of that changed anything", [await deletable(r1), (await holds(r1)).length], [true, 0]);
}

console.log("=== held: the early rule waits ===");
{
  const until = await iso(`now() + interval '5 days'`);
  const j = (await callAs(ADMIN, KEEP, [r1, until, "  test set, owner's decision 11 Dec  "])).j;
  eq("the admin holds it", [j.ok, j.capped, new Date(j.until).getTime() === new Date(until).getTime()], [true, false, true]);
  eq("the row says who and why (trimmed)", await holds(r1), [{ reason: "test set, owner's decision 11 Dec", set_by: ADMIN, released: false, released_by: null }]);
  eq("the early rule says no", await deletable(r1), false);
  eq("the retention list leaves it out", await due(r1), 0);
  eq("asked as a signed-in teacher (the update trigger asks as the caller) it answers too", await tryAs(VICTOR, `SELECT public.recorder_transcribed_audio_deletable($1)`, [r1]), null);
  const m = await mark(r1);
  ok("the job cannot mark the audio deleted", m === false || /^refused/.test(String(m)), String(m));
  eq("the recording still has its audio", (await one(`SELECT status, audio_deleted_at FROM public.class_recordings WHERE id = $1`, [r1])), { status: "complete", audio_deleted_at: null });
  eq("the admin reads the hold through the policy", (await rowsAs(ADMIN, `SELECT recording_id FROM public.recorder_audio_holds`)).map((r) => r.recording_id), [r1]);
  eq("a teacher reads nothing", (await rowsAs(VICTOR, `SELECT recording_id FROM public.recorder_audio_holds`)).length, 0);
  refused("a teacher cannot end it", await tryAs(VICTOR, FREE, [r1]), /Only an admin/);
  refused("nobody changes a row directly", await tryAs(ADMIN, `UPDATE public.recorder_audio_holds SET released_at = now() WHERE recording_id = $1 RETURNING 1`, [r1]).then((m2) => m2 ?? "no error"), /no error|row-level security|permission denied/);
  eq("…and a direct update changed nothing", await deletable(r1), false);
  eq("another lesson is not held by it", await deletable(await transcribed("4 hours")), true);
  eq("the moment the hold ends the early rule applies again", await deletable(r1, `now() + interval '5 days 1 minute'`), true);
  eq("just before it does not", await deletable(r1, `now() + interval '4 days 23 hours'`), false);
}

console.log("=== never past the recording's own last day ===");
{
  const last = (await one(`SELECT delete_after::text t FROM public.class_recordings WHERE id = $1`, [r1])).t;
  const j = (await callAs(ADMIN, KEEP, [r1, await iso(`now() + interval '90 days'`), "asked for 90 days"])).j;
  eq("a later date is cut to delete_after, and the answer says so", [j.capped, new Date(j.until).getTime() === new Date(last).getTime()], [true, true]);
  eq("holding again replaced the open hold and kept the old row", await holds(r1), [
    { reason: "test set, owner's decision 11 Dec", set_by: ADMIN, released: true, released_by: ADMIN },
    { reason: "asked for 90 days", set_by: ADMIN, released: false, released_by: null }]);
  eq("one open hold per recording", (await one(`SELECT count(*)::int n FROM public.recorder_audio_holds WHERE recording_id = $1 AND released_at IS NULL`, [r1])).n, 1);
  eq("held until then", [await deletable(r1), await due(r1)], [false, 0]);
  eq("at delete_after the lesson is due whatever the hold says", await due(r1, `'${last}'::timestamptz + interval '1 second'`), 1);
  eq("delete_after itself was not moved", (await one(`SELECT delete_after::text t FROM public.class_recordings WHERE id = $1`, [r1])).t, last);
}

console.log("=== release, lapse ===");
{
  eq("the admin ends the hold", (await callAs(ADMIN, FREE, [r1])).j, { ok: true, released: true });
  eq("deletable again at once", [await deletable(r1), await due(r1)], [true, 1]);
  eq("ending it twice is harmless", (await callAs(ADMIN, FREE, [r1])).j, { ok: true, released: false });
  eq("both rows are kept as the record", (await holds(r1)).map((h) => h.released), [true, true]);
  const r = await transcribed("4 hours");
  await callAs(ADMIN, KEEP, [r, await iso(`now() + interval '2 days'`), "short hold"]);
  await raw(`UPDATE public.recorder_audio_holds SET set_at = now() - interval '3 days', hold_until = now() - interval '1 minute' WHERE recording_id = $1`, [r]);
  eq("a hold that has ended keeps nothing", [await deletable(r), await due(r)], [true, 1]);
  eq("the job marks a lesson without a hold deleted", await mark(r), true);
  refused("deleted audio cannot be held", await tryAs(ADMIN, KEEP, [r, await iso(`now() + interval '2 days'`), "too late"]), /already deleted/);
}

console.log("=== a deletion request wins ===");
{
  const r = await transcribed("1 hour");
  await callAs(ADMIN, KEEP, [r, await iso(`now() + interval '10 days'`), "test set"]);
  eq("held, and not due", [await deletable(r), await due(r)], [false, 0]);
  eq("an admin asks for its deletion", await tryAs(ADMIN, `SELECT public.recorder_request_deletion($1, 'a parent asked')`, [r]), null);
  eq("it is due now, hold or not", await due(r), 1);
  refused("and it cannot be held again", await tryAs(ADMIN, KEEP, [r, await iso(`now() + interval '10 days'`), "again"]), /deletion was requested/);
}

console.log("=== 20261211150100: the two lessons of 3 Dec 2026 ===");
{
  const FILE = readFileSync(THREE_DEC, "utf8");
  const VENUS = "c4b1bbee-e8e4-4941-8a57-f4c94d3774d5", JUPITER = "351e3eab-6438-4966-bcf6-d1f1ca3c8f39";
  eq("the file names exactly those two recordings", (FILE.match(/'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'/g) ?? []).sort(), [`'${JUPITER}'`, `'${VENUS}'`].sort());
  const before = (await one(`SELECT count(*)::int n FROM public.recorder_audio_holds`)).n;
  let msg = null;
  try { await db.exec(FILE); } catch (e) { msg = e.message; }
  eq("on a database without those lessons it installs and adds nothing", [msg, (await one(`SELECT count(*)::int n FROM public.recorder_audio_holds`)).n], [null, before]);
  // The same file, aimed at two of this database's lessons.
  const a = await transcribed("8 days"), b = await transcribed("8 days"), other = await transcribed("8 days");
  const aimed = (x, y) => FILE.replaceAll(VENUS, x).replaceAll(JUPITER, y);
  eq("8 days after their reports both are due", [await due(a), await due(b)], [1, 1]);
  await db.exec(aimed(a, b));
  const rows = await q(`SELECT h.recording_id, h.set_by, h.hold_until = r.delete_after AS to_last_day, h.reason
                          FROM public.recorder_audio_holds h JOIN public.class_recordings r ON r.id = h.recording_id
                         WHERE h.recording_id = ANY($1::uuid[]) ORDER BY h.id`, [[a, b, other]]);
  eq("one hold each, to the recording's own last day, set by nobody (a migration)", rows.map((r) => [r.recording_id, r.set_by, r.to_last_day]).sort(),
    [[a, null, true], [b, null, true]].sort());
  ok("the reason names the owner's decision", rows.every((r) => /owner's decision of 11 Dec 2026/.test(r.reason)), rows[0]?.reason);
  eq("neither is due any more, the third lesson still is", [await due(a), await due(b), await due(other)], [0, 0, 1]);
  eq("delete_after was not moved, and they are due then", [await due(a, `(SELECT delete_after + interval '1 second' FROM public.class_recordings WHERE id = '${a}')`)], [1]);
  await db.exec(aimed(a, b));
  eq("a second run adds nothing", (await one(`SELECT count(*)::int n FROM public.recorder_audio_holds WHERE recording_id = ANY($1::uuid[])`, [[a, b]])).n, 2);
  await callAs(ADMIN, FREE, [a]);
  await db.exec(aimed(a, b));
  eq("a hold the admin ended is not brought back", [await due(a), (await holds(a)).length], [1, 1]);
  const gone = await transcribed("8 days"), asked = await transcribed("8 days");
  eq("(a lesson's audio is deleted)", await mark(gone), true);
  await callAs(ADMIN, `SELECT public.recorder_request_deletion($1, 'a parent asked')`, [asked]);
  await db.exec(aimed(gone, asked));
  eq("deleted audio and a requested deletion are left alone", [(await holds(gone)).length, (await holds(asked)).length], [0, 0]);
}

console.log("=== 20261211150200: three more lessons (5, 7 and 8 Dec 2026) ===");
{
  const FILE = readFileSync(THREE_MORE, "utf8");
  const IDS = ["5623947a-a3a0-477f-aad7-e5971a38056f", "a55969b6-7f80-4a24-84c8-b144cfb376be", "b49315bf-6d8f-45ff-8a2d-8e2a898f4e2b"];
  eq("the file names exactly those three recordings", (FILE.match(/'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'/g) ?? []).sort(), IDS.map((x) => `'${x}'`).sort());
  eq("apart from the recordings and the dates in its comments it is the 3 Dec file's block",
    FILE.slice(FILE.indexOf("AND r.audio_deleted_at")), readFileSync(THREE_DEC, "utf8").slice(readFileSync(THREE_DEC, "utf8").indexOf("AND r.audio_deleted_at")));
  const before = (await one(`SELECT count(*)::int n FROM public.recorder_audio_holds`)).n;
  let msg = null;
  try { await db.exec(FILE); } catch (e) { msg = e.message; }
  eq("on a database without those lessons it installs and adds nothing", [msg, (await one(`SELECT count(*)::int n FROM public.recorder_audio_holds`)).n], [null, before]);
  const mine = [await transcribed("8 days"), await transcribed("8 days"), await transcribed("8 days")];
  const aimed = IDS.reduce((text, id, i) => text.replaceAll(id, mine[i]), FILE);
  eq("8 days after their reports all three are due", await Promise.all(mine.map((r) => due(r))), [1, 1, 1]);
  await db.exec(aimed);
  await db.exec(aimed);
  eq("one hold each (run twice), to the recording's own last day, and none is due any more",
    [(await q(`SELECT h.hold_until = r.delete_after AS ok FROM public.recorder_audio_holds h JOIN public.class_recordings r ON r.id = h.recording_id
               WHERE h.recording_id = ANY($1::uuid[])`, [mine])).map((r) => r.ok), await Promise.all(mine.map((r) => due(r)))],
    [[true, true, true], [0, 0, 0]]);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
