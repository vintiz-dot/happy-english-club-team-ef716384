-- Teach Pip (owner, 10 Dec 2026): homework where the child TEACHES an idea from their lessons to Pip, the school's
-- mascot, a bird of seven who only asks questions ("why?", "give me an example", "what if?"). Explaining to
-- someone who does not know shows whether the child understands, and makes them speak English at length.
--
-- Agreed with the owner the same day: Pip talks back live but only asks; Pip never marks. The teacher reads the
-- talk with a draft beside it and approves what the child understood. One talk a child a day.
--
--   pip_settings  one row: is Teach Pip switched on. OFF until an admin switches it on (each talk spends the
--                 school's Claude credit, so the cost is read first).
--   pip_talks     one row per talk: the unit, the teacher's ideas Pip was given, the model's DRAFT for the teacher
--                 (staff only), and after the teacher's approval: which ideas the child explained and the
--                 teacher's note. One talk per child per day.
--   pip_turns     what was said, in order.
--
-- Who reads what. The draft, the teacher's ideas and a concern flag are for staff: only a teacher of the class
-- and an admin can select these tables. A child and their family read through pip_home, which gives the child's
-- own talks, the teacher's note and the count of ideas only once a teacher has approved them (AGENTS.md: AI
-- feedback on a child's work is a staff-only draft until a teacher approves).
-- Who writes. Nobody from the browser: the teach-pip edge function (service role) opens a talk and adds turns;
-- pip_review is the teacher's approval; pip_close ends a talk and pays its class points.

CREATE TABLE IF NOT EXISTS public.pip_settings (
  id         boolean PRIMARY KEY DEFAULT true CHECK (id),
  enabled    boolean NOT NULL DEFAULT false,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.pip_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.pip_talks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id   uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id     uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  day          date NOT NULL,
  unit_key     text NOT NULL CHECK (length(unit_key) BETWEEN 3 AND 64),
  unit_title   text NOT NULL CHECK (length(unit_title) BETWEEN 2 AND 120),
  question     text NOT NULL DEFAULT '' CHECK (length(question) <= 200),
  ideas        jsonb NOT NULL CHECK (jsonb_typeof(ideas) = 'array' AND jsonb_array_length(ideas) BETWEEN 1 AND 6),
  words        jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(words) = 'array'),
  level        smallint NOT NULL DEFAULT 3 CHECK (level BETWEEN 0 AND 8),
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'ended', 'reviewed')),
  child_turns  integer NOT NULL DEFAULT 0 CHECK (child_turns >= 0),
  seconds      integer NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  concern      boolean NOT NULL DEFAULT false,
  draft        jsonb,
  covered      integer[],
  teacher_note text CHECK (teacher_note IS NULL OR length(teacher_note) <= 600),
  reviewed_by  uuid,
  reviewed_at  timestamptz,
  points       integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  -- what the talk cost in model tokens (questions and the draft), so the school can see the real cost
  tokens_in    integer NOT NULL DEFAULT 0 CHECK (tokens_in >= 0),
  tokens_out   integer NOT NULL DEFAULT 0 CHECK (tokens_out >= 0),
  started_by   uuid,
  started_at   timestamptz NOT NULL DEFAULT now(),
  ended_at     timestamptz,
  CONSTRAINT pip_talks_one_a_day UNIQUE (student_id, day)
);
CREATE INDEX IF NOT EXISTS pip_talks_class_day ON public.pip_talks (class_id, day);

CREATE TABLE IF NOT EXISTS public.pip_turns (
  talk_id uuid NOT NULL REFERENCES public.pip_talks(id) ON DELETE CASCADE,
  n       integer NOT NULL CHECK (n >= 1),
  who     text NOT NULL CHECK (who IN ('pip', 'child')),
  said    text NOT NULL CHECK (length(said) BETWEEN 1 AND 1200),
  at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (talk_id, n)
);

