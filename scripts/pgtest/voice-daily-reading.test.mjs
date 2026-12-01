// The daily voice reading and readings that teach by themselves (20261201170000, owner 1 Dec 2026). Runs the real
// chain of the voice step, Admin > Voices, the audio rule and the roll call, then the file. Held here:
//   * install: refuses without each of its four prerequisites, backfills old groups (kind from the report, answers as
//     the teacher's), safe to paste twice (a second paste leaves a group's kind alone);
//   * marks: a 'script' part names one consenting child and a script id; no other mark carries one;
//   * save: kind and wait per group; an older VM's save (neither) takes the kind from its report, else 'voice'; the
//     engine's spot check ("check") is not stored (D8: only the VM's sealed file knows); bad values refused;
//   * auto-name (admin = the VM): only a reading, unanswered, not waiting, as the suggested child with consent, whose
//     readings teach by themselves; every refusal says why and the reading waits with that code; detail keeps known
//     numbers and codes only;
//   * the teacher: confirmations count (once each); 2 turn it on; correcting or clearing a reading that taught by
//     itself pauses the child and leaves a tombstone; changing or clearing any answer leaves one, also while the group
//     is not marked learned (the VM's samples may be there: confirm-then-undo of an auto reading, a clear after a failed
//     learned mark); a later learning covers a tombstone;
//   * untrains() / untrained() and the other VM calls are admin only; a teacher, a TA and a parent cannot call them;
//   * a consent withdrawal or a deleted consent row deletes the trust row; an admin can pause; delete everything takes
//     the trust rows;
//   * lesson_monitor_voice_answers carries answer_source and kind; Admin > Voices counts teacher answers on ordinary
//     voice groups for accuracy and auto answers on their own;
//   * the class's print status: the script part, its script id, how it was answered and as whom, the reading object,
//     the full roll calls done; an auto row read by the screens' own reader (src/lib/voiceRollCall.ts) is "Learned by
//     itself", never "Named as someone else";
//   * lesson_voice_reading_today: applies / why_not / ordinal / present (with and without a register) / done / turns;
//   * a merge leaves the trust row with the dropped record.
// Every child, name and number below is made up.
import { PGlite } from "@electric-sql/pglite";
import { build as esbuild } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const MIGS = process.argv.slice(2);
const find = (s) => MIGS.find((f) => f.includes(s));
const NAMES = ["20260717090000", "20261111110000", "class_recorder", "lesson_monitor_pilot", "lesson_monitor_cover_earlier",
  "20261121130000_lesson_reports", "20261121140000_lesson_speaker_marks", "20261124120000_lesson_monitor_voiceprints",
  "recorder_delete_after_transcribed", "recorder_audio_grace_3h", "20261126090000_voice_admin_overview",
  "recorder_audio_kept_for_voice_groups", "20261128090000_lesson_mic_seats", "20261128190000_voice_stats_health",
  "20261130210000_voice_roll_call", "20261201170000_voice_daily_reading", "20261121120000_admin_merge_students"];
const CHAIN = NAMES.map(find);
if (CHAIN.some((f) => !f)) {
  console.log(`usage: voice-daily-reading.test.mjs <its ${NAMES.length} migrations>; missing: ${NAMES.filter((n, i) => !CHAIN[i]).join(", ")}`);
  console.log("0 passed, 1 failed"); process.exit(1);
}
const MERGE_SRC = readFileSync(CHAIN.pop(), "utf8");
const MINE = readFileSync(CHAIN[15], "utf8");
// The screens' own reader of the status RPC (src/lib/voiceRollCall.ts), so the rows' shape is held against it.
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const UI = await (async () => {
  const out = await esbuild({ entryPoints: [resolve(REPO, "src/lib/voiceRollCall.ts")], bundle: true, write: false,
    format: "esm", platform: "neutral", logLevel: "silent" });
  const file = join(mkdtempSync(join(tmpdir(), "vdr-ui-")), "m.mjs");
  writeFileSync(file, out.outputFiles[0].text);
  return import(pathToFileURL(file).href);
})();
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want),
  JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
// jsonb orders an object's keys its own way: compare objects with their keys sorted
const sorted = (o) => (o && typeof o === "object" && !Array.isArray(o)
  ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sorted(o[k])])) : o);
const eqObj = (n, got, want) => eq(n, sorted(got), sorted(want));
const refused = (n, msg, re) => ok(n, msg !== null && re.test(msg), msg === null ? "it was allowed" : msg);

const PRELUDE = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $f$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $f$;
  CREATE TYPE public.app_role AS ENUM ('admin','teacher','family','student');
  CREATE TYPE public.session_status AS ENUM ('Scheduled','Held','Canceled');
  CREATE TABLE public.user_roles (user_id uuid NOT NULL, role public.app_role NOT NULL, UNIQUE (user_id, role));
  CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $f$;
  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, is_active boolean DEFAULT true);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text,
    default_teacher_id uuid, schedule_template jsonb, curriculum text, age_range text);
  CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE, teacher_id uuid,
    date date NOT NULL, start_time time NOT NULL, end_time time NOT NULL,
    status public.session_status NOT NULL DEFAULT 'Scheduled');
  CREATE TABLE public.homeworks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid,
    title text, body text, due_date date, created_by uuid, created_at timestamptz DEFAULT now(),
    submission_type text NOT NULL DEFAULT 'standard', video_max_seconds int,
    CONSTRAINT homeworks_submission_type_check CHECK (submission_type IN ('standard','video')));
  CREATE TABLE public.homework_submissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE, student_id uuid NOT NULL,
    submission_text text, grade text, teacher_feedback text, status text DEFAULT 'submitted',
    submitted_at timestamptz DEFAULT now(), graded_at timestamptz, UNIQUE (homework_id, student_id));
  CREATE TABLE public.session_participants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    participant_type text NOT NULL DEFAULT 'teaching_assistant',
    teaching_assistant_id uuid REFERENCES public.teaching_assistants(id) ON DELETE CASCADE,
    teacher_id uuid, created_by uuid, UNIQUE (session_id, teaching_assistant_id));
  CREATE TABLE public.students (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, avatar_url text,
    date_of_birth date);
  CREATE TABLE public.enrollments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.students(id), class_id uuid NOT NULL REFERENCES public.classes(id),
    start_date date NOT NULL DEFAULT '2026-01-01', end_date date);
  CREATE TABLE public.attendance (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
    student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('Present','Absent','Excused','Late')), marked_by uuid,
    UNIQUE (session_id, student_id));
  CREATE TABLE public.family_students (user_id uuid, student_id uuid);
  CREATE FUNCTION public.can_view_student(p_student uuid, p_user uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
    $f$ SELECT public.has_role(p_user, 'admin') OR EXISTS (SELECT 1 FROM public.family_students f
         WHERE f.user_id = p_user AND f.student_id = p_student) $f$;
  CREATE TABLE public.point_awards (student_id uuid, homework_id uuid, points int, note text);
  CREATE FUNCTION public.award_homework_points(p_student uuid, p_homework uuid, p_points integer, p_note text)
    RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS
    $f$ DELETE FROM public.point_awards WHERE student_id = p_student AND homework_id = p_homework;
        INSERT INTO public.point_awards VALUES (p_student, p_homework, p_points, p_note) $f$;
  CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    bucket_id text, name text, owner uuid, metadata jsonb);
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(n text) RETURNS text[] LANGUAGE sql AS
    $f$ SELECT (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $f$;
  GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated, service_role;
  CREATE TABLE public.class_transcripts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), raw_text text,
    source_format text, CONSTRAINT class_transcripts_source_format_check CHECK (source_format IN ('vtt','srt','txt','paste')));
  GRANT SELECT ON public.teachers, public.teaching_assistants, public.classes, public.sessions,
    public.homeworks, public.homework_submissions, public.session_participants, public.students,
    public.enrollments, public.attendance TO authenticated;
