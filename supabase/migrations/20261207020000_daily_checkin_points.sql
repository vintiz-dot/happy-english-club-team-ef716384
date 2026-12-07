-- The daily check-in's +1 point, which has failed since 30 Nov 2026 (KNOWN_ISSUES A45, found 7 Dec 2026).
--
-- 20261130090000 pays the check-in through a trigger on daily_login_rewards that writes a point_transactions
-- row of type 'engagement'. The type rule (point_transactions_type_check, last set by 20261023090000) does not
-- list 'engagement', so the trigger's insert fails, and the check-in fails with it: since 30 Nov no
-- daily_login_rewards row has been saved, no point paid and no streak counted. The child sees nothing; the
-- browser console says "Daily check-in not recorded".
--
--   1. The rule allows 'engagement'.
--   2. The month's points (student_points, written by recompute_student_points) count it with the other points
--      earned outside homework, reading and vocabulary, as early_submission already is. The class board counts
--      every point_transactions row (points_category files 'engagement' under "class"); without this step the
--      board and student_points.total_points, which cash conversion reads, would differ by the check-ins.
--
-- Nothing is paid back: a check-in that failed left no row behind, so there is nothing to pay. Points start
-- with the first check-in after the paste. Who earns one is the trigger's rule and is unchanged: only the
-- child's own login, once a day, in the class of the child's latest enrolment with no end date.
-- Production, read-only on 7 Dec 2026: the rule and recompute_student_points exactly as in 20261023090000,
-- 0 'engagement' rows. scripts/pgtest/daily-checkin-points.test.mjs runs this after the two before it.
-- Paste into the Supabase SQL editor. Idempotent.

-- ---------------------------------------------------------------- 0
-- Refuse before changing anything if a row holds a type this rule would not list.
DO $$
DECLARE v_unknown text;
BEGIN
  SELECT string_agg(DISTINCT type, ', ') INTO v_unknown
    FROM public.point_transactions
   WHERE type NOT IN ('homework', 'participation', 'adjustment', 'correction',
                      'reading_theory', 'vocabulary_quiz', 'early_submission', 'engagement');
  IF v_unknown IS NOT NULL THEN
    RAISE EXCEPTION 'Refusing to install: point_transactions holds types the new rule does not list: %', v_unknown;
  END IF;
END $$;

-- ---------------------------------------------------------------- 1
-- 'engagement' becomes a real type.

ALTER TABLE public.point_transactions
  DROP CONSTRAINT IF EXISTS point_transactions_type_check;
ALTER TABLE public.point_transactions
  ADD CONSTRAINT point_transactions_type_check
  CHECK (type IN ('homework', 'participation', 'adjustment', 'correction',
                  'reading_theory', 'vocabulary_quiz', 'early_submission', 'engagement'));

-- ---------------------------------------------------------------- 2
-- The month's points count it. Exactly 20261023090000's function, with 'engagement' beside 'early_submission'.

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

-- What the paste did: the rule as it now stands.
SELECT pg_get_constraintdef(c.oid) AS point_type_rule
  FROM pg_constraint c
 WHERE c.conname = 'point_transactions_type_check'
   AND c.conrelid = 'public.point_transactions'::regclass;
