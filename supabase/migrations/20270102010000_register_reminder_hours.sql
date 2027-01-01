-- Restrict unmarked attendance register reminders to Hanoi daytime hours [08:00, 22:00)
-- and consolidate prior-day unmarked registers into one daily reminder per teacher.
--
-- Rules:
--   1. Outside [08:00, 22:00) Asia/Ho_Chi_Minh time, remind_unmarked_lesson_registers writes nothing
--      and returns 0 so the day's dedupe key is never consumed overnight.
--   2. On the day of the lesson (once end_time + 15 minutes has passed inside [08:00, 22:00)):
--      one reminder per unmarked lesson, as before. A lesson ending 21:50 reaches +15 minutes at 22:05,
--      so it is first reminded at 08:00 the next morning.
--   3. On later days (up to 14 days old, s.date >= v_today - 14 AND s.date < v_today):
--      one consolidated reminder per teacher per Hanoi day listing all of that teacher's open unmarked
--      lessons in both public.notifications and public.zalo_teacher_alerts.
--   4. zalo_teacher_alerts_claim leaves register_unmarked rows waiting while Hanoi register hours are closed
--      (without blocking other alert kinds behind LIMIT), and expires any register_unmarked row whose
--      reminded_day is before today (Hanoi) once hours open again so nobody gets two messages at 08:00.

