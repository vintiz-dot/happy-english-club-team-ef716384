-- Defend My Level: Gold-Standard Proctoring & Teacher Live Stage Monitor
-- ======================================================================
-- Tracks real-time student progress (current stage, question, skill, focus)
-- and integrity events (window minimize / tab switch, window blur, blocked
-- paste attempts, copy attempts, right-click / devtools shortcuts, fullscreen
-- exits) during active CEFR Level Defence tests.
--
-- Security & Privacy:
--   - Staff-only reads: admins see all; teachers see ONLY their own classes
--     (is_teacher_of_class / can_view_student).
--   - Students and families have NO direct SELECT/INSERT/UPDATE/DELETE access
--     on proctor events — students emit telemetry exclusively through the
--     `cefr-defense` edge function (`proctor_event`), which verifies ownership
--     of an active (ungraded) test.

-- 1. Live stage & integrity summary columns on cefr_defense_tests
ALTER TABLE public.cefr_defense_tests
  ADD COLUMN IF NOT EXISTS live_stage_label TEXT,
  ADD COLUMN IF NOT EXISTS live_phase TEXT,
  ADD COLUMN IF NOT EXISTS live_question_num INT,
  ADD COLUMN IF NOT EXISTS live_skill TEXT,
  ADD COLUMN IF NOT EXISTS live_focused BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS live_last_seen_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS proctor_flag_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS proctor_paste_count INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS proctor_away_count INT NOT NULL DEFAULT 0;

-- 2. Detailed timestamped proctoring event log (staff-only)
CREATE TABLE IF NOT EXISTS public.cefr_defense_proctor_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.cefr_defense_tests(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'tab_switch',
      'window_blur',
      'paste_attempt',
      'copy_attempt',
      'context_menu',
      'devtools_shortcut',
      'fullscreen_exit',
      'session_start'
    )
  ),
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'high')),
  stage_label TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  acknowledged_by UUID,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_defense_proctor_events_test
  ON public.cefr_defense_proctor_events(test_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_defense_proctor_events_class
  ON public.cefr_defense_proctor_events(class_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_defense_proctor_events_unack
  ON public.cefr_defense_proctor_events(test_id)
  WHERE acknowledged_at IS NULL;

-- Explicit grants (required because 20260712023825 revoked public defaults)
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cefr_defense_proctor_events TO authenticated;
GRANT ALL ON public.cefr_defense_proctor_events TO service_role;

ALTER TABLE public.cefr_defense_proctor_events ENABLE ROW LEVEL SECURITY;

-- Admins: full access
CREATE POLICY "admins_all_defense_proctor_events"
  ON public.cefr_defense_proctor_events
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Teachers: read & acknowledge events ONLY for children in their own classes
CREATE POLICY "teachers_select_class_defense_proctor_events"
  ON public.cefr_defense_proctor_events
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'teacher')
    AND (
      (class_id IS NOT NULL AND public.is_teacher_of_class(auth.uid(), class_id))
      OR public.can_view_student(auth.uid(), student_id)
    )
  );

CREATE POLICY "teachers_ack_class_defense_proctor_events"
  ON public.cefr_defense_proctor_events
  FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'teacher')
    AND (
      (class_id IS NOT NULL AND public.is_teacher_of_class(auth.uid(), class_id))
      OR public.can_view_student(auth.uid(), student_id)
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'teacher')
    AND (
      (class_id IS NOT NULL AND public.is_teacher_of_class(auth.uid(), class_id))
      OR public.can_view_student(auth.uid(), student_id)
    )
  );

-- Enable live push updates for the Teacher Live Monitor (idempotent)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.cefr_defense_proctor_events;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.cefr_defense_tests;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
