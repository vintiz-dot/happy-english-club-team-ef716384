// Admin > Fix it, the database check: supabase/migrations/20261208180000_ops_schema_check.sql and the markers
// scripts/vite/migration-check.mjs makes from the migration files.
//
// Runs the REAL recorder chain and the three Fix it parts, then this migration, and holds:
//   - it refuses to install without the Fix it uploads part, installs twice; anon has nothing; only an admin asks;
//   - END TO END: the markers made from exactly the files this database ran (in their order) ALL answer 1. This is
//     what the page relies on: a file that is in the database never shows as missing. (On production, 8 Dec 2026,
//     the same markers found exactly one file not pasted: 20261208160000.)
//   - a function with another body answers 2, a missing one 0; a patched function's own check text 1 or 0; a body re-created with CRLF line ends and without its
//     comments still answers 1; dropped policies, columns, triggers, indexes, tables answer 0;
//   - Supabase's own list (supabase_migrations.schema_migrations) comes back sorted, or [] when it does not exist;
//   - bad input is refused: not a list, more than 20000 markers. An unknown kind answers null.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { markersOf, bodyHash } from "../vite/migration-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const CHAIN = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "report_voice_part",
  "recorder_audio_kept_for_voice_groups", "recorder_lark_tracks", "report_mics_part", "transcribe_stopped_late",
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "ops_fix_it_lessons", "ops_fix_it_uploads",
  "ops_server_checkin", "ops_schema_check"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: ops-schema-check.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => { const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length; return sibling.slice(a, sibling.indexOf("\n`;", a)); };
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");
if (!PRELUDE.includes("CREATE ROLE") || !FILE_OBJECTS.includes("file_objects")) { console.log("could not read the prelude of recorder-audio-in-r2.test.mjs"); console.log("0 passed, 1 failed"); process.exit(1); }

const MINE_AT = CHAIN.length - 1;
const UPLOADS_AT = CHAIN.findIndex((f) => f.includes("ops_fix_it_uploads"));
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
  const d = await build([UPLOADS_AT, UPLOADS_AT + 1]);
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused("refuses to install without the Fix it uploads part (20261208150000)", msg, /Refusing to install/);
  eq("and leaves nothing behind", (await d.query(`SELECT to_regprocedure('public.ops_schema_check(jsonb)') f`)).rows[0].f, null);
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
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), TEACHER = U(3);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, TEACHER]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher')`, [ADMIN, TEACHER]);
const CHECK = `SELECT public.ops_schema_check($1::jsonb) AS j`;
const check = async (markers) => (await callAs(ADMIN, CHECK, [JSON.stringify(markers)])).j;

console.log("=== who may ask ===");
{
  const ex = (role) => one(`SELECT has_function_privilege($1, 'public.ops_schema_check(jsonb)', 'EXECUTE') x`, [role]).then((r) => r.x);
  eq("authenticated may call it, anon may not", [await ex("authenticated"), await ex("anon")], [true, false]);
  refused("a teacher is refused", await tryAs(TEACHER, CHECK, ["[]"]), /Only an admin/);
  refused("signed out is refused", await tryAs(null, CHECK, ["[]"]), /Only an admin/);
  eq("an admin with no markers gets the recorded list (none here) and no answers", await check([]), { recorded: [], ok: [] });
  refused("not a list is refused", await tryAs(ADMIN, CHECK, ['{"a":1}']), /must be a list/);
  refused("more than 20000 markers is refused", await tryAs(ADMIN, CHECK, [JSON.stringify(Array.from({ length: 20001 }, () => ["t", "public", "x"]))]), /Too many markers/);
}

console.log("=== end to end: the files this database ran ===");
{
  const files = CHAIN.map((f) => ({ file: basename(f), sql: readFileSync(f, "utf8") }));
  const manifest = markersOf(files);
  const all = manifest.flatMap((m) => m.markers.map((x) => ({ file: m.file, x })));
  const kinds = new Set(all.map((a) => a.x[0]));
  ok("the chain gives markers of many kinds, patched functions' own checks (fc) among them", ["f", "fc", "t", "c", "i", "tr", "p"].every((k) => kinds.has(k)), [...kinds].join(","));
  ok("and hundreds of them", all.length > 200, String(all.length));
  const answers = (await check(all.map((a) => a.x))).ok;
  const wrong = all.map((a, i) => ({ ...a, got: answers[i] })).filter((a) => a.got !== 1);
  ok("EVERY marker answers 1 (no file this database ran shows as missing)", wrong.length === 0,
    wrong.slice(0, 8).map((w) => `${w.file}: ${w.x.join("|")} -> ${w.got}`).join("; "));
  const mine = manifest.find((m) => m.file.includes("ops_schema_check"));
  ok("this migration's own function is one of them", mine?.markers.some((x) => x[0] === "f" && x[2] === "ops_schema_check"), canon(mine?.markers));
  const lessons = manifest.find((m) => m.file.includes("ops_fix_it_lessons"));
  ok("so is the lessons part's (two functions)", lessons?.markers.filter((x) => x[0] === "f").length === 2, canon(lessons?.markers));
}