`;

async function build(files) {
  const d = new PGlite();
  await d.exec(PRELUDE);
  for (const f of files.slice(0, 2)) await d.exec(readFileSync(f, "utf8"));
  await d.exec(`GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid, uuid) TO authenticated`);
  for (const f of files.slice(2)) await d.exec(readFileSync(f, "utf8"));
  return d;
}

// ---------------------------------------------------------------- 0. refuses without what it needs
// The voice step and Admin > Voices come before files that need them, so without one the chain stops just before it.
for (const [skip, re] of [[7, /voice step \(20261124120000\)/], [10, /Admin > Voices \(20261126090000\)/],
                          [11, /voice-group audio rule \(20261127140000\)/], [14, /voice roll call \(20261130210000\)/]]) {
  const d = await build(skip <= 10 ? CHAIN.slice(0, skip) : CHAIN.slice(0, 15).filter((_, i) => i !== skip));
  let msg = null;
  try { await d.exec(MINE); } catch (e) { msg = e.message; }
  refused(`refuses to install without ${CHAIN[skip].split(/[\\/]/).pop()}`, msg, re);
  await d.close();
}

const db = await build(CHAIN.slice(0, 15));
const q = async (s, p) => (await db.query(s, p)).rows;
const one = async (s, p) => (await q(s, p))[0];
// admin_merge_students' table list, as 20261121120000 installs it (the rest of the merge needs tables not made here)
await db.exec(MERGE_SRC.match(/CREATE OR REPLACE FUNCTION public\._merge_student_tables\(\)[\s\S]*?\$fn\$;/)[0]);

const U = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ADMIN = U(1), VICTOR = U(2), OTHER = U(3), TAU = U(4), PARENT = U(5);
await q(`INSERT INTO auth.users (id) SELECT unnest($1::uuid[])`, [[ADMIN, VICTOR, OTHER, TAU, PARENT]]);
await q(`INSERT INTO public.user_roles VALUES ($1,'admin'),($2,'teacher'),($3,'teacher'),($4,'teacher'),($5,'family')`, [ADMIN, VICTOR, OTHER, TAU, PARENT]);
const tVictor = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [VICTOR])).id;
const tOther = (await one(`INSERT INTO public.teachers (user_id) VALUES ($1) RETURNING id`, [OTHER])).id;
const ta = (await one(`INSERT INTO public.teaching_assistants (user_id) VALUES ($1) RETURNING id`, [TAU])).id;
const VENUS = (await one(`INSERT INTO public.classes (name, default_teacher_id, curriculum, age_range)
  VALUES ('Venus', $1, 'Oxford Discover 1', '7 - 9') RETURNING id`, [tVictor])).id;
const PLUTO = (await one(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Pluto', $1) RETURNING id`, [tOther])).id;
const kid = async (name, cls) => {
  const id = (await one(`INSERT INTO public.students (full_name) VALUES ($1) RETURNING id`, [name])).id;
  await q(`INSERT INTO public.enrollments (student_id, class_id) VALUES ($1,$2)`, [id, cls]);
  return id;
};
const ANNA = await kid("Anna", VENUS), BINH = await kid("Binh", VENUS), CHI = await kid("Chi", VENUS);
const PIPPA = await kid("Pippa", PLUTO);
await q(`INSERT INTO public.family_students VALUES ($1,$2)`, [PARENT, ANNA]);
await q(`INSERT INTO public.lesson_monitor_voiceprint_consents (student_id, status, note, recorded_by) VALUES
  ($1,'granted','form',$3),($2,'granted','form',$3)`, [ANNA, BINH, ADMIN]);

const session = async (cls, teacher, daysAgo, start = "16:15", status = "Scheduled") => (await one(
  `INSERT INTO public.sessions (class_id, teacher_id, date, start_time, end_time, status)
   VALUES ($1,$2, CURRENT_DATE - $3::int, $4::time, $4::time + interval '90 min', $5) RETURNING id`,
  [cls, teacher, daysAgo, start, status])).id;
const S1 = await session(VENUS, tVictor, 14, "16:15", "Canceled");
const S2 = await session(VENUS, tVictor, 7);
const S3 = await session(VENUS, tVictor, 3);
const LESSON = await session(VENUS, tVictor, 0, "16:15");
const LATER = await session(VENUS, tVictor, 0, "18:00");
await q(`INSERT INTO public.session_participants (session_id, teaching_assistant_id) VALUES ($1,$2)`, [LESSON, ta]);

async function as(uid, fn) {
  await db.exec("BEGIN");
  await db.query(`SELECT set_config('test.uid', $1, true)`, [uid ?? ""]);
  await db.exec(`SET LOCAL ROLE authenticated`);
  try { const out = await fn(); await db.exec("COMMIT"); return out; }
  catch (e) { await db.exec("ROLLBACK"); throw e; }
}
const tryAs = async (uid, fn) => { try { await as(uid, fn); return null; } catch (e) { return e.message; } };
const rowsAs = async (uid, s, p) => (await as(uid, () => db.query(s, p))).rows;
const valAs = async (uid, s, p) => Object.values((await rowsAs(uid, s, p))[0])[0];
const rpc = (uid, s, p) => tryAs(uid, () => db.query(s, p));

