// Admin > Control center: supabase/migrations/20261210010000_ops_control_center.sql.
//
// The owner asked for "a real control center" for the main database and the Oracle lesson server (9 Dec 2026).
// Runs the REAL chain up to "Update the server" (20261208220000), then this migration, and holds:
//   - it refuses to install without the check-in and update parts, installs twice;
//   - ops_db_vitals: admins only; the figures are there and plain numbers; it counts a lesson recording now and a
//     Lark upload moving now (the restart button warns then), and not old ones; ops__control_busy says the same to the
//     service role only;
//   - a server button is refused, in a code the page words, while the server works, is stopped, has not reported for
//     20 minutes, never reported, has no helper yet, or is updating; an unknown command is refused outright;
//     otherwise it makes ONE open ask; a second press of the same button answers it, another button is refused while
//     it is open; every press is logged; only admins press;
//   - only the server's own account takes the ask ({id, command}) and says how it went;
//   - asks left alone settle: waiting 30 minutes expires; taken 20 minutes is done for a restart or reboot when the
//     server started again since, else failed, and the server's late answer still corrects that;
//   - admins read the asks, teachers do not; nobody writes them directly; the helper is not callable from the API.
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
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "ops_fix_it_uploads",
  "20261208160000_ops_server_checkin", "20261208210000_ops_server_address", "20261208220000_ops_server_update",
  "20261210010000_ops_control_center"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: ops-control-center.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
