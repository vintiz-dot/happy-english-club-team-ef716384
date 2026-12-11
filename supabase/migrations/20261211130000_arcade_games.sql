-- The games arcade (owner, 11 Dec 2026).
--
-- The owner's rules this file carries:
--   "the teacher uploads a spreadsheet containing the questions"           -> arcade_sets
--   "the games must have correct answers ... and explanation to answers"   -> kept inside each set's questions
--   "all games must be accessible by the teacher and only the teacher can assign a game" -> arcade_assignments,
--     arcade_assigned() for the child's page, and speak_finish refusing a home game nobody assigned
--   a game on the class screen is kept for the class                        -> arcade_plays
--
--   arcade_sets         a teacher's named set of questions. The questions hold the ANSWERS, so no child or family
--                       login can read this table at all: the class meets the questions on the teacher's screen.
--   arcade_assignments  "this class plays this game": the game, where (the class screen or at home), the set and the
--                       choices for it, an optional date it is due. One open assignment per class, game and place;
--                       ending it keeps the row.
--   arcade_plays        one row per game finished on the class screen: crews and gems, never a ranking of children.
--
-- Written straight from the teacher's page under row-level rules (a teacher of THAT class, or an admin; never a
-- role alone). The one function a child's login may call, arcade_assigned, hands back only the names of the games
-- set for the child's classes: no questions, no answers.

