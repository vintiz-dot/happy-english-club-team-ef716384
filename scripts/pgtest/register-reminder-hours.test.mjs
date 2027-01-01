// Task 2: No register reminders at night (20270102010000_register_reminder_hours.sql).
//
// Verifies:
//   1. Hanoi daytime window [08:00, 22:00): calls at 00:00, 07:59, 22:00, 23:59 Hanoi time return 0
//      and write zero rows to public.notifications and public.zalo_teacher_alerts so the day's key is not used up.
//   2. Consolidated next-day reminder: at 08:00 with 2 unmarked lessons from yesterday for the same teacher,
//      returns 1, writes 1 bell notification and 1 Zalo alert naming both classes, and emits 0 more at 08:15 / 21:59.
//   3. Next-day repeat while still unmarked: at 08:00 the day after, returns 1 again naming both open classes.
//   4. Per-teacher isolation: at 08:00 with 1 unmarked lesson each for two teachers, returns 2 and neither
//      teacher's notification or Zalo message names the other teacher's class.
//   5. Same-day evening reminder & late-evening cutoff: 19:20 for a 19:00 lesson today returns 1; a lesson ending
//      21:50 is not reminded at 21:59, 22:05, 00:05, or 07:59 and is first reminded at 08:00 the next day.
//   6. Partial & full register saves: marking one of two yesterday lessons at 07:30 leads 08:00 to return 1 naming
//      only the open lesson; saving remaining open lessons clears/expires digest reminders.
//   7. 14-day horizon: a 15-day-old unmarked lesson produces 0 reminders and 0 rows.

import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");

const MIGS = process.argv.slice(2);
const ZALO_TEACHER = MIGS.find((f) => f.includes("20261214150000_zalo_teacher_upload_report_alerts"));
const STEP10 = MIGS.find((f) => f.includes("20261231112000_fix_register_points_and_approval"));
const HOURS = MIGS.find((f) => f.includes("20270102010000_register_reminder_hours"));

