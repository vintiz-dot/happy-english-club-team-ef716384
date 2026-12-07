// Supabase quota trim (7 Dec 2026): recording_last_chunk_ends answers "Recorded in class" for all its
// recordings in one request. Same answer as the per-recording reads it replaces (teacher and room only,
// confirmed only, newest end), and the caller's own row policy still decides what is counted.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIG = "supabase/migrations/20261207210000_quota_trim.sql";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated;
  CREATE TABLE public.class_recording_chunks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recording_id uuid, track text,
    seq int, t_end_ms bigint, confirmed_at timestamptz, owner text);
  ALTER TABLE public.class_recording_chunks ENABLE ROW LEVEL SECURITY;
  CREATE POLICY own ON public.class_recording_chunks FOR SELECT TO authenticated USING (owner = current_setting('test.who', true));
  GRANT USAGE ON SCHEMA public TO anon, authenticated;
  GRANT SELECT ON public.class_recording_chunks TO authenticated;
`);
await db.exec(readFileSync(MIG, "utf8").replace(/notify pgrst[^;]*;/i, ""));
await db.exec(readFileSync(MIG, "utf8").replace(/notify pgrst[^;]*;/i, "")); // safe to paste twice

const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b", C = "00000000-0000-0000-0000-00000000000c";
await db.exec(`
  INSERT INTO public.class_recording_chunks (recording_id, track, seq, t_end_ms, confirmed_at, owner) VALUES
    ('${A}', 'teacher', 1, 60000, now(), 'me'), ('${A}', 'room', 2, 120000, now(), 'me'),
    ('${A}', 'teacher', 3, 180000, NULL, 'me'),          -- not confirmed: not counted
    ('${A}', 'mic1', 1, 999999, now(), 'me'),            -- a Lark mic's own clock: not counted
    ('${B}', 'teacher', 1, 30000, now(), 'me'),
    ('${C}', 'teacher', 1, 50000, now(), 'someone else'); -- not the caller's to read
`);
await db.exec(`SET ROLE authenticated; SELECT set_config('test.who', 'me', false);`);
const r = await db.query(`SELECT recording_id, t_end_ms FROM public.recording_last_chunk_ends($1::uuid[]) ORDER BY recording_id`, [[A, B, C]]);
const got = Object.fromEntries(r.rows.map((x) => [x.recording_id, Number(x.t_end_ms)]));
ok("newest confirmed teacher/room end per recording", got[A] === 120000 && got[B] === 30000, JSON.stringify(got));
ok("a recording the caller cannot read is left out (row policy applies)", !(C in got));
await db.exec(`RESET ROLE; SET ROLE anon;`);
let refused = false;
try { await db.query(`SELECT * FROM public.recording_last_chunk_ends($1::uuid[])`, [[A]]); } catch { refused = true; }
ok("anon may not call it", refused);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
