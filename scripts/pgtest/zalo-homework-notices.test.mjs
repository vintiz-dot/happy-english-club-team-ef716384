// New homework to parents on Zalo by the school's free Zalo Bot:
// supabase/migrations/20261217004500_zalo_homework_notices.sql (owner, 17 Dec 2026). Runs on top of the bot
// (20261210180000) and what it stands on (20261209200000, 20261209230000, 20261210170000, 20261210190000).
//
// Holds:
//   - it installs, and a second time; anon and a signed-in family read none of its tables and call none of its
//     functions; a teacher or family cannot call the admin functions;
//   - the queue: off queues nothing; on queues the children the homework is for (student_ids, or the whole class),
//     active, still in the class, with a Zalo connected; homework past its due date never; switched off: nothing;
//   - the wait: nothing is claimed inside the delay; a homework deleted inside it is never sent;
//   - claim: ONE job per child with every homework waiting for that child, the chats, the link; a report's review
//     quiz and Pixel Pal history without a due date are skipped with why; a child who left is skipped;
//   - done: sent, retry, failed; a chat Zalo will not deliver to is marked;
//   - test mode: one message per homework (first child by name) to the owner's chat; the rest test_skipped;
//   - switching the bot's mode or turning the notices off expires what waited; send again; status.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const ZALO = MIGS.find((f) => f.includes("zalo_lesson_reports"));
const PUSH = MIGS.find((f) => f.includes("parent_push_alerts"));
const SIGNUP = MIGS.find((f) => f.includes("parent_link_signup"));
const BOT = MIGS.find((f) => f.includes("zalo_bot_reports"));
const LINK = MIGS.find((f) => f.includes("zalo_bot_link"));
const MINE_FILE = MIGS.find((f) => f.includes("zalo_homework_notices"));
if (!ZALO || !PUSH || !SIGNUP || !BOT || !LINK || !MINE_FILE) {
  console.log("usage: zalo-homework-notices.test.mjs <zalo_lesson_reports.sql> <parent_push_alerts.sql> <parent_link_signup.sql> <zalo_bot_reports.sql> <zalo_bot_link.sql> <zalo_homework_notices.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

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
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated;
  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, phone text,
    primary_user_id uuid, is_active boolean NOT NULL DEFAULT true, updated_at timestamptz DEFAULT now());
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL, is_active boolean NOT NULL DEFAULT true, linked_user_id uuid, secondary_user_id uuid,
    reception_video_opt_out boolean NOT NULL DEFAULT false);
  CREATE FUNCTION public.can_view_student(student_id uuid, user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_id AND (s.linked_user_id = user_id
      OR s.secondary_user_id = user_id
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = user_id))) $f$;
  GRANT EXECUTE ON FUNCTION public.can_view_student(uuid, uuid) TO authenticated;
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    date date NOT NULL, start_time time NOT NULL DEFAULT '17:30');
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL, end_date date);
  CREATE TABLE public.lesson_reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id),
    class_id uuid NOT NULL, class_part jsonb NOT NULL, staff_part jsonb NOT NULL DEFAULT '{}', photo_ids uuid[] NOT NULL DEFAULT '{}',
    review_homework_id uuid, approved_by uuid NOT NULL, approved_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_report_students (report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id), part jsonb NOT NULL, PRIMARY KEY (report_id, student_id));
  CREATE TABLE public.lesson_report_photos (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL, storage_path text NOT NULL);
  CREATE TABLE public.student_work (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, storage_path text,
    is_teamwork boolean NOT NULL DEFAULT false, member_student_ids uuid[] NOT NULL DEFAULT '{}');
  CREATE FUNCTION public._lesson_report_family_clean(p jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(p) = 'object' THEN p - 'gaps' - 'name_moments' - 'name_moments_accepted' - 'sources'
      - 'students' - 'quiz' - 'model' - 'usage' - 'staff_part' - 'evidence' ELSE NULL END $$;
  CREATE TABLE public.class_highlights (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id), storage_path text NOT NULL, title text, caption_vi text, caption_en text,
    student_ids uuid[] NOT NULL DEFAULT '{}', duration_seconds integer, status text NOT NULL DEFAULT 'pending',
    show_until date, created_at timestamptz NOT NULL DEFAULT now());
  CREATE TABLE public.lesson_monitor_child_consents (student_id uuid PRIMARY KEY REFERENCES public.students(id),
    status text NOT NULL CHECK (status IN ('granted', 'withdrawn')));
  -- homework as production has it (20251012110051, 20261109090000, 20261122150000)
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE, title text NOT NULL, body text, due_date date,
    created_by uuid, created_at timestamptz DEFAULT now(), submission_type text NOT NULL DEFAULT 'standard',
    video_max_seconds integer NOT NULL DEFAULT 300, student_ids uuid[]);
  CREATE FUNCTION public.homework_is_for(_student_ids uuid[], _student_id uuid) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT _student_ids IS NULL OR _student_id = ANY(_student_ids) $$;
  CREATE TABLE public.lesson_review_quizzes (homework_id uuid PRIMARY KEY REFERENCES public.homeworks(id) ON DELETE CASCADE,
    report_id uuid, questions jsonb NOT NULL DEFAULT '[]', points integer NOT NULL DEFAULT 10);
  CREATE TABLE public.stars_homework_map (stars_homework_ref text PRIMARY KEY,
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE, seq bigint, wrote jsonb);
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const U_FAMILY = "33333333-3333-3333-3333-333333333333";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher'), ('${U_FAMILY}', 'student')`);
for (const f of [ZALO, PUSH, SIGNUP, BOT, LINK]) await db.exec(readFileSync(f, "utf8"));
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
}

