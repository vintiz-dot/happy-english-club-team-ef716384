-- Two points given to one child at the same moment: the month's total could miss one (bug audit B5, 2 Jan 2027).
--
-- recompute_student_points adds up the month's rows and writes the sum. Two saves at once each summed without
-- the other's row (neither was committed yet), and the one that wrote last left a total one award short until
-- the child's next point. Now they take turns. Exactly 20261207020000's function plus that one line.
--
-- No old total is changed here. scripts/pgtest/points-and-register-races.test.mjs runs it. Idempotent.

CREATE OR REPLACE FUNCTION public.recompute_student_points(
  p_student uuid, p_class uuid, p_month text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_homework   integer;
  v_participation integer;
  v_reading    integer;
  v_vocab      integer;
BEGIN
  IF p_student IS NULL OR p_class IS NULL OR p_month IS NULL THEN RETURN; END IF;

  -- One at a time for this child, class and month. The sum below is a new statement, so after the wait it
  -- also reads what the one before it saved.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_student::text || p_class::text || p_month, 0));

  SELECT
    COALESCE(SUM(CASE WHEN type = 'homework' THEN points ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type IN ('participation', 'adjustment', 'correction',
                                    'early_submission', 'engagement') THEN points ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'reading_theory' THEN points ELSE 0 END), 0),
    COALESCE(SUM(CASE WHEN type = 'vocabulary_quiz' THEN points ELSE 0 END), 0)
  INTO v_homework, v_participation, v_reading, v_vocab
  FROM public.point_transactions
  WHERE student_id = p_student
    AND class_id = p_class
    AND to_char(date, 'YYYY-MM') = p_month;

  INSERT INTO public.student_points (
    student_id, class_id, month,
    homework_points, participation_points, reading_theory_points, vocabulary_quiz_points)
  VALUES (p_student, p_class, p_month, v_homework, v_participation, v_reading, v_vocab)
  ON CONFLICT (student_id, class_id, month) DO UPDATE SET
    homework_points        = EXCLUDED.homework_points,
    participation_points   = EXCLUDED.participation_points,
    reading_theory_points  = EXCLUDED.reading_theory_points,
    vocabulary_quiz_points = EXCLUDED.vocabulary_quiz_points,
    updated_at = now();
END $$;

-- As 20261116097000 left it: the triggers call it; no signed-in person does.
REVOKE EXECUTE ON FUNCTION public.recompute_student_points(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recompute_student_points(uuid, uuid, text) TO service_role;
