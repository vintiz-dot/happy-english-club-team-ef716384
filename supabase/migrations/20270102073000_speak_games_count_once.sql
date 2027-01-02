-- A finished speaking game counts once (bug audit, 2 Jan 2027).
--
-- When the answer to "save this game" is lost on the way back (school wifi), the page shows "Save again", and the same
-- game was then counted a second time: points, coins and the day's minutes. Each finished game now carries its own id.
-- A second send of the same id gives the first answer back and writes nothing.
--
-- The id is optional: a page opened before this update sends none and works as before. Everything else in the two
-- functions is unchanged (speak_finish from 20261211130000, speak_class_finish from 20261211100000).

ALTER TABLE public.speak_plays ADD COLUMN IF NOT EXISTS play_key uuid;
ALTER TABLE public.speak_plays ADD COLUMN IF NOT EXISTS reply jsonb;
COMMENT ON COLUMN public.speak_plays.play_key IS 'the page''s own id for this game: the same game sent twice is counted once';
COMMENT ON COLUMN public.speak_plays.reply IS 'what was answered for this game, given again when it is sent again';
CREATE UNIQUE INDEX IF NOT EXISTS speak_plays_once ON public.speak_plays (student_id, class_id, play_key) WHERE play_key IS NOT NULL;

-- One child's finished game, counted once for its id. Only the two functions below call it, after their own checks.
CREATE OR REPLACE FUNCTION public.speak__apply_once(
  p_student uuid, p_class uuid, p_game text, p_place text, p_seconds integer, p_score integer, p_coins integer,
  p_answers jsonb, p_run_by uuid, p_play uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_reply jsonb;
BEGIN
  IF p_play IS NULL THEN
    RETURN public.speak__apply(p_student, p_class, p_game, p_place, p_seconds, p_score, p_coins, p_answers, p_run_by);
  END IF;
  -- two sends at the same moment: the second waits here, then finds the first
  PERFORM pg_advisory_xact_lock(hashtextextended('speak_play:' || p_student || ':' || p_class || ':' || p_play, 0));
  SELECT reply INTO v_reply FROM public.speak_plays WHERE student_id = p_student AND class_id = p_class AND play_key = p_play;
  IF FOUND THEN RETURN v_reply; END IF;
  v_reply := public.speak__apply(p_student, p_class, p_game, p_place, p_seconds, p_score, p_coins, p_answers, p_run_by);
  UPDATE public.speak_plays SET play_key = p_play, reply = v_reply WHERE id = (v_reply->>'play_id')::uuid;
  RETURN v_reply;
END $$;

-- The old forms go, so that a call without the id finds exactly one function.
DROP FUNCTION IF EXISTS public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb);
DROP FUNCTION IF EXISTS public.speak_class_finish(uuid, text, integer, jsonb);

CREATE OR REPLACE FUNCTION public.speak_finish(
  p_student uuid, p_class uuid, p_game text, p_seconds integer, p_score integer, p_coins integer, p_answers jsonb,
  p_play uuid DEFAULT NULL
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
  IF p_game IN ('sprint', 'treasure', 'grammar', 'talk') AND NOT public.arcade__assigned(p_class, p_game, 'home') THEN
    RAISE EXCEPTION 'Your teacher has not set this game for your class' USING ERRCODE = '42501';
  END IF;
  RETURN public.speak__apply_once(p_student, p_class, p_game, 'home', p_seconds, p_score, p_coins, p_answers, NULL, p_play);
END $$;

CREATE OR REPLACE FUNCTION public.speak_class_finish(
  p_class uuid, p_game text, p_seconds integer, p_results jsonb, p_play uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
      public.speak__apply_once(v_student, p_class, p_game, 'class', p_seconds, coalesce((r->>'score')::int, 0), 0,
                               coalesce(r->'answers', '[]'::jsonb), auth.uid(), p_play));
  END LOOP;
  RETURN jsonb_build_object('saved', v_done, 'skipped', v_skipped);
END $$;

REVOKE ALL ON FUNCTION public.speak__apply_once(uuid, uuid, text, text, integer, integer, integer, jsonb, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.speak__apply_once(uuid, uuid, text, text, integer, integer, integer, jsonb, uuid, uuid) TO service_role;
REVOKE ALL ON FUNCTION public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.speak_class_finish(uuid, text, integer, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speak_class_finish(uuid, text, integer, jsonb, uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