ALTER TABLE public.pip_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pip_talks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pip_turns    ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pip_talks_staff_read ON public.pip_talks;
CREATE POLICY pip_talks_staff_read ON public.pip_talks FOR SELECT TO authenticated USING (
  public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS pip_turns_staff_read ON public.pip_turns;
CREATE POLICY pip_turns_staff_read ON public.pip_turns FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.pip_talks t WHERE t.id = talk_id
           AND (public.is_teacher_of_class(auth.uid(), t.class_id) OR public.has_role(auth.uid(), 'admin'))));
DROP POLICY IF EXISTS pip_settings_read ON public.pip_settings;
CREATE POLICY pip_settings_read ON public.pip_settings FOR SELECT TO authenticated USING (true);

REVOKE ALL ON public.pip_settings, public.pip_talks, public.pip_turns FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.pip_settings, public.pip_talks, public.pip_turns TO authenticated;
GRANT ALL ON public.pip_settings, public.pip_talks, public.pip_turns TO service_role;

-- ------------------------------------------------------------------ the school's starting choices

CREATE OR REPLACE FUNCTION public.pip_limits() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'turns', 10,            -- the child's turns in one talk (teach-pip.ts PIP_TURNS_MAX)
    'turns_for_points', 3,  -- a talk pays class points once the child has spoken this many times
    'points', 10            -- class points for a talk, inside the games' daily cap (speak_limits points_a_day)
  )
$$;

-- ------------------------------------------------------------------ the switch

