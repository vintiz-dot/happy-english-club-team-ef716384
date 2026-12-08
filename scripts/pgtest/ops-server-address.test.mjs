// Admin > Fix it, the lesson server's address: supabase/migrations/20261208210000_ops_server_address.sql.
//
// The owner was asked to type the server's address before the page showed its update command ("what?", 8 Dec 2026).
// Now the check-in records the address the server called from, and the page fills it in. Runs the REAL recorder
// chain, the Fix it uploads part and the server check-in (20261208160000), then this migration, and holds:
//   - it refuses to install without the check-in part, installs twice;
//   - the check-in records the caller's address: Cloudflare's header first, else the first forwarded one; a check-in
//     with no address, or a header that is not an address, keeps the one before;
//   - nothing else changed: only an admin account checks in, anon cannot, the row is still replaced each time;
//   - admins read the address, teachers do not see the row; the helper is not callable from the API.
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
  "20261208160000_ops_server_checkin", "20261208210000_ops_server_address"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: ops-server-address.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const MINE_AT = CHAIN.length - 1;
const PREV_AT = CHAIN.length - 2;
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
  const d = await build([PREV_AT]);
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
/** One API call as `uid` (role `role`), with the request headers Supabase would pass on. */
async function as(uid, sql, params = [], headers = null, role = "authenticated") {
  await db.exec("BEGIN");
  try {
    await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
    if (headers !== null) await db.query(`SELECT set_config('request.headers', $1, true)`, [JSON.stringify(headers)]);
    if (role) await db.exec(`SET LOCAL ROLE ${role}`);
    const out = (await db.query(sql, params)).rows;
    await db.exec("COMMIT");
    return out;
  } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (...a) => { try { await as(...a); return null; } catch (e) { return e.message; } };

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), SERVER = U(5), TEACHER = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, SERVER, TEACHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'teacher')`, [ADMIN, SERVER, TEACHER]);

const CHECK = `SELECT public.ops_server_checkin('lesson-monitor', 'abc123 2026-12-08T01:00:00+00:00', now() - interval '1 hour', $1, '{}'::jsonb)`;
const addr = async () => (await one(`SELECT host(addr) AS a FROM public.ops_server_checkins WHERE server = 'lesson-monitor'`))?.a ?? null;

console.log("=== grants ===");
{
  const ex = (role, f) => one(`SELECT has_function_privilege($1, $2, 'EXECUTE') x`, [role, `public.${f}`]).then((r) => r.x);
  eq("check-in: authenticated yes, anon no", [await ex("authenticated", "ops_server_checkin(text,text,timestamptz,text,jsonb)"), await ex("anon", "ops_server_checkin(text,text,timestamptz,text,jsonb)")], [true, false]);
  eq("the address helper: neither", [await ex("authenticated", "ops__caller_addr()"), await ex("anon", "ops__caller_addr()")], [false, false]);
}

console.log("=== the check-in records where it came from ===");
{
  await as(SERVER, CHECK, ["idle"], { "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1, 10.0.0.1" });
  eq("Cloudflare's header first", await addr(), "203.0.113.7");
  await as(SERVER, CHECK, ["working"], { "x-forwarded-for": "198.51.100.9, 10.0.0.1" });
  eq("else the first forwarded address", await addr(), "198.51.100.9");
  eq("the rest of the row is replaced as before", Object.values(await one(`SELECT state, user_id FROM public.ops_server_checkins`)), ["working", SERVER]);
  await as(SERVER, CHECK, ["idle"]);
  eq("a check-in with no headers keeps the address before", await addr(), "198.51.100.9");
  await as(SERVER, CHECK, ["idle"], { "x-forwarded-for": "not-an-address" });
  eq("nor does a header that is not an address", await addr(), "198.51.100.9");
  await as(SERVER, CHECK, ["idle"], { "cf-connecting-ip": "2001:db8::5" });
  eq("an IPv6 address is recorded too (the page then offers no command)", await addr(), "2001:db8::5");
  eq("still one row", (await one(`SELECT count(*)::int AS n FROM public.ops_server_checkins`)).n, 1);
}

console.log("=== nothing else changed ===");
{
  refused("a teacher cannot check in", await tryAs(TEACHER, CHECK, ["idle"], { "cf-connecting-ip": "203.0.113.9" }), /Only the lesson server/);
  refused("anon cannot", await tryAs(null, CHECK, ["idle"], null, "anon"), /permission denied/);
  eq("and the address is unchanged by them", await addr(), "2001:db8::5");
  eq("admins read the address", (await as(ADMIN, `SELECT host(addr) AS a FROM public.ops_server_checkins`)).map((r) => r.a), ["2001:db8::5"]);
  eq("teachers do not see the row", (await as(TEACHER, `SELECT addr FROM public.ops_server_checkins`)).length, 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
