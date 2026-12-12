// "Test last night's backup" (owner, 12 Dec 2026: "how can i test to see that i can run the site safely if superbase
// goes down or locks me out?"): supabase/migrations/<timestamp>_backup_test_button.sql.
//
// Runs the REAL chain up to the control center (20261210010000) and the restore test's column (20261211193000), then
// this migration, and holds:
//   - it refuses to install without either of those, installs twice, and leaves ONE rule on the command column;
//   - the lesson server's buttons take a fifth command, test_backup: an admin may ask it, it is refused in the same
//     cases as the other four (busy with a lesson, and so on), an unknown command is still refused outright, and the
//     table itself refuses an unknown command and takes test_backup and the old four;
//   - the server takes it and answers 'testing'; left without an answer it settles as failed, never as "came back"
//     (only a restart is done when the server starts again);
//   - ops_backup_retest_note: only the lesson server's account; the result goes on the newest GOOD backup row (a
//     newer failed night is skipped, the newest by time wins); NULL and nothing changed with no good row, for a
//     value that is not an object and for an oversize one; it never makes a row.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const NAMES = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "report_voice_part",
  "recorder_audio_kept_for_voice_groups", "recorder_lark_tracks", "report_mics_part", "transcribe_stopped_late",
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "ops_fix_it_uploads",
  "20261208160000_ops_server_checkin", "20261208210000_ops_server_address", "20261208220000_ops_server_update",
  "20261208235000_ops_backups", "20261210010000_ops_control_center", "20261210130000_db_backup_on_server",
  "20261211193000_backup_restore_and_files", "backup_test_button"];
const CHAIN = NAMES.map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: backup-test-button.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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

const at = (s) => NAMES.findIndex((n) => n.includes(s));
const MINE_AT = CHAIN.length - 1;
const CONTROL_AT = at("ops_control_center"), FILES_AT = at("backup_restore_and_files");
async function build(skip = []) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  await d.exec(FILE_OBJECTS);
  for (const f of CHAIN.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (const [i, f] of CHAIN.entries()) {
    if (i < 2 || i >= MINE_AT || skip.includes(i)) continue;
    // The real storage.objects has these; the shared prelude's copy does not (as in backup-restore-files.test.mjs).
    if (i === FILES_AT) await d.exec(`ALTER TABLE storage.objects ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(), ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now()`);
    await d.exec(readFileSync(f, "utf8"));
  }
  return d;
}
const MINE = readFileSync(CHAIN[MINE_AT], "utf8");

