-- Cap automatic overnight lesson-report draft builds at 2 per lesson per Hanoi day,
-- and tighten total daily cap from 15 down to 8 (owner, 15 Dec 2026: "prevent overnight
-- rebuilds from costing me so much tokens").
--
-- Why: on 14-15 Dec 2026 Venus (14 Dec) hit Supabase's 150 s wall-clock kill 5 times in a
-- row, and the lesson monitor's follow-up loop retried every 12 minutes until hitting the
-- 6-build daily cap, billing ~640k input + ~128k output Opus tokens on one lesson.
-- Separating automatic (`p_auto = true`, from the lesson monitor) from manual teacher clicks:
--   - Automatic builds: hard-capped at 2 per lesson per Hanoi day (1 initial + at most 1 retry/update).
--   - Total builds: capped at 8 per lesson per Hanoi day (so teachers still have room for manual
--     rebuilds / child-part refreshes after naming voices, without unbounded overnight token burn).

ALTER TABLE public.lesson_report_drafts
  ADD COLUMN IF NOT EXISTS auto_runs_today integer NOT NULL DEFAULT 0;

DROP FUNCTION IF EXISTS public.lesson_report_claim(uuid, boolean);

CREATE OR REPLACE FUNCTION public.lesson_report_claim(
  p_session uuid,
  p_redo boolean DEFAULT false,
  p_auto boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_class uuid;
  d public.lesson_report_drafts;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_is_auto boolean := COALESCE(p_auto, false);
  v_runs_today integer;
  v_auto_today integer;
BEGIN
  IF NOT public.lesson_report_teacher_can(p_session) THEN
    RAISE EXCEPTION 'Only a teacher of this class or an admin can build its lesson report' USING ERRCODE = '42501';
  END IF;
  SELECT class_id INTO v_class FROM public.sessions WHERE id = p_session;
  IF EXISTS (SELECT 1 FROM public.lesson_reports r WHERE r.session_id = p_session) AND NOT COALESCE(p_redo, false) THEN
    RAISE EXCEPTION 'This lesson''s report is already approved' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO d FROM public.lesson_report_drafts WHERE session_id = p_session FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.lesson_report_drafts (session_id, class_id, started_by, runs_today, auto_runs_today, runs_day)
    VALUES (p_session, v_class, auth.uid(), 1, CASE WHEN v_is_auto THEN 1 ELSE 0 END, v_today);
    RETURN 1;
  END IF;
  IF d.status = 'building' AND d.started_at > now() - interval '10 minutes' THEN
    RAISE EXCEPTION 'A draft is already being built for this lesson' USING ERRCODE = 'P0001';
  END IF;
  v_runs_today := CASE WHEN d.runs_day = v_today THEN d.runs_today ELSE 0 END;
  v_auto_today := CASE WHEN d.runs_day = v_today THEN d.auto_runs_today ELSE 0 END;
  IF v_is_auto AND v_auto_today >= 2 THEN
    RAISE EXCEPTION 'Automatic draft builds for this lesson have reached today''s limit (2)' USING ERRCODE = 'P0001';
  END IF;
  IF v_runs_today >= 8 THEN
    RAISE EXCEPTION 'This lesson''s draft has been built 8 times today' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.lesson_report_drafts SET
    status = 'building',
    run = d.run + 1,
    error = NULL,
    started_by = auth.uid(),
    started_at = now(),
    finished_at = NULL,
    runs_today = v_runs_today + 1,
    auto_runs_today = v_auto_today + CASE WHEN v_is_auto THEN 1 ELSE 0 END,
    runs_day = v_today
  WHERE session_id = p_session;
  RETURN d.run + 1;
END $function$;

REVOKE ALL ON FUNCTION public.lesson_report_claim(uuid, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_report_claim(uuid, boolean, boolean) TO authenticated;