CREATE OR REPLACE FUNCTION public.pip_set_enabled(p_on boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only an admin switches Teach Pip on or off' USING ERRCODE = '42501';
  END IF;
  UPDATE public.pip_settings SET enabled = coalesce(p_on, false), updated_by = auth.uid(), updated_at = now() WHERE id;
  RETURN coalesce(p_on, false);
END $$;

-- ------------------------------------------------------------------ the child's side

-- What the games page shows about Pip for one child in one class. Nothing of a draft: a talk's note and its
-- count of ideas appear only once a teacher has approved it.
CREATE OR REPLACE FUNCTION public.pip_home(p_student uuid, p_class uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_staff boolean;
BEGIN
  v_staff := public.is_teacher_of_class(auth.uid(), p_class) OR public.has_role(auth.uid(), 'admin');
  IF auth.uid() IS NULL OR p_student IS NULL OR NOT (public.can_view_student(p_student, auth.uid()) OR v_staff) THEN
    RAISE EXCEPTION 'Not your child' USING ERRCODE = '42501';
  END IF;
  IF NOT public.speak__enrolled(p_student, p_class) THEN
    RAISE EXCEPTION 'Not in this class' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'enabled', (SELECT enabled FROM public.pip_settings WHERE id),
    'limits', public.pip_limits(),
    'today', (SELECT jsonb_build_object('id', t.id, 'status', t.status, 'unit_key', t.unit_key, 'child_turns', t.child_turns)
                FROM public.pip_talks t WHERE t.student_id = p_student AND t.day = v_today),
    'talks', coalesce((SELECT jsonb_agg(x.j ORDER BY x.day DESC) FROM (
        SELECT t.day, jsonb_build_object(
                 'id', t.id, 'day', t.day, 'unit_key', t.unit_key, 'unit_title', t.unit_title,
                 'status', CASE WHEN t.status = 'reviewed' THEN 'reviewed' WHEN t.status = 'open' AND t.day = v_today THEN 'open' ELSE 'ended' END,
                 'child_turns', t.child_turns, 'ideas', jsonb_array_length(t.ideas),
                 'learned', CASE WHEN t.status = 'reviewed' THEN coalesce(cardinality(t.covered), 0) END,
                 'note', CASE WHEN t.status = 'reviewed' THEN t.teacher_note END) AS j
          FROM public.pip_talks t WHERE t.student_id = p_student AND t.class_id = p_class
         ORDER BY t.day DESC LIMIT 12) x), '[]'::jsonb),
    -- per unit: the ideas a teacher has approved as explained, over every talk about it
    'taught', coalesce((SELECT jsonb_object_agg(u.unit_key, u.ns) FROM (
        SELECT t.unit_key, to_jsonb(array(SELECT DISTINCT n FROM public.pip_talks t2, unnest(t2.covered) n
                                           WHERE t2.student_id = p_student AND t2.unit_key = t.unit_key AND t2.status = 'reviewed' ORDER BY n)) AS ns
          FROM public.pip_talks t WHERE t.student_id = p_student AND t.status = 'reviewed' GROUP BY t.unit_key) u), '{}'::jsonb));
END $$;

-- ------------------------------------------------------------------ the teacher's side

-- The class's talks for the teacher to read: waiting first, then the ones already read (30 days). A talk a
-- child left open on an earlier day is shown as ended.
CREATE OR REPLACE FUNCTION public.pip_queue(p_class uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
  IF auth.uid() IS NULL OR NOT (public.is_teacher_of_class(auth.uid(), p_class) OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Not your class' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'enabled', (SELECT enabled FROM public.pip_settings WHERE id),
    -- this class, this calendar month: how many talks and the model tokens they used
    'month', (SELECT jsonb_build_object('talks', count(*), 'children', count(DISTINCT m.student_id),
                     'tokens_in', coalesce(sum(m.tokens_in), 0), 'tokens_out', coalesce(sum(m.tokens_out), 0))
                FROM public.pip_talks m
               WHERE m.class_id = p_class AND m.child_turns > 0 AND to_char(m.day, 'YYYY-MM') = to_char(v_today, 'YYYY-MM')),
    'talks', coalesce((SELECT jsonb_agg(x.j ORDER BY x.waiting DESC, x.concern DESC, x.day DESC, x.started_at DESC) FROM (
        SELECT t.day, t.started_at, t.concern, (t.status <> 'reviewed') AS waiting, jsonb_build_object(
                 'id', t.id, 'student_id', t.student_id, 'student_name', s.full_name, 'day', t.day,
                 'unit_key', t.unit_key, 'unit_title', t.unit_title, 'question', t.question, 'ideas', t.ideas,
                 'status', CASE WHEN t.status = 'reviewed' THEN 'reviewed' ELSE 'ended' END,
                 'unfinished', t.status = 'open', 'child_turns', t.child_turns, 'seconds', t.seconds, 'concern', t.concern,
                 'draft', t.draft, 'covered', coalesce(to_jsonb(t.covered), '[]'::jsonb), 'note', t.teacher_note,
                 'reviewed_at', t.reviewed_at,
                 'turns', coalesce((SELECT jsonb_agg(jsonb_build_object('who', u.who, 'said', u.said) ORDER BY u.n)
                                      FROM public.pip_turns u WHERE u.talk_id = t.id), '[]'::jsonb)) AS j
          FROM public.pip_talks t JOIN public.students s ON s.id = t.student_id
         WHERE t.class_id = p_class AND t.day >= v_today - 30 AND t.child_turns > 0
           AND (t.status <> 'open' OR t.day < v_today)
         ORDER BY t.day DESC LIMIT 80) x), '[]'::jsonb));
END $$;

-- The teacher's approval: which of the ideas (1-based) the child explained, and the note the child will read.
-- Only this makes anything about a talk's result visible to the child and the family.
CREATE OR REPLACE FUNCTION public.pip_review(p_talk uuid, p_covered integer[], p_note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t public.pip_talks;
  v_covered integer[];
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
BEGIN
  SELECT * INTO t FROM public.pip_talks WHERE id = p_talk FOR UPDATE;
  IF NOT FOUND OR auth.uid() IS NULL OR NOT (public.is_teacher_of_class(auth.uid(), t.class_id) OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Not your class' USING ERRCODE = '42501';
  END IF;
  IF t.child_turns = 0 THEN RAISE EXCEPTION 'Nothing was said in this talk' USING ERRCODE = '22023'; END IF;
  IF length(coalesce(v_note, '')) > 600 THEN RAISE EXCEPTION 'The note is too long (600 characters at most)' USING ERRCODE = '22023'; END IF;
  SELECT coalesce(array_agg(DISTINCT n ORDER BY n), '{}') INTO v_covered
    FROM unnest(coalesce(p_covered, '{}')) n WHERE n BETWEEN 1 AND jsonb_array_length(t.ideas);
  UPDATE public.pip_talks SET status = 'reviewed', covered = v_covered, teacher_note = v_note,
         reviewed_by = auth.uid(), reviewed_at = now(), ended_at = coalesce(ended_at, now())
   WHERE id = p_talk;
  RETURN jsonb_build_object('id', p_talk, 'covered', to_jsonb(v_covered), 'note', v_note);
END $$;

-- ------------------------------------------------------------------ ending a talk (the edge function only)

-- Ends an open talk and pays its class points once: a fixed few, only if the child spoke enough, inside the same
-- daily cap as the games, through the points ledger. A talk day counts for the day streak as a game day does.
CREATE OR REPLACE FUNCTION public.pip_close(p_talk uuid, p_seconds integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  t public.pip_talks;
  lim jsonb := public.pip_limits();
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_paid integer; v_points integer := 0;
  pl public.speak_players;
BEGIN
  SELECT * INTO t FROM public.pip_talks WHERE id = p_talk FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such talk' USING ERRCODE = '22023'; END IF;
  IF t.status <> 'open' THEN RETURN jsonb_build_object('id', t.id, 'points', t.points, 'already', true); END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('speak:' || t.student_id::text || t.class_id::text, 0));
  IF t.child_turns >= (lim->>'turns_for_points')::int AND NOT t.concern AND t.day = v_today THEN
    SELECT coalesce(sum(points), 0) INTO v_paid FROM public.speak_plays
     WHERE student_id = t.student_id AND class_id = t.class_id AND day = v_today;
    v_points := least((lim->>'points')::int, greatest(0, (public.speak_limits()->>'points_a_day')::int - v_paid));

    INSERT INTO public.speak_players (student_id, class_id) VALUES (t.student_id, t.class_id) ON CONFLICT DO NOTHING;
    SELECT * INTO pl FROM public.speak_players WHERE student_id = t.student_id AND class_id = t.class_id FOR UPDATE;
    IF pl.last_day IS DISTINCT FROM v_today THEN
      UPDATE public.speak_players SET
        streak = CASE WHEN pl.last_day = v_today - 1 THEN pl.streak + 1 ELSE 1 END,
        best_streak = greatest(best_streak, CASE WHEN pl.last_day = v_today - 1 THEN pl.streak + 1 ELSE 1 END),
        last_day = v_today, updated_at = now()
      WHERE student_id = t.student_id AND class_id = t.class_id;
    END IF;
    -- seconds 0: a talk with Pip does not use up the games' minutes of the day
    INSERT INTO public.speak_plays (student_id, class_id, game, place, day, seconds, tasks, rights, stars, score, coins, points, run_by)
    VALUES (t.student_id, t.class_id, 'talk', 'home', v_today, 0, t.child_turns, 0, 0, 0, 0, v_points, t.started_by);
    IF v_points > 0 THEN
      INSERT INTO public.point_transactions (student_id, class_id, points, type, date, month, created_by, notes)
      VALUES (t.student_id, t.class_id, v_points, 'engagement', v_today, to_char(v_today, 'YYYY-MM'), t.started_by,
              'Teach Pip: ' || t.unit_title);
    END IF;
  END IF;

  UPDATE public.pip_talks SET status = 'ended', ended_at = now(), points = v_points,
         seconds = least(greatest(0, coalesce(p_seconds, 0)), 3600)
   WHERE id = p_talk;
  RETURN jsonb_build_object('id', t.id, 'points', v_points, 'already', false);
END $$;

DO $g$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.pip_home(uuid, uuid)', 'public.pip_queue(uuid)', 'public.pip_review(uuid, integer[], text)',
      'public.pip_set_enabled(boolean)', 'public.pip_limits()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
  -- The edge function only.
  EXECUTE 'REVOKE ALL ON FUNCTION public.pip_close(uuid, integer) FROM PUBLIC, anon, authenticated';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.pip_close(uuid, integer) TO service_role';
END
$g$;