CREATE OR REPLACE FUNCTION public.zalo_register_hours_open(p_now timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $f$
  SELECT ((COALESCE(p_now, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::time >= '08:00:00'::time)
     AND ((COALESCE(p_now, now()) AT TIME ZONE 'Asia/Ho_Chi_Minh')::time < '22:00:00'::time);
$f$;

REVOKE ALL ON FUNCTION public.zalo_register_hours_open(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_register_hours_open(timestamptz) TO service_role;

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
  v_open_count integer;
  v_min_date date;
  v_max_date date;
  v_first_id uuid;
  v_first_class text;
  v_first_start time;
  v_first_end time;
  v_label_times text;
  v_label_dates text;
  v_label_names text;
  v_short_dates text;
  v_short_names text;
  v_open_lessons jsonb;
  v_each_len integer;
  v_out_session_id uuid;
  v_out_class_name text;
  v_out_lesson_date text;
  v_out_start_time time;
  v_out_end_time time;
  v_out_detail jsonb;
  v_today_key text := to_char((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM-DD');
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
     WHERE q.state = 'waiting'
       AND q.next_try_at <= now()
       AND (q.kind <> 'register_unmarked' OR public.zalo_register_hours_open(now()))
     ORDER BY q.created_at
     LIMIT GREATEST(LEAST(COALESCE(p_limit, 20), 40), 1)
     FOR UPDATE SKIP LOCKED
  LOOP
    IF NOT COALESCE(st.teacher_zalo, true) THEN
      UPDATE public.zalo_teacher_alerts SET state = 'expired', last_error = 'Teacher Zalo messages are switched off' WHERE id = k.id;
      CONTINUE;
    END IF;

    IF k.kind = 'register_unmarked'
       AND NULLIF(btrim(COALESCE(k.detail ->> 'reminded_day', '')), '') IS NOT NULL
       AND (k.detail ->> 'reminded_day') < v_today_key THEN
      UPDATE public.zalo_teacher_alerts
         SET state = 'expired',
             last_error = 'Too late for that day'
       WHERE id = k.id;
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

    IF k.kind = 'register_unmarked' AND jsonb_typeof(k.detail -> 'session_ids') = 'array' THEN
      SELECT count(*)::integer,
             min(o.date),
             max(o.date),
             (array_agg(o.id ORDER BY o.date ASC, o.start_time ASC, o.id ASC))[1],
             (array_agg(o.class_name ORDER BY o.date ASC, o.start_time ASC, o.id ASC))[1],
             (array_agg(o.start_time ORDER BY o.date ASC, o.start_time ASC, o.id ASC))[1],
             (array_agg(o.end_time ORDER BY o.date ASC, o.start_time ASC, o.id ASC))[1],
             string_agg(o.class_name || ' ' || to_char(o.start_time, 'HH24:MI'), ', ' ORDER BY o.date ASC, o.start_time ASC, o.id ASC),
             string_agg(o.class_name || ' ' || to_char(o.date, 'DD/MM'), ', ' ORDER BY o.date ASC, o.start_time ASC, o.id ASC),
             string_agg(o.class_name, ', ' ORDER BY o.date ASC, o.start_time ASC, o.id ASC),
             COALESCE(
               jsonb_agg(
                 jsonb_build_object(
                   'session_id', o.id,
                   'class_name', o.class_name,
                   'lesson_date', to_char(o.date, 'YYYY-MM-DD'),
                   'start_time', to_char(o.start_time, 'HH24:MI')
                 )
                 ORDER BY o.date ASC, o.start_time ASC, o.id ASC
               ),
               '[]'::jsonb
             )
        INTO v_open_count,
             v_min_date,
             v_max_date,
             v_first_id,
             v_first_class,
             v_first_start,
             v_first_end,
             v_label_times,
             v_label_dates,
             v_label_names,
             v_open_lessons
        FROM (
          SELECT DISTINCT se.id,
                 se.date,
                 se.start_time,
                 se.end_time,
                 COALESCE(NULLIF(btrim(c.name), ''), 'your class') AS class_name
            FROM jsonb_array_elements_text(k.detail -> 'session_ids') AS sid(val)
            JOIN public.sessions se ON se.id::text = sid.val
            JOIN public.classes c ON c.id = se.class_id
            JOIN public.teachers t ON t.id = COALESCE(se.teacher_id, c.default_teacher_id)
           WHERE se.status = 'Scheduled'::public.session_status
             AND t.user_id = k.user_id
        ) o;

      IF COALESCE(v_open_count, 0) = 0 THEN
        UPDATE public.zalo_teacher_alerts
           SET state = 'expired',
               last_error = 'The attendance register is already saved'
         WHERE id = k.id;
        CONTINUE;
      ELSIF v_open_count = 1 THEN
        v_out_session_id := v_first_id;
        v_out_class_name := v_first_class;
        v_out_lesson_date := to_char(v_min_date, 'YYYY-MM-DD');
        v_out_start_time := v_first_start;
        v_out_end_time := v_first_end;
      ELSE
        v_out_session_id := v_first_id;
        v_out_start_time := NULL;
        v_out_end_time := NULL;

        v_each_len := GREATEST(6, (50 - 2 * (v_open_count - 1)) / v_open_count);
        SELECT string_agg(left(el ->> 'class_name', GREATEST(4, v_each_len - 6)) || ' ' || to_char((el ->> 'lesson_date')::date, 'DD/MM'), ', '),
               string_agg(left(el ->> 'class_name', v_each_len), ', ')
          INTO v_short_dates, v_short_names
          FROM jsonb_array_elements(v_open_lessons) AS el;

        IF v_min_date = v_max_date THEN
          v_out_lesson_date := to_char(v_min_date, 'YYYY-MM-DD');
          IF char_length(v_label_times) <= 50 THEN
            v_out_class_name := v_label_times;
          ELSIF char_length(v_label_names) <= 50 THEN
            v_out_class_name := v_label_names;
          ELSIF char_length(v_short_names) <= 50 THEN
            v_out_class_name := v_short_names;
          ELSE
            v_out_class_name := left(v_first_class, 38) || ' +' || (v_open_count - 1)::text || ' more';
          END IF;
        ELSE
          v_out_lesson_date := '';
          IF char_length(v_label_dates) <= 50 THEN
            v_out_class_name := v_label_dates;
          ELSIF char_length(v_short_dates) <= 50 THEN
            v_out_class_name := v_short_dates;
          ELSIF char_length(v_label_names) <= 50 THEN
            v_out_class_name := v_label_names;
          ELSIF char_length(v_short_names) <= 50 THEN
            v_out_class_name := v_short_names;
          ELSE
            v_out_class_name := left(v_first_class, 32) || ' ' || to_char(v_min_date, 'DD/MM') || ' +' || (v_open_count - 1)::text || ' more';
          END IF;
        END IF;
      END IF;

      v_out_detail := COALESCE(k.detail, '{}'::jsonb) || jsonb_build_object('open_lessons', v_open_lessons);
    ELSE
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

      v_out_session_id := k.session_id;
      v_out_class_name := v_sess.class_name;
      v_out_lesson_date := to_char(v_sess.date, 'YYYY-MM-DD');
      v_out_start_time := v_sess.start_time;
      v_out_end_time := v_sess.end_time;
      v_out_detail := k.detail;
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
       SET state = 'sending',
           claimed_at = now(),
           tries = tries + 1,
           session_id = v_out_session_id
     WHERE id = k.id;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', k.id,
      'kind', k.kind,
      'session_id', v_out_session_id,
      'bot', v_chat.bot,
      'chat', v_chat.id,
      'chat_id', v_chat.chat_id,
      'class_name', v_out_class_name,
      'lesson_date', v_out_lesson_date,
      'start_time', v_out_start_time,
      'end_time', v_out_end_time,
      'site_base', COALESCE(st.site_base, 'https://user.hanoienglish.com'),
      'recording_complete', v_rec_complete,
      'has_students_mic', v_students_mic,
      'all_mics', v_all_mics,
      'voice_questions', v_voice_q,
      'detail', v_out_detail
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
DECLARE
  v_notif record;
  v_alert record;
  v_open_count integer;
  v_first_id uuid;
  v_first_class uuid;
  v_first_date date;
  v_summary text;
  v_class_arr text[];
  v_classes text;
  v_sids jsonb;
  v_lessons jsonb;
BEGIN
  IF OLD.status = 'Scheduled'::public.session_status AND NEW.status <> 'Scheduled'::public.session_status THEN
    BEGIN
      IF to_regclass('public.notifications') IS NOT NULL THEN
        UPDATE public.notifications
           SET is_read = true
         WHERE type = 'register_unmarked'
           AND is_read = false
           AND COALESCE(metadata ->> 'scope', '') <> 'daily_digest'
           AND metadata ->> 'session_id' = NEW.id::text;

        FOR v_notif IN
          SELECT n.id, n.user_id, n.metadata
            FROM public.notifications n
           WHERE n.type = 'register_unmarked'
             AND n.is_read = false
             AND n.metadata ->> 'scope' = 'daily_digest'
             AND jsonb_typeof(n.metadata -> 'session_ids') = 'array'
             AND (n.metadata -> 'session_ids') ? (NEW.id::text)
        LOOP
          SELECT count(*)::integer,
                 (array_agg(o.id ORDER BY o.date ASC, o.start_time ASC, o.id ASC))[1],
                 (array_agg(o.class_id ORDER BY o.date ASC, o.start_time ASC, o.id ASC))[1],
                 (array_agg(o.date ORDER BY o.date ASC, o.start_time ASC, o.id ASC))[1],
                 string_agg(
                   o.clean_class_name || ', ' || to_char(o.date, 'DD Mon') || ' (' || to_char(o.start_time, 'HH24:MI') || ')',
                   '; '
                   ORDER BY o.date ASC, o.start_time ASC, o.id ASC
                 ),
                 array_agg(o.clean_class_name ORDER BY o.date ASC, o.start_time ASC, o.id ASC),
                 jsonb_agg(to_jsonb(o.id::text) ORDER BY o.date ASC, o.start_time ASC, o.id ASC),
                 jsonb_agg(
                   jsonb_build_object(
                     'session_id', o.id,
                     'class_id', o.class_id,
                     'class_name', o.clean_class_name,
                     'lesson_date', to_char(o.date, 'YYYY-MM-DD'),
                     'start_time', to_char(o.start_time, 'HH24:MI')
                   )
                   ORDER BY o.date ASC, o.start_time ASC, o.id ASC
                 )
            INTO v_open_count, v_first_id, v_first_class, v_first_date, v_summary, v_class_arr, v_sids, v_lessons
            FROM (
              SELECT DISTINCT se.id,
                     se.class_id,
                     se.date,
                     se.start_time,
                     COALESCE(NULLIF(btrim(c.name), ''), 'Your class') AS clean_class_name
                FROM jsonb_array_elements_text(v_notif.metadata -> 'session_ids') AS sid(val)
                JOIN public.sessions se ON se.id::text = sid.val
                JOIN public.classes c ON c.id = se.class_id
               WHERE se.status = 'Scheduled'::public.session_status
                 AND se.id <> NEW.id
            ) o;

          IF COALESCE(v_open_count, 0) = 0 THEN
            UPDATE public.notifications
               SET is_read = true
             WHERE id = v_notif.id;
          ELSE
            SELECT string_agg(sub.nm, ', ' ORDER BY sub.first_ord)
              INTO v_classes
              FROM (
                SELECT u.nm, min(u.ord) AS first_ord
                  FROM unnest(v_class_arr) WITH ORDINALITY AS u(nm, ord)
                 GROUP BY u.nm
              ) sub;

            UPDATE public.notifications
               SET title = CASE
                     WHEN v_open_count > 1 THEN 'Attendance registers not saved'
                     ELSE 'Attendance register not saved'
                   END,
                   message = v_summary || CASE
                     WHEN v_open_count > 1 THEN ': open Mark attendance and save each register.'
                     ELSE ': open Mark attendance and save the register.'
                   END,
                   metadata = COALESCE(v_notif.metadata, '{}'::jsonb) || jsonb_build_object(
                     'session_id', v_first_id,
                     'class_id', v_first_class,
                     'class_name', v_classes,
                     'lesson_date', v_first_date,
                     'lesson_count', v_open_count,
                     'session_ids', v_sids,
                     'lessons', v_lessons
                   )
             WHERE id = v_notif.id;
          END IF;
        END LOOP;
      END IF;

      IF to_regclass('public.zalo_teacher_alerts') IS NOT NULL THEN
        UPDATE public.zalo_teacher_alerts
           SET state = 'expired',
               last_error = 'The attendance register is already saved'
         WHERE session_id = NEW.id
           AND kind = 'register_unmarked'
           AND state = 'waiting'
           AND jsonb_typeof(detail -> 'session_ids') IS DISTINCT FROM 'array';

        FOR v_alert IN
          SELECT a.id, a.session_id, a.detail
            FROM public.zalo_teacher_alerts a
           WHERE a.kind = 'register_unmarked'
             AND a.state = 'waiting'
             AND jsonb_typeof(a.detail -> 'session_ids') = 'array'
             AND (a.detail -> 'session_ids') ? (NEW.id::text)
        LOOP
          SELECT count(*)::integer,
                 (array_agg(se.id ORDER BY se.date ASC, se.start_time ASC, se.id ASC))[1]
            INTO v_open_count, v_first_id
            FROM (
              SELECT DISTINCT se2.id, se2.date, se2.start_time
                FROM jsonb_array_elements_text(v_alert.detail -> 'session_ids') AS sid(val)
                JOIN public.sessions se2 ON se2.id::text = sid.val
               WHERE se2.status = 'Scheduled'::public.session_status
                 AND se2.id <> NEW.id
            ) se;

          IF COALESCE(v_open_count, 0) = 0 THEN
            UPDATE public.zalo_teacher_alerts
               SET state = 'expired',
                   last_error = 'The attendance register is already saved'
             WHERE id = v_alert.id;
          ELSIF v_alert.session_id = NEW.id AND v_first_id IS NOT NULL THEN
            UPDATE public.zalo_teacher_alerts
               SET session_id = v_first_id
             WHERE id = v_alert.id;
          END IF;
        END LOOP;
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
  v_now timestamptz := COALESCE(p_now, now());
  v_hanoi_ts timestamp := v_now AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_today date := v_hanoi_ts::date;
  v_day_key text := to_char(v_today, 'YYYY-MM-DD');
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
  v_notified boolean;
  v_class_names text;
  r record;
  g record;
BEGIN
  -- Hanoi daytime window [08:00, 22:00): outside these hours write nothing and leave the day's key unused.
  IF NOT public.zalo_register_hours_open(v_now) THEN
    RETURN 0;
  END IF;

  IF v_has_zalo THEN
    SELECT COALESCE(st.teacher_zalo, true) INTO v_teacher_zalo FROM public.lesson_pack_settings st WHERE st.id = 1;
    v_teacher_zalo := COALESCE(v_teacher_zalo, true);
    v_bot := EXISTS (SELECT 1 FROM public.zalo_bots b WHERE b.token IS NOT NULL);
  END IF;

  -- 1. Same-day evening/daytime reminders: one message per unmarked lesson on v_today once end_time + 15m has passed.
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
       AND s.date = v_today
       AND ((s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '15 minutes' <= v_now
     ORDER BY s.start_time ASC, s.id ASC
  LOOP
    IF r.teacher_user_id IS NULL THEN
      CONTINUE;
    END IF;

    v_notified := false;

    IF v_has_notifs THEN
      IF NOT EXISTS (
        SELECT 1
          FROM public.notifications n
         WHERE n.user_id = r.teacher_user_id
           AND n.type = 'register_unmarked'
           AND n.metadata ->> 'session_id' = r.session_id::text
           AND n.metadata ->> 'reminded_day' = v_day_key
           AND COALESCE(n.metadata ->> 'scope', '') <> 'daily_digest'
      ) THEN
        DELETE FROM public.notifications
         WHERE user_id = r.teacher_user_id
           AND type = 'register_unmarked'
           AND is_read = false
           AND metadata ->> 'session_id' = r.session_id::text
           AND COALESCE(metadata ->> 'scope', '') <> 'daily_digest';

        INSERT INTO public.notifications (user_id, type, title, message, created_at, metadata)
        VALUES (
          r.teacher_user_id,
          'register_unmarked',
          'Attendance register not saved',
          COALESCE(NULLIF(btrim(r.class_name), ''), 'Your class') || ', ' || to_char(r.lesson_date, 'DD Mon')
            || ' (' || to_char(r.start_time, 'HH24:MI') || '): open Mark attendance and save the register.',
          v_now,
          jsonb_build_object(
            'session_id', r.session_id,
            'class_id', r.class_id,
            'class_name', r.class_name,
            'lesson_date', r.lesson_date,
            'reminded_day', v_day_key
          )
        );
        v_notified := true;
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
        v_now,
        v_now
      )
      ON CONFLICT ON CONSTRAINT zalo_teacher_alerts_once DO NOTHING
      RETURNING id INTO v_alert_id;

      IF v_alert_id IS NOT NULL THEN
        v_notified := true;
      END IF;
    END IF;

    IF v_notified THEN
      v_sent := v_sent + 1;
    END IF;
  END LOOP;

  -- 2. Prior-day consolidated reminders: one message per teacher per day listing all open unmarked lessons.
  FOR g IN
    SELECT q.teacher_user_id,
           count(*)::integer AS lesson_count,
           (array_agg(q.session_id ORDER BY q.lesson_date ASC, q.start_time ASC, q.session_id ASC))[1] AS first_session_id,
           (array_agg(q.class_id ORDER BY q.lesson_date ASC, q.start_time ASC, q.session_id ASC))[1] AS first_class_id,
           (array_agg(q.lesson_date ORDER BY q.lesson_date ASC, q.start_time ASC, q.session_id ASC))[1] AS first_lesson_date,
           array_agg(q.clean_class_name ORDER BY q.lesson_date ASC, q.start_time ASC, q.session_id ASC) AS class_names_arr,
           string_agg(
             q.clean_class_name || ', ' || to_char(q.lesson_date, 'DD Mon') || ' (' || to_char(q.start_time, 'HH24:MI') || ')',
             '; '
             ORDER BY q.lesson_date ASC, q.start_time ASC, q.session_id ASC
           ) AS lessons_summary,
           jsonb_agg(to_jsonb(q.session_id::text) ORDER BY q.lesson_date ASC, q.start_time ASC, q.session_id ASC) AS session_ids_json,
           jsonb_agg(
             jsonb_build_object(
               'session_id', q.session_id,
               'class_id', q.class_id,
               'class_name', q.clean_class_name,
               'lesson_date', to_char(q.lesson_date, 'YYYY-MM-DD'),
               'start_time', to_char(q.start_time, 'HH24:MI')
             )
             ORDER BY q.lesson_date ASC, q.start_time ASC, q.session_id ASC
           ) AS lessons_json
      FROM (
        SELECT s.id AS session_id,
               s.class_id,
               s.date AS lesson_date,
               s.start_time,
               s.end_time,
               COALESCE(NULLIF(btrim(c.name), ''), 'Your class') AS clean_class_name,
               t.user_id AS teacher_user_id
          FROM public.sessions s
          JOIN public.classes c ON c.id = s.class_id
          JOIN public.teachers t ON t.id = COALESCE(s.teacher_id, c.default_teacher_id)
         WHERE s.status = 'Scheduled'::public.session_status
           AND s.date >= (v_today - 14)
           AND s.date < v_today
           AND ((s.date + s.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '15 minutes' <= v_now
           AND t.user_id IS NOT NULL
      ) q
     GROUP BY q.teacher_user_id
     ORDER BY min(q.lesson_date) ASC, min(q.start_time) ASC, q.teacher_user_id ASC
  LOOP
    v_notified := false;

    IF v_has_notifs THEN
      IF NOT EXISTS (
        SELECT 1
          FROM public.notifications n
         WHERE n.user_id = g.teacher_user_id
           AND n.type = 'register_unmarked'
           AND n.metadata ->> 'digest_day' = v_day_key
      ) THEN
        SELECT string_agg(sub.nm, ', ' ORDER BY sub.first_ord)
          INTO v_class_names
          FROM (
            SELECT u.nm, min(u.ord) AS first_ord
              FROM unnest(g.class_names_arr) WITH ORDINALITY AS u(nm, ord)
             GROUP BY u.nm
          ) sub;

        DELETE FROM public.notifications
         WHERE user_id = g.teacher_user_id
           AND type = 'register_unmarked'
           AND is_read = false
           AND COALESCE(metadata ->> 'reminded_day', '') <> v_day_key;

        INSERT INTO public.notifications (user_id, type, title, message, created_at, metadata)
        VALUES (
          g.teacher_user_id,
          'register_unmarked',
          CASE
            WHEN g.lesson_count > 1 THEN 'Attendance registers not saved'
            ELSE 'Attendance register not saved'
          END,
          g.lessons_summary || CASE
            WHEN g.lesson_count > 1 THEN ': open Mark attendance and save each register.'
            ELSE ': open Mark attendance and save the register.'
          END,
          v_now,
          jsonb_build_object(
            'scope', 'daily_digest',
            'digest_day', v_day_key,
            'reminded_day', v_day_key,
            'session_id', g.first_session_id,
            'class_id', g.first_class_id,
            'class_name', v_class_names,
            'lesson_date', g.first_lesson_date,
            'lesson_count', g.lesson_count,
            'session_ids', g.session_ids_json,
            'lessons', g.lessons_json
          )
        );
        v_notified := true;
      END IF;
    END IF;

    IF v_has_zalo THEN
      v_zalo_ready := v_teacher_zalo AND v_bot AND EXISTS (
        SELECT 1
          FROM public.lesson_pack_zalo z
          JOIN public.zalo_bot_chats c ON c.id = z.chat
          JOIN public.zalo_bots b ON b.id = c.bot AND b.token IS NOT NULL
         WHERE z.user_id = g.teacher_user_id AND c.blocked_at IS NULL
      );

      v_alert_id := NULL;
      INSERT INTO public.zalo_teacher_alerts (
        session_id, recording_id, user_id, kind, dedupe_key, state, detail, next_try_at, created_at
      )
      VALUES (
        g.first_session_id,
        NULL,
        g.teacher_user_id,
        'register_unmarked',
        'register:daily:' || g.teacher_user_id::text || ':' || v_day_key,
        CASE WHEN v_zalo_ready THEN 'waiting' ELSE 'no_zalo' END,
        jsonb_build_object(
          'reminded_day', v_day_key,
          'digest', true,
          'session_ids', g.session_ids_json,
          'lessons', g.lessons_json
        ),
        v_now,
        v_now
      )
      ON CONFLICT ON CONSTRAINT zalo_teacher_alerts_once DO NOTHING
      RETURNING id INTO v_alert_id;

      IF v_alert_id IS NOT NULL THEN
        UPDATE public.zalo_teacher_alerts
           SET state = 'expired',
               last_error = 'Superseded by daily register reminder'
         WHERE user_id = g.teacher_user_id
           AND kind = 'register_unmarked'
           AND state = 'waiting'
           AND id <> v_alert_id
           AND COALESCE(detail ->> 'reminded_day', '') <> v_day_key;

        v_notified := true;
      END IF;
    END IF;

    IF v_notified THEN
      v_sent := v_sent + 1;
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
