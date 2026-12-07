-- Learning journey, step 1 (owner, 7 Dec 2026). Needs 20261205140000_speaking_journey.sql and
-- 20261128090000_lesson_mic_seats.sql. Safe to run twice.
--
-- WHAT CHANGES
--  1. The mic board now counts. When the teacher seated exactly ONE child at a Lark mic, the lines heard on that mic
--     are that child's ("by seat"). The teacher's own voice, a group the teacher answered "teacher" or "several
--     voices", a voice card and a line that may not be speech are never counted by seat. Order, first that applies:
--     the teacher's named group, the teacher (answer or worn lapel), a "Who's speaking" tap, the seat.
--     Seat times follow the lesson monitor (multimic.seats_in_lesson): the board's `at` as lesson seconds; a seat
--     saved AFTER the lesson is the child's seat for the whole lesson (their last one wins, their in-lesson moves are
--     dropped). New column seat_s; confirmed_s now includes it.
--  2. A seat saved or undone rebuilds that lesson's rows (the board is often filled in after class).
--  3. learning_journey_evidence: every VERIFIED piece of a child's learning in a period, as one timeline. Verified
--     means a person approved, graded or recorded it; an AI draft never appears. Only what the caller may already
--     see: a family gets their own child; a teacher gets the items of their own classes (and the class-less items of
--     a child they teach); an admin everything. Fields are the family-safe ones (the approved video's final_*
--     fields, never criteria or the model's notes; a highlight's quote only once approved).
--
-- Families may see speaking time a teacher attributed (named, tapped, by seat): owner, 7 Dec 2026. The voice
-- engine's own guess (likely_s) stays staff only.

DO $pre$
BEGIN
  IF to_regclass('public.speaking_journey_lessons') IS NULL OR to_regclass('public.lesson_mic_seats') IS NULL
     OR to_regclass('public.class_recordings') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261205140000_speaking_journey and 20261128090000_lesson_mic_seats';
  END IF;
END
$pre$;

ALTER TABLE public.speaking_journey_lessons
  ADD COLUMN IF NOT EXISTS seat_s numeric(8,1) NOT NULL DEFAULT 0 CHECK (seat_s >= 0);

-- ------------------------------------------------------------------ the counting, with seats

