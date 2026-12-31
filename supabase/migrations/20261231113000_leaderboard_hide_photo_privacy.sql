-- Step 12 (HEC app check, 31 Dec 2026): Make every leaderboard follow "Hide my photo".
--
-- Enforces public.student_game_profiles (hide_photo_on_class_screen and display_mode)
-- inside public.leaderboard_compute and public.leaderboard_centre_compute so every
-- leaderboard surface — staff & projector class boards (leaderboard_board), student
-- & family class boards (class-leaderboard -> leaderboard_json), public parent report
-- link boards (parent_link_leaderboard -> leaderboard_json), and whole-centre boards
-- (leaderboard_centre & leaderboard_tv_feed) — never outputs a hidden real photo.

CREATE OR REPLACE FUNCTION public.resolve_board_avatar_url(
  p_student_id uuid,
  p_raw_avatar_url text,
  p_display_mode text,
  p_hide_photo boolean,
  p_custom_avatar jsonb
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $f$
  WITH norm AS (
    SELECT
      NULLIF(btrim(COALESCE(p_raw_avatar_url, '')), '') AS raw_url,
      (p_custom_avatar IS NOT NULL AND jsonb_typeof(p_custom_avatar) = 'object') AS has_custom,
      (ARRAY[
        '/src/assets/avatars/avatar-003.png',
        '/src/assets/avatars/avatar-006.png',
        '/src/assets/avatars/avatar-007.png',
        '/src/assets/avatars/avatar-009.png',
        '/src/assets/avatars/avatar-018.png',
        '/src/assets/avatars/avatar-025.png',
        '/src/assets/avatars/avatar-050.png',
        '/src/assets/avatars/avatar-051.png',
        '/src/assets/avatars/avatar-054.png',
        '/src/assets/avatars/avatar-055.png'
      ])[1 + mod(abs(hashtext(COALESCE(p_student_id::text, ''))), 10)] AS seeded_preset
  ),
  flags AS (
    SELECT
      norm.*,
      (norm.raw_url IS NOT NULL AND (
        norm.raw_url LIKE '/src/assets/avatars/avatar-%'
        OR norm.raw_url LIKE '%/assets/avatars/avatar-%'
      )) AS is_preset,
      CASE WHEN norm.has_custom THEN 'hec-custom-avatar:' || p_custom_avatar::text ELSE NULL END AS custom_url
    FROM norm
  )
  SELECT
    CASE
      WHEN p_display_mode = 'initials' THEN 'hec-initials'
      WHEN p_display_mode = 'custom' AND flags.has_custom THEN flags.custom_url
      WHEN p_display_mode = 'preset' THEN
        CASE WHEN flags.is_preset THEN flags.raw_url ELSE flags.seeded_preset END
      WHEN COALESCE(p_hide_photo, false) THEN
        COALESCE(flags.custom_url, CASE WHEN flags.is_preset THEN flags.raw_url ELSE flags.seeded_preset END)
      ELSE
        COALESCE(flags.raw_url, flags.custom_url)
    END
  FROM flags
$f$;

CREATE OR REPLACE FUNCTION public.student_board_avatar_url(
  p_student_id uuid,
  p_raw_avatar_url text
)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $f$
  SELECT public.resolve_board_avatar_url(
    p_student_id,
    p_raw_avatar_url,
    gp.display_mode,
    gp.hide_photo_on_class_screen,
    gp.custom_avatar
  )
  FROM (SELECT 1) AS one
  LEFT JOIN public.student_game_profiles gp ON gp.student_id = p_student_id
$f$;

CREATE OR REPLACE FUNCTION public.leaderboard_compute(
  p_class uuid, p_from date, p_to date, p_basis text DEFAULT 'total')
RETURNS TABLE (
  student_id uuid, full_name text, avatar_url text,
  joined_on date, is_new boolean, lessons int, attended int,
  homework bigint, video bigint, class_points bigint, streak_points bigint,
  vocabulary bigint, reading bigint, total bigint, per_lesson numeric,
  gain_week bigint, streak_now int, all_time bigint, rank int,
  rank_homework int, rank_video int, rank_class int, rank_streak int,
  rank_vocabulary int, rank_reading int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  WITH d AS (
    SELECT public.hanoi_today() AS today,
           LEAST(p_to, public.hanoi_today()) AS upto),
  members AS (
    SELECT e.student_id
      FROM public.enrollments e, d
     WHERE e.class_id = p_class
       AND e.start_date <= LEAST(p_to, d.today)
       AND (e.end_date IS NULL OR e.end_date >= p_from)
       AND (p_to < d.today OR e.end_date IS NULL OR e.end_date >= d.today)
       AND (p_to < d.today OR EXISTS (SELECT 1 FROM public.students st0
                                       WHERE st0.id = e.student_id AND st0.is_active))
     GROUP BY e.student_id),
  joined AS (
    SELECT e.student_id, MIN(e.start_date) AS joined_on
      FROM public.enrollments e JOIN members m USING (student_id)
     WHERE e.class_id = p_class GROUP BY e.student_id),
  ledger AS (
    SELECT t.student_id,
           public.points_category(t.type, t.notes, h.submission_type = 'video') AS cat,
           t.points, t.date
      FROM public.point_transactions t
      LEFT JOIN public.homeworks h ON h.id = t.homework_id
      JOIN members m ON m.student_id = t.student_id
     WHERE t.class_id = p_class AND t.date BETWEEN p_from AND p_to),
  sums AS (
    SELECT l.student_id,
      SUM(l.points) FILTER (WHERE cat = 'homework')   AS homework,
      SUM(l.points) FILTER (WHERE cat = 'video')      AS video,
      SUM(l.points) FILTER (WHERE cat = 'class')      AS class_points,
      SUM(l.points) FILTER (WHERE cat = 'streak')     AS streak_points,
      SUM(l.points) FILTER (WHERE cat = 'vocabulary') AS vocabulary,
      SUM(l.points) FILTER (WHERE cat = 'reading')    AS reading,
      SUM(l.points) AS total,
      SUM(l.points) FILTER (WHERE l.date BETWEEN GREATEST(p_from, d.upto - 6) AND d.upto) AS gain_week
      FROM ledger l, d GROUP BY l.student_id),
  les AS (
    SELECT m.student_id,
           COUNT(DISTINCT s.id) AS lessons,
           COUNT(DISTINCT s.id) FILTER (WHERE a.status IN ('Present', 'Late')) AS attended
      FROM members m
      JOIN public.sessions s ON s.class_id = p_class AND s.status::text = 'Held'
      CROSS JOIN d
      LEFT JOIN public.attendance a ON a.session_id = s.id AND a.student_id = m.student_id
     WHERE s.date BETWEEN p_from AND d.upto
       AND EXISTS (SELECT 1 FROM public.enrollments e
                    WHERE e.student_id = m.student_id AND e.class_id = p_class
                      AND e.start_date <= s.date AND (e.end_date IS NULL OR e.end_date >= s.date))
     GROUP BY m.student_id),
  everything AS (
    SELECT m.student_id, public.level_points(m.student_id, NULL) AS all_time FROM members m),
  rws AS (
    SELECT m.student_id, st.full_name,
           public.resolve_board_avatar_url(
             st.id,
             st.avatar_url,
             gp.display_mode,
             gp.hide_photo_on_class_screen,
             gp.custom_avatar
           ) AS avatar_url,
           j.joined_on,
           (j.joined_on > p_from AND p_from > DATE '2000-01-01') AS is_new,
           COALESCE(ls.lessons, 0)::int AS lessons, COALESCE(ls.attended, 0)::int AS attended,
           COALESCE(s.homework, 0)::bigint AS homework, COALESCE(s.video, 0)::bigint AS video,
           COALESCE(s.class_points, 0)::bigint AS class_points,
           COALESCE(s.streak_points, 0)::bigint AS streak_points,
           COALESCE(s.vocabulary, 0)::bigint AS vocabulary, COALESCE(s.reading, 0)::bigint AS reading,
           COALESCE(s.total, 0)::bigint AS total,
           round(COALESCE(s.total, 0)::numeric / GREATEST(COALESCE(ls.lessons, 0), 1), 1) AS per_lesson,
           COALESCE(s.gain_week, 0)::bigint AS gain_week,
           COALESCE((SELECT k.consecutive_days FROM public.student_attendance_streaks k
                      WHERE k.student_id = m.student_id AND k.class_id = p_class LIMIT 1), 0)::int AS streak_now,
           COALESCE(ev.all_time, 0)::bigint AS all_time
      FROM members m
      JOIN public.students st ON st.id = m.student_id
      LEFT JOIN public.student_game_profiles gp ON gp.student_id = st.id
      JOIN joined j ON j.student_id = m.student_id
      LEFT JOIN sums s ON s.student_id = m.student_id
      LEFT JOIN les ls ON ls.student_id = m.student_id
      LEFT JOIN everything ev ON ev.student_id = m.student_id)
  SELECT r.*,
    CASE WHEN (CASE WHEN p_basis = 'per_lesson' THEN r.per_lesson ELSE r.total END) > 0 THEN
      (rank() OVER (ORDER BY
         (CASE WHEN p_basis = 'per_lesson' THEN r.per_lesson ELSE r.total END > 0) DESC,
         CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
         CASE WHEN p_basis = 'per_lesson' THEN r.per_lesson ELSE r.total END DESC))::int END,
    CASE WHEN r.homework > 0 THEN (rank() OVER (ORDER BY
      (r.homework > 0) DESC,
      CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
      CASE WHEN p_basis = 'per_lesson' THEN r.homework::numeric / GREATEST(r.lessons, 1) ELSE r.homework::numeric END DESC))::int END,
    CASE WHEN r.video > 0 THEN (rank() OVER (ORDER BY
      (r.video > 0) DESC,
      CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
      CASE WHEN p_basis = 'per_lesson' THEN r.video::numeric / GREATEST(r.lessons, 1) ELSE r.video::numeric END DESC))::int END,
    CASE WHEN r.class_points > 0 THEN (rank() OVER (ORDER BY
      (r.class_points > 0) DESC,
      CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
      CASE WHEN p_basis = 'per_lesson' THEN r.class_points::numeric / GREATEST(r.lessons, 1) ELSE r.class_points::numeric END DESC))::int END,
    CASE WHEN r.streak_points > 0 THEN (rank() OVER (ORDER BY
      (r.streak_points > 0) DESC,
      CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
      CASE WHEN p_basis = 'per_lesson' THEN r.streak_points::numeric / GREATEST(r.lessons, 1) ELSE r.streak_points::numeric END DESC))::int END,
    CASE WHEN r.vocabulary > 0 THEN (rank() OVER (ORDER BY
      (r.vocabulary > 0) DESC,
      CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
      CASE WHEN p_basis = 'per_lesson' THEN r.vocabulary::numeric / GREATEST(r.lessons, 1) ELSE r.vocabulary::numeric END DESC))::int END,
    CASE WHEN r.reading > 0 THEN (rank() OVER (ORDER BY
      (r.reading > 0) DESC,
      CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
      CASE WHEN p_basis = 'per_lesson' THEN r.reading::numeric / GREATEST(r.lessons, 1) ELSE r.reading::numeric END DESC))::int END
  FROM rws r
$f$;

CREATE OR REPLACE FUNCTION public.leaderboard_centre_compute(
  p_from date, p_to date, p_basis text DEFAULT 'total')
RETURNS TABLE (student_id uuid, full_name text, avatar_url text, class_names text,
               total bigint, lessons int, per_lesson numeric, rank int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  WITH d AS (SELECT public.hanoi_today() AS today, LEAST(p_to, public.hanoi_today()) AS upto),
  m AS (
    SELECT e.student_id, e.class_id
      FROM public.enrollments e, d
     WHERE e.start_date <= LEAST(p_to, d.today) AND (e.end_date IS NULL OR e.end_date >= p_from)
       AND (p_to < d.today OR e.end_date IS NULL OR e.end_date >= d.today)
       AND (p_to < d.today OR EXISTS (SELECT 1 FROM public.students st0
                                       WHERE st0.id = e.student_id AND st0.is_active)
                           AND EXISTS (SELECT 1 FROM public.classes cl0
                                        WHERE cl0.id = e.class_id AND cl0.is_active))
     GROUP BY e.student_id, e.class_id),
  pts AS (
    SELECT t.student_id, SUM(t.points) AS total
      FROM public.point_transactions t JOIN m ON m.student_id = t.student_id AND m.class_id = t.class_id
     WHERE t.date BETWEEN p_from AND p_to GROUP BY t.student_id),
  les AS (
    SELECT m.student_id, COUNT(DISTINCT s.id) AS lessons
      FROM m JOIN public.sessions s ON s.class_id = m.class_id AND s.status::text = 'Held'
      CROSS JOIN d
     WHERE s.date BETWEEN p_from AND d.upto
       AND EXISTS (SELECT 1 FROM public.enrollments e
                    WHERE e.student_id = m.student_id AND e.class_id = m.class_id
                      AND e.start_date <= s.date AND (e.end_date IS NULL OR e.end_date >= s.date))
     GROUP BY m.student_id),
  r AS (
    SELECT st.id AS student_id, st.full_name,
           public.resolve_board_avatar_url(
             st.id,
             st.avatar_url,
             gp.display_mode,
             gp.hide_photo_on_class_screen,
             gp.custom_avatar
           ) AS avatar_url,
           (SELECT string_agg(DISTINCT c.name, ', ') FROM m m2 JOIN public.classes c ON c.id = m2.class_id
             WHERE m2.student_id = st.id) AS class_names,
           COALESCE(p.total, 0)::bigint AS total,
           COALESCE(l.lessons, 0)::int AS lessons,
           round(COALESCE(p.total, 0)::numeric / GREATEST(COALESCE(l.lessons, 0), 1), 1) AS per_lesson
      FROM (SELECT DISTINCT student_id FROM m) x
      JOIN public.students st ON st.id = x.student_id
      LEFT JOIN public.student_game_profiles gp ON gp.student_id = st.id
      LEFT JOIN pts p ON p.student_id = x.student_id
      LEFT JOIN les l ON l.student_id = x.student_id)
  SELECT r.*,
    CASE WHEN (CASE WHEN p_basis = 'per_lesson' THEN r.per_lesson ELSE r.total END) > 0 THEN
      (rank() OVER (ORDER BY
        (CASE WHEN p_basis = 'per_lesson' THEN r.per_lesson ELSE r.total END > 0) DESC,
        CASE WHEN p_basis = 'per_lesson' THEN (r.lessons >= 3)::int ELSE 0 END DESC,
        CASE WHEN p_basis = 'per_lesson' THEN r.per_lesson ELSE r.total END DESC))::int END
    FROM r
$f$;

REVOKE ALL ON FUNCTION public.resolve_board_avatar_url(uuid, text, text, boolean, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_board_avatar_url(uuid, text, text, boolean, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.student_board_avatar_url(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.student_board_avatar_url(uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.leaderboard_compute(uuid, date, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leaderboard_compute(uuid, date, date, text) TO service_role;
REVOKE ALL ON FUNCTION public.leaderboard_centre_compute(date, date, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.leaderboard_centre_compute(date, date, text) TO service_role;