// a recording and its report, made directly (the pilot's own suites cover saving one)
const report = async (sessionId, daysAgo, body = {}) => {
  await db.exec(`SET session_replication_role = replica`);
  const rec = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
    scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
    min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
    VALUES ($1,$2,$2,CURRENT_DATE - $4::int, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
    'complete', 'opus-webm', 6000000, 100, 5000, 600000, 0.5, $3, now() + interval '30 days', now() - interval '60 s', 0) RETURNING id`,
    [VENUS, sessionId, VICTOR, daysAgo])).id;
  const rep = (await one(`INSERT INTO public.lesson_monitor_reports (recording_id, class_id, session_id, session_date, teacher_user_id,
    made_by, job_version, body) VALUES ($1,$2,$3,CURRENT_DATE - $4::int,$5,$6,'test',$7::jsonb) RETURNING id`,
    [rec, VENUS, sessionId, daysAgo, VICTOR, ADMIN, JSON.stringify(body)])).id;
  await db.exec(`SET session_replication_role = origin`);
  return { rec, rep };
};

// ---------------------------------------------------------------- 1. install over old groups
const RL = await report(S1, 14, { mics: { teacher_worn: true, enrol: { turns: 0, groups: ["G1", "G3"], refused: [], roll_call: [
  { child: ANNA, part: "read", outcome: "group", group: "G1" },
  { child: ANNA, part: "script", outcome: "group", group: "G2" },
  { child: BINH, part: "read", outcome: "refused", reason: "no_mic_heard" }] } },
  voice: { groups: [{ key: "G4", enrol: true }, { key: "G5", enrol: false }] } });
await q(`INSERT INTO public.lesson_monitor_voice_groups (report_id, group_key, recording_id, class_id, session_date, seconds, line_count,
  suggested_student, answer, student_id, answered_by, answered_at) VALUES
  ($1,'G1',$2,$3,CURRENT_DATE - 14, 40, 0, $4, 'child', $4, $5, now()),
  ($1,'G2',$2,$3,CURRENT_DATE - 14, 25, 0, NULL, NULL, NULL, NULL, NULL),
  ($1,'G3',$2,$3,CURRENT_DATE - 14, 30, 0, NULL, NULL, NULL, NULL, NULL),
  ($1,'G4',$2,$3,CURRENT_DATE - 14, 10, 0, NULL, 'several', NULL, $5, now()),
  ($1,'G5',$2,$3,CURRENT_DATE - 14, 12, 3, NULL, NULL, NULL, NULL, NULL),
  ($1,'G6',$2,$3,CURRENT_DATE - 14, 9, 2, NULL, NULL, NULL, NULL, NULL)`, [RL.rep, RL.rec, VENUS, ANNA, VICTOR]);

{
  let msg = null;
  try { await db.exec(MINE); } catch (e) { msg = e.message; }
  ok("installs on the voice step, Admin > Voices, the audio rule and the roll call", msg === null, msg ?? "");
}
const kinds = async (rep) => Object.fromEntries((await q(`SELECT group_key, kind, answer_source FROM public.lesson_monitor_voice_groups
  WHERE report_id = $1 ORDER BY group_key`, [rep])).map((r) => [r.group_key, [r.kind, r.answer_source]]));
eq("old groups: kind read from their report, answers marked as the teacher's", await kinds(RL.rep), {
  G1: ["roll_call", "teacher"], G2: ["reading", null], G3: ["enrol", null], G4: ["enrol", "teacher"], G5: ["voice", null], G6: ["voice", null] });
await q(`UPDATE public.lesson_monitor_voice_groups SET kind = 'reading' WHERE report_id = $1 AND group_key = 'G1'`, [RL.rep]);
{
  let msg = null;
  try { await db.exec(MINE); } catch (e) { msg = e.message; }
  ok("and installs a second time", msg === null, msg ?? "");
}
eq("a second paste leaves a group's kind alone", (await kinds(RL.rep)).G1, ["reading", "teacher"]);
await q(`UPDATE public.lesson_monitor_voice_groups SET kind = 'roll_call' WHERE report_id = $1 AND group_key = 'G1'`, [RL.rep]);
eq("the merge leaves a trust row with the dropped record; everything else as before",
  (await q(`SELECT table_name, mode FROM public._merge_student_tables()
    WHERE table_name IN ('lesson_monitor_voice_reading_trust', 'lesson_monitor_voice_groups', 'lesson_monitor_audit', 'enrollments')
    ORDER BY 1, 2`)).map((r) => [r.table_name, r.mode]),
  [["enrollments", "copy"], ["lesson_monitor_audit", "stay"], ["lesson_monitor_voice_groups", "move"], ["lesson_monitor_voice_groups", "move"],
   ["lesson_monitor_voice_reading_trust", "stay"]]);
eq("the trust table and the tombstones: no anon access, admins read, the service role writes", await one(
  `SELECT has_table_privilege('anon', 'public.lesson_monitor_voice_reading_trust', 'SELECT') AS anon,
          has_table_privilege('authenticated', 'public.lesson_monitor_voice_reading_trust', 'SELECT') AS auth_read,
          has_table_privilege('authenticated', 'public.lesson_monitor_voice_reading_trust', 'INSERT') AS auth_write,
          has_table_privilege('service_role', 'public.lesson_monitor_voice_untrain', 'INSERT') AS svc,
          has_table_privilege('authenticated', 'public.lesson_monitor_voice_untrain', 'UPDATE') AS untrain_write`),
  { anon: false, auth_read: true, auth_write: false, svc: true, untrain_write: false });

// ---------------------------------------------------------------- 2. the daily reading's marks
const mark = (uid, kind, ids = [], part = null, script = null, sess = LESSON) => tryAs(uid, () => db.query(
  `INSERT INTO public.lesson_speaker_marks (session_id, class_id, kind, student_ids, made_by, roll_call_part, script_id)
   VALUES ($1, $2, $3, $4::uuid[], $5, $6, $7)`, [sess, VENUS, kind, ids, uid, part, script]));
eq("the teacher starts Anna's daily reading with today's script", await mark(VICTOR, "student", [ANNA], "script", "junior-07"), null);
eq("the TA too", await mark(TAU, "student", [ANNA], "script", "junior-07"), null);
eq("the full roll call is unchanged", await mark(VICTOR, "student", [BINH], "read"), null);
eq("an ordinary tap is unchanged", await mark(TAU, "student", [CHI]), null);
refused("a daily reading needs its script", await mark(VICTOR, "student", [ANNA], "script"), /lesson_speaker_marks_script/);
refused("no other mark carries a script", await mark(VICTOR, "student", [ANNA], "read", "junior-07"), /lesson_speaker_marks_script/);
refused("nor an ordinary tap", await mark(VICTOR, "student", [ANNA], null, "junior-07"), /lesson_speaker_marks_script/);
refused("a script id is picture / junior / teen and two digits", await mark(VICTOR, "student", [ANNA], "script", "adult-7"), /lesson_speaker_marks_script/);
refused("a child without voiceprint consent does not read", await mark(VICTOR, "student", [CHI], "script", "junior-07"), /voiceprint consent/);
refused("one child at a time", await mark(VICTOR, "student", [ANNA, BINH], "script", "junior-07"), /lesson_speaker_marks_roll_call/);
refused("another teacher cannot mark", await mark(OTHER, "student", [ANNA], "script", "junior-07"), /row-level security/);
await mark(VICTOR, "student", [ANNA], "script", "junior-12", S3);

// ---------------------------------------------------------------- 3. the VM saves groups with kind and wait
const save = (uid, rec, groups) => rpc(uid, `SELECT public.lesson_monitor_save_voice_groups($1,$2::jsonb)`, [rec, JSON.stringify(groups)]);
const RA = await report(S2, 7);
refused("a group's kind is one of four", await save(ADMIN, RA.rec, [{ key: "G1", seconds: 9, lines: 0, kind: "song" }]), /kind is voice, enrol, roll_call or reading/);
refused("a wait is a code", await save(ADMIN, RA.rec, [{ key: "G1", seconds: 9, lines: 0, kind: "reading", wait: "Wait!" }]), /wait is a short code/);
refused("a teacher cannot save", await save(VICTOR, RA.rec, [{ key: "G1", seconds: 9, lines: 0 }]), /Admins only/);
eq("the VM saves a lesson's groups with their kind and wait", await save(ADMIN, RA.rec, [
  { key: "G1", seconds: 14, lines: 0, suggested: ANNA, score: 0.8, kind: "reading" },
  { key: "G2", seconds: 60, lines: 0, suggested: ANNA, score: 0.7, kind: "roll_call" },
  { key: "G3", seconds: 8, lines: 3, suggested: ANNA, score: 0.6, kind: "voice" },
  { key: "G4", seconds: 13, lines: 0, suggested: CHI, score: 0.8, kind: "reading" },
  { key: "G5", seconds: 15, lines: 0, suggested: ANNA, score: 0.9, kind: "reading", wait: "weak_match" },
  { key: "G6", seconds: 30, lines: 0, suggested: BINH, score: 0.5, kind: "enrol" },
  { key: "G7", seconds: 12, lines: 0, suggested: BINH, score: 0.8, kind: "reading", wait: null },
]), null);
const groupsOf = async (rep, cols = "kind, wait_reason, suggested_student") => Object.fromEntries((await q(
  `SELECT group_key, ${cols} FROM public.lesson_monitor_voice_groups WHERE report_id = $1 ORDER BY group_key`, [rep]))
  .map((r) => [r.group_key, Object.values(r).slice(1)]));
eq("saved as sent (a child without consent is never suggested)", await groupsOf(RA.rep), {
  G1: ["reading", null, ANNA], G2: ["roll_call", null, ANNA], G3: ["voice", null, ANNA], G4: ["reading", null, null],
  G5: ["reading", "weak_match", ANNA], G6: ["enrol", null, BINH], G7: ["reading", null, BINH] });
const RC = await report(S2, 7);
eq("an older VM's save (no kind, no wait) as before", await save(ADMIN, RC.rec, [
  { key: "G1", seconds: 11, lines: 4, suggested: BINH, score: 0.7 }, { key: "G2", seconds: 4, lines: 1, suggested: null, score: null }]), null);
eq("...plain voice groups", await groupsOf(RC.rep), { G1: ["voice", null, BINH], G2: ["voice", null, null] });
eq("the lesson's teacher reads the new columns", (await rowsAs(VICTOR,
  `SELECT kind, answer_source, wait_reason, auto_detail FROM public.lesson_monitor_voice_groups WHERE report_id = $1 AND group_key = 'G5'`,
  [RA.rep]))[0], { kind: "reading", answer_source: null, wait_reason: "weak_match", auto_detail: null });

// ---------------------------------------------------------------- 4. before 2 confirmations nothing teaches by itself
const auto = async (uid, rec, groups) => {
  let out = null;
  const msg = await tryAs(uid, async () => {
    out = (await db.query(`SELECT public.lesson_monitor_auto_name_voice_groups($1,$2::jsonb) AS v`, [rec, JSON.stringify(groups)])).rows[0].v;
  });
  return msg === null ? out : msg;
};
const whys = (res) => typeof res === "string" ? res : Object.fromEntries(res.refused.map((r) => [r.key, r.why]));
refused("a teacher cannot name a reading for the VM", await auto(VICTOR, RA.rec, [{ key: "G1", student: ANNA }]), /Admins only/);
refused("nor a parent", await auto(PARENT, RA.rec, [{ key: "G1", student: ANNA }]), /Admins only/);
refused("a group is {key, student, detail}", await auto(ADMIN, RA.rec, [{ key: "G1; DROP", student: ANNA }]), /key like G7/);
let res = await auto(ADMIN, RA.rec, [
  { key: "G1", student: ANNA }, { key: "G3", student: ANNA }, { key: "G4", student: CHI },
  { key: "G5", student: ANNA }, { key: "G9", student: ANNA }, { key: "G2", student: ANNA }]);
eq("nothing is named before the child's first readings are confirmed", res.named, []);
eq("each refusal says why", whys(res), { G1: "first_readings", G3: "not_reading", G4: "not_suggested", G5: "weak_match", G9: "not_reading", G2: "not_reading" });
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'withdrawn' WHERE student_id = $1`, [BINH]);
eq("a reading of a child whose consent is gone", whys(await auto(ADMIN, RA.rec, [{ key: "G7", student: BINH }])), { G7: "no_consent" });
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'granted' WHERE student_id = $1`, [BINH]);
eq("a refused reading waits for the teacher with the code (other kinds are left alone)", await groupsOf(RA.rep, "wait_reason"), {
  G1: ["first_readings"], G2: [null], G3: [null], G4: ["not_suggested"], G5: ["weak_match"], G6: [null], G7: ["no_consent"] });
eq("asked again, a waiting reading gives its own code", whys(await auto(ADMIN, RA.rec, [{ key: "G1", student: ANNA }])), { G1: "first_readings" });

// ---------------------------------------------------------------- 5. the teacher's confirmations turn it on
const name = (uid, rep, g, a, s = null) => rpc(uid, `SELECT public.lesson_monitor_name_voice_group($1,$2,$3,$4)`, [rep, g, a, s]);
const trust = async (s = ANNA) => {
  const r = await one(`SELECT confirmed, auto_since IS NOT NULL AS auto, paused_reason FROM public.lesson_monitor_voice_reading_trust WHERE student_id = $1`, [s]);
  return r ? [r.confirmed, r.auto, r.paused_reason] : null;
};
eq("the teacher confirms Anna's roll call", await name(VICTOR, RA.rep, "G2", "child", ANNA), null);
eq("one confirmed reading", await trust(), [1, false, null]);
eq("the same answer again", await name(VICTOR, RA.rep, "G2", "child", ANNA), null);
eq("does not count twice", await trust(), [1, false, null]);
eq("an ordinary voice group named as Anna", await name(VICTOR, RA.rep, "G3", "child", ANNA), null);
eq("is not a reading", await trust(), [1, false, null]);
eq("the teacher confirms her daily reading", await name(VICTOR, RA.rep, "G1", "child", ANNA), null);
eq("two: Anna's readings now teach by themselves", await trust(), [2, true, null]);
eq("answers are the teacher's", (await groupsOf(RA.rep, "answer_source")).G1, ["teacher"]);
eq("a teacher reads no trust rows (admins only)", (await rowsAs(VICTOR, `SELECT * FROM public.lesson_monitor_voice_reading_trust`)).length, 0);
eq("a parent neither", (await rowsAs(PARENT, `SELECT * FROM public.lesson_monitor_voice_reading_trust`)).length, 0);
eq("an admin reads it", (await rowsAs(ADMIN, `SELECT student_id FROM public.lesson_monitor_voice_reading_trust`)).map((r) => r.student_id), [ANNA]);

// ---------------------------------------------------------------- 6. a reading teaches by itself
const RB = await report(S3, 3, { mics: { teacher_worn: true, enrol: { turns: 0, groups: ["G1"], refused: [], roll_call: [
  { child: ANNA, part: "script", outcome: "group", seconds: 26, clean_s: 14.2, mic: "mic2", group: "G1", text: "SECRET LINE" },
  { child: BINH, part: "script", outcome: "refused", reason: "too_little_speech", seconds: 20, clean_s: 5.1, script_id: "junior-12" }] } } });
eq("the VM saves the next lesson's readings", await save(ADMIN, RB.rec, [
  { key: "G1", seconds: 14, lines: 0, suggested: ANNA, score: 0.82, kind: "reading" },
  { key: "G2", seconds: 13, lines: 0, suggested: ANNA, score: 0.8, kind: "reading" },
  { key: "G3", seconds: 12, lines: 0, suggested: BINH, score: 0.8, kind: "reading" },
  { key: "G4", seconds: 11, lines: 0, suggested: ANNA, score: 0.8, kind: "reading" },
  { key: "G5", seconds: 9, lines: 2, suggested: BINH, score: 0.6 },
  { key: "G6", seconds: 15, lines: 0, suggested: ANNA, score: 0.85, kind: "reading" }]), null);
const DETAIL = { score: 0.81, other: 0.21, margin: 0.6, clean_s: 14.2, mic: "mic2", share: 0.92, one_voice: 0.8, model: "ecapa",
  calibration: "v1:live", student_name: "Anna", other_child: BINH, text: "SECRET LINE" };
res = await auto(ADMIN, RB.rec, [{ key: "G1", student: ANNA, detail: DETAIL }, { key: "G2", student: ANNA }, { key: "G3", student: BINH }]);
eq("Anna's readings are named by the VM; Binh's first readings wait", [res.named, whys(res)], [["G1", "G2"], { G3: "first_readings" }]);
const g1 = await one(`SELECT answer, student_id, answer_source, answered_by, wait_reason, auto_detail FROM public.lesson_monitor_voice_groups
  WHERE report_id = $1 AND group_key = 'G1'`, [RB.rep]);
eq("as Anna, by the VM's sign-in, marked auto", [g1.answer, g1.student_id, g1.answer_source, g1.answered_by, g1.wait_reason],
  ["child", ANNA, "auto", ADMIN, null]);
eq("with known numbers and codes only (no name, no other child, no text)", Object.keys(g1.auto_detail).sort(),
  ["calibration", "clean_s", "margin", "mic", "model", "one_voice", "other", "score", "share"]);
eq("asked again it is answered", whys(await auto(ADMIN, RB.rec, [{ key: "G1", student: ANNA }])), { G1: "answered" });
const sqlErr = async (s, p) => { try { await q(s, p); return null; } catch (e) { return e.message; } };
refused("the table refuses other keys in the detail", await sqlErr(
  `UPDATE public.lesson_monitor_voice_groups SET auto_detail = '{"name":"Anna"}' WHERE report_id = $1 AND group_key = 'G1'`, [RB.rep]),
  /lesson_monitor_voice_groups_auto_detail/);
refused("and an auto answer on anything but a reading", await sqlErr(
  `UPDATE public.lesson_monitor_voice_groups SET answer = 'child', student_id = $2, answer_source = 'auto', answered_at = now()
    WHERE report_id = $1 AND group_key = 'G5'`, [RB.rep, BINH]), /lesson_monitor_voice_groups_auto"/);
const answers = async (rec) => (await rowsAs(ADMIN, `SELECT group_key, answer, student_id, answer_source, kind FROM public.lesson_monitor_voice_answers()
  WHERE recording_id = $1 ORDER BY group_key`, [rec])).map((r) => [r.group_key, r.answer_source, r.kind]);
eq("the VM's feed says how each was answered and the kind", await answers(RB.rec), [["G1", "auto", "reading"], ["G2", "auto", "reading"]]);
refused("a teacher cannot read the feed", await rpc(VICTOR, `SELECT * FROM public.lesson_monitor_voice_answers()`), /Admins only/);
eq("the VM learns them", await valAs(ADMIN, `SELECT public.lesson_monitor_voice_learned($1, ARRAY['G1','G2'])`, [RB.rec]), 2);

// ---------------------------------------------------------------- 7. the teacher confirms one, corrects the other
eq("the teacher confirms a reading that taught by itself", await name(VICTOR, RB.rep, "G2", "child", ANNA), null);
eq("it is now the teacher's, and the VM learns it again as the teacher's", await answers(RB.rec), [["G2", "teacher", "reading"]]);
eq("and it counts", await trust(), [3, true, null]);
const tombs = async () => (await rowsAs(ADMIN, `SELECT recording_id, group_key FROM public.lesson_monitor_voice_untrains()`))
  .map((r) => [r.recording_id === RB.rec ? "RB" : r.recording_id, r.group_key]);
eq("confirming leaves no tombstone", await tombs(), []);
eq("the teacher says the other one was not Anna", await name(VICTOR, RB.rep, "G1", "unknown"), null);
eq("Anna's readings wait again: paused, count back to 0", await trust(), [0, false, "teacher_corrected"]);
eq("and the VM is told to forget what it learned from it", await tombs(), [["RB", "G1"]]);
eq("a paused child's next reading waits", whys(await auto(ADMIN, RB.rec, [{ key: "G4", student: ANNA }])), { G4: "paused" });
refused("a teacher cannot read the tombstones", await rpc(VICTOR, `SELECT * FROM public.lesson_monitor_voice_untrains()`), /Admins only/);
refused("nor close them", await rpc(VICTOR, `SELECT public.lesson_monitor_voice_untrained(ARRAY[1]::bigint[])`), /Admins only/);
refused("nor a TA", await rpc(TAU, `SELECT * FROM public.lesson_monitor_voice_untrains()`), /Admins only/);
eq("the VM learns the teacher's confirmation", await valAs(ADMIN, `SELECT public.lesson_monitor_voice_learned($1, ARRAY['G2'])`, [RB.rec]), 1);
eq("the teacher clears it (undo)", await name(VICTOR, RB.rep, "G2", null), null);
eq("a cleared answer the VM learned from leaves a tombstone", await tombs(), [["RB", "G1"], ["RB", "G2"]]);
eq("taking back a confirmation takes it off the count", await trust(), [0, false, "teacher_corrected"]);
const tombId = async (g) => (await one(`SELECT id FROM public.lesson_monitor_voice_untrain WHERE recording_id = $1 AND group_key = $2`, [RB.rec, g])).id;
eq("the VM took G1 out", await valAs(ADMIN, `SELECT public.lesson_monitor_voice_untrained($1::bigint[])`, [[await tombId("G1")]]), 1);
eq("...so only G2 is left", await tombs(), [["RB", "G2"]]);
eq("the teacher answers G2 again", await name(VICTOR, RB.rep, "G2", "child", ANNA), null);
eq("one new confirmation since the pause", await trust(), [1, false, "teacher_corrected"]);
eq("the VM learns it (which takes the old samples out first)", await valAs(ADMIN, `SELECT public.lesson_monitor_voice_learned($1, ARRAY['G2'])`, [RB.rec]), 1);
eq("a tombstone a later learning covers is not listed", await tombs(), []);
eq("and is closed on the next call", [await valAs(ADMIN, `SELECT public.lesson_monitor_voice_untrained(ARRAY[]::bigint[])`),
  (await one(`SELECT done_at IS NOT NULL AS done FROM public.lesson_monitor_voice_untrain WHERE id = $1`, [await tombId("G2")])).done], [0, true]);
eq("the teacher confirms the reading that waited", await name(VICTOR, RB.rep, "G4", "child", ANNA), null);
eq("two new confirmations lift the pause", await trust(), [2, true, null]);
res = await auto(ADMIN, RB.rec, [{ key: "G6", student: ANNA, detail: { score: 0.9, mic: "mic5", model: "Bad Model!" } }]);
eq("and the next reading teaches by itself again", res.named, ["G6"]);
eq("a bad mic or model is left out of the detail", (await one(`SELECT auto_detail FROM public.lesson_monitor_voice_groups
  WHERE report_id = $1 AND group_key = 'G6'`, [RB.rep])).auto_detail, { score: 0.9 });
eqObj("the audit says how many, never who", (await q(`SELECT detail FROM public.lesson_monitor_audit WHERE action = 'voice_groups_auto_named'
  ORDER BY id DESC LIMIT 1`))[0].detail, { named: 1, refused: 0, why: {} });

// ---------------------------------------------------------------- 8. the class's print status
const status = async (uid) => (await rowsAs(uid, `SELECT public.lesson_monitor_voice_print_status($1) AS v`, [VENUS]))[0].v;
const st = await status(VICTOR);
const sa = st.children.find((c) => c.name === "Anna"), sb = st.children.find((c) => c.name === "Binh"), sc = st.children.find((c) => c.name === "Chi");
eq("Anna's reading: confirmed, teaching by itself, one learned by itself, one waiting (a weak match)",
  [sa.reading.needed, sa.reading.confirmed, sa.reading.auto_since !== null, sa.reading.paused_at, sa.reading.auto_learned, sa.reading.waiting],
  [2, 2, true, null, 1, 1]);
eq("a child with no reading yet", [sc.reading.confirmed, sc.reading.auto_since, sc.reading.waiting], [0, null, 0]);
const annaScript = sa.roll_calls.find((r) => r.part === "script");
eq("the daily reading's row: its script (from the lesson's mark), the mic, how it was answered",
  [annaScript.script_id, annaScript.mic, annaScript.outcome, annaScript.answer, annaScript.source, annaScript.confirmed, annaScript.auto],
  ["junior-12", "mic2", "group", "unknown", "teacher", false, false]);
eq("Binh's refused reading keeps the report's own script and its code",
  sb.roll_calls.filter((r) => r.part === "script").map((r) => [r.script_id, r.reason, r.clean_s]), [["junior-12", "too_little_speech", 5.1]]);
eq("the old roll call is still there, confirmed by the teacher",
  sa.roll_calls.filter((r) => r.part !== "script").map((r) => [r.part, r.confirmed, r.source]), [["read", true, "teacher"]]);
eq("...and as whom it was answered", sa.roll_calls.filter((r) => r.part === "read").map((r) => r.answered_child), [ANNA]);
eq("full roll calls done, any outcome, daily readings not counted (Anna, Binh, Chi)",
  [sa.roll_calls_done, sb.roll_calls_done, sc.roll_calls_done], [1, 1, 0]);
ok("no transcript line leaves the report", !JSON.stringify(st).includes("SECRET LINE"));
refused("a parent cannot read it", await rpc(PARENT, `SELECT public.lesson_monitor_voice_print_status($1)`, [VENUS]), /teachers and admins/);
refused("nor another class's teacher", await rpc(OTHER, `SELECT public.lesson_monitor_voice_print_status($1)`, [VENUS]), /teachers and admins/);
refused("the internal reader is not callable", await rpc(VICTOR, `SELECT * FROM public.lesson_monitor__roll_call_rows($1, CURRENT_DATE - 30)`, [VENUS]), /permission denied/);

// ---------------------------------------------------------------- 9. Admin > Voices: teacher answers only
eq("the teacher names an older VM's voice group (its guess was wrong)", await name(VICTOR, RC.rep, "G1", "child", ANNA), null);
const ov = await valAs(ADMIN, `SELECT public.lesson_monitor_voice_overview()`);
const teacherAnswered = (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_groups WHERE answer_source = 'teacher'`)).n;
eq("accuracy of the shown guess counts ordinary voice groups answered by a teacher only",
  [ov.groups.suggested, ov.groups.suggested_answered_child, ov.groups.suggested_right], [3, 2, 1]);
