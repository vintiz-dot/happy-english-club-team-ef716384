-- Closed days (the class calendar, piece 3): the days the school is shut. 2 Jan 2027.
--
-- One row per day. Everyone signed in may read the days that are closed now; only an admin changes them, and only
-- through closed_days_set / closed_days_open below. Nothing here touches a lesson: the screen shows the lessons of a day
-- and cancels them through the checked cancel (bulk-cancel-sessions), so bills and pay stay right.
--
-- OPENING A DAY AGAIN KEEPS THE ROW (opened_at). The timetable (schedule-sessions) makes no lesson on a day that has a
-- row with lessons_again = false, so a day that is opened again stays without new lessons until the admin says so.
-- A cancelled lesson is never brought back by either answer.
--
-- Every calendar link shows the closed days too: calendar_feed_read is the function of 20261212030000 with one more part.

CREATE TABLE IF NOT EXISTS public.closed_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL UNIQUE,
  name_vi text NOT NULL CHECK (char_length(btrim(name_vi)) BETWEEN 2 AND 80),
  name_en text NOT NULL CHECK (char_length(btrim(name_en)) BETWEEN 2 AND 80),
  opened_at timestamptz,
  lessons_again boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CHECK (opened_at IS NOT NULL OR NOT lessons_again)
);
COMMENT ON TABLE public.closed_days IS
  'Days the school is shut. opened_at set = opened again (kept, so the timetable makes no lessons there unless lessons_again).';

ALTER TABLE public.closed_days ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.closed_days FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.closed_days TO authenticated;
GRANT SELECT ON public.closed_days TO service_role;
DROP POLICY IF EXISTS "Signed-in people see the closed days" ON public.closed_days;
CREATE POLICY "Signed-in people see the closed days" ON public.closed_days
  FOR SELECT TO authenticated USING (opened_at IS NULL);

-- Who closed or opened a day is kept with the other admin actions.
DO $$ BEGIN
  IF to_regprocedure('public.audit_row_change()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS audit_closed_days ON public.closed_days;
    CREATE TRIGGER audit_closed_days AFTER INSERT OR UPDATE OR DELETE ON public.closed_days
      FOR EACH ROW EXECUTE FUNCTION public.audit_row_change();
  END IF;
END $$;

-- Close every day from p_from to p_to under one name. A day that is closed already takes the new name.
CREATE OR REPLACE FUNCTION public.closed_days_set(p_from date, p_to date, p_name_vi text, p_name_en text)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_vi text := regexp_replace(btrim(COALESCE(p_name_vi, '')), '\s+', ' ', 'g');
  v_en text := regexp_replace(btrim(COALESCE(p_name_en, '')), '\s+', ' ', 'g');
  v_n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Only an admin can close a day' USING ERRCODE = '42501';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN RAISE EXCEPTION 'The last day is before the first day'; END IF;
  IF p_from < v_today THEN RAISE EXCEPTION 'A day that is over cannot be closed'; END IF;
  IF p_to - p_from > 30 THEN RAISE EXCEPTION 'Close at most 31 days at a time'; END IF;
  IF p_to > v_today + 730 THEN RAISE EXCEPTION 'That is more than two years ahead'; END IF;
  IF char_length(v_vi) NOT BETWEEN 2 AND 80 OR char_length(v_en) NOT BETWEEN 2 AND 80 THEN
    RAISE EXCEPTION 'Write the name in Vietnamese and in English (2 to 80 letters each)';
  END IF;
  INSERT INTO public.closed_days AS c (date, name_vi, name_en, updated_by)
  SELECT p_from + g, v_vi, v_en, auth.uid() FROM generate_series(0, p_to - p_from) g
  ON CONFLICT (date) DO UPDATE
    SET name_vi = EXCLUDED.name_vi, name_en = EXCLUDED.name_en, opened_at = NULL, lessons_again = false,
        updated_at = now(), updated_by = EXCLUDED.updated_by
    WHERE (c.name_vi, c.name_en) IS DISTINCT FROM (EXCLUDED.name_vi, EXCLUDED.name_en) OR c.opened_at IS NOT NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'changed', v_n);
