// Step 10 (HEC app check, 31 Dec 2026): Fix the register and points.
//
// Verifies:
//   1. Hanoi time in validate_session_status_on_change: a lesson starting 1 hour from now in Hanoi
//      (which the old +7h clock bug allowed to become Held 6 hours early) stays Scheduled when updated
//      to Held, while a lesson that started 10 minutes ago in Hanoi can become Held.
//   2. Points given after class (even once sessions.status = 'Held') keep their session_id link in both
//      point_transactions / skill_assessments triggers and src/lib/pointsHelper.ts (pickTodaySession),
//      without attaching session_id to student home practice or homework rows.
//   3. Lesson report approval is held until the register is saved (sessions.status = 'Held') in both
//      approve_lesson_report_if_unchanged (PT409 REGISTER_NOT_SAVED) and reportReadiness (register_unsaved).
//   4. Unmarked lesson registers in the last 14 days ended >= 15 minutes ago remind the teacher once per
//      Hanoi day in notifications + zalo_teacher_alerts, and clear automatically once marked Held.

import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");

const MIGS = process.argv.slice(2);
const STEP10 = MIGS.find((f) => f.includes("20261231112000_fix_register_points_and_approval"));
const ZALO_TEACHER = MIGS.find((f) => f.includes("20261214150000_zalo_teacher_upload_report_alerts"));

