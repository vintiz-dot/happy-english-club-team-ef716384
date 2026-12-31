-- Step 9 (HEC app check, 31 December 2026): Repair the class clips.
--
-- 1. Check permission ONCE per recording instead of once per piece in `recording_last_chunk_ends(uuid[])`:
--    - Previously `recording_last_chunk_ends` ran as `SECURITY INVOKER` over `class_recording_chunks`, which
--      evaluated `class_recording_chunks_read` (`public.recorder_can_read_recording(recording_id)`) on every
--      30-second audio piece (~10,800 calls per request across 30 recordings), timing out 44 times in 24 hours.
--    - Now `recording_last_chunk_ends` checks `auth.uid() IS NOT NULL AND public.recorder_can_read_recording(id)`
--      once per distinct recording ID (at most 60), then reads each allowed recording's newest confirmed
--      `teacher`/`room` `t_end_ms` via a covering partial index.
-- 2. Also pre-evaluate lesson enrollment and class-level recording consent once per lesson in `_lesson_report_clips`
--    instead of per clip row, and cache `(SELECT auth.uid())` on `class_highlights` RLS policies.
--
-- Safe to run twice.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.class_recording_chunks') IS NULL
     OR to_regprocedure('public.recorder_can_read_recording(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: class recorder (20261112100000) is not installed';
  END IF;
END
$pre$;

CREATE INDEX IF NOT EXISTS idx_class_recording_chunks_confirmed_end
  ON public.class_recording_chunks (recording_id, t_end_ms DESC)
  WHERE track IN ('teacher', 'room') AND confirmed_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.recording_last_chunk_ends(p_recordings uuid[])
RETURNS TABLE (recording_id uuid, t_end_ms bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  WITH allowed AS MATERIALIZED (
    SELECT d.rid AS recording_id
      FROM (
        SELECT DISTINCT u.rid
          FROM unnest(COALESCE(p_recordings[1:60], '{}'::uuid[])) AS u(rid)
         WHERE u.rid IS NOT NULL
      ) d
     WHERE auth.uid() IS NOT NULL
       AND public.recorder_can_read_recording(d.rid)
  )
  SELECT a.recording_id, sub.t_end_ms
    FROM allowed a
    CROSS JOIN LATERAL (
      SELECT c.t_end_ms::bigint AS t_end_ms
        FROM public.class_recording_chunks c
       WHERE c.recording_id = a.recording_id
         AND c.track IN ('teacher', 'room')
         AND c.confirmed_at IS NOT NULL
       ORDER BY c.t_end_ms DESC
       LIMIT 1
    ) sub;
$$;

REVOKE ALL ON FUNCTION public.recording_last_chunk_ends(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recording_last_chunk_ends(uuid[]) TO authenticated;

DO $clips$
BEGIN
  IF to_regclass('public.class_highlights') IS NOT NULL THEN
    DROP POLICY IF EXISTS class_highlights_admin_all ON public.class_highlights;
    CREATE POLICY class_highlights_admin_all ON public.class_highlights
      FOR ALL TO authenticated
      USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
      WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));

    DROP POLICY IF EXISTS class_highlights_staff_read ON public.class_highlights;
    CREATE POLICY class_highlights_staff_read ON public.class_highlights
      FOR SELECT TO authenticated
      USING (public.is_staff_of_class((SELECT auth.uid()), class_id));
  END IF;

  IF to_regprocedure('public._lesson_report_clips(uuid,uuid[])') IS NOT NULL
     AND to_regprocedure('public._clip_child_ok(uuid)') IS NOT NULL THEN
    EXECUTE $fn$
      CREATE OR REPLACE FUNCTION public._lesson_report_clips(p_student uuid, p_reports uuid[])
      RETURNS TABLE (
        report_id uuid,
        clip_id uuid,
        title text,
        caption_en text,
        caption_vi text,
        duration_seconds integer,
        mine boolean,
        storage_path text
      )
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = public
      AS $body$
        WITH enrolled_lessons AS MATERIALIZED (
          SELECT r.id AS report_id,
                 s.id AS session_id,
                 s.class_id,
                 s.date,
                 NOT EXISTS (
                   SELECT 1
                     FROM public.enrollments e2
                    WHERE e2.class_id = s.class_id
                      AND e2.start_date <= s.date
                      AND (e2.end_date IS NULL OR e2.end_date >= s.date)
                      AND NOT public._clip_child_ok(e2.student_id)
                 ) AS all_class_children_ok
            FROM public.lesson_reports r
            JOIN public.sessions s ON s.id = r.session_id
           WHERE r.id = ANY (COALESCE(p_reports, '{}'))
             AND EXISTS (
               SELECT 1
                 FROM public.enrollments e
                WHERE e.student_id = p_student
                  AND e.class_id = s.class_id
                  AND e.start_date <= s.date
                  AND (e.end_date IS NULL OR e.end_date >= s.date)
             )
        )
        SELECT l.report_id,
               h.id,
               h.title,
               h.caption_en,
               h.caption_vi,
               h.duration_seconds,
               p_student = ANY (h.student_ids),
               h.storage_path
          FROM enrolled_lessons l
          JOIN public.class_highlights h
            ON h.class_id = l.class_id
           AND (h.session_id = l.session_id
                OR (h.session_id IS NULL AND (h.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = l.date))
         WHERE h.status = 'approved'
           AND (h.show_until IS NULL OR h.show_until >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
           AND h.storage_path IS NOT NULL
           AND CASE
                 WHEN cardinality(h.student_ids) > 0
                 THEN NOT EXISTS (
                   SELECT 1 FROM unnest(h.student_ids) AS k(id) WHERE NOT public._clip_child_ok(k.id)
                 )
                 ELSE l.all_class_children_ok
               END
         ORDER BY l.date DESC, (p_student = ANY (h.student_ids)) DESC, h.created_at;
      $body$;
    $fn$;
    REVOKE ALL ON FUNCTION public._lesson_report_clips(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
  END IF;
END
$clips$;

COMMIT;
