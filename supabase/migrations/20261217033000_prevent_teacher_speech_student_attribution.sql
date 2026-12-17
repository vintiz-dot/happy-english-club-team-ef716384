-- Prevent teacher and teaching-assistant speech from ever being attributed to a child or counted as confirmed speech
-- (17 Dec 2026, Mars 16 Dec root-cause fix).
--
-- What went wrong on Mars (16 Dec 2026, session d705b185-3fd6-44ad-8335-4ba6a5381b19):
--   1. Lead teacher wore the lapel mic while an unmiked teaching assistant also taught in the room, and the lead
--      teacher walked up close to desks. Adult instructions and praise landed on single-child Lark mics (`mic1..mic8`)
--      at >6 dB above static median bleed and became `how = 'seat'` lines.
--   2. Lines cut directly from `src = 'teacher'` without `who = 'T'` (where teacher-frame share was <0.6) were treated
--      as non-teacher lines, and one (`src = 'teacher'`) was even attached to a child voice group.
--   3. A voice roll-call line whose span fell outside the clean sub-windows (`g IS NULL`) bypassed `enrol` group
--      exclusion and was attributed by seat (`how = 'seat'`).
--   4. `speaking_journey__refresh` added unverified `seat_s` into family-facing `confirmed_s`, `turns`, `words` and
--      `sentences`, and `lesson_highlights_add_line_draft` accepted `how = 'seat'` lines for Reception TV cards.
--
-- What changes here (Layer 1 database guards):
--   1. `speaking_journey__lines(p_report)`:
--      - Any line on `src = 'teacher'` when `teacher_worn` is true is always the lapel wearer (`who = NULL`,
--        `child_line = false`), even if `l->>'who'` was omitted or a group `g` was attached.
--      - Any line flagged `adult = true` by the Lesson Monitor adult-voice veto (or `who = 'T'`) never receives
--        unconfirmed `'seat'` attribution.
--      - Lines marked `enrol = true` or falling inside a `lesson_speaker_marks` voice roll-call / daily-reading window
--        (`roll_call_part IS NOT NULL`, up to the next mark capped at 120 s) are excluded even when `g IS NULL`.
--      - Preserves `^mic[1-8]$` support from 20261209010000.
--   2. `speaking_journey__refresh(p_report)` & `speaking_journey_for_student(...)`:
--      - Family-facing `confirmed_s`, `turns`, `words`, `distinct_words`, `questions`, `sentences`, `longest_turn_s`,
--        `other_lang_turns`, and `lesson_attributed_s` count ONLY verified lines (`how IN ('named', 'tapped')`).
--      - `seat_s` remains stored in its own column for staff diagnostics and returns 0 to non-staff callers of
--        `speaking_journey_for_student`.
--   3. `lesson_highlights_add_line_draft(...)`:
--      - Requires `l.how IN ('named', 'tapped')` so unverified `'seat'` lines cannot be turned into Reception TV cards.
--      - `lesson_highlights_child_lines` continues returning `'seat'` lines (marked `how = 'seat'`) so the lesson
--        report review screen can offer strictly screened candidates in staff-only `evidence.maybe`.
--   4. Rebuilds `speaking_journey_lessons` for every saved `lesson_monitor_reports` row.
--
-- Idempotent; safe to run twice.

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.speaking_journey__lines(uuid)') IS NULL
     OR to_regprocedure('public.speaking_journey__refresh(uuid)') IS NULL
     OR to_regprocedure('public.speaking_journey__is_sentence(text)') IS NULL
     OR to_regprocedure('public.lesson_highlights_add_line_draft(uuid,uuid,bigint,text,text,text,text,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: requires learning journey migrations 20261207120000 and 20261207150000';
  END IF;
END
$pre$;

-- ------------------------------------------------------------------ 1. who said each line, with lapel & roll-call guards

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
  v_roll numrange[] := '{}';
BEGIN
  SELECT * INTO rep FROM public.lesson_monitor_reports r WHERE r.id = p_report;
  IF NOT FOUND THEN RETURN; END IF;
  v_worn := COALESCE(rep.body #>> '{mics,teacher_worn}', '') = 'true';

  -- The lesson window in the recording's timeline (plan.lesson_window): seat and mark times are measured from its start.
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

  -- Full roll-call and daily-reading windows (`roll_call_part IS NOT NULL`, up to the next mark capped at 120 s).
  -- Checked dynamically so harnesses without lesson_speaker_marks or voice_roll_call still run cleanly.
  IF rep.session_id IS NOT NULL
     AND to_regclass('public.lesson_speaker_marks') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM pg_attribute
                WHERE attrelid = 'public.lesson_speaker_marks'::regclass
                  AND attname = 'roll_call_part' AND NOT attisdropped) THEN
      EXECUTE $rc$
        WITH ordered AS (
          SELECT roll_call_part,
                 offset_ms / 1000.0 - $3 AS t0,
                 lead(offset_ms / 1000.0 - $3) OVER (ORDER BY offset_ms, at, created_at) AS t1
            FROM public.lesson_speaker_marks
           WHERE session_id = $1
             AND ($2::uuid IS NULL OR recording_id IS NULL OR recording_id = $2)
             AND offset_ms IS NOT NULL
        ),
        spans AS (
          SELECT GREATEST(0::numeric, t0) AS a,
                 LEAST($4::numeric, COALESCE(LEAST(t1, t0 + 120), t0 + 120)) AS b
            FROM ordered
           WHERE roll_call_part IS NOT NULL
        )
        SELECT COALESCE(array_agg(numrange(a, b, '[]')), '{}')
          FROM spans
         WHERE b - a >= 2
      $rc$ INTO v_roll USING rep.session_id, rep.recording_id, v_w0, v_dur;
    END IF;
  END IF;

  RETURN QUERY
  WITH
  enrol AS (
    SELECT g ->> 'key' AS k
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(rep.body #> '{voice,groups}') = 'array'
                                     THEN rep.body #> '{voice,groups}' ELSE '[]'::jsonb END) g
     WHERE jsonb_typeof(g) = 'object' AND (g ->> 'enrol' = 'true' OR g ->> 'kind' IN ('enrol', 'roll_call', 'reading'))),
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
           CASE WHEN l ->> 'src' ~ '^mic[1-8]$' THEN substr(l ->> 'src', 4)::smallint END AS mic,
           (v_worn AND COALESCE(l ->> 'src', '') = 'teacher') AS lapel_line,
           ((v_worn AND (COALESCE(l ->> 'who', '') = 'T' OR COALESCE(l ->> 'src', '') = 'teacher'))
             OR COALESCE(l ->> 'adult', '') = 'true') AS teacher_mic,
           (COALESCE(l ->> 'who', '') = 'T' OR COALESCE(l ->> 'adult', '') = 'true') AS adult_guess,
           (COALESCE(l ->> 'enrol', '') = 'true') AS enrol_line,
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
           CASE WHEN ln.lapel_line THEN NULL
                WHEN vg.answer = 'child' AND vg.student_id IS NOT NULL THEN vg.student_id
                WHEN vg.answer = 'teacher' OR ln.teacher_mic THEN NULL
                WHEN ln.m IS NOT NULL THEN ln.m
                WHEN NOT ln.adult_guess AND COALESCE(vg.answer, '') <> 'several' AND bs.n = 1 THEN bs.student_id END AS who,
           CASE WHEN ln.lapel_line THEN NULL
                WHEN vg.answer = 'child' AND vg.student_id IS NOT NULL THEN 'named'
                WHEN vg.answer = 'teacher' OR ln.teacher_mic THEN NULL
                WHEN ln.m IS NOT NULL THEN 'tapped'
                WHEN NOT ln.adult_guess AND COALESCE(vg.answer, '') <> 'several' AND bs.n = 1 THEN 'seat' END AS how,
           (NOT ln.lapel_line AND NOT ln.teacher_mic AND COALESCE(vg.answer, '') <> 'teacher'
             AND (ln.g IS NOT NULL OR ln.m IS NOT NULL OR ln.mic IS NOT NULL)) AS child_line
      FROM lines ln
      LEFT JOIN public.lesson_monitor_voice_groups vg ON vg.report_id = p_report AND vg.group_key = ln.g
      LEFT JOIN by_seat bs ON bs.ord = ln.ord
     WHERE ln.t IS NOT NULL AND COALESCE(btrim(ln.text), '') <> '' AND NOT ln.faded AND NOT ln.enrol_line
       AND (ln.g IS NULL OR ln.g NOT IN (SELECT k FROM enrol))
       AND (cardinality(v_roll) = 0
            OR NOT EXISTS (SELECT 1 FROM unnest(v_roll) r WHERE ((ln.t + COALESCE(ln.e, ln.t)) / 2.0) <@ r))),
  known AS (
    SELECT s.ord, s.text, s.dur, s.how, s.child_line, CASE WHEN st.id IS NOT NULL THEN s.who END AS who
      FROM scored s LEFT JOIN public.students st ON st.id = s.who)
  SELECT ln.ord, ln.t, ln.e, ln.text, k.dur, k.who, CASE WHEN k.who IS NOT NULL THEN k.how END, k.child_line
    FROM known k JOIN lines ln ON ln.ord = k.ord
   ORDER BY ln.ord;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__lines(uuid) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ 2. speaking journey counts: verified speech only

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
     WHERE jsonb_typeof(g) = 'object' AND (g ->> 'enrol' = 'true' OR g ->> 'kind' IN ('enrol', 'roll_call', 'reading'))),
  known AS (
    SELECT l.text, l.dur, l.how, l.child_line, l.who FROM public.speaking_journey__lines(p_report) l),
  per AS (
    SELECT who AS student_id,
           round(COALESCE(sum(dur) FILTER (WHERE how IN ('named', 'tapped')), 0), 1) AS confirmed_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'named'), 0), 1) AS named_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'tapped'), 0), 1) AS tapped_s,
           round(COALESCE(sum(dur) FILTER (WHERE how = 'seat'), 0), 1) AS seat_s,
           count(*) FILTER (WHERE how IN ('named', 'tapped'))::integer AS turns,
           count(*) FILTER (WHERE how IN ('named', 'tapped') AND btrim(text) LIKE '%?')::integer AS questions,
           count(*) FILTER (WHERE how IN ('named', 'tapped') AND public.speaking_journey__is_sentence(text))::integer AS sentences,
           round(COALESCE(max(dur) FILTER (WHERE how IN ('named', 'tapped')), 0), 1) AS longest_turn_s,
           count(*) FILTER (WHERE how IN ('named', 'tapped')
             AND text ~* '[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]')::integer AS other_lang_turns
      FROM known WHERE who IS NOT NULL GROUP BY who),
  toks AS (
    SELECT k.who, btrim(w, '''') AS w
      FROM known k, regexp_split_to_table(lower(k.text), '[^[:alpha:]'']+') AS w
     WHERE k.who IS NOT NULL AND k.how IN ('named', 'tapped')),
  wc AS (
    SELECT who AS student_id, count(*)::integer AS words, count(DISTINCT w)::integer AS distinct_words
      FROM toks WHERE w <> '' GROUP BY who),
  lesson AS (
    SELECT round(COALESCE(sum(dur) FILTER (WHERE child_line OR who IS NOT NULL), 0), 1) AS child_s,
           round(COALESCE(sum(dur) FILTER (WHERE who IS NOT NULL AND how IN ('named', 'tapped')), 0), 1) AS attributed_s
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

CREATE OR REPLACE FUNCTION public.speaking_journey_for_student(p_student uuid, p_from date, p_to date)
RETURNS TABLE (report_id uuid, class_id uuid, session_id uuid, session_date date, attended boolean,
               confirmed_s numeric, named_s numeric, tapped_s numeric, seat_s numeric, turns integer, words integer,
               distinct_words integer, questions integer, sentences integer, longest_turn_s numeric, other_lang_turns integer,
               lesson_duration_s numeric, lesson_child_s numeric, lesson_attributed_s numeric,
               lesson_groups integer, lesson_groups_answered integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_admin boolean;
  v_view  boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 4000 THEN
    RAISE EXCEPTION 'Choose a period of at most 4000 days' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_admin := COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false);
  v_view := v_admin OR COALESCE(public.can_view_student(p_student, v_uid), false);
  RETURN QUERY
    SELECT j.report_id, j.class_id, j.session_id, j.session_date, j.attended,
           j.confirmed_s, j.named_s, j.tapped_s,
           CASE WHEN v_admin OR public.is_teacher_of_class(v_uid, j.class_id) THEN j.seat_s ELSE 0::numeric END,
           j.turns, j.words, j.distinct_words, j.questions, j.sentences,
           j.longest_turn_s, j.other_lang_turns, j.lesson_duration_s, j.lesson_child_s, j.lesson_attributed_s,
           j.lesson_groups, j.lesson_groups_answered
      FROM public.speaking_journey_lessons j
     WHERE j.student_id = p_student AND j.session_date BETWEEN p_from AND p_to
       AND (v_view OR public.is_teacher_of_class(v_uid, j.class_id))
     ORDER BY j.session_date, j.report_id;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey_for_student(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.speaking_journey_for_student(uuid, date, date) TO authenticated;

-- ------------------------------------------------------------------ 3. Reception TV line drafts require verified attribution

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
     AND l.how IN ('named', 'tapped')
     AND public.lesson_highlights__in_order(p_quote_en, l.text)
   LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LESSON_HIGHLIGHTS: the quote is not this child''s own words from a verified line (named voice or teacher tap)'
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

-- ------------------------------------------------------------------ 4. recount every saved report

DO $rebuild$
DECLARE v_report uuid;
BEGIN
  FOR v_report IN SELECT id FROM public.lesson_monitor_reports LOOP
    PERFORM public.speaking_journey__refresh(v_report);
  END LOOP;
END
$rebuild$;

COMMIT;