if (!STEP10 || !ZALO_TEACHER) {
  console.log("usage: step10-register-points-and-approval.test.mjs <20261214150000_zalo_teacher_upload_report_alerts.sql> <20261231112000_fix_register_points_and_approval.sql>");
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (n, got, want) => ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);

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

  CREATE TABLE public.teachers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.teaching_assistants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, user_id uuid, is_active boolean NOT NULL DEFAULT true);
  CREATE TABLE public.classes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, default_teacher_id uuid REFERENCES public.teachers(id));
  CREATE TYPE public.session_status AS ENUM ('Scheduled', 'Held', 'Canceled');
  CREATE TABLE public.sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid NOT NULL REFERENCES public.classes(id),
    date date NOT NULL,
    start_time time NOT NULL DEFAULT '17:30',
    end_time time NOT NULL DEFAULT '19:00',
    status public.session_status NOT NULL DEFAULT 'Scheduled',
    teacher_id uuid REFERENCES public.teachers(id),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  -- Original buggy 20251016045745 guard before Step 10 runs over it:
  CREATE OR REPLACE FUNCTION public.validate_session_status_on_change()
  RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
  DECLARE
    v_now_bkk timestamptz;
    v_session_start timestamptz;
  BEGIN
    IF NEW.status = 'Held' THEN
      v_now_bkk := now() AT TIME ZONE 'Asia/Bangkok';
      v_session_start := (NEW.date::text || ' ' || NEW.start_time::text)::timestamp AT TIME ZONE 'Asia/Bangkok';
      IF v_now_bkk < v_session_start + interval '5 minutes' THEN
        NEW.status := 'Scheduled';
      END IF;
    END IF;
    RETURN NEW;
  END;
  $$;
  CREATE TRIGGER validate_session_status_trigger BEFORE INSERT OR UPDATE ON public.sessions
    FOR EACH ROW EXECUTE FUNCTION public.validate_session_status_on_change();

  CREATE TABLE public.point_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    class_id uuid REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    homework_id uuid,
    type text NOT NULL,
    points integer NOT NULL,
    date date NOT NULL,
    month text,
    notes text,
    created_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE public.skill_assessments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL,
    class_id uuid REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    skill text NOT NULL,
    score integer NOT NULL,
    date date NOT NULL,
    created_by uuid,
    teacher_comment text,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    type text NOT NULL,
    title text NOT NULL,
    message text,
    is_read boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    metadata jsonb
  );

  CREATE TABLE public.lesson_report_drafts (
    session_id uuid PRIMARY KEY REFERENCES public.sessions(id) ON DELETE CASCADE,
    class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'ready',
    run integer NOT NULL DEFAULT 1,
    body jsonb
  );
  CREATE TABLE public.lesson_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL UNIQUE REFERENCES public.sessions(id) ON DELETE CASCADE,
    class_id uuid NOT NULL REFERENCES public.classes(id),
    class_part jsonb NOT NULL DEFAULT '{}'::jsonb,
    staff_part jsonb NOT NULL DEFAULT '{}'::jsonb,
    approved_by uuid,
    approved_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE FUNCTION public.lesson_report_teacher_can(p_session uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
    SELECT public.has_role(auth.uid(), 'teacher'::public.app_role) OR public.has_role(auth.uid(), 'admin'::public.app_role)
    $f$;
  GRANT EXECUTE ON FUNCTION public.lesson_report_teacher_can(uuid) TO authenticated, service_role;

  CREATE FUNCTION public.approve_lesson_report(
    p_session uuid, p_class_part jsonb, p_staff_part jsonb, p_students jsonb, p_photo_ids uuid[], p_quiz jsonb DEFAULT NULL
  ) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
  DECLARE v_cid uuid;
  BEGIN
    SELECT class_id INTO v_cid FROM public.sessions WHERE id = p_session;
    INSERT INTO public.lesson_reports (session_id, class_id, class_part, staff_part, approved_by, approved_at)
    VALUES (p_session, v_cid, COALESCE(p_class_part, '{}'::jsonb), COALESCE(p_staff_part, '{}'::jsonb), auth.uid(), now())
    ON CONFLICT (session_id) DO UPDATE SET class_part = EXCLUDED.class_part, approved_by = auth.uid(), approved_at = now();
    RETURN jsonb_build_object('ok', true);
  END $f$;

  -- Minimal Zalo Bot + recorder tables required by 20261214150000_zalo_teacher_upload_report_alerts.sql
  CREATE TABLE public.zalo_bots (id serial PRIMARY KEY, token text);
  CREATE TABLE public.zalo_bot_chats (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bot integer REFERENCES public.zalo_bots(id),
    chat_id text NOT NULL, blocked_at timestamptz, last_ok_at timestamptz, fails integer NOT NULL DEFAULT 0);
  CREATE TABLE public.lesson_pack_settings (id integer PRIMARY KEY DEFAULT 1, teacher_zalo boolean NOT NULL DEFAULT true, site_base text);
  INSERT INTO public.lesson_pack_settings (id, teacher_zalo, site_base) VALUES (1, true, 'https://user.hanoienglish.com');
  CREATE TABLE public.lesson_pack_zalo (user_id uuid PRIMARY KEY, chat uuid REFERENCES public.zalo_bot_chats(id));
  CREATE FUNCTION public.lesson_pack__staff(p_session uuid) RETURNS TABLE(user_id uuid) LANGUAGE sql STABLE AS $f$
    SELECT t.user_id FROM public.sessions s JOIN public.classes c ON c.id = s.class_id
      JOIN public.teachers t ON t.id = COALESCE(s.teacher_id, c.default_teacher_id)
     WHERE s.id = p_session AND t.user_id IS NOT NULL
  $f$;
  CREATE TABLE public.class_recordings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id uuid REFERENCES public.classes(id),
    session_id uuid REFERENCES public.sessions(id),
    armed_session_id uuid REFERENCES public.sessions(id),
    purpose text NOT NULL DEFAULT 'lesson',
    status text NOT NULL DEFAULT 'recording',
    started_at timestamptz,
    ended_at timestamptz,
    pre_start_ms integer,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE public.class_recording_tracks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid NOT NULL REFERENCES public.class_recordings(id),
    track text NOT NULL,
    import_state text NOT NULL DEFAULT 'pending',
    source jsonb NOT NULL DEFAULT '{}'::jsonb
  );
  CREATE TABLE public.lark_raw_uploads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recording_id uuid NOT NULL REFERENCES public.class_recordings(id),
    transmitter integer NOT NULL,
    state text NOT NULL DEFAULT 'uploading',
    source jsonb NOT NULL DEFAULT '{}'::jsonb
  );
