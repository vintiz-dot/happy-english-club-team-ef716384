-- Class leaderboards for public parent report links (/r/<token>), including links already sent on Zalo
-- (owner, 21 Dec 2026). Uses the same token check as parent_link_summary and the same server calculation
-- as class-leaderboard (leaderboard_json with p_full = false, so classmates stay trimmed to name, avatar
-- and points only).

CREATE OR REPLACE FUNCTION public.parent_link_classes(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_out jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' THEN
    RETURN '[]'::jsonb;
  END IF;
  SELECT l.student_id INTO v_student
    FROM public.report_parent_links l
   WHERE l.token = p_token;
  IF v_student IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'name', x.name,
        'leaderboard_style', x.leaderboard_style,
        'monitor_student_id', x.monitor_student_id
      ) ORDER BY x.name, x.id
    ),
    '[]'::jsonb
  )
    INTO v_out
    FROM (
      SELECT DISTINCT ON (c.id)
        c.id,
        c.name,
        c.leaderboard_style,
        cm.student_id AS monitor_student_id
      FROM public.enrollments e
      JOIN public.classes c ON c.id = e.class_id
      LEFT JOIN public.class_monitors cm ON cm.class_id = c.id
      WHERE e.student_id = v_student
        AND e.start_date <= v_today
        AND (e.end_date IS NULL OR e.end_date >= v_today)
      ORDER BY c.id
    ) x;

  RETURN v_out;
END $f$;

REVOKE ALL ON FUNCTION public.parent_link_classes(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_classes(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.parent_link_leaderboard(
  p_token text,
  p_class uuid,
  p_period text DEFAULT 'month',
  p_anchor date DEFAULT NULL,
  p_category text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_first_day date;
  v_period text;
  v_category text;
  v_to date;
  v_board jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[0-9a-f]{32}$' OR p_class IS NULL THEN
    RAISE EXCEPTION 'Invalid link' USING ERRCODE = '42501';
  END IF;

  SELECT l.student_id INTO v_student
    FROM public.report_parent_links l
   WHERE l.token = p_token;
  IF v_student IS NULL THEN
    RAISE EXCEPTION 'Invalid link' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM public.enrollments e
     WHERE e.student_id = v_student
       AND e.class_id = p_class
       AND e.start_date <= v_today
       AND (e.end_date IS NULL OR e.end_date >= v_today)
  ) THEN
    RAISE EXCEPTION 'Not enrolled in this class' USING ERRCODE = '42501';
  END IF;

  v_period := CASE WHEN p_period IN ('week', 'month', 'term', 'all') THEN p_period ELSE 'month' END;
  v_category := CASE WHEN p_category IN ('homework', 'video', 'class', 'streak', 'vocabulary', 'reading') THEN p_category ELSE NULL END;

  SELECT min(e.start_date) INTO v_first_day
    FROM public.enrollments e
   WHERE e.student_id = v_student
     AND e.class_id = p_class;

  SELECT per.to_date INTO v_to
    FROM public.leaderboard_period(v_period, p_anchor) per
   LIMIT 1;

  IF v_to IS NOT NULL AND v_first_day IS NOT NULL AND v_to < v_first_day THEN
    RAISE EXCEPTION 'before_joined' USING ERRCODE = 'P0003';
  END IF;

  v_board := public.leaderboard_json(
    p_class,
    v_period,
    p_anchor,
    ARRAY[v_student],
    false,
    v_category,
    NULL
  );

  RETURN jsonb_build_object(
    'board', v_board,
    'currentStudentId', v_student
  );
END $f$;

REVOKE ALL ON FUNCTION public.parent_link_leaderboard(text, uuid, text, date, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_leaderboard(text, uuid, text, date, text) TO anon, authenticated, service_role;