eq("auto answers on their own, and the one a teacher corrected",
  [ov.groups.auto, ov.groups.auto_corrected, ov.groups.answered === teacherAnswered], [1, 1, true]);
eqObj("groups by kind", ov.groups.by_kind, { voice: 6, enrol: 3, roll_call: 2, reading: 10 });
eqObj("the children's readings", ov.readings, { needed: 2, teaching_by_themselves: 1, paused: 0, waiting: 0 });
ok("by class and by week count auto apart", ov.by_class[0].auto === 1 && ov.by_week.some((w) => w.auto === 1), JSON.stringify(ov.by_class));
refused("a teacher cannot read the overview", await rpc(VICTOR, `SELECT public.lesson_monitor_voice_overview()`), /Admins only/);

// ---------------------------------------------------------------- 9b. an older VM's save, the spot check, the screens' reader
const RD = await report(S2, 7, { mics: { teacher_worn: true, enrol: { turns: 0, groups: ["G3"], refused: [], roll_call: [
  { child: BINH, part: "read", outcome: "group", group: "G1" },
  { child: ANNA, part: "script", outcome: "group", group: "G2" },
  { child: BINH, part: "talk", outcome: "refused", reason: "no_mic_heard", group: "G4" }] } } });
eq("a VM older than this file saves a lesson with a roll call (no kind sent)", await save(ADMIN, RD.rec, [
  { key: "G1", seconds: 30, lines: 0, suggested: null, score: null }, { key: "G2", seconds: 12, lines: 0, suggested: null, score: null },
  { key: "G3", seconds: 20, lines: 0, suggested: null, score: null }, { key: "G4", seconds: 6, lines: 1, suggested: null, score: null },
  { key: "G5", seconds: 8, lines: 2, suggested: null, score: null }]), null);
