// Zalo messages to parents start with one class: supabase/migrations/20261231171000_zalo_one_class_first.sql (owner's
// decision list, 31 Dec 2026). Holds:
//   - after the file the switch is still on Test, the pilot is the class named Venus, and a second run keeps a later choice;
//   - Test: a reminder before class is never queued, for anyone, by the timer or by hand; a report still reaches the
//     owner's own Zalo only;
//   - On: a connected child of the pilot class gets the report, the homework notice and the reminder; a connected child
//     of another class gets none, and no card on the page;
//   - "Send again" cannot put a message for another class back; changing the class drops what was waiting;
//   - a deleted pilot class, or a child who left it, means nobody, never everybody; "every class" opens it;
//   - only an admin reads or changes it.
// Every child and class here is made up (the class name Venus is the one the file looks for).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const FILES = process.argv.slice(2);
if (FILES.length !== 8) { console.log("usage: zalo-pilot.test.mjs <its 8 migrations, in run.mjs>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// the homework notices' prelude, read so the two never drift, plus what the reminders before class need
const sib = readFileSync(resolve(here, "zalo-homework-notices.test.mjs"), "utf8");
const from = sib.indexOf("const PRELUDE = `") + "const PRELUDE = `".length;
const PRELUDE = sib.slice(from, sib.indexOf("\n`;", from)).replace(/\\`/g, "`") + `
  ALTER TABLE public.sessions ADD COLUMN status text NOT NULL DEFAULT 'Scheduled';
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), student_id uuid NOT NULL, submitted_at timestamptz NOT NULL DEFAULT now());
  CREATE FUNCTION public.is_teacher_of_class(user_id uuid, class_id uuid) RETURNS boolean LANGUAGE sql STABLE AS $f$ SELECT false $f$;
`;
const ADMIN = "11111111-1111-1111-1111-111111111111", TEACHER = "22222222-2222-2222-2222-222222222222";
const db = new PGlite();
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
await db.exec(PRELUDE);
await q(`INSERT INTO public.user_roles VALUES ($1, 'admin'), ($2, 'teacher')`, [ADMIN, TEACHER]);
for (const f of FILES.slice(0, 7)) await db.exec(readFileSync(f, "utf8"));
const id = async (s, p) => (await one(s, p)).id;
const PILOT = await id(`INSERT INTO public.classes (name) VALUES ('Venus') RETURNING id`);
const OTHER = await id(`INSERT INTO public.classes (name) VALUES ('Other') RETURNING id`);
const kid = async (name, cls) => {
  const s = await id(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name]);
  await q(`INSERT INTO public.enrollments (student_id, class_id, start_date) VALUES ($1, $2, current_date - 30)`, [s, cls]);
  return s;
};
const IN = await kid("In Pilot", PILOT), IN2 = await kid("In Unconnected", PILOT), OUT = await kid("Out Side", OTHER);
await q(`UPDATE public.zalo_bots SET token = '1234567890:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', secret = 'ssssssssssssssssssssssssssssssssssssssss', share_link = 'https://zalo.me/s/x' WHERE id = 1`);
await q(`INSERT INTO public.zalo_bots (id, token, secret) SELECT 1, '1234567890:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', 'ssssssssssssssssssssssssssssssssssssssss' WHERE NOT EXISTS (SELECT 1 FROM public.zalo_bots WHERE id = 1)`);
const chat = (c) => id(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES (1, $1) RETURNING id`, [c]);
const OWNER = await chat("owner-chat");
await q(`INSERT INTO public.zalo_bot_links (chat, student_id) VALUES ($1, $2), ($3, $4)`, [await chat("in-chat"), IN, await chat("out-chat"), OUT]);
await q(`UPDATE public.zalo_bot_settings SET mode = 'test', test_chat = $1 WHERE id = 1`, [OWNER]);
await q(`UPDATE public.zalo_preclass_settings SET enabled = true WHERE id = 1`);
await q(`UPDATE public.zalo_homework_settings SET enabled = true, delay_minutes = 0 WHERE id = 1`).catch(() => q(`UPDATE public.zalo_homework_settings SET enabled = true WHERE id = 1`));

let sql = null;
try { sql = readFileSync(FILES[7], "utf8"); await db.exec(sql); ok("installs", true); } catch (e) { ok("installs", false, e.message); console.log(`${pass} passed, ${fail} failed`); process.exit(1); }
eq("the switch stays on Test and the pilot is that class", await one(`SELECT mode, pilot_only, pilot_class FROM public.zalo_bot_settings`), { mode: "test", pilot_only: true, pilot_class: PILOT });