console.log("=== install ===");
for (const [i, what] of [[CONTROL_AT, "the control center (20261210010000)"], [FILES_AT, "the restore test's column (20261211193000)"]]) {
  const d = await build([i]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused(`refuses to install without ${what}`, msg, /Refusing to install/);
  await d.close();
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
{
  const rules = await q(`SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
                          WHERE conrelid = 'public.ops_server_commands'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%restart_monitor%'`);
  eq("after two runs the command column has one rule, under the name the table gave it", rules.map((r) => r.conname), ["ops_server_commands_command_check"]);
  ok("and it lists the five commands", ["restart_monitor", "restart_backup", "fresh_copy", "reboot", "test_backup"].every((c) => rules[0]?.def.includes(`'${c}'`)), rules[0]?.def ?? "");
}

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const OWNER = U(1), SERVER = U(5), TEACHER = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[OWNER, SERVER, TEACHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'teacher')`, [OWNER, SERVER, TEACHER]);

console.log("=== grants ===");
{
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  for (const f of ["ops_server_command_request(text,text)", "ops_backup_retest_note(jsonb)"]) {
    eq(`${f}: authenticated yes, anon no`, [await ex("authenticated", f), await ex("anon", f)], [true, false]);
  }
}

const checkin = (state, detail = { updater: true, control: true }, started = "now() - interval '1 hour'") =>
  as(SERVER, `SELECT public.ops_server_checkin('lesson-monitor', 'v1 2026-12-12T01:00:00Z', ${started}, $1, $2::jsonb)`, [state, JSON.stringify(detail)]);
const press = async (command, uid = OWNER) => (await as(uid, `SELECT public.ops_server_command_request($1, 'lesson-monitor') AS a`, [command]))[0].a;
const take = async () => (await as(SERVER, `SELECT public.ops_server_command_take('lesson-monitor') AS t`))[0].t;
const done = (id, okk, note) => as(SERVER, `SELECT public.ops_server_command_done($1, $2, $3) AS a`, [id, okk, note]).then((r) => r[0].a);
const row = (id) => one(`SELECT command, state, note, asked_by FROM public.ops_server_commands WHERE id = $1`, [id]);

console.log("=== the fifth button: Test last night's backup ===");
{
  refused("an unknown command is still refused outright", await tryAs(OWNER, `SELECT public.ops_server_command_request('test_backups')`), /Unknown command/);
  refused("so is no command", await tryAs(OWNER, `SELECT public.ops_server_command_request(NULL)`), /Unknown command/);
  eq("never checked in: refused like the other buttons", await press("test_backup"), { ok: false, reason: "never_checked_in" });
  await checkin("working", { doing: "lesson", updater: true, control: true });
  eq("busy with a lesson: refused, so a test never runs beside a lesson report", await press("test_backup"), { ok: false, reason: "busy", doing: "lesson" });
  await checkin("idle", { updater: true });
  eq("no helper on the server yet", await press("test_backup"), { ok: false, reason: "no_control" });
  await checkin("idle");
  refused("a teacher cannot ask", await tryAs(TEACHER, `SELECT public.ops_server_command_request('test_backup')`), /Only an admin/);
  refused("signed out cannot", await tryAs(null, `SELECT public.ops_server_command_request('test_backup')`), /Only an admin/);
  refused("anon cannot", await tryAs(null, `SELECT public.ops_server_command_request('test_backup')`, [], "anon"), /permission denied/);
  eq("no ask was made by any of them", (await one(`SELECT count(*)::int n FROM public.ops_server_commands`)).n, 0);

  const a = await press("test_backup");
  ok("an admin asks between lessons", a.ok === true && typeof a.id === "string" && a.command === "test_backup" && !a.already, JSON.stringify(a));
  eq("waiting, asked by the owner", await row(a.id), { command: "test_backup", state: "waiting", note: null, asked_by: OWNER });
  eq("the same button again answers the same ask", await press("test_backup"), { ok: true, already: true, id: a.id, state: "waiting", command: "test_backup", reason: null });
  eq("another button is refused while the test is open", await press("restart_backup"), { ok: false, already: true, id: a.id, state: "waiting", command: "test_backup", reason: "other_open" });
  eq("the server takes it: its id and the command", await take(), { id: a.id, command: "test_backup" });
  eq("the server's answer 'testing' is kept as the note", await done(a.id, true, "testing"), { ok: true, reason: "testing" });
  eq("done", await row(a.id), { command: "test_backup", state: "done", note: "testing", asked_by: OWNER });
  eq("the press and its answer are logged with the button", (await q(`SELECT action, ok, detail->>'command' AS command FROM public.ops_fix_log WHERE action LIKE 'server_control%' AND detail->>'command' = 'test_backup' AND ok ORDER BY id`)).map((r) => `${r.action}:${r.command}`),
    ["server_control:test_backup", "server_control_done:test_backup"]);

  const b = (await press("test_backup")).id;
  eq("taken", (await take()).id, b);
  eq("the server says the test did not start", await done(b, false, "test_failed"), { ok: false, reason: "test_failed" });
  eq("failed, with the reason", [(await row(b)).state, (await row(b)).note], ["failed", "test_failed"]);

  const c = (await press("test_backup")).id;
  eq("taken", (await take()).id, c);
  await q(`UPDATE public.ops_server_commands SET taken_at = now() - interval '21 minutes' WHERE id = $1`, [c]);
  await checkin("idle", undefined, "now()");
  await press("restart_backup");
  eq("a test taken 20 minutes with no answer is failed, even though the server started again since (only a restart 'comes back')",
    [(await row(c)).state, (await row(c)).note], ["failed", "no_answer"]);
}

console.log("=== the table's own rule ===");
{
  let bad = null;
  try { await q(`INSERT INTO public.ops_server_commands (server, command, state) VALUES ('x', 'shutdown', 'done')`); } catch (e) { bad = e.message; }
  refused("a direct insert of an unknown command is refused", bad, /check constraint/);
  let good = null;
  try {
    await q(`INSERT INTO public.ops_server_commands (server, command, state)
             SELECT 'x', unnest(ARRAY['test_backup', 'restart_monitor', 'restart_backup', 'fresh_copy', 'reboot']), 'done'`);
  } catch (e) { good = e.message; }
  ok("test_backup and the old four are accepted", good === null, good ?? "");
  refused("nobody writes asks directly from the browser, the new one included", await tryAs(OWNER, `INSERT INTO public.ops_server_commands (server, command) VALUES ('y', 'test_backup')`), /row-level security|permission denied/);
}

console.log("=== the test's result goes on the newest good backup ===");
{
  const RETEST = `SELECT public.ops_backup_retest_note($1::jsonb) AS id`;
  const retest = async (v, uid = SERVER) => (await as(uid, RETEST, [v === null ? null : JSON.stringify(v)]))[0].id;
  const NOTE5 = `SELECT public.ops_backup_note($1, $2, $3, $4, $5::jsonb) AS id`;
  const night = async (okk, key, error, restore) => Number((await as(SERVER, NOTE5, [okk, okk ? 21047981 : null, key, error, restore ? JSON.stringify(restore) : null]))[0].id);
  const restoreOf = async (id) => (await one(`SELECT restore FROM public.ops_backups WHERE id = $1`, [id])).restore;
  const count = async () => (await one(`SELECT count(*)::int n FROM public.ops_backups`)).n;
  const RESULT = { ok: true, strict_ok: true, tables: 295, retest: true, tested_at: "2026-12-12T03:10:00Z", drill: { ok: true, took_s: 48, steps: [{ k: "sign_in", ok: true }] } };

  eq("no backup yet: nothing to put it on (null), and no row is made", [await retest(RESULT), await count()], [null, 0]);

  const good = await night(true, "daily/2026-12-11.tar.gz", null, { ok: true, tables: 231 });
  const failed = await night(false, null, "Could not read the data: timeout (tried 3 times)", null);
  await q(`UPDATE public.ops_backups SET at = now() - interval '26 hours' WHERE id = $1`, [good]);
  await q(`UPDATE public.ops_backups SET at = now() - interval '2 hours' WHERE id = $1`, [failed]);
  eq("a newer failed night is skipped: the result goes on the last good copy", Number(await retest(RESULT)), good);
  eq("stored there, in place of the nightly result", await restoreOf(good), RESULT);
  eq("the newer failed night is left alone", await restoreOf(failed), null);

  const newer = await night(true, "daily/2026-12-12.tar.gz", null, { ok: true, tables: 295 });
  await q(`UPDATE public.ops_backups SET at = now() - interval '1 hour' WHERE id = $1`, [newer]);
  const SECOND = { ...RESULT, tested_at: "2026-12-12T04:00:00Z" };
  eq("with a newer good copy, the result goes on that one", Number(await retest(SECOND)), newer);
  eq("stored", await restoreOf(newer), SECOND);
  eq("the older copy keeps what it had", await restoreOf(good), RESULT);
  // The newest by time, not by row number: the first row is moved to "just now".
  await q(`UPDATE public.ops_backups SET at = now() WHERE id = $1`, [good]);
  eq("the newest good copy is the newest by time", Number(await retest({ ...RESULT, tested_at: "2026-12-12T05:00:00Z" })), good);
  await q(`UPDATE public.ops_backups SET at = now() - interval '26 hours' WHERE id = $1`, [good]);

  const before = await restoreOf(newer);
  for (const [what, v] of [["a list", [1, 2]], ["a word", "ok"], ["a number", 7], ["JSON null", "JSONNULL"]]) {
    const got = (await as(SERVER, RETEST, [v === "JSONNULL" ? "null" : JSON.stringify(v)]))[0].id;
    eq(`${what} is not a result: null`, got, null);
  }
  eq("no value at all: null", await retest(null), null);
  eq("an oversize result (over 20,000 bytes): null", await retest({ x: "y".repeat(30000) }), null);
  eq("none of those changed anything", await restoreOf(newer), before);
  ok("a result just under the limit is stored", Number(await retest({ x: "y".repeat(19000) })) === newer);
  await retest(SECOND);

  refused("the owner cannot write a result (only the lesson server's account)", await tryAs(OWNER, RETEST, [JSON.stringify(RESULT)]), /only the lesson server/);
  refused("a teacher cannot", await tryAs(TEACHER, RETEST, [JSON.stringify(RESULT)]), /only the lesson server/);
  refused("signed out cannot", await tryAs(null, RETEST, [JSON.stringify(RESULT)]), /only the lesson server/);
  refused("anon cannot", await tryAs(null, RETEST, [JSON.stringify(RESULT)], "anon"), /permission denied/);
  await q(`DELETE FROM public.user_roles WHERE user_id = $1`, [SERVER]);
  refused("nor the server's account once it is no longer an admin", await tryAs(SERVER, RETEST, [JSON.stringify(RESULT)]), /only the lesson server/);
  await q(`INSERT INTO public.user_roles VALUES ($1,'admin')`, [SERVER]);
  eq("after all the refusals the newest copy still holds the last result", await restoreOf(newer), SECOND);
  eq("a test never makes a backup row: still the three nights", await count(), 3);
  eq("admins read the result with the night (Fix it)", (await as(OWNER, `SELECT restore->'drill'->>'ok' AS d FROM public.ops_backups WHERE id = $1`, [newer]))[0].d, "true");
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