eq("...each group takes its kind from the report, never 'voice' for a roll call (a refused part says nothing)",
  Object.fromEntries(Object.entries(await groupsOf(RD.rep, "kind")).map(([k, v]) => [k, v[0]])),
  { G1: "roll_call", G2: "reading", G3: "enrol", G4: "voice", G5: "voice" });

const RE = await report(LESSON, 0, { mics: { teacher_worn: true, enrol: { turns: 0, groups: [], refused: [], roll_call: [
  { child: ANNA, part: "script", outcome: "group", seconds: 25, clean_s: 13, mic: "mic1", group: "G1", script_id: "junior-07" },
  { child: ANNA, part: "script", outcome: "group", seconds: 24, clean_s: 12, mic: "mic1", group: "G2", script_id: "junior-07" },
  { child: ANNA, part: "script", outcome: "group", seconds: 23, clean_s: 11, mic: "mic1", group: "G3", script_id: "junior-07" }] } } });
eq("the VM saves today's readings, one a spot check", await save(ADMIN, RE.rec, [
  { key: "G1", seconds: 13, lines: 0, suggested: ANNA, score: 0.84, kind: "reading" },
  { key: "G2", seconds: 12, lines: 0, suggested: ANNA, score: 0.83, kind: "reading" },
  { key: "G3", seconds: 11, lines: 0, suggested: ANNA, score: 0.85, kind: "reading", wait: "check" }]), null);
