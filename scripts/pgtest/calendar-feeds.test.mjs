// Calendar sync (owner, 11 Dec 2026): supabase/migrations/20261212030000_calendar_feeds.sql.
//
// Holds:
//   - it installs, and a second time; nobody reads the table; anon calls nothing; a signed-in person cannot call the
//     reader (only the edge function can);
//   - a link: "look" never makes one; "make" makes one and keeps it; "reset" gives a new address and the old one is
//     dead; "stop" removes it; the words' language is kept; a class's link only for its teacher, its assistant or an
//     admin;
//   - a class's link: that class's lessons inside the window, a cancelled lesson marked, homework set for the whole
//     class only, and never a child's name;
//   - a person's link: a family sees its own children's lessons (enrolled that day, not on a break) and homework,
//     names only when it has more than one child; a teacher sees the lessons they teach (a lesson another teacher
//     covers is the other teacher's), an assistant the class's, an admin all; a stranger nothing;
//   - what a link shows is worked out at each read: a teacher taken off a class, a child who left, lose the lessons;
//   - the page's own look at the file is not counted as a calendar app's read.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MINE_FILE = process.argv.slice(2).find((f) => f.includes("calendar_feeds"));
if (!MINE_FILE) {
  console.log("usage: calendar-feeds.test.mjs <calendar_feeds.sql>");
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
  CREATE TABLE public.families (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, primary_user_id uuid);
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), family_id uuid REFERENCES public.families(id),
    full_name text NOT NULL, is_active boolean NOT NULL DEFAULT true, linked_user_id uuid, secondary_user_id uuid);
  -- As in 20261113130000_classmate_rows_private.sql.
  CREATE FUNCTION public.is_family_student(_student_id uuid, _user_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT _student_id IS NOT NULL AND _user_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.students s WHERE s.id = _student_id
         AND (s.linked_user_id = _user_id OR s.secondary_user_id = _user_id
              OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = s.family_id AND f.primary_user_id = _user_id)
              OR (s.family_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.students sibling
                    WHERE sibling.family_id = s.family_id AND (sibling.linked_user_id = _user_id OR sibling.secondary_user_id = _user_id))))) $f$;
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
    default_teacher_id uuid REFERENCES public.teachers(id), is_active boolean NOT NULL DEFAULT true);
  CREATE TYPE public.session_status AS ENUM ('Scheduled', 'Held', 'Canceled');
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    date date NOT NULL, start_time time NOT NULL DEFAULT '17:30', end_time time NOT NULL DEFAULT '19:00',
    status public.session_status NOT NULL DEFAULT 'Scheduled', teacher_id uuid REFERENCES public.teachers(id),
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz DEFAULT now());
  CREATE TABLE public.session_participants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES public.sessions(id),
    participant_type text NOT NULL, teacher_id uuid, teaching_assistant_id uuid REFERENCES public.teaching_assistants(id));
  CREATE TABLE public.class_teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes(id),
    teaching_assistant_id uuid NOT NULL REFERENCES public.teaching_assistants(id));
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid,
    start_date date NOT NULL, end_date date, allowed_days integer[]);
  CREATE FUNCTION public.student_enrolled_on(p_student uuid, p_class uuid, p_date date) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.enrollments e WHERE e.student_id = p_student AND e.class_id = p_class
      AND e.start_date <= p_date AND (e.end_date IS NULL OR e.end_date >= p_date)
      AND (e.allowed_days IS NULL OR cardinality(e.allowed_days) = 0 OR EXTRACT(DOW FROM p_date)::int = ANY (e.allowed_days))) $f$;
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT EXISTS (SELECT 1 FROM public.classes c JOIN public.teachers t ON t.id = c.default_teacher_id
                    WHERE c.id = $2 AND t.user_id = $1)
        OR EXISTS (SELECT 1 FROM public.class_teaching_assistants ca JOIN public.teaching_assistants a ON a.id = ca.teaching_assistant_id
                    WHERE ca.class_id = $2 AND a.user_id = $1) $f$;
  GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated;
  CREATE TABLE public.pause_windows (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, class_id uuid NOT NULL,
    from_date date NOT NULL, to_date date NOT NULL);
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL, title text NOT NULL,
    body text, due_date date, student_ids uuid[], created_at timestamptz NOT NULL DEFAULT now());
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111";
const U_VIC = "22222222-2222-2222-2222-222222222222";    // teaches Venus
const U_CLAY = "33333333-3333-3333-3333-333333333333";   // teaches Stars
const U_TA = "44444444-4444-4444-4444-444444444444";     // Venus's assistant
const U_MOM = "55555555-5555-5555-5555-555555555555";    // An (Venus) and Bao (Stars)
const U_ONE = "66666666-6666-6666-6666-666666666666";    // Chi (Venus), the child's own login
const U_NOBODY = "77777777-7777-7777-7777-777777777777"; // an account with no child and no class

