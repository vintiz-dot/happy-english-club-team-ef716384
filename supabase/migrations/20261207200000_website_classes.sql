-- Public class list for hanoienglish.com (owner, 7 Dec 2026: "build the numbers from the HEC app, not static numbers").
--
-- The website is static, so it calls this with the project's public (anon) key. It returns one row per ACTIVE class
-- and only what the website already prints: the class name, book, ages, weekly times, the price of a lesson, the
-- class size and HOW MANY children hold a seat. No student, family, teacher or money row is exposed: the function
-- counts enrolments and returns the number.
--
-- A seat is taken by an enrolment that has not ended (end_date empty or today or later), the same rule the AI
-- set-up card uses for "already full" (20261107090000). A class is left off the website when an admin sets
-- visibility_settings.website to false; ages and book follow the existing age_range / curriculum switches.

CREATE OR REPLACE FUNCTION public.website_classes()
RETURNS TABLE (
  name text,
  curriculum text,
  age_range text,
  weekly_slots jsonb,
  session_rate_vnd integer,
  max_students integer,
  enrolled integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    c.name,
    CASE WHEN coalesce(c.visibility_settings ->> 'curriculum', 'true') <> 'false' THEN c.curriculum END,
    CASE WHEN coalesce(c.visibility_settings ->> 'age_range', 'true') <> 'false' THEN c.age_range END,
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'day', (s ->> 'dayOfWeek')::int,
               'start', s ->> 'startTime',
               'end', s ->> 'endTime')
             ORDER BY (s ->> 'dayOfWeek')::int, s ->> 'startTime')
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(c.schedule_template -> 'weeklySlots') = 'array'
             THEN c.schedule_template -> 'weeklySlots' ELSE '[]'::jsonb END) s
      WHERE (s ->> 'dayOfWeek') ~ '^[0-6]$'
    ), '[]'::jsonb),
    c.session_rate_vnd,
    c.max_students,
    (SELECT count(*)::int FROM public.enrollments e
      WHERE e.class_id = c.id AND (e.end_date IS NULL OR e.end_date >= current_date))
  FROM public.classes c
  WHERE c.is_active
    AND coalesce(c.visibility_settings ->> 'website', 'true') <> 'false'
  ORDER BY c.name
$$;

REVOKE ALL ON FUNCTION public.website_classes() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.website_classes() TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.website_classes() IS
  'hanoienglish.com class list: active classes, weekly times, price, size and seat count only. Callable with the anon key.';
