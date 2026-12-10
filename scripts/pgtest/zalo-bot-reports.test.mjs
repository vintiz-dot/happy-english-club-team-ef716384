// Lesson reports to parents on Zalo by the school's free Zalo Bot:
// supabase/migrations/20261210180000_zalo_bot_reports.sql (owner, 10 Dec 2026). Runs on top of the child's secret
// link (20261209200000), the phone alerts (20261209230000) and the sign-up from the link with the report's clips
// (20261210170000).
//
// Holds:
//   - it installs, and a second time; anon and a signed-in family read none of its tables and call none of the
//     service or admin functions; an admin reads the lists but never a bot's token or secret;
//   - the page's card: nothing while off or in test, or with no bot connected; on: the child's 8-digit code (the
//     same each time), the bot's name and link, how many Zalo are connected; a link that is not on one of Zalo's
//     two addresses (zalo.me, bot.zaloplatforms.com) is refused, by the function and by the table;
//   - a parent's message: the code (typed plain, with a space, inside a sentence) connects the chat to the child AND
//     the child's brothers and sisters; a child without a family alone; a wrong code counts, the fifth locks for 24
//     hours, a right one clears the count; a seventh Zalo for one child is "full"; STOP disconnects; chatter gets the
//     help text once in 12 hours; a phone number in a sentence is not a code;
//   - a new link for a child: the old code is dead and the Zalo connected through it stop getting that child;
//   - the queue: off queues nothing; test queues every child and sends the first per lesson to the owner's chat; on
//     queues only a child with a Zalo connected, old lessons never; a re-approval does not queue twice;
//   - claim and done: the chats to write to, the report's link, points and clips; sent, retry, failed; a chat Zalo
//     will not deliver to is marked and left out, and comes back when the person writes again;
//   - admin: status, the name and link, "This is me", the mode's guards, disconnecting a chat, send again.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGS = process.argv.slice(2);
const ZALO = MIGS.find((f) => f.includes("zalo_lesson_reports"));
const PUSH = MIGS.find((f) => f.includes("parent_push_alerts"));
const SIGNUP = MIGS.find((f) => f.includes("parent_link_signup"));
const MINE_FILE = MIGS.find((f) => f.includes("zalo_bot_reports"));
const LINK_FILE = MIGS.find((f) => f.includes("zalo_bot_link"));
if (!ZALO || !PUSH || !SIGNUP || !MINE_FILE || !LINK_FILE) {
  console.log("usage: zalo-bot-reports.test.mjs <zalo_lesson_reports.sql> <parent_push_alerts.sql> <parent_link_signup.sql> <zalo_bot_reports.sql> <zalo_bot_link.sql>");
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
  GRANT SELECT ON ALL TABLES IN SCHEMA public TO authenticated;
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const TEACHER = "22222222-2222-2222-2222-222222222222";
const U_FAMILY = "33333333-3333-3333-3333-333333333333";

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${TEACHER}', 'teacher'), ('${U_FAMILY}', 'student')`);
await db.exec(readFileSync(ZALO, "utf8"));
await db.exec(readFileSync(PUSH, "utf8"));
await db.exec(readFileSync(SIGNUP, "utf8"));
const MINE = readFileSync(MINE_FILE, "utf8");
{
  let a = null, b = null;
  try { await db.exec(MINE); } catch (e) { a = e.message; }
  try { await db.exec(MINE); } catch (e) { b = e.message; }
  ok("installs", a === null, a ?? "");
  ok("installs a second time", b === null, b ?? "");
}
// The bot's real link (20261210190000): Zalo's bot address is allowed beside zalo.me.
{
  const LINK = readFileSync(LINK_FILE, "utf8");
  let a = null, b = null;
  try { await db.exec(LINK); } catch (e) { a = e.message; }
  try { await db.exec(LINK); } catch (e) { b = e.message; }
  ok("the link change installs", a === null, a ?? "");
  ok("the link change installs a second time", b === null, b ?? "");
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

const today = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::text d`))[0].d;
const longAgo = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 30)::text d`))[0].d;
const lastYear = (await q(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 400)::text d`))[0].d;
const [{ id: CLS }] = await q(`INSERT INTO public.classes (name) VALUES ('SKY 1') RETURNING id`);
const [{ id: F1 }] = await q(`INSERT INTO public.families (name) VALUES ('Tran') RETURNING id`);
const [{ id: BAO }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Bao Tran') RETURNING id`, [F1]);
const [{ id: CHI }] = await q(`INSERT INTO public.students (family_id, full_name) VALUES ($1, 'Chi Tran') RETURNING id`, [F1]);
const [{ id: LEFT }] = await q(`INSERT INTO public.students (family_id, full_name, is_active) VALUES ($1, 'Left Tran', false) RETURNING id`, [F1]);
const [{ id: AN }] = await q(`INSERT INTO public.students (full_name) VALUES ('An Nguyen') RETURNING id`);
const [{ id: DUNG }] = await q(`INSERT INTO public.students (full_name) VALUES ('Dung Le') RETURNING id`);
for (const s of [BAO, CHI, AN, DUNG]) await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, $3)`, [s, CLS, lastYear]);

const tokenOf = async (student) => (await svc1(`SELECT public.report_parent_link_token($1) t`, [student])).t;
const T_BAO = await tokenOf(BAO), T_AN = await tokenOf(AN), T_DUNG = await tokenOf(DUNG);
const card = async (t) => (await callAs(null, `SELECT public.parent_link_zalo($1) j`, [t], "anon")).j;
const say = async (chat, text, bot = 1, name = "Parent") => (await svc1(`SELECT public.zalo_bot_message($1::smallint, $2, $3, $4) j`, [bot, chat, name, text])).j;
const status = async () => (await callAs(ADMIN, `SELECT public.zalo_bot_status() j`)).j;
const setMode = (m) => tryAs(ADMIN, `SELECT public.zalo_bot_set_mode($1)`, [m]);
const connectBot = (id, name = null, link = null) => q(`UPDATE public.zalo_bots SET token = $2, secret = $3, display_name = $4, share_link = $5, connected_at = now() WHERE id = $1`,
  [id, `1234567890:token-of-bot-${id}`, `secret-of-bot-${id}-0123456789`, name, link]);

// ---- who may read and call what
for (const t of ["zalo_bots", "zalo_bot_settings", "zalo_bot_usage", "zalo_bot_chats", "zalo_bot_links", "zalo_bot_sends"]) {
  refused(`anon cannot read ${t}`, await tryAs(null, `SELECT * FROM public.${t}`, [], "anon"), /permission denied/);
}
for (const t of ["zalo_bots", "zalo_bot_settings", "zalo_bot_usage"]) {
  refused(`a signed-in family cannot read ${t}`, await tryAs(U_FAMILY, `SELECT * FROM public.${t}`, []), /permission denied/);
  refused(`even an admin cannot read ${t} (tokens stay on the server)`, await tryAs(ADMIN, `SELECT * FROM public.${t}`, []), /permission denied/);
}
for (const t of ["zalo_bot_chats", "zalo_bot_links", "zalo_bot_sends"]) {
  refused(`a signed-in family cannot write ${t}`, await tryAs(U_FAMILY, `DELETE FROM public.${t}`, []), /permission denied/);
}
for (const [fn, args] of [
  ["zalo_bot_message(1::smallint, $1, $2, $3)", ["chat", "name", "hello"]],
  ["zalo_bot_claim($1)", [5]],
  ["zalo_bot_done($1, '{}', '{}', '{}')", [ADMIN]],
  ["zalo_bot_count(1::smallint, $1)", [1]],
  ["zalo_bot__code($1)", [BAO]],
  ["zalo_bot__open_bot()", []],
]) {
  refused(`anon cannot call ${fn.split("(")[0]}`, await tryAs(null, `SELECT public.${fn}`, args, "anon"), /permission denied/);
  refused(`a signed-in family cannot call ${fn.split("(")[0]}`, await tryAs(U_FAMILY, `SELECT public.${fn}`, args), /permission denied/);
}
for (const [fn, args] of [
  ["zalo_bot_status()", []],
  ["zalo_bot_set_mode($1)", ["on"]],
  ["zalo_bot_save(1::smallint, $1, $2)", ["Bot X", ""]],
  ["zalo_bot_set_test_chat($1)", [ADMIN]],
  ["zalo_bot_forget_chat($1)", [ADMIN]],
  ["zalo_bot_send_again($1)", [ADMIN]],
]) {
  refused(`anon cannot call ${fn.split("(")[0]}`, await tryAs(null, `SELECT public.${fn}`, args, "anon"), /permission denied/);
  refused(`a teacher cannot call ${fn.split("(")[0]}`, await tryAs(TEACHER, `SELECT public.${fn}`, args), /Only an admin/);
  refused(`a family cannot call ${fn.split("(")[0]}`, await tryAs(U_FAMILY, `SELECT public.${fn}`, args), /Only an admin/);
}

// ---- before any bot: nothing to turn on, no card
{
  const s = await status();
  eq("status: off, three empty bot slots", [s.mode, s.bots.length, s.bots.map((b) => b.connected)], ["off", 3, [false, false, false]]);
  ok("status never carries a token or a secret", !/token-of-bot|secret-of-bot|"token"|"secret"/.test(JSON.stringify(s)));
  refused("mode: test needs a bot", await setMode("test"), /Connect a bot first/);
  refused("mode: on needs a bot", await setMode("on"), /Connect a bot first/);
  refused("mode: an unknown word", await setMode("loud"), /off, test or on/);
  eq("card: off shows nothing", await card(T_BAO), { on: false });
  refused("card: a wrong link", await tryAs(null, `SELECT public.parent_link_zalo($1)`, ["0".repeat(32)], "anon"), /Link not found/);
}

await connectBot(1);
refused("mode: test needs the owner's own chat", await setMode("test"), /This is me/);
eq("a message before anything is on is still kept (the owner says hello)", (await say("owner-chat", "hello", 1, "V")).reply, "help");
const OWNER_CHAT = (await q(`SELECT id FROM public.zalo_bot_chats WHERE chat_id = 'owner-chat'`))[0].id;
refused("this is me: a chat that never wrote", await tryAs(ADMIN, `SELECT public.zalo_bot_set_test_chat($1)`, [ADMIN]), /has not written/);
eq("this is me", (await callAs(ADMIN, `SELECT public.zalo_bot_set_test_chat($1) j`, [OWNER_CHAT])).j.test_chat, { id: OWNER_CHAT, name: "V", bot: 1 });
eq("mode: test", await setMode("test"), null);
eq("card: test shows nothing to parents", await card(T_BAO), { on: false });
eq("mode: on", await setMode("on"), null);

// ---- the page's card
const c1 = await card(T_BAO);
ok("card: on, with an 8-digit code that does not start with 0", c1.on === true && /^[1-9][0-9]{7}$/.test(c1.code), JSON.stringify(c1));
eq("card: the default name, no link, nobody connected", [c1.bot_name, c1.bot_link, c1.connected], ["Bot Happy English Club", null, 0]);
eq("card: the same code the next time", (await card(T_BAO)).code, c1.code);
const CODE_BAO = c1.code, CODE_AN = (await card(T_AN)).code, CODE_DUNG = (await card(T_DUNG)).code;
ok("card: each child has their own code", new Set([CODE_BAO, CODE_AN, CODE_DUNG]).size === 3);
refused("save: a link that is not Zalo's", await tryAs(ADMIN, `SELECT public.zalo_bot_save(1::smallint, $1, $2)`, ["Bot HEC", "https://evil.example/x"]), /Deeplink/);
refused("save: a look-alike of Zalo's bot address", await tryAs(ADMIN, `SELECT public.zalo_bot_save(1::smallint, $1, $2)`, ["Bot HEC", "https://bot.zaloplatforms.com.evil.example/bots/1"]), /Deeplink/);
refused("save: Zalo's address inside another address", await tryAs(ADMIN, `SELECT public.zalo_bot_save(1::smallint, $1, $2)`, ["Bot HEC", "https://evil.example/https://bot.zaloplatforms.com/bots/1"]), /Deeplink/);
// The link Zalo really gives a bot (Zalo Bot Manager > Thông tin > Chia sẻ > Deeplink), seen on the school's first bot.
eq("save: the bot's Deeplink", await tryAs(ADMIN, `SELECT public.zalo_bot_save(1::smallint, $1, $2)`, ["Bot HEC", "https://bot.zaloplatforms.com/bots/1590000000000000001"]), null);
eq("card: the Deeplink", (await card(T_BAO)).bot_link, "https://bot.zaloplatforms.com/bots/1590000000000000001");
refused("the table itself refuses another address", await (async () => { try { await db.query(`UPDATE public.zalo_bots SET share_link = 'https://evil.example/x' WHERE id = 1`); return null; } catch (e) { return e.message; } })(), /zalo_bots_share_link_check/);
eq("save: the name and link", await tryAs(ADMIN, `SELECT public.zalo_bot_save(1::smallint, $1, $2)`, ["Bot HEC", "https://zalo.me/s/bot-hec"]), null);
eq("card: the saved name and link", [(await card(T_BAO)).bot_name, (await card(T_BAO)).bot_link], ["Bot HEC", "https://zalo.me/s/bot-hec"]);

// ---- a parent's message
eq("chatter: the help text", await say("tran-mum", "Xin chào"), { reply: "help", send: true, names: [] });
eq("chatter again within 12 hours: nothing is sent", (await say("tran-mum", "alo?")).send, false);
eq("a phone number in a sentence is not a code", (await say("tran-mum", "gọi tôi 0912345678 nhé")).reply, "help");
eq("six digits are not a code either (no try is counted)", [(await say("tran-mum", "123456")).reply, (await q(`SELECT wrong_tries FROM public.zalo_bot_chats WHERE chat_id = 'tran-mum'`))[0].wrong_tries], ["help", 0]);
eq("a wrong code: counted, 4 tries left", await say("tran-mum", "99999999"), { reply: "wrong", send: true, left: 4, names: [] });
eq("the right code connects the child and the sibling (not the one who left)", await say("tran-mum", CODE_BAO), { reply: "linked", send: true, names: ["Bao Tran", "Chi Tran"] });
eq("a right code clears the count", (await q(`SELECT wrong_tries FROM public.zalo_bot_chats WHERE chat_id = 'tran-mum'`))[0].wrong_tries, 0);
eq("the code with a space, inside a sentence", (await say("tran-dad", `Mã của con là ${CODE_BAO.slice(0, 4)} ${CODE_BAO.slice(4)} ạ`)).reply, "linked");
eq("card: two Zalo connected", (await card(T_BAO)).connected, 2);
eq("the same code again changes nothing", [(await say("tran-mum", CODE_BAO)).reply, (await q(`SELECT count(*)::int n FROM public.zalo_bot_links WHERE student_id = $1`, [BAO]))[0].n], ["linked", 2]);
eq("chatter from a connected Zalo names the children", (await say("tran-dad", "cảm ơn")).reply, "help_linked");
eq("a child without a family: alone", (await say("an-mum", CODE_AN)).names, ["An Nguyen"]);
eq("a second family's code on the same Zalo adds that child", (await say("an-mum", CODE_BAO)).names, ["An Nguyen", "Bao Tran", "Chi Tran"]);
await say("an-mum", "DỪNG");
eq("STOP: no child any more", (await q(`SELECT count(*)::int n FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat WHERE c.chat_id = 'an-mum'`))[0].n, 0);
eq("STOP in English, with a full stop", (await say("an-mum", "Stop.")).reply, "stopped");
eq("after STOP the code connects again", (await say("an-mum", CODE_AN)).names, ["An Nguyen"]);

// five wrong codes lock for 24 hours; a right code does not get through the lock
for (let i = 1; i <= 4; i++) await say("guesser", String(10000000 + i));
eq("the fifth wrong code locks", (await say("guesser", "10000005")).reply, "locked");
eq("locked: even a right code is refused", (await say("guesser", CODE_AN)).reply, "locked");
eq("locked: nothing was connected", (await q(`SELECT count(*)::int n FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat WHERE c.chat_id = 'guesser'`))[0].n, 0);
{
  const s = await status();
  ok("status: the locked chat is marked", s.chats.find((c) => c.name === "Parent" && c.locked) !== undefined);
  const g = (await q(`SELECT id FROM public.zalo_bot_chats WHERE chat_id = 'guesser'`))[0].id;
  await callAs(ADMIN, `SELECT public.zalo_bot_forget_chat($1)`, [g]);
  eq("unlocked by the admin: the right code works", (await say("guesser", CODE_DUNG)).reply, "linked");
  await callAs(ADMIN, `SELECT public.zalo_bot_forget_chat($1)`, [g]);
  eq("disconnected by the admin: no child", (await q(`SELECT count(*)::int n FROM public.zalo_bot_links WHERE chat = $1`, [g]))[0].n, 0);
}
// at most 6 Zalo per child
for (let i = 1; i <= 6; i++) await say(`dung-${i}`, CODE_DUNG);
eq("six Zalo for one child", (await q(`SELECT count(*)::int n FROM public.zalo_bot_links WHERE student_id = $1`, [DUNG]))[0].n, 6);
eq("the seventh is told it is full", (await say("dung-7", CODE_DUNG)).reply, "full");
eq("a message for a bot that does not exist", (await svc1(`SELECT public.zalo_bot_message(9::smallint, 'x', 'y', 'z') j`)).j.reply, "none");

// ---- a new link for a child: the code and its Zalo go
{
  await callAs(ADMIN, `SELECT public.report_parent_link_renew($1)`, [AN]);
  eq("new link: An's Zalo no longer gets An", (await q(`SELECT count(*)::int n FROM public.zalo_bot_links WHERE student_id = $1`, [AN]))[0].n, 0);
  eq("new link: the old code is a wrong code", (await say("an-mum", CODE_AN)).reply, "wrong");
  const again = await card(await tokenOf(AN));
  ok("new link: the page shows a new code", again.on && again.code !== CODE_AN, JSON.stringify(again));
  eq("new link: other children keep theirs", (await card(T_BAO)).connected, 2);
  eq("new link: the new code connects", (await say("an-mum", again.code)).names, ["An Nguyen"]);
}

// ---- the queue
const lesson = async (date, kids, title = "Animals around us") => {
  const [{ id: ses }] = await q(`INSERT INTO public.sessions (class_id, date) VALUES ($1, $2) RETURNING id`, [CLS, date]);
  const [{ id: rep }] = await q(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, approved_by) VALUES ($1, $2, $3, $4) RETURNING id`,
    [ses, CLS, JSON.stringify({ lesson: { title, title_vi: "Những con vật quanh ta" } }), TEACHER]);
  for (const [k, part] of kids) await q(`INSERT INTO public.lesson_report_students (report_id, student_id, part) VALUES ($1, $2, $3)`, [rep, k, JSON.stringify(part)]);
  return { ses, rep };
};
const queued = async (rep) => (await q(`SELECT s.full_name, x.state FROM public.zalo_bot_sends x JOIN public.students s ON s.id = x.student_id WHERE x.report_id = $1 ORDER BY s.full_name`, [rep])).map((r) => `${r.full_name}:${r.state}`);
const claim = async () => (await svc1(`SELECT public.zalo_bot_claim(20) j`)).j;