eq("the spot check is not stored: the lesson's teacher cannot tell the engine was sure (D8)", (await rowsAs(VICTOR,
  `SELECT wait_reason FROM public.lesson_monitor_voice_groups WHERE report_id = $1 AND group_key = 'G3'`, [RE.rep]))[0].wait_reason, null);
res = await auto(ADMIN, RE.rec, [{ key: "G1", student: ANNA, detail: { score: 0.84 } }, { key: "G2", student: ANNA, detail: { score: 0.83 } }]);
eq("Anna's two readings teach by themselves", res.named, ["G1", "G2"]);

// the status RPC's real rows, read by the screens' own reader
const stE = await status(VICTOR);
const autoRow = stE.children.find((c) => c.student_id === ANNA).roll_calls.find((r) => r.session_id === LESSON && r.group === "G1");
eq("an auto row says so, and as whom", [autoRow.answer, autoRow.answered_child, autoRow.source, autoRow.confirmed, autoRow.auto, autoRow.script_id],
  ["child", ANNA, "auto", false, true, "junior-07"]);
const uiAnna = UI.readStatus(stE).children.find((c) => c.id === ANNA);
const uiAuto = uiAnna.rollCalls.find((r) => r.sessionId === LESSON && r.group === "G1");
eq("the screens read it as learned by itself, as Anna", [uiAuto.autoLearned, uiAuto.confirmed, uiAuto.source, uiAuto.studentId],
  [true, false, "auto", ANNA]);