if (!ZALO_TEACHER || !STEP10) {
  console.log(
    "usage: register-reminder-hours.test.mjs <20261214150000_zalo_teacher_upload_report_alerts.sql> <20261231112000_fix_register_points_and_approval.sql> [20270102010000_register_reminder_hours.sql]",
  );
  console.log("0 passed, 1 failed");
  process.exit(1);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => {
  console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`);
  c ? pass++ : fail++;
};
const canon = (v) =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );
const eq = (n, got, want) =>
  ok(n, canon(got) === canon(want), canon(got) === canon(want) ? "" : `got ${canon(got)}, want ${canon(want)}`);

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

  CREATE TABLE public.zalo_bots (id serial PRIMARY KEY, token text);
  CREATE TABLE public.zalo_bot_chats (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bot integer REFERENCES public.zalo_bots(id),
    chat_id text NOT NULL, blocked_at timestamptz, last_ok_at timestamptz, fails integer NOT NULL DEFAULT 0);
  CREATE TABLE public.lesson_pack_settings (id integer PRIMARY KEY DEFAULT 1, teacher_zalo boolean NOT NULL DEFAULT true, site_base text);
  INSERT INTO public.lesson_pack_settings (id, teacher_zalo, site_base) VALUES (1, true, 'https://example.test');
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

// Bundle untouched supabase/functions/_lib/zalo-bot-text.ts to verify exact phone message wording
const tmp = mkdtempSync(join(tmpdir(), "reg-remind-hours-"));
const zbtOut = await build({
  entryPoints: [resolve(repo, "supabase/functions/_lib/zalo-bot-text.ts")],
  bundle: true,
  write: false,
  format: "esm",
  platform: "neutral",
  logLevel: "silent",
});
const zbtFile = join(tmp, "zalo-bot-text.mjs");
writeFileSync(zbtFile, zbtOut.outputFiles[0].text);
const ZBT = await import(pathToFileURL(zbtFile).href);

const formatPhoneMessage = (j) => {
  if (!j) return "";
  return ZBT.teacherAlertMessage({
    kind: j.kind,
    className: j.class_name,
    lessonDate: j.lesson_date,
    startTime: j.start_time,
    sessionId: j.session_id,
    siteBase: j.site_base,
    recordingComplete: j.recording_complete === true,
    hasStudentsMic: j.has_students_mic === true,
    arrivedMics: Array.isArray(j.detail?.mics) ? j.detail.mics : [],
    allMics: Array.isArray(j.all_mics) ? j.all_mics : [],
    minutes: typeof j.detail?.minutes === "number" ? j.detail.minutes : null,
    lessonTitle: j.detail?.lesson_title ?? null,
    rebuild: j.detail?.rebuild === true,
    voiceQuestions: Number(j.voice_questions) || 0,
  });
};

const db = new PGlite();
await db.exec("SET TIME ZONE 'UTC';");
await db.exec(PRELUDE);
await db.exec(readFileSync(ZALO_TEACHER, "utf8"));
await db.exec(readFileSync(STEP10, "utf8"));

if (HOURS) {
  await db.exec(readFileSync(HOURS, "utf8"));
  await db.exec(readFileSync(HOURS, "utf8"));
  ok("20270102010000_register_reminder_hours migration installs idempotently twice", true);
}

const realHoursFnDef = (
  await db.query(`SELECT pg_get_functiondef(to_regprocedure('public.zalo_register_hours_open(timestamptz)')) AS def`)
).rows[0]?.def ?? null;

const restoreRealHoursFn = async () => {
  if (realHoursFnDef) {
    await db.exec(realHoursFnDef);
    await db.exec(`
      REVOKE ALL ON FUNCTION public.zalo_register_hours_open(timestamptz) FROM PUBLIC, anon, authenticated;
      GRANT EXECUTE ON FUNCTION public.zalo_register_hours_open(timestamptz) TO service_role;
    `);
  } else {
    await db.exec(`DROP FUNCTION IF EXISTS public.zalo_register_hours_open(timestamptz);`);
  }
};

const setPretendHoursOpen = async (isOpen) => {
  await db.exec(`
    CREATE OR REPLACE FUNCTION public.zalo_register_hours_open(p_now timestamptz DEFAULT now())
    RETURNS boolean
    LANGUAGE sql
    STABLE
    SET search_path = public
    AS $f$ SELECT ${isOpen ? "true" : "false"} $f$;
    REVOKE ALL ON FUNCTION public.zalo_register_hours_open(timestamptz) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.zalo_register_hours_open(timestamptz) TO service_role;
  `);
};

// Compute Hanoi calendar dates relative to current clock so zalo_teacher_alerts_claim's 48h window
// and validate_session_status_on_change's Held check hold on any future date in CI.
const datesRow = (
  await db.query(`
    SELECT to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 15, 'YYYY-MM-DD') AS d_15ago,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 14, 'YYYY-MM-DD') AS d_14ago,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 2, 'YYYY-MM-DD') AS d_2ago,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1, 'YYYY-MM-DD') AS d_yest,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS d_today,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1, 'YYYY-MM-DD') AS d_tomorrow,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 2, 'DD/MM') AS dm_2ago,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1, 'DD/MM') AS dm_yest
  `)
).rows[0];

const { d_15ago, d_14ago, d_2ago, d_yest, d_today, d_tomorrow, dm_2ago, dm_yest } = datesRow;

const ADA_UID = "11111111-1111-4111-8111-111111111111";
const BEN_UID = "22222222-2222-4222-8222-222222222222";

await db.query(`INSERT INTO public.user_roles (user_id, role) VALUES ($1, 'teacher'), ($2, 'teacher')`, [ADA_UID, BEN_UID]);
const adaTeacherId = (
  await db.query(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Teacher Ada', $1) RETURNING id`, [ADA_UID])
).rows[0].id;
const benTeacherId = (
  await db.query(`INSERT INTO public.teachers (full_name, user_id) VALUES ('Teacher Ben', $1) RETURNING id`, [BEN_UID])
).rows[0].id;