const [{ id: NOZALO }] = await q(`INSERT INTO public.students (full_name) VALUES ('No Zalo') RETURNING id`);
const L1 = await lesson(today, [[BAO, { points: 7 }], [CHI, { points: 0 }], [NOZALO, {}]]);
eq("on: only children with a Zalo connected are queued", await queued(L1.rep), ["Bao Tran:waiting", "Chi Tran:waiting"]);
const OLD = await lesson(longAgo, [[BAO, {}]]);
eq("on: a lesson of a month ago is not news", await queued(OLD.rep), []);
await q(`DELETE FROM public.lesson_report_students WHERE report_id = $1`, [L1.rep]);
for (const k of [BAO, CHI]) await q(`INSERT INTO public.lesson_report_students (report_id, student_id, part) VALUES ($1, $2, '{"points": 7}')`, [L1.rep, k]);
eq("a re-approval does not queue twice", (await q(`SELECT count(*)::int n FROM public.zalo_bot_sends WHERE report_id = $1`, [L1.rep]))[0].n, 2);

// a class clip the family may see is counted in the message
await q(`INSERT INTO public.lesson_monitor_child_consents VALUES ($1, 'granted')`, [BAO]);
await q(`INSERT INTO public.class_highlights (class_id, session_id, storage_path, title, student_ids, status, duration_seconds) VALUES ($1, $2, 'x/bao.mp4', 'Bao sings', $3, 'approved', 40)`, [CLS, L1.ses, [BAO]]);
await q(`INSERT INTO public.class_highlights (class_id, session_id, storage_path, title, student_ids, status, duration_seconds) VALUES ($1, $2, 'x/chi.mp4', 'Chi reads', $3, 'approved', 30)`, [CLS, L1.ses, [CHI]]);