eq("...worded \"Learned by itself\", never \"Named as someone else\"", UI.resultWords(uiAuto, () => "another child", { childName: "Anna" }).title,
  "Learned by itself");
const uiRead = uiAnna.rollCalls.find((r) => r.part === "read");
eq("a teacher's confirmation reads as confirmed", [uiRead.confirmed, uiRead.autoLearned, UI.resultWords(uiRead, () => "x", { childName: "Anna" }).title],
  [true, false, "Confirmed"]);
eq("the full roll calls done reach the screens", [uiAnna.rollCallCount, UI.rollCallsDone(uiAnna)], [1, 1]);

// confirm-then-undo of a reading that taught by itself (its samples are on the VM, the group no longer marked learned)
const tombsOf = async (rec) => (await rowsAs(ADMIN, `SELECT group_key FROM public.lesson_monitor_voice_untrains() WHERE recording_id = $1`,
  [rec])).map((r) => r.group_key);
const feedOf = async (rec) => (await answers(rec)).map((r) => r[0]);
eq("the VM learns G1 (its samples added first)", await valAs(ADMIN, `SELECT public.lesson_monitor_voice_learned($1, ARRAY['G1'])`, [RE.rec]), 1);
const annaBefore = await trust();
eq("the teacher confirms it", await name(VICTOR, RE.rep, "G1", "child", ANNA), null);
eq("...it waits to be learned again, as the teacher's", await feedOf(RE.rec), ["G1", "G2"]);
eq("the teacher takes the confirmation back", await name(VICTOR, RE.rep, "G1", null), null);
eq("...the VM is told to take G1's samples out", [await tombsOf(RE.rec), await feedOf(RE.rec)], [["G1"], ["G2"]]);
eq("...and Anna's count is as it was", await trust(), annaBefore);
// a clear of a reading that taught by itself, while its learned mark failed (the samples are on the VM)
eq("the teacher clears G2, which taught by itself", await name(VICTOR, RE.rep, "G2", null), null);
eq("...the VM is told to take its samples out too", (await tombsOf(RE.rec)).sort(), ["G1", "G2"]);
eq("...and Anna's readings wait again: clearing one is a correction", await trust(), [0, false, "teacher_corrected"]);
eq("the audit says a reading that taught by itself was corrected", (await one(`SELECT detail->>'corrected_auto' AS c, detail->>'untrain' AS u
  FROM public.lesson_monitor_audit WHERE action = 'voice_group_named' ORDER BY id DESC LIMIT 1`)), { c: "true", u: "true" });
eq("the VM took them out", await valAs(ADMIN, `SELECT public.lesson_monitor_voice_untrained(ARRAY(SELECT id FROM public.lesson_monitor_voice_untrain
  WHERE recording_id = $1))`, [RE.rec]), 2);
eq("...nothing left for this lesson", await tombsOf(RE.rec), []);
eq("a first answer leaves no tombstone", [await name(VICTOR, RE.rep, "G3", "child", ANNA), await tombsOf(RE.rec)], [null, []]);

// ---------------------------------------------------------------- 10. pause, consent and delete everything
refused("a teacher cannot pause a child's readings", await rpc(VICTOR, `SELECT public.lesson_monitor_pause_voice_reading($1)`, [ANNA]), /Admins only/);
eq("an admin pauses Anna's", await valAs(ADMIN, `SELECT public.lesson_monitor_pause_voice_reading($1)`, [ANNA]), { paused: true });
eq("paused by an admin", await trust(), [0, false, "admin"]);
eq("a child without consent has nothing to pause", await valAs(ADMIN, `SELECT public.lesson_monitor_pause_voice_reading($1)`, [CHI]), { paused: false });
eq("a confirmation for Binh", await name(VICTOR, RB.rep, "G3", "child", BINH), null);
eq("Binh has one", await trust(BINH), [1, false, null]);
eq("Binh's parents withdraw his voiceprint consent",
  await rpc(ADMIN, `SELECT public.lesson_monitor_record_voiceprint_consent($1,'withdrawn','phoned')`, [BINH]), null);
eq("his trust row is gone", await trust(BINH), null);
eq("and a teacher's confirmation does not bring it back", [await name(VICTOR, RB.rep, "G3", null), await name(VICTOR, RB.rep, "G3", "child", BINH), await trust(BINH)],
  [null, null, null]);
const DAO = (await one(`INSERT INTO public.students (full_name) VALUES ('Dao') RETURNING id`)).id;
await q(`INSERT INTO public.lesson_monitor_voiceprint_consents (student_id, status, note, recorded_by) VALUES ($1,'granted','form',$2)`, [DAO, ADMIN]);
await q(`INSERT INTO public.lesson_monitor_voice_reading_trust (student_id, confirmed, auto_since) VALUES ($1, 2, now())`, [DAO]);
eq("Dao's readings teach by themselves", await trust(DAO), [2, true, null]);
await q(`DELETE FROM public.lesson_monitor_voiceprint_consents WHERE student_id = $1`, [DAO]);
eq("his consent row deleted (not withdrawn): the trust row goes with it", await trust(DAO), null);

