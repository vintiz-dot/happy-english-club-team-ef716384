-- Step 10 (HEC app check, 31 Dec 2026): Fix the register and points.
--
-- 1. Hanoi time in the early-Held guard (validate_session_status_on_change + normalize_session_statuses):
--    Previously `v_now_bkk := now() AT TIME ZONE 'Asia/Bangkok'` assigned a `timestamp WITHOUT time zone`
--    (local UTC+7 wall clock) into a `timestamptz` variable, implicitly re-interpreting local +7 time as UTC+0
--    and shifting the guard clock 7 hours ahead (so a 17:30 Hanoi lesson could be marked Held at 10:36 Hanoi).
--    Compare real `now()` (timestamptz) directly against `((NEW.date + NEW.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh')
--    + interval '5 minutes'` (timestamptz), and revert any session currently marked Held before that time.
--
-- 2. Keep the lesson link (`session_id`) on class points given after class (even once `sessions.status = 'Held'`):
--    Staff-awarded class points in `point_transactions` and `skill_assessments` inserted without `session_id`
--    automatically resolve the class's `'Scheduled'` or `'Held'` lesson on that Hanoi date.
--
-- 3. Hold lesson report approval until the attendance register is saved (`sessions.status = 'Held'`):
--    `approve_lesson_report_if_unchanged` refuses with `ERRCODE = 'PT409'` (`REGISTER_NOT_SAVED: ...`) whenever
--    the lesson is not `'Held'`.
--
-- 4. Remind teachers after a lesson finishes with its register still `'Scheduled'`:
--    - Widens `zalo_teacher_alerts.kind` to include `'register_unmarked'` (expiring waiting alerts once saved).
--    - Marks unread `'register_unmarked'` bell notifications read as soon as `sessions.status` leaves `'Scheduled'`.
--    - Adds `remind_unmarked_lesson_registers(p_now)` (run every 15 minutes via `pg_cron`) covering lessons in the
--      last 14 days that ended at least 15 minutes ago and remain `'Scheduled'`.

-- ------------------------------------------------------------------ 1. Hanoi clock on Held guard

CREATE OR REPLACE FUNCTION public.validate_session_status_on_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_start timestamptz;
  v_five_minutes_after timestamptz;
