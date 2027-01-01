-- Points for a saved or practised word, decided and written in one step. record-practice and save-word each read what a
-- child had earned and then wrote, so two answers sent together both saw the old total. The figures are theirs,
-- unchanged: 10 for a first save, 20 for a right practice answer, at most 30 a word (both together), at most 200
-- practice points a Hanoi day. Answers the points given (0 when a limit is reached).
CREATE OR REPLACE FUNCTION public.vocab_pay(p_student uuid, p_class uuid, p_user uuid, p_word text, p_kind text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_word integer;
  v_day integer := 0;
  v_pay integer;
BEGIN
  IF p_student IS NULL OR p_class IS NULL OR p_user IS NULL OR COALESCE(btrim(p_word), '') = ''
     OR p_kind IS NULL OR p_kind NOT IN ('save', 'practice') THEN
    RAISE EXCEPTION 'vocab_pay: a child, a class, an account, a word, and save or practice' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  -- One at a time for one child: the second waits here until the first is written, then reads it.
  PERFORM pg_advisory_xact_lock(hashtextextended('vocab_pay:' || p_student::text, 0));
  SELECT COALESCE(sum(points), 0) INTO v_word
    FROM public.point_transactions
   WHERE student_id = p_student AND type = 'vocabulary_quiz'
     AND notes IN ('vocab save: ' || p_word, 'vocab practice: ' || p_word);
  IF p_kind = 'practice' THEN
    SELECT COALESCE(sum(points), 0) INTO v_day
      FROM public.point_transactions
     WHERE student_id = p_student AND type = 'vocabulary_quiz' AND date = v_today AND notes LIKE 'vocab practice:%';
    v_pay := LEAST(20, 30 - v_word, 200 - v_day);
  ELSE
    v_pay := LEAST(10, 30 - v_word);
  END IF;
  IF v_pay <= 0 THEN RETURN 0; END IF;
  INSERT INTO public.point_transactions (student_id, class_id, points, type, date, created_by, notes)
  VALUES (p_student, p_class, v_pay, 'vocabulary_quiz', v_today, p_user, 'vocab ' || p_kind || ': ' || p_word);
  RETURN v_pay;
END
$f$;
REVOKE ALL ON FUNCTION public.vocab_pay(uuid, uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vocab_pay(uuid, uuid, uuid, text, text) TO service_role;
