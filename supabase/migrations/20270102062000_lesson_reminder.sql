-- The evening before: each child's phones get one alert at 19:30 Hanoi with all of tomorrow's lessons (the class
-- calendar, 2 Jan 2027). STARTS OFF (lesson_notice_settings.reminder_mode, 20270102061000). Phone alerts only, never Zalo.
--
-- None for a cancelled lesson, a closed day, a child on a break or a child who does not come that weekday. A late run may
-- still send until 21:00, then never: a message that waits is dead at 21:00 (useless_at). One per child per day for ever
-- (lesson_notice_sends_once), however often the timer runs. Test: one child's, to the owner's own phone.

CREATE OR REPLACE FUNCTION public.lesson_reminder_tick(p_now timestamptz DEFAULT now())
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_mode text;
  v_local timestamp := p_now AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_day date := v_local::date + 1;
  v_n integer;
BEGIN
  IF v_local::time < TIME '19:30' OR v_local::time >= TIME '21:00' THEN RETURN 0; END IF;
  SELECT reminder_mode INTO v_mode FROM public.lesson_notice_settings WHERE id = 1;
  IF v_mode IS NULL OR v_mode = 'off' THEN RETURN 0; END IF;
  IF EXISTS (SELECT 1 FROM public.closed_days z WHERE z.date = v_day AND z.opened_at IS NULL) THEN RETURN 0; END IF;

  WITH mine AS (
    SELECT st.id AS student_id, st.full_name, min(s.date + s.start_time) AS first_start,
           jsonb_agg(jsonb_build_object('what', 'tomorrow', 'class', btrim(c.name), 'date', s.date,
             'start', to_char(s.start_time, 'HH24:MI'), 'end', to_char(s.end_time, 'HH24:MI')) ORDER BY s.start_time, s.id) AS items
      FROM public.sessions s
      JOIN public.classes c ON c.id = s.class_id AND c.is_active
      JOIN public.students st ON st.is_active AND public.lesson_notice__comes(st.id, s.class_id, s.date)
     WHERE s.date = v_day AND s.status::text = 'Scheduled'
     GROUP BY st.id, st.full_name
  ), chosen AS (
    SELECT * FROM mine WHERE public.lesson_notice__reachable(student_id, 'phone', v_mode)
     ORDER BY full_name, student_id LIMIT CASE WHEN v_mode = 'test' THEN 1 END
  )
  INSERT INTO public.lesson_notice_sends (kind, channel, mode, student_id, once, items, first_start, useless_at, next_try_at, queued_at)
  SELECT 'reminder', 'phone', v_mode, student_id, v_day::text, items, first_start,
         (v_local::date + TIME '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', p_now, p_now
    FROM chosen
   WHERE v_mode = 'on' OR NOT EXISTS (SELECT 1 FROM public.lesson_notice_sends t WHERE t.kind = 'reminder' AND t.mode = 'test' AND t.once = v_day::text)
  ON CONFLICT ON CONSTRAINT lesson_notice_sends_once DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_reminder_tick(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_reminder_tick(timestamptz) TO service_role;

DO $do$
BEGIN
  IF to_regprocedure('cron.schedule(text,text,text)') IS NULL THEN RETURN; END IF;
  BEGIN PERFORM cron.unschedule('lesson-reminder-tick'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule('lesson-reminder-tick', '*/5 * * * *', 'SELECT public.lesson_reminder_tick();');
END $do$;