const morningStarId = (
  await db.query(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Morning Star', $1) RETURNING id`, [adaTeacherId])
).rows[0].id;
const cometId = (
  await db.query(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Comet', $1) RETURNING id`, [adaTeacherId])
).rows[0].id;
const sunbeamId = (
  await db.query(`INSERT INTO public.classes (name, default_teacher_id) VALUES ('Sunbeam', $1) RETURNING id`, [benTeacherId])
).rows[0].id;

const botId = (await db.query(`INSERT INTO public.zalo_bots (token) VALUES ('bot-test-placeholder') RETURNING id`)).rows[0].id;
const adaChatId = (
  await db.query(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES ($1, 'chat-ada') RETURNING id`, [botId])
).rows[0].id;
const benChatId = (
  await db.query(`INSERT INTO public.zalo_bot_chats (bot, chat_id) VALUES ($1, 'chat-ben') RETURNING id`, [botId])
).rows[0].id;
await db.query(`INSERT INTO public.lesson_pack_zalo (user_id, chat) VALUES ($1, $2), ($3, $4)`, [
  ADA_UID,
  adaChatId,
  BEN_UID,
  benChatId,
]);

const remindAt = async (hanoiIso) =>
  (await db.query(`SELECT public.remind_unmarked_lesson_registers($1::timestamptz) AS n`, [hanoiIso])).rows[0].n;

const countRows = async () => ({
  notifs: (await db.query(`SELECT count(*)::int AS c FROM public.notifications`)).rows[0].c,
  alerts: (await db.query(`SELECT count(*)::int AS c FROM public.zalo_teacher_alerts`)).rows[0].c,
});

const claimAndFinish = async () => {
  await db.query(`UPDATE public.zalo_teacher_alerts SET next_try_at = now() - interval '1 second' WHERE state = 'waiting'`);
  if (realHoursFnDef) await setPretendHoursOpen(true);
  try {
    const jobs = (await db.query(`SELECT public.zalo_teacher_alerts_claim(20) AS j`)).rows[0].j;
    for (const job of jobs) {
      await db.query(`SELECT public.zalo_teacher_alerts_done($1, 'ok', NULL)`, [job.id]);
    }
    return jobs;
  } finally {
    if (realHoursFnDef) await restoreRealHoursFn();
  }
};

const resetAlertsOnly = async () => {
  await db.exec(`DELETE FROM public.notifications; DELETE FROM public.zalo_teacher_alerts;`);
};

const resetAll = async () => {
  await db.exec(`DELETE FROM public.notifications; DELETE FROM public.zalo_teacher_alerts; DELETE FROM public.sessions;`);
};

// ---------------------------------------------------------------------------
// 1. Quiet hours check across all four boundary times (00:00, 07:59, 22:00, 23:59 Hanoi)
//    each tested independently with an unused day key and 2 unmarked lessons from yesterday
// ---------------------------------------------------------------------------
console.log("\n1. Night & quiet hours (00:00, 07:59, 22:00, 23:59 Hanoi)");
await resetAll();
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $4::date, '17:30'::time, '19:00'::time, $3),
          ($2, $4::date, '19:15'::time, '20:45'::time, $3)`,
  [morningStarId, cometId, adaTeacherId, d_yest],
);

for (const clock of ["00:00:00", "07:59:00", "22:00:00", "23:59:00"]) {
  await resetAlertsOnly();
  const n = await remindAt(`${d_today} ${clock}+07`);
  eq(`Hanoi ${clock} with 2 unmarked from yesterday returns 0`, n, 0);
  eq(`Hanoi ${clock} writes zero rows`, await countRows(), { notifs: 0, alerts: 0 });
}

// ---------------------------------------------------------------------------
// 2. Multi-day timeline: 00:00 & 07:59 (0, key unused) -> 08:00 (1, naming both)
//    -> 08:15 & 21:59 same day (0 more) -> 08:00 the day after (1, naming both)
// ---------------------------------------------------------------------------
console.log("\n2. Consolidated 08:00 reminder for 2 yesterday lessons, same-day dedupe, and day-after repeat");
await resetAll();
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $4::date, '17:30'::time, '19:00'::time, $3),
          ($2, $4::date, '19:15'::time, '20:45'::time, $3)`,
  [morningStarId, cometId, adaTeacherId, d_yest],
);

eq("00:00 before 08:00 returns 0", await remindAt(`${d_today} 00:00:00+07`), 0);
eq("07:59 before 08:00 returns 0", await remindAt(`${d_today} 07:59:00+07`), 0);
eq("00:00 and 07:59 wrote no rows and did not consume day key", await countRows(), { notifs: 0, alerts: 0 });

eq("08:00 with 2 unmarked from yesterday for same teacher returns 1", await remindAt(`${d_today} 08:00:00+07`), 1);
eq("08:00 wrote 1 notification and 1 Zalo alert", await countRows(), { notifs: 1, alerts: 1 });

const adaNotifsDay1 = (
  await db.query(`SELECT title, message, is_read, metadata FROM public.notifications WHERE user_id = $1`, [ADA_UID])
).rows;
eq("1 unread bell notification created for Teacher Ada", adaNotifsDay1.length, 1);
ok(
  "bell notification names both Morning Star and Comet",
  /Morning Star/.test(adaNotifsDay1[0]?.message ?? "") && /Comet/.test(adaNotifsDay1[0]?.message ?? ""),
  adaNotifsDay1[0]?.message ?? "",
);

const claimedDay1 = await claimAndFinish();
eq("1 Zalo alert claimed for Teacher Ada at 08:00", claimedDay1.length, 1);
const phoneTextDay1 = formatPhoneMessage(claimedDay1[0]);
ok(
  "phone Zalo message names both Morning Star and Comet",
  /Morning Star/.test(phoneTextDay1) && /Comet/.test(phoneTextDay1),
  phoneTextDay1,
);

eq("08:15 same day returns 0 more", await remindAt(`${d_today} 08:15:00+07`), 0);
eq("21:59 same day returns 0 more", await remindAt(`${d_today} 21:59:00+07`), 0);
eq("08:15 and 21:59 wrote 0 additional rows", await countRows(), { notifs: 1, alerts: 1 });

eq("08:00 the day after with same 2 unmarked lessons returns 1", await remindAt(`${d_tomorrow} 08:00:00+07`), 1);
const adaNotifsDay2 = (
  await db.query(`SELECT message, is_read FROM public.notifications WHERE user_id = $1 AND is_read = false`, [ADA_UID])
).rows;
eq("1 unread bell notification present on day after", adaNotifsDay2.length, 1);
ok(
  "day-after bell notification still names both Morning Star and Comet",
  /Morning Star/.test(adaNotifsDay2[0]?.message ?? "") && /Comet/.test(adaNotifsDay2[0]?.message ?? ""),
  adaNotifsDay2[0]?.message ?? "",
);
const claimedDay2 = await claimAndFinish();
eq("1 new Zalo alert claimed on day after", claimedDay2.length, 1);
const phoneTextDay2 = formatPhoneMessage(claimedDay2[0]);
ok(
  "day-after phone Zalo message still names both Morning Star and Comet",
  /Morning Star/.test(phoneTextDay2) && /Comet/.test(phoneTextDay2),
  phoneTextDay2,
);

// Multi-date open lessons for one teacher -> still 1 consolidated reminder naming both classes and dates
await resetAll();
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $4::date, '17:30'::time, '19:00'::time, $3),
          ($2, $5::date, '19:15'::time, '20:45'::time, $3)`,
  [morningStarId, cometId, adaTeacherId, d_2ago, d_yest],
);
eq("08:00 with unmarked lessons across 2 prior days returns 1", await remindAt(`${d_today} 08:00:00+07`), 1);
const multiDayJobs = await claimAndFinish();
eq("1 Zalo alert claimed across 2 prior days", multiDayJobs.length, 1);
const multiDayPhone = formatPhoneMessage(multiDayJobs[0]);
ok(
  "multi-day phone message names both Morning Star and Comet with their dates",
  /Morning Star/.test(multiDayPhone) &&
    /Comet/.test(multiDayPhone) &&
    multiDayPhone.includes(dm_2ago) &&
    multiDayPhone.includes(dm_yest),
  multiDayPhone,
);

// ---------------------------------------------------------------------------
// 3. Two teachers at 08:00 with 1 unmarked lesson each -> 2, neither sees the other's class
// ---------------------------------------------------------------------------
console.log("\n3. Per-teacher isolation (1 each for two teachers)");
await resetAll();
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $5::date, '17:30'::time, '19:00'::time, $2),
          ($3, $5::date, '17:30'::time, '19:00'::time, $4)`,
  [morningStarId, adaTeacherId, sunbeamId, benTeacherId, d_yest],
);

eq("08:00 with 1 unmarked lesson each for two teachers returns 2", await remindAt(`${d_today} 08:00:00+07`), 2);
const adaIsoNotifs = (await db.query(`SELECT message FROM public.notifications WHERE user_id = $1`, [ADA_UID])).rows;
const benIsoNotifs = (await db.query(`SELECT message FROM public.notifications WHERE user_id = $1`, [BEN_UID])).rows;
eq("Teacher Ada receives 1 bell notification", adaIsoNotifs.length, 1);
eq("Teacher Ben receives 1 bell notification", benIsoNotifs.length, 1);
ok(
  "Teacher Ada bell notification names Morning Star and never Sunbeam",
  /Morning Star/.test(adaIsoNotifs[0]?.message ?? "") && !/Sunbeam/.test(adaIsoNotifs[0]?.message ?? ""),
  adaIsoNotifs[0]?.message ?? "",
);
ok(
  "Teacher Ben bell notification names Sunbeam and never Morning Star",
  /Sunbeam/.test(benIsoNotifs[0]?.message ?? "") && !/Morning Star/.test(benIsoNotifs[0]?.message ?? ""),
  benIsoNotifs[0]?.message ?? "",
);

const isoJobs = await claimAndFinish();
eq("2 Zalo jobs claimed (1 per teacher)", isoJobs.length, 2);
const adaPhone = formatPhoneMessage(isoJobs.find((j) => j.chat_id === "chat-ada"));
const benPhone = formatPhoneMessage(isoJobs.find((j) => j.chat_id === "chat-ben"));
ok("Teacher Ada phone message names Morning Star and never Sunbeam", /Morning Star/.test(adaPhone) && !/Sunbeam/.test(adaPhone), adaPhone);
ok("Teacher Ben phone message names Sunbeam and never Morning Star", /Sunbeam/.test(benPhone) && !/Morning Star/.test(benPhone), benPhone);

// ---------------------------------------------------------------------------
// 4. Evening of the lesson (19:20 for 19:00 lesson today -> 1) and lesson ending 21:50 -> first reminded at 08:00 next day
// ---------------------------------------------------------------------------
console.log("\n4. Evening same-day reminder (19:20) and 21:50 lesson deferred to 08:00 next morning");
await resetAll();
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $3::date, '17:30'::time, '19:00'::time, $2)`,
  [morningStarId, adaTeacherId, d_today],
);
eq("19:20 on evening of lesson ended 19:00 today returns 1", await remindAt(`${d_today} 19:20:00+07`), 1);
eq("19:20 wrote 1 notification and 1 Zalo alert", await countRows(), { notifs: 1, alerts: 1 });

