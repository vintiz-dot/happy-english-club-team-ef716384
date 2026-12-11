-- Speaking games (owner, 10 Dec 2026: games for every class that "push for" fluent speaking, each child at their
-- own level, and that children want to come back to).
--
-- The tasks themselves are not stored: they are lifted in the browser from the class's own lesson decks
-- (src/lib/speakGames/bank.ts), and the device's speech engine hears the answer (hear.ts decides). What the
-- database keeps is each child's record, and it is the only thing that writes it:
--
--   speak_players  one row per child and class: the skill number (0-100) that picks how hard their next tasks are,
--                  coins, the day streak and the best score per game;
--   speak_mastery  one row per task a child has tried: its Leitner box (0-5) and when it is due again, so a missed
--                  task comes back until it is said right and a known one rests longer each time;
--   speak_plays    one row per game played (home, or in class run by the teacher).
--
-- Nothing is inserted or updated from the browser. speak_finish (the child's or the family's login) and
-- speak_class_finish (a teacher of the class) do the arithmetic here, the same as src/lib/speakGames/ladder.ts
-- (speak-games-db.test.mjs runs both and compares): skill moves like a chess rating, a right answer moves a task
-- up a box (1, 2, 4, 8, 16 days), a miss sends it back to box 0.
--
-- Class points: a game pays the class board through point_transactions ('engagement', as the daily check-in
-- does), a few points per right answer, capped per game and per day (speak_limits), so the board cannot be won
-- by playing all night and what happens in the lesson still counts most. Coins are only for the games.
-- A child is compared with their own past here; these tables hold no ranking.

CREATE TABLE IF NOT EXISTS public.speak_players (
  student_id  uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id    uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  skill       numeric(4,1) NOT NULL DEFAULT 35 CHECK (skill >= 0 AND skill <= 100),
  coins       integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  streak      integer NOT NULL DEFAULT 0 CHECK (streak >= 0),
  best_streak integer NOT NULL DEFAULT 0 CHECK (best_streak >= 0),
  last_day    date,
  best        jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, class_id)
);