console.log("=== answers ===");
{
  const body = `\n  SELECT 1 -- one\n  /* nothing else */\n  + 1;\n`;
  await q(`CREATE FUNCTION public.zz_probe() RETURNS int LANGUAGE sql AS $f$${body}$f$`);
  const h = bodyHash(body).slice(0, 16);
  eq("same body: 1", (await check([["f", "public", "zz_probe", h]])).ok, [1]);
  eq("the full 64-character hash works too", (await check([["f", "public", "zz_probe", bodyHash(body)]])).ok, [1]);
  eq("another body: 2", (await check([["f", "public", "zz_probe", bodyHash("SELECT 2;").slice(0, 16)]])).ok, [2]);
  eq("no such function: 0 (body) and 0 (exists)", (await check([["f", "public", "zz_nope", h], ["fx", "public", "zz_nope"]])).ok, [0, 0]);
  eq("exists: 1", (await check([["fx", "public", "zz_probe"]])).ok, [1]);
  eq("a patched function's definition holds the text: 1; does not: 0", (await check([["fc", "public", "zz_probe", "+ 1"], ["fc", "public", "zz_probe", "lesson_monitor__readable"]])).ok, [1, 0]);
  await q(`CREATE OR REPLACE FUNCTION public.zz_probe() RETURNS int LANGUAGE sql AS $f$\r\n  SELECT 1\r\n\r\n  + 1;\r\n$f$`);
  eq("re-made with CRLF and without its comments: still 1", (await check([["f", "public", "zz_probe", h]])).ok, [1]);
  await q(`CREATE FUNCTION public.zz_probe(int) RETURNS int LANGUAGE sql AS $f$ SELECT 3; $f$`);
  eq("an overload with another body does not hide the matching one", (await check([["f", "public", "zz_probe", h]])).ok, [1]);

  await q(`CREATE TABLE public.zz_t (a int, b int)`);
  await q(`CREATE INDEX zz_t_a ON public.zz_t (a)`);
  await q(`CREATE VIEW public.zz_v AS SELECT a FROM public.zz_t`);
  await q(`CREATE TYPE public.zz_e AS ENUM ('one')`);
  await q(`ALTER TYPE public.zz_e ADD VALUE 'two'`);
  await q(`ALTER TABLE public.zz_t ENABLE ROW LEVEL SECURITY`);
  await q(`CREATE POLICY "zz read" ON public.zz_t FOR SELECT USING (true)`);
  await q(`CREATE FUNCTION public.zz_trf() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN RETURN NEW; END $f$`);
  await q(`CREATE TRIGGER zz_tr BEFORE INSERT ON public.zz_t FOR EACH ROW EXECUTE FUNCTION public.zz_trf()`);
  const M = [["t", "public", "zz_t"], ["c", "public", "zz_t", "b"], ["i", "public", "zz_t_a"], ["v", "public", "zz_v"],
    ["ty", "public", "zz_e"], ["e", "public", "zz_e", "two"], ["p", "public", "zz_t", "zz read"], ["tr", "public", "zz_t", "zz_tr"]];
  eq("table, column, index, view, type, enum value, policy, trigger: all 1", (await check(M)).ok, [1, 1, 1, 1, 1, 1, 1, 1]);
  eq("a view is not a table and a table is not a view", (await check([["t", "public", "zz_v"], ["v", "public", "zz_t"]])).ok, [0, 0]);
  await q(`DROP POLICY "zz read" ON public.zz_t`);
  await q(`DROP TRIGGER zz_tr ON public.zz_t`);
  await q(`DROP INDEX public.zz_t_a`);
  await q(`DROP VIEW public.zz_v`);
  await q(`ALTER TABLE public.zz_t DROP COLUMN b`);
  eq("dropped: column, index, view, policy, trigger all 0", (await check([M[1], M[2], M[3], M[6], M[7]])).ok, [0, 0, 0, 0, 0]);
  await q(`DROP TABLE public.zz_t`);
  eq("dropped table: 0", (await check([M[0]])).ok, [0]);
  eq("another schema is its own: storage.zz_t is not public.zz_t", (await check([["t", "storage", "zz_t"]])).ok, [0]);
  eq("an unknown kind answers null", (await check([["zz", "public", "x"]])).ok, [null]);
}

console.log("=== Supabase's own list ===");
{
  await q(`CREATE SCHEMA IF NOT EXISTS supabase_migrations`);
  await q(`CREATE TABLE supabase_migrations.schema_migrations (version text PRIMARY KEY)`);
  await q(`INSERT INTO supabase_migrations.schema_migrations VALUES ('20261125164245'), ('20251011192324')`);
  eq("recorded versions come back sorted", (await check([])).recorded, ["20251011192324", "20261125164245"]);
  refused("a teacher still cannot read them through it", await tryAs(TEACHER, CHECK, ["[]"]), /Only an admin/);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
