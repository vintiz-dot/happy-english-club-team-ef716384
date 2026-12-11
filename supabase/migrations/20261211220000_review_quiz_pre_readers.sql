-- The review quiz for children who cannot read or write yet (owner's research review, 11 Dec 2026: "a pre-reader
-- floor"; quiz levels 0 and 1, the classes Stars, Stars 2 and Mars, listen, point, match and trace, with no written
-- recall). supabase/functions/_lib/quiz-level.ts decides which classes get it; docs/LESSON_REPORTS.md, "The review quiz".
--
-- Five new question kinds beside the seven of 20261209160000:
--   listen  the word is said aloud (`heard`); the child chooses its picture, or, with show = 'word', the written word
--   match   three pictures and their three words; the child puts each word with its picture
--   trace   one word to trace over
--   copy    one word to copy under its model (copied, never from memory)
--   say     a question the adult asks; the child answers aloud and the adult hears it
--
-- Marking stays in the database:
--   * listen marks as a choice does, copy as a gap does (lesson_quiz_norm), match as an order does (the words in
--     the pictures' order, joined by one space);
--   * trace and say have nothing a database can read: they count once the child has done them (any answer sent).
--     They are practice, and the adult beside the child is the judge.
-- The child's side (lesson_quiz_public) gains what these kinds need to be shown: listen's `heard` and `show`, the
-- pictures' order for a match (`pictures`: a picture is its word, so the device cannot hide it), the word to trace
-- or copy (`word`: it is printed in front of the child anyway) and say's `picture`. A match's words come back
-- shuffled, never already in order, exactly as an order's pieces do. Nothing else changes: the seven older kinds
-- mark and show exactly as before.

DO $pre$
BEGIN
  IF to_regprocedure('public.lesson_quiz_norm_sentence(text)') IS NULL
     OR to_regprocedure('public.lesson_quiz_mark(jsonb, jsonb)') IS NULL
     OR to_regprocedure('public.lesson_quiz_public(jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261209160000_review_quiz_grammar_writing.sql';
  END IF;
END
$pre$;

-- ------------------------------------------------------------------ marking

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
    ELSIF kind IN ('trace', 'say') THEN
      -- Done is right: a traced word or a spoken answer is judged by the adult beside the child, not here.
      ok := btrim(coalesce(mine, '')) <> '';
    ELSE
      -- choice, gap, order, and the pre-readers' listen (a choice), copy (a gap) and match (an order).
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

-- ------------------------------------------------------------------ the child's side

CREATE OR REPLACE FUNCTION public.lesson_quiz_public(p_questions jsonb)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', q->>'id', 'kind', q->>'kind', 'prompt', q->>'prompt', 'prompt_vi', q->>'prompt_vi',
    'options', CASE
      WHEN q->>'kind' IN ('order', 'match') AND jsonb_typeof(q->'options') = 'array' THEN
        (SELECT CASE WHEN count(*) > 1 AND string_agg(p, ' ' ORDER BY md5((q->>'id') || p || i::text)) = (q->>'answer')
                     THEN jsonb_agg(p ORDER BY md5((q->>'id') || p || i::text) DESC)
                     ELSE jsonb_agg(p ORDER BY md5((q->>'id') || p || i::text)) END
         FROM jsonb_array_elements_text(q->'options') WITH ORDINALITY AS o(p, i))
      WHEN q->>'kind' IN ('choice', 'order', 'listen', 'match') AND jsonb_typeof(q->'options') = 'array' THEN q->'options'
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
    || CASE WHEN q->>'kind' = 'listen' THEN jsonb_build_object(
            'heard', coalesce(nullif(btrim(q->>'heard'), ''), q->>'answer'),
            'show', CASE WHEN q->>'show' = 'word' THEN 'word' ELSE 'picture' END)
            ELSE '{}'::jsonb END
    || CASE WHEN q->>'kind' = 'match' AND jsonb_typeof(q->'options') = 'array'
            THEN jsonb_build_object('pictures', q->'options') ELSE '{}'::jsonb END
    || CASE WHEN q->>'kind' IN ('trace', 'copy') THEN jsonb_build_object('word', q->>'answer') ELSE '{}'::jsonb END
    || CASE WHEN q->>'kind' = 'say' AND coalesce(q->>'picture', '') <> ''
            THEN jsonb_build_object('picture', q->>'picture') ELSE '{}'::jsonb END
    ORDER BY n), '[]'::jsonb)
  FROM jsonb_array_elements(p_questions) WITH ORDINALITY AS t(q, n)
$$;

DO $g$
DECLARE f text;
BEGIN
  -- Internal, as before: get_lesson_review_quiz / submit_lesson_review run them as their owner.
  FOREACH f IN ARRAY ARRAY['public.lesson_quiz_mark(jsonb, jsonb)', 'public.lesson_quiz_public(jsonb)'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END
$g$;