await resetAll();
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $3::date, '20:20'::time, '21:50'::time, $2)`,
  [cometId, adaTeacherId, d_today],
);
eq("21:50 lesson at 21:59 same evening (<15 min after end) returns 0", await remindAt(`${d_today} 21:59:00+07`), 0);
eq("21:50 lesson at 22:05 same night (quiet hours) returns 0", await remindAt(`${d_today} 22:05:00+07`), 0);
eq("21:50 lesson at 00:05 next morning (quiet hours) returns 0", await remindAt(`${d_tomorrow} 00:05:00+07`), 0);
eq("21:50 lesson at 07:59 next morning (quiet hours) returns 0", await remindAt(`${d_tomorrow} 07:59:00+07`), 0);
eq("no row written before 08:00 next day for 21:50 lesson", await countRows(), { notifs: 0, alerts: 0 });
eq("21:50 lesson is first reminded at 08:00 the next day", await remindAt(`${d_tomorrow} 08:00:00+07`), 1);
eq("08:00 next day wrote 1 notification and 1 Zalo alert for 21:50 lesson", await countRows(), { notifs: 1, alerts: 1 });

// ---------------------------------------------------------------------------
// 5. One of two yesterday lessons marked Held at 07:30 -> 08:00 returns 1 naming only the open one
// ---------------------------------------------------------------------------
console.log("\n5. Partial save at 07:30 before 08:00 reminder, and digest auto-clearing on save");
await resetAll();
const sMorning = (
  await db.query(
    `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
     VALUES ($1, $3::date, '17:30'::time, '19:00'::time, $2) RETURNING id`,
    [morningStarId, adaTeacherId, d_yest],
  )
).rows[0].id;
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $3::date, '19:15'::time, '20:45'::time, $2)`,
  [cometId, adaTeacherId, d_yest],
);

