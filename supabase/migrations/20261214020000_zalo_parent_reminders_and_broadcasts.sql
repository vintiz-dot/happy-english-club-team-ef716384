-- Pre-class homework & parent-help quick check, 2-hour pre-class Zalo Bot reminders,
-- and Admin custom Zalo Bot parent broadcasts (owner, 14 Dec 2026).
--
-- Safety defaults:
--   - zalo_preclass_settings.enabled defaults to FALSE so nothing texts parents automatically
--     until the owner explicitly switches it on.
--   - All tables enable RLS with explicit authenticated/service_role grants; students and families
--     cannot read staff homework check notes or broadcast logs directly.

-- 1. Quick pre-class homework & parent-help check per (session, student)
CREATE TABLE IF NOT EXISTS public.preclass_homework_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  homework_status text NOT NULL DEFAULT 'unknown'
    CHECK (homework_status IN ('done', 'partial', 'not_done', 'unknown')),
  needs_parent_help boolean NOT NULL DEFAULT false,
  parent_help_note text CHECK (parent_help_note IS NULL OR length(parent_help_note) <= 300),
  checked_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT preclass_homework_checks_once UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_preclass_hw_checks_session
  ON public.preclass_homework_checks (session_id);

ALTER TABLE public.preclass_homework_checks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS preclass_hw_checks_admin_all ON public.preclass_homework_checks;
CREATE POLICY preclass_hw_checks_admin_all ON public.preclass_homework_checks
  FOR ALL TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false))
  WITH CHECK (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));

DROP POLICY IF EXISTS preclass_hw_checks_teacher_class ON public.preclass_homework_checks;
CREATE POLICY preclass_hw_checks_teacher_class ON public.preclass_homework_checks
  FOR ALL TO authenticated
  USING (
    COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false)
    AND EXISTS (
      SELECT 1 FROM public.sessions s
       WHERE s.id = preclass_homework_checks.session_id
         AND public.is_teacher_of_class(auth.uid(), s.class_id)
    )
  )
  WITH CHECK (
    COALESCE(public.has_role(auth.uid(), 'teacher'::public.app_role), false)
    AND EXISTS (
      SELECT 1 FROM public.sessions s
       WHERE s.id = preclass_homework_checks.session_id
         AND public.is_teacher_of_class(auth.uid(), s.class_id)
    )
  );

REVOKE ALL ON public.preclass_homework_checks FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.preclass_homework_checks TO authenticated;
GRANT ALL ON public.preclass_homework_checks TO service_role;

-- 2. Pre-class automatic reminder settings (singleton; OFF by default until owner enables)
CREATE TABLE IF NOT EXISTS public.zalo_preclass_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT false,
  hours_before integer NOT NULL DEFAULT 2 CHECK (hours_before BETWEEN 1 AND 6),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.zalo_preclass_settings (id, enabled, hours_before)
VALUES (1, false, 2) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.zalo_preclass_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_preclass_settings_admin_read ON public.zalo_preclass_settings;
CREATE POLICY zalo_preclass_settings_admin_read ON public.zalo_preclass_settings
  FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));

REVOKE ALL ON public.zalo_preclass_settings FROM anon;
GRANT SELECT ON public.zalo_preclass_settings TO authenticated;
GRANT ALL ON public.zalo_preclass_settings TO service_role;

-- 3. Queue & history of 2-hour pre-class Zalo reminders (at most 1 per student per session)
CREATE TABLE IF NOT EXISTS public.zalo_preclass_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'waiting'
    CHECK (state IN ('waiting', 'sending', 'sent', 'failed', 'skipped')),
  homework_status text NOT NULL DEFAULT 'unknown'
    CHECK (homework_status IN ('done', 'partial', 'not_done', 'unknown')),
  needs_parent_help boolean NOT NULL DEFAULT false,
  parent_help_note text CHECK (parent_help_note IS NULL OR length(parent_help_note) <= 300),
  message_text text,
  sent_count integer NOT NULL DEFAULT 0,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  CONSTRAINT zalo_preclass_sends_once UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_zalo_preclass_sends_state
  ON public.zalo_preclass_sends (state, created_at);

ALTER TABLE public.zalo_preclass_sends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_preclass_sends_admin_read ON public.zalo_preclass_sends;
CREATE POLICY zalo_preclass_sends_admin_read ON public.zalo_preclass_sends
  FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));

REVOKE ALL ON public.zalo_preclass_sends FROM anon;
GRANT SELECT ON public.zalo_preclass_sends TO authenticated;
GRANT ALL ON public.zalo_preclass_sends TO service_role;

-- 4. Custom admin Zalo Bot broadcasts from the Announcements section
CREATE TABLE IF NOT EXISTS public.zalo_custom_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text CHECK (title IS NULL OR length(title) <= 140),
  message_text text NOT NULL CHECK (length(trim(message_text)) BETWEEN 1 AND 2000),
  target_scope text NOT NULL DEFAULT 'all' CHECK (target_scope IN ('all', 'classes', 'families', 'students', 'filtered')),
  target_class_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  target_family_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  target_student_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  filter_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  filter_summary text CHECK (filter_summary IS NULL OR length(filter_summary) <= 300),
  recipient_chats integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  is_test boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sending', 'sent', 'partial', 'failed')),
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_zalo_custom_broadcasts_at
  ON public.zalo_custom_broadcasts (created_at DESC);

