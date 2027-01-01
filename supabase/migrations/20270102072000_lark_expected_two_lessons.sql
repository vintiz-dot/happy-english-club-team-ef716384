-- Does this class's recording wait for transmitters? The rule is "a transmitter was used in either of its last two
-- lessons". It counted the last two RECORDINGS: a lesson recorded twice (a laptop and a phone, a restart) filled both
-- places, and when neither carried the mics the class stopped waiting for them. Now the last two lessons, by their
-- class session (by their start when a recording has none), with every recording of each.
CREATE OR REPLACE FUNCTION public.lesson_monitor__lark_expected(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  WITH prev AS (
    SELECT p.id, p.scheduled_start,
           min(p.scheduled_start) OVER (PARTITION BY COALESCE(p.session_id::text, p.scheduled_start::text)) AS lesson_start
      FROM public.class_recordings r
      JOIN public.class_recordings p
        ON p.class_id = r.class_id AND p.id <> r.id AND p.purpose = 'lesson'
       AND p.started_at IS NOT NULL
       AND p.scheduled_start < r.scheduled_start
       AND (p.session_id IS NULL OR r.session_id IS NULL OR p.session_id <> r.session_id)
       AND p.session_date >= r.session_date - 21
     WHERE r.id = p_recording
  ), lessons AS (
    SELECT id, dense_rank() OVER (ORDER BY lesson_start DESC) AS n FROM prev
  )
  SELECT EXISTS (SELECT 1 FROM lessons WHERE n <= 2 AND public.lesson_monitor__lark_used(id));
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__lark_expected(uuid) FROM PUBLIC, anon, authenticated;
