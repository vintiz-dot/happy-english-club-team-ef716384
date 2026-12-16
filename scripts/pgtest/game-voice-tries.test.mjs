// Game voice recognition tries: migration + batched logger (16 Dec 2026).
// supabase/migrations/20261216164000_game_voice_tries.sql and src/lib/speakGames/gameVoiceLog.ts.
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const MINE_FILE = process.argv.slice(2).find((f) => f.includes("game_voice_tries"));
if (!MINE_FILE) {
  console.log("usage: game-voice-tries.test.mjs <game_voice_tries.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const work = mkdtempSync(join(tmpdir(), "hec-game-voicelog-"));
const out = await build({
  entryPoints: [resolve(repo, "src/lib/speakGames/gameVoiceLog.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  logLevel: "silent",
});
const bundle = join(work, "gameVoiceLog.mjs");
writeFileSync(bundle, out.outputFiles[0].text);
const L = await import(pathToFileURL(bundle).href);

console.log("the table");
const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, teacher_id uuid);
  CREATE FUNCTION public.is_teacher_of_class(_user_id uuid, _class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.classes WHERE id = _class_id AND teacher_id = _user_id) $f$;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
  GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated;
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid);
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const T1 = "22222222-2222-2222-2222-222222222222";
const T2 = "33333333-3333-3333-3333-333333333333";
const FAM = "44444444-4444-4444-4444-444444444444";
const KID = "55555555-5555-5555-5555-555555555555";
const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'), ('${T1}','teacher'), ('${T2}','teacher'), ('${FAM}','family'), ('${KID}','student')`);
const q = async (s, p) => (await db.query(s, p)).rows;
const [{ id: CLS_T1 }] = await q(`INSERT INTO public.classes (name, teacher_id) VALUES ('Mars', $1) RETURNING id`, [T1]);
const [{ id: CLS_T2 }] = await q(`INSERT INTO public.classes (name, teacher_id) VALUES ('Sun', $1) RETURNING id`, [T2]);
const [{ id: SES }] = await q(`INSERT INTO public.sessions (class_id) VALUES ($1) RETURNING id`, [CLS_T1]);

const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs cleanly", a === null, a ?? "");
  ok("installs idempotently a second time", b === null, b ?? "");
}

async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE ${role}`);
  try { const r = await fn(); await db.exec("COMMIT"); return r; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const run = async (uid, s, p, role) => { try { return { rows: (await as(uid, () => db.query(s, p), role)).rows, err: null }; } catch (e) { return { rows: null, err: e.message }; } };
const INS = `INSERT INTO public.game_voice_tries (user_id, happened_at, run_id, step, game, class_id, session_id, detail)
  VALUES ($1, now(), $2, $3, $4, $5, $6, $7::jsonb) RETURNING id`;
const add = (as_, owner, step = "open", game = "crew_run", cls = CLS_T1, detail = {}, runId = "g-1", role) =>
  run(as_, INS, [owner, runId, step, game, cls, cls === CLS_T1 ? SES : null, JSON.stringify(detail)], role);

ok("a teacher adds a row for their own class", (await add(T1, T1, "open", "crew_run", CLS_T1, { ear: "azure", mic: "Anker PowerConf S500" })).err === null);
ok("a teacher cannot add a row for another teacher's class", (await add(T1, T1, "open", "crew_run", CLS_T2)).err !== null);
ok("a teacher cannot insert in another teacher's user_id", (await add(T1, T2, "open", "crew_run", CLS_T2)).err !== null);
ok("an admin adds a row for any class", (await add(ADMIN, ADMIN, "turn", "showdown", CLS_T2, { matched: true })).err === null);
ok("family adds nothing", (await add(FAM, FAM)).err !== null);
ok("student adds nothing", (await add(KID, KID)).err !== null);
ok("anon adds nothing", (await add(null, T1, "open", "crew_run", CLS_T1, {}, "g-anon", "anon")).err !== null);
ok("unknown step is refused", (await add(T1, T1, "recording_audio")).err !== null);
ok("invalid game id is refused", (await add(T1, T1, "open", "Bad Game!")).err !== null);
ok("oversized detail is refused", (await add(T1, T1, "turn", "crew_run", CLS_T1, { big: "x".repeat(2500) })).err !== null);
ok("every logger step is accepted by the constraint", (await Promise.all(L.GAME_VOICE_STEPS.map((s, i) => add(T1, T1, s, "lane_dash", CLS_T1, {}, `g-step-${i}`)))).every((r) => r.err === null));

const seen = async (uid, role) => run(uid, `SELECT user_id FROM public.game_voice_tries`, [], role);
const t1Rows = (await seen(T1)).rows ?? [];
const adminRows = (await seen(ADMIN)).rows ?? [];
ok("teacher reads only their own rows", t1Rows.length > 0 && t1Rows.every((r) => r.user_id === T1));
ok("admin reads rows from both users", new Set(adminRows.map((r) => r.user_id)).size === 2);
ok("family and student read zero rows", ((await seen(FAM)).rows ?? []).length === 0 && ((await seen(KID)).rows ?? []).length === 0);
ok("anon cannot read", (await seen(null, "anon")).err !== null);
const upd = await run(T1, `UPDATE public.game_voice_tries SET step = 'close' WHERE user_id = $1 RETURNING id`, [T1]);
ok("nobody updates a row", upd.err !== null || upd.rows.length === 0);
const del = await run(ADMIN, `DELETE FROM public.game_voice_tries RETURNING id`);
ok("nobody deletes a row, even an admin", del.err !== null || del.rows.length === 0);

const grants = await q(`SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = 'game_voice_tries' AND grantee IN ('anon','authenticated','service_role')`);
const g = (who) => grants.filter((r) => r.grantee === who).map((r) => r.privilege_type).sort().join(",");
ok("grants: authenticated SELECT+INSERT only, anon none, service_role all", g("authenticated") === "INSERT,SELECT" && g("anon") === "" && g("service_role").includes("DELETE"), `${g("authenticated")} | ${g("anon")}`);

console.log("the writer");
{
  let now = 1_800_000_000_000;
  const timers = [];
  const sent = [];
  let answer = true;
  const log = new L.GameVoiceLog({
    send: async (rows) => { sent.push(rows); return answer; },
    now: () => now,
    setTimer: (fn, ms) => { const t = { fn, at: now + ms, live: true }; timers.push(t); return t; },
    clearTimer: (t) => { t.live = false; },
  });
  const advance = async (ms) => {
    now += ms;
    for (const t of timers.filter((x) => x.live && x.at <= now)) { t.live = false; t.fn(); }
    await new Promise((r) => setImmediate(r));
  };

  log.add({ runId: "r1", step: "turn", game: "crew_run", detail: { utterances: 2, ms: 1234.56789, heard: "secret child words", text: "cat", transcript: "cat", audio: "wav", matched: true } });
  await advance(14_000);
  ok("turn waits up to 15s before flushing", sent.length === 0 && log.waiting === 1);
  await advance(1_500);
  ok("and flushes at 15s", sent.length === 1 && sent[0].length === 1 && log.waiting === 0);
  const d = sent[0][0].detail;
  ok("strips transcripts/audio/student keys and rounds numbers", !("heard" in d) && !("text" in d) && !("transcript" in d) && !("audio" in d) && d.ms === 1234.568 && d.matched === true);

  answer = false;
  log.add({ runId: "r2", step: "open", game: "crew_run", detail: { ear: "azure" } });
  await advance(2_100);
  ok("failed send keeps rows in queue", sent.length === 2 && log.waiting === 1);
  answer = true;
  await advance(30_100);
  ok("and retries cleanly", sent.length === 3 && log.waiting === 0 && sent[2][0].run_id === "r2");

  answer = false;
  for (let i = 0; i < 250; i++) log.add({ runId: `cap-${i}`, step: "turn", game: "lane_dash" });
  await advance(1);
  ok("queue caps at 200 rows when offline", log.waiting <= L.GAME_VOICE_KEEP);
  answer = true;
  await log.flush();
  ok("explicit flush drains waiting batch", sent.length >= 4);
  log.stop();
  const wBefore = log.waiting;
  log.add({ runId: "after-stop", step: "close", game: "crew_run" });
  ok("ignores additions after stop", log.waiting === wBefore);
}

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