// ---------------------------------------------------------------- 11. does today's lesson have the daily reading?
const today = async (uid, sess = LESSON) => {
  let out = null;
  const msg = await tryAs(uid, async () => { out = (await db.query(`SELECT public.lesson_voice_reading_today($1) AS v`, [sess])).rows[0].v; });
  return msg === null ? out : msg;
};
const pick = (v, keys) => typeof v === "string" ? v : keys.map((k) => v[k]);
eq("the monitor is off for Venus", pick(await today(TAU), ["applies", "why_not"]), [false, "no_monitor"]);
await db.exec(`SET session_replication_role = replica`);
await q(`INSERT INTO public.lesson_monitor_classes (class_id, enabled, teacher_id, consent_wording_version, consent_note,
  enabled_by, enabled_at, starts_on, ends_on) VALUES ($1, true, $2, 'v1', 'signed', $3, now(), CURRENT_DATE - 20, CURRENT_DATE + 10),
  ($4, true, $5, 'v1', 'signed', $3, now(), CURRENT_DATE - 20, CURRENT_DATE + 10)`, [VENUS, tVictor, ADMIN, PLUTO, tOther]);
await db.exec(`SET session_replication_role = origin`);
eq("on, but no Lark mics yet", pick(await today(TAU), ["applies", "why_not"]), [false, "no_lark"]);
await q(`INSERT INTO public.lesson_mic_seats (session_id, class_id, student_id, mic, set_by) VALUES ($1,$2,$3,2,$4)`, [LESSON, VENUS, ANNA, VICTOR]);
let t = await today(TAU);
eq("a mic seat for the lesson: it applies", pick(t, ["applies", "why_not", "class_id", "curriculum", "age_range"]),
  [true, null, VENUS, "Oxford Discover 1", "7 - 9"]);
eq("the fourth lesson of the class (a cancelled one counts)", [t.ordinal, (await today(VICTOR, S1)).ordinal, (await today(VICTOR, LATER)).ordinal], [3, 0, 4]);
eq("no register yet: every child with consent; one has read, two had a turn (Binh's full roll call)",
  pick(t, ["present", "done", "turns", "register_taken"]), [1, 1, 2, false]);
await q(`UPDATE public.lesson_monitor_voiceprint_consents SET status = 'granted' WHERE student_id = $1`, [BINH]);
eq("Binh's consent back: two children", (await today(TAU)).present, 2);
await q(`INSERT INTO public.attendance (session_id, student_id, status, marked_by) VALUES ($1,$2,'Present',NULL)`, [LESSON, ANNA]);
eq("a placeholder mark is not a register", pick(await today(TAU), ["present", "register_taken"]), [2, false]);
await q(`INSERT INTO public.attendance (session_id, student_id, status, marked_by) VALUES ($1,$2,'Absent',$3)`, [LESSON, BINH, VICTOR]);
eq("the register taken: Present and Late only", pick(await today(TAU), ["present", "register_taken"]), [1, true]);
await q(`UPDATE public.attendance SET status = 'Late', marked_by = $3 WHERE session_id = $1 AND student_id = $2`, [LESSON, BINH, VICTOR]);
eq("a late child counts", (await today(TAU)).present, 2);
await mark(VICTOR, "student", [BINH], "script", "junior-07");
eq("two have read; a child with a reading and a roll call is one turn", pick(await today(TAU), ["done", "turns"]), [2, 2]);
refused("a parent cannot ask", await today(PARENT), /Only the staff/);
refused("nor another class's teacher", await today(OTHER), /Only the staff/);

// Pluto: Lark evidence from an imported mic track, and a class whose children have no voiceprint consent
await db.exec(`ALTER TABLE public.class_recording_tracks DROP CONSTRAINT IF EXISTS class_recording_tracks_track_check;
  ALTER TABLE public.class_recording_tracks ADD CONSTRAINT class_recording_tracks_track_check
    CHECK (track IN ('teacher', 'room', 'mic1', 'mic2', 'mic3', 'mic4'))`);   // as 20261128120000 makes it
const PLESSON = await session(PLUTO, tOther, 0);
const plutoTrack = async (daysAgo) => {
  await db.exec(`SET session_replication_role = replica`);
  const pastSession = await session(PLUTO, tOther, daysAgo, "08:00");
  const rec = (await one(`INSERT INTO public.class_recordings (class_id, session_id, armed_session_id, session_date,
    scheduled_start, scheduled_end, capture_opens_at, capture_closes_at, status, format, max_duration_ms,
    min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by, delete_after, started_at, pre_start_ms)
    VALUES ($1,$2,$2,CURRENT_DATE - $4::int, now(), now() + interval '90 min', now() - interval '5 min', now() + interval '100 min',
    'complete', 'flac', 6000000, 100, 5000, 600000, 0.5, $3, now() + interval '30 days', now() - interval '60 s', 0) RETURNING id`,
    [PLUTO, pastSession, OTHER, daysAgo])).id;
  await q(`INSERT INTO public.class_recording_tracks (recording_id, track) VALUES ($1, 'room'), ($1, 'mic3')`, [rec]);
  await db.exec(`SET session_replication_role = origin`);
};
await plutoTrack(40);
eq("a Lark lesson 40 days ago is too old", pick(await today(OTHER, PLESSON), ["applies", "why_not"]), [false, "no_lark"]);
await plutoTrack(10);
eq("one 10 days ago counts; nobody in Pluto has voiceprint consent", pick(await today(OTHER, PLESSON), ["applies", "why_not", "present"]), [false, "no_consent", 0]);
await q(`INSERT INTO public.lesson_monitor_voiceprint_consents (student_id, status, note, recorded_by) VALUES ($1,'granted','form',$2)`, [PIPPA, ADMIN]);
eq("with consent it applies", pick(await today(OTHER, PLESSON), ["applies", "why_not", "present", "ordinal"]), [true, null, 1, 2]);
refused("Venus's teacher cannot ask about Pluto's lesson", await today(VICTOR, PLESSON), /Only the staff/);

// ---------------------------------------------------------------- 12. delete everything takes the trust rows
await q(`UPDATE public.lesson_monitor_voice_reading_trust SET confirmed = 2, auto_since = now(), paused_at = NULL, paused_reason = NULL WHERE student_id = $1`, [ANNA]);
const before = (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_untrain`)).n;
const del = await valAs(ADMIN, `SELECT public.lesson_monitor_delete_everything('DELETE ALL PILOT DATA', false)`);
eq("delete everything takes the trust rows and leaves nothing", [del.reading_trust, del.left], [1, 0]);
eq("the tombstones stay (ids only: how the VM forgets)", (await one(`SELECT count(*)::int AS n FROM public.lesson_monitor_voice_untrain`)).n, before);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