ALTER TABLE public.zalo_custom_broadcasts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_custom_broadcasts_admin_read ON public.zalo_custom_broadcasts;
CREATE POLICY zalo_custom_broadcasts_admin_read ON public.zalo_custom_broadcasts
  FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));

REVOKE ALL ON public.zalo_custom_broadcasts FROM anon;
GRANT SELECT ON public.zalo_custom_broadcasts TO authenticated;
GRANT ALL ON public.zalo_custom_broadcasts TO service_role;

-- 5. Admin RPCs for toggling automatic 2-hour reminders
CREATE OR REPLACE FUNCTION public.zalo_preclass_settings_set(
  p_enabled boolean DEFAULT NULL,
  p_hours_before integer DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can change pre-class reminder settings' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_hours_before IS NOT NULL AND p_hours_before NOT BETWEEN 1 AND 6 THEN
    RAISE EXCEPTION 'Hours before class must be between 1 and 6' USING ERRCODE = '22023';
  END IF;
  UPDATE public.zalo_preclass_settings
     SET enabled = COALESCE(p_enabled, enabled),
         hours_before = COALESCE(p_hours_before, hours_before),
         updated_at = now()
   WHERE id = 1;
  RETURN (SELECT jsonb_build_object('enabled', enabled, 'hours_before', hours_before, 'updated_at', updated_at)
            FROM public.zalo_preclass_settings WHERE id = 1);
END $f$;
REVOKE ALL ON FUNCTION public.zalo_preclass_settings_set(boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_preclass_settings_set(boolean, integer) TO authenticated;

-- 6. Queue due 2-hour pre-class reminders (called by 10-min cron or admin manual send)
CREATE OR REPLACE FUNCTION public.zalo_preclass_queue_due(p_session_id uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_enabled boolean;
  v_hours integer;
  v_now_hanoi timestamp := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh');
  v_today date := v_now_hanoi::date;
  v_queued integer := 0;
BEGIN
  SELECT enabled, hours_before INTO v_enabled, v_hours FROM public.zalo_preclass_settings WHERE id = 1;
  IF p_session_id IS NULL AND NOT COALESCE(v_enabled, false) THEN
    RETURN 0;
  END IF;

  INSERT INTO public.zalo_preclass_sends (
    session_id, student_id, state, homework_status, needs_parent_help, parent_help_note
  )
  SELECT
    s.id,
    e.student_id,
    'waiting',
    COALESCE(
      chk.homework_status,
      CASE WHEN EXISTS (
        SELECT 1 FROM public.homework_submissions hs
         WHERE hs.student_id = e.student_id
           AND hs.submitted_at >= now() - interval '7 days'
      ) THEN 'done' ELSE 'unknown' END
    ),
    COALESCE(chk.needs_parent_help, false),
    chk.parent_help_note
  FROM public.sessions s
  JOIN public.enrollments e
    ON e.class_id = s.class_id
   AND e.start_date <= s.date
   AND (e.end_date IS NULL OR e.end_date >= s.date)
  JOIN public.students st
    ON st.id = e.student_id
   AND st.is_active = true
  LEFT JOIN public.preclass_homework_checks chk
    ON chk.session_id = s.id AND chk.student_id = e.student_id
  WHERE s.status <> 'Canceled'
    AND (
      (p_session_id IS NOT NULL AND s.id = p_session_id)
      OR (
        p_session_id IS NULL
        AND s.date = v_today
        AND (s.date + s.start_time) > v_now_hanoi + interval '15 minutes'
        AND (s.date + s.start_time) <= v_now_hanoi + make_interval(hours => COALESCE(v_hours, 2))
      )
    )
    AND EXISTS (
      SELECT 1
        FROM public.zalo_bot_links l
        JOIN public.zalo_bot_chats c ON c.id = l.chat
       WHERE l.student_id = e.student_id
         AND c.blocked_at IS NULL
    )
  ON CONFLICT ON CONSTRAINT zalo_preclass_sends_once DO NOTHING;

  GET DIAGNOSTICS v_queued = ROW_COUNT;
  RETURN v_queued;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_preclass_queue_due(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_preclass_queue_due(uuid) TO service_role;

-- 7. Schedule 10-minute tick in pg_cron (skipped gracefully in local pgtest without pg_cron)
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'zalo preclass reminders: pg_cron, pg_net or schedule_runner missing - no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('zalo-preclass-reminders'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'zalo-preclass-reminders',
    '*/10 * * * *',
    $cmd$
    DO $inner$
    DECLARE v_n integer;
    BEGIN
      v_n := public.zalo_preclass_queue_due(NULL);
      IF v_n > 0 OR EXISTS (SELECT 1 FROM public.zalo_preclass_sends WHERE state = 'waiting' LIMIT 1) THEN
        PERFORM net.http_post(
          url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/zalo-bot',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
            'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
            'x-schedule-runner-secret', (SELECT token FROM public.schedule_runner WHERE id = 1)),
          body := '{"action":"run"}'::jsonb,
          timeout_milliseconds := 60000);
      END IF;
    END $inner$;
    $cmd$);
END $do$;
