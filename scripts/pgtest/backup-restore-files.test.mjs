// Backups after the outside review (11 Dec 2026): supabase/migrations/20261211193000_backup_restore_and_files.sql.
// The nightly restore test's result on the night's row (5-argument ops_backup_note), and the list of stored files
// still to copy to the backup bucket (ops_storage_backup_todo, ops_storage_backup_status).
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
  "20261208160000_ops_server_checkin", "20261208235000_ops_backups", "20261210130000_db_backup_on_server", "20261211193000_backup_restore_and_files"].map(find);
if (CHAIN.some((f) => !f)) { console.log(`usage: backup-restore-files.test.mjs <its ${CHAIN.length} migrations>`); console.log("0 passed, 1 failed"); process.exit(1); }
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
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(FILE_OBJECTS);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const [i, f] of CHAIN.entries()) if (i >= 2 && i < MINE_AT) await db.exec(readFileSync(f, "utf8"));
const MINE = readFileSync(CHAIN[MINE_AT], "utf8");

// The real storage.objects has these; the shared prelude's copy does not.
await db.exec(`ALTER TABLE storage.objects ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(), ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now()`);
console.log("=== install ===");
await db.exec(MINE);
{
  let again = null;
  try { await db.exec(MINE); } catch (e) { again = e.message; }
  ok("installs on the real chain, and a second time", again === null, again ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), SERVER = U(5), TEACHER = U(3);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'admin'),($3,'teacher')`, [ADMIN, SERVER, TEACHER]);
const CAN = `SELECT public.ops_backup_can_store() AS yes`;
const can = async (uid, role) => (await callAs(uid, CAN, [], role)).yes;
const NOTE = `SELECT public.ops_backup_note($1, $2, $3, $4) AS id`;


await callAs(SERVER, `SELECT public.ops_server_checkin('lesson-monitor', 'v1', now(), 'idle', '{}'::jsonb)`);

console.log("=== the restore test's result goes with the night ===");
{
  const NOTE5 = `SELECT public.ops_backup_note($1, $2, $3, $4, $5::jsonb) AS id`;
  const id = (await callAs(SERVER, NOTE5, [true, 21047981, "daily/2026-12-12.tar.gz", null, JSON.stringify({ ok: true, tables: 231 })])).id;
  eq("stored on the night's row", (await q(`SELECT restore, made_by FROM public.ops_backups WHERE id = $1`, [id]))[0],
    { restore: { ok: true, tables: 231 }, made_by: "server" });
  refused("only the lesson server, as before", await tryAs(ADMIN, NOTE5, [true, 1, "daily/2026-12-12.tar.gz", null, "{}"]), /only the lesson server/);
  const old = (await callAs(SERVER, `SELECT public.ops_backup_note($1, $2, $3, $4) AS id`, [true, 1, "daily/2026-12-13.tar.gz", null])).id;
  eq("the 4-argument note still works (a server not yet updated)", (await q(`SELECT restore FROM public.ops_backups WHERE id = $1`, [old]))[0].restore, null);
  const big = (await callAs(SERVER, NOTE5, [true, 1, "daily/2026-12-14.tar.gz", null, JSON.stringify({ x: "y".repeat(30000) })])).id;
  eq("an oversized result is not stored (the backup row still is)", (await q(`SELECT restore FROM public.ops_backups WHERE id = $1`, [big]))[0].restore, null);
}

console.log("=== the stored files to copy ===");
{
  await q(`INSERT INTO storage.objects (bucket_id, name, metadata, updated_at) VALUES
    ('photos', 'a.jpg', '{"size": 100}', now() - interval '3 days'),
    ('photos', 'b.jpg', '{"size": 200}', now() - interval '2 days'),
    ('photos', 'folder/.emptyFolderPlaceholder', '{"size": 0}', now()),
    ('videos', 'c.mp4', '{"size": 3000}', now() - interval '1 day')`);
  const todo = async () => (await q(`SELECT bucket_id, name, bytes::int AS bytes FROM public.ops_storage_backup_todo(50)`)).map((r) => `${r.bucket_id}/${r.name}:${r.bytes}`);
  eq("oldest first, placeholders left out", await todo(), ["photos/a.jpg:100", "photos/b.jpg:200", "videos/c.mp4:3000"]);
  await q(`INSERT INTO public.ops_storage_backups (bucket_id, name, bytes, object_updated_at)
           SELECT bucket_id, name, 100, coalesce(updated_at, created_at) FROM storage.objects WHERE name IN ('a.jpg', 'c.mp4')`);
  eq("copied files are not copied again", await todo(), ["photos/b.jpg:200"]);
  await q(`UPDATE storage.objects SET updated_at = now(), metadata = '{"size": 150}' WHERE name = 'a.jpg'`);
  eq("a file changed since its copy is copied again", await todo(), ["photos/b.jpg:200", "photos/a.jpg:150"]);
  refused("a teacher cannot list them", await tryAs(TEACHER, `SELECT * FROM public.ops_storage_backup_todo(5)`), /permission denied/);
  refused("nor an admin from the browser (service only)", await tryAs(ADMIN, `SELECT * FROM public.ops_storage_backup_todo(5)`), /permission denied/);
  const st = (await callAs(ADMIN, `SELECT public.ops_storage_backup_status() AS s`)).s;
  eq("Fix it's numbers (admins)", { files: st.files, copied: st.copied, left: st.left }, { files: 3, copied: 2, left: 2 });
  refused("a teacher cannot read the status", await tryAs(TEACHER, `SELECT public.ops_storage_backup_status()`), /admins only/);
  refused("nobody reads the copy list from the browser", await tryAs(ADMIN, `SELECT * FROM public.ops_storage_backups`), /permission denied/);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
