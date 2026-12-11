-- Grammar Coach (owner, 11 Dec 2026: "I need a grammar teacher built as a game also. It has to be very
-- illustrative and highly explanatory"): a fourth speaking game, played one grammar rule at a time from the
-- class's own lesson decks (src/lib/speakGames/coach.ts).
--
-- Its tasks are ordinary spoken tasks, so the record, the boxes, the coins, the streak and the capped class
-- points are the ones every speaking game uses (20261211100000_speak_games.sql). The only thing the database
-- has to learn is the game's name, 'grammar': in the list speak_plays.game allows, and in the one line of
-- speak__apply that refuses an unknown game. speak__apply below is that migration's function word for word
-- with 'grammar' added to that line (speak-coach-db.test.mjs compares the two texts).
--
-- No new table, no new function, no new grant: who may save a game is still decided by speak_finish (home)
-- and speak_class_finish (a teacher of the class).

ALTER TABLE public.speak_plays DROP CONSTRAINT IF EXISTS speak_plays_game_check;
ALTER TABLE public.speak_plays ADD CONSTRAINT speak_plays_game_check
  CHECK (game IN ('sprint', 'treasure', 'showdown', 'talk', 'grammar'));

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
  IF p_game NOT IN ('sprint', 'treasure', 'showdown', 'talk', 'grammar') THEN RAISE EXCEPTION 'Unknown game' USING ERRCODE = '22023'; END IF;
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