const q = async (s, p) => (await db.query(s, p)).rows;
async function as(uid, fn, role = "authenticated") {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  if (role) await db.exec(`SET LOCAL ROLE ${role}`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, s, p, role) => { try { await as(uid, () => db.query(s, p), role); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows;
const callAs = async (uid, s, p, role) => (await rowsAs(uid, s, p, role))[0];
const svc1 = async (s, p) => (await rowsAs(null, s, p, "service_role"))[0];

// ---- who may read and call what
for (const t of ["zalo_homework_settings", "zalo_homework_sends"]) {
  refused(`anon cannot read ${t}`, await tryAs(null, `SELECT * FROM public.${t}`, [], "anon"), /permission denied/);
}
refused("a signed-in family cannot read the settings", await tryAs(U_FAMILY, `SELECT * FROM public.zalo_homework_settings`, []), /permission denied/);
eq("a signed-in family reads no queued homework message", await rowsAs(U_FAMILY, `SELECT * FROM public.zalo_homework_sends`, []), []);
refused("a signed-in family cannot write the queue", await tryAs(U_FAMILY, `DELETE FROM public.zalo_homework_sends`, []), /permission denied/);
for (const [fn, args] of [
  ["zalo_homework_claim($1)", [5]],
  ["zalo_homework_done(ARRAY[$1::uuid], '{}', '{}', '{}')", [ADMIN]],
]) {
  refused(`anon cannot call ${fn.split("(")[0]}`, await tryAs(null, `SELECT public.${fn}`, args, "anon"), /permission denied/);
  refused(`a signed-in family cannot call ${fn.split("(")[0]}`, await tryAs(U_FAMILY, `SELECT public.${fn}`, args), /permission denied/);
}
for (const [fn, args] of [
  ["zalo_homework_status()", []],
  ["zalo_homework_set($1)", [false]],
  ["zalo_homework_send_again($1)", [ADMIN]],
]) {
  refused(`anon cannot call ${fn.split("(")[0]}`, await tryAs(null, `SELECT public.${fn}`, args, "anon"), /permission denied/);
  refused(`a teacher cannot call ${fn.split("(")[0]}`, await tryAs(TEACHER, `SELECT public.${fn}`, args), /Only an admin/);
  refused(`a family cannot call ${fn.split("(")[0]}`, await tryAs(U_FAMILY, `SELECT public.${fn}`, args), /Only an admin/);
}

// ---- the school: one class, a family of two, a child alone, a child with no Zalo, a child who left
const today = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::text d`))[0].d;
const nextWeek = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 7)::text d`))[0].d;
const yesterday = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1)::text d`))[0].d;
const lastYear = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 400)::text d`))[0].d;
const [{ id: CLS }] = await q(`INSERT INTO public.classes (name) VALUES ('SKY 1') RETURNING id`);
const [{ id: OTHER }] = await q(`INSERT INTO public.classes (name) VALUES ('MARS 2') RETURNING id`);
const [{ id: F1 }] = await q(`INSERT INTO public.families (name) VALUES ('Tran') RETURNING id`);
const [{ id: BAO }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Bao Tran') RETURNING id`, [F1]);
const [{ id: CHI }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Chi Tran') RETURNING id`, [F1]);
const [{ id: AN }] = await q(`INSERT INTO public.students (full_name) VALUES ('An Nguyen') RETURNING id`);
const [{ id: NOZALO }] = await q(`INSERT INTO public.students (full_name) VALUES ('No Zalo') RETURNING id`);
const [{ id: GONE }] = await q(`INSERT INTO public.students (full_name) VALUES ('Gone Le') RETURNING id`);
for (const s of [BAO, CHI, AN, NOZALO]) await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [s, CLS, lastYear]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date) VALUES ($1, $2, $3, $4)`, [GONE, CLS, lastYear, yesterday]);
await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [CHI, OTHER, lastYear]);

await q(`UPDATE public.zalo_bots SET token = '1234567890:token-of-bot-1', secret = 'secret-of-bot-1-0123456789', connected_at = now() WHERE id = 1`);
const chat = async (chatId, kids) => {
  const [{ id }] = await q(`INSERT INTO public.zalo_bot_chats (bot, chat_id, display_name) VALUES (1, $1, $1) RETURNING id`, [chatId]);
  for (const k of kids) await q(`INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ($1, $2)`, [id, k]);
  return id;
};
const MUM = await chat("tran-mum", [BAO, CHI]);
const DAD = await chat("tran-dad", [BAO, CHI]);
const AN_MUM = await chat("an-mum", [AN]);
const GONE_MUM = await chat("gone-mum", [GONE]);
const OWNER = await chat("owner-chat", []);
await q(`UPDATE public.zalo_bot_settings SET test_chat = $1 WHERE id = 1`, [OWNER]);

const setHw = async (fields) => {
  const f = { class_id: CLS, title: "Workbook p. 12", body: null, due_date: nextWeek, student_ids: null, submission_type: "standard", ...fields };
  const [{ id }] = await q(`INSERT INTO public.homeworks (class_id, title, body, due_date, student_ids, submission_type, created_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`, [f.class_id, f.title, f.body, f.due_date, f.student_ids, f.submission_type, TEACHER]);
  return id;
};
const queued = async (hw) => (await q(`SELECT s.full_name, x.state FROM public.zalo_homework_sends x JOIN public.students s ON s.id = x.student_id WHERE x.homework_id = $1 ORDER BY s.full_name`, [hw])).map((r) => `${r.full_name}:${r.state}`);
const due = () => q(`UPDATE public.zalo_homework_sends SET next_try_at = now() WHERE state = 'waiting'`);
const claim = async () => (await svc1(`SELECT public.zalo_homework_claim(20) j`)).j;
const setBotMode = (m) => q(`UPDATE public.zalo_bot_settings SET mode = $1 WHERE id = 1`, [m]);

// ---- defaults and off
{
  const s = await callAs(ADMIN, `SELECT public.zalo_homework_status() j`);
  eq("status: on by default, a 10-minute wait, the bot off, nothing yet", [s.j.enabled, s.j.delay_minutes, s.j.bot_mode, s.j.waiting, s.j.recent], [true, 10, "off", 0, []]);
}
const H_OFF = await setHw({ title: "While the bot is off" });
eq("bot off: nothing is queued", await queued(H_OFF), []);

// ---- on
await setBotMode("on");
const H1 = await setHw({ title: "Workbook p. 12", body: "Do exercises 1 to 3. Learn the five animal words." });
eq("on: the class's children with a Zalo connected (not the one with none, not the one who left)", await queued(H1), ["An Nguyen:waiting", "Bao Tran:waiting", "Chi Tran:waiting"]);
ok("on: it waits the delay before it can go", (await q(`SELECT bool_and(next_try_at > now() + interval '9 minutes') b FROM public.zalo_homework_sends WHERE homework_id = $1`, [H1]))[0].b === true);
eq("inside the wait nothing is claimed", await claim(), []);
const H_TIERED = await setHw({ title: "Week plan (green)", student_ids: [BAO], due_date: null });
eq("homework for named children: only them", await queued(H_TIERED), ["Bao Tran:waiting"]);
const H_PAST = await setHw({ title: "Old homework", due_date: yesterday });
eq("homework past its due date is never queued", await queued(H_PAST), []);
const H_DELETED = await setHw({ title: "Set by mistake" });
await q(`DELETE FROM public.homeworks WHERE id = $1`, [H_DELETED]);
eq("a homework deleted inside the wait leaves nothing to send", (await q(`SELECT count(*)::int n FROM public.zalo_homework_sends WHERE homework_id = $1`, [H_DELETED]))[0].n, 0);
const H_QUIZ = await setHw({ title: "Lesson review", submission_type: "quiz" });
await q(`INSERT INTO public.lesson_review_quizzes (homework_id) VALUES ($1)`, [H_QUIZ]);
const H_SYNC = await setHw({ title: "From Pixel Pal", due_date: null });
await q(`INSERT INTO public.stars_homework_map (stars_homework_ref, homework_id) VALUES ('pp-1', $1)`, [H_SYNC]);
const H_SYNC_DUE = await setHw({ title: "From Pixel Pal, due", due_date: nextWeek });
await q(`INSERT INTO public.stars_homework_map (stars_homework_ref, homework_id) VALUES ('pp-2', $1)`, [H_SYNC_DUE]);
// An's mum: the homework edited to a past date inside the wait.
const H_EDITED = await setHw({ title: "Edited to the past", student_ids: [AN] });
await q(`UPDATE public.homeworks SET due_date = $2 WHERE id = $1`, [H_EDITED, yesterday]);

await due();
const jobs = await claim();
eq("claim: one job per child", jobs.map((j) => j.student_name).sort(), ["An Nguyen", "Bao Tran", "Chi Tran"]);
const jBao = jobs.find((j) => j.student_name === "Bao Tran"), jAn = jobs.find((j) => j.student_name === "An Nguyen");
eq("claim: Bao's message carries every homework waiting for Bao, due date order, the undated last",
  jBao.items.map((i) => i.title), ["Workbook p. 12", "From Pixel Pal, due", "Week plan (green)"]);
eq("claim: each item's class, due date, instructions and kind", [jBao.items[0].class_name, jBao.items[0].due_date, jBao.items[0].body, jBao.items[0].kind],
  ["SKY 1", nextWeek, "Do exercises 1 to 3. Learn the five animal words.", "standard"]);
eq("claim: the chats to write to (mum and dad)", jBao.chats.map((c) => c.chat_id).sort(), ["tran-dad", "tran-mum"]);
eq("claim: the link is where the family hands homework in", jBao.link, "https://happy-class-mate.pages.dev/student/assignments");
eq("claim: the ids of every row in the message", jBao.ids.length, 3);
eq("claim: An's message has An's live homework only (not the one moved to the past)", jAn.items.map((i) => i.title), ["Workbook p. 12", "From Pixel Pal, due"]);
eq("a report's review quiz is skipped: the report's message carries it", (await q(`SELECT DISTINCT state, last_error FROM public.zalo_homework_sends WHERE homework_id = $1`, [H_QUIZ])),
  [{ state: "skipped", last_error: "A lesson report's review quiz: the report's message carries it" }]);
eq("Pixel Pal homework without a due date is skipped as maybe history", (await q(`SELECT DISTINCT state FROM public.zalo_homework_sends WHERE homework_id = $1`, [H_SYNC])).map((r) => r.state), ["skipped"]);
eq("a homework moved to a past date inside the wait is skipped", await queued(H_EDITED), ["An Nguyen:skipped"]);
eq("claim: nothing left to claim", await claim(), []);

// done: Bao's mum took it, dad removed the bot; Chi: Zalo was busy; An: refused
await svc1(`SELECT public.zalo_homework_done($1, $2, $3, '{}', NULL, false)`, [jBao.ids, [MUM], [DAD]]);
const jChi = jobs.find((j) => j.student_name === "Chi Tran");
await svc1(`SELECT public.zalo_homework_done($1, '{}', '{}', $2, 'Zalo could not be reached', true)`, [jChi.ids, [MUM]]);
await svc1(`SELECT public.zalo_homework_done($1, '{}', '{}', $2, 'Zalo answered 400', false)`, [jAn.ids, [AN_MUM]]);
eq("done: Bao sent, Chi waits for a retry, An failed with why", await queued(H1), ["An Nguyen:failed", "Bao Tran:sent", "Chi Tran:waiting"]);
eq("done: every homework in Bao's message is sent", (await q(`SELECT count(*)::int n FROM public.zalo_homework_sends WHERE student_id = $1 AND state = 'sent'`, [BAO]))[0].n, 3);
eq("done: dad is marked as having removed the bot", (await q(`SELECT blocked_at IS NOT NULL b FROM public.zalo_bot_chats WHERE id = $1`, [DAD]))[0].b, true);
eq("done: the retry waits a while", (await q(`SELECT next_try_at > now() b FROM public.zalo_homework_sends WHERE student_id = $1 AND state = 'waiting'`, [CHI]))[0].b, true);
await due();
const retry = await claim();
eq("retry: only the Zalo that still has the bot", retry.map((j) => [j.student_name, j.chats.map((c) => c.chat_id)]), [["Chi Tran", ["tran-mum"]]]);
await svc1(`SELECT public.zalo_homework_done($1, $2, '{}', '{}', NULL, false)`, [retry[0].ids, [MUM]]);
const anRow = (await q(`SELECT id FROM public.zalo_homework_sends WHERE student_id = $1 AND homework_id = $2`, [AN, H1]))[0].id;
eq("send again: an admin puts the failed one back", (await callAs(ADMIN, `SELECT public.zalo_homework_send_again($1) r`, [anRow])).r, true);
eq("send again: not one already sent", (await callAs(ADMIN, `SELECT public.zalo_homework_send_again($1) r`, [jBao.ids[0]])).r, false);
const again = await claim();
eq("send again: claimed at once", again.map((j) => j.student_name), ["An Nguyen"]);
await svc1(`SELECT public.zalo_homework_done($1, $2, '{}', '{}', NULL, false)`, [again[0].ids, [AN_MUM]]);
eq("all sent", await queued(H1), ["An Nguyen:sent", "Bao Tran:sent", "Chi Tran:sent"]);

// a child whose only Zalo is gone by the time it is claimed
const H_LATE = await setHw({ title: "Late", student_ids: [AN] });
await q(`UPDATE public.zalo_bot_chats SET blocked_at = now() WHERE id = $1`, [AN_MUM]);
await due();
eq("claim: a child with no Zalo left gets nothing", await claim(), []);
eq("…and the row says why", (await q(`SELECT state, last_error FROM public.zalo_homework_sends WHERE homework_id = $1`, [H_LATE]))[0], { state: "failed", last_error: "No Zalo is connected for this child any more" });
await q(`UPDATE public.zalo_bot_chats SET blocked_at = NULL WHERE id = $1`, [AN_MUM]);

// a child who leaves the class inside the wait
const H_LEAVE = await setHw({ title: "Before leaving", student_ids: [AN] });
await q(`UPDATE public.enrollments SET end_date = $2 WHERE student_id = $1 AND class_id = $3`, [AN, yesterday, CLS]);
await due();
await claim();
eq("a child who left inside the wait is skipped", await queued(H_LEAVE), ["An Nguyen:skipped"]);
await q(`UPDATE public.enrollments SET end_date = NULL WHERE student_id = $1 AND class_id = $2`, [AN, CLS]);

{
  const s = (await callAs(ADMIN, `SELECT public.zalo_homework_status() j`)).j;
  ok("status: sent in the last 7 days", s.sent_7d >= 5, String(s.sent_7d));
  ok("status: recent messages name the child, the homework and the class", s.recent.some((r) => r.student_name === "Bao Tran" && r.homework_title === "Workbook p. 12" && r.class_name === "SKY 1"));
}

// ---- test mode: one message per homework, to the owner only
await setBotMode("test");
const H_TEST = await setHw({ title: "Test homework" });
eq("test: every child the homework is for is queued", await queued(H_TEST), ["An Nguyen:waiting", "Bao Tran:waiting", "Chi Tran:waiting", "No Zalo:waiting"]);
await due();
const t = await claim();
eq("test: one message, the first child by name, to the owner's chat", t.map((j) => [j.student_name, j.mode, j.chats.map((c) => c.chat_id)]), [["An Nguyen", "test", ["owner-chat"]]]);
eq("test: the rest are skipped, never sent to a parent", await queued(H_TEST), ["An Nguyen:sending", "Bao Tran:test_skipped", "Chi Tran:test_skipped", "No Zalo:test_skipped"]);
await svc1(`SELECT public.zalo_homework_done($1, $2, '{}', '{}', NULL, false)`, [t[0].ids, [OWNER]]);
eq("test: marked as a test", (await queued(H_TEST))[0], "An Nguyen:test_sent");

// ---- switching the mode, turning the notices off
const H_SWITCH = await setHw({ title: "Waiting at the switch", student_ids: [AN] });
await setBotMode("on");
eq("a mode switch expires what waited", await queued(H_SWITCH), ["An Nguyen:expired"]);
const H_TOFF = await setHw({ title: "Waiting when switched off", student_ids: [AN] });
const s2 = (await callAs(ADMIN, `SELECT public.zalo_homework_set($1) j`, [false])).j;
eq("admin: notices off", s2.enabled, false);
eq("off: what waited is expired", await queued(H_TOFF), ["An Nguyen:expired"]);
const H_NONE = await setHw({ title: "While notices are off" });
eq("off: nothing is queued", await queued(H_NONE), []);
eq("off: nothing to claim", await claim(), []);
refused("admin: the wait has limits", await tryAs(ADMIN, `SELECT public.zalo_homework_set(NULL, $1)`, [500]), /0 to 120/);
const s3 = (await callAs(ADMIN, `SELECT public.zalo_homework_set($1, $2) j`, [true, 0])).j;
eq("admin: on again with no wait", [s3.enabled, s3.delay_minutes], [true, 0]);
const H_NOW = await setHw({ title: "No wait", student_ids: [AN] });
eq("no wait: claimed at once", (await claim()).map((j) => j.items.map((i) => i.title)), [["No wait"]]);

// ---- setting homework never fails because of Zalo
await q(`ALTER TABLE public.zalo_homework_sends ADD CONSTRAINT zz_test_refuse CHECK (false) NOT VALID`);
let insertErr = null, H_BROKEN = null;
try { H_BROKEN = await setHw({ title: "Queue refusing" }); } catch (e) { insertErr = e.message; }
ok("setting homework still works when the queue refuses", insertErr === null, insertErr ?? "");
eq("…and nothing was queued for it", (await q(`SELECT count(*)::int n FROM public.zalo_homework_sends WHERE homework_id = $1`, [H_BROKEN]))[0].n, 0);
await q(`ALTER TABLE public.zalo_homework_sends DROP CONSTRAINT zz_test_refuse`);
void H_NOW;

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
