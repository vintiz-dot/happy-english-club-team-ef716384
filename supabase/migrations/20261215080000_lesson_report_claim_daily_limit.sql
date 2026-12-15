-- Raise lesson_report_claim daily build cap from 6 to 15 per lesson per Hanoi day (15 Dec 2026).
--
-- Why: on 15 Dec 2026 Venus (14 Dec) had 40 student classwork pages finish OCR in batches overnight,
-- triggering 6 automatic rebuilds before 04:00 Hanoi and locking the teacher out of clicking
-- "Build a new draft" or "Write the children's parts again" after naming voices in the afternoon.
-- Raising the cap to 15 keeps runaway protection while giving teachers plenty of room after
-- overnight classwork rebuilds.

CREATE OR REPLACE FUNCTION public.lesson_report_claim(p_session uuid, p_redo boolean DEFAULT false)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_class uuid;
  d public.lesson_report_drafts;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
  IF NOT public.lesson_report_teacher_can(p_session) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin can build its lesson report' USING ERRCODE = '42501';
  END IF;
  SELECT class_id INTO v_class FROM public.sessions WHERE id = p_session;
  IF EXISTS (SELECT 1 FROM public.lesson_reports r WHERE r.session_id = p_session) AND NOT p_redo THEN
    RAISE EXCEPTION 'This lesson''s report is already approved' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO d FROM public.lesson_report_drafts WHERE session_id = p_session FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.lesson_report_drafts (session_id, class_id, started_by) VALUES (p_session, v_class, auth.uid());
    RETURN 1;
  END IF;
  IF d.status = 'building' AND d.started_at > now() - interval '10 minutes' THEN
    RAISE EXCEPTION 'A draft is already being built for this lesson' USING ERRCODE = 'P0001';
  END IF;
  IF d.runs_day = v_today AND d.runs_today >= 15 THEN
    RAISE EXCEPTION 'This lesson''s draft has been built 15 times today' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.lesson_report_drafts SET
    status = 'building', run = d.run + 1, error = NULL, started_by = auth.uid(), started_at = now(), finished_at = NULL,
    runs_today = CASE WHEN d.runs_day = v_today THEN d.runs_today + 1 ELSE 1 END, runs_day = v_today
  WHERE session_id = p_session;
  RETURN d.run + 1;
END $function$;

REVOKE ALL ON FUNCTION public.lesson_report_claim(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_report_claim(uuid, boolean) TO authenticated;
