// 20261231160000_close_access_gaps.sql on a small schema shaped as production's: a member cannot promote or move
// themselves, only one account at a time is the lesson server, and wrong Zalo codes are counted across all chats.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIG = process.argv.slice(2).find((f) => f.includes("close_access_gaps"));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
if (!MIG) { console.log("usage: access-gaps.test.mjs <20261231160000_close_access_gaps.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
const id = (n) => `00000000-0000-4000-8000-0000000000${n}`;
const [ADMIN, SERVER, OWNER, KID, J1, J2] = ["a1", "a2", "b1", "b2", "c1", "c2"].map(id);
const db = new PGlite();
await db.exec(`
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid', true), '')::uuid $$;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','student','family');
  CREATE TABLE public.user_roles (user_id uuid, role public.app_role);
  CREATE FUNCTION public.has_role(u uuid, r public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = u AND role = r) $$;
  CREATE TYPE public.journal_member_role AS ENUM ('owner','editor','viewer');
  CREATE TYPE public.journal_member_status AS ENUM ('active','invited');
  CREATE TABLE public.journals (id uuid PRIMARY KEY, owner_user_id uuid);
  CREATE TABLE public.journal_members (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), journal_id uuid, user_id uuid, role public.journal_member_role, status public.journal_member_status, accepted_at timestamptz);
  CREATE FUNCTION public.is_journal_owner(j uuid, u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM public.journals WHERE id = j AND owner_user_id = u) $$;
  ALTER TABLE public.journal_members ENABLE ROW LEVEL SECURITY;
  CREATE POLICY see ON public.journal_members FOR SELECT USING (true);
  CREATE POLICY upd ON public.journal_members FOR UPDATE USING (user_id = auth.uid() OR public.has_role(auth.uid(),'admin') OR public.is_journal_owner(journal_id, auth.uid()));
  GRANT ALL ON public.journal_members TO authenticated;
  CREATE TABLE public.ops_server_checkins (server text PRIMARY KEY, user_id uuid, last_seen timestamptz);
  CREATE TABLE public.zalo_bots (id smallint PRIMARY KEY);
  CREATE TABLE public.zalo_bot_chats (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bot smallint, chat_id text, display_name text, last_in_at timestamptz, blocked_at timestamptz, fails int DEFAULT 0, wrong_tries int NOT NULL DEFAULT 0, locked_until timestamptz, last_help_at timestamptz, CONSTRAINT zalo_bot_chats_once UNIQUE (bot, chat_id));
  CREATE TABLE public.students (id uuid PRIMARY KEY, full_name text, family_id uuid, is_active boolean);
  CREATE TABLE public.report_parent_links (student_id uuid, zalo_code text);
  CREATE TABLE public.zalo_bot_links (chat uuid, student_id uuid, UNIQUE (chat, student_id));
  CREATE TABLE public.lesson_pack_zalo (user_id uuid, code text, chat uuid, linked_at timestamptz);
  CREATE TABLE public.lesson_pack_sends (session_id uuid, user_id uuid, state text, kind text, next_try_at timestamptz);
  CREATE TABLE public.sessions (id uuid, date date, start_time time);
  CREATE TABLE public.teachers (user_id uuid, full_name text); CREATE TABLE public.teaching_assistants (user_id uuid, full_name text);
  INSERT INTO public.user_roles VALUES ('${ADMIN}','admin'), ('${SERVER}','admin');
  INSERT INTO public.journals VALUES ('${J1}','${OWNER}'), ('${J2}','${ADMIN}');
  INSERT INTO public.journal_members (journal_id, user_id, role, status) VALUES ('${J1}','${OWNER}','owner','active'), ('${J1}','${KID}','viewer','invited');
  INSERT INTO public.zalo_bots VALUES (1);
  INSERT INTO public.students VALUES ('${KID}','Test Child',NULL,true);
  INSERT INTO public.report_parent_links VALUES ('${KID}','48291357');
  INSERT INTO public.lesson_pack_zalo VALUES ('${OWNER}','58291357',NULL,NULL);
`);
const q = async (s, p) => (await db.query(s, p)).rows;
const as = async (uid, sql) => {
  await db.exec(`SELECT set_config('t.uid','${uid}',false); SET ROLE authenticated`);
  try { return (await db.query(sql)).affectedRows; } catch (e) { return e.message; } finally { await db.exec(`RESET ROLE; SELECT set_config('t.uid','',false)`); }
};
const mine = `WHERE user_id = '${KID}'`;
eq("before: a member could make themselves the owner (the fault)", await as(KID, `UPDATE public.journal_members SET role = 'owner' ${mine}`), 1);
await db.exec(`UPDATE public.journal_members SET role = 'viewer' ${mine}`);
const sql = readFileSync(MIG, "utf8");
await db.exec(sql); await db.exec(sql);
ok("installs, twice", true);

console.log("=== journals ===");
const no = async (n, uid, s) => ok(n, /owner can change|stays with/.test(String(await as(uid, s))));
await no("a member cannot make themselves the owner", KID, `UPDATE public.journal_members SET role = 'owner' ${mine}`);
await no("nor an editor", KID, `UPDATE public.journal_members SET role = 'editor' ${mine}`);
await no("nor move to another journal", KID, `UPDATE public.journal_members SET journal_id = '${J2}' ${mine}`);
eq("a member accepts an invitation", await as(KID, `UPDATE public.journal_members SET status = 'active', accepted_at = now() ${mine}`), 1);
eq("the journal's owner makes a viewer an editor", await as(OWNER, `UPDATE public.journal_members SET role = 'editor' ${mine}`), 1);
await no("but cannot hand out ownership", OWNER, `UPDATE public.journal_members SET role = 'owner' ${mine}`);
await no("nor give the row to someone else", OWNER, `UPDATE public.journal_members SET user_id = '${SERVER}' ${mine}`);
eq("an admin can change a role", await as(ADMIN, `UPDATE public.journal_members SET role = 'viewer' ${mine}`), 1);

console.log("=== the lesson server's account ===");
const seen = async (server, uid) => { try { await q(`INSERT INTO public.ops_server_checkins VALUES ($1,$2,now()) ON CONFLICT (server) DO UPDATE SET user_id = EXCLUDED.user_id, last_seen = now()`, [server, uid]); return "in"; } catch (e) { return /another account/.test(e.message) ? "refused" : e.message; } };
eq("the server checks in, again and again", [await seen("lesson-monitor", SERVER), await seen("lesson-monitor", SERVER)], ["in", "in"]);
eq("another admin cannot take its place, under its name or a new one", [await seen("lesson-monitor", ADMIN), await seen("lesson-monitor-2", ADMIN)], ["refused", "refused"]);
await db.exec(`ALTER TABLE public.ops_server_checkins DISABLE TRIGGER USER; UPDATE public.ops_server_checkins SET last_seen = now() - interval '25 hours'; ALTER TABLE public.ops_server_checkins ENABLE TRIGGER USER`);
eq("a day after the server was last seen, a new one can", await seen("lesson-monitor", ADMIN), "in");

console.log("=== wrong Zalo codes, all chats together ===");
const say = async (chat, text) => (await q(`SELECT public.zalo_bot_message(1::smallint, $1, 'P', $2) j`, [chat, text]))[0].j;
const staff = async (chat, text) => (await q(`SELECT public.lesson_pack_zalo_message(1::smallint, $1, 'P', $2) j`, [chat, text]))[0].j;
eq("a family connects", (await say("mum", "48291357")).reply, "linked");
for (let i = 0; i < 99; i++) await say(`g${i}`, String(10000000 + i));
eq("99 wrong codes from 99 chats: a right code still works", (await say("dad", "48291357")).reply, "linked");
await say("g99", "10000099");
eq("after 100: even a right code waits, from a new chat too", [(await say("gran", "48291357")).reply, (await staff("t", "58291357")).handled], ["locked", false]);
eq("a connected family still gets help", (await say("mum", "hello")).reply, "help_linked");
await db.exec(`UPDATE public.zalo_bot_guesses SET day = day - 1`);
eq("the next day codes work again, a teacher's too", [(await say("gran", "48291357")).reply, (await staff("t", "58291357")).reply], ["linked", "staff_linked"]);
eq("nobody signed in reads the count or calls its functions", (await q(`SELECT has_table_privilege('authenticated','public.zalo_bot_guesses','SELECT') a, has_function_privilege('anon','public.zalo_bot_message(smallint,text,text,text)','EXECUTE') b, has_function_privilege('authenticated','public.zalo_bot__count_guess()','EXECUTE') c`))[0], { a: false, b: false, c: false });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