const jobs = await claim();
eq("claim: both children, oldest first", jobs.map((j) => j.student_name).sort(), ["Bao Tran", "Chi Tran"]);
const jBao = jobs.find((j) => j.student_name === "Bao Tran"), jChi = jobs.find((j) => j.student_name === "Chi Tran");
eq("claim: the chats to write to (mum and dad)", jBao.chats.map((c) => c.chat_id).sort(), ["tran-dad", "tran-mum"]);
eq("claim: class, date, Vietnamese title, points, clips, mode", [jBao.class_name, jBao.lesson_date, jBao.lesson_title, jBao.points, jBao.clips, jBao.mode], ["SKY 1", today, "Những con vật quanh ta", 7, 1, "on"]);
eq("claim: a clip naming a child without recording consent is not counted, for anyone", [jBao.clips, jChi.clips], [1, 1]);
eq("claim: the link is the child's page", jBao.link, `https://happy-class-mate.pages.dev/r/${T_BAO}`);
eq("claim: nothing left to claim", await claim(), []);
// Bao: mum took it, dad removed the bot. Chi: Zalo was busy.
const mum = jBao.chats.find((c) => c.chat_id === "tran-mum").id, dad = jBao.chats.find((c) => c.chat_id === "tran-dad").id;
await svc1(`SELECT public.zalo_bot_done($1, $2, $3, '{}', NULL, false)`, [jBao.id, [mum], [dad]]);
await svc1(`SELECT public.zalo_bot_done($1, '{}', '{}', $2, 'Zalo could not be reached', true)`, [jChi.id, [mum, dad]]);
eq("done: sent to one Zalo; the other waits for a retry", await queued(L1.rep), ["Bao Tran:sent", "Chi Tran:waiting"]);
eq("done: dad is marked as having removed the bot", (await q(`SELECT blocked_at IS NOT NULL b FROM public.zalo_bot_chats WHERE id = $1`, [dad]))[0].b, true);
eq("card: one Zalo connected now", (await card(T_BAO)).connected, 1);
await q(`UPDATE public.zalo_bot_sends SET next_try_at = now() WHERE report_id = $1 AND state = 'waiting'`, [L1.rep]);
const retry = await claim();
eq("retry: only the Zalo that still has the bot", retry.map((j) => j.chats.map((c) => c.chat_id)), [["tran-mum"]]);
await svc1(`SELECT public.zalo_bot_done($1, '{}', '{}', $2, 'Zalo answered 400', false)`, [retry[0].id, [mum]]);
eq("done: a refusal that is not passing fails with why", (await q(`SELECT state, last_error FROM public.zalo_bot_sends WHERE id = $1`, [retry[0].id]))[0], { state: "failed", last_error: "Zalo answered 400" });
eq("send again: an admin puts it back", (await callAs(ADMIN, `SELECT public.zalo_bot_send_again($1) r`, [retry[0].id])).r, true);
eq("send again: not for one already sent", (await callAs(ADMIN, `SELECT public.zalo_bot_send_again($1) r`, [jBao.id])).r, false);
const third = await claim();
await svc1(`SELECT public.zalo_bot_done($1, $2, '{}', '{}', NULL, false)`, [third[0].id, [mum]]);
eq("sent the second time", await queued(L1.rep), ["Bao Tran:sent", "Chi Tran:sent"]);
eq("dad writes to the bot again: he is back", [(await say("tran-dad", "alo")).reply, (await card(T_BAO)).connected], ["help_linked", 2]);

