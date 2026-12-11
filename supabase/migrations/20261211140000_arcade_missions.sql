-- Home Missions (owner, 11 Dec 2026: the arcade's games on the teacher's own question sets, set for home by the
-- teacher with a date; "all games must be accessible by the teacher and only the teacher can assign a game").
--
-- A mission is an arcade_assignments row with place 'home' AND a question set: "this class plays Lane Dash at home
-- on the set 'Unit 3 review' by Friday". This file adds what a child's own login needs to play one, and nothing a
-- child can use to play anything else:
--
--   arcade_mission(child, assignment)         hands the child's page that mission's questions. Refused unless the
--                                             teacher's assignment is open, is for home, has a set, and the child
--                                             is in that class today.
--   arcade_mission_finish(child, assignment…) keeps one finished game: questions asked, right first time, gems.
--   arcade_mission_plays                      those games. The teacher of the class reads them (who has played);
--                                             the child and their family read the child's own.
--   arcade_assigned(child)                    as before, and now each row also carries the assignment's id, its
--                                             set's NAME, and how many times this child has played it. Still no
--                                             questions and no answers.
--
-- WHAT REACHES A CHILD'S DEVICE: the mission's questions WITH their answers and explanations. The game judges on
-- the device (a tap, tiles, typed words, the microphone), as it does on the class screen, so the answers must be
-- there; a child who opens the browser's tools could read them. That is accepted for homework practice: a mission
-- gives no money and no class points, and what the teacher sees is "played / right first time", not a mark.
-- Only that one set is sent, only while it is assigned, and only to a child of that class or their family.
--
-- No money and no class points are written here. The microphone at home is the speech service the older home
-- games already use, and the same daily limit holds for both together (speak_limits().seconds_a_day): the page is
-- told how many seconds are left today and plays without the microphone when there are none.

CREATE TABLE IF NOT EXISTS public.arcade_mission_plays (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.arcade_assignments(id) ON DELETE CASCADE,
  class_id      uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id    uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  game          text NOT NULL CHECK (game ~ '^[a-z][a-z0-9_]{1,30}$'),
  day           date NOT NULL,
  seconds       integer NOT NULL DEFAULT 0 CHECK (seconds BETWEEN 0 AND 3600),
  -- of those, seconds played with the microphone open (what the daily limit counts)
  mic_seconds   integer NOT NULL DEFAULT 0 CHECK (mic_seconds BETWEEN 0 AND 3600),
  asked         integer NOT NULL CHECK (asked BETWEEN 0 AND 60),
  rights        integer NOT NULL CHECK (rights >= 0),
  gems          integer NOT NULL CHECK (gems >= 0),
  saved_by      uuid NOT NULL DEFAULT auth.uid(),
  played_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT arcade_mission_plays_rights_fit CHECK (rights <= asked)
);
CREATE INDEX IF NOT EXISTS arcade_mission_plays_assignment ON public.arcade_mission_plays (assignment_id, student_id);
CREATE INDEX IF NOT EXISTS arcade_mission_plays_child_day ON public.arcade_mission_plays (student_id, day);

ALTER TABLE public.arcade_mission_plays ENABLE ROW LEVEL SECURITY;

-- Read: a teacher of that class, an admin, the child and the child's family. Nobody writes rows directly: a game
-- is kept by arcade_mission_finish only.
DROP POLICY IF EXISTS arcade_mission_plays_read ON public.arcade_mission_plays;
CREATE POLICY arcade_mission_plays_read ON public.arcade_mission_plays FOR SELECT TO authenticated USING (
  public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin') OR public.can_view_student(student_id, auth.uid()));

REVOKE ALL ON public.arcade_mission_plays FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.arcade_mission_plays TO authenticated;
GRANT ALL ON public.arcade_mission_plays TO service_role;

-- The limits of a mission, in one place (the page reads them from arcade_mission).
CREATE OR REPLACE FUNCTION public.arcade_mission_limits() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'plays_a_day', 30,        -- games one child can keep in a day, all missions together: far more than homework needs
    'gems_per_question', 400  -- more than one question can bring in any game (a hard question, its streak, its extras)
  )
$$;

-- May this login play this mission as this child? Returns the assignment, or refuses in plain words.
-- Not callable from a browser: the two functions below are.
CREATE OR REPLACE FUNCTION public.arcade__mission(p_student uuid, p_assignment uuid)
RETURNS public.arcade_assignments LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.arcade_assignments;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF p_student IS NULL OR NOT public.can_view_student(p_student, auth.uid()) THEN
    RAISE EXCEPTION 'This is not your child' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO a FROM public.arcade_assignments WHERE id = p_assignment;
  IF a.id IS NULL OR a.ended_at IS NOT NULL OR a.place <> 'home' OR a.set_id IS NULL THEN
    RAISE EXCEPTION 'Your teacher has not set this game for your class' USING ERRCODE = '42501';
  END IF;
  IF NOT public.speak__enrolled(p_student, a.class_id) THEN
    RAISE EXCEPTION 'This child is not in this class now' USING ERRCODE = '42501';
  END IF;
  RETURN a;
END $$;

