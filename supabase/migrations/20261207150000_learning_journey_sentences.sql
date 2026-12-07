-- Learning journey, step 4 (owner, 7 Dec 2026): English sentences per lesson, for the child's and family's "My journey"
-- and its milestones (first full sentence; 10, 50 and 100 English sentences).
-- Needs 20261207120000_learning_journey_highlights_every_child.sql (and so step 1). Safe to run twice.
--
-- WHAT CHANGES
--  1. speaking_journey_lessons.sentences: how many of the lines the teacher tied to the child were a full English
--     sentence. A full sentence is the highlights' own test (supabase/functions/_lib/lesson-highlights.ts: at least 4
--     words and a verb), on a line written with no Vietnamese letters: speaking_journey__is_sentence(text).
--  2. speaking_journey__refresh counts it (otherwise exactly step 2's), and speaking_journey_for_student returns it.
--  3. Every saved report is counted again.
-- Who said a line is still decided only by speaking_journey__lines; nothing here changes that.

DO $pre$
BEGIN
  IF to_regprocedure('public.speaking_journey__lines(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261207120000_learning_journey_highlights_every_child';
  END IF;
END
$pre$;

ALTER TABLE public.speaking_journey_lessons ADD COLUMN IF NOT EXISTS sentences integer NOT NULL DEFAULT 0;

-- A full English sentence: no Vietnamese letters, at least 4 words, and a verb (the word lists the highlights use).
CREATE OR REPLACE FUNCTION public.speaking_journey__is_sentence(p text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  WITH w AS (
    SELECT btrim(x, '''') AS t
      FROM regexp_split_to_table(lower(COALESCE(p, '')), '[^[:alpha:]'']+') AS x)
  SELECT COALESCE(p, '') !~* '[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]'
     AND (SELECT count(*) FROM w WHERE t <> '') >= 4
     AND EXISTS (
       SELECT 1 FROM w
        WHERE t <> ''
          AND (t = ANY (ARRAY[
                 'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
                 'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'like', 'likes', 'liked', 'love', 'loves',
                 'loved', 'want', 'wants', 'wanted', 'go', 'goes', 'went', 'gone', 'see', 'sees', 'saw', 'seen', 'think', 'thinks',
                 'thought', 'know', 'knows', 'knew', 'get', 'gets', 'got', 'make', 'makes', 'made', 'take', 'takes', 'took', 'eat',
                 'eats', 'ate', 'play', 'plays', 'played', 'live', 'lives', 'lived', 'need', 'needs', 'needed', 'come', 'comes', 'came',
                 'give', 'gives', 'gave', 'find', 'finds', 'found', 'say', 'says', 'said', 'look', 'looks', 'looked', 'help', 'helps',
                 'helped', 'use', 'uses', 'used', 'feel', 'feels', 'felt', 'run', 'runs', 'ran', 'swim', 'swims', 'swam', 'fly',
                 'flies', 'flew', 'read', 'reads', 'write', 'writes', 'wrote', 'drink', 'drinks', 'drank', 'sleep', 'sleeps', 'slept', 'jump',
                 'jumps', 'jumped', 'climb', 'climbs', 'climbed', 'watch', 'watches', 'watched', 'buy', 'buys', 'bought', 'become', 'becomes', 'became',
                 'keep', 'keeps', 'kept', 'hear', 'hears', 'heard', 'means', 'mean', 'meant', 'happen', 'happens', 'happened', 'try', 'tries',
                 'tried', 'grow', 'grows', 'grew'])
               OR t ~ 'n''t$' OR t ~ '''(m|re|ve|ll|d)$'
               OR t ~ '^(it|he|she|that|what|there|here|who|where)''s$'
               OR (t ~ '^[a-z]{4,}ed$' AND NOT t = ANY (ARRAY[
                 'tired', 'excited', 'bored', 'scared', 'interested', 'worried', 'surprised', 'naked', 'wicked', 'crooked', 'sacred', 'hundred', 'wretched', 'beloved',
                 'ragged', 'rugged', 'talented', 'striped', 'spotted', 'colored', 'coloured', 'favoured', 'favored', 'kindred', 'rooted', 'skilled']))));
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__is_sentence(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speaking_journey__is_sentence(text) TO authenticated;

-- ------------------------------------------------------------------ the counts, with sentences

CREATE OR REPLACE FUNCTION public.speaking_journey__refresh(p_report uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rep public.lesson_monitor_reports%ROWTYPE;
  v_n integer;
BEGIN
  SELECT * INTO rep FROM public.lesson_monitor_reports WHERE id = p_report;
  IF NOT FOUND THEN RETURN 0; END IF;
  DELETE FROM public.speaking_journey_lessons WHERE report_id = p_report;

  WITH
  enrol AS (
    SELECT g ->> 'key' AS k
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rep.body #> '{voice,groups}') = 'array'
                                     THEN rep.body #> '{voice,groups}' ELSE '[]'::jsonb END) g
     WHERE jsonb_typeof(g) = 'object' AND g ->> 'enrol' = 'true'),
  known AS (
    SELECT l.text, l.dur, l.how, l.child_line, l.who FROM public.speaking_journey__lines(p_report) l),
  per AS (
    SELECT who AS student_id,
           round(sum(dur), 1) AS confirmed_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'named'), 0), 1) AS named_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'tapped'), 0), 1) AS tapped_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'seat'), 0), 1) AS seat_s,
           count(*)::integer AS turns,
           count(*) FILTER (WHERE btrim(text) LIKE '%?')::integer AS questions,
           count(*) FILTER (WHERE public.speaking_journey__is_sentence(text))::integer AS sentences,
           round(max(dur), 1) AS longest_turn_s,
           count(*) FILTER (WHERE text ~* '[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]')::integer AS other_lang_turns
      FROM known WHERE who IS NOT NULL GROUP BY who),
  toks AS (
    SELECT k.who, btrim(w, '''') AS w
      FROM known k, regexp_split_to_table(lower(k.text), '[^[:alpha:]'']+') AS w
     WHERE k.who IS NOT NULL),
  wc AS (
    SELECT who AS student_id, count(*)::integer AS words, count(DISTINCT w)::integer AS distinct_words
      FROM toks WHERE w <> '' GROUP BY who),
  lesson AS (
    SELECT round(COALESCE(sum(dur) FILTER (WHERE child_line OR who IS NOT NULL), 0), 1) AS child_s,
           round(COALESCE(sum(dur) FILTER (WHERE who IS NOT NULL), 0), 1) AS attributed_s
      FROM known),
  groups AS (
    SELECT count(*)::integer AS n, count(*) FILTER (WHERE answer IS NOT NULL)::integer AS answered
      FROM public.lesson_monitor_voice_groups
     WHERE report_id = p_report AND group_key NOT IN (SELECT k FROM enrol)),
  likely AS (
    SELECT key::uuid AS student_id, round(sum((value)::numeric), 1) AS likely_s
      FROM jsonb_each_text(CASE WHEN jsonb_typeof(rep.body #> '{mics,speaking,children_s}') = 'object'
                                THEN rep.body #> '{mics,speaking,children_s}' ELSE '{}'::jsonb END)
     WHERE key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       AND value ~ '^[0-9]+(\.[0-9]+)?$'
     GROUP BY key),
  present AS (
    SELECT a.student_id FROM public.attendance a
     WHERE rep.session_id IS NOT NULL AND a.session_id = rep.session_id AND a.status IN ('Present', 'Late')),
  everyone AS (
    SELECT student_id FROM per UNION SELECT student_id FROM likely UNION SELECT student_id FROM present)
  INSERT INTO public.speaking_journey_lessons (
    report_id, student_id, class_id, session_id, session_date, attended,
    confirmed_s, named_s, tapped_s, seat_s, turns, words, distinct_words, questions, sentences, longest_turn_s, other_lang_turns,
    likely_s, lesson_duration_s, lesson_child_s, lesson_attributed_s, lesson_groups, lesson_groups_answered)
  SELECT p_report, ev.student_id, rep.class_id, rep.session_id, rep.session_date,
         EXISTS (SELECT 1 FROM present pr WHERE pr.student_id = ev.student_id),
         COALESCE(per.confirmed_s, 0), COALESCE(per.named_s, 0), COALESCE(per.tapped_s, 0), COALESCE(per.seat_s, 0),
         COALESCE(per.turns, 0), COALESCE(wc.words, 0), COALESCE(wc.distinct_words, 0), COALESCE(per.questions, 0), COALESCE(per.sentences, 0),
         COALESCE(per.longest_turn_s, 0), COALESCE(per.other_lang_turns, 0), COALESCE(likely.likely_s, 0),
         CASE WHEN jsonb_typeof(rep.body #> '{lesson,duration_s}') = 'number'
              THEN round((rep.body #>> '{lesson,duration_s}')::numeric, 1) END,
         lesson.child_s, lesson.attributed_s, groups.n, groups.answered
    FROM everyone ev
    JOIN public.students st ON st.id = ev.student_id
    CROSS JOIN lesson CROSS JOIN groups
    LEFT JOIN per ON per.student_id = ev.student_id
    LEFT JOIN wc ON wc.student_id = ev.student_id
    LEFT JOIN likely ON likely.student_id = ev.student_id
   WHERE NOT EXISTS (SELECT 1 FROM public.lesson_monitor_child_consents c
                      WHERE c.student_id = ev.student_id AND c.status = 'withdrawn');
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__refresh(uuid) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ the child's own read, with sentences

DROP FUNCTION IF EXISTS public.speaking_journey_for_student(uuid, date, date);
CREATE FUNCTION public.speaking_journey_for_student(p_student uuid, p_from date, p_to date)
RETURNS TABLE (report_id uuid, class_id uuid, session_id uuid, session_date date, attended boolean,
               confirmed_s numeric, named_s numeric, tapped_s numeric, seat_s numeric, turns integer, words integer,
               distinct_words integer, questions integer, sentences integer, longest_turn_s numeric, other_lang_turns integer,
               lesson_duration_s numeric, lesson_child_s numeric, lesson_attributed_s numeric,
               lesson_groups integer, lesson_groups_answered integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_all boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 4000 THEN
    RAISE EXCEPTION 'Choose a period of at most 4000 days' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_all := COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false)
           OR COALESCE(public.can_view_student(p_student, v_uid), false);
  RETURN QUERY
    SELECT j.report_id, j.class_id, j.session_id, j.session_date, j.attended,
           j.confirmed_s, j.named_s, j.tapped_s, j.seat_s, j.turns, j.words, j.distinct_words, j.questions, j.sentences,
           j.longest_turn_s, j.other_lang_turns, j.lesson_duration_s, j.lesson_child_s, j.lesson_attributed_s,
           j.lesson_groups, j.lesson_groups_answered
      FROM public.speaking_journey_lessons j
     WHERE j.student_id = p_student AND j.session_date BETWEEN p_from AND p_to
       AND (v_all OR public.is_teacher_of_class(v_uid, j.class_id))
     ORDER BY j.session_date, j.report_id;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey_for_student(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speaking_journey_for_student(uuid, date, date) TO authenticated;

-- ------------------------------------------------------------------ count every saved report again

DO $rebuild$
DECLARE v_report uuid;
BEGIN
  FOR v_report IN SELECT id FROM public.lesson_monitor_reports LOOP
    PERFORM public.speaking_journey__refresh(v_report);
  END LOOP;
END
$rebuild$;