CREATE TABLE IF NOT EXISTS public.arcade_sets (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  questions   jsonb NOT NULL CHECK (jsonb_typeof(questions) = 'array' AND jsonb_array_length(questions) BETWEEN 1 AND 300
                                    AND length(questions::text) <= 600000),
  created_by  uuid NOT NULL DEFAULT auth.uid(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);
CREATE INDEX IF NOT EXISTS arcade_sets_owner ON public.arcade_sets (created_by, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.arcade_assignments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id   uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  -- a game's id as the app's list names it (src/components/arcade/modes, and HOME_GAMES in src/lib/arcade/types.ts): a new mode needs no new migration
  game       text NOT NULL CHECK (game ~ '^[a-z][a-z0-9_]{1,30}$'),
  place      text NOT NULL CHECK (place IN ('class', 'home')),
  set_id     uuid REFERENCES public.arcade_sets(id) ON DELETE SET NULL,
  -- one step easier, as the class's level says, one step harder
  shift      smallint NOT NULL DEFAULT 0 CHECK (shift BETWEEN -1 AND 1),
  -- as each question says, everything aloud, or no speaking at all
  answers    text NOT NULL DEFAULT 'question' CHECK (answers IN ('question', 'say', 'quiet')),
  clock      text NOT NULL DEFAULT 'auto' CHECK (clock IN ('auto', 'off', 'relaxed', 'fast')),
  due_on     date,
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at   timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS arcade_assignments_one_open ON public.arcade_assignments (class_id, game, place) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS arcade_assignments_class ON public.arcade_assignments (class_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.arcade_plays (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id  uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  game      text NOT NULL CHECK (game ~ '^[a-z][a-z0-9_]{1,30}$'),
  set_id    uuid REFERENCES public.arcade_sets(id) ON DELETE SET NULL,
  set_title text NOT NULL DEFAULT '' CHECK (length(set_title) <= 120),
  seconds   integer NOT NULL DEFAULT 0 CHECK (seconds BETWEEN 0 AND 14400),
  summary   jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(summary) = 'object' AND length(summary::text) <= 60000),
  run_by    uuid NOT NULL DEFAULT auth.uid(),
  played_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS arcade_plays_class ON public.arcade_plays (class_id, played_at DESC);

ALTER TABLE public.arcade_sets        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arcade_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.arcade_plays       ENABLE ROW LEVEL SECURITY;

-- Question sets: the teacher who made it, an admin, and a teacher of a class it was set for. To make one you must
-- be staff AND it is yours; holding the teacher role alone opens nobody else's set.
DROP POLICY IF EXISTS arcade_sets_read ON public.arcade_sets;
CREATE POLICY arcade_sets_read ON public.arcade_sets FOR SELECT TO authenticated USING (
  created_by = auth.uid() OR public.has_role(auth.uid(), 'admin')
  OR EXISTS (SELECT 1 FROM public.arcade_assignments a WHERE a.set_id = arcade_sets.id AND public.is_teacher_of_class(auth.uid(), a.class_id)));
DROP POLICY IF EXISTS arcade_sets_insert ON public.arcade_sets;
CREATE POLICY arcade_sets_insert ON public.arcade_sets FOR INSERT TO authenticated WITH CHECK (
  created_by = auth.uid() AND (public.has_role(auth.uid(), 'teacher') OR public.has_role(auth.uid(), 'admin')));
DROP POLICY IF EXISTS arcade_sets_update ON public.arcade_sets;
CREATE POLICY arcade_sets_update ON public.arcade_sets FOR UPDATE TO authenticated
  USING ((created_by = auth.uid() AND public.has_role(auth.uid(), 'teacher')) OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK ((created_by = auth.uid() AND public.has_role(auth.uid(), 'teacher')) OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS arcade_sets_delete ON public.arcade_sets;
CREATE POLICY arcade_sets_delete ON public.arcade_sets FOR DELETE TO authenticated
  USING ((created_by = auth.uid() AND public.has_role(auth.uid(), 'teacher')) OR public.has_role(auth.uid(), 'admin'));

-- Assignments and class plays: a teacher of that class, or an admin.
DROP POLICY IF EXISTS arcade_assignments_staff ON public.arcade_assignments;
CREATE POLICY arcade_assignments_staff ON public.arcade_assignments FOR ALL TO authenticated
  USING (public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK ((public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin')) AND created_by = auth.uid());
DROP POLICY IF EXISTS arcade_plays_read ON public.arcade_plays;
CREATE POLICY arcade_plays_read ON public.arcade_plays FOR SELECT TO authenticated
  USING (public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS arcade_plays_insert ON public.arcade_plays;
CREATE POLICY arcade_plays_insert ON public.arcade_plays FOR INSERT TO authenticated
  WITH CHECK ((public.is_teacher_of_class(auth.uid(), class_id) OR public.has_role(auth.uid(), 'admin')) AND run_by = auth.uid());

REVOKE ALL ON public.arcade_sets, public.arcade_assignments, public.arcade_plays FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.arcade_sets, public.arcade_assignments, public.arcade_plays TO authenticated;
GRANT ALL ON public.arcade_sets, public.arcade_assignments, public.arcade_plays TO service_role;

-- A set's "last changed" is the database's clock, not the browser's.
CREATE OR REPLACE FUNCTION public.arcade__touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  NEW.created_by := OLD.created_by;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS arcade_sets_touch ON public.arcade_sets;
CREATE TRIGGER arcade_sets_touch BEFORE UPDATE ON public.arcade_sets FOR EACH ROW EXECUTE FUNCTION public.arcade__touch();

-- Is this game set for this class in this place right now? (Used by the functions below; not callable from a browser.)
CREATE OR REPLACE FUNCTION public.arcade__assigned(p_class uuid, p_game text, p_place text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.arcade_assignments a
                  WHERE a.class_id = p_class AND a.game = p_game AND a.place = p_place AND a.ended_at IS NULL);
$$;

-- The child's page: the games set for the classes this child is in today. Names only: no questions, no answers.
-- The child's own login, their family's, a teacher of one of those classes, or an admin.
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
    SELECT jsonb_agg(jsonb_build_object('class_id', a.class_id, 'game', a.game, 'place', a.place, 'due_on', a.due_on) ORDER BY a.created_at)
      FROM public.arcade_assignments a
     WHERE a.ended_at IS NULL AND public.speak__enrolled(p_student, a.class_id)), '[]'::jsonb);
END $$;

-- A game played at home is saved only when a teacher set that game for the class (owner, 11 Dec 2026: "only the
-- teacher can assign a game"). This is speak_finish from 20261211100000 with that one check added; everything it
-- then does (speak__apply) is unchanged.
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
  IF p_game IN ('sprint', 'treasure', 'grammar', 'talk') AND NOT public.arcade__assigned(p_class, p_game, 'home') THEN
    RAISE EXCEPTION 'Your teacher has not set this game for your class' USING ERRCODE = '42501';
  END IF;
  RETURN public.speak__apply(p_student, p_class, p_game, 'home', p_seconds, p_score, p_coins, p_answers, NULL);
END $$;

REVOKE ALL ON FUNCTION public.arcade__touch(), public.arcade__assigned(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade__assigned(uuid, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.arcade_assigned(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.arcade_assigned(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speak_finish(uuid, uuid, text, integer, integer, integer, jsonb) TO authenticated, service_role;