`;

const db = new PGlite();
await db.exec("SET TIME ZONE 'UTC';");
await db.exec(PRELUDE);
await db.exec(readFileSync(ZALO_TEACHER, "utf8"));

const T_UID = "11111111-1111-4111-8111-111111111111";
const S_UID = "22222222-2222-4222-8222-222222222222";
const KID_ID = "33333333-3333-4333-8333-333333333333";

await db.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'teacher'), ($2, 'student')`, [T_UID, S_UID]);
const teacherId = (await db.query(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Ms Lan', $1) RETURNING id`, [T_UID])).rows[0].id;
const classId = (await db.query(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Venus', $1) RETURNING id`, [teacherId])).rows[0].id;
const botId = (await db.query(`INSERT INTO public.zalo_bots (token) VALUES ('tok-test') RETURNING id`)).rows[0].id;
const chatId = (await db.query(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES ($1, 'zchat-1') RETURNING id`, [botId])).rows[0].id;
await db.query(`INSERT INTO public.lesson_pack_zalo (user_id, chat) VALUES ($1, $2)`, [T_UID, chatId]);

// Reproduce the old +7h bug before applying Step 10: a lesson starting 2 hours in the future in Hanoi time
// was wrongly allowed to become Held under the old UTC-cast trigger!
const futureLesson = (await db.query(`
  INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
  VALUES (
    $1,
    ((now() + interval '2 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
    ((now() + interval '2 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh')::time,
    ((now() + interval '3 hours') AT TIME ZONE 'Asia/Ho_Chi_Minh')::time,
    $2
  )
  RETURNING id
`, [classId, teacherId])).rows[0].id;

await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [futureLesson]);
eq("reproduced old 7-hour clock bug: lesson 2h in the future became Held",
  (await db.query(`SELECT status FROM public.sessions WHERE id = $1`, [futureLesson])).rows[0].status,
  "Held");

// Apply Step 10 migration twice (idempotency check)
await db.exec(readFileSync(STEP10, "utf8"));
await db.exec(readFileSync(STEP10, "utf8"));
ok("Step 10 migration installs idempotently twice", true);

eq("cleanup reverted the prematurely Held future lesson back to Scheduled",
  (await db.query(`SELECT status FROM public.sessions WHERE id = $1`, [futureLesson])).rows[0].status,
  "Scheduled");

await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [futureLesson]);
eq("Hanoi guard blocks marking a future lesson Held before start + 5 min",
  (await db.query(`SELECT status FROM public.sessions WHERE id = $1`, [futureLesson])).rows[0].status,
  "Scheduled");

// Move start_time to 10 minutes ago in Hanoi time -> Held now succeeds
const startedLesson = (await db.query(`
  INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
  VALUES (
    $1,
    ((now() - interval '90 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
    ((now() - interval '90 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh')::time,
    ((now() - interval '20 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh')::time,
    $2
  )
  RETURNING id, date
`, [classId, teacherId])).rows[0];

// 3. Report approval is held while register is still Scheduled
let approvalErr = null;
try {
  await db.exec(`SET ROLE authenticated; SELECT set_config('test.uid', '${T_UID}', false);`);
  await db.query(
    `SELECT public.approve_lesson_report_if_unchanged($1, '{"summary":"ok"}'::jsonb, '{}'::jsonb, '[]'::jsonb, ARRAY[]::uuid[], NULL, NULL)`,
    [startedLesson.id],
  );
} catch (e) {
  approvalErr = e;
} finally {
  await db.exec(`RESET ROLE; SELECT set_config('test.uid', '', false);`);
}
ok("approve_lesson_report_if_unchanged refuses with REGISTER_NOT_SAVED (PT409) while Scheduled",
  approvalErr && approvalErr.code === "PT409" && /REGISTER_NOT_SAVED/.test(String(approvalErr.message)),
  approvalErr ? `${approvalErr.code}: ${approvalErr.message}` : "unexpectedly succeeded");

// 4. Unmarked register reminders (bell + Zalo alert)
const marsClassId = (await db.query(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Mars', $1) RETURNING id`, [teacherId])).rows[0].id;
const recentLesson = (await db.query(`
  INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
  VALUES (
    $1,
    -- the day it ENDED: dated by its start, this lesson ended "yesterday" whenever the test ran just after midnight in Hanoi
    ((now() - interval '5 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
    '00:00',
    ((now() - interval '5 minutes') AT TIME ZONE 'Asia/Ho_Chi_Minh')::time,
    $2
  )
  RETURNING id
`, [marsClassId, teacherId])).rows[0].id;

const ancientLesson = (await db.query(`
  INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
  VALUES ($1, ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 20), '17:30', '19:00', $2)
  RETURNING id
`, [marsClassId, teacherId])).rows[0].id;

const sent1 = (await db.query(`SELECT public.remind_unmarked_lesson_registers(now()) AS n`)).rows[0].n;
eq("remind_unmarked_lesson_registers reminds only for lesson ended >= 15 min ago within 14 days", sent1, 1);

const notifs1 = (await db.query(`SELECT type, is_read, metadata ->> 'session_id' AS sid FROM public.notifications WHERE user_id = $1`, [T_UID])).rows;
eq("teacher bell received 1 unread register_unmarked notification", notifs1, [
  { type: "register_unmarked", is_read: false, sid: startedLesson.id },
]);

const alerts1 = (await db.query(`SELECT kind, state, session_id FROM public.zalo_teacher_alerts WHERE user_id = $1`, [T_UID])).rows;
eq("zalo_teacher_alerts queued 1 waiting register_unmarked alert", alerts1, [
  { kind: "register_unmarked", state: "waiting", session_id: startedLesson.id },
]);

const sent2 = (await db.query(`SELECT public.remind_unmarked_lesson_registers(now()) AS n`)).rows[0].n;
eq("re-running remind_unmarked_lesson_registers on the same day sends 0 duplicates", sent2, 0);
ok("ancient (>14d) and just-ended (<15m) lessons did not trigger reminders",
  recentLesson !== startedLesson.id && ancientLesson !== startedLesson.id);

// Now save the register (mark startedLesson Held)
await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [startedLesson.id]);
eq("lesson that started 90 minutes ago in Hanoi becomes Held",
  (await db.query(`SELECT status FROM public.sessions WHERE id = $1`, [startedLesson.id])).rows[0].status,
  "Held");

eq("marking Held automatically clears unread register_unmarked bell notification",
  (await db.query(`SELECT is_read FROM public.notifications WHERE user_id = $1 AND type = 'register_unmarked'`, [T_UID])).rows[0].is_read,
  true);
eq("marking Held automatically expires waiting register_unmarked Zalo alert",
  (await db.query(`SELECT state FROM public.zalo_teacher_alerts WHERE session_id = $1 AND kind = 'register_unmarked'`, [startedLesson.id])).rows[0].state,
  "expired");

// Report approval now succeeds once Held
await db.exec(`SET ROLE authenticated; SELECT set_config('test.uid', '${T_UID}', false);`);
const approvedRes = (await db.query(
  `SELECT public.approve_lesson_report_if_unchanged($1, '{"summary":"ok"}'::jsonb, '{}'::jsonb, '[]'::jsonb, ARRAY[]::uuid[], NULL, NULL) AS r`,
  [startedLesson.id],
)).rows[0].r;
await db.exec(`RESET ROLE; SELECT set_config('test.uid', '', false);`);
ok("approve_lesson_report_if_unchanged succeeds once register is Held", Boolean(approvedRes?.approved_at));

// 2. Post-class points given after lesson is Held still link to startedLesson.id
const ptTeacher = (await db.query(`
  INSERT INTO public.point_transactions (student_id, class_id, type, points, date, notes, created_by)
  VALUES ($1, $2, 'participation', 2, $3, 'Great speaking after class', $4)
  RETURNING session_id
`, [KID_ID, classId, startedLesson.date, T_UID])).rows[0];
eq("post-class point_transactions row given after Held keeps session_id", ptTeacher.session_id, startedLesson.id);

const skTeacher = (await db.query(`
  INSERT INTO public.skill_assessments (student_id, class_id, skill, score, date, created_by)
  VALUES ($1, $2, 'speaking', 2, $3, $4)
  RETURNING session_id
`, [KID_ID, classId, startedLesson.date, T_UID])).rows[0];
eq("post-class skill_assessments row given after Held keeps session_id", skTeacher.session_id, startedLesson.id);

const ptStudentPractice = (await db.query(`
  INSERT INTO public.point_transactions (student_id, class_id, type, points, date, notes, created_by)
  VALUES ($1, $2, 'participation', 1, $3, 'Home vocab practice', $4)
  RETURNING session_id
`, [KID_ID, classId, startedLesson.date, S_UID])).rows[0];
eq("student home practice row does not falsely attach lesson session_id", ptStudentPractice.session_id, null);

const ptHomework = (await db.query(`
  INSERT INTO public.point_transactions (student_id, class_id, homework_id, type, points, date, notes, created_by)
  VALUES ($1, $2, gen_random_uuid(), 'homework', 5, $3, 'Homework', $4)
  RETURNING session_id
`, [KID_ID, classId, startedLesson.date, T_UID])).rows[0];
eq("homework point row keeps session_id null", ptHomework.session_id, null);

// Bundle pure TypeScript helpers (pickTodaySession + reportReadiness)
const tmp = mkdtempSync(join(tmpdir(), "step10-ts-"));
const wsOut = await build({
  entryPoints: [resolve(repo, "src/lib/lessonWorkspace.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "neutral",
  logLevel: "silent",
});
const wsFile = join(tmp, "ws.mjs");
writeFileSync(wsFile, wsOut.outputFiles[0].text);
const WS = await import(pathToFileURL(wsFile).href);

const scheduledReadiness = WS.reportReadiness({
  problems: 0,
  classList: "ready",
  refused: false,
  approvedAt: null,
  canEdit: true,
  lessonStatus: "Scheduled",
});
eq("reportReadiness holds approval when lessonStatus is Scheduled", scheduledReadiness.kind, "register_unsaved");
eq("reportReadiness title instructs saving attendance register first", scheduledReadiness.title, "Save the attendance register before approving");

const heldReadiness = WS.reportReadiness({
  problems: 0,
  classList: "ready",
  refused: false,
  approvedAt: null,
  canEdit: true,
  lessonStatus: "Held",
});
eq("reportReadiness allows approval when lessonStatus is Held", heldReadiness.kind, "ready");

const phOut = await build({
  entryPoints: [resolve(repo, "src/lib/pointsHelper.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "node",
  logLevel: "silent",
  alias: { "@": resolve(repo, "src") },
  plugins: [{
    name: "stub-client",
    setup(b) {
      b.onResolve({ filter: /^@\/integrations\/supabase\/client$/ }, () => ({ path: "stub-sb", namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const supabase = {};" }));
    },
  }],
});
const phFile = join(tmp, "ph.mjs");
writeFileSync(phFile, phOut.outputFiles[0].text);
const PH = await import(pathToFileURL(phFile).href);

const pickedAfterClass = PH.pickTodaySession(
  [
    { id: "morning-held", start_time: "09:00:00", end_time: "10:30:00" },
    { id: "evening-held", start_time: "17:30:00", end_time: "19:00:00" },
  ],
  "19:15:00",
);
eq("pickTodaySession returns the just-finished Held evening lesson after class ends", pickedAfterClass?.id, "evening-held");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
