-- Calendar sync (owner, 11 Dec 2026: "can you sync the school calendar with google or other types o calendar like
-- apple calendar?", then "yes" to subscription links).
--
-- A calendar app (Google, Apple, Outlook) reads a link every few hours and shows what it finds. The link carries no
-- sign-in, so the link itself is the secret: 32 random hex characters, one per person and one per class, and the
-- person can stop it or swap it for a new one at any time (the old address then answers "not found").
--
--   calendar_feeds                 One row per link. Nobody reads it but these functions.
--   calendar_feed_get(class, action, lang)   signed in: my own link, or a class's link for its teacher or an admin.
--                                  Actions: look (never makes one), make, reset (a new address), stop.
--   calendar_feed_mine()           signed in: my link if I have one, and the classes whose link I may hold, each with
--                                  its link if it has one. Never makes a link.
--   calendar_feed_read(token, count)  service role (edge function calendar-feed): the facts the file is written from,
--                                  worked out afresh at every read, so a link never shows more than its owner may see
--                                  TODAY: a teacher who leaves a class loses its lessons at the next read.
--
-- WHAT A LINK SHOWS (rules in docs/agents/calendar-sync.md):
--   a person's link   the lessons of their own children (enrolled that day, not on a break), the lessons they teach
--                     or assist, every lesson for an admin; their children's homework due dates. A child's name is
--                     written only in that family's own link, and only when the family has more than one child here.
--   a class's link    that class's lessons and the homework set for the whole class. Never a child's name: this is
--                     the link a teacher posts in the class's Zalo group.
-- Lessons of the open classes, from 30 days back to 180 days ahead. A cancelled lesson stays, marked, so a parent sees it was cancelled
-- (an app that just drops the entry leaves them guessing).

CREATE TABLE IF NOT EXISTS public.calendar_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE CHECK (token ~ '^[0-9a-f]{32}$'),
  kind text NOT NULL CHECK (kind IN ('user', 'class')),
  user_id uuid,
  class_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  lang text NOT NULL DEFAULT 'vi' CHECK (lang IN ('vi', 'en')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz,
  reads integer NOT NULL DEFAULT 0,
  CONSTRAINT calendar_feeds_owner CHECK (
    (kind = 'user' AND user_id IS NOT NULL AND class_id IS NULL)
    OR (kind = 'class' AND class_id IS NOT NULL AND user_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS calendar_feeds_one_per_user ON public.calendar_feeds (user_id) WHERE kind = 'user';
CREATE UNIQUE INDEX IF NOT EXISTS calendar_feeds_one_per_class ON public.calendar_feeds (class_id) WHERE kind = 'class';

ALTER TABLE public.calendar_feeds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.calendar_feeds FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.calendar_feeds TO service_role;
COMMENT ON TABLE public.calendar_feeds IS
  'Calendar subscription links (owner, 11 Dec 2026). The token is the secret: no policy, read and written only by calendar_feed_get and calendar_feed_read.';

-- A new address. md5 of two fresh UUIDs and the clock: 32 hex characters, nothing to guess from.
CREATE OR REPLACE FUNCTION public._calendar_feed_token() RETURNS text
LANGUAGE sql VOLATILE SET search_path = public AS $$
  SELECT md5(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text)
$$;
REVOKE ALL ON FUNCTION public._calendar_feed_token() FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ my link, or my class's
CREATE OR REPLACE FUNCTION public.calendar_feed_get(p_class uuid DEFAULT NULL, p_action text DEFAULT 'look', p_lang text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_action text := lower(btrim(COALESCE(p_action, 'look')));
  v_lang text := CASE WHEN p_lang IN ('vi', 'en') THEN p_lang END;
  f public.calendar_feeds;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF v_action NOT IN ('look', 'make', 'reset', 'stop') THEN RAISE EXCEPTION 'Unknown action' USING ERRCODE = '22023'; END IF;
  IF p_class IS NOT NULL THEN
    IF NOT (public.has_role(v_uid, 'admin'::public.app_role) OR public.is_teacher_of_class(v_uid, p_class)) THEN
      RAISE EXCEPTION 'Only this class''s teacher or an admin has its calendar link' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = p_class) THEN
      RAISE EXCEPTION 'No such class' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_action = 'stop' THEN
    DELETE FROM public.calendar_feeds c
     WHERE (p_class IS NULL AND c.kind = 'user' AND c.user_id = v_uid) OR (p_class IS NOT NULL AND c.kind = 'class' AND c.class_id = p_class);
    RETURN jsonb_build_object('ok', true, 'token', NULL);
  END IF;

  SELECT * INTO f FROM public.calendar_feeds c
   WHERE (p_class IS NULL AND c.kind = 'user' AND c.user_id = v_uid) OR (p_class IS NOT NULL AND c.kind = 'class' AND c.class_id = p_class);

  IF v_action = 'look' THEN
    IF f.id IS NULL THEN RETURN jsonb_build_object('ok', true, 'token', NULL); END IF;
  ELSIF f.id IS NULL THEN
    BEGIN
      INSERT INTO public.calendar_feeds (token, kind, user_id, class_id, lang, created_by)
      VALUES (public._calendar_feed_token(), CASE WHEN p_class IS NULL THEN 'user' ELSE 'class' END,
              CASE WHEN p_class IS NULL THEN v_uid END, p_class, COALESCE(v_lang, 'vi'), v_uid)
      RETURNING * INTO f;
    EXCEPTION WHEN unique_violation THEN
      -- Two taps at once: the other one made it.
      SELECT * INTO f FROM public.calendar_feeds c
       WHERE (p_class IS NULL AND c.kind = 'user' AND c.user_id = v_uid) OR (p_class IS NOT NULL AND c.kind = 'class' AND c.class_id = p_class);
    END;
  ELSIF v_action = 'reset' THEN
    UPDATE public.calendar_feeds c
       SET token = public._calendar_feed_token(), created_at = now(), created_by = v_uid, last_read_at = NULL, reads = 0,
           lang = COALESCE(v_lang, c.lang)
     WHERE c.id = f.id RETURNING * INTO f;
  ELSIF v_lang IS NOT NULL AND v_lang <> f.lang THEN
    UPDATE public.calendar_feeds c SET lang = v_lang WHERE c.id = f.id RETURNING * INTO f;
  END IF;

  RETURN jsonb_build_object('ok', true, 'token', f.token, 'lang', f.lang, 'made_at', f.created_at,
                            'last_read_at', f.last_read_at, 'reads', f.reads);
END $$;
REVOKE ALL ON FUNCTION public.calendar_feed_get(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.calendar_feed_get(uuid, text, text) TO authenticated;

-- ------------------------------------------------------------------ what the card shows
CREATE OR REPLACE FUNCTION public.calendar_feed_mine()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_admin boolean;
  v_mine jsonb;
  v_classes jsonb;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  v_admin := public.has_role(v_uid, 'admin'::public.app_role);
  SELECT jsonb_build_object('token', c.token, 'lang', c.lang, 'made_at', c.created_at, 'last_read_at', c.last_read_at, 'reads', c.reads)
    INTO v_mine FROM public.calendar_feeds c WHERE c.kind = 'user' AND c.user_id = v_uid;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'name', btrim(c.name), 'token', f.token, 'lang', f.lang,
           'made_at', f.created_at, 'last_read_at', f.last_read_at, 'reads', f.reads) ORDER BY btrim(c.name)), '[]'::jsonb)
    INTO v_classes
    FROM public.classes c
    LEFT JOIN public.calendar_feeds f ON f.kind = 'class' AND f.class_id = c.id
   WHERE c.is_active AND (v_admin OR public.is_teacher_of_class(v_uid, c.id));
  RETURN jsonb_build_object('ok', true, 'mine', v_mine, 'classes', v_classes);
END $$;
REVOKE ALL ON FUNCTION public.calendar_feed_mine() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.calendar_feed_mine() TO authenticated;

-- ------------------------------------------------------------------ what the file is written from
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
    ORDER BY 1, 2, 3 LIMIT 800
  ) x;

  RETURN jsonb_build_object('ok', true, 'kind', 'user', 'lang', f.lang, 'name', NULL, 'events', v_events);
END $$;
REVOKE ALL ON FUNCTION public.calendar_feed_read(text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.calendar_feed_read(text, boolean) TO service_role;