END $$;
REVOKE ALL ON FUNCTION public.closed_days_set(date, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.closed_days_set(date, date, text, text) TO authenticated;

-- Open days again. p_lessons_again = true lets the timetable make the lessons that were never made; nothing else does.
CREATE OR REPLACE FUNCTION public.closed_days_open(p_from date, p_to date, p_lessons_again boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Only an admin can open a closed day' USING ERRCODE = '42501';
  END IF;
  UPDATE public.closed_days c
     SET opened_at = now(), lessons_again = COALESCE(p_lessons_again, false), updated_at = now(), updated_by = auth.uid()
   WHERE c.date BETWEEN p_from AND p_to AND c.opened_at IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('ok', v_n > 0, 'changed', v_n);
END $$;
REVOKE ALL ON FUNCTION public.closed_days_open(date, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.closed_days_open(date, date, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.calendar_feed_read(p_token text, p_count boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  f public.calendar_feeds;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_from date;
  v_to date;
  v_name text;
  v_events jsonb;
  v_admin boolean := false;
  v_many boolean := false;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN RETURN jsonb_build_object('ok', false); END IF;
  IF COALESCE(p_count, true) THEN
    UPDATE public.calendar_feeds c SET reads = c.reads + 1, last_read_at = now() WHERE c.token = p_token RETURNING * INTO f;
  ELSE
    SELECT * INTO f FROM public.calendar_feeds c WHERE c.token = p_token;
  END IF;
  IF f.id IS NULL THEN RETURN jsonb_build_object('ok', false); END IF;
  v_from := v_today - 30;
  v_to := v_today + 180;

  IF f.kind = 'class' THEN
    SELECT btrim(c.name) INTO v_name FROM public.classes c WHERE c.id = f.class_id;
    SELECT COALESCE(jsonb_agg(x.e ORDER BY x.d, x.t, x.id), '[]'::jsonb) INTO v_events FROM (
      SELECT s.date AS d, s.start_time AS t, s.id,
             jsonb_build_object('k', 'lesson', 'id', s.id, 'class', btrim(c.name), 'date', s.date,
               'start', to_char(s.start_time, 'HH24:MI'), 'end', to_char(s.end_time, 'HH24:MI'),
               'off', s.status = 'Canceled', 'teacher', NULLIF(btrim(t.full_name), ''),
               'changed', floor(extract(epoch FROM COALESCE(s.updated_at, s.created_at)))::bigint) AS e
        FROM public.sessions s
        JOIN public.classes c ON c.id = s.class_id
        LEFT JOIN public.teachers t ON t.id = COALESCE(s.teacher_id, c.default_teacher_id)
       WHERE s.class_id = f.class_id AND c.is_active AND s.date BETWEEN v_from AND v_to
      UNION ALL
      SELECT h.due_date, TIME '00:00', h.id,
             jsonb_build_object('k', 'homework', 'id', h.id, 'class', btrim(c.name), 'date', h.due_date,
               'title', btrim(h.title), 'changed', floor(extract(epoch FROM h.created_at))::bigint)
        FROM public.homeworks h
        JOIN public.classes c ON c.id = h.class_id
       WHERE h.class_id = f.class_id AND c.is_active AND h.due_date BETWEEN v_from AND v_to AND h.student_ids IS NULL
      UNION ALL
      SELECT z.date, TIME '00:00', z.id,
             jsonb_build_object('k', 'closed', 'id', z.id, 'date', z.date, 'name_vi', z.name_vi, 'name_en', z.name_en,
               'changed', floor(extract(epoch FROM z.updated_at))::bigint)
        FROM public.closed_days z WHERE z.opened_at IS NULL AND z.date BETWEEN v_from AND v_to
      ORDER BY 1, 2, 3 LIMIT 800
    ) x;
    RETURN jsonb_build_object('ok', true, 'kind', 'class', 'lang', f.lang, 'name', v_name, 'events', v_events);
  END IF;

  v_admin := public.has_role(f.user_id, 'admin'::public.app_role);
  SELECT count(*) > 1 INTO v_many FROM public.students k WHERE k.is_active AND public.is_family_student(k.id, f.user_id);

  WITH kids AS (
    SELECT k.id, btrim(k.full_name) AS name FROM public.students k
     WHERE k.is_active AND public.is_family_student(k.id, f.user_id)
  ), me_teacher AS (
    SELECT t.id FROM public.teachers t WHERE t.user_id = f.user_id
  ), me_assistant AS (
    SELECT a.id FROM public.teaching_assistants a WHERE a.user_id = f.user_id
  ), lessons AS (
    SELECT s.id, s.date, s.start_time, s.end_time, s.status, btrim(c.name) AS class_name,
           COALESCE(s.teacher_id, c.default_teacher_id) AS teacher_id, COALESCE(s.updated_at, s.created_at) AS changed,
           (SELECT array_agg(k.name ORDER BY k.name) FROM kids k
             WHERE public.student_enrolled_on(k.id, s.class_id, s.date)
               AND NOT EXISTS (SELECT 1 FROM public.pause_windows p
                                WHERE p.student_id = k.id AND p.class_id = s.class_id AND s.date BETWEEN p.from_date AND p.to_date)) AS who,
           (v_admin
             OR COALESCE(s.teacher_id, c.default_teacher_id) IN (SELECT id FROM me_teacher)
             OR EXISTS (SELECT 1 FROM public.class_teaching_assistants ca
                         WHERE ca.class_id = s.class_id AND ca.teaching_assistant_id IN (SELECT id FROM me_assistant))
             OR EXISTS (SELECT 1 FROM public.session_participants sp
                         WHERE sp.session_id = s.id
                           AND (sp.teacher_id IN (SELECT id FROM me_teacher) OR sp.teaching_assistant_id IN (SELECT id FROM me_assistant)))) AS staff
      FROM public.sessions s
      JOIN public.classes c ON c.id = s.class_id
     WHERE c.is_active AND s.date BETWEEN v_from AND v_to
  ), due AS (
    SELECT h.id, h.due_date, btrim(h.title) AS title, btrim(c.name) AS class_name, h.created_at,
           (SELECT array_agg(k.name ORDER BY k.name) FROM kids k
             WHERE (h.student_ids IS NULL OR k.id = ANY (h.student_ids))
               AND EXISTS (SELECT 1 FROM public.enrollments e
                            WHERE e.student_id = k.id AND e.class_id = h.class_id
                              AND e.start_date <= h.due_date AND (e.end_date IS NULL OR e.end_date >= h.due_date))) AS who
      FROM public.homeworks h
      JOIN public.classes c ON c.id = h.class_id
     WHERE c.is_active AND h.due_date BETWEEN v_from AND v_to AND EXISTS (SELECT 1 FROM kids)
  )
  SELECT COALESCE(jsonb_agg(x.e ORDER BY x.d, x.t, x.id), '[]'::jsonb) INTO v_events FROM (
    SELECT l.date AS d, l.start_time AS t, l.id,
           jsonb_build_object('k', 'lesson', 'id', l.id, 'class', l.class_name, 'date', l.date,
             'start', to_char(l.start_time, 'HH24:MI'), 'end', to_char(l.end_time, 'HH24:MI'),
             'off', l.status = 'Canceled',
             'teacher', (SELECT NULLIF(btrim(t.full_name), '') FROM public.teachers t WHERE t.id = l.teacher_id),
             'kids', CASE WHEN v_many AND l.who IS NOT NULL THEN to_jsonb(l.who) END,
             'changed', floor(extract(epoch FROM l.changed))::bigint) AS e
      FROM lessons l WHERE l.staff OR l.who IS NOT NULL
    UNION ALL
    SELECT d.due_date, TIME '00:00', d.id,
           jsonb_build_object('k', 'homework', 'id', d.id, 'class', d.class_name, 'date', d.due_date, 'title', d.title,
             'kids', CASE WHEN v_many THEN to_jsonb(d.who) END,
             'changed', floor(extract(epoch FROM d.created_at))::bigint)
      FROM due d WHERE d.who IS NOT NULL
    UNION ALL
    SELECT z.date, TIME '00:00', z.id,
           jsonb_build_object('k', 'closed', 'id', z.id, 'date', z.date, 'name_vi', z.name_vi, 'name_en', z.name_en,
             'changed', floor(extract(epoch FROM z.updated_at))::bigint)
      FROM public.closed_days z WHERE z.opened_at IS NULL AND z.date BETWEEN v_from AND v_to
    ORDER BY 1, 2, 3 LIMIT 800
  ) x;

  RETURN jsonb_build_object('ok', true, 'kind', 'user', 'lang', f.lang, 'name', NULL, 'events', v_events);
END $$;
REVOKE ALL ON FUNCTION public.calendar_feed_read(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_feed_read(text, boolean) TO service_role;