// the month's count
await svc1(`SELECT public.zalo_bot_count(1::smallint, 3)`);
await svc1(`SELECT public.zalo_bot_count(1::smallint, 2)`);
{
  const s = await status();
  const b1 = s.bots.find((b) => b.id === 1);
  eq("status: the month's messages add up", b1.month_messages, 5);
  ok("status: people on the bot are counted, the blocked left out", b1.people === (await q(`SELECT count(*)::int n FROM public.zalo_bot_chats WHERE bot = 1 AND blocked_at IS NULL`))[0].n);
  eq("status: sent in the last 7 days", s.sent_7d, 2);
  ok("status: children connected", s.children_connected >= 3 && s.children >= 5, `${s.children_connected} of ${s.children}`);
  ok("status: the chat list names each chat's children", s.chats.find((c) => c.children.includes("Bao Tran")) !== undefined);
  ok("status still carries no token or secret", !/token-of-bot|secret-of-bot/.test(JSON.stringify(s)));
}

// ---- test mode: one message per lesson, to the owner only
eq("mode: back to test", await setMode("test"), null);
const L2 = await lesson(today, [[CHI, {}], [BAO, {}], [NOZALO, {}]], "Second lesson");
eq("test: every child of the lesson is queued", await queued(L2.rep), ["Bao Tran:waiting", "Chi Tran:waiting", "No Zalo:waiting"]);
const t = await claim();
eq("test: one message, the first child by name, to the owner's chat", t.map((j) => [j.student_name, j.mode, j.chats.map((c) => c.chat_id)]), [["Bao Tran", "test", ["owner-chat"]]]);
eq("test: the rest are skipped, never sent to a parent", await queued(L2.rep), ["Bao Tran:sending", "Chi Tran:test_skipped", "No Zalo:test_skipped"]);
await svc1(`SELECT public.zalo_bot_done($1, $2, '{}', '{}', NULL, false)`, [t[0].id, [OWNER_CHAT]]);
eq("test: marked as a test", (await queued(L2.rep))[0], "Bao Tran:test_sent");