// Teacher Ada saves Morning Star at 07:30
await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [sMorning]);
eq(
  "Morning Star marked Held at 07:30",
  (await db.query(`SELECT status FROM public.sessions WHERE id = $1`, [sMorning])).rows[0].status,
  "Held",
);

eq("08:00 after one of two was marked at 07:30 returns 1", await remindAt(`${d_today} 08:00:00+07`), 1);
const partialNotif = (await db.query(`SELECT message, is_read FROM public.notifications WHERE user_id = $1`, [ADA_UID])).rows[0];
ok(
  "bell notification names only open Comet and not already-marked Morning Star",
  /Comet/.test(partialNotif?.message ?? "") && !/Morning Star/.test(partialNotif?.message ?? ""),
  partialNotif?.message ?? "",
);
const partialJobs = await claimAndFinish();
eq("1 Zalo alert claimed for remaining open lesson", partialJobs.length, 1);
const partialPhone = formatPhoneMessage(partialJobs[0]);
ok(
  "phone message names only open Comet and not already-marked Morning Star",
  /Comet/.test(partialPhone) && !/Morning Star/.test(partialPhone),
  partialPhone,
);

// Also check clearing trigger when a 2-lesson digest is queued at 08:00 and then saved one by one
await resetAll();
const d1 = (
  await db.query(
    `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
     VALUES ($1, $3::date, '17:30'::time, '19:00'::time, $2) RETURNING id`,
    [morningStarId, adaTeacherId, d_yest],
  )
).rows[0].id;
const d2 = (
  await db.query(
    `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
     VALUES ($1, $3::date, '19:15'::time, '20:45'::time, $2) RETURNING id`,
    [cometId, adaTeacherId, d_yest],
  )
).rows[0].id;
await remindAt(`${d_today} 08:00:00+07`);
await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [d1]);
eq(
  "digest notification stays unread while second lesson is still Scheduled",
  (await db.query(`SELECT is_read FROM public.notifications WHERE user_id = $1`, [ADA_UID])).rows[0]?.is_read,
  false,
);
await db.query(`UPDATE public.sessions SET status = 'Held' WHERE id = $1`, [d2]);
eq(
  "digest notification clears (is_read = true) once all lessons in digest are Held",
  (await db.query(`SELECT is_read FROM public.notifications WHERE user_id = $1`, [ADA_UID])).rows[0]?.is_read,
  true,
);
eq(
  "waiting digest Zalo alert expires once all lessons in digest are Held",
  (await db.query(`SELECT state FROM public.zalo_teacher_alerts WHERE user_id = $1`, [ADA_UID])).rows[0]?.state,
  "expired",
);