-- Seconds of microphone left today for this child at home: the older home games and the missions share one limit.
CREATE OR REPLACE FUNCTION public.arcade__mic_left(p_student uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT greatest(0, (public.speak_limits()->>'seconds_a_day')::int
    - coalesce((SELECT sum(seconds) FROM public.speak_plays
                 WHERE student_id = p_student AND place = 'home' AND day = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date), 0)::int
    - coalesce((SELECT sum(mic_seconds) FROM public.arcade_mission_plays
                 WHERE student_id = p_student AND day = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date), 0)::int);
$$;

-- The child's page asks for a mission's questions when the child presses Play.
CREATE OR REPLACE FUNCTION public.arcade_mission(p_student uuid, p_assignment uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a public.arcade_assignments := public.arcade__mission(p_student, p_assignment);
  s public.arcade_sets;
BEGIN
  SELECT * INTO s FROM public.arcade_sets WHERE id = a.set_id;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Your teacher has not set this game for your class' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'id', a.id, 'class_id', a.class_id, 'game', a.game, 'title', s.title, 'questions', s.questions,
    'shift', a.shift, 'answers', a.answers, 'clock', a.clock, 'due_on', a.due_on,
    'plays', (SELECT count(*) FROM public.arcade_mission_plays p WHERE p.assignment_id = a.id AND p.student_id = p_student),
    -- what the whole class has brought home on this mission: one number for everyone, never a list of children
    'class_gems', (SELECT coalesce(sum(p.gems), 0) FROM public.arcade_mission_plays p WHERE p.assignment_id = a.id),
    'mic_left', public.arcade__mic_left(p_student),
    'limits', public.arcade_mission_limits());
END $$;

-- One finished game of a mission. What the page reports is held to what a game can bring.
CREATE OR REPLACE FUNCTION public.arcade_mission_finish(
  p_student uuid, p_assignment uuid, p_seconds integer, p_mic_seconds integer, p_asked integer, p_right integer, p_gems integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a public.arcade_assignments := public.arcade__mission(p_student, p_assignment);
  lim jsonb := public.arcade_mission_limits();
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_seconds integer := least(greatest(0, coalesce(p_seconds, 0)), 3600);
  v_asked integer := least(greatest(0, coalesce(p_asked, 0)), 60);
  v_right integer; v_gems integer; v_first boolean;
BEGIN
  IF v_asked < 1 THEN RAISE EXCEPTION 'No question was answered in this game' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('arcade-mission:' || p_student::text, 0));
  IF (SELECT count(*) FROM public.arcade_mission_plays WHERE student_id = p_student AND day = v_today) >= (lim->>'plays_a_day')::int THEN
    RAISE EXCEPTION 'That is enough games for today. Come back tomorrow!' USING ERRCODE = '22023';
  END IF;
  v_right := least(greatest(0, coalesce(p_right, 0)), v_asked);
  v_gems := least(greatest(0, coalesce(p_gems, 0)), v_asked * (lim->>'gems_per_question')::int);
  v_first := NOT EXISTS (SELECT 1 FROM public.arcade_mission_plays WHERE assignment_id = a.id AND student_id = p_student);
  INSERT INTO public.arcade_mission_plays (assignment_id, class_id, student_id, game, day, seconds, mic_seconds, asked, rights, gems, saved_by)
  VALUES (a.id, a.class_id, p_student, a.game, v_today, v_seconds, least(greatest(0, coalesce(p_mic_seconds, 0)), v_seconds), v_asked, v_right, v_gems, auth.uid());
  RETURN jsonb_build_object(
    'first', v_first, 'asked', v_asked, 'right', v_right, 'gems', v_gems,
    'plays', (SELECT count(*) FROM public.arcade_mission_plays p WHERE p.assignment_id = a.id AND p.student_id = p_student),
    'class_gems', (SELECT coalesce(sum(p.gems), 0) FROM public.arcade_mission_plays p WHERE p.assignment_id = a.id));
END $$;

-- The child's page: as 20261211130000 wrote it, and each row now also names the assignment, its set, and how many
-- times this child has played it. Names only: no questions, no answers.
CREATE OR REPLACE FUNCTION public.arcade_assigned(p_student uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_admin boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  IF p_student IS NULL THEN RAISE EXCEPTION 'Which child?' USING ERRCODE = '22023'; END IF;
  v_admin := public.has_role(auth.uid(), 'admin');
  IF NOT (v_admin OR public.can_view_student(p_student, auth.uid())
          OR EXISTS (SELECT 1 FROM public.enrollments e WHERE e.student_id = p_student AND public.is_teacher_of_class(auth.uid(), e.class_id))) THEN
    RAISE EXCEPTION 'This is not your child' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object('class_id', a.class_id, 'game', a.game, 'place', a.place, 'due_on', a.due_on,
             'id', a.id, 'title', (SELECT s.title FROM public.arcade_sets s WHERE s.id = a.set_id),
             'done', (SELECT count(*) FROM public.arcade_mission_plays p WHERE p.assignment_id = a.id AND p.student_id = p_student)) ORDER BY a.created_at)
      FROM public.arcade_assignments a
     WHERE a.ended_at IS NULL AND public.speak__enrolled(p_student, a.class_id)), '[]'::jsonb);
END $$;

REVOKE ALL ON FUNCTION public.arcade__mission(uuid, uuid), public.arcade__mic_left(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade__mission(uuid, uuid), public.arcade__mic_left(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.arcade_mission_limits(), public.arcade_mission(uuid, uuid),
  public.arcade_mission_finish(uuid, uuid, integer, integer, integer, integer, integer), public.arcade_assigned(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arcade_mission_limits(), public.arcade_mission(uuid, uuid),
  public.arcade_mission_finish(uuid, uuid, integer, integer, integer, integer, integer), public.arcade_assigned(uuid) TO authenticated, service_role;
