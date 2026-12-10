-- How hard a class's review quiz is (owner, 10 Dec 2026: Venus's paper recall check was "TOOOO EASY", and the
-- owner chose "Build the full fix": quizzes sized to each class, and the next quiz steps up or down from how the
-- last ones went).
--
-- The level itself is worked out in supabase/functions/_lib/quiz-level.ts when a lesson report is drafted: the
-- class's book and ages give a base level, and the class's last three quizzes move it up or down. This file adds
-- the one fact the database did not hold: the teacher's word on a quiz after marking the paper recall check
-- together at the start of the next lesson.
--
--   lesson_quiz_feels       one row per approved report's quiz: feel 1 too easy, 0 about right, -1 too hard
--   lesson_quiz_feel(session)          the quiz that was this lesson's recall check (the class's latest approved
--                                      report with a quiz from an EARLIER lesson) and its feel, if any
--   lesson_quiz_feel_set(session, f)   the teacher's word on it (f in -1, 0, 1; null takes it back)
-- Who: an admin, or the lesson's own staff (is_teacher_of_class). The draft function reads the table as the
-- caller (RLS below: the same people). Children and families never see it.

DO $pre$
BEGIN
  IF to_regclass('public.lesson_reports') IS NULL OR to_regclass('public.lesson_review_quizzes') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261121130000_lesson_reports.sql and 20261121132000_lesson_report_quiz.sql';
  END IF;
END
$pre$;

CREATE TABLE IF NOT EXISTS public.lesson_quiz_feels (
  report_id uuid PRIMARY KEY REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  feel smallint NOT NULL CHECK (feel IN (-1, 0, 1)),
  -- the lesson whose recall check it was (where the teacher said it)
  said_in_session uuid REFERENCES public.sessions(id) ON DELETE SET NULL,
  set_by uuid,
  set_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lesson_quiz_feels_class ON public.lesson_quiz_feels (class_id, set_at DESC);

ALTER TABLE public.lesson_quiz_feels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lesson_quiz_feels FROM anon, authenticated;
GRANT SELECT ON public.lesson_quiz_feels TO authenticated;
GRANT ALL ON public.lesson_quiz_feels TO service_role;

DROP POLICY IF EXISTS lesson_quiz_feels_staff_read ON public.lesson_quiz_feels;
CREATE POLICY lesson_quiz_feels_staff_read ON public.lesson_quiz_feels FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
         OR COALESCE(public.is_teacher_of_class(auth.uid(), class_id), false));

-- The quiz a lesson started with: the class's newest approved report with a review quiz, from a lesson before this one.
CREATE OR REPLACE FUNCTION public.lesson_quiz_feel__quiz_of(p_session uuid)
RETURNS TABLE (report_id uuid, class_id uuid, lesson_date date, questions int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT r.id, r.class_id, ps.date, jsonb_array_length(q.questions)
    FROM public.sessions s
    JOIN public.lesson_reports r ON r.class_id = s.class_id AND r.approved_at IS NOT NULL AND r.review_homework_id IS NOT NULL
    JOIN public.sessions ps ON ps.id = r.session_id AND ps.date < s.date
    JOIN public.lesson_review_quizzes q ON q.homework_id = r.review_homework_id
   WHERE s.id = p_session
   ORDER BY ps.date DESC, ps.start_time DESC NULLS LAST
   LIMIT 1
$f$;
REVOKE ALL ON FUNCTION public.lesson_quiz_feel__quiz_of(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_quiz_feel__quiz_of(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.lesson_quiz_feel(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_class uuid; v record; v_feel smallint; v_at timestamptz;
BEGIN
  SELECT s.class_id INTO v_class FROM public.sessions s WHERE s.id = p_session;
  IF v_class IS NULL THEN RAISE EXCEPTION 'No such lesson' USING ERRCODE = 'P0002'; END IF;
  IF NOT (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
          OR COALESCE(public.is_teacher_of_class(auth.uid(), v_class), false)) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v FROM public.lesson_quiz_feel__quiz_of(p_session);
  IF v.report_id IS NULL THEN RETURN jsonb_build_object('report_id', NULL); END IF;
  SELECT f.feel, f.set_at INTO v_feel, v_at FROM public.lesson_quiz_feels f WHERE f.report_id = v.report_id;
  RETURN jsonb_build_object('report_id', v.report_id, 'lesson_date', v.lesson_date, 'questions', v.questions,
                            'feel', v_feel, 'set_at', v_at);
END $f$;

CREATE OR REPLACE FUNCTION public.lesson_quiz_feel_set(p_session uuid, p_feel smallint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_class uuid; v record;
BEGIN
  SELECT s.class_id INTO v_class FROM public.sessions s WHERE s.id = p_session;
  IF v_class IS NULL THEN RAISE EXCEPTION 'No such lesson' USING ERRCODE = 'P0002'; END IF;
  IF NOT (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false)
          OR COALESCE(public.is_teacher_of_class(auth.uid(), v_class), false)) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin' USING ERRCODE = '42501';
  END IF;
  IF p_feel IS NOT NULL AND p_feel NOT IN (-1, 0, 1) THEN
    RAISE EXCEPTION 'feel is -1 (too hard), 0 (about right) or 1 (too easy)' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v FROM public.lesson_quiz_feel__quiz_of(p_session);
  IF v.report_id IS NULL THEN
    RAISE EXCEPTION 'This lesson did not start with a quiz from an earlier lesson' USING ERRCODE = 'P0001';
  END IF;
  IF p_feel IS NULL THEN
    DELETE FROM public.lesson_quiz_feels WHERE report_id = v.report_id;
  ELSE
    INSERT INTO public.lesson_quiz_feels (report_id, class_id, feel, said_in_session, set_by, set_at)
    VALUES (v.report_id, v.class_id, p_feel, p_session, auth.uid(), now())
    ON CONFLICT (report_id) DO UPDATE SET feel = EXCLUDED.feel, said_in_session = EXCLUDED.said_in_session,
      set_by = EXCLUDED.set_by, set_at = EXCLUDED.set_at;
  END IF;
  RETURN public.lesson_quiz_feel(p_session);
END $f$;

DO $g$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.lesson_quiz_feel(uuid)', 'public.lesson_quiz_feel_set(uuid, smallint)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', f);
  END LOOP;
END
$g$;
