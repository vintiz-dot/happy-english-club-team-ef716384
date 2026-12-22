-- Lesson packs: include assigned non-quiz, non-video app homeworks and who submitted them so a student who did not
-- submit homework on the app gets it printed as an optional second sheet (maximum two sheets per student: recall check
-- plus optional unsubmitted homework; owner, 22 Dec 2026).

ALTER TABLE public.homeworks ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();
ALTER TABLE public.homeworks ADD COLUMN IF NOT EXISTS student_ids uuid[];

CREATE OR REPLACE FUNCTION public.lesson_pack__data(p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  s record; p record; r record; pk record; st record; ds record; tg record; hw record;
  v_roster jsonb; v_away jsonb; v_prev jsonb; v_quiz jsonb; v_done jsonb; v_hw jsonb; v_gaps jsonb;
  v_deck jsonb; v_opened jsonb := NULL; v_in uuid; v_in_date date; v_deck_id text; v_staff jsonb;
  v_review_hw uuid := NULL; v_pre_done uuid[] := '{}'::uuid[];
  v_assigned jsonb := '[]'::jsonb; v_hw_done jsonb; v_hw_files jsonb; v_item jsonb;
BEGIN
  SELECT se.id, se.class_id, se.date, se.start_time, se.end_time, se.status::text AS status,
         c.name AS class_name, c.curriculum, t.full_name AS teacher_name
    INTO s
    FROM public.sessions se JOIN public.classes c ON c.id = se.class_id
    LEFT JOIN public.teachers t ON t.id = COALESCE(se.teacher_id, c.default_teacher_id)
   WHERE se.id = p_session;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO st FROM public.lesson_pack_settings WHERE id = 1;
  SELECT * INTO pk FROM public.lesson_packs WHERE session_id = p_session;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.full_name, 'new', x.is_new) ORDER BY x.full_name), '[]'::jsonb)
    INTO v_roster
    FROM (
      SELECT DISTINCT ON (k.id) k.id, btrim(k.full_name) AS full_name,
             (SELECT min(e2.start_date) FROM public.enrollments e2 WHERE e2.student_id = k.id AND e2.class_id = s.class_id) > s.date - 14 AS is_new
        FROM public.enrollments e JOIN public.students k ON k.id = e.student_id
       WHERE e.class_id = s.class_id AND k.is_active
         AND public.student_enrolled_on(e.student_id, e.class_id, s.date)
         AND NOT EXISTS (SELECT 1 FROM public.pause_windows w
                          WHERE w.student_id = e.student_id AND w.class_id = e.class_id AND s.date BETWEEN w.from_date AND w.to_date)
       ORDER BY k.id
    ) x;

  SELECT COALESCE(jsonb_agg(DISTINCT btrim(k.full_name)), '[]'::jsonb)
    INTO v_away
    FROM public.enrollments e JOIN public.students k ON k.id = e.student_id
   WHERE e.class_id = s.class_id AND k.is_active
     AND public.student_enrolled_on(e.student_id, e.class_id, s.date)
     AND EXISTS (SELECT 1 FROM public.pause_windows w
                  WHERE w.student_id = e.student_id AND w.class_id = e.class_id AND s.date BETWEEN w.from_date AND w.to_date);

  -- the lesson before this one
  SELECT se.id, se.date, se.start_time, se.end_time INTO p
    FROM public.sessions se
   WHERE se.class_id = s.class_id AND se.id <> s.id AND se.status::text <> 'Canceled'
     AND (se.date, se.start_time) < (s.date, s.start_time)
   ORDER BY se.date DESC, se.start_time DESC
   LIMIT 1;
  IF p.id IS NULL THEN
    v_prev := jsonb_build_object('why', 'no_previous_lesson');
  ELSE
    SELECT lr.id, lr.class_part, lr.staff_part, lr.review_homework_id INTO r
      FROM public.lesson_reports lr WHERE lr.session_id = p.id;
    IF r.id IS NULL THEN
      v_prev := jsonb_build_object('session_id', p.id, 'date', p.date, 'why', 'report_not_approved');
    ELSE
      v_review_hw := r.review_homework_id;
      SELECT q.questions INTO v_quiz FROM public.lesson_review_quizzes q WHERE q.homework_id = r.review_homework_id;
      IF v_quiz IS NOT NULL AND (jsonb_typeof(v_quiz) <> 'array' OR jsonb_array_length(v_quiz) = 0) THEN v_quiz := NULL; END IF;
      SELECT jsonb_build_object('id', h.id, 'title', h.title, 'due_date', h.due_date) INTO v_hw
        FROM public.homeworks h WHERE h.id = r.review_homework_id;
      SELECT COALESCE(jsonb_agg(DISTINCT hs.student_id), '[]'::jsonb) INTO v_done
        FROM public.homework_submissions hs
       WHERE hs.homework_id = r.review_homework_id AND (hs.submitted_at IS NOT NULL OR hs.grade IS NOT NULL);
      SELECT COALESCE(jsonb_agg(jsonb_build_object('issue', g.v ->> 'issue', 'kind', g.v ->> 'kind', 'suggestion', g.v ->> 'suggestion') ORDER BY g.n), '[]'::jsonb)
        INTO v_gaps
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.staff_part -> 'gaps') = 'array' THEN r.staff_part -> 'gaps' ELSE '[]'::jsonb END)
             WITH ORDINALITY AS g(v, n)
       WHERE g.n <= 3 AND COALESCE(g.v ->> 'issue', '') <> '';
      v_prev := jsonb_build_object(
        'session_id', p.id, 'date', p.date, 'report_id', r.id,
        'why', CASE WHEN v_quiz IS NULL THEN 'no_quiz' ELSE NULL END,
        'lesson', r.class_part -> 'lesson',
        'taught', CASE WHEN jsonb_typeof(r.class_part -> 'taught') = 'array' THEN r.class_part -> 'taught' ELSE '[]'::jsonb END,
        'class_focus', CASE WHEN jsonb_typeof(r.class_part -> 'class_focus') = 'array' THEN r.class_part -> 'class_focus' ELSE '[]'::jsonb END,
        'next_lesson', r.class_part #> '{parents,next_lesson}',
        'gaps', v_gaps, 'homework', v_hw, 'quiz', v_quiz, 'done', COALESCE(v_done, '[]'::jsonb));
    END IF;
  END IF;

  -- Assigned written homeworks for this lesson window (excluding review quizzes and video tasks, which are not paper
  -- worksheets). Used to print an optional second sheet ONLY for children who have not submitted on the app.
  IF to_regclass('public.preclass_homework_checks') IS NOT NULL THEN
    EXECUTE 'SELECT COALESCE(array_agg(DISTINCT student_id), ''{}''::uuid[]) FROM public.preclass_homework_checks WHERE session_id = $1 AND homework_status = ''done'''
      INTO v_pre_done USING p_session;
  END IF;

  FOR hw IN
    SELECT h.id, btrim(h.title) AS title, left(COALESCE(h.body, ''), 12000) AS body, h.due_date, h.student_ids
      FROM public.homeworks h
     WHERE h.class_id = s.class_id
       AND COALESCE(h.submission_type, 'standard') NOT IN ('quiz', 'video')
       AND (v_review_hw IS NULL OR h.id <> v_review_hw)
       AND NOT EXISTS (SELECT 1 FROM public.lesson_review_quizzes lrq WHERE lrq.homework_id = h.id)
       AND (
         CASE WHEN p.id IS NOT NULL THEN
           (h.due_date IS NOT NULL AND h.due_date > p.date AND h.due_date <= s.date + 7)
           OR (h.due_date IS NULL AND COALESCE(h.created_at, now()) >= (p.date::timestamptz - interval '1 day')
               AND COALESCE(h.created_at, now()) <= ((s.date + 1)::timestamptz))
         ELSE
           (h.due_date IS NOT NULL AND h.due_date BETWEEN s.date - 14 AND s.date + 7)
           OR (h.due_date IS NULL AND COALESCE(h.created_at, now()) >= ((s.date - 14)::timestamptz)
               AND COALESCE(h.created_at, now()) <= ((s.date + 1)::timestamptz))
         END
       )
     ORDER BY ABS(COALESCE(h.due_date, s.date) - s.date) ASC, h.created_at DESC NULLS LAST, h.id DESC
     LIMIT 6
  LOOP
    SELECT COALESCE(jsonb_agg(DISTINCT d_id), '[]'::jsonb) INTO v_hw_done
      FROM (
        SELECT hs.student_id AS d_id
          FROM public.homework_submissions hs
         WHERE hs.homework_id = hw.id
           AND (hs.submitted_at IS NOT NULL OR hs.grade IS NOT NULL OR hs.status IN ('submitted', 'graded'))
        UNION
        SELECT unnest(v_pre_done) AS d_id
      ) u;

    v_hw_files := '[]'::jsonb;
    IF to_regclass('public.homework_files') IS NOT NULL THEN
      EXECUTE 'SELECT COALESCE(jsonb_agg(jsonb_build_object(''file_name'', f.file_name, ''storage_key'', f.storage_key) ORDER BY f.created_at NULLS LAST, f.file_name), ''[]''::jsonb) FROM public.homework_files f WHERE f.homework_id = $1'
        INTO v_hw_files USING hw.id;
    END IF;

    v_item := jsonb_build_object(
      'id', hw.id,
      'title', hw.title,
      'body', NULLIF(btrim(hw.body), ''),
      'due_date', hw.due_date,
      'student_ids', CASE WHEN hw.student_ids IS NULL THEN NULL ELSE to_jsonb(hw.student_ids) END,
      'done', COALESCE(v_hw_done, '[]'::jsonb)
    );
    IF jsonb_array_length(COALESCE(v_hw_files, '[]'::jsonb)) > 0 THEN
      v_item := v_item || jsonb_build_object('files', v_hw_files);
    END IF;
    v_assigned := v_assigned || jsonb_build_array(v_item);
  END LOOP;

  IF jsonb_array_length(v_assigned) > 0 THEN
    v_prev := v_prev || jsonb_build_object('assigned_homeworks', v_assigned);
  END IF;

  -- which lesson comes next
  SELECT lp.taught_deck_id, se.date INTO tg
    FROM public.lesson_packs lp JOIN public.sessions se ON se.id = lp.session_id
   WHERE se.class_id = s.class_id AND lp.taught_deck_id IS NOT NULL AND (se.date, se.start_time) < (s.date, s.start_time)
   ORDER BY se.date DESC, se.start_time DESC
   LIMIT 1;
  SELECT d.deck_id, d.updated_at INTO ds FROM public.class_deck_state d WHERE d.class_id = s.class_id;
  IF ds.deck_id IS NOT NULL THEN
    v_deck_id := regexp_replace(ds.deck_id, '-grammar$', '');
    SELECT se.id, se.date INTO v_in, v_in_date
      FROM public.sessions se
     WHERE se.class_id = s.class_id AND se.status::text <> 'Canceled'
       AND (ds.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')
           BETWEEN (se.date + se.start_time) - interval '20 minutes' AND (se.date + se.end_time) + interval '15 minutes'
     ORDER BY se.date DESC LIMIT 1;
    v_opened := jsonb_build_object(
      'deck_id', v_deck_id, 'at', ds.updated_at, 'in_lesson', v_in IS NOT NULL, 'lesson_date', v_in_date,
      'this_lesson', v_in IS NOT DISTINCT FROM s.id AND v_in IS NOT NULL,
      -- opened after the lesson before this one ended and before this one: the teacher was getting ready
      'preparing', v_in IS NULL
        AND (ds.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh') < (s.date + s.start_time)
        AND (p.id IS NULL OR (ds.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh') > (p.date + p.end_time)));
  END IF;
  v_deck := jsonb_build_object(
    'chosen', pk.deck_id,
    'this_lesson', pk.taught_deck_id,
    'taught', CASE WHEN tg.taught_deck_id IS NULL THEN NULL ELSE jsonb_build_object('deck_id', tg.taught_deck_id, 'date', tg.date) END,
    'opened', v_opened);

  SELECT COALESCE(jsonb_agg(jsonb_build_object('name', btrim(f.full_name), 'teacher', f.is_teacher) ORDER BY f.is_teacher DESC, f.full_name), '[]'::jsonb)
    INTO v_staff FROM public.lesson_pack__staff(p_session) f;

  RETURN jsonb_build_object(
    'session', jsonb_build_object('id', s.id, 'class_id', s.class_id, 'date', s.date, 'start_time', s.start_time,
                                  'end_time', s.end_time, 'status', s.status, 'class_name', s.class_name,
                                  'curriculum', s.curriculum, 'teacher_name', btrim(s.teacher_name)),
    'staff', v_staff,
    'roster', v_roster, 'away', v_away, 'prev', v_prev, 'deck', v_deck,
    'print', jsonb_build_object('state', COALESCE(pk.print_state, 'none'), 'at', pk.print_at, 'detail', COALESCE(pk.print_detail, '{}'::jsonb)),
    'settings', jsonb_build_object('print_mode', st.print_mode, 'print_minutes_before', st.print_minutes_before,
                                   'spare_copies', st.spare_copies, 'two_sided', st.two_sided,
                                   'run_sheet_on_paper', st.run_sheet_on_paper, 'site_base', st.site_base));
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack__data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_pack__data(uuid) TO service_role;
