// Admin > Fix it, "Update the server": supabase/migrations/20261208220000_ops_server_update.sql.
//
// The owner said yes to a button that updates the lesson server (8 Dec 2026), refused while a lesson is processed.
// The page asks (ops_server_update_request), the server takes the ask between lessons (ops_server_update_take) and
// says how it went (ops_server_update_done). Runs the REAL chain up to the server check-in and its address, then this
// migration, and holds:
//   - it refuses to install without the check-in part, installs twice;
//   - a press is refused, in a code the page words, while the server works (a lesson, Lark mics), is stopped, has not
//     reported for 20 minutes, never reported, or has no updater; otherwise it makes ONE open ask (a second press
//     answers the same one); every press is logged; only admins press;
//   - only the server's own account (the one its check-in names) takes the ask and says how it went;
//   - asks left alone settle: waiting 4 hours expires, taken 30 minutes is done if the server started again since,
//     else failed, and the server's late answer still corrects that;
//   - admins read the asks, teachers do not; the helpers are not callable from the API.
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
  "20261208160000_ops_server_checkin", "20261208210000_ops_server_address", "20261208220000_ops_server_update"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: ops-server-update.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
const CHECKIN_AT = CHAIN.length - 3, ADDR_AT = CHAIN.length - 2;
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
  const d = await build([CHECKIN_AT, ADDR_AT]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused("refuses to install without the server check-in (20261208160000)", msg, /Refusing to install/);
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

const checkin = (state, detail = { updater: true }, version = "old1 2026-12-08T01:00:00Z", started = "now() - interval '1 hour'") =>
  as(SERVER, `SELECT public.ops_server_checkin('lesson-monitor', $1, ${started}, $2, $3::jsonb)`, [version, state, JSON.stringify(detail)]);
const press = async (uid = OWNER) => (await as(uid, `SELECT public.ops_server_update_request('lesson-monitor') AS a`))[0].a;
const take = async (uid = SERVER) => (await as(uid, `SELECT public.ops_server_update_take('lesson-monitor') AS id`))[0].id;
const done = (id, okk, note, version, uid = SERVER) => as(uid, `SELECT public.ops_server_update_done($1, $2, $3, $4) AS a`, [id, okk, note, version]).then((r) => r[0].a);
const row = (id) => one(`SELECT state, note, from_version, to_version, asked_by FROM public.ops_server_updates WHERE id = $1`, [id]);

console.log("=== grants ===");
{
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  for (const f of ["ops_server_update_request(text)", "ops_server_update_take(text)", "ops_server_update_done(uuid,boolean,text,text)"]) {
    eq(`${f}: authenticated yes, anon no`, [await ex("authenticated", f), await ex("anon", f)], [true, false]);
  }
  for (const f of ["ops__server_update_settle(text)", "ops__server_update_is_server(text)"]) {
    eq(`${f}: neither`, [await ex("authenticated", f), await ex("anon", f)], [false, false]);
  }
}

console.log("=== a press is refused, in words the page says, when the server cannot take it ===");
{
  eq("never checked in", await press(), { ok: false, reason: "never_checked_in" });
  await checkin("working", { doing: "lesson", recording: U(9), updater: true });
  eq("busy with a lesson: refused", await press(), { ok: false, reason: "busy", doing: "lesson" });
  await checkin("working", { doing: "lark", updater: true });
  eq("busy with Lark mics: refused too", await press(), { ok: false, reason: "busy", doing: "lark" });
  await checkin("stopping");
  eq("stopped by its kill switch", await press(), { ok: false, reason: "stopped" });
  await checkin("idle", {});
  eq("no updater on it yet", await press(), { ok: false, reason: "no_updater" });
  await checkin("idle", { updater: "yes" });
  eq("'updater' must be exactly true", await press(), { ok: false, reason: "no_updater" });
  await checkin("idle");
  await q(`UPDATE public.ops_server_checkins SET last_seen = now() - interval '21 minutes'`);
  eq("not reporting for 20 minutes", await press(), { ok: false, reason: "not_reporting" });
  refused("a teacher cannot press", await tryAs(TEACHER, `SELECT public.ops_server_update_request('lesson-monitor')`), /Only an admin/);
  refused("anon cannot", await tryAs(null, `SELECT public.ops_server_update_request('lesson-monitor')`, [], "anon"), /permission denied/);
  eq("no ask was made by any of them", (await one(`SELECT count(*)::int n FROM public.ops_server_updates`)).n, 0);
}

console.log("=== a press when it is between lessons ===");
let first;
{
  await checkin("idle");
  const a = await press();
  first = a.id;
  ok("asked", a.ok === true && typeof a.id === "string" && !a.already, JSON.stringify(a));
  eq("waiting, from the version it runs, asked by the owner", await row(first), { state: "waiting", note: null, from_version: "old1 2026-12-08T01:00:00Z", to_version: null, asked_by: OWNER });
  eq("a second press answers the same ask", await press(), { ok: true, already: true, id: first, state: "waiting" });
  eq("one open ask", (await one(`SELECT count(*)::int n FROM public.ops_server_updates`)).n, 1);
  let dup = null;
  try { await q(`INSERT INTO public.ops_server_updates (server) VALUES ('lesson-monitor')`); } catch (e) { dup = e.message; }
  refused("a second open ask cannot exist at all", dup, /duplicate key|unique/);
  const log = await q(`SELECT action, ok, detail->>'reason' AS reason FROM public.ops_fix_log WHERE action = 'server_update' ORDER BY id`);
  eq("every refused press and the ask are logged", log.map((r) => `${r.ok}:${r.reason ?? ""}`),
    ["false:never_checked_in", "false:busy", "false:busy", "false:stopped", "false:no_updater", "false:no_updater", "false:not_reporting", "true:"]);
}

console.log("=== only the server takes it, and says how it went ===");
{
  refused("the owner cannot take it", await tryAs(OWNER, `SELECT public.ops_server_update_take('lesson-monitor')`), /Only the server/);
  refused("a teacher cannot", await tryAs(TEACHER, `SELECT public.ops_server_update_take('lesson-monitor')`), /Only the server/);
  await checkin("idle", { updater: true }, "old2 2026-12-08T02:00:00Z");
  eq("the server takes it", await take(), first);
  eq("taken, from the version it runs now", (await row(first)).state + " " + (await row(first)).from_version, "taken old2 2026-12-08T02:00:00Z");
  eq("nothing more to take", await take(), null);
  eq("a press now answers the taken ask", await press(), { ok: true, already: true, id: first, state: "taken" });
  refused("the owner cannot say how it went", await tryAs(OWNER, `SELECT public.ops_server_update_done($1, true, '', 'x')`, [first]), /Only the server/);
  const a = await done(first, true, "Already; rm -rf /", "new1 2026-12-08T03:00:00Z");
  eq("done; the note is a short code", a, { ok: true, reason: "alreadyrmrf" });
  eq("the row", await row(first), { state: "done", note: "alreadyrmrf", from_version: "old2 2026-12-08T02:00:00Z", to_version: "new1 2026-12-08T03:00:00Z", asked_by: OWNER });
  eq("said once only", await done(first, false, "x", "y"), { ok: false, reason: "not_taken", state: "done" });
  eq("its answer is logged", (await one(`SELECT ok, detail->>'id' AS id FROM public.ops_fix_log WHERE action = 'server_update_done' ORDER BY id DESC LIMIT 1`)), { ok: true, id: first });
}

console.log("=== asks left alone settle ===");
{
  await checkin("idle");
  const a = (await press()).id;
  await q(`UPDATE public.ops_server_updates SET asked_at = now() - interval '5 hours' WHERE id = $1`, [a]);
  const b = (await press()).id;
  ok("a waiting ask 4 hours old expires; a new press makes a new one", b && b !== a);
  eq("expired, not taken", [(await row(a)).state, (await row(a)).note], ["expired", "not_taken"]);
  eq("taken", await take(), b);
  await q(`UPDATE public.ops_server_updates SET taken_at = now() - interval '31 minutes' WHERE id = $1`, [b]);
  await checkin("idle", { updater: true }, "new2 2026-12-08T04:00:00Z", "now()");
  const c = (await press()).id;
  eq("taken 30 minutes, and the server started again since: done", await row(b), { state: "done", note: "came_back", from_version: "old1 2026-12-08T01:00:00Z", to_version: "new2 2026-12-08T04:00:00Z", asked_by: OWNER });
  eq("taken", await take(), c);
  await q(`UPDATE public.ops_server_updates SET taken_at = now() - interval '31 minutes' WHERE id = $1`, [c]);
  await q(`UPDATE public.ops_server_checkins SET started_at = now() - interval '2 hours'`);
  eq("nothing to take", await take(), null);
  eq("taken 30 minutes with no restart since: failed, no answer", [(await row(c)).state, (await row(c)).note], ["failed", "no_answer"]);
  eq("the server's late answer still corrects it", (await done(c, false, "install_failed", "new2")).ok, false);
  eq("now failed for its own reason", [(await row(c)).state, (await row(c)).note], ["failed", "install_failed"]);
}

console.log("=== who reads ===");
{
  eq("admins read the asks", (await as(OWNER, `SELECT count(*)::int n FROM public.ops_server_updates`))[0].n, 4);
  eq("teachers read none", (await as(TEACHER, `SELECT count(*)::int n FROM public.ops_server_updates`))[0].n, 0);
  refused("nobody writes them directly", await tryAs(OWNER, `INSERT INTO public.ops_server_updates (server) VALUES ('x')`), /row-level security|permission denied/);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