CREATE OR REPLACE FUNCTION public.speaking_journey__refresh(p_report uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  rep    public.lesson_monitor_reports%ROWTYPE;
  rec    public.class_recordings%ROWTYPE;
  v_worn boolean;
  v_t0   timestamptz;
  v_w0   numeric := 0;
  v_dur  numeric;
  v_n    integer;
BEGIN
  SELECT * INTO rep FROM public.lesson_monitor_reports WHERE id = p_report;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_worn := COALESCE(rep.body #>> '{mics,teacher_worn}', '') = 'true';

  -- The lesson window in the recording's timeline (plan.lesson_window): seat times are measured from its start.
  SELECT * INTO rec FROM public.class_recordings WHERE id = rep.recording_id;
  IF FOUND AND rec.started_at IS NOT NULL THEN
    v_t0 := rec.started_at - make_interval(secs => COALESCE(rec.pre_start_ms, 0) / 1000.0);
    v_w0 := GREATEST(0, extract(epoch FROM rec.scheduled_start - v_t0));
    v_dur := extract(epoch FROM rec.scheduled_end - v_t0) - v_w0;
  END IF;
  IF v_dur IS NULL OR v_dur <= 0 THEN
    v_dur := CASE WHEN jsonb_typeof(rep.body #> '{lesson,duration_s}') = 'number'
                  THEN (rep.body #>> '{lesson,duration_s}')::numeric ELSE 1e9 END;
  END IF;

  DELETE FROM public.speaking_journey_lessons WHERE report_id = p_report;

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
    SELECT ln.text,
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
    SELECT s.text, s.dur, s.how, s.child_line, CASE WHEN st.id IS NOT NULL THEN s.who END AS who
      FROM scored s LEFT JOIN public.students st ON st.id = s.who),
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

-- ------------------------------------------------------------------ a seat saved or undone rebuilds the lesson

CREATE OR REPLACE FUNCTION public.speaking_journey__on_seats()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_report uuid;
BEGIN
  FOR v_report IN
    SELECT DISTINCT r.id FROM public.lesson_monitor_reports r
     WHERE r.session_id IN (SELECT session_id FROM new_rows)
  LOOP PERFORM public.speaking_journey__refresh(v_report); END LOOP;
  RETURN NULL;
END;
$$;
CREATE OR REPLACE FUNCTION public.speaking_journey__on_seats_deleted()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_report uuid;
BEGIN
  FOR v_report IN
    SELECT DISTINCT r.id FROM public.lesson_monitor_reports r WHERE r.session_id IN (SELECT session_id FROM old_rows)
  LOOP PERFORM public.speaking_journey__refresh(v_report); END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.speaking_journey__on_seats() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.speaking_journey__on_seats_deleted() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS speaking_journey_on_seats_ins ON public.lesson_mic_seats;
CREATE TRIGGER speaking_journey_on_seats_ins AFTER INSERT ON public.lesson_mic_seats
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.speaking_journey__on_seats();
DROP TRIGGER IF EXISTS speaking_journey_on_seats_del ON public.lesson_mic_seats;
CREATE TRIGGER speaking_journey_on_seats_del AFTER DELETE ON public.lesson_mic_seats
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.speaking_journey__on_seats_deleted();

-- ------------------------------------------------------------------ a child's own read, now with seats

DROP FUNCTION IF EXISTS public.speaking_journey_for_student(uuid, date, date);
CREATE FUNCTION public.speaking_journey_for_student(p_student uuid, p_from date, p_to date)
RETURNS TABLE (report_id uuid, class_id uuid, session_id uuid, session_date date, attended boolean,
               confirmed_s numeric, named_s numeric, tapped_s numeric, seat_s numeric, turns integer, words integer,
               distinct_words integer, questions integer, longest_turn_s numeric, other_lang_turns integer,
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
           j.confirmed_s, j.named_s, j.tapped_s, j.seat_s, j.turns, j.words, j.distinct_words, j.questions,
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

-- ------------------------------------------------------------------ every verified piece of learning

-- One row per item, newest first. kind: homework | video | work | skill | words | level | test | exam | report |
-- highlight. detail holds only what that kind shows (see the header). A table that is missing in this database
-- is skipped, never an error, so the function installs before or after the features it reads.
CREATE OR REPLACE FUNCTION public.learning_journey_evidence(p_student uuid, p_from date, p_to date)
RETURNS TABLE (kind text, item_date date, class_id uuid, title text, detail jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_all boolean;
  v_classes uuid[];
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = 'insufficient_privilege'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 4000 THEN
    RAISE EXCEPTION 'Choose a period of at most 4000 days' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  v_all := COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false)
           OR COALESCE(public.can_view_student(p_student, v_uid), false);
  IF NOT v_all THEN
    -- A teacher: the classes they teach that this child is or was enrolled in.
    SELECT array_agg(DISTINCT e.class_id) INTO v_classes
      FROM public.enrollments e
     WHERE e.student_id = p_student AND public.is_teacher_of_class(v_uid, e.class_id);
    IF v_classes IS NULL THEN RETURN; END IF;
  END IF;

  -- Graded homework (a teacher graded it).
  IF to_regclass('public.homework_submissions') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'homework', (hs.graded_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, h.class_id, h.title,
             jsonb_strip_nulls(jsonb_build_object('grade', hs.grade, 'feedback', left(hs.teacher_feedback, 600),
               'video', h.submission_type = 'video'))
        FROM public.homework_submissions hs JOIN public.homeworks h ON h.id = hs.homework_id
       WHERE hs.student_id = p_student AND hs.graded_at IS NOT NULL
         AND (hs.graded_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p_from AND p_to
         AND (v_all OR h.class_id = ANY (v_classes));
  END IF;

  -- Approved video homework: the teacher's final figures and words only.
  IF to_regclass('public.video_analyses') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'video', (va.approved_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, vs.class_id,
             COALESCE((SELECT h.title FROM public.homeworks h WHERE h.id = vs.homework_id), 'Video homework'),
             jsonb_strip_nulls(jsonb_build_object('score', va.final_score, 'grade', va.final_grade,
               'feedback', left(va.final_feedback_parent, 600), 'seconds', round(vs.duration_seconds)))
        FROM public.video_submissions vs JOIN public.video_analyses va ON va.video_submission_id = vs.id
       WHERE vs.student_id = p_student AND va.approved_at IS NOT NULL
         AND (va.approved_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p_from AND p_to
         AND (v_all OR vs.class_id = ANY (v_classes));
  END IF;

  -- Class work a teacher approved, with the teacher's note.
  IF to_regclass('public.student_work') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'work', (sw.approved_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, sw.class_id,
             COALESCE(NULLIF(sw.original_filename, ''), 'Class work'),
             jsonb_strip_nulls(jsonb_build_object('note', left(sw.teacher_notes, 600), 'teamwork', sw.is_teamwork))
        FROM public.student_work sw
       WHERE (sw.student_id = p_student OR p_student = ANY (COALESCE(sw.member_student_ids, '{}'::uuid[])))
         AND sw.status = 'approved' AND sw.approved_at IS NOT NULL
         AND (sw.approved_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p_from AND p_to
         AND (v_all OR sw.class_id = ANY (v_classes));
  END IF;

  -- Skill scores a teacher gave.
  IF to_regclass('public.skill_assessments') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'skill', sa.date, sa.class_id, initcap(sa.skill),
             jsonb_strip_nulls(jsonb_build_object('skill', sa.skill, 'score', sa.score, 'comment', left(sa.teacher_comment, 400)))
        FROM public.skill_assessments sa
       WHERE sa.student_id = p_student AND sa.date BETWEEN p_from AND p_to
         AND (v_all OR sa.class_id = ANY (v_classes));
  END IF;

  -- Words added to the child's word bank, one row a day.
  IF to_regclass('public.student_vocabulary_entries') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'words', d, NULL::uuid, count(*)::text || CASE WHEN count(*) = 1 THEN ' new word' ELSE ' new words' END,
             jsonb_build_object('count', count(*), 'words', (array_agg(w ORDER BY w))[1:12])
        FROM (SELECT (v.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d, v.word AS w
                FROM public.student_vocabulary_entries v
               WHERE v.student_id = p_student
                 AND (v.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN p_from AND p_to
                 AND (v_all OR v.class_id IS NULL OR v.class_id = ANY (v_classes))) x
       GROUP BY d;
  END IF;

  -- Levels on the growth chart (each made or approved by a teacher).
  IF to_regclass('public.cefr_assessments') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'level', ca.assessed_at, ca.class_id, 'Level ' || ca.level,
             jsonb_build_object('level', ca.level, 'source', ca.source)
        FROM public.cefr_assessments ca
       WHERE ca.student_id = p_student AND ca.assessed_at BETWEEN p_from AND p_to
         AND COALESCE(ca.source, '') <> 'transcript'
         AND (v_all OR ca.class_id IS NULL OR ca.class_id = ANY (v_classes));
  END IF;

  -- Standardized results staff recorded from the score report.
  IF to_regclass('public.student_standardized_tests') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'test', t.test_date, NULL::uuid, t.test_name,
             jsonb_strip_nulls(jsonb_build_object('level', t.cefr_level, 'score', t.score_label))
        FROM public.student_standardized_tests t
       WHERE t.student_id = p_student AND t.test_date BETWEEN p_from AND p_to;
  END IF;

  -- School exam reports (the title; the report itself opens where it always has).
  IF to_regclass('public.exam_reports') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'exam', COALESCE(er.exam_date, (er.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date), er.class_id, er.title,
             '{}'::jsonb
        FROM public.exam_reports er
       WHERE er.student_id = p_student
         AND COALESCE(er.exam_date, (er.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) BETWEEN p_from AND p_to
         AND (v_all OR er.class_id = ANY (v_classes));
  END IF;

  -- Approved lesson reports this child has a part in (the part opens on Class reports).
  IF to_regclass('public.lesson_reports') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'report', s.date, lr.class_id,
             COALESCE(NULLIF(lr.class_part #>> '{lesson,title}', ''), 'Lesson report'),
             jsonb_build_object('session_id', lr.session_id)
        FROM public.lesson_reports lr
        JOIN public.lesson_report_students ls ON ls.report_id = lr.id AND ls.student_id = p_student
        JOIN public.sessions s ON s.id = lr.session_id
       WHERE lr.approved_at IS NOT NULL AND s.date BETWEEN p_from AND p_to
         AND (v_all OR lr.class_id = ANY (v_classes));
  END IF;

  -- Highlights a teacher approved: the child's own words.
  IF to_regclass('public.lesson_highlight_cards') IS NOT NULL THEN
    RETURN QUERY
      SELECT 'highlight', s.date, hc.class_id, COALESCE(NULLIF(hc.tag, ''), 'Highlight'),
             jsonb_strip_nulls(jsonb_build_object('quote', hc.quote_en, 'quote_vi', hc.quote_vi, 'word', hc.tag_word))
        FROM public.lesson_highlight_cards hc JOIN public.sessions s ON s.id = hc.session_id
       WHERE hc.student_id = p_student AND hc.status = 'approved' AND s.date BETWEEN p_from AND p_to
         AND (v_all OR hc.class_id = ANY (v_classes));
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.learning_journey_evidence(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.learning_journey_evidence(uuid, date, date) TO authenticated;

-- ------------------------------------------------------------------ count every saved report again, with seats

DO $rebuild$
DECLARE v_report uuid;
BEGIN
  FOR v_report IN SELECT id FROM public.lesson_monitor_reports LOOP
    PERFORM public.speaking_journey__refresh(v_report);
  END LOOP;
END
$rebuild$;