const db = new PGlite();
await db.exec(PRELUDE);
await db.exec(`INSERT INTO public.user_roles VALUES ('${ADMIN}', 'admin'), ('${U_VIC}', 'teacher'), ('${U_CLAY}', 'teacher'), ('${U_TA}', 'teacher'),
  ('${U_MOM}', 'student'), ('${U_ONE}', 'student'), ('${U_NOBODY}', 'student')`);
const CLOSED_FILE = process.argv.slice(2).find((f) => f.includes("closed_days"));
if (!CLOSED_FILE) { console.log("usage: calendar-feeds.test.mjs <calendar_feeds.sql> <closed_days.sql>\n0 passed, 1 failed"); process.exit(1); }
const MINE = readFileSync(MINE_FILE, "utf8") + "\n" + readFileSync(CLOSED_FILE, "utf8");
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
const callAs = async (uid, s, p, role) => (await as(uid, () => db.query(s, p), role)).rows[0];
const get = async (uid, cls = null, action = "look", lang = null) => (await callAs(uid, `SELECT public.calendar_feed_get($1, $2, $3) j`, [cls, action, lang])).j;
const read = async (token, count = true) => (await callAs(null, `SELECT public.calendar_feed_read($1, $2) j`, [token, count], "service_role")).j;
const mine = async (uid) => (await callAs(uid, `SELECT public.calendar_feed_mine() j`)).j;

