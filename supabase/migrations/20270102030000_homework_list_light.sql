-- The homework list without the homeworks' full text (2 Jan 2027).
--
-- get_student_homeworks sends every homework's whole `body` in every call. Nine old ones hold pictures pasted as
-- text, one about 5 MB; on 31 Dec 2026 32 of 59 calls in 85 minutes ran into the time limit.
--
--   get_student_homework_list(child)           the same homeworks, in the same order, for the same people; instead of
--                                              `body`: `has_body` and `body_preview` (plain text, 200 characters).
--   get_homework_body(child, homework)         the text of ONE homework that child may see, when it is opened.
--
-- The preview reads only the first 4,000 characters of the text: a homework that begins with a big pasted picture
-- has no preview, and the picture is never unpacked for a list.
-- get_student_homeworks stays for pages that are still open in people's browsers. No homework is changed.
--
-- scripts/pgtest/homework-list-light.test.mjs. Idempotent.

-- Who may read a child's homework: exactly the checks inside get_student_homeworks (20261122150000).
CREATE OR REPLACE FUNCTION public.homework__may_read(p_student_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (SELECT 1 FROM enrollments e JOIN sessions s ON s.class_id = e.class_id JOIN teachers t ON t.id = s.teacher_id
                WHERE e.student_id = p_student_id AND t.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND linked_user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM students s JOIN families f ON f.id = s.family_id
                WHERE s.id = p_student_id AND f.primary_user_id = auth.uid()));
$$;

-- The start of a homework's text as one plain line: no tags, no pictures.
CREATE OR REPLACE FUNCTION public.homework__preview(p_body text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT left(btrim(regexp_replace(
           replace(replace(replace(replace(replace(replace(
             regexp_replace(substr(p_body, 1, 4000), '<[^>]*(>|$)', ' ', 'g'),
             '&nbsp;', ' '), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&'),
           '\s+', ' ', 'g')), 200);
$$;

CREATE OR REPLACE FUNCTION public.get_student_homework_list(p_student_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.homework__may_read(p_student_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  RETURN jsonb_build_object(
    'homeworks', COALESCE((
      SELECT jsonb_agg(hw_row ORDER BY hw_row->>'created_at' DESC)
      FROM (
        SELECT jsonb_build_object(
          'id', h.id,
          'class_id', h.class_id,
          'title', h.title,
          'has_body', COALESCE(octet_length(h.body), 0) > 0,
          'body_preview', COALESCE(public.homework__preview(h.body), ''),
          'due_date', h.due_date,
          'created_by', h.created_by,
          'created_at', h.created_at,
          'classes', jsonb_build_object('name', c.name),
          'homework_files', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', hf.id, 'file_name', hf.file_name, 'storage_key', hf.storage_key, 'size_bytes', hf.size_bytes))
            FROM homework_files hf WHERE hf.homework_id = h.id
          ), '[]'::jsonb)
        ) AS hw_row
        FROM homeworks h
        JOIN classes c ON c.id = h.class_id
        WHERE h.class_id IN (SELECT e.class_id FROM enrollments e WHERE e.student_id = p_student_id AND e.end_date IS NULL)
          AND public.homework_is_for(h.student_ids, p_student_id)
      ) sub
    ), '[]'::jsonb),
    'submissions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', hs.id,
        'homework_id', hs.homework_id,
        'student_id', hs.student_id,
        'status', hs.status,
        'grade', hs.grade,
        'teacher_feedback', hs.teacher_feedback,
        'submission_text', hs.submission_text,
        'file_name', hs.file_name,
        'storage_key', hs.storage_key,
        'submitted_at', hs.submitted_at,
        'graded_at', hs.graded_at,
        'celebration_seen_at', hs.celebration_seen_at
      ))
      FROM homework_submissions hs WHERE hs.student_id = p_student_id
    ), '[]'::jsonb));
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_homework_body(p_student_id uuid, p_homework_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v jsonb;
BEGIN
  IF NOT public.homework__may_read(p_student_id) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  SELECT jsonb_build_object('id', h.id, 'class_id', h.class_id, 'due_date', h.due_date, 'body', h.body) INTO v
    FROM homeworks h
   WHERE h.id = p_homework_id
     AND h.class_id IN (SELECT e.class_id FROM enrollments e WHERE e.student_id = p_student_id AND e.end_date IS NULL)
     AND public.homework_is_for(h.student_ids, p_student_id);
  IF v IS NULL THEN
    RAISE EXCEPTION 'Access denied';
  END IF;
  RETURN v;
END;
$function$;

REVOKE ALL ON FUNCTION public.homework__may_read(uuid), public.homework__preview(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_student_homework_list(uuid), public.get_homework_body(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_homework_list(uuid), public.get_homework_body(uuid, uuid) TO authenticated, service_role;
