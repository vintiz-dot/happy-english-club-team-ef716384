// A lesson is cancelled, put back or moved: its families are told once; and the reminder the evening before
// (20270102061000_lesson_change_alerts.sql, 20270102062000_lesson_reminder.sql). Made-up names only.
//   node scripts/pgtest/run.mjs, suite "lesson notices"
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), repo = resolve(here, "../..");
const FILES = process.argv.slice(2);
if (FILES.length !== 12) { console.log("usage: lesson-notices.test.mjs <its 12 migrations, in run.mjs>\n0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg ?? "it was allowed");

// the homework notices' prelude, read so the two never drift, plus the lesson's own columns and a pretend timer table
const sib = readFileSync(resolve(here, "zalo-homework-notices.test.mjs"), "utf8");
const from = sib.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sib.slice(from, sib.indexOf("\n`;", from)).replace(/\\`/g, "`") + `
  CREATE TYPE public.session_status AS ENUM ('Scheduled', 'Held', 'Canceled');
  ALTER TABLE public.sessions ADD COLUMN status public.session_status NOT NULL DEFAULT 'Scheduled', ADD COLUMN end_time time NOT NULL DEFAULT '19:00', ADD COLUMN notes text;
  ALTER TABLE public.classes ADD COLUMN is_active boolean NOT NULL DEFAULT true;
  ALTER TABLE public.enrollments ADD COLUMN allowed_days integer[];
  CREATE TABLE public.pause_windows (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid, class_id uuid, from_date date, to_date date);
  CREATE TABLE public.closed_days (date date PRIMARY KEY, name_vi text, name_en text, opened_at timestamptz);
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, submitted_at timestamptz NOT NULL DEFAULT now());
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$;
  CREATE SCHEMA cron;
  CREATE TABLE cron.job (jobid bigserial PRIMARY KEY, jobname text UNIQUE, schedule text, command text, active boolean NOT NULL DEFAULT true);
  CREATE FUNCTION cron.schedule(a text, b text, c text) RETURNS bigint LANGUAGE sql AS
    $f$ INSERT INTO cron.job (jobname, schedule, command) VALUES (a, b, c) ON CONFLICT (jobname) DO UPDATE SET schedule = b, command = c RETURNING jobid $f$;
  CREATE FUNCTION cron.unschedule(a text) RETURNS boolean LANGUAGE sql AS $f$ DELETE FROM cron.job WHERE jobname = a RETURNING true $f$;
`;
const enrolled = readFileSync(resolve(repo, "supabase/migrations/20261106090000_attendance_enrollment_guard.sql"), "utf8");
const ENROLLED = enrolled.slice(enrolled.indexOf("CREATE OR REPLACE FUNCTION public.student_enrolled_on"), enrolled.indexOf("$$;", enrolled.indexOf("FUNCTION public.student_enrolled_on")) + 3);

const ADMIN = "11111111-1111-1111-1111-111111111111", TEACHER = "22222222-2222-2222-2222-222222222222", FAMILY = "33333333-3333-3333-3333-333333333333";
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const id = async (s, p) => (await one(s, p)).id;
await db.exec(PRELUDE);
await db.exec(ENROLLED);
await q(`INSERT INTO public.user_roles VALUES ($1, 'admin'), ($2, 'teacher'), ($3, 'student')`, [ADMIN, TEACHER, FAMILY]);
for (const f of FILES.slice(0, 10)) await db.exec(readFileSync(f, "utf8"));
// the live timers' form, with a pretend address that only the live database knows
const live = (fn, t) => `select net.http_post(url := 'http://inside:8000/functions/v1/${fn}', headers := '{"k":"live-key"}'::jsonb)\n    where exists (select 1 from public.${t} where state = 'waiting' and next_try_at <= now());\n`;
await q(`SELECT cron.schedule('parent-push', '* * * * *', $1)`, [live("parent-push", "parent_push_sends")]);
await q(`SELECT cron.schedule('zalo-bot-homework', '* * * * *', $1)`, [live("zalo-bot", "zalo_homework_sends")]);

console.log("\n1. installing");
for (const f of FILES.slice(10)) for (const t of ["installs", "installs a second time"]) {
  let e = null;
  try { await db.exec(readFileSync(f, "utf8")); } catch (x) { e = x.message; }
  ok(`${f.split("_").slice(1).join("_")} ${t}`, e === null, e ?? "");
  if (e) { console.log(`${pass} passed, ${fail} failed`); process.exit(1); }
}
const jobs = Object.fromEntries((await q(`SELECT jobname, command FROM cron.job`)).map((j) => [j.jobname, j.command]));
for (const [job, fn, ch] of [["lesson-notice-phone", "parent-push", "phone"], ["lesson-notice-zalo", "zalo-bot", "zalo"]]) {
  ok(`the ${ch} timer calls the address the live timer has`, jobs[job]?.includes(`http://inside:8000/functions/v1/${fn}`) && jobs[job].includes("live-key"));
  ok("only while one of its messages waits", jobs[job].includes(`lesson_notice_sends where state = 'waiting' and channel = '${ch}'`) && !/parent_push_sends|zalo_homework_sends/.test(jobs[job]));
  await db.exec(`SELECT 1 ${jobs[job].slice(jobs[job].indexOf("where exists"))}`);
}
eq("both kinds start Off", await one(`SELECT change_mode, reminder_mode, test_phone FROM public.lesson_notice_settings`), { change_mode: "off", reminder_mode: "off", test_phone: null });

async function as(uid, s, p, role = "authenticated") {
  await db.exec("BEGIN");
  try {
    await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
    await db.exec(`SET LOCAL ROLE ${role}`);
    const r = (await db.query(s, p)).rows;
    await db.exec("COMMIT");
    return r;
  } catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = (uid, s, p, role) => as(uid, s, p, role).then(() => null, (e) => e.message);

console.log("\n2. who may do what");
for (const t of ["lesson_notice_settings", "lesson_changes", "lesson_notice_sends"]) for (const [who, uid, role] of [["nobody signed in", null, "anon"], ["a family", FAMILY], ["an admin, by hand", ADMIN]]) {
  refused(`${who} cannot read ${t}`, await tryAs(uid, `SELECT * FROM public.${t}`, [], role), /permission denied/);
}
for (const [fn, args] of [["lesson_notice_tick()", []], ["lesson_reminder_tick()", []], ["lesson_notice_claim('phone')", []], [`lesson_notice_done('${ADMIN}', '{}', '{}', '{}')`, []],
  [`lesson_notice__reachable('${ADMIN}', 'phone', 'on')`, []], [`lesson_notice__comes('${ADMIN}', '${ADMIN}', current_date)`, []]]) {
  for (const [who, uid, role] of [["nobody signed in", null, "anon"], ["a family", FAMILY], ["an admin", ADMIN]]) refused(`${who} cannot call ${fn.split("(")[0]}`, await tryAs(uid, `SELECT public.${fn}`, args, role), /permission denied/);
}
for (const fn of ["lesson_notice_status()", "lesson_notice_set('change', 'on')", "lesson_notice_test_phone(NULL)"]) {
  refused(`nobody signed in cannot call ${fn}`, await tryAs(null, `SELECT public.${fn}`, [], "anon"), /permission denied/);
  for (const [who, uid] of [["a teacher", TEACHER], ["a family", FAMILY]]) refused(`${who} cannot call ${fn}`, await tryAs(uid, `SELECT public.${fn}`), /Only an admin/);
}

// ---- the school. D is ten days ahead (Hanoi); every "now" below is a time on or just before it.
const D = (await one(`SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 10)::text d`)).d;
const plus = (n) => new Date(Date.parse(`${D}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const at = (n, t) => `${plus(n)}T${t}:00+07:00`;
const dow = (n) => new Date(`${plus(n)}T00:00:00Z`).getUTCDay();
const MAPLE = await id(`INSERT INTO public.classes (name) VALUES ('Maple') RETURNING id`);
const OAK = await id(`INSERT INTO public.classes (name) VALUES ('Oak') RETURNING id`);
const kid = async (name, classes, o = {}) => {
  const s = await id(`INSERT INTO public.students (full_name, is_active) VALUES ($1, $2) RETURNING id`, [name, o.active ?? true]);
  for (const c of classes) await q(`INSERT INTO public.enrollments (student_id, class_id, start_date, end_date, allowed_days) VALUES ($1, $2, $3, $4, $5)`, [s, c, o.start ?? plus(-60), o.end ?? null, o.days ?? null]);
  return s;
};
const phone = (s, tag) => id(`INSERT INTO public.parent_push_subs (student_id, endpoint, p256dh, auth) VALUES ($1, $2, $3, $4) RETURNING id`, [s, `https://fcm.googleapis.com/fcm/send/${tag}-0123456789`, "B".repeat(87), "a".repeat(22)]);
const RUBY = await kid("Ruby", [MAPLE, OAK]), LEO = await kid("Leo", [MAPLE]), BOBBY = await kid("Bobby", [OAK]);
const LEFT = await kid("Left", [MAPLE], { end: plus(-1) }), AWAY = await kid("Away", [MAPLE]), OTHERDAY = await kid("Other Day", [MAPLE], { days: [dow(3)] });
const ASLEEP = await kid("Asleep", [MAPLE], { active: false }), NOPHONE = await kid("Daisy", [MAPLE]);
await q(`INSERT INTO public.pause_windows (student_id, class_id, from_date, to_date) VALUES ($1, $2, $3, $4)`, [AWAY, MAPLE, plus(-2), plus(2)]);
for (const [s, t] of [[RUBY, "ruby"], [LEO, "leo"], [BOBBY, "bobby"], [LEFT, "left"], [AWAY, "away"], [OTHERDAY, "other"], [ASLEEP, "asleep"]]) await phone(s, t);
const OWNERKID = await kid("Owner Phone", []), OWNERPHONE = await phone(OWNERKID, "owner");
const lesson = (c, n, t = "18:00", status = "Scheduled") => id(`INSERT INTO public.sessions (class_id, date, start_time, end_time, status) VALUES ($1, $2, $3, $3::time + interval '90 minutes', $4) RETURNING id`, [c, plus(n), t, status]);
const cancel = (s) => q(`UPDATE public.sessions SET status = 'Canceled' WHERE id = $1`, [s]);
const back = (s) => q(`UPDATE public.sessions SET status = 'Scheduled' WHERE id = $1`, [s]);
const tick = async (now) => (await one(`SELECT public.lesson_notice_tick($1) n`, [now])).n;
const remind = async (now) => (await one(`SELECT public.lesson_reminder_tick($1) n`, [now])).n;
const claim = async (ch, now) => (await one(`SELECT public.lesson_notice_claim($1, 50, $2) j`, [ch, now])).j;
const set = (k, m) => as(ADMIN, `SELECT public.lesson_notice_set($1, $2) j`, [k, m]).then((r) => r[0].j);
const clear = () => db.exec(`DELETE FROM public.lesson_notice_sends; DELETE FROM public.lesson_changes;`);
const queued = async () => (await q(`SELECT s.full_name AS who, x.items FROM public.lesson_notice_sends x JOIN public.students s ON s.id = x.student_id WHERE x.state = 'waiting' ORDER BY s.full_name, x.channel`)).map((r) => [r.who, r.items.map((i) => i.what).join("+")]);
const NOON = at(-1, "12:00");

console.log("\n3. Off: nothing is kept");
{
  const s = await lesson(MAPLE, 0);
  await cancel(s); await back(s);
  eq("a change while Off leaves no row", (await one(`SELECT count(*)::int n FROM public.lesson_changes`)).n, 0);
  eq("and no message", [await tick(NOON), (await queued()).length], [0, 0]);
}

console.log("\n4. On: who is told, and what");
await set("change", "on");
const A = await lesson(MAPLE, 0), B = await lesson(OAK, 0, "19:45");
await cancel(A);
eq("inside the wait nothing goes", await one(`SELECT public.lesson_notice_tick(now() + interval '2 minutes') n`), { n: 0 });
await tick(NOON);
eq("only children who come that day and are not on a break", await queued(), [["Leo", "cancelled"], ["Ruby", "cancelled"]]);
eq("the message says the class, the day and the hours", (await one(`SELECT items->0 i FROM public.lesson_notice_sends LIMIT 1`)).i, { end: "19:30", date: plus(0), what: "cancelled", class: "Maple", start: "18:00" });
eq("a second run adds nothing", await tick(NOON), 0);
{
  const got = await claim("phone", NOON);
  eq("each child's own phone and page, nobody else's", got.map((j) => [j.student_name, j.to.map((t) => t.endpoint.split("/").pop())]).sort(), [["Leo", ["leo-0123456789"]], ["Ruby", ["ruby-0123456789"]]]);
  const ruby = got.find((j) => j.student_name === "Ruby");
  eq("the page is that child's", ruby.token, (await one(`SELECT token FROM public.report_parent_links WHERE student_id = $1`, [RUBY])).token);
  eq("a claimed message is never handed out twice", (await claim("phone", NOON)).length, 0);
  await q(`SELECT public.lesson_notice_done($1, $2, '{}', '{}')`, [ruby.id, [ruby.to[0].id]]);
  await q(`SELECT public.lesson_notice_done($1, '{}', '{}', $2, 'busy', true)`, [got.find((j) => j.student_name === "Leo").id, [got.find((j) => j.student_name === "Leo").to[0].id]]);
  eq("sent is sent, a busy line waits for another try", (await q(`SELECT state FROM public.lesson_notice_sends ORDER BY state`)).map((r) => r.state), ["sent", "waiting"]);
  await back(A); await tick(at(-1, "13:00"));
  eq("put back after they were told: that is news too", (await queued()).filter((r) => r[1] === "back"), [["Leo", "back"], ["Ruby", "back"]]);
}
await clear();
await cancel(A); await back(A); await tick(NOON);
eq("cancelled by mistake and put back: nothing", [await queued(), (await one(`SELECT why FROM public.lesson_changes`)).why], [[], "as it was before"]);
await clear();
await q(`UPDATE public.sessions SET start_time = '17:00' WHERE id = $1`, [A]);
await q(`UPDATE public.sessions SET date = $2, start_time = '17:30', end_time = '19:00' WHERE id = $1`, [A, plus(3)]);
await tick(NOON);
eq("two quick changes: one message, the last state; the child of the new day hears it too", await queued(), [["Leo", "moved"], ["Other Day", "moved"], ["Ruby", "moved"], ["Away", "moved"]].sort());
eq("with what it was before", (await one(`SELECT items->0 i FROM public.lesson_notice_sends LIMIT 1`)).i, { end: "19:00", date: plus(3), what: "moved", class: "Maple", start: "17:30", was_date: plus(0), was_start: "18:00" });
await clear();
await q(`UPDATE public.sessions SET notes = 'x' WHERE id = $1`, [A]);
await q(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [A]);
eq("a note, or a lesson marked held, is not news", (await one(`SELECT count(*)::int n FROM public.lesson_changes`)).n, 0);
await q(`UPDATE public.sessions SET status = 'Scheduled', date = $2, start_time = '18:00', end_time = '19:30' WHERE id = $1`, [A, plus(0)]);
await clear();

console.log("\n5. a closed day is one message per child");
await q(`INSERT INTO public.closed_days (date, name_vi, name_en) VALUES ($1, 'Nghỉ lễ', 'Holiday')`, [plus(0)]);
await cancel(A); await cancel(B); await tick(NOON);
eq("Ruby has two lessons that day and gets one message", await queued(), [["Bobby", "cancelled"], ["Leo", "cancelled"], ["Ruby", "cancelled+cancelled"]]);
eq("with the day's name", (await one(`SELECT items->0->>'closed_vi' v, items->0->>'closed_en' e FROM public.lesson_notice_sends LIMIT 1`)), { v: "Nghỉ lễ", e: "Holiday" });
await clear();
await q(`UPDATE public.lesson_notice_settings SET change_mode = 'off'`); await back(A); await back(B); await q(`UPDATE public.lesson_notice_settings SET change_mode = 'on'`);
{
  await cancel(A); await cancel(B);
  await q(`UPDATE public.lesson_changes SET changed_at = $1::timestamptz - CASE WHEN session_id = $2 THEN interval '4 minutes' ELSE interval '20 seconds' END`, [NOON, A]);
  eq("a batch still running is waited for", await tick(NOON), 0);
  await q(`UPDATE public.lesson_changes SET changed_at = $1::timestamptz - interval '11 minutes' WHERE session_id = $2`, [NOON, A]);
  ok("but not for ever", (await tick(NOON)) > 0);
}
await clear(); await db.exec(`DELETE FROM public.closed_days`);

console.log("\n6. the hours (Hanoi)");
const hoursOk = async (start, now) => (await one(`SELECT public.lesson_notice__hours_ok($1, $2) v`, [start, now])).v;
for (const [n, start, now, want] of [
  ["08:00 exactly goes", `${plus(3)} 18:00`, at(0, "08:00"), true], ["07:59 waits", `${plus(3)} 18:00`, at(0, "07:59"), false],
  ["21:59 goes", `${plus(3)} 18:00`, at(0, "21:59"), true], ["22:00 waits", `${plus(3)} 18:00`, at(0, "22:00"), false],
  ["22:30, lesson at 09:00 tomorrow: goes at once", `${plus(1)} 09:00`, at(0, "22:30"), true], ["22:30, lesson at 11:00 tomorrow: waits", `${plus(1)} 11:00`, at(0, "22:30"), false],
  ["23:00, lesson at 08:00: never at night", `${plus(1)} 08:00`, at(0, "23:00"), false], ["00:30, lesson at 08:00: never at night", `${plus(0)} 08:00`, at(0, "00:30"), false],
  ["05:59 no", `${plus(0)} 09:00`, at(0, "05:59"), false], ["06:00, lesson at 09:00: goes", `${plus(0)} 09:00`, at(0, "06:00"), true]]) eq(n, await hoursOk(start, now), want);
await q(`UPDATE public.sessions SET status = 'Canceled' WHERE id = $1`, [B]); await back(B); await clear();
await cancel(B);
eq("changed at night: kept open, not written", [await tick(at(-3, "23:30")), (await one(`SELECT state FROM public.lesson_changes`)).state], [0, "open"]);
await back(B);
eq("put back before the morning: nothing at 08:00", [await tick(at(-2, "08:00")), (await queued()).length], [0, 0]);
await clear(); await cancel(B);
eq("the lesson's time has passed: not news", [await tick(at(0, "20:00")), (await one(`SELECT why FROM public.lesson_changes`)).why], [0, "the lesson has started"]);
await clear(); await back(B); await clear(); await cancel(B); await tick(NOON);
eq("a message that could not go before the lesson is dropped", [(await claim("phone", at(0, "20:00"))).length, (await q(`SELECT DISTINCT state FROM public.lesson_notice_sends`)).map((r) => r.state)], [0, ["expired"]]);
{
  const old = await lesson(MAPLE, -20);
  await clear(); await cancel(old);
  eq("a lesson that is over can change without a word", (await one(`SELECT count(*)::int n FROM public.lesson_changes`)).n, 0);
}

console.log("\n7. the lesson is always saved");
await db.exec(`ALTER TABLE public.lesson_changes RENAME TO lesson_changes_x`);
await back(B);
eq("even when the queue is broken", (await one(`SELECT status FROM public.sessions WHERE id = $1`, [B])).status, "Scheduled");
await db.exec(`ALTER TABLE public.lesson_changes_x RENAME TO lesson_changes`);

console.log("\n8. Test: only the owner");
await clear();
await as(ADMIN, `SELECT public.lesson_notice_test_phone($1)`, [OWNERPHONE]);
await set("change", "test");
const zchat = (c) => id(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES (1, $1) RETURNING id`, [c]);
await q(`UPDATE public.zalo_bots SET token = '1234567890:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', secret = 'ssssssssssssssssssssssssssssssssssssssss' WHERE id = 1`);
const OWNERZALO = await zchat("owner-zalo"), RUBYZALO = await zchat("ruby-zalo"), BOBBYZALO = await zchat("bobby-zalo");
await q(`INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ($1, $2), ($3, $4)`, [RUBYZALO, RUBY, BOBBYZALO, BOBBY]);
await q(`UPDATE public.zalo_bot_settings SET mode = 'on', pilot_only = false, test_chat = $1 WHERE id = 1`, [OWNERZALO]);
await back(A); await clear(); await cancel(A); await tick(NOON);
{
  const p = await claim("phone", NOON), z = await claim("zalo", NOON);
  eq("one child's message, to the owner's phone", p.map((j) => [j.mode, j.to.map((t) => t.id === OWNERPHONE)]), [["test", [true]]]);
  eq("and to the owner's Zalo", z.map((j) => [j.mode, j.to.map((t) => t.chat_id)]), [["test", ["owner-zalo"]]]);
}
await clear(); await back(A); await tick(NOON); await set("change", "on");
eq("from Test to On: what waited for the test never reaches a family", [(await claim("phone", NOON)).length, (await queued()).length], [0, 0]);
await clear(); await cancel(A);
await set("change", "off"); await set("change", "on");
eq("switched off: what waited is dropped", await tick(NOON), 0);

console.log("\n9. Zalo obeys the bot");
await clear(); await back(A); await tick(NOON);
eq("On: the family's own Zalo", (await claim("zalo", NOON)).map((j) => [j.student_name, j.to.map((t) => t.chat_id)]), [["Ruby", ["ruby-zalo"]]]);
for (const [n, sql] of [["the bot is on Test", `UPDATE public.zalo_bot_settings SET mode = 'test'`], ["the bot is Off", `UPDATE public.zalo_bot_settings SET mode = 'off'`],
  ["the class was not chosen", `UPDATE public.zalo_bot_settings SET mode = 'on', pilot_only = true`]]) {
  await clear(); await db.exec(sql); await cancel(A); await tick(NOON);
  eq(`${n}: no family Zalo is written`, (await claim("zalo", NOON)).length, 0);
  await clear(); await back(A); await clear();
}
await q(`UPDATE public.zalo_bot_settings SET mode = 'on', pilot_only = false`);
await cancel(A); await tick(NOON); await q(`UPDATE public.zalo_bot_settings SET mode = 'off'`);
eq("turned off after the message was made: still not written", (await claim("zalo", NOON)).length, 0);

console.log("\n10. the evening before");
await set("change", "off"); await clear();
await q(`UPDATE public.sessions SET status = 'Scheduled' WHERE id IN ($1, $2)`, [A, B]);
await db.exec(`DELETE FROM public.sessions WHERE id NOT IN ('${A}', '${B}')`);
const EVE = at(-1, "19:30");
eq("Off: nothing", await remind(EVE), 0);
await set("reminder", "on");
eq("19:29 is too early, 21:00 too late", [await remind(at(-1, "19:29")), await remind(at(-1, "21:00"))], [0, 0]);
await remind(EVE);
eq("one per child with a phone, with all of tomorrow's lessons", await queued(), [["Bobby", "tomorrow"], ["Leo", "tomorrow"], ["Ruby", "tomorrow+tomorrow"]]);
eq("phones only", (await q(`SELECT DISTINCT channel FROM public.lesson_notice_sends`)).map((r) => r.channel), ["phone"]);
eq("in the order of the day", (await one(`SELECT items FROM public.lesson_notice_sends WHERE student_id = $1`, [RUBY])).items.map((i) => [i.class, i.start]), [["Maple", "18:00"], ["Oak", "19:45"]]);
eq("the timer again: none twice", [await remind(at(-1, "19:35")), await remind(at(-1, "20:55"))], [0, 0]);
eq("they go out", (await claim("phone", at(-1, "20:59"))).length, 3);
await clear(); await remind(at(-1, "20:55"));
eq("a late one goes until 21:00, then never", [(await claim("phone", at(-1, "21:00"))).length, (await queued()).length], [0, 0]);
await clear(); await cancel(A); await remind(EVE);
eq("a cancelled lesson is not in it; a child with none left gets none", await queued(), [["Bobby", "tomorrow"], ["Ruby", "tomorrow"]]);
await clear(); await back(A); await q(`INSERT INTO public.closed_days (date, name_vi, name_en) VALUES ($1, 'Nghỉ', 'Closed')`, [plus(0)]);
eq("a closed day: none", await remind(EVE), 0);
await q(`UPDATE public.closed_days SET opened_at = now()`);
ok("opened again: they go", (await remind(EVE)) === 3);
await clear(); await set("reminder", "test"); await remind(EVE); await remind(at(-1, "19:35"));
eq("Test: one, to the owner's phone", (await claim("phone", EVE)).map((j) => [j.kind, j.to.map((t) => t.id === OWNERPHONE)]), [["reminder", [true]]]);
eq("23:55 and 00:05 write nothing", [await remind(at(-1, "23:55")), await remind(at(0, "00:05"))], [0, 0]);

console.log("\n11. what the owner sees");
{
  const s = await set("reminder", "off");
  eq("the modes, the phones, the timers", [s.change_mode, s.reminder_mode, s.test_phone === OWNERPHONE, s.phones.length, s.timers_ready, s.recent.length > 0], ["off", "off", true, 8, true, true]);
  ok("no address or key of a phone", !/endpoint|p256dh|fcm\.googleapis/.test(JSON.stringify(s)));
  refused("a phone that is gone cannot be chosen", await tryAs(ADMIN, `SELECT public.lesson_notice_test_phone($1)`, [ADMIN]), /turned its alerts off/);
  refused("nor a mode that is not one", await tryAs(ADMIN, `SELECT public.lesson_notice_set('change', 'live')`), /Off, Test or On/);
  await q(`DELETE FROM public.parent_push_subs WHERE id = $1`, [OWNERPHONE]);
  eq("the test phone turns its alerts off: none is chosen", (await one(`SELECT test_phone FROM public.lesson_notice_settings`)).test_phone, null);
}

console.log("\n12. the real senders, with a pretend phone service and a pretend Zalo");
{
  const b64 = (b) => Buffer.from(b).toString("base64url");
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const P256 = b64(await crypto.subtle.exportKey("raw", pair.publicKey)), AUTH = b64(crypto.getRandomValues(new Uint8Array(16)));
  const item = { what: "cancelled", class: "Maple", date: "2027-01-09", start: "18:00", end: "19:30" };
  const posts = [], notes = [], counted = [];
  let jobsNow = {}, missing = false;
  const tables = { schedule_runner: { token: "runner" }, zalo_bots: [{ id: 1, token: "bot-token-1", secret: "s" }], parent_push_keys: null };
  globalThis.__client = () => ({
    from: (t) => { let o = false, put = null; const b = new Proxy({}, { get: (_, p) => {
      if (p === "then") return (r) => { if (put) tables[t] = put; return r({ data: tables[t] ?? (o ? null : []), error: null }); };
      if (p === "maybeSingle") return () => { o = true; return b; };
      if (p === "upsert") return (v) => { put = v; return b; };
      return () => b; } }); return b; },
    rpc: async (fn, a) => {
      if (fn === "lesson_notice_claim") { if (missing) return { data: null, error: { message: "not there" } }; const j = jobsNow[a.p_channel] ?? []; jobsNow[a.p_channel] = []; return { data: j, error: null }; }
      if (fn === "lesson_notice_done") { notes.push([a.p_id, a.p_ok.length, a.p_bad.length, a.p_retry]); return { data: null, error: null }; }
      if (fn === "zalo_bot_count") counted.push(a.p_n);
      return { data: fn.endsWith("_claim") ? [] : null, error: null };
    },
  });
  let status = 200;
  globalThis.fetch = async (url, o) => { posts.push([String(url).split("/")[2], typeof o?.body === "string" ? JSON.parse(o.body) : null]); return new Response(JSON.stringify(status === 200 ? { ok: true, result: {} } : { ok: false, error_code: status }), { status }); };
  let handler = null;
  globalThis.Deno = { serve: (h) => { handler = h; }, env: { get: (k) => ({ SUPABASE_URL: "https://x.test", SUPABASE_SERVICE_ROLE_KEY: "k" })[k] } };
  const stubs = { name: "stubs", setup(b) {
    b.onResolve({ filter: /^(https?:|npm:|jsr:)/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "module.exports = { createClient: (...a) => globalThis.__client(...a), rgb: () => null, StandardFonts: {}, PDFDocument: {}, default: {} };", loader: "js" }));
  } };
  const dir = resolve(tmpdir(), `lesson-notices-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  const load = async (entry, name) => {
    const out = await build({ entryPoints: [resolve(repo, entry)], bundle: true, format: "esm", platform: "node", write: false, logLevel: "error", plugins: [stubs] });
    writeFileSync(resolve(dir, `${name}.mjs`), out.outputFiles[0].text);
    return await import(pathToFileURL(resolve(dir, `${name}.mjs`)).href);
  };
  const run = async () => { const r = await handler(new Request("http://x/fn", { method: "POST", headers: { "x-schedule-runner-secret": "runner", "content-type": "application/json" }, body: '{"action":"run"}' })); return [r.status, (await r.json()).lessons]; };
  const job = (to) => ({ id: "job-1", kind: "change", mode: "on", student_name: "Ruby", items: [item], token: "0123456789abcdef0123456789abcdef", link_base: "https://school.test/", to });

  await load("supabase/functions/parent-push/index.ts", "push");
  jobsNow = { phone: [job([{ id: "s1", endpoint: "https://fcm.googleapis.com/fcm/send/ruby", p256dh: P256, auth: AUTH }])] };
  eq("the phone alert goes, once, and is noted", [await run(), posts.map((p) => p[0]), notes, (await run())[1].claimed, posts.length], [[200, { claimed: 1, sent: 1, failed: 0 }], ["fcm.googleapis.com"], [["job-1", 1, 0, false]], 0, 1]);
  missing = true; eq("before the migration is in: nothing, no fault", await run(), [200, { claimed: 0, sent: 0, failed: 0 }]); missing = false;

  posts.length = 0; notes.length = 0;
  await load("supabase/functions/zalo-bot/index.ts", "zalo");
  jobsNow = { zalo: [job([{ id: "c1", bot: 1, chat_id: "ruby-zalo" }])] };
  eq("the Zalo message goes, once, is noted and counted in the month", [await run(), posts.length, notes, counted], [[200, { claimed: 1, sent: 1, failed: 0 }], 1, [["job-1", 1, 0, false]], [1]]);
  console.log(`\n${posts[0][1].text}\n`);
  ok("Vietnamese first, English beneath, the child's own link", /^Happy English Club: lịch học của Ruby/.test(posts[0][1].text) && posts[0][1].text.includes("https://school.test/r/0123") && /\(Cancelled: Maple, Sat 9 Jan, 18:00-19:30\.\)$/.test(posts[0][1].text));
  status = 503; notes.length = 0; jobsNow = { zalo: [job([{ id: "c1", bot: 1, chat_id: "ruby-zalo" }])] };
  await run();
  eq("Zalo does not answer: tried again later, not counted", [notes, counted.length], [[["job-1", 0, 1, true]], 1]);

  const w = await load("supabase/functions/_lib/lesson-notice-text.ts", "text");
  for (const [n, i, vi, en] of [
    ["a closed day", { ...item, closed_vi: "Tết Nguyên đán", closed_en: "Lunar New Year" }, "Nghỉ học: lớp Maple, Thứ bảy 09/01, 18:00-19:30 (Tết Nguyên đán)", "Cancelled: Maple, Sat 9 Jan, 18:00-19:30 (Lunar New Year)"],
    ["put back", { ...item, what: "back" }, "Lớp vẫn học: Maple, Thứ bảy 09/01, 18:00-19:30", "Class is on: Maple, Sat 9 Jan, 18:00-19:30"],
    ["another day", { ...item, what: "moved", was_date: "2027-01-08", was_start: "17:00" }, "Đổi lịch: lớp Maple, Thứ bảy 09/01, 18:00-19:30 (trước là Thứ sáu 08/01, 17:00)", "Moved: Maple, Sat 9 Jan, 18:00-19:30 (was Fri 8 Jan, 17:00)"],
    ["another hour", { ...item, what: "moved", was_date: "2027-01-09", was_start: "17:00" }, "Đổi lịch: lớp Maple, Thứ bảy 09/01, 18:00-19:30 (trước là 17:00)", "Moved: Maple, Sat 9 Jan, 18:00-19:30 (was 17:00)"],
    ["a longer lesson", { ...item, what: "moved", was_date: "2027-01-09", was_start: "18:00" }, "Đổi giờ: lớp Maple, Thứ bảy 09/01, 18:00-19:30", "New time: Maple, Sat 9 Jan, 18:00-19:30"]]) eq(n, [w.lessonNoticeLine(i, true), w.lessonNoticeLine(i, false)], [vi, en]);
  const many = Array.from({ length: 9 }, () => item);
  ok("a long list stays short", w.lessonNoticeMessage({ studentName: "Ruby", items: many }).length < 2000 && w.lessonNoticeMessage({ studentName: "Ruby", items: many }).includes("và 3 buổi khác"));
  eq("the evening alert", w.lessonNoticeAlert({ id: "x", kind: "reminder", studentName: "Ruby", items: [{ ...item, what: "tomorrow" }], token: "abcdefgh12" }), { title: "Lịch học ngày mai · Ruby", body: "Maple: 18:00-19:30\nClass tomorrow: Maple: 18:00-19:30", url: "/r/abcdefgh12", tag: "tomorrow-2027-01-09-abcdefgh" });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
