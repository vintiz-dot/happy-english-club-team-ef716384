// Verifies 20261212041000_ops_rebuild_kit.sql and 20261212042000_ops_backups_gdrive.sql against PGlite:
//   - ops_rebuild_kit table + RLS admin-only read + ops_rebuild_kit_note secret guard + ops_rebuild_kit_status summary
//   - ops_backups.gdrive column + ops_backup_gdrive_note attaching result to the newest good row only
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const NAMES = [
  "20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261124120000_lesson_monitor_voiceprints", "recorder_delete_after_transcribed", "recorder_byte_floor_16khz",
  "recorder_import_recording", "recorder_audio_grace_3h", "recorder_audio_in_r2", "report_voice_part",
  "recorder_audio_kept_for_voice_groups", "recorder_lark_tracks", "report_mics_part", "transcribe_stopped_late",
  "lark_mics_for_late_stopped", "lesson_monitor_hold_and_start_now", "lark_raw_uploads", "ops_fix_it_uploads",
  "20261208160000_ops_server_checkin", "20261208235000_ops_backups", "20261210130000_db_backup_on_server",
  "ops_rebuild_kit", "ops_backups_gdrive",
];
const CHAIN = NAMES.map(find);
if (CHAIN.some((f) => !f)) {
  console.log(`usage: rebuild-kit-db.test.mjs <its ${CHAIN.length} migrations>`);
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const sibling = readFileSync(resolve(here, "recorder-audio-in-r2.test.mjs"), "utf8");
const cut = (name) => {
  const a = sibling.indexOf(`const ${name} = \``) + `const ${name} = \``.length;
  return sibling.slice(a, sibling.indexOf("\n`;", a));
};
const PRELUDE = cut("PRELUDE"), FILE_OBJECTS = cut("FILE_OBJECTS");

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(FILE_OBJECTS);
for (const f of CHAIN.slice(0, 2)) await db.exec(readFileSync(f, "utf8"));
await db.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
for (const f of CHAIN.slice(2)) await db.exec(readFileSync(f, "utf8"));
// Idempotency: running both new migrations a second time succeeds cleanly
await db.exec(readFileSync(CHAIN[CHAIN.length - 2], "utf8"));
await db.exec(readFileSync(CHAIN[CHAIN.length - 1], "utf8"));
ok("both new migrations install twice cleanly", true);

const OWNER = "11111111-0000-4000-8000-000000000000";
const SERVER = "55555555-0000-4000-8000-000000000000";
const TEACHER = "33333333-0000-4000-8000-000000000000";
await db.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'admin'), ($2, 'admin'), ($3, 'teacher')`, [OWNER, SERVER, TEACHER]);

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

console.log("=== ops_rebuild_kit ===");
ok("empty kit status returns null for admin", (await as(OWNER, `SELECT public.ops_rebuild_kit_status() AS s`))[0].s === null);
refused("teacher cannot read kit status", await tryAs(TEACHER, `SELECT public.ops_rebuild_kit_status()`), /admin/);
refused("teacher cannot write rebuild kit", await tryAs(TEACHER, `SELECT public.ops_rebuild_kit_note('{}'::jsonb)`), /permission denied|admin|service_role/);
refused("refuses unredacted sk- key at DB boundary",
  await tryAs(null, `SELECT public.ops_rebuild_kit_note($1::jsonb, $2)`, [JSON.stringify({ auth: { bad: "sk-proj-1234567890abcdef1234" } }), []], "service_role"),
  /unredacted secret/);
refused("refuses unredacted JWT at DB boundary",
  await tryAs(null, `SELECT public.ops_rebuild_kit_note($1::jsonb, $2)`, [JSON.stringify({ auth: { tok: "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig12345" } }), []], "service_role"),
  /unredacted secret/);

const kitId = (await as(null, `SELECT public.ops_rebuild_kit_note($1::jsonb, $2) AS id`, [
  JSON.stringify({
    v: 1,
    versions: { auth: "v2.199.0", rest: "12.2", storage: "1.19", postgres: "17.6" },
    auth: { site_url: "https://happyenglish.example", smtp_pass: "<set>" },
    secrets: ["HEC_FILES_SECRET", "ZALO_APP_SECRET"],
    functions: [{ slug: "rebuild-kit", version: 1 }],
  }),
  ["storage: temporary 502"],
], "service_role"))[0].id;
ok("service_role writes valid redacted kit", Number(kitId) > 0);
const st = (await as(OWNER, `SELECT public.ops_rebuild_kit_status() AS s`))[0].s;
ok("admin reads expected auth_settings/secrets/functions/problems",
  st.auth_settings === 2 && st.secrets === 2 && st.functions === 1 && st.problems?.[0] === "storage: temporary 502");

console.log("=== ops_backups.gdrive ===");
refused("teacher cannot call ops_backup_gdrive_note",
  await tryAs(TEACHER, `SELECT public.ops_backup_gdrive_note('{"ok":true}'::jsonb)`), /only service_role|lesson server/i);
ok("returns null when no good backup row exists",
  (await as(null, `SELECT public.ops_backup_gdrive_note('{"ok":true}'::jsonb) AS id`, [], "service_role"))[0].id === null);

await db.query(`INSERT INTO public.ops_backups (at, ok, bytes, object_key, made_by) VALUES ('2026-12-11T20:23:00Z', true, 12345, 'daily/2026-12-12.tar.gz', 'server')`);
await db.query(`INSERT INTO public.ops_backups (at, ok, error, made_by) VALUES ('2026-12-12T20:23:00Z', false, 'failed', 'server')`);
const gdId = (await as(null, `SELECT public.ops_backup_gdrive_note($1::jsonb) AS id`, [
  JSON.stringify({ ok: true, encrypted: true, key: "daily/2026-12-12.tar.gz.age", restore_ok: true }),
], "service_role"))[0].id;
ok("attaches gdrive status onto newest good row, skipping newer failed row", Number(gdId) > 0);
const rows = (await as(OWNER, `SELECT ok, gdrive FROM public.ops_backups ORDER BY at DESC`));
ok("newest good row carries gdrive, failed row stays null", rows[0].gdrive === null && rows[1].gdrive?.restore_ok === true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
