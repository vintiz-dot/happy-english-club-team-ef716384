-- Video homework rows stay with their own child (2 Jan 2027).
--
-- 1. video_submissions: for a family, the video, its sound and its pictures are this child's files for this homework
--    (the first two parts of the path, as the file store itself reads them). Staff of the class and the service role
--    are as before, and a row that is not changing its files is not asked.
-- 2. video_parent_links: the secret part of a parent's link is always made here, and a link stays with its child.
--    Taking a link back works as before.
--
-- Safe to run twice. Changes no existing row.

CREATE OR REPLACE FUNCTION public.video_submissions__own_file(p_path text, p_student uuid, p_homework uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT p_path IS NULL
      OR (p_path !~ '(^|/)\.{0,2}(/|$)'
          AND EXISTS (SELECT 1 FROM public.homework_video_path_ids(p_path) i
                       WHERE i.student_id = p_student AND i.homework_id = p_homework));
$$;
REVOKE ALL ON FUNCTION public.video_submissions__own_file(text, uuid, uuid) FROM PUBLIC, anon, authenticated;

-- As 20261117160200, with the block "2 Jan 2027".
CREATE OR REPLACE FUNCTION public.video_submissions_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_class uuid;
  v_type  text;
  v_staff boolean;
BEGIN
  -- N-5: the analysis counters belong to video_analysis_claim alone.
  SELECT class_id, submission_type INTO v_class, v_type
  FROM public.homeworks WHERE id = NEW.homework_id;
  IF v_class IS NULL THEN
    RAISE EXCEPTION 'homework % does not exist', NEW.homework_id;
  END IF;
  IF v_type IS DISTINCT FROM 'video' THEN
    RAISE EXCEPTION 'homework % is not a video homework', NEW.homework_id;
  END IF;

  NEW.class_id := v_class;
  NEW.updated_at := now();
  v_staff := public.video_staff_for_class(v_class);

  -- 2 Jan 2027: what a family saves names this child's own files for this homework, and this child's own hand-in.
  -- Only what is new or changed is asked about, so an older row can still be saved as it is.
  IF NOT v_staff THEN
    IF (TG_OP = 'INSERT' OR NEW.video_path IS DISTINCT FROM OLD.video_path)
         AND NOT public.video_submissions__own_file(NEW.video_path, NEW.student_id, NEW.homework_id)
       OR (TG_OP = 'INSERT' OR NEW.audio_path IS DISTINCT FROM OLD.audio_path)
         AND NOT public.video_submissions__own_file(NEW.audio_path, NEW.student_id, NEW.homework_id)
       OR (TG_OP = 'INSERT' OR NEW.frame_paths IS DISTINCT FROM OLD.frame_paths)
         AND EXISTS (SELECT 1 FROM unnest(NEW.frame_paths) f
                      WHERE NOT public.video_submissions__own_file(f, NEW.student_id, NEW.homework_id)) THEN
      RAISE EXCEPTION 'a video submission keeps its own child''s files for its own homework' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NEW.homework_submission_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.homework_submission_id IS DISTINCT FROM OLD.homework_submission_id)
       AND NOT EXISTS (SELECT 1 FROM public.homework_submissions hs
                        WHERE hs.id = NEW.homework_submission_id
                          AND hs.student_id = NEW.student_id AND hs.homework_id = NEW.homework_id) THEN
      NEW.homework_submission_id := NULL; -- the approval finds or makes the right one
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.submitted_by := COALESCE(NEW.submitted_by, auth.uid());
    IF NOT v_staff THEN
      NEW.status := 'uploaded';
      NEW.attempt := 1;
      NEW.error := NULL;
      NEW.processing_stage := NULL;
      NEW.teacher_note := NULL;
    END IF;
    -- Nobody signed in sets a counter, staff included.
    IF auth.uid() IS NOT NULL THEN
      NEW.analysis_runs := 0;
      NEW.analysis_take_runs := 0;
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.homework_id <> OLD.homework_id OR NEW.student_id <> OLD.student_id THEN
    RAISE EXCEPTION 'a video submission cannot be moved to another homework or child';
  END IF;

  -- Review M-1: no approval while a new AI draft is being made (the run
  -- would otherwise land on top of it). approve_video_feedback's last step
  -- is this update, so the whole approval - grade, points, gaps, scores -
  -- rolls back. A run stuck for 15 minutes no longer holds it up.
  IF OLD.status = 'processing' AND NEW.status = 'approved'
     AND OLD.updated_at > now() - interval '15 minutes' THEN
    RAISE EXCEPTION 'A new AI draft is being made for this video. Approve it once the draft is ready, or restart the draft if it has been stuck for 15 minutes.';
  END IF;

  IF NEW.video_path IS DISTINCT FROM OLD.video_path THEN
    -- A re-record. Allowed until a teacher has approved it.
    IF OLD.status = 'approved' AND NOT v_staff THEN
      RAISE EXCEPTION 'this video has already been approved by the teacher';
    END IF;
    NEW.attempt := OLD.attempt + 1;
    NEW.status := 'uploaded';
    NEW.error := NULL;
    NEW.processing_stage := NULL;
    NEW.processed_at := NULL;
    NEW.submitted_at := now();
    NEW.submitted_by := COALESCE(auth.uid(), OLD.submitted_by);
    -- A new take may be analysed again; the submission's total stands.
    NEW.analysis_take_runs := 0;
    NEW.analysis_runs := OLD.analysis_runs;
    RETURN NEW;
  END IF;

  IF NOT v_staff THEN
    NEW.status := OLD.status;
    NEW.error := OLD.error;
    NEW.processing_stage := OLD.processing_stage;
    NEW.teacher_note := OLD.teacher_note;
    NEW.attempt := OLD.attempt;
    NEW.processed_at := OLD.processed_at;
    -- Pronunciation can be added only while the AI has not yet run on it.
    IF OLD.status NOT IN ('uploaded', 'failed') THEN
      NEW.pronunciation := OLD.pronunciation;
    END IF;
  END IF;
  -- Only the claim (service role, no auth.uid()) moves the counters: not a
  -- family, and not a teacher through the staff policy either.
  IF auth.uid() IS NOT NULL THEN
    NEW.analysis_runs := OLD.analysis_runs;
    NEW.analysis_take_runs := OLD.analysis_take_runs;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.video_submissions_guard() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.video_parent_links__guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF; -- the service role and the database's own work
  IF TG_OP = 'INSERT' THEN
    NEW.token := encode(extensions.gen_random_bytes(24), 'hex');
    NEW.created_by := auth.uid();
  ELSIF NEW.token IS DISTINCT FROM OLD.token OR NEW.student_id IS DISTINCT FROM OLD.student_id THEN
    RAISE EXCEPTION 'A parent link stays with its child. Take it back and make a new one.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.video_parent_links__guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS video_parent_links_guard ON public.video_parent_links;
CREATE TRIGGER video_parent_links_guard BEFORE INSERT OR UPDATE ON public.video_parent_links
  FOR EACH ROW EXECUTE FUNCTION public.video_parent_links__guard();