// ---------------------------------------------------------------------------
// 6. 15 days old unmarked lesson -> 0 (while 14 days old -> 1)
// ---------------------------------------------------------------------------
console.log("\n6. 15-day horizon cutoff");
await resetAll();
await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $3::date, '17:30'::time, '19:00'::time, $2)`,
  [morningStarId, adaTeacherId, d_15ago],
);
eq("15 days old unmarked lesson returns 0 at 08:00", await remindAt(`${d_today} 08:00:00+07`), 0);
eq("15 days old unmarked lesson writes zero rows", await countRows(), { notifs: 0, alerts: 0 });

await db.query(
  `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
   VALUES ($1, $3::date, '17:30'::time, '19:00'::time, $2)`,
  [cometId, adaTeacherId, d_14ago],
);
eq("14 days old unmarked lesson still returns 1 at 08:00", await remindAt(`${d_today} 08:00:00+07`), 1);

// ---------------------------------------------------------------------------
// 7. Claim-time Hanoi daytime gate and stale prior-day expiry
// ---------------------------------------------------------------------------
console.log("\n7. Claim-time Hanoi daytime gate (zalo_register_hours_open) and stale prior-day expiry");
const hasHoursFn = Boolean(realHoursFnDef);
ok("public.zalo_register_hours_open(timestamptz) exists", hasHoursFn);

for (const [clock, want] of [
  ["07:59:59", false],
  ["08:00:00", true],
  ["21:59:59", true],
  ["22:00:00", false],
]) {
  let got = null;
  if (hasHoursFn) {
    got = (
      await db.query(`SELECT public.zalo_register_hours_open($1::timestamptz) AS open`, [`${d_today} ${clock}+07`])
    ).rows[0].open;
  }
  eq(`zalo_register_hours_open at ${clock} Hanoi is ${want}`, got, want);
}

for (const role of ["anon", "authenticated"]) {
  let errMsg = null;
  if (hasHoursFn) {
    await db.exec("BEGIN");
    try {
      await db.exec(`SET LOCAL ROLE ${role}`);
      await db.query(`SELECT public.zalo_register_hours_open($1::timestamptz)`, [`${d_today} 12:00:00+07`]);
    } catch (e) {
      errMsg = e.message;
    } finally {
      await db.exec("ROLLBACK");
    }
  }
  ok(`${role} cannot execute zalo_register_hours_open`, errMsg !== null && /permission denied/i.test(errMsg), errMsg ?? "not refused");
}

// 7b. While closed: 25 waiting register_unmarked rows ahead of 1 waiting report_ready row -> claim(20) returns ONLY report_ready
await resetAll();
const liveNowDates = (
  await db.query(`
    SELECT to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD') AS today_key,
           to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 1, 'YYYY-MM-DD') AS yest_key
  `)
).rows[0];

const gateSessions = [];
for (let i = 0; i < 25; i++) {
  const sid = (
    await db.query(
      `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
       VALUES ($1, $2::date, '17:30'::time, '19:00'::time, $3) RETURNING id`,
      [morningStarId, liveNowDates.yest_key, adaTeacherId],
    )
  ).rows[0].id;
  gateSessions.push(sid);
  await db.query(
    `INSERT INTO public.zalo_teacher_alerts (
       session_id, user_id, kind, dedupe_key, state, detail, next_try_at, created_at
     ) VALUES (
       $1, $2, 'register_unmarked', $3, 'waiting', $4::jsonb,
       now() - interval '10 minutes', now() - interval '10 minutes' + ($5::int * interval '1 second')
     )`,
    [sid, ADA_UID, `register:closed-test:${i}`, JSON.stringify({ reminded_day: liveNowDates.today_key }), i],
  );
}

const reportSessId = (
  await db.query(
    `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
     VALUES ($1, $2::date, '19:15'::time, '20:45'::time, $3) RETURNING id`,
    [cometId, liveNowDates.today_key, adaTeacherId],
  )
).rows[0].id;
await db.query(
  `INSERT INTO public.zalo_teacher_alerts (
     session_id, user_id, kind, dedupe_key, state, detail, next_try_at, created_at
   ) VALUES (
     $1, $2, 'report_ready', 'report:closed-test:1', 'waiting', '{"run":1,"rebuild":false,"lesson_title":"Night Report"}'::jsonb,
     now() - interval '1 minute', now() - interval '1 minute'
   )`,
  [reportSessId, ADA_UID],
);

await setPretendHoursOpen(false);
try {
  await db.exec("BEGIN");
  await db.exec("SET LOCAL ROLE service_role");
  const closedClaim = (await db.query(`SELECT public.zalo_teacher_alerts_claim(20) AS j`)).rows[0].j;
  await db.exec("COMMIT");

  eq(
    "when closed, claim(20) skips 25 older register_unmarked rows and returns only the 1 report_ready row",
    closedClaim.map((j) => [j.kind, j.session_id]),
    [["report_ready", reportSessId]],
  );
  const stillWaitingReg = (
    await db.query(
      `SELECT count(*)::int AS c FROM public.zalo_teacher_alerts WHERE kind = 'register_unmarked' AND state = 'waiting'`,
    )
  ).rows[0].c;
  eq("all 25 register_unmarked rows stay waiting while hours are closed", stillWaitingReg, 25);
} finally {
  await restoreRealHoursFn();
}

// 7c. When open: waiting register_unmarked row from yesterday expires ('Too late for that day'); today's row is claimed & sent
await resetAll();
const sYestLeftover = (
  await db.query(
    `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
     VALUES ($1, $2::date, '17:30'::time, '19:00'::time, $3) RETURNING id`,
    [morningStarId, liveNowDates.yest_key, adaTeacherId],
  )
).rows[0].id;
const sTodayFresh = (
  await db.query(
    `INSERT INTO public.sessions (class_id, date, start_time, end_time, teacher_id)
     VALUES ($1, $2::date, '19:15'::time, '20:45'::time, $3) RETURNING id`,
    [cometId, liveNowDates.yest_key, adaTeacherId],
  )
).rows[0].id;

const staleAlertId = (
  await db.query(
    `INSERT INTO public.zalo_teacher_alerts (
       session_id, user_id, kind, dedupe_key, state, detail, next_try_at, created_at
     ) VALUES (
       $1, $2, 'register_unmarked', 'register:stale-yest', 'waiting', $3::jsonb,
       now() - interval '5 minutes', now() - interval '5 minutes'
     ) RETURNING id`,
    [sYestLeftover, ADA_UID, JSON.stringify({ reminded_day: liveNowDates.yest_key })],
  )
).rows[0].id;

const todayAlertId = (
  await db.query(
    `INSERT INTO public.zalo_teacher_alerts (
       session_id, user_id, kind, dedupe_key, state, detail, next_try_at, created_at
     ) VALUES (
       $1, $2, 'register_unmarked', 'register:fresh-today', 'waiting', $3::jsonb,
       now() - interval '1 minute', now() - interval '1 minute'
     ) RETURNING id`,
    [sTodayFresh, ADA_UID, JSON.stringify({ reminded_day: liveNowDates.today_key })],
  )
).rows[0].id;

await setPretendHoursOpen(true);
try {
  await db.exec("BEGIN");
  await db.exec("SET LOCAL ROLE service_role");
  const openClaim = (await db.query(`SELECT public.zalo_teacher_alerts_claim(20) AS j`)).rows[0].j;
  for (const job of openClaim) {
    await db.query(`SELECT public.zalo_teacher_alerts_done($1, 'ok', NULL)`, [job.id]);
  }
  await db.exec("COMMIT");

  eq(
    "when open, claim returns only today's register_unmarked row and skips yesterday's leftover row",
    openClaim.map((j) => j.id),
    [todayAlertId],
  );
  const staleRow = (
    await db.query(`SELECT state, last_error FROM public.zalo_teacher_alerts WHERE id = $1`, [staleAlertId])
  ).rows[0];
  eq("yesterday's leftover register_unmarked row is expired as too late for that day", staleRow, {
    state: "expired",
    last_error: "Too late for that day",
  });
  const freshRow = (
    await db.query(`SELECT state FROM public.zalo_teacher_alerts WHERE id = $1`, [todayAlertId])
  ).rows[0];
  eq("today's register_unmarked row is sent", freshRow, { state: "sent" });
} finally {
  await restoreRealHoursFn();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
