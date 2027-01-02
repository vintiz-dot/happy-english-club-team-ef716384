-- A calendar link for one child, made from the parents' report page /r/<token> (the class calendar, 2 Jan 2027).
--
-- Parents with no account add their own child's lessons and homework dates to their phone's calendar. The report link is
-- the key, as for everything on that page; the calendar gets a secret of its own, so a calendar app never learns the
-- report link. One link per child. It shows that child only. Replacing or removing the report link deletes it, so a
-- calendar made from a link that went to the wrong person stops at the next read.
--
-- calendar_feed_read is the function of 20270102060000 with the kind 'child' (it answers as a person's link does).

ALTER TABLE public.calendar_feeds ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES public.students(id) ON DELETE CASCADE;
ALTER TABLE public.calendar_feeds DROP CONSTRAINT IF EXISTS calendar_feeds_kind_check;
ALTER TABLE public.calendar_feeds ADD CONSTRAINT calendar_feeds_kind_check CHECK (kind IN ('user', 'class', 'child'));
ALTER TABLE public.calendar_feeds DROP CONSTRAINT IF EXISTS calendar_feeds_owner;
ALTER TABLE public.calendar_feeds ADD CONSTRAINT calendar_feeds_owner CHECK (
  (kind = 'user' AND user_id IS NOT NULL AND class_id IS NULL AND student_id IS NULL)
  OR (kind = 'class' AND class_id IS NOT NULL AND user_id IS NULL AND student_id IS NULL)
  OR (kind = 'child' AND student_id IS NOT NULL AND user_id IS NULL AND class_id IS NULL));
CREATE UNIQUE INDEX IF NOT EXISTS calendar_feeds_one_per_child ON public.calendar_feeds (student_id) WHERE kind = 'child';

-- The child's calendar link, made the first time it is asked for. The report link's row is held while it is made, so a
-- link being replaced at that moment cannot leave a calendar behind.
CREATE OR REPLACE FUNCTION public.parent_link_calendar(p_token text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid;
  v text;
BEGIN
  PERFORM 1 FROM public.report_parent_links l WHERE l.token = p_token FOR SHARE;
  v_student := public.parent_link_student(p_token);
  IF v_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO public.calendar_feeds (token, kind, student_id) VALUES (public._calendar_feed_token(), 'child', v_student)
  ON CONFLICT (student_id) WHERE kind = 'child' DO NOTHING;
  SELECT c.token INTO v FROM public.calendar_feeds c WHERE c.kind = 'child' AND c.student_id = v_student;
  RETURN v;
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_calendar(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_calendar(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.report_parent_links__calendar_stop()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.token IS DISTINCT FROM OLD.token THEN
    DELETE FROM public.calendar_feeds c WHERE c.kind = 'child' AND c.student_id = OLD.student_id;
  END IF;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.report_parent_links__calendar_stop() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS report_parent_links__calendar_stop ON public.report_parent_links;
CREATE TRIGGER report_parent_links__calendar_stop AFTER UPDATE OR DELETE ON public.report_parent_links
  FOR EACH ROW EXECUTE FUNCTION public.report_parent_links__calendar_stop();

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

  v_admin := f.kind = 'user' AND COALESCE(public.has_role(f.user_id, 'admin'::public.app_role), false);
  -- A child's own link (the parents' report page): that child only. Named only when a brother or sister is here too.
  IF f.kind = 'child' THEN
    SELECT EXISTS (SELECT 1 FROM public.students me JOIN public.students k ON k.family_id = me.family_id AND k.id <> me.id AND k.is_active
                    WHERE me.id = f.student_id) INTO v_many;
  ELSE
    SELECT count(*) > 1 INTO v_many FROM public.students k WHERE k.is_active AND public.is_family_student(k.id, f.user_id);
  END IF;

  WITH kids AS (
    SELECT k.id, btrim(k.full_name) AS name FROM public.students k
     WHERE k.is_active AND CASE WHEN f.kind = 'child' THEN k.id = f.student_id ELSE public.is_family_student(k.id, f.user_id) END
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