// switching mode does not send what waited under the old one
const L3 = await lesson(today, [[BAO, {}]], "Third lesson");
eq("mode: off", await setMode("off"), null);
eq("off: what waited is expired, not sent later", await queued(L3.rep), ["Bao Tran:expired"]);
const L4 = await lesson(today, [[BAO, {}]], "Fourth lesson");
eq("off: nothing is queued", await queued(L4.rep), []);
eq("off: nothing to claim", await claim(), []);

// ---- a second bot takes new parents when the first is full
await setMode("on");
await connectBot(2, "Bot HEC 2");
await q(`INSERT INTO public.zalo_bot_chats (bot, chat_id) SELECT 1, 'filler-' || g FROM generate_series(1, 48) g`);
const [{ id: NEWKID }] = await q(`INSERT INTO public.students (full_name) VALUES ('New Kid') RETURNING id`);
eq("a new family is pointed to the bot with room", (await card(await tokenOf(NEWKID))).bot_name, "Bot HEC 2");
eq("a connected family keeps its own bot", (await card(T_BAO)).bot_name, "Bot HEC");
await q(`UPDATE public.zalo_bots SET token = NULL, secret = NULL WHERE id = 2`);
eq("no bot with room: no card for a new family", await card(await tokenOf(NEWKID)), { on: false });

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