let n = 0;
/** One lesson of a class: its session, a reminder asked for by hand, a homework, and an approved report. */
async function lesson(cls, student) {
  n++;
  const s = await id(`INSERT INTO public.sessions (class_id, date, start_time) VALUES ($1, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, $2) RETURNING id`, [cls, `17:${10 + n}`]);
  await q(`SELECT public.zalo_preclass_queue_due($1)`, [s]);
  const h = await id(`INSERT INTO public.homeworks (class_id, title) VALUES ($1, 'Page 4') RETURNING id`, [cls]);
  const r = await id(`INSERT INTO public.lesson_reports (session_id, class_id, class_part, approved_by) VALUES ($1, $2, '{}', $3) RETURNING id`, [s, cls, ADMIN]);
  await q(`INSERT INTO public.lesson_report_students (report_id, student_id, part) VALUES ($1, $2, '{}')`, [r, student]);
  const states = async () => ({
    before: (await q(`SELECT state FROM public.zalo_preclass_sends WHERE session_id = $1`, [s])).map((x) => x.state),
    homework: (await q(`SELECT state FROM public.zalo_homework_sends WHERE homework_id = $1 AND student_id = $2`, [h, student])).map((x) => x.state),
    report: (await q(`SELECT state FROM public.zalo_bot_sends WHERE report_id = $1`, [r])).map((x) => x.state),
  });
  return { s, h, r, states };
}
const claimed = async () => (await one(`SELECT public.zalo_bot_claim(20) AS j`)).j.flatMap((x) => x.chats.map((c) => c.chat_id));
const card = async (s) => (await one(`SELECT public.parent_link_zalo(public.report_parent_link_token($1)) AS j`, [s])).j.on;
const as = async (uid, text, p) => {
  await db.exec("BEGIN"); await db.query(`SELECT set_config('test.uid', $1, true)`, [uid]); await db.exec("SET LOCAL ROLE authenticated");
  try { const out = (await db.query(text, p)).rows[0].j; await db.exec("COMMIT"); return out; } catch (e) { await db.exec("ROLLBACK"); return e.message; }
};

// ---- Test
const A = await lesson(PILOT, IN), B = await lesson(OTHER, OUT);
eq("Test: no reminder before class for the pilot class, though a parent is connected", (await A.states()).before, []);
eq("Test: nor for another class", (await B.states()).before, []);
eq("Test: reports go to the owner's own Zalo only", [...new Set(await claimed())], ["owner-chat"]);
eq("Test: no card on the page", await card(IN), false);

// ---- On
await q(`UPDATE public.zalo_bot_settings SET mode = 'on' WHERE id = 1`);
const C = await lesson(PILOT, IN), D = await lesson(OTHER, OUT);
eq("On: the pilot child gets all three", await C.states(), { before: ["waiting"], homework: ["waiting"], report: ["waiting"] });
eq("On: a connected child of another class gets none", await D.states(), { before: [], homework: [], report: [] });
eq("On: the report goes to the pilot family only", await claimed(), ["in-chat"]);
eq("On: the card shows for the pilot class only", [await card(IN), await card(OUT)], [true, false]);
eq("the count is the pilot class's own", await as(ADMIN, `SELECT public.zalo_bot_pilot() AS j`).then((x) => [x.only, x.class_name, x.children, x.connected]), [true, "Venus", 2, 1]);

// ---- a message of another class put back by hand
await q(`UPDATE public.zalo_bot_sends SET state = 'expired' WHERE report_id = $1`, [B.r]);
await q(`UPDATE public.zalo_bot_sends SET state = 'waiting' WHERE report_id = $1`, [B.r]);
eq("Send again cannot send to another class", (await B.states()).report, ["failed"]);

// ---- who may choose
ok("a teacher cannot read it", /Admins only/.test(await as(TEACHER, `SELECT public.zalo_bot_pilot() AS j`)));
ok("a teacher cannot change it", /Admins only/.test(await as(TEACHER, `SELECT public.zalo_bot_set_pilot(NULL) AS j`)));

// ---- another class, then a second run of the file
eq("the admin moves it to another class", (await as(ADMIN, `SELECT public.zalo_bot_set_pilot($1) AS j`, [OTHER])).class_name, "Other");
eq("... what was waiting is not sent", [(await C.states()).before, (await C.states()).homework], [["skipped"], ["expired"]]);
await db.exec(sql);
eq("a second run keeps the later choice", (await one(`SELECT pilot_class FROM public.zalo_bot_settings`)).pilot_class, OTHER);
eq("... and only that class is served", [await card(IN), await card(OUT)], [false, true]);

// ---- nobody rather than everybody
await q(`UPDATE public.enrollments SET end_date = current_date - 5 WHERE student_id = $1`, [OUT]);
eq("a child who left the class gets nothing", await card(OUT), false);
const GONE = await id(`INSERT INTO public.classes (name) VALUES ('Gone') RETURNING id`);
await as(ADMIN, `SELECT public.zalo_bot_set_pilot($1) AS j`, [GONE]);
await q(`DELETE FROM public.classes WHERE id = $1`, [GONE]);
eq("the pilot class deleted: nobody", [await card(IN), await card(IN2), await card(OUT)], [false, false, false]);
await as(ADMIN, `SELECT public.zalo_bot_set_pilot(NULL) AS j`);
eq("every class: everyone", [await card(IN), await card(OUT)], [true, true]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