BEGIN
  IF NEW.status = 'Held' THEN
    v_session_start := (NEW.date + NEW.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';
    v_five_minutes_after := v_session_start + interval '5 minutes';

    IF now() < v_five_minutes_after THEN
      NEW.status := 'Scheduled';
      RAISE NOTICE 'Auto-corrected session % status from Held to Scheduled (session not yet started in Hanoi time)', NEW.id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_session_status_on_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validate_session_status_trigger ON public.sessions;
CREATE TRIGGER validate_session_status_trigger
  BEFORE INSERT OR UPDATE ON public.sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_session_status_on_change();

CREATE OR REPLACE FUNCTION public.normalize_session_statuses(p_month text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_reverted_future integer := 0;
  v_reverted_today integer := 0;
  v_month_start date := (p_month || '-01')::date;
  v_next_month_start date := ((p_month || '-01')::date + interval '1 month')::date;
BEGIN
  WITH future_reverted AS (
    UPDATE public.sessions
       SET status = 'Scheduled'
     WHERE date >= v_month_start
       AND date < v_next_month_start
       AND status = 'Held'
       AND date > v_today
     RETURNING id
  )
  SELECT count(*) INTO v_reverted_future FROM future_reverted;

  WITH today_reverted AS (
    UPDATE public.sessions
       SET status = 'Scheduled'
     WHERE date = v_today
       AND status = 'Held'
       AND now() < ((date + start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '5 minutes'
     RETURNING id
  )
  SELECT count(*) INTO v_reverted_today FROM today_reverted;

  RETURN jsonb_build_object(
    'revertedFuture', v_reverted_future,
    'revertedToday', v_reverted_today,
    'totalReverted', v_reverted_future + v_reverted_today
  );
END;
$$;

REVOKE ALL ON FUNCTION public.normalize_session_statuses(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.normalize_session_statuses(text) TO service_role;

-- Revert any session currently marked Held before its Hanoi start + 5 minutes.
UPDATE public.sessions
   SET status = 'Scheduled',
       updated_at = now()
 WHERE status = 'Held'
   AND now() < ((date + start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '5 minutes';

-- ------------------------------------------------------------------ 2. Keep lesson link on post-class points

CREATE OR REPLACE FUNCTION public.resolve_class_lesson_for_points(
  p_class_id uuid,
  p_date date DEFAULT NULL,
  p_at timestamptz DEFAULT now()
)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id
    FROM public.sessions s
   WHERE s.class_id = p_class_id
     AND s.date = COALESCE(p_date, (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
     AND s.status IN ('Scheduled'::public.session_status, 'Held'::public.session_status)
   ORDER BY
     CASE
       WHEN s.start_time <= (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::time
        AND (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::time <= s.end_time THEN 0
       WHEN s.start_time <= (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::time THEN 1
       ELSE 2
     END,
     CASE
       WHEN s.start_time <= (COALESCE(p_at, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::time THEN s.start_time
       ELSE NULL
     END DESC NULLS LAST,
     s.start_time ASC
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_class_lesson_for_points(uuid, date, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_class_lesson_for_points(uuid, date, timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.point_transactions__attach_class_session()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.session_id IS NULL
     AND NEW.class_id IS NOT NULL
     AND NEW.homework_id IS NULL
     AND NEW.created_by IS NOT NULL
     AND NEW.type IN ('participation', 'focus', 'teamwork', 'speaking', 'vocabulary', 'grammar')
     AND COALESCE(NEW.notes, '') NOT LIKE '[Pixel Pal]%'
     AND COALESCE(NEW.notes, '') NOT LIKE 'Attendance streak bonus%'
     AND EXISTS (
       SELECT 1
         FROM public.user_roles ur
        WHERE ur.user_id = NEW.created_by
          AND ur.role IN ('admin'::public.app_role, 'teacher'::public.app_role)
     )
  THEN
    NEW.session_id := public.resolve_class_lesson_for_points(
      NEW.class_id,
      NEW.date,
      COALESCE(NEW.created_at, now())
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.point_transactions__attach_class_session() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS aa_point_transactions_attach_session ON public.point_transactions;
CREATE TRIGGER aa_point_transactions_attach_session
  BEFORE INSERT ON public.point_transactions
  FOR EACH ROW
  WHEN (NEW.session_id IS NULL AND NEW.class_id IS NOT NULL)
  EXECUTE FUNCTION public.point_transactions__attach_class_session();

CREATE OR REPLACE FUNCTION public.skill_assessments__attach_class_session()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.session_id IS NULL
     AND NEW.class_id IS NOT NULL
     AND NEW.created_by IS NOT NULL
     AND EXISTS (
       SELECT 1
         FROM public.user_roles ur
        WHERE ur.user_id = NEW.created_by
          AND ur.role IN ('admin'::public.app_role, 'teacher'::public.app_role)
     )
  THEN
    NEW.session_id := public.resolve_class_lesson_for_points(
      NEW.class_id,
      NEW.date,
      COALESCE(NEW.created_at, now())
    );
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.skill_assessments__attach_class_session() FROM PUBLIC, anon, authenticated;

DO $skill_trg$
BEGIN
  IF to_regclass('public.skill_assessments') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS aa_skill_assessments_attach_session ON public.skill_assessments';
    EXECUTE 'CREATE TRIGGER aa_skill_assessments_attach_session
               BEFORE INSERT ON public.skill_assessments
               FOR EACH ROW
               WHEN (NEW.session_id IS NULL AND NEW.class_id IS NOT NULL)
               EXECUTE FUNCTION public.skill_assessments__attach_class_session()';
  END IF;
END
$skill_trg$;

-- ------------------------------------------------------------------ 3. Hold report approval until register is Held

CREATE OR REPLACE FUNCTION public.approve_lesson_report_if_unchanged(
  p_session uuid,
  p_class_part jsonb,
  p_staff_part jsonb,
  p_students jsonb,
  p_photo_ids uuid[],
  p_quiz jsonb DEFAULT NULL::jsonb,
  p_expected_approved_at timestamptz DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_session_status public.session_status;
  v_held timestamptz;
  v_answer jsonb;
  v_approved_at timestamptz;
BEGIN
  IF NOT public.lesson_report_teacher_can(p_session) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin can approve its lesson report' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('approve_lesson_report:' || p_session::text, 0));

  SELECT s.status INTO v_session_status FROM public.sessions s WHERE s.id = p_session;
  IF v_session_status IS NULL THEN
    RAISE EXCEPTION 'Lesson not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_session_status <> 'Held'::public.session_status THEN
    RAISE EXCEPTION 'REGISTER_NOT_SAVED: save the attendance register for this lesson before approving its report'
      USING ERRCODE = 'PT409';
  END IF;

  SELECT r.approved_at INTO v_held FROM public.lesson_reports r WHERE r.session_id = p_session;
  IF v_held IS DISTINCT FROM p_expected_approved_at THEN
    IF v_held IS NULL THEN
      RAISE EXCEPTION 'APPROVAL_CHANGED: the approval this page read is no longer there; read the report again before approving'
        USING ERRCODE = 'PT409';
    END IF;
    RAISE EXCEPTION 'APPROVAL_CHANGED: this report was approved at % since this page read it; read it again before approving',
      to_char(v_held AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI, DD/MM/YYYY')
      USING ERRCODE = 'PT409';
  END IF;

  v_answer := public.approve_lesson_report(p_session, p_class_part, p_staff_part, p_students, p_photo_ids, p_quiz);
  SELECT r.approved_at INTO v_approved_at FROM public.lesson_reports r WHERE r.session_id = p_session;
  RETURN coalesce(v_answer, '{}'::jsonb) || jsonb_build_object('approved_at', v_approved_at);
END
$function$;

REVOKE ALL ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) FROM anon;
GRANT EXECUTE ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) TO authenticated, service_role;

COMMENT ON FUNCTION public.approve_lesson_report_if_unchanged(uuid, jsonb, jsonb, jsonb, uuid[], jsonb, timestamptz) IS
  'Approve a lesson report only if the attendance register is saved (Held) and its approval is still p_expected_approved_at. Refuses with PT409 REGISTER_NOT_SAVED or APPROVAL_CHANGED otherwise. 20261231112000.';

-- ------------------------------------------------------------------ 4. Remind teachers after unmarked registers

DO $zalo_kind$
DECLARE
  v_con text;
BEGIN
  IF to_regclass('public.zalo_teacher_alerts') IS NOT NULL THEN
    FOR v_con IN
      SELECT c.conname
        FROM pg_constraint c
       WHERE c.conrelid = 'public.zalo_teacher_alerts'::regclass
         AND c.contype = 'c'
         AND pg_get_constraintdef(c.oid) LIKE '%recording_uploaded%'
    LOOP
      EXECUTE format('ALTER TABLE public.zalo_teacher_alerts DROP CONSTRAINT IF EXISTS %I', v_con);
    END LOOP;
    ALTER TABLE public.zalo_teacher_alerts
      ADD CONSTRAINT zalo_teacher_alerts_kind_check
      CHECK (kind IN ('recording_uploaded', 'lark_uploaded', 'report_ready', 'register_unmarked'));
  END IF;
END
$zalo_kind$;

CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts_claim(p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  st record;
  k record;
  v_chat record;
  v_sess record;
  v_out jsonb := '[]'::jsonb;
  v_rec_id uuid;
  v_rec_complete boolean;
  v_students_mic boolean;
  v_all_mics jsonb;
  v_voice_q integer;
  v_has_voice_tbl boolean := to_regclass('public.lesson_monitor_voice_groups') IS NOT NULL
                         AND to_regclass('public.lesson_monitor_reports') IS NOT NULL;
BEGIN
  SELECT * INTO st FROM public.lesson_pack_settings WHERE id = 1;

  UPDATE public.zalo_teacher_alerts
     SET state = 'waiting'
   WHERE state = 'sending' AND claimed_at < now() - interval '5 minutes';

  UPDATE public.zalo_teacher_alerts
     SET state = 'expired', last_error = COALESCE(last_error, 'Could not be sent within 48 hours')
   WHERE state = 'waiting' AND created_at < now() - interval '48 hours';

  FOR k IN
    SELECT q.*
      FROM public.zalo_teacher_alerts q
     WHERE q.state = 'waiting' AND q.next_try_at <= now()
     ORDER BY q.created_at
     LIMIT GREATEST(LEAST(COALESCE(p_limit, 20), 40), 1)
     FOR UPDATE SKIP LOCKED
  LOOP
    IF NOT COALESCE(st.teacher_zalo, true) THEN
      UPDATE public.zalo_teacher_alerts SET state = 'expired', last_error = 'Teacher Zalo messages are switched off' WHERE id = k.id;
      CONTINUE;
    END IF;

    SELECT c.id, c.bot, c.chat_id INTO v_chat
      FROM public.lesson_pack_zalo z
      JOIN public.zalo_bot_chats c ON c.id = z.chat
      JOIN public.zalo_bots b ON b.id = c.bot AND b.token IS NOT NULL
     WHERE z.user_id = k.user_id AND c.blocked_at IS NULL;

    IF v_chat.id IS NULL THEN
      UPDATE public.zalo_teacher_alerts SET state = 'no_zalo' WHERE id = k.id;
      CONTINUE;
    END IF;

    SELECT se.id, se.date, se.start_time, se.end_time, se.status, c.name AS class_name INTO v_sess
      FROM public.sessions se
      JOIN public.classes c ON c.id = se.class_id
     WHERE se.id = k.session_id;

    IF NOT FOUND THEN
      UPDATE public.zalo_teacher_alerts SET state = 'expired', last_error = 'The lesson is no longer on the timetable' WHERE id = k.id;
      CONTINUE;
    END IF;

    IF k.kind = 'register_unmarked' AND v_sess.status <> 'Scheduled'::public.session_status THEN
      UPDATE public.zalo_teacher_alerts
         SET state = 'expired', last_error = 'The attendance register is already saved'
       WHERE id = k.id;
      CONTINUE;
    END IF;

    v_rec_id := k.recording_id;
    IF v_rec_id IS NULL AND k.kind <> 'register_unmarked' THEN
      SELECT r.id INTO v_rec_id
        FROM public.class_recordings r
       WHERE (r.session_id = k.session_id OR r.armed_session_id = k.session_id)
         AND r.purpose = 'lesson' AND r.status <> 'deleted'
       ORDER BY (r.status = 'complete') DESC, r.created_at DESC
       LIMIT 1;
    END IF;

    v_rec_complete := false;
    v_students_mic := false;
    v_all_mics := '[]'::jsonb;
    v_voice_q := 0;

    IF v_rec_id IS NOT NULL THEN
      SELECT (r.status = 'complete') INTO v_rec_complete FROM public.class_recordings r WHERE r.id = v_rec_id;
      v_rec_complete := COALESCE(v_rec_complete, false);

      SELECT EXISTS (
        SELECT 1 FROM public.lark_raw_uploads u
         WHERE u.recording_id = v_rec_id AND u.state IN ('uploaded', 'processing', 'done')
           AND public.zalo_teacher_alerts__is_students_mic(u.source)
      ) OR EXISTS (
        SELECT 1 FROM public.class_recording_tracks t
         WHERE t.recording_id = v_rec_id AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
           AND public.zalo_teacher_alerts__is_students_mic(t.source)
      ) INTO v_students_mic;

      SELECT COALESCE(jsonb_agg(m ORDER BY (m::int)), '[]'::jsonb) INTO v_all_mics
        FROM (
          SELECT DISTINCT u.transmitter::text AS m
            FROM public.lark_raw_uploads u
           WHERE u.recording_id = v_rec_id AND u.state IN ('uploaded', 'processing', 'done')
             AND NOT public.zalo_teacher_alerts__is_students_mic(u.source)
          UNION
          SELECT DISTINCT substring(t.track from 4) AS m
            FROM public.class_recording_tracks t
           WHERE t.recording_id = v_rec_id AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
             AND NOT public.zalo_teacher_alerts__is_students_mic(t.source)
        ) x
       WHERE m ~ '^[1-8]$';

      IF k.kind = 'report_ready' AND v_has_voice_tbl THEN
        EXECUTE $q$
          SELECT count(*)::integer
            FROM public.lesson_monitor_voice_groups g
            JOIN public.lesson_monitor_reports mr ON mr.id = g.report_id
           WHERE mr.recording_id = $1 AND g.answer IS NULL
        $q$ INTO v_voice_q USING v_rec_id;
        v_voice_q := COALESCE(v_voice_q, 0);
      END IF;
    END IF;

    UPDATE public.zalo_teacher_alerts
       SET state = 'sending', claimed_at = now(), tries = tries + 1
     WHERE id = k.id;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', k.id,
      'kind', k.kind,
      'session_id', k.session_id,
      'bot', v_chat.bot,
      'chat', v_chat.id,
      'chat_id', v_chat.chat_id,
      'class_name', v_sess.class_name,
      'lesson_date', v_sess.date,
      'start_time', v_sess.start_time,
      'end_time', v_sess.end_time,
      'site_base', COALESCE(st.site_base, 'https://user.hanoienglish.com'),
      'recording_complete', v_rec_complete,
      'has_students_mic', v_students_mic,
      'all_mics', v_all_mics,
      'voice_questions', v_voice_q,
      'detail', k.detail
    ));
  END LOOP;

  RETURN v_out;
END $f$;

REVOKE ALL ON FUNCTION public.zalo_teacher_alerts_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_teacher_alerts_claim(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.sessions__clear_register_unmarked_reminders()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'Scheduled'::public.session_status AND NEW.status <> 'Scheduled'::public.session_status THEN
    BEGIN
      IF to_regclass('public.notifications') IS NOT NULL THEN
        UPDATE public.notifications
           SET is_read = true
         WHERE type = 'register_unmarked'
           AND is_read = false
           AND metadata ->> 'session_id' = NEW.id::text;
      END IF;
      IF to_regclass('public.zalo_teacher_alerts') IS NOT NULL THEN
        UPDATE public.zalo_teacher_alerts
           SET state = 'expired',
               last_error = 'The attendance register is already saved'
         WHERE session_id = NEW.id
           AND kind = 'register_unmarked'
           AND state = 'waiting';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'clear register_unmarked reminders skipped: %', SQLSTATE;
    END;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sessions__clear_register_unmarked_reminders() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_register_unmarked_clear ON public.sessions;
CREATE TRIGGER zz_register_unmarked_clear
  AFTER UPDATE OF status ON public.sessions
  FOR EACH ROW
  WHEN (OLD.status = 'Scheduled'::public.session_status AND NEW.status IS DISTINCT FROM 'Scheduled'::public.session_status)
  EXECUTE FUNCTION public.sessions__clear_register_unmarked_reminders();

CREATE OR REPLACE FUNCTION public.remind_unmarked_lesson_registers(p_now timestamptz DEFAULT now())
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (COALESCE(p_now, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_day_key text := to_char((COALESCE(p_now, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD');
  v_has_notifs boolean := to_regclass('public.notifications') IS NOT NULL;
  v_has_zalo boolean := to_regclass('public.zalo_teacher_alerts') IS NOT NULL
                    AND to_regclass('public.lesson_pack_settings') IS NOT NULL
                    AND to_regclass('public.lesson_pack_zalo') IS NOT NULL
                    AND to_regclass('public.zalo_bot_chats') IS NOT NULL
                    AND to_regclass('public.zalo_bots') IS NOT NULL;
  v_teacher_zalo boolean := true;
  v_bot boolean := false;
  v_zalo_ready boolean;
  v_sent integer := 0;
  v_alert_id uuid;
  r record;
BEGIN
  IF v_has_zalo THEN
    SELECT COALESCE(st.teacher_zalo, true) INTO v_teacher_zalo FROM public.lesson_pack_settings st WHERE st.id = 1;
    v_teacher_zalo := COALESCE(v_teacher_zalo, true);
    v_bot := EXISTS (SELECT 1 FROM public.zalo_bots b WHERE b.token IS NOT NULL);
  END IF;

  FOR r IN
    SELECT s.id AS session_id,
           s.class_id,
           s.date AS lesson_date,
           s.start_time,
           s.end_time,
           c.name AS class_name,
           t.user_id AS teacher_user_id
      FROM public.sessions s
      JOIN public.classes c ON c.id = s.class_id
      LEFT JOIN public.teachers t ON t.id = COALESCE(s.teacher_id, c.default_teacher_id)
     WHERE s.status = 'Scheduled'::public.session_status
       AND s.date >= (v_today - 14)
       AND s.date <= v_today
       AND ((s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '15 minutes' <= COALESCE(p_now, now())
     ORDER BY s.date ASC, s.start_time ASC
  LOOP
    IF r.teacher_user_id IS NULL THEN
      CONTINUE;
    END IF;

    IF v_has_notifs THEN
      IF NOT EXISTS (
        SELECT 1
          FROM public.notifications n
         WHERE n.user_id = r.teacher_user_id
           AND n.type = 'register_unmarked'
           AND n.metadata ->> 'session_id' = r.session_id::text
           AND n.metadata ->> 'reminded_day' = v_day_key
      ) THEN
        DELETE FROM public.notifications
         WHERE user_id = r.teacher_user_id
           AND type = 'register_unmarked'
           AND is_read = false
           AND metadata ->> 'session_id' = r.session_id::text;

        INSERT INTO public.notifications (user_id, type, title, message, created_at, metadata)
        VALUES (
          r.teacher_user_id,
          'register_unmarked',
          'Attendance register not saved',
          COALESCE(r.class_name, 'Your class') || ', ' || to_char(r.lesson_date, 'DD Mon')
            || ' (' || to_char(r.start_time, 'HH24:MI') || '): open Mark attendance and save the register.',
          COALESCE(p_now, now()),
          jsonb_build_object(
            'session_id', r.session_id,
            'class_id', r.class_id,
            'class_name', r.class_name,
            'lesson_date', r.lesson_date,
            'reminded_day', v_day_key
          )
        );
        v_sent := v_sent + 1;
      END IF;
    END IF;

    IF v_has_zalo THEN
      v_zalo_ready := v_teacher_zalo AND v_bot AND EXISTS (
        SELECT 1
          FROM public.lesson_pack_zalo z
          JOIN public.zalo_bot_chats c ON c.id = z.chat
          JOIN public.zalo_bots b ON b.id = c.bot AND b.token IS NOT NULL
         WHERE z.user_id = r.teacher_user_id AND c.blocked_at IS NULL
      );

      v_alert_id := NULL;
      INSERT INTO public.zalo_teacher_alerts (
        session_id, recording_id, user_id, kind, dedupe_key, state, detail, next_try_at, created_at
      )
      VALUES (
        r.session_id,
        NULL,
        r.teacher_user_id,
        'register_unmarked',
        'register:' || r.session_id::text || ':' || v_day_key,
        CASE WHEN v_zalo_ready THEN 'waiting' ELSE 'no_zalo' END,
        jsonb_build_object('reminded_day', v_day_key),
        COALESCE(p_now, now()),
        COALESCE(p_now, now())
      )
      ON CONFLICT ON CONSTRAINT zalo_teacher_alerts_once DO NOTHING
      RETURNING id INTO v_alert_id;

      IF v_alert_id IS NOT NULL AND NOT v_has_notifs THEN
        v_sent := v_sent + 1;
      END IF;
    END IF;
  END LOOP;

  RETURN v_sent;
END;
$$;

REVOKE ALL ON FUNCTION public.remind_unmarked_lesson_registers(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remind_unmarked_lesson_registers(timestamptz) TO service_role;

DO $cron$
BEGIN
  IF to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL THEN
    BEGIN PERFORM cron.unschedule('remind-unmarked-registers'); EXCEPTION WHEN OTHERS THEN NULL; END;
    PERFORM cron.schedule(
      'remind-unmarked-registers',
      '*/15 * * * *',
      $cmd$SELECT public.remind_unmarked_lesson_registers();$cmd$
    );
  END IF;
END
$cron$;