const one = async (s) => (await q(s))[0];
const D = async (n) => (await one(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + (${n}))::text d`)).d;
const today = await D(0), tomorrow = await D(1), in2 = await D(2), in3 = await D(3), in5 = await D(5), in7 = await D(7), in9 = await D(9);
const lastWeek = await D(-7), longAgo = await D(-400), tooOld = await D(-31), tooFar = await D(181), edgeOld = await D(-30), edgeFar = await D(180);

const [{ id: T_VIC }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES (' VICTOR ', $1) RETURNING id`, [U_VIC]);
const [{ id: T_CLAY }] = await q(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Clayton', $1) RETURNING id`, [U_CLAY]);
const [{ id: A_TA }] = await q(`INSERT INTO public.teaching_assistants (full_name, user_id) VALUES ('Thu', $1) RETURNING id`, [U_TA]);
const [{ id: VENUS }] = await q(`INSERT INTO public.classes (name, default_teacher_id) VALUES (' Venus ', $1) RETURNING id`, [T_VIC]);
const [{ id: STARS }] = await q(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Stars', $1) RETURNING id`, [T_CLAY]);
const [{ id: CLOSED }] = await q(`INSERT INTO public.classes (name, default_teacher_id, is_active) VALUES ('Old class', $1, false) RETURNING id`, [T_VIC]);
await q(`INSERT INTO public.class_teaching_assistants (class_id, teaching_assistant_id) VALUES ($1, $2)`, [VENUS, A_TA]);

const [{ id: FAM }] = await q(`INSERT INTO public.families (name, primary_user_id) VALUES ('Nguyen', $1) RETURNING id`, [U_MOM]);
const kid = async (name, cls, extra = {}) => {
  const [{ id }] = await q(`INSERT INTO public.students (full_name, family_id, linked_user_id, is_active) VALUES ($1, $2, $3, true) RETURNING id`,
    [name, extra.family ?? null, extra.login ?? null]);
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date, allowed_days) VALUES ($1, $2, $3, $4, $5)`,
    [id, cls, extra.start ?? longAgo, extra.end ?? null, extra.days ?? null]);
  return id;
};
const AN = await kid("An Nguyen", VENUS, { family: FAM });
const BAO = await kid(" Bao Nguyen ", STARS, { family: FAM });
const CHI = await kid("Chi Le", VENUS, { login: U_ONE });
await q(`INSERT INTO public.pause_windows (student_id, class_id, from_date, to_date) VALUES ($1, $2, $3, $4)`, [AN, VENUS, in5, in5]);

const lesson = async (cls, date, extra = {}) =>
  (await q(`INSERT INTO public.sessions (class_id, date, start_time, end_time, status, teacher_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [cls, date, extra.start ?? "17:30", extra.end ?? "19:00", extra.status ?? "Scheduled", extra.teacher ?? null]))[0].id;
const V_OLD = await lesson(VENUS, lastWeek, { status: "Held" });
const V_TODAY = await lesson(VENUS, today);
const V_COVER = await lesson(VENUS, in3, { teacher: T_CLAY });           // Clayton covers Venus that day
const V_PAUSE = await lesson(VENUS, in5);                                 // An is on a break that day
const V_OFF = await lesson(VENUS, in7, { status: "Canceled", start: "09:00", end: "10:30" });
const V_EDGE_OLD = await lesson(VENUS, edgeOld);
const V_EDGE_FAR = await lesson(VENUS, edgeFar);
await lesson(VENUS, tooOld);
await lesson(VENUS, tooFar);
const S_TOMORROW = await lesson(STARS, tomorrow, { start: "08:00", end: "09:00" });
const S_HELP = await lesson(STARS, in9);                                  // Victor helps in Stars that day
await q(`INSERT INTO public.session_participants (session_id, participant_type, teacher_id) VALUES ($1, 'teacher', $2)`, [S_HELP, T_VIC]);
await lesson(CLOSED, tomorrow);

const hw = async (cls, title, due, only = null) =>
  (await q(`INSERT INTO public.homeworks (class_id, title, due_date, student_ids) VALUES ($1, $2, $3, $4) RETURNING id`, [cls, title, due, only]))[0].id;
const H_ALL = await hw(VENUS, " Unit 3 review quiz ", tomorrow);
const H_AN = await hw(VENUS, "An's extra reading", in2, [AN]);
const H_CHI = await hw(VENUS, "Chi's catch-up", in2, [CHI]);
const H_STARS = await hw(STARS, "Colour the animals", in3);
await hw(VENUS, "No date", null);
await hw(VENUS, "Too old", tooOld);

const ids = (feed, k = "lesson") => feed.events.filter((e) => e.k === k).map((e) => e.id);
const byId = (feed, id) => feed.events.find((e) => e.id === id);
const HEX = /^[0-9a-f]{32}$/;

// ---------------------------------------------------------------- 1
console.log("\n1. nobody reads the table, and only the right callers call");
{
  refused("a family cannot read calendar_feeds", await tryAs(U_MOM, `SELECT * FROM public.calendar_feeds`), /permission denied/);
  refused("anon cannot read calendar_feeds", await tryAs(null, `SELECT * FROM public.calendar_feeds`, [], "anon"), /permission denied/);
  refused("anon cannot ask for a link", await tryAs(null, `SELECT public.calendar_feed_get()`, [], "anon"), /permission denied/);
  refused("anon cannot list links", await tryAs(null, `SELECT public.calendar_feed_mine()`, [], "anon"), /permission denied/);
  refused("anon cannot read a link's facts", await tryAs(null, `SELECT public.calendar_feed_read('x')`, [], "anon"), /permission denied/);
  refused("a signed-in person cannot read a link's facts either", await tryAs(U_VIC, `SELECT public.calendar_feed_read('x')`), /permission denied/);
  refused("a signed-in person cannot make a token by hand", await tryAs(U_VIC, `SELECT public._calendar_feed_token()`), /permission denied/);
  refused("no session, no link", await tryAs(null, `SELECT public.calendar_feed_get()`), /Sign in first/);
}

// ---------------------------------------------------------------- 2
console.log("\n2. a person's own link");
let momToken;
{
  eq("look makes nothing", await get(U_MOM), { ok: true, token: null });
  eq("and nothing was written", (await q(`SELECT count(*)::int n FROM public.calendar_feeds`))[0].n, 0);
  const made = await get(U_MOM, null, "make", "vi");
  ok("make gives 32 hex characters", HEX.test(made.token), made.token);
  eq("with the language asked for", made.lang, "vi");
  eq("make again keeps the same address", (await get(U_MOM, null, "make")).token, made.token);
  eq("look now shows it", (await get(U_MOM)).token, made.token);
  eq("the words' language can change without a new address", [(await get(U_MOM, null, "make", "en")).lang, (await get(U_MOM)).token], ["en", made.token]);
  eq("a language that is not one is ignored", (await get(U_MOM, null, "make", "fr")).lang, "en");
  const again = await get(U_MOM, null, "reset");
  ok("reset gives another address", HEX.test(again.token) && again.token !== made.token);
  eq("the old address is dead", await read(made.token), { ok: false });
  eq("the new one answers", (await read(again.token)).ok, true);
  eq("stop removes it", await get(U_MOM, null, "stop"), { ok: true, token: null });
  eq("and it is dead", await read(again.token), { ok: false });
  eq("stop twice is fine", await get(U_MOM, null, "stop"), { ok: true, token: null });
  refused("an unknown action is refused", await tryAs(U_MOM, `SELECT public.calendar_feed_get(NULL, 'delete everything')`), /Unknown action/);
  momToken = (await get(U_MOM, null, "make", "vi")).token;
  const other = (await get(U_ONE, null, "make")).token;
  ok("two people never share an address", momToken !== other);
  eq("one link per person", (await q(`SELECT count(*)::int n FROM public.calendar_feeds WHERE kind = 'user'`))[0].n, 2);
  for (const bad of [null, "", "abc", momToken.toUpperCase(), momToken + "0", `${momToken.slice(0, 31)}'`, "g".repeat(32)]) {
    eq(`a malformed token answers nothing (${JSON.stringify(bad)?.slice(0, 14)})`, await read(bad), { ok: false });
  }
}

// ---------------------------------------------------------------- 3
console.log("\n3. a class's link");
let venusToken;
{
  refused("a family cannot have a class's link", await tryAs(U_MOM, `SELECT public.calendar_feed_get($1, 'make')`, [VENUS]), /Only this class's teacher or an admin/);
  refused("nor look at it", await tryAs(U_MOM, `SELECT public.calendar_feed_get($1, 'look')`, [VENUS]), /Only this class's teacher or an admin/);
  refused("another class's teacher cannot", await tryAs(U_CLAY, `SELECT public.calendar_feed_get($1, 'make')`, [VENUS]), /Only this class's teacher or an admin/);
  refused("nor stop it", await tryAs(U_CLAY, `SELECT public.calendar_feed_get($1, 'stop')`, [VENUS]), /Only this class's teacher or an admin/);
  refused("a class that does not exist", await tryAs(ADMIN, `SELECT public.calendar_feed_get('99999999-9999-9999-9999-999999999999', 'make')`), /No such class/);
  venusToken = (await get(U_VIC, VENUS, "make")).token;
  ok("its teacher makes it", HEX.test(venusToken));
  eq("its assistant sees the same link", (await get(U_TA, VENUS)).token, venusToken);
  eq("an admin sees the same link", (await get(ADMIN, VENUS, "make")).token, venusToken);
  eq("the teacher's own link is another one", (await get(U_VIC)).token, null);

  const feed = await read(venusToken);
  eq("it is the class's, named by the class", [feed.ok, feed.kind, feed.name, feed.lang], [true, "class", "Venus", "vi"]);
  eq("its lessons inside the window, oldest first (30 days back to 180 ahead, both ends in)",
    ids(feed), [V_EDGE_OLD, V_OLD, V_TODAY, V_COVER, V_PAUSE, V_OFF, V_EDGE_FAR]);
  eq("a lesson's facts", byId(feed, V_TODAY) && { ...byId(feed, V_TODAY), changed: 0 },
    { k: "lesson", id: V_TODAY, class: "Venus", date: today, start: "17:30", end: "19:00", off: false, teacher: "VICTOR", changed: 0 });
  ok("with when it last changed", byId(feed, V_TODAY).changed > 1_700_000_000);
  eq("a cancelled lesson stays, marked", [byId(feed, V_OFF).off, byId(feed, V_OFF).start, byId(feed, V_OFF).end], [true, "09:00", "10:30"]);
  eq("a covered lesson names who teaches it", byId(feed, V_COVER).teacher, "Clayton");
  eq("only homework set for the whole class", ids(feed, "homework"), [H_ALL]);
  eq("a homework's facts", { ...byId(feed, H_ALL), changed: 0 }, { k: "homework", id: H_ALL, class: "Venus", date: tomorrow, title: "Unit 3 review quiz", changed: 0 });
  const text = JSON.stringify(feed);
  ok("no child is named anywhere in a class's link", !/An Nguyen|Bao|Chi Le|An's|Chi's/.test(text) && !/"kids"/.test(text));
  ok("another class's lessons are not in it", !ids(feed).includes(S_TOMORROW));

  const before = (await get(U_VIC, VENUS)).reads;
  await read(venusToken);
  await read(venusToken, false);
  const after = await get(U_VIC, VENUS);
  eq("a calendar app's read is counted, the page's own look is not", after.reads - before, 1);
  ok("and the last read is kept", !!after.last_read_at);
}

// ---------------------------------------------------------------- 4
console.log("\n4. a family's own link");
{
  const feed = await read(momToken);
  eq("it is a person's", [feed.kind, feed.name, feed.lang], ["user", null, "vi"]);
  eq("both children's lessons, and not the day An is on a break",
    ids(feed), [V_EDGE_OLD, V_OLD, V_TODAY, S_TOMORROW, V_COVER, V_OFF, S_HELP, V_EDGE_FAR]);
  eq("each lesson names the child it is for (a family with two children)",
    [byId(feed, V_TODAY).kids, byId(feed, S_TOMORROW).kids], [["An Nguyen"], ["Bao Nguyen"]]);
  eq("homework for the whole class, An's own, and Bao's class's; never another child's",
    ids(feed, "homework"), [H_ALL, H_AN, H_STARS]);
  eq("each names the child", [byId(feed, H_ALL).kids, byId(feed, H_AN).kids, byId(feed, H_STARS).kids], [["An Nguyen"], ["An Nguyen"], ["Bao Nguyen"]]);
  ok("no other family's child is named", !/Chi/.test(JSON.stringify(feed)));

  const solo = await read((await get(U_ONE)).token);
  eq("a one-child family: the class's lessons, the break does not concern them",
    ids(solo), [V_EDGE_OLD, V_OLD, V_TODAY, V_COVER, V_PAUSE, V_OFF, V_EDGE_FAR]);
  ok("and no name is written (there is only one child)", !/"kids":\s*\[/.test(JSON.stringify(solo)));
  eq("their homework: the class's and their own", ids(solo, "homework"), [H_ALL, H_CHI]);

  const nobody = await read((await get(U_NOBODY, null, "make")).token);
  eq("an account with no child and no class has an empty calendar", nobody.events, []);
}

// ---------------------------------------------------------------- 5
console.log("\n5. a teacher's, an assistant's and an admin's own link");
{
  const vic = await read((await get(U_VIC, null, "make", "en")).token);
  eq("a teacher: the lessons they teach and the one they help in; the day another teacher covers is not theirs",
    ids(vic), [V_EDGE_OLD, V_OLD, V_TODAY, V_PAUSE, V_OFF, S_HELP, V_EDGE_FAR]);
  eq("no homework dates in a teacher's own calendar", ids(vic, "homework"), []);
  ok("and no child named", !/"kids":\s*\[/.test(JSON.stringify(vic)));
  eq("in the language they chose", vic.lang, "en");

  const clay = await read((await get(U_CLAY, null, "make")).token);
  eq("the covering teacher has that day", ids(clay), [S_TOMORROW, V_COVER, S_HELP]);

  const ta = await read((await get(U_TA, null, "make")).token);
  eq("an assistant: every lesson of their class", ids(ta), [V_EDGE_OLD, V_OLD, V_TODAY, V_COVER, V_PAUSE, V_OFF, V_EDGE_FAR]);

  const admin = await read((await get(ADMIN, null, "make")).token);
  eq("an admin: every lesson of the open classes in the window (a closed class's lessons are in nobody's calendar)", ids(admin).length, 9);
}

// ---------------------------------------------------------------- 6
console.log("\n6. a link shows what its owner may see today");
{
  const vicToken = (await get(U_VIC)).token;
  await q(`UPDATE public.classes SET default_teacher_id = $1 WHERE id = $2`, [T_CLAY, VENUS]);
  eq("a teacher taken off the class keeps only the lesson they help in", ids(await read(vicToken)), [S_HELP]);
  refused("and can no longer reach the class's link", await tryAs(U_VIC, `SELECT public.calendar_feed_get($1, 'reset')`, [VENUS]), /Only this class's teacher or an admin/);
  await q(`UPDATE public.classes SET default_teacher_id = $1 WHERE id = $2`, [T_VIC, VENUS]);

  await q(`UPDATE public.enrollments SET end_date = $1 WHERE student_id = $2`, [in2, AN]);
  const left = await read(momToken);
  ok("a child who leaves loses the lessons after the last day", !ids(left).includes(V_OFF) && ids(left).includes(V_TODAY));
  await q(`UPDATE public.students SET is_active = false WHERE id = $1`, [AN]);
  const gone = await read(momToken);
  eq("a child who is no longer active is not in the calendar at all", ids(gone), [S_TOMORROW, S_HELP]);
  ok("and the family, now with one child here, has no name written", !/"kids":\s*\[/.test(JSON.stringify(gone)));
  await q(`UPDATE public.students SET is_active = true WHERE id = $1`, [AN]);
  await q(`UPDATE public.enrollments SET end_date = NULL WHERE student_id = $1`, [AN]);

  await q(`UPDATE public.sessions SET date = $1, start_time = '18:00', end_time = '19:30', updated_at = now() + interval '1 hour' WHERE id = $2`, [tomorrow, V_TODAY]);
  const moved = byId(await read(venusToken), V_TODAY);
  eq("a moved lesson is the same entry at its new time", [moved.id, moved.date, moved.start, moved.end], [V_TODAY, tomorrow, "18:00", "19:30"]);
}

// ---------------------------------------------------------------- 7
console.log("\n7. what the card lists");
{
  const a = await mine(ADMIN);
  eq("an admin: every open class, each with its link if it has one",
    a.classes.map((c) => [c.name, c.token]), [["Stars", null], ["Venus", venusToken]]);
  ok("and their own link", HEX.test(a.mine.token));
  eq("a teacher: their classes only", (await mine(U_VIC)).classes.map((c) => c.name), ["Venus"]);
  eq("an assistant: their class", (await mine(U_TA)).classes.map((c) => c.name), ["Venus"]);
  const m = await mine(U_MOM);
  eq("a family: no class link, their own link", [m.classes, m.mine.token], [[], momToken]);
  eq("the list makes no link", (await q(`SELECT count(*)::int n FROM public.calendar_feeds WHERE kind = 'class'`))[0].n, 1);
  await q(`DELETE FROM public.session_participants WHERE session_id IN (SELECT id FROM public.sessions WHERE class_id = $1)`, [STARS]);
  await q(`DELETE FROM public.sessions WHERE class_id = $1`, [STARS]);
  await q(`DELETE FROM public.homeworks WHERE class_id = $1`, [STARS]);
  await get(ADMIN, STARS, "make");
  await q(`DELETE FROM public.enrollments WHERE class_id = $1`, [STARS]);
  await q(`DELETE FROM public.classes WHERE id = $1`, [STARS]);
  eq("a deleted class takes its link with it", (await q(`SELECT count(*)::int n FROM public.calendar_feeds WHERE kind = 'class'`))[0].n, 1);
}

// ---------------------------------------------------------------- 8
console.log("\n8. closed days (20270102060000_closed_days.sql)");
{
  const set = `SELECT public.closed_days_set($1, $2, $3, $4) j`;
  const open = `SELECT public.closed_days_open($1, $2, $3) j`;
  const tet = [tomorrow, in2, " Tết   Nguyên đán ", "Lunar New Year"];
  for (const [who, uid] of [["a teacher", U_VIC], ["an assistant", U_TA], ["a family", U_MOM], ["nobody", null]]) {
    refused(`${who} cannot close a day`, await tryAs(uid, set, tet), /Only an admin/);
    refused(`${who} cannot open one`, await tryAs(uid, open, [tomorrow, in2, false]), /Only an admin/);
  }
  refused("anon cannot call it", await tryAs(null, set, tet, "anon"), /permission denied/);
  refused("anon cannot read the days", await tryAs(null, `SELECT * FROM public.closed_days`, [], "anon"), /permission denied/);
  for (const uid of [ADMIN, U_MOM]) {
    refused("nobody writes the table by hand", await tryAs(uid, `INSERT INTO public.closed_days (date, name_vi, name_en) VALUES ($1, 'aa', 'bb')`, [tomorrow]), /permission denied/);
    refused("nor deletes from it", await tryAs(uid, `DELETE FROM public.closed_days`), /permission denied/);
  }
  refused("a day that is over cannot be closed (Hanoi's today)", await tryAs(ADMIN, set, [await D(-1), today, "aa", "bb"]), /over/);
  refused("32 days at once cannot", await tryAs(ADMIN, set, [tomorrow, await D(32), "aa", "bb"]), /31 days/);
  refused("nor without an English name", await tryAs(ADMIN, set, [tomorrow, tomorrow, "aa", " "]), /Vietnamese and in English/);
  refused("nor backwards", await tryAs(ADMIN, set, [in2, tomorrow, "aa", "bb"]), /before the first/);

  const lessonsBefore = JSON.stringify(await q(`SELECT * FROM public.sessions ORDER BY id`));
  eq("an admin closes two days", (await callAs(ADMIN, set, tet)).j, { ok: true, changed: 2 });
  eq("doing it again changes nothing", (await callAs(ADMIN, set, tet)).j, { ok: true, changed: 0 });
  eq("closing a day touches no lesson", JSON.stringify(await q(`SELECT * FROM public.sessions ORDER BY id`)), lessonsBefore);
  eq("a family reads the days", (await as(U_MOM, () => db.query(`SELECT date::text d, name_vi, name_en FROM public.closed_days ORDER BY date`))).rows,
    [tomorrow, in2].map((d) => ({ d, name_vi: "Tết Nguyên đán", name_en: "Lunar New Year" })));

  const closedOf = (feed) => feed.events.filter((e) => e.k === "closed").map((e) => [e.date, e.name_vi, e.name_en]);
  const want = [[tomorrow, "Tết Nguyên đán", "Lunar New Year"], [in2, "Tết Nguyên đán", "Lunar New Year"]];
  eq("a family's calendar shows them", closedOf(await read(momToken)), want);
  eq("a class's calendar too", closedOf(await read(venusToken)), want);
  eq("a teacher's too", closedOf(await read((await get(U_VIC)).token)), want);
  ok("with when it last changed, and no class or child", (await read(momToken)).events.filter((e) => e.k === "closed").every((e) => e.changed > 1_700_000_000 && !("kids" in e) && !("class" in e)));

  eq("opening one again", (await callAs(ADMIN, open, [in2, in2, false])).j, { ok: true, changed: 1 });
  eq("takes it out of the calendars", closedOf(await read(momToken)), [want[0]]);
  eq("and out of what people read", (await as(U_MOM, () => db.query(`SELECT count(*)::int n FROM public.closed_days`))).rows[0].n, 1);
  eq("its row stays, so the timetable adds no lesson by itself", (await q(`SELECT lessons_again FROM public.closed_days WHERE date = $1`, [in2])), [{ lessons_again: false }]);
  eq("opening it twice changes nothing", (await callAs(ADMIN, open, [in2, in2, true])).j, { ok: false, changed: 0 });
  eq("closing it once more works", (await callAs(ADMIN, set, tet)).j, { ok: true, changed: 1 });
}

// ---------------------------------------------------------------- 9
console.log("\n9. one child's calendar from the parents' report page (20270102063000_report_calendar_link.sql)");
{
  const push = readFileSync(new URL("../../supabase/migrations/20261209230000_parent_push_alerts.sql", import.meta.url), "utf8");
  const at = push.search(/CREATE OR REPLACE FUNCTION public\.parent_link_student\(/);
  await db.exec(`CREATE TABLE public.report_parent_links (student_id uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE, token text NOT NULL UNIQUE);`);
  await db.exec(push.slice(at, push.indexOf("GRANT EXECUTE", at)));
  const sql = readFileSync(process.argv.slice(2).find((f) => f.includes("report_calendar_link")), "utf8");
  const before = await Promise.all([read(momToken, false), read(venusToken, false)]);
  for (const t of ["installs", "installs a second time"]) { let e = null; try { await db.exec(sql); } catch (x) { e = x.message; } ok(t, e === null, e ?? ""); }
  eq("the links people hold read the same as before", await Promise.all([read(momToken, false), read(venusToken, false)]), before);

  const link = (n) => String(n).repeat(32);
  for (const [s, n] of [[AN, 1], [BAO, 2], [CHI, 3]]) await q(`INSERT INTO public.report_parent_links VALUES ($1, $2)`, [s, link(n)]);
  const ask = `SELECT public.parent_link_calendar($1) t`;
  const make = async (n) => (await callAs(null, ask, [link(n)], "anon")).t;
  for (const bad of [link(9), "", null, "' OR 1=1"]) refused(`a report link that is not one gets nothing (${bad})`, await tryAs(null, ask, [bad], "anon"), /Link not found/);
  const an = await make(1), chi = await make(3);
  eq("the same link every time it is asked", await make(1), an);
  ok("a secret of its own, not the report link", /^[0-9a-f]{32}$/.test(an) && an !== link(1) && an !== chi);
  for (const role of ["anon", "authenticated"]) refused(`${role} cannot read it directly`, await tryAs(U_ONE, `SELECT * FROM public.calendar_feeds`, [], role), /permission denied/);

  const f = await read(an);
  const ids = f.events.filter((e) => e.k === "lesson").map((e) => e.id);
  ok("An's own lessons, and the cancelled one marked", [V_TODAY, V_COVER].every((x) => ids.includes(x)) && f.events.find((e) => e.id === V_OFF)?.off === true);
  ok("not the day An is on a break, nor a brother's class", !ids.includes(V_PAUSE) && !ids.includes(S_TOMORROW) && !ids.includes(S_HELP));
  const work = f.events.filter((e) => e.k === "homework").map((e) => e.id).sort();
  eq("the class's homework and An's own; never another child's", work, [H_ALL, H_AN].sort());
  ok("with a brother here, it says whose lesson it is, and names nobody else", f.events.filter((e) => e.k === "lesson").every((e) => canon(e.kids) === canon(["An Nguyen"])) && !/Bao|Chi/.test(JSON.stringify(f)));
  const c = await read(chi);
  ok("an only child is not named", c.events.every((e) => !e.kids) && !/Chi Le|An Nguyen|Bao/.test(JSON.stringify(c)) && !c.events.some((e) => e.id === H_AN));
  eq("read as a person's link is", [f.ok, f.kind, f.name], [true, "user", null]);

  await q(`UPDATE public.report_parent_links SET token = $2 WHERE student_id = $1`, [AN, link(4)]);
  eq("replacing the report link stops the calendar", await read(an), { ok: false });
  refused("and the old report link makes no new one", await tryAs(null, ask, [link(1)], "anon"), /Link not found/);
  ok("the other child's goes on, and the family's own link too", (await read(chi)).ok && (await read(momToken)).ok);
  const an2 = await make(4);
  ok("the new link makes a new one", (await read(an2)).ok && an2 !== an);
  await q(`DELETE FROM public.report_parent_links WHERE student_id = $1`, [AN]);
  eq("removing the report link stops it too", await read(an2), { ok: false });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
