// "Lark mics uploaded" in the teacher's bell: 20261205120000_lark_mics_added_notice.sql (owner, 5 Dec 2026).
//
// Minimal stand-ins for the tables the trigger reads (sessions, classes, teachers, class_recordings, the Lark track
// columns), a notifications table as production has it, then the real migration. What it holds: it refuses to install
// without the Lark tracks or the notifications table; a mic turning complete notifies the lesson's teacher (else the
// class's default teacher) once; the next mic replaces the unread notice and lists every complete mic; a read notice is
// kept and a new one added; an importing mic, the teacher/room tracks and a second 'complete' write notify nobody; the
// notice names no child; a failing notice never blocks the track's write.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIG = process.argv.slice(2).find((f) => f.includes("lark_mics_added_notice"));
if (!MIG) { console.log("usage: lark-mics-added-notice.test.mjs <20261205120000_lark_mics_added_notice.sql>"); console.log("0 passed, 1 failed"); process.exit(1); }
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const BASE = `
  CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE ROLE authenticated; CREATE ROLE anon;
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text, default_teacher_id uuid);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, teacher_id uuid, date date);
  CREATE TABLE public.class_recordings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid, session_id uuid, armed_session_id uuid NOT NULL);
  CREATE TABLE public.class_recording_tracks (recording_id uuid, track text, import_state text, source jsonb, PRIMARY KEY (recording_id, track));
`;
const LARKLESS = BASE.replace(", import_state text, source jsonb", "");
const NOTIFICATIONS = `
  CREATE TABLE public.notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id),
    journal_id uuid, type text NOT NULL, title text NOT NULL, message text, is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(), metadata jsonb);
`;
const SQL = readFileSync(MIG, "utf8");
async function refused(pre) {
  const d = new PGlite(); await d.exec(pre);
  try { await d.exec(SQL); return null; } catch (e) { return e.message; }
}
ok("refuses without a notifications table", /no notifications table/.test(await refused(BASE) ?? ""));
ok("refuses without the Lark tracks", /Lark mic tracks/.test(await refused(LARKLESS + NOTIFICATIONS) ?? ""));

const db = new PGlite();
await db.exec(BASE + NOTIFICATIONS);
await db.exec(SQL);
let again = null; try { await db.exec(SQL); } catch (e) { again = e.message; }
ok("applies, and applies a second time", again === null, again ?? "");
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const VICTOR = U(2), DEFAULT = U(3);
await q(`INSERT INTO auth.users VALUES ($1),($2)`, [VICTOR, DEFAULT]);
const tV = (await one(`INSERT INTO teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tD = (await one(`INSERT INTO teachers (user_id) VALUES ($1) RETURNING id`, [DEFAULT])).id;
const cls = (await one(`INSERT INTO classes (name, default_teacher_id) VALUES ('Jupiter', $1) RETURNING id`, [tD])).id;
const lesson = (await one(`INSERT INTO sessions (class_id, teacher_id, date) VALUES ($1,$2,'2026-12-01') RETURNING id`, [cls, tV])).id;
const rec = (await one(`INSERT INTO class_recordings (class_id, session_id, armed_session_id) VALUES ($1,$2,$2) RETURNING id`, [cls, lesson])).id;
const notes = () => q(`SELECT user_id, type, title, message, is_read, metadata FROM notifications ORDER BY created_at, message`);

await q(`INSERT INTO class_recording_tracks VALUES ($1,'room',NULL,NULL),($1,'mic1','importing','{}')`, [rec]);
eq("importing and room tracks notify nobody", (await notes()).length, 0);
await q(`UPDATE class_recording_tracks SET import_state = 'complete' WHERE recording_id = $1 AND track = 'mic1'`, [rec]);
let n = await notes();
eq("mic 1 complete: one notice to the lesson's teacher", n.map((x) => [x.user_id, x.type, x.message]),
  [[VICTOR, "lark_mics_added", "Jupiter, 01 Dec: Lark mic 1 is uploaded and checked."]]);
eq("it opens the lesson", [n[0].metadata.session_id, n[0].metadata.recording_id], [lesson, rec]);
await q(`UPDATE class_recording_tracks SET import_state = 'complete' WHERE recording_id = $1 AND track = 'mic1'`, [rec]);
eq("a second complete write adds nothing", (await notes()).length, 1);
await q(`INSERT INTO class_recording_tracks VALUES ($1,'mic3','complete','{}')`, [rec]);
n = await notes();
eq("the next mic replaces the unread notice and lists both", n.map((x) => x.message), ["Jupiter, 01 Dec: Lark mics 1, 3 are uploaded and checked."]);
await q(`UPDATE notifications SET is_read = true`);
await q(`INSERT INTO class_recording_tracks VALUES ($1,'mic4','importing','{}')`, [rec]);
await q(`UPDATE class_recording_tracks SET import_state = 'complete' WHERE recording_id = $1 AND track = 'mic4'`, [rec]);
n = await notes();
eq("a read notice is kept, a new one added", n.map((x) => [x.is_read, x.message]),
  [[true, "Jupiter, 01 Dec: Lark mics 1, 3 are uploaded and checked."], [false, "Jupiter, 01 Dec: Lark mics 1, 3, 4 are uploaded and checked."]]);
ok("no child is named", !JSON.stringify(n).match(/student/i));

// No lesson teacher: the class's default teacher.
const lesson2 = (await one(`INSERT INTO sessions (class_id, teacher_id, date) VALUES ($1,NULL,'2026-12-02') RETURNING id`, [cls])).id;
const rec2 = (await one(`INSERT INTO class_recordings (class_id, session_id, armed_session_id) VALUES ($1,NULL,$2) RETURNING id`, [cls, lesson2])).id;
await q(`INSERT INTO class_recording_tracks VALUES ($1,'mic2','complete','{}')`, [rec2]);
eq("the default teacher, through the armed lesson", (await q(`SELECT user_id, message FROM notifications WHERE metadata->>'recording_id' = $1`, [rec2])).map((x) => [x.user_id, x.message]),
  [[DEFAULT, "Jupiter, 02 Dec: Lark mic 2 is uploaded and checked."]]);

// A broken notice never blocks the track.
await db.exec(`ALTER TABLE notifications ADD CONSTRAINT nope CHECK (false) NOT VALID`);
let err = null; try { await q(`INSERT INTO class_recording_tracks VALUES ($1,'mic1','complete','{}')`, [rec2]); } catch (e) { err = e.message; }
ok("the track is saved even when the notice fails", err === null, err ?? "");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
