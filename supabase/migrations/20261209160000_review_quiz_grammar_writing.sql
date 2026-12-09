-- Review quizzes that grill grammar and writing (owner, 9 Dec 2026: "the questions should grill grammar
-- and writing. right now the questions are too basic").
--
-- Four new question kinds beside choice / gap / order (docs/LESSON_REPORTS.md, "The review quiz"):
--   fix        the child rewrites a sentence that has one mistake (the class's own mistakes)
--   transform  the child rewrites a sentence in another form, starting with the words given (`start`)
--   combine    the child joins two sentences with the word given
--   write      a short guided paragraph: sentence starters (`frames`), at least `min_words` words and
--              `min_sentences` sentences, and every check in `checks` ({label, label_vi, any: [words]})
--
-- Marking stays in the database (nothing in the browser decides a score):
--   * fix / transform / combine use the SENTENCE rule, lesson_quiz_norm_sentence: case, punctuation,
--     curly apostrophes, extra spaces and common contractions (don't = do not, I'm = I am, it's = it is ...)
--     do not matter. The answer or anything in `accept` counts.
--   * write counts as right when it is long enough, has enough sentences and passes every check; the
--     result names each check with ok true/false, so the child sees exactly what to add.
--   * choice / gap / order mark exactly as before (lesson_quiz_norm).
-- The child's side (lesson_quiz_public) gains the parts a child needs: start, frames, min_words,
-- min_sentences and the checks' labels. Answers, accepted versions, explanations and the words a
-- check looks for stay out until the child has submitted, as before.

DO $pre$
BEGIN
  IF to_regprocedure('public.lesson_quiz_mark(jsonb, jsonb)') IS NULL
     OR to_regprocedure('public.lesson_quiz_public(jsonb)') IS NULL
     OR to_regprocedure('public.lesson_quiz_norm(text)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261121132000_lesson_report_quiz.sql';
  END IF;
END
$pre$;

-- ------------------------------------------------------------------ the sentence rule

CREATE OR REPLACE FUNCTION public.lesson_quiz_norm_sentence(p_text text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE x text := lower(coalesce(p_text, ''));
BEGIN
  x := translate(x, E'’‘ʼ`´', '''''''''''');
  x := regexp_replace(x, E'[.,!?;:"“”()\\[\\]{}…/\\\\-]+', ' ', 'g');
  x := regexp_replace(x, '\s+', ' ', 'g');
  x := ' ' || btrim(x) || ' ';
  -- Contractions, longest first. 's is expanded only after a pronoun (Tom's stays Tom's).
  x := regexp_replace(x, ' won''t ', ' will not ', 'g');
  x := regexp_replace(x, ' can''t ', ' can not ', 'g');
  x := regexp_replace(x, ' cannot ', ' can not ', 'g');
  x := regexp_replace(x, ' shan''t ', ' shall not ', 'g');
  x := regexp_replace(x, 'n''t ', ' not ', 'g');
  x := regexp_replace(x, ' i''m ', ' i am ', 'g');
  x := regexp_replace(x, '''re ', ' are ', 'g');
  x := regexp_replace(x, '''ve ', ' have ', 'g');
  x := regexp_replace(x, '''ll ', ' will ', 'g');
  x := regexp_replace(x, ' (it|he|she|that|there|what|where|who|here|this)''s ', ' \1 is ', 'g');
  -- A second pass: the patterns above eat the space between two contractions in a row.
  x := regexp_replace(x, ' (it|he|she|that|there|what|where|who|here|this)''s ', ' \1 is ', 'g');
  x := regexp_replace(x, '''', '', 'g');
  RETURN btrim(regexp_replace(x, '\s+', ' ', 'g'));
END $$;

-- The words of a text, by the sentence rule ("" -> none).
CREATE OR REPLACE FUNCTION public.lesson_quiz_word_count(p_text text)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE WHEN public.lesson_quiz_norm_sentence(p_text) = '' THEN 0
    ELSE array_length(string_to_array(public.lesson_quiz_norm_sentence(p_text), ' '), 1) END
$$;

-- Sentences: pieces between . ! ? (or the end) that hold at least two letters.
CREATE OR REPLACE FUNCTION public.lesson_quiz_sentence_count(p_text text)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT count(*)::int FROM regexp_split_to_table(coalesce(p_text, ''), E'[.!?…]+') AS piece
  WHERE piece ~ '[A-Za-z].*[A-Za-z]'
$$;

-- ------------------------------------------------------------------ marking

-- Marks every question. Returns [{id, correct, your_answer, answer, explain, explain_vi}], and for a
-- "write" question also {words, sentences, min_words, min_sentences, checks: [{label, label_vi, ok}]}.
CREATE OR REPLACE FUNCTION public.lesson_quiz_mark(p_questions jsonb, p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
  q jsonb; mine text; kind text; ok boolean; extra jsonb; out jsonb := '[]'::jsonb;
  v_words int; v_sent int; v_min_w int; v_min_s int; v_checks jsonb; v_norm text;
BEGIN
  FOR q IN SELECT e FROM jsonb_array_elements(coalesce(p_questions, '[]'::jsonb)) WITH ORDINALITY AS t(e, n) ORDER BY n LOOP
    mine := public.lesson_quiz_answer_text(p_answers -> (q->>'id'));
    kind := q->>'kind';
    extra := '{}'::jsonb;
    IF kind = 'write' THEN
      v_norm := ' ' || public.lesson_quiz_norm_sentence(mine) || ' ';
      v_words := public.lesson_quiz_word_count(mine);
      v_sent := public.lesson_quiz_sentence_count(mine);
      v_min_w := greatest(coalesce((q->>'min_words')::int, 0), 1);
      v_min_s := greatest(coalesce((q->>'min_sentences')::int, 0), 1);
      SELECT coalesce(jsonb_agg(jsonb_build_object('label', c->>'label', 'label_vi', c->>'label_vi',
               'ok', btrim(v_norm) <> '' AND EXISTS (
                 SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(c->'any') = 'array' THEN c->'any' ELSE '[]'::jsonb END) a
                 WHERE public.lesson_quiz_norm_sentence(a) <> ''
                   AND strpos(v_norm, ' ' || public.lesson_quiz_norm_sentence(a) || ' ') > 0)) ORDER BY i), '[]'::jsonb)
        INTO v_checks
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q->'checks') = 'array' THEN q->'checks' ELSE '[]'::jsonb END)
             WITH ORDINALITY AS k(c, i);
      ok := v_words >= v_min_w AND v_sent >= v_min_s
            AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_checks) c WHERE NOT (c->>'ok')::boolean);
      extra := jsonb_build_object('words', v_words, 'sentences', v_sent, 'min_words', v_min_w,
                                  'min_sentences', v_min_s, 'checks', v_checks);
    ELSIF kind IN ('fix', 'transform', 'combine') THEN
      ok := public.lesson_quiz_norm_sentence(mine) <> '' AND (
              public.lesson_quiz_norm_sentence(mine) = public.lesson_quiz_norm_sentence(q->>'answer')
              OR (jsonb_typeof(q->'accept') = 'array' AND EXISTS (
                    SELECT 1 FROM jsonb_array_elements_text(q->'accept') a
                    WHERE public.lesson_quiz_norm_sentence(a) = public.lesson_quiz_norm_sentence(mine))));
    ELSE
      ok := coalesce(mine, '') <> '' AND (
              public.lesson_quiz_norm(mine) = public.lesson_quiz_norm(q->>'answer')
              OR (kind = 'gap' AND jsonb_typeof(q->'accept') = 'array' AND EXISTS (
                    SELECT 1 FROM jsonb_array_elements_text(q->'accept') a WHERE public.lesson_quiz_norm(a) = public.lesson_quiz_norm(mine))));
    END IF;
    out := out || jsonb_build_array(jsonb_build_object(
      'id', q->>'id', 'correct', coalesce(ok, false), 'your_answer', mine, 'answer', q->>'answer',
      'explain', q->>'explain', 'explain_vi', q->>'explain_vi') || extra);
  END LOOP;
  RETURN out;
END $$;

-- The questions as a child may see them: no answer, no accepted versions, no explanation, and for a
-- check only its label (not the words it looks for). An 'order' question's pieces come back shuffled
-- (the same way every time, never already solved), exactly as in 20261121132000.
CREATE OR REPLACE FUNCTION public.lesson_quiz_public(p_questions jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', q->>'id', 'kind', q->>'kind', 'prompt', q->>'prompt', 'prompt_vi', q->>'prompt_vi',
    'options', CASE
      WHEN q->>'kind' = 'order' AND jsonb_typeof(q->'options') = 'array' THEN
        (SELECT CASE WHEN count(*) > 1 AND string_agg(p, ' ' ORDER BY md5((q->>'id') || p || i::text)) = (q->>'answer')
                     THEN jsonb_agg(p ORDER BY md5((q->>'id') || p || i::text) DESC)
                     ELSE jsonb_agg(p ORDER BY md5((q->>'id') || p || i::text)) END
         FROM jsonb_array_elements_text(q->'options') WITH ORDINALITY AS o(p, i))
      WHEN q->>'kind' IN ('choice', 'order') AND jsonb_typeof(q->'options') = 'array' THEN q->'options'
      ELSE NULL END)
    || CASE WHEN q->>'kind' IN ('fix', 'transform', 'combine') AND coalesce(q->>'start', '') <> ''
            THEN jsonb_build_object('start', q->>'start') ELSE '{}'::jsonb END
    || CASE WHEN q->>'kind' = 'write' THEN jsonb_build_object(
            'frames', CASE WHEN jsonb_typeof(q->'frames') = 'array' THEN q->'frames' ELSE '[]'::jsonb END,
            'min_words', greatest(coalesce((q->>'min_words')::int, 0), 1),
            'min_sentences', greatest(coalesce((q->>'min_sentences')::int, 0), 1),
            'checks', (SELECT coalesce(jsonb_agg(jsonb_build_object('label', c->>'label', 'label_vi', c->>'label_vi') ORDER BY i), '[]'::jsonb)
                       FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q->'checks') = 'array' THEN q->'checks' ELSE '[]'::jsonb END)
                            WITH ORDINALITY AS k(c, i)))
            ELSE '{}'::jsonb END
    ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements(p_questions) WITH ORDINALITY AS t(q, n)
$$;

DO $g$
DECLARE f text;
BEGIN
  -- Internal, as in 20261121132000: get_lesson_review_quiz / submit_lesson_review run them as their owner.
  FOREACH f IN ARRAY ARRAY['public.lesson_quiz_norm_sentence(text)', 'public.lesson_quiz_word_count(text)',
      'public.lesson_quiz_sentence_count(text)', 'public.lesson_quiz_mark(jsonb, jsonb)', 'public.lesson_quiz_public(jsonb)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END
$g$;
