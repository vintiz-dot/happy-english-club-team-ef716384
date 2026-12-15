-- Fix: allow submit_lesson_review() to save auto-graded review quiz results for students and families
-- without tripping homework_submissions_grade_guard (20261116095000).
--
-- Why: homework_submissions_grade_guard checks auth.uid() to stop students/families from writing
-- grade / graded_at / status='graded' directly via PostgREST. Inside SECURITY DEFINER submit_lesson_review(),
-- auth.uid() is still the student's or parent's login, so every review quiz submission by a child or family
-- raised 42501 ("Only the class's teacher can grade homework").
--
-- Fix: submit_lesson_review sets a transaction-local GUC (hec.review_quiz_grading = '1') around its own
-- INSERT/UPDATE on homework_submissions and clears it immediately afterwards; homework_submissions_grade_guard
-- allows that trusted write only when the homework is a lesson_review_quizzes row and teacher_feedback is NULL.
-- Direct API writes by students/families remain blocked with 42501.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.homework_submissions_grade_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_class uuid;
BEGIN
  IF v_uid IS NULL OR coalesce(public.has_role(v_uid, 'admin'::public.app_role), false) THEN
    RETURN NEW;
  END IF;

  -- Trusted server-side auto-grading inside submit_lesson_review() only.
  IF current_setting('hec.review_quiz_grading', true) = '1'
     AND NEW.teacher_feedback IS NULL
     AND EXISTS (SELECT 1 FROM public.lesson_review_quizzes q WHERE q.homework_id = NEW.homework_id)
     AND (TG_OP = 'INSERT' OR (NEW.homework_id = OLD.homework_id AND NEW.student_id = OLD.student_id)) THEN
    RETURN NEW;
  END IF;

  SELECT h.class_id INTO v_class FROM public.homeworks h WHERE h.id = NEW.homework_id;
  IF v_class IS NOT NULL AND coalesce(public.is_teacher_of_class(v_uid, v_class), false) THEN
    -- staff of the class the row is moving TO; on a move, also of the one it leaves
    IF TG_OP = 'INSERT' OR NEW.homework_id = OLD.homework_id THEN RETURN NEW; END IF;
    SELECT h.class_id INTO v_class FROM public.homeworks h WHERE h.id = OLD.homework_id;
    IF v_class IS NOT NULL AND coalesce(public.is_teacher_of_class(v_uid, v_class), false) THEN RETURN NEW; END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.grade IS NOT NULL OR NEW.teacher_feedback IS NOT NULL OR NEW.graded_at IS NOT NULL
       OR NEW.status = 'graded' THEN
      RAISE EXCEPTION 'Only the class''s teacher can grade homework' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.grade IS DISTINCT FROM OLD.grade
     OR NEW.teacher_feedback IS DISTINCT FROM OLD.teacher_feedback
     OR NEW.graded_at IS DISTINCT FROM OLD.graded_at
     OR NEW.homework_id IS DISTINCT FROM OLD.homework_id
     OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR ((NEW.status = 'graded') IS DISTINCT FROM (OLD.status = 'graded')) THEN
    RAISE EXCEPTION 'Only the class''s teacher can grade homework' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$fn$;
REVOKE EXECUTE ON FUNCTION public.homework_submissions_grade_guard() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_lesson_review(p_homework uuid, p_student uuid, p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  a record; sub public.homework_submissions; st jsonb; v_res jsonb; v_total int; v_score int; v_prev int;
  v_pts int; v_attempts int := 1; v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_improved boolean := true; v_best_score int; v_best_pts int; v_grade text;
BEGIN
  SELECT * INTO a FROM public.lesson_quiz_for(p_homework, p_student);
  IF a.quiz IS NULL OR (a.quiz).homework_id IS NULL THEN
    RAISE EXCEPTION 'This homework is not a review quiz' USING ERRCODE = '22023';
  END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' THEN
    RAISE EXCEPTION 'Answers are a JSON object of question id to answer' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_homework::text || p_student::text, 0));

  v_total := jsonb_array_length((a.quiz).questions);
  v_res := public.lesson_quiz_mark((a.quiz).questions, p_answers);
  SELECT count(*) FILTER (WHERE (r->>'correct')::boolean) INTO v_score FROM jsonb_array_elements(v_res) r;
  v_pts := round((a.quiz).points::numeric * v_score / v_total)::int;
  v_grade := v_score || '/' || v_total;

  SELECT * INTO sub FROM public.homework_submissions WHERE homework_id = p_homework AND student_id = p_student FOR UPDATE;
  IF FOUND THEN
    IF (a.hw).due_date IS NOT NULL AND (a.hw).due_date < v_today THEN
      RAISE EXCEPTION 'This quiz has closed; the first result stands' USING ERRCODE = 'P0001';
    END IF;
    st := CASE WHEN sub.submission_text ~ '^\s*\{' THEN sub.submission_text::jsonb ELSE '{}'::jsonb END;
    v_attempts := coalesce((st->>'attempts')::int, 1) + 1;
    SELECT count(*) FILTER (WHERE (r->>'correct')::boolean) INTO v_prev
      FROM jsonb_array_elements(public.lesson_quiz_mark((a.quiz).questions, coalesce(st->'answers', '{}'::jsonb))) r;
    v_improved := v_score > v_prev;
  END IF;

  IF v_improved THEN
    v_best_score := v_score; v_best_pts := v_pts;
    PERFORM set_config('hec.review_quiz_grading', '1', true);
    BEGIN
      IF sub.id IS NULL THEN
        INSERT INTO public.homework_submissions (homework_id, student_id, submission_text, grade, teacher_feedback, status, submitted_at, graded_at)
        VALUES (p_homework, p_student, jsonb_build_object('answers', p_answers, 'attempts', 1, 'points', v_pts)::text,
                v_grade, NULL, 'graded', now(), now());
      ELSE
        UPDATE public.homework_submissions SET
          submission_text = jsonb_build_object('answers', p_answers, 'attempts', v_attempts, 'points', v_pts)::text,
          grade = v_grade, teacher_feedback = NULL, status = 'graded', submitted_at = now(), graded_at = now()
        WHERE id = sub.id;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      PERFORM set_config('hec.review_quiz_grading', '', true);
      RAISE;
    END;
    PERFORM set_config('hec.review_quiz_grading', '', true);
    IF v_pts > 0 THEN PERFORM public.award_homework_points(p_student, p_homework, v_pts, v_grade); END IF;
  ELSE
    -- Not better: the earlier answers, grade and points stand; only the attempt is counted.
    v_best_score := v_prev; v_best_pts := coalesce((st->>'points')::int, 0);
    UPDATE public.homework_submissions SET
      submission_text = jsonb_set(st, '{attempts}', to_jsonb(v_attempts))::text
    WHERE id = sub.id;
  END IF;

  RETURN jsonb_build_object(
    'homework_id', p_homework, 'score', v_score, 'total', v_total, 'points_awarded', v_best_pts,
    'best_score', v_best_score, 'improved', v_improved, 'attempts', v_attempts, 'results', v_res,
    'can_retake', ((a.hw).due_date IS NULL OR (a.hw).due_date >= v_today) AND v_best_score < v_total);
END $$;

REVOKE ALL ON FUNCTION public.submit_lesson_review(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_lesson_review(uuid, uuid, jsonb) TO authenticated, service_role;

COMMIT;
