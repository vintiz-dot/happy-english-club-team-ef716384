-- What the teacher saw each child do in a lesson, one tap each (each child's part of the lesson report).
-- Staff only: families read the sentence the tap writes, in the approved report, never this table.
DO $pre$
BEGIN
  IF to_regprocedure('public.lesson_report_staff_can(uuid)') IS NULL OR to_regclass('public.enrollments') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs the lesson reports (20261121130000) and enrollments';
  END IF;
END
$pre$;

CREATE TABLE IF NOT EXISTS public.lesson_child_taps (
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
  chip text NOT NULL CHECK (chip IN ('full_sentences', 'answered_alone', 'asked_question', 'read_aloud', 'wrote_alone',
    'used_new_words', 'helped_classmate', 'kept_trying', 'goal_met', 'next_speaking', 'next_reading', 'next_writing', 'next_words')),
  target text NOT NULL DEFAULT '' CHECK (length(target) <= 60),
  tapped_by uuid,
  tapped_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, student_id, position),
  UNIQUE (session_id, student_id, chip)
);
CREATE INDEX IF NOT EXISTS lesson_child_taps_student ON public.lesson_child_taps(student_id);

ALTER TABLE public.lesson_child_taps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lesson_child_taps FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lesson_child_taps TO authenticated;
GRANT ALL ON public.lesson_child_taps TO service_role;
DROP POLICY IF EXISTS "Lesson staff read taps" ON public.lesson_child_taps;
CREATE POLICY "Lesson staff read taps" ON public.lesson_child_taps FOR SELECT TO authenticated
  USING (public.lesson_report_staff_can(session_id));

-- One child's taps for one lesson, replaced whole. An empty list clears them.
CREATE OR REPLACE FUNCTION public.set_lesson_child_taps(p_session uuid, p_student uuid, p_taps jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_out jsonb;
BEGIN
  IF NOT public.lesson_report_staff_can(p_session) THEN
    RAISE EXCEPTION 'Only this lesson''s staff can do this' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.sessions s JOIN public.enrollments e ON e.class_id = s.class_id
                 WHERE s.id = p_session AND e.student_id = p_student AND e.start_date <= s.date
                   AND (e.end_date IS NULL OR e.end_date >= s.date)) THEN
    RAISE EXCEPTION 'This child was not in the class on that day' USING ERRCODE = '22023';
  END IF;
  IF p_taps IS NULL OR jsonb_typeof(p_taps) <> 'array' OR jsonb_array_length(p_taps) > 3 THEN
    RAISE EXCEPTION 'Send a list of at most 3 taps' USING ERRCODE = '22023';
  END IF;
  -- Two devices tapping the same child: one after the other, and the last one stands whole.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_session::text || p_student::text, 0));
  DELETE FROM public.lesson_child_taps WHERE session_id = p_session AND student_id = p_student;
  INSERT INTO public.lesson_child_taps (session_id, student_id, position, chip, target, tapped_by)
  SELECT p_session, p_student, t.n, t.v->>'chip', btrim(coalesce(t.v->>'target', '')), auth.uid()
  FROM jsonb_array_elements(p_taps) WITH ORDINALITY AS t(v, n);
  SELECT coalesce(jsonb_agg(jsonb_build_object('chip', chip, 'target', target) ORDER BY position), '[]'::jsonb) INTO v_out
  FROM public.lesson_child_taps WHERE session_id = p_session AND student_id = p_student;
  RETURN v_out;
END
$$;
REVOKE ALL ON FUNCTION public.set_lesson_child_taps(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_lesson_child_taps(uuid, uuid, jsonb) TO authenticated, service_role;