// jsonb answers come back with their keys in its own order: compare with the keys sorted.
const canon = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const MINE_AT = CHAIN.length - 1;
const UPDATE_AT = CHAIN.length - 2;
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
  const d = await build([UPDATE_AT]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused("refuses to install without \"Update the server\" (20261208220000)", msg, /Refusing to install/);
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
async function as(uid, sql, params = [], role = "authenticated") {
  await db.exec("BEGIN");
  try {
    await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
    if (role) await db.exec(`SET LOCAL ROLE ${role}`);
    const out = (await db.query(sql, params)).rows;
    await db.exec("COMMIT");
    return out;
  } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (...a) => { try { await as(...a); return null; } catch (e) { return e.message; } };

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const OWNER = U(1), SERVER = U(5), TEACHER = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[OWNER, SERVER, TEACHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'teacher')`, [OWNER, SERVER, TEACHER]);

console.log("=== grants ===");
{
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  for (const f of ["ops_db_vitals()", "ops_server_command_request(text,text)", "ops_server_command_take(text)", "ops_server_command_done(uuid,boolean,text)"]) {
    eq(`${f}: authenticated yes, anon no`, [await ex("authenticated", f), await ex("anon", f)], [true, false]);
  }
  eq("ops__server_command_settle(text): neither", [await ex("authenticated", "ops__server_command_settle(text)"), await ex("anon", "ops__server_command_settle(text)")], [false, false]);
  eq("ops__control_busy(): the service role only (the edge function ops-control asks it before a restart)",
    [await ex("service_role", "ops__control_busy()"), await ex("authenticated", "ops__control_busy()"), await ex("anon", "ops__control_busy()")], [true, false, false]);
}

console.log("=== the database's own figures ===");
{
  refused("a teacher cannot read them", await tryAs(TEACHER, `SELECT public.ops_db_vitals()`), /Only an admin/);
  refused("signed out cannot", await tryAs(null, `SELECT public.ops_db_vitals()`), /Only an admin/);
  refused("anon cannot", await tryAs(null, `SELECT public.ops_db_vitals()`, [], "anon"), /permission denied/);
  const v = (await as(OWNER, `SELECT public.ops_db_vitals() AS v`))[0].v;
  const num = (k) => typeof v[k] === "number" && Number.isFinite(v[k]);
  ok("size, connections, allowed, active and longest are numbers", ["size_bytes", "connections", "max_connections", "active", "longest_s"].every(num), JSON.stringify(v));
  ok("the size is real (more than a megabyte)", v.size_bytes > 1_000_000, String(v.size_bytes));
  ok("when the server started, and when this was read", typeof v.started_at === "string" && typeof v.at === "string" && Date.parse(v.started_at) <= Date.parse(v.at) + 1000);
  eq("no backup copy slot here: none, not zero", [v.slot_behind_bytes, v.slot_active], [null, null]);
  eq("nothing recording or uploading", [v.recording, v.uploading], [0, 0]);

  // A recording now, an old one left 'recording', a Lark upload moving now and one stuck for an hour. Inserted with the
  // triggers and keys off (replica): only the rows' state and times matter here.
  await db.exec(`SET session_replication_role = replica`);
  const rec = (status, updated) => q(
    `INSERT INTO public.class_recordings (class_id, armed_session_id, session_date, scheduled_start, scheduled_end,
       capture_opens_at, capture_closes_at, status, format, max_duration_ms, min_bytes_per_sec, clock_tolerance_ms,
       late_after_ms, evidence_min_fraction, started_by, started_at, updated_at, delete_after)
     VALUES (gen_random_uuid(), gen_random_uuid(), current_date, now() - interval '1 hour', now() + interval '30 minutes',
       now() - interval '65 minutes', now() + interval '40 minutes', $1, 'flac', 6300000, 1500, 15000, 600000, 0.5, $2,
       now() - interval '1 hour', ${updated}, now() + interval '20 days') RETURNING id`, [status, OWNER]);
  const [{ id: now1 }] = await rec("recording", "now()");
  await rec("recording", "now() - interval '3 hours'");
  await rec("complete", "now()");
  const lark = (state, updated) => q(
    `INSERT INTO public.lark_raw_uploads (recording_id, transmitter, uploaded_by, duration_ms, source, layout, state, updated_at)
     VALUES ($1, $2, $3, 1000, '{}'::jsonb, '{}'::jsonb, $4, ${updated})`, [now1, state === "uploading" ? 1 : 2, OWNER, state]);
  await lark("uploading", "now()");
  await lark("processing", "now() - interval '1 hour'");
  await db.exec(`SET session_replication_role = origin`);
  const w = (await as(OWNER, `SELECT public.ops_db_vitals() AS v`))[0].v;
  eq("one lesson recording now (not the one left 3 hours ago, not a finished one), one Lark upload moving now", [w.recording, w.uploading], [1, 1]);
  eq("the edge function's own check says the same", (await as(null, `SELECT public.ops__control_busy() AS b`, [], "service_role"))[0].b, { recording: 1, uploading: 1 });
  refused("a signed-in admin cannot call that check directly", await tryAs(OWNER, `SELECT public.ops__control_busy()`), /permission denied/);
}

const checkin = (state, detail = { updater: true, control: true }, version = "v1 2026-12-09T01:00:00Z", started = "now() - interval '1 hour'") =>
  as(SERVER, `SELECT public.ops_server_checkin('lesson-monitor', $1, ${started}, $2, $3::jsonb)`, [version, state, JSON.stringify(detail)]);
const press = async (command, uid = OWNER) => (await as(uid, `SELECT public.ops_server_command_request($1, 'lesson-monitor') AS a`, [command]))[0].a;
const take = async (uid = SERVER) => (await as(uid, `SELECT public.ops_server_command_take('lesson-monitor') AS t`))[0].t;
const done = (id, okk, note, uid = SERVER) => as(uid, `SELECT public.ops_server_command_done($1, $2, $3) AS a`, [id, okk, note]).then((r) => r[0].a);
const row = (id) => one(`SELECT command, state, note, asked_by FROM public.ops_server_commands WHERE id = $1`, [id]);

console.log("=== a press is refused, in words the page says, when the server cannot take it ===");
{
  refused("an unknown command is refused outright", await tryAs(OWNER, `SELECT public.ops_server_command_request('rm -rf /')`), /Unknown command/);
  refused("so is no command", await tryAs(OWNER, `SELECT public.ops_server_command_request(NULL)`), /Unknown command/);
  eq("never checked in", await press("restart_monitor"), { ok: false, reason: "never_checked_in" });
  await checkin("working", { doing: "lesson", recording: U(9), updater: true, control: true });
  eq("busy with a lesson: refused", await press("restart_monitor"), { ok: false, reason: "busy", doing: "lesson" });
  await checkin("stopping");
  eq("stopped by its kill switch", await press("reboot"), { ok: false, reason: "stopped" });
  await checkin("idle", { updater: true });
  eq("no helper on it yet", await press("restart_backup"), { ok: false, reason: "no_control" });
  await checkin("idle", { control: "yes" });
  eq("'control' must be exactly true", await press("restart_backup"), { ok: false, reason: "no_control" });
  await checkin("idle");
  await q(`UPDATE public.ops_server_checkins SET last_seen = now() - interval '21 minutes'`);
  eq("not reporting for 20 minutes", await press("fresh_copy"), { ok: false, reason: "not_reporting" });
  await checkin("idle");
  const u = (await as(OWNER, `SELECT public.ops_server_update_request('lesson-monitor') AS a`))[0].a;
  ok("(an update is asked)", u.ok === true, JSON.stringify(u));
  eq("refused while an update is on its way", await press("restart_monitor"), { ok: false, reason: "updating" });
  await q(`UPDATE public.ops_server_updates SET state = 'done', finished_at = now()`);
  refused("a teacher cannot press", await tryAs(TEACHER, `SELECT public.ops_server_command_request('reboot')`), /Only an admin/);
  refused("signed out cannot", await tryAs(null, `SELECT public.ops_server_command_request('reboot')`), /Only an admin/);
  refused("anon cannot", await tryAs(null, `SELECT public.ops_server_command_request('reboot')`, [], "anon"), /permission denied/);
  eq("no ask was made by any of them", (await one(`SELECT count(*)::int n FROM public.ops_server_commands`)).n, 0);
}

console.log("=== a press when it is between lessons ===");
let first;
{
  const a = await press("restart_backup");
  first = a.id;
  ok("asked", a.ok === true && typeof a.id === "string" && a.command === "restart_backup" && !a.already, JSON.stringify(a));
  eq("waiting, asked by the owner", await row(first), { command: "restart_backup", state: "waiting", note: null, asked_by: OWNER });
  eq("the same button again answers the same ask", await press("restart_backup"), { ok: true, already: true, id: first, state: "waiting", command: "restart_backup", reason: null });
  eq("another button is refused while it is open", await press("reboot"), { ok: false, already: true, id: first, state: "waiting", command: "restart_backup", reason: "other_open" });
  eq("one open ask", (await one(`SELECT count(*)::int n FROM public.ops_server_commands`)).n, 1);
  let dup = null;
  try { await q(`INSERT INTO public.ops_server_commands (server, command) VALUES ('lesson-monitor', 'reboot')`); } catch (e) { dup = e.message; }
  refused("a second open ask cannot exist at all", dup, /duplicate key|unique/);
  let bad = null;
  try { await q(`INSERT INTO public.ops_server_commands (server, command, state) VALUES ('x', 'shutdown', 'done')`); } catch (e) { bad = e.message; }
  refused("the table takes the four commands only", bad, /check constraint/);
  const log = await q(`SELECT ok, detail->>'reason' AS reason, detail->>'command' AS command FROM public.ops_fix_log WHERE action = 'server_control' ORDER BY id`);
  eq("every refused press and the ask are logged, with the button", log.map((r) => `${r.ok}:${r.reason ?? ""}:${r.command}`),
    ["false:never_checked_in:restart_monitor", "false:busy:restart_monitor", "false:stopped:reboot", "false:no_control:restart_backup",
      "false:no_control:restart_backup", "false:not_reporting:fresh_copy", "false:updating:restart_monitor", "true::restart_backup"]);
}

console.log("=== only the server takes it, and says how it went ===");
{
  refused("the owner cannot take it", await tryAs(OWNER, `SELECT public.ops_server_command_take('lesson-monitor')`), /Only the server/);
  refused("a teacher cannot", await tryAs(TEACHER, `SELECT public.ops_server_command_take('lesson-monitor')`), /Only the server/);
  eq("the server takes it: its id and the command", await take(), { id: first, command: "restart_backup" });
  eq("taken", (await row(first)).state, "taken");
  eq("nothing more to take", await take(), null);
  eq("a press now answers the taken ask", await press("restart_backup"), { ok: true, already: true, id: first, state: "taken", command: "restart_backup", reason: null });
  refused("the owner cannot say how it went", await tryAs(OWNER, `SELECT public.ops_server_command_done($1, true, '')`, [first]), /Only the server/);
  const a = await done(first, true, "Restarted; rm -rf /");
  eq("done; the note is a short code", a, { ok: true, reason: "restartedrmrf" });
  eq("the row", await row(first), { command: "restart_backup", state: "done", note: "restartedrmrf", asked_by: OWNER });
  eq("said once only", await done(first, false, "x"), { ok: false, reason: "not_taken", state: "done" });
  eq("its answer is logged with the button", await one(`SELECT ok, detail->>'id' AS id, detail->>'command' AS command FROM public.ops_fix_log WHERE action = 'server_control_done' ORDER BY id DESC LIMIT 1`),
    { ok: true, id: first, command: "restart_backup" });
}

console.log("=== asks left alone settle ===");
{
  const a = (await press("fresh_copy")).id;
  await q(`UPDATE public.ops_server_commands SET asked_at = now() - interval '31 minutes' WHERE id = $1`, [a]);
  const b = (await press("restart_monitor")).id;
  ok("a waiting ask 30 minutes old expires; a new press makes a new one", b && b !== a);
  eq("expired, not taken", [(await row(a)).state, (await row(a)).note], ["expired", "not_taken"]);
  eq("taken", (await take()).id, b);
  await q(`UPDATE public.ops_server_commands SET taken_at = now() - interval '21 minutes' WHERE id = $1`, [b]);
  await checkin("idle", undefined, undefined, "now()");
  const c = (await press("restart_backup")).id;
  eq("a restart taken 20 minutes ago, and the server started again since: done", [(await row(b)).state, (await row(b)).note], ["done", "came_back"]);
  eq("taken", (await take()).id, c);
  await q(`UPDATE public.ops_server_commands SET taken_at = now() - interval '21 minutes' WHERE id = $1`, [c]);
  eq("nothing to take", await take(), null);
  eq("a backup restart taken 20 minutes with no answer: failed, even though the server started again before", [(await row(c)).state, (await row(c)).note], ["failed", "no_answer"]);
  eq("the server's late answer still corrects it", (await done(c, true, "")).ok, true);
  eq("now done", [(await row(c)).state, (await row(c)).note], ["done", null]);
  const d = (await press("reboot")).id;
  eq("taken", (await take()).id, d);
  await q(`UPDATE public.ops_server_commands SET taken_at = now() - interval '21 minutes' WHERE id = $1`, [d]);
  await q(`UPDATE public.ops_server_checkins SET started_at = now() - interval '2 hours'`);
  await press("restart_backup");
  eq("a reboot taken 20 minutes with no start since: failed, no answer", [(await row(d)).state, (await row(d)).note], ["failed", "no_answer"]);
}

console.log("=== who reads ===");
{
  eq("admins read the asks", (await as(OWNER, `SELECT count(*)::int n FROM public.ops_server_commands`))[0].n, 6);
  eq("teachers read none", (await as(TEACHER, `SELECT count(*)::int n FROM public.ops_server_commands`))[0].n, 0);
  refused("nobody writes them directly", await tryAs(OWNER, `INSERT INTO public.ops_server_commands (server, command) VALUES ('x', 'reboot')`), /row-level security|permission denied/);
  refused("nor changes them", await tryAs(OWNER, `UPDATE public.ops_server_commands SET state = 'done'`), /row-level security|permission denied/);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