CREATE TABLE IF NOT EXISTS public.speak_mastery (
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id   uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  item_id    text NOT NULL CHECK (length(item_id) BETWEEN 3 AND 120),
  box        smallint NOT NULL DEFAULT 0 CHECK (box BETWEEN 0 AND 5),
  tries      integer NOT NULL DEFAULT 0 CHECK (tries >= 0),
  rights     integer NOT NULL DEFAULT 0 CHECK (rights >= 0),
  due        timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, class_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.speak_plays (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id   uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  game       text NOT NULL CHECK (game IN ('sprint', 'treasure', 'showdown', 'talk')),
  place      text NOT NULL CHECK (place IN ('home', 'class')),
  day        date NOT NULL,
  seconds    integer NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  tasks      integer NOT NULL DEFAULT 0 CHECK (tasks >= 0),
  rights     integer NOT NULL DEFAULT 0 CHECK (rights >= 0),
  stars      integer NOT NULL DEFAULT 0 CHECK (stars >= 0),
  score      integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  coins      integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  points     integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  run_by     uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS speak_plays_child_day ON public.speak_plays (student_id, day);
CREATE INDEX IF NOT EXISTS speak_plays_class_day ON public.speak_plays (class_id, day);

ALTER TABLE public.speak_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.speak_mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.speak_plays   ENABLE ROW LEVEL SECURITY;

-- Read: the child's own login and family, a teacher of that class, an admin. Written only by the functions below.
DROP POLICY IF EXISTS speak_players_read ON public.speak_players;
CREATE POLICY speak_players_read ON public.speak_players FOR SELECT TO authenticated USING (
  public.can_view_student(student_id, auth.uid()) OR public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS speak_mastery_read ON public.speak_mastery;
CREATE POLICY speak_mastery_read ON public.speak_mastery FOR SELECT TO authenticated USING (
  public.can_view_student(student_id, auth.uid()) OR public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS speak_plays_read ON public.speak_plays;
CREATE POLICY speak_plays_read ON public.speak_plays FOR SELECT TO authenticated USING (
  public.can_view_student(student_id, auth.uid()) OR public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'));

REVOKE ALL ON public.speak_players, public.speak_mastery, public.speak_plays FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.speak_players, public.speak_mastery, public.speak_plays TO authenticated;
GRANT ALL ON public.speak_players, public.speak_mastery, public.speak_plays TO service_role;

-- ------------------------------------------------------------------ the school's starting choices, in one place

CREATE OR REPLACE FUNCTION public.speak_limits() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'seconds_a_day', 900,        -- about 15 minutes of games a day at home, then "come back tomorrow"
    'points_per_right', 5,       -- class points for a task said right
    'points_per_play', 40,       -- the most one game pays
    'points_a_day', 100,         -- the most a day of games pays (a lesson's class points are of this order)
    'coins_per_right', 60,       -- the most coins one right answer can bring (a lucky chest)
    'answers_per_play', 80       -- more than any game asks
  )
$$;

-- ------------------------------------------------------------------ the arithmetic (ladder.ts, mirrored)

CREATE OR REPLACE FUNCTION public.speak_next_skill(p_skill numeric, p_level numeric, p_ok boolean)
RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
  SELECT greatest(5, least(98, round(
    p_skill + 6 * ((CASE WHEN p_ok THEN 1 ELSE 0 END) - 1 / (1 + power(10::numeric, (p_level - p_skill) / 25))), 1)))
$$;

-- Days a task rests after reaching box n.
CREATE OR REPLACE FUNCTION public.speak_box_days(p_box integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT (ARRAY[0, 1, 2, 4, 8, 16])[least(5, greatest(0, p_box)) + 1]
$$;

-- Is this child in this class today?
CREATE OR REPLACE FUNCTION public.speak__enrolled(p_student uuid, p_class uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.enrollments en
     WHERE en.student_id = p_student AND en.class_id = p_class
       AND en.start_date <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
       AND (en.end_date IS NULL OR en.end_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date))
$$;

-- One game's answers applied to one child's record. Internal: the two entry points below decide who may call.
-- p_answers: [{ "id": task id, "level": 0-100, "ok": true|false, "stars": 0-3 }] in the order they were given.
CREATE OR REPLACE FUNCTION public.speak__apply(
  p_student uuid, p_class uuid, p_game text, p_place text, p_seconds integer, p_score integer,
  p_coins integer, p_answers jsonb, p_run_by uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  lim jsonb := public.speak_limits();
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  pl public.speak_players;
  a jsonb; v_id text; v_level numeric; v_ok boolean; v_stars integer;
  v_tasks integer := 0; v_rights integer := 0; v_star_sum integer := 0;
  v_skill numeric; v_box integer;
  v_coins integer; v_points integer; v_paid_today integer; v_seconds_today integer;
  v_streak integer; v_best jsonb; v_new_best boolean := false; v_play uuid;
BEGIN
  IF p_game NOT IN ('sprint', 'treasure', 'showdown', 'talk') THEN RAISE EXCEPTION 'Unknown game' USING ERRCODE = '22023'; END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'array' THEN RAISE EXCEPTION 'Answers are a list' USING ERRCODE = '22023'; END IF;
  IF jsonb_array_length(p_answers) > (lim->>'answers_per_play')::int THEN RAISE EXCEPTION 'Too many answers for one game' USING ERRCODE = '22023'; END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('speak:' || p_student::text || p_class::text, 0));
  INSERT INTO public.speak_players (student_id, class_id) VALUES (p_student, p_class) ON CONFLICT DO NOTHING;
  SELECT * INTO pl FROM public.speak_players WHERE student_id = p_student AND class_id = p_class FOR UPDATE;
  v_skill := pl.skill;

  FOR a IN SELECT * FROM jsonb_array_elements(p_answers) LOOP
    v_id := a->>'id';
    IF v_id IS NULL OR length(v_id) NOT BETWEEN 3 AND 120 OR jsonb_typeof(a->'ok') <> 'boolean' THEN CONTINUE; END IF;
    v_level := least(100, greatest(0, coalesce((a->>'level')::numeric, 50)));
    v_ok := (a->>'ok')::boolean;
    v_stars := CASE WHEN v_ok THEN least(3, greatest(1, coalesce((a->>'stars')::int, 1))) ELSE 0 END;
    v_tasks := v_tasks + 1;
    v_star_sum := v_star_sum + v_stars;
    IF v_ok THEN v_rights := v_rights + 1; END IF;
    v_skill := public.speak_next_skill(v_skill, v_level, v_ok);

    SELECT box INTO v_box FROM public.speak_mastery WHERE student_id = p_student AND class_id = p_class AND item_id = v_id;
    v_box := CASE WHEN v_ok THEN least(5, coalesce(v_box, 0) + 1) ELSE 0 END;
    INSERT INTO public.speak_mastery AS m (student_id, class_id, item_id, box, tries, rights, due, updated_at)
    VALUES (p_student, p_class, v_id, v_box, 1, CASE WHEN v_ok THEN 1 ELSE 0 END,
            now() + make_interval(days => public.speak_box_days(v_box)), now())
    ON CONFLICT (student_id, class_id, item_id) DO UPDATE SET
      box = EXCLUDED.box, tries = m.tries + 1, rights = m.rights + EXCLUDED.rights, due = EXCLUDED.due, updated_at = now();
  END LOOP;

  -- Coins: what the game reported, never more than its right answers could have brought.
  v_coins := least(greatest(0, coalesce(p_coins, 0)), v_rights * (lim->>'coins_per_right')::int);

  -- Class points: per right answer, capped per game and per day.
  SELECT coalesce(sum(points), 0), coalesce(sum(seconds) FILTER (WHERE place = 'home'), 0)
    INTO v_paid_today, v_seconds_today
    FROM public.speak_plays WHERE student_id = p_student AND class_id = p_class AND day = v_today;
  v_points := least(v_rights * (lim->>'points_per_right')::int, (lim->>'points_per_play')::int,
                    greatest(0, (lim->>'points_a_day')::int - v_paid_today));

  -- The day streak counts days with at least one task said right.
  v_streak := pl.streak;
  IF v_rights > 0 AND pl.last_day IS DISTINCT FROM v_today THEN
    v_streak := CASE WHEN pl.last_day = v_today - 1 THEN pl.streak + 1 ELSE 1 END;
  END IF;

  v_best := pl.best;
  IF greatest(0, coalesce(p_score, 0)) > coalesce((v_best->>p_game)::int, 0) THEN
    v_best := jsonb_set(v_best, ARRAY[p_game], to_jsonb(greatest(0, p_score)));
    v_new_best := v_tasks > 0;
  END IF;

  UPDATE public.speak_players SET
    skill = v_skill, coins = coins + v_coins, streak = v_streak, best_streak = greatest(best_streak, v_streak),
    last_day = CASE WHEN v_rights > 0 THEN v_today ELSE last_day END, best = v_best, updated_at = now()
  WHERE student_id = p_student AND class_id = p_class;

  INSERT INTO public.speak_plays (student_id, class_id, game, place, day, seconds, tasks, rights, stars, score, coins, points, run_by)
  VALUES (p_student, p_class, p_game, p_place, v_today, least(greatest(0, coalesce(p_seconds, 0)), 3600), v_tasks, v_rights,
          v_star_sum, greatest(0, coalesce(p_score, 0)), v_coins, v_points, p_run_by)
  RETURNING id INTO v_play;

  IF v_points > 0 THEN
    INSERT INTO public.point_transactions (student_id, class_id, points, type, date, month, created_by, notes)
    VALUES (p_student, p_class, v_points, 'engagement', v_today, to_char(v_today, 'YYYY-MM'), coalesce(p_run_by, auth.uid()),
            'Speaking game: ' || p_game || ', ' || v_rights || ' said right');
  END IF;

  RETURN jsonb_build_object(
    'play_id', v_play, 'tasks', v_tasks, 'rights', v_rights, 'stars', v_star_sum,
    'skill', v_skill, 'skill_before', pl.skill, 'coins_earned', v_coins, 'coins', pl.coins + v_coins,
    'points_awarded', v_points, 'points_today', v_paid_today + v_points,
    'streak', v_streak, 'streak_grew', v_streak > pl.streak, 'new_best', v_new_best,
    'seconds_today', v_seconds_today + CASE WHEN p_place = 'home' THEN least(greatest(0, coalesce(p_seconds, 0)), 3600) ELSE 0 END);
END $$;

-- ------------------------------------------------------------------ the child's side

-- Everything the games home needs in one read: the record, today's use against the limits, and every task's box.
CREATE OR REPLACE FUNCTION public.speak_state(p_student uuid, p_class uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  pl public.speak_players; v_staff boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  v_staff := public.is_teacher_of_class(auth.uid(), p_class) OR public.has_role(auth.uid(), 'admin');
  IF p_student IS NULL OR NOT (public.can_view_student(p_student, auth.uid()) OR v_staff) THEN
    RAISE EXCEPTION 'This is not your child' USING ERRCODE = '42501';
  END IF;
  IF NOT public.speak__enrolled(p_student, p_class) THEN
    RAISE EXCEPTION 'This child is not in this class now' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO pl FROM public.speak_players WHERE student_id = p_student AND class_id = p_class;
  RETURN jsonb_build_object(
    'skill', coalesce(pl.skill, 35), 'coins', coalesce(pl.coins, 0),
    -- a streak that missed yesterday is over, whatever the row still says
    'streak', CASE WHEN pl.last_day >= v_today - 1 THEN pl.streak ELSE 0 END,
    'best_streak', coalesce(pl.best_streak, 0), 'played_today', pl.last_day IS NOT DISTINCT FROM v_today AND pl.last_day IS NOT NULL,
    'best', coalesce(pl.best, '{}'::jsonb), 'limits', public.speak_limits(), 'now', now(),
    'seconds_today', (SELECT coalesce(sum(seconds), 0) FROM public.speak_plays WHERE student_id = p_student AND class_id = p_class AND day = v_today AND place = 'home'),
    'points_today', (SELECT coalesce(sum(points), 0) FROM public.speak_plays WHERE student_id = p_student AND class_id = p_class AND day = v_today),
    'plays', (SELECT count(*) FROM public.speak_plays WHERE student_id = p_student AND class_id = p_class),
    'said_right', (SELECT coalesce(sum(rights), 0) FROM public.speak_plays WHERE student_id = p_student AND class_id = p_class),
    'mastery', coalesce((SELECT jsonb_object_agg(m.item_id, jsonb_build_object('box', m.box, 'tries', m.tries, 'right', m.rights, 'due', m.due))
                           FROM public.speak_mastery m WHERE m.student_id = p_student AND m.class_id = p_class), '{}'::jsonb));
END $$;

-- A game played at home, by the child's own login or their family's.
CREATE OR REPLACE FUNCTION public.speak_finish(
  p_student uuid, p_class uuid, p_game text, p_seconds integer, p_score integer, p_coins integer, p_answers jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF p_student IS NULL OR NOT public.can_view_student(p_student, auth.uid()) THEN
    RAISE EXCEPTION 'This is not your child' USING ERRCODE = '42501';
  END IF;
  IF NOT public.speak__enrolled(p_student, p_class) THEN
    RAISE EXCEPTION 'This child is not in this class now' USING ERRCODE = '42501';
  END IF;
  IF p_game = 'showdown' THEN RAISE EXCEPTION 'Team Showdown is played in class' USING ERRCODE = '22023'; END IF;
  RETURN public.speak__apply(p_student, p_class, p_game, 'home', p_seconds, p_score, p_coins, p_answers, NULL);
END $$;

-- Spend coins on a power-up (the game decides what it does); refuses to go below zero.
CREATE OR REPLACE FUNCTION public.speak_spend(p_student uuid, p_class uuid, p_coins integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_left integer;
BEGIN
  IF auth.uid() IS NULL OR p_student IS NULL OR NOT public.can_view_student(p_student, auth.uid()) THEN
    RAISE EXCEPTION 'This is not your child' USING ERRCODE = '42501';
  END IF;
  IF p_coins IS NULL OR p_coins <= 0 OR p_coins > 1000 THEN RAISE EXCEPTION 'Not a price' USING ERRCODE = '22023'; END IF;
  UPDATE public.speak_players SET coins = coins - p_coins, updated_at = now()
   WHERE student_id = p_student AND class_id = p_class AND coins >= p_coins
  RETURNING coins INTO v_left;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not enough coins' USING ERRCODE = 'P0001'; END IF;
  RETURN v_left;
END $$;

-- ------------------------------------------------------------------ the teacher's side

-- A game run in class on the big screen: each child's spoken answers, as the teacher's screen recorded them.
-- p_results: [{ "student_id": uuid, "score": int, "answers": [ ... as speak_finish ] }]. Children who are not in the
-- class today are skipped and named in the reply.
CREATE OR REPLACE FUNCTION public.speak_class_finish(p_class uuid, p_game text, p_seconds integer, p_results jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r jsonb; v_student uuid; v_done jsonb := '[]'::jsonb; v_skipped jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF NOT (public.is_teacher_of_class(auth.uid(), p_class) OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Only a teacher of this class can save a class game' USING ERRCODE = '42501';
  END IF;
  IF p_results IS NULL OR jsonb_typeof(p_results) <> 'array' OR jsonb_array_length(p_results) > 60 THEN
    RAISE EXCEPTION 'Results are a list of children' USING ERRCODE = '22023';
  END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(p_results) LOOP
    BEGIN
      v_student := (r->>'student_id')::uuid;
    EXCEPTION WHEN others THEN
      v_skipped := v_skipped || jsonb_build_array(r->>'student_id'); CONTINUE;
    END;
    IF v_student IS NULL OR NOT public.speak__enrolled(v_student, p_class) THEN
      v_skipped := v_skipped || jsonb_build_array(r->>'student_id'); CONTINUE;
    END IF;
    v_done := v_done || jsonb_build_array(jsonb_build_object('student_id', v_student) ||
      public.speak__apply(v_student, p_class, p_game, 'class', p_seconds, coalesce((r->>'score')::int, 0), 0,
                          coalesce(r->'answers', '[]'::jsonb), auth.uid()));
  END LOOP;
  RETURN jsonb_build_object('saved', v_done, 'skipped', v_skipped);
END $$;

-- The class's week for the teacher and the games home: how much each child has SAID (never a score).
-- A family sees its own child's line and the class total only.
CREATE OR REPLACE FUNCTION public.speak_class_week(p_class uuid, p_student uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_from date := v_today - ((extract(isodow FROM v_today)::int) - 1);
  v_staff boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  v_staff := public.is_teacher_of_class(auth.uid(), p_class) OR public.has_role(auth.uid(), 'admin');
  IF NOT v_staff AND (p_student IS NULL OR NOT public.can_view_student(p_student, auth.uid()) OR NOT public.speak__enrolled(p_student, p_class)) THEN
    RAISE EXCEPTION 'This is not your class' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'from', v_from,
    'class_said_right', (SELECT coalesce(sum(rights), 0) FROM public.speak_plays WHERE class_id = p_class AND day >= v_from),
    'class_players', (SELECT count(DISTINCT student_id) FROM public.speak_plays WHERE class_id = p_class AND day >= v_from),
    'children', CASE WHEN v_staff THEN coalesce((
        SELECT jsonb_agg(jsonb_build_object('student_id', x.student_id, 'said_right', x.rights, 'plays', x.plays, 'days', x.days, 'seconds', x.seconds) ORDER BY x.rights DESC)
          FROM (SELECT student_id, sum(rights) AS rights, count(*) AS plays, count(DISTINCT day) AS days, sum(seconds) AS seconds
                  FROM public.speak_plays WHERE class_id = p_class AND day >= v_from GROUP BY student_id) x), '[]'::jsonb)
      ELSE coalesce((
        SELECT jsonb_agg(jsonb_build_object('student_id', x.student_id, 'said_right', x.rights, 'plays', x.plays, 'days', x.days, 'seconds', x.seconds))
          FROM (SELECT student_id, sum(rights) AS rights, count(*) AS plays, count(DISTINCT day) AS days, sum(seconds) AS seconds
                  FROM public.speak_plays WHERE class_id = p_class AND day >= v_from AND student_id = p_student GROUP BY student_id) x), '[]'::jsonb)
      END);
END $$;

DO $g$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.speak_state(uuid, uuid)', 'public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb)',
      'public.speak_spend(uuid, uuid, integer)', 'public.speak_class_finish(uuid, text, integer, jsonb)',
      'public.speak_class_week(uuid, uuid)', 'public.speak_limits()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
  -- Internal: the functions above run them as their owner.
  FOREACH f IN ARRAY ARRAY['public.speak__apply(uuid, uuid, text, text, integer, integer, integer, jsonb, uuid)',
      'public.speak__enrolled(uuid, uuid)', 'public.speak_next_skill(numeric, numeric, boolean)', 'public.speak_box_days(integer)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END
$g$;
