-- Learning journey, step 2 (owner, 7 Dec 2026): a highlight draft for every child who was in the lesson.
-- Needs 20261207090000_learning_journey_seats_and_evidence.sql and 20261201180000_lesson_highlights.sql.
-- Safe to run twice.
--
-- WHAT CHANGES
--  1. One place decides who said each line: speaking_journey__lines(report). The journey's counting
--     (speaking_journey__refresh) now reads it, and so do highlights, so the two never disagree.
--  2. A highlight can come from a line the teacher tied to a child (named group, tap or mic seat): source 'line'.
--     Stars, taps and awards still come first; a line only fills in for a present child with no card yet.
--  3. lesson_highlights_child_lines(session): the lesson's staff read each child's attributed lines (for the judge).
--  4. lesson_highlights_add_line_draft(...): the lesson's staff (through the judge) add ONE draft for a child with no
--     card. The quote must be the child's own words: every word of it, in order, inside one line tied to that child.
--     The cards' guard still refuses an opted-out or departed child. It also opens the lesson's run when there is
--     none, so the review page and the teachers' bell work as for starred lessons.
--
-- Families still read nothing here; approved highlights reach them only through learning_journey_evidence.

DO $pre$
BEGIN
  IF to_regprocedure('public.speaking_journey__refresh(uuid)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                    AND table_name = 'speaking_journey_lessons' AND column_name = 'seat_s') THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261207090000_learning_journey_seats_and_evidence';
  END IF;
  IF to_regclass('public.lesson_highlight_cards') IS NULL OR to_regprocedure('public.lesson_report_staff_can(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261201180000_lesson_highlights';
  END IF;
END
$pre$;

-- ------------------------------------------------------------------ who said each line, in one place

CREATE OR REPLACE FUNCTION public.speaking_journey__lines(p_report uuid)
RETURNS TABLE (ord bigint, t numeric, e numeric, text text, dur numeric, who uuid, how text, child_line boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
  rep    public.lesson_monitor_reports%ROWTYPE;
  rec    public.class_recordings%ROWTYPE;
  v_worn boolean;
  v_t0   timestamptz;
  v_w0   numeric := 0;
  v_dur  numeric;
BEGIN
  SELECT * INTO rep FROM public.lesson_monitor_reports r WHERE r.id = p_report;
  IF NOT FOUND THEN RETURN; END IF;
  v_worn := COALESCE(rep.body #>> '{mics,teacher_worn}', '') = 'true';

  -- The lesson window in the recording's timeline (plan.lesson_window): seat times are measured from its start.
  SELECT * INTO rec FROM public.class_recordings c WHERE c.id = rep.recording_id;
  IF FOUND AND rec.started_at IS NOT NULL THEN
    v_t0 := rec.started_at - make_interval(secs => COALESCE(rec.pre_start_ms, 0) / 1000.0);
    v_w0 := GREATEST(0, extract(epoch FROM rec.scheduled_start - v_t0));
    v_dur := extract(epoch FROM rec.scheduled_end - v_t0) - v_w0;
  END IF;
  IF v_dur IS NULL OR v_dur <= 0 THEN
    v_dur := CASE WHEN jsonb_typeof(rep.body #> '{lesson,duration_s}') = 'number'
                  THEN (rep.body #>> '{lesson,duration_s}')::numeric ELSE 1e9 END;
  END IF;

  RETURN QUERY
  WITH
  enrol AS (
    SELECT g ->> 'key' AS k
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rep.body #> '{voice,groups}') = 'array'
                                     THEN rep.body #> '{voice,groups}' ELSE '[]'::jsonb END) g
     WHERE jsonb_typeof(g) = 'object' AND g ->> 'enrol' = 'true'),
  raw AS (
    SELECT l, ord FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rep.body -> 'lines') = 'array'
                                                 THEN rep.body -> 'lines' ELSE '[]'::jsonb END) WITH ORDINALITY AS x(l, ord)
     WHERE jsonb_typeof(l) = 'object'),
  lines AS (
    SELECT ord,
           CASE WHEN jsonb_typeof(l -> 't') = 'number' THEN (l ->> 't')::numeric END AS t,
           CASE WHEN jsonb_typeof(l -> 'e') = 'number' THEN (l ->> 'e')::numeric END AS e,
           CASE WHEN jsonb_typeof(l -> 'text') = 'string' THEN l ->> 'text' END AS text,
           CASE WHEN l ->> 'g' ~ '^G[0-9]{1,3}$' THEN l ->> 'g' END AS g,
           CASE WHEN l ->> 'm' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                THEN (l ->> 'm')::uuid END AS m,
           CASE WHEN l ->> 'src' ~ '^mic[1-4]$' THEN substr(l ->> 'src', 4)::smallint END AS mic,
           (v_worn AND COALESCE(l ->> 'who', '') = 'T') AS teacher_mic,
           (COALESCE(l ->> 'f', '') = 'true') AS faded
      FROM raw),
  -- The board as lesson seconds; a child's seat saved after the lesson is their seat from the start.
  seat_t AS (
    SELECT s.student_id, s.mic, s.at, s.created_at,
           CASE WHEN v_t0 IS NULL THEN 0 ELSE extract(epoch FROM s.at - v_t0) - v_w0 END AS t
      FROM public.lesson_mic_seats s
     WHERE rep.session_id IS NOT NULL AND s.session_id = rep.session_id),
  after_last AS (
    SELECT DISTINCT ON (student_id) student_id, mic
      FROM seat_t WHERE t > v_dur ORDER BY student_id, t DESC, at DESC, created_at DESC),
  seats AS (
    SELECT st.student_id, st.mic, st.t, st.at, st.created_at FROM seat_t st
     WHERE NOT EXISTS (SELECT 1 FROM after_last a WHERE a.student_id = st.student_id)
    UNION ALL
    SELECT a.student_id, a.mic, 0::numeric, '-infinity'::timestamptz, '-infinity'::timestamptz FROM after_last a),
  by_seat AS (
    -- For each mic line, the children whose latest seat at that moment is that mic; exactly one names the line.
    SELECT ln.ord, min(cur.student_id::text)::uuid AS student_id, count(*) AS n
      FROM lines ln
      CROSS JOIN LATERAL (
        SELECT DISTINCT ON (s.student_id) s.student_id, s.mic
          FROM seats s WHERE s.t <= ln.t
         ORDER BY s.student_id, s.t DESC, s.at DESC, s.created_at DESC) cur
     WHERE ln.mic IS NOT NULL AND ln.t IS NOT NULL AND cur.mic = ln.mic
     GROUP BY ln.ord),
  scored AS (
    SELECT ln.ord, ln.text,
           LEAST(GREATEST(COALESCE(ln.e, ln.t) - ln.t, 0), 60) AS dur,
           CASE WHEN vg.answer = 'child' AND vg.student_id IS NOT NULL THEN vg.student_id
                WHEN vg.answer = 'teacher' OR ln.teacher_mic THEN NULL
                WHEN ln.m IS NOT NULL THEN ln.m
                WHEN COALESCE(vg.answer, '') <> 'several' AND bs.n = 1 THEN bs.student_id END AS who,
           CASE WHEN vg.answer = 'child' AND vg.student_id IS NOT NULL THEN 'named'
                WHEN vg.answer = 'teacher' OR ln.teacher_mic THEN NULL
                WHEN ln.m IS NOT NULL THEN 'tapped'
                WHEN COALESCE(vg.answer, '') <> 'several' AND bs.n = 1 THEN 'seat' END AS how,
           (NOT ln.teacher_mic AND COALESCE(vg.answer, '') <> 'teacher'
             AND (ln.g IS NOT NULL OR ln.m IS NOT NULL OR ln.mic IS NOT NULL)) AS child_line
      FROM lines ln
      LEFT JOIN public.lesson_monitor_voice_groups vg ON vg.report_id = p_report AND vg.group_key = ln.g
      LEFT JOIN by_seat bs ON bs.ord = ln.ord
     WHERE ln.t IS NOT NULL AND COALESCE(btrim(ln.text), '') <> '' AND NOT ln.faded
       AND (ln.g IS NULL OR ln.g NOT IN (SELECT k FROM enrol))),
  known AS (
    SELECT s.ord, s.text, s.dur, s.how, s.child_line, CASE WHEN st.id IS NOT NULL THEN s.who END AS who
      FROM scored s LEFT JOIN public.students st ON st.id = s.who)
  SELECT ln.ord, ln.t, ln.e, ln.text, k.dur, k.who, CASE WHEN k.who IS NOT NULL THEN k.how END, k.child_line
    FROM known k JOIN lines ln ON ln.ord = k.ord
   ORDER BY ln.ord;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__lines(uuid) FROM PUBLIC, anon, authenticated;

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
    confirmed_s, named_s, tapped_s, seat_s, turns, words, distinct_words, questions, longest_turn_s, other_lang_turns,
    likely_s, lesson_duration_s, lesson_child_s, lesson_attributed_s, lesson_groups, lesson_groups_answered)
  SELECT p_report, ev.student_id, rep.class_id, rep.session_id, rep.session_date,
         EXISTS (SELECT 1 FROM present pr WHERE pr.student_id = ev.student_id),
         COALESCE(per.confirmed_s, 0), COALESCE(per.named_s, 0), COALESCE(per.tapped_s, 0), COALESCE(per.seat_s, 0),
         COALESCE(per.turns, 0), COALESCE(wc.words, 0), COALESCE(wc.distinct_words, 0), COALESCE(per.questions, 0),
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

-- ------------------------------------------------------------------ highlights from attributed lines

ALTER TABLE public.lesson_highlight_cards DROP CONSTRAINT IF EXISTS lesson_highlight_cards_source_check;
ALTER TABLE public.lesson_highlight_cards ADD CONSTRAINT lesson_highlight_cards_source_check
  CHECK (source IN ('tap', 'star', 'award', 'line'));

-- Every line of the lesson's reports that the teacher tied to a child, for the lesson's staff. Times are the report's
-- (seconds into the lesson monitor's timeline, as milliseconds).
CREATE OR REPLACE FUNCTION public.lesson_highlights_child_lines(p_session uuid)
RETURNS TABLE (student_id uuid, t_start_ms bigint, t_end_ms bigint, text text, how text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_session IS NULL OR NOT public.lesson_report_staff_can(p_session) THEN
    RAISE EXCEPTION 'Only the lesson''s staff can read its lines' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN QUERY
    SELECT l.who, round(l.t * 1000)::bigint, round(COALESCE(l.e, l.t) * 1000)::bigint, l.text, l.how
      FROM public.lesson_monitor_reports r
      CROSS JOIN LATERAL public.speaking_journey__lines(r.id) l
     WHERE r.session_id = p_session AND l.who IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.lesson_monitor_child_consents c
                        WHERE c.student_id = l.who AND c.status = 'withdrawn')
     ORDER BY r.made_at, l.ord;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_highlights_child_lines(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_highlights_child_lines(uuid) TO authenticated;

-- Lower-case words, apostrophes kept, empty pieces dropped: the same split the journey's word count uses.
CREATE OR REPLACE FUNCTION public.lesson_highlights__words(p text)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(array_agg(w ORDER BY n), '{}')
    FROM (SELECT btrim(x, '''') AS w, n
            FROM regexp_split_to_table(lower(COALESCE(p, '')), '[^[:alpha:]'']+') WITH ORDINALITY AS s(x, n)) y
   WHERE w <> '';
$$;

-- Is every word of p_quote inside p_line, in order (fillers may have been taken out between them)?
CREATE OR REPLACE FUNCTION public.lesson_highlights__in_order(p_quote text, p_line text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  q text[] := public.lesson_highlights__words(p_quote);
  l text[] := public.lesson_highlights__words(p_line);
  i int := 1;
  w text;
BEGIN
  IF cardinality(q) = 0 THEN RETURN false; END IF;
  FOREACH w IN ARRAY l LOOP
    IF i <= cardinality(q) AND w = q[i] THEN i := i + 1; END IF;
  END LOOP;
  RETURN i > cardinality(q);
END;
$$;

CREATE OR REPLACE FUNCTION public.lesson_highlights_add_line_draft(
  p_session uuid, p_student uuid, p_t_start_ms bigint, p_quote_en text, p_quote_vi text, p_tag text,
  p_tag_word text, p_why jsonb DEFAULT '{}'::jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_line record;
  v_id uuid;
BEGIN
  IF p_session IS NULL OR NOT public.lesson_report_staff_can(p_session) THEN
    RAISE EXCEPTION 'Only the lesson''s staff can add a highlight' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_tag IS NULL OR p_tag NOT IN ('target_word', 'full_sentence', 'question', 'own_idea', 'long_answer') THEN
    RAISE EXCEPTION 'LESSON_HIGHLIGHTS: a line''s card needs one of the measured tags' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lesson_highlight_cards c WHERE c.session_id = p_session AND c.student_id = p_student) THEN
    RAISE EXCEPTION 'LESSON_HIGHLIGHTS: this child already has a card for the lesson' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO v_line FROM public.lesson_highlights_child_lines(p_session) l
   WHERE l.student_id = p_student AND l.t_start_ms = p_t_start_ms
     AND public.lesson_highlights__in_order(p_quote_en, l.text)
   LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LESSON_HIGHLIGHTS: the quote is not this child''s own words from a line the teacher tied to them'
      USING ERRCODE = '23514';
  END IF;
  INSERT INTO public.lesson_highlight_cards (session_id, student_id, quote_en, quote_vi, tag, tag_word, source,
                                            t_start_ms, t_end_ms, why)
  VALUES (p_session, p_student, btrim(p_quote_en), NULLIF(btrim(COALESCE(p_quote_vi, '')), ''), p_tag,
          NULLIF(btrim(COALESCE(p_tag_word, '')), ''), 'line', v_line.t_start_ms, v_line.t_end_ms,
          COALESCE(p_why, '{}'::jsonb) || jsonb_build_object('attributed', v_line.how))
  RETURNING id INTO v_id;
  -- A lesson with no stars has no run yet: open one, so the review page and the bell treat it like any other.
  INSERT INTO public.lesson_highlight_runs (session_id, class_id, status)
  SELECT s.id, s.class_id, 'ready' FROM public.sessions s WHERE s.id = p_session
  ON CONFLICT (session_id) DO UPDATE SET status = 'ready', reason = NULL
   WHERE public.lesson_highlight_runs.status IN ('skipped', 'failed');
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.lesson_highlights_add_line_draft(uuid, uuid, bigint, text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_highlights_add_line_draft(uuid, uuid, bigint, text, text, text, text, jsonb) TO authenticated;
