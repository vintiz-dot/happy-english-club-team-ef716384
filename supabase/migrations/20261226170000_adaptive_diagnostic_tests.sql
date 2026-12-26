-- Adaptive Diagnostic Test for New Students (26 Dec 2026)
-- =======================================================
-- Builds an adaptive placement / diagnostic workflow on top of Defend My Level's
-- reviewed Rasch (IRT) question bank (`public.defense_items`, 20261205150000).
--
-- Two entry paths for new students:
--   1. Shareable 1-time link (`/diagnostic/:token`) for prospective or walk-in
--      children before they have a student login (linkable to a `students` row
--      at creation or afterwards).
--   2. Signed-in student portal (`/student/diagnostic` and surfaced on
--      `/student/defend-level`) for newly created `students` who do not yet
--      have a working level or class.
--
-- Security & Privacy (S1 + 20261117151000 / 20261117152000):
--   - No student, family, or anon RLS policy on `cefr_diagnostic_tests` or
--     `cefr_diagnostic_item_responses`: `cat_state`, `result`, answer keys,
--     ability estimates, and AI writing commentary are staff-only.
--   - Teachers read only diagnostics scoped to students/classes they teach
--     (`can_view_student_in_class` / `is_teacher_of_class`), never by
--     `created_by` or bare role. Admins manage all diagnostics (including
--     unlinked prospective / walk-in candidates).
--   - Any CEFR point produced by a diagnostic test is stored as a staff-only
--     draft (`source = 'diagnostic_test'`) in `public.cefr_assessment_drafts`
--     and guarded by `cefr_model_point_guard`; it reaches `cefr_assessments`,
--     the growth chart, the child, and the family ONLY when staff approve it
--     via `approve_cefr_draft`.

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ---------------------------------------------------------------- 0 preflight
DO $preflight$
BEGIN
  IF to_regclass('public.defense_items') IS NULL
     OR to_regclass('public.cefr_assessments') IS NULL
     OR to_regclass('public.cefr_assessment_drafts') IS NULL
     OR to_regprocedure('public.has_role(uuid, public.app_role)') IS NULL
     OR to_regprocedure('public.is_teacher_of_class(uuid, uuid)') IS NULL
     OR to_regprocedure('public.can_view_student_in_class(uuid, uuid)') IS NULL
     OR to_regprocedure('public.approve_cefr_draft(uuid, text)') IS NULL THEN
    RAISE EXCEPTION 'adaptive diagnostic tests: requires defense_items (20261205150000), cefr_assessment_drafts (20261117151000), and S1 auth helpers installed first';
  END IF;
END
$preflight$;

-- ---------------------------------------------------------------- 1 widen CEFR draft & published source checks
ALTER TABLE public.cefr_assessments DROP CONSTRAINT IF EXISTS cefr_assessments_source_check;
ALTER TABLE public.cefr_assessments ADD CONSTRAINT cefr_assessments_source_check
  CHECK (source IN (
    'ai_report',
    'transcript',
    'manual',
    'vocab_analysis',
    'exam',
    'level_defense_evidence',
    'level_defense_test',
    'diagnostic_test'
  ));

ALTER TABLE public.cefr_assessment_drafts DROP CONSTRAINT IF EXISTS cefr_assessment_drafts_source_check;
ALTER TABLE public.cefr_assessment_drafts ADD CONSTRAINT cefr_assessment_drafts_source_check
  CHECK (source IN (
    'ai_report',
    'level_defense_evidence',
    'level_defense_test',
    'diagnostic_test'
  ));

CREATE OR REPLACE FUNCTION public.cefr_point_is_model_made(_source text, _source_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT coalesce(_source IN ('level_defense_evidence', 'level_defense_test', 'diagnostic_test'), false)
      OR (_source = 'ai_report' AND _source_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM public.student_reports r WHERE r.id = _source_id))
$function$;

REVOKE EXECUTE ON FUNCTION public.cefr_point_is_model_made(text, uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.cefr_model_point_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $function$
BEGIN
  IF current_user IN ('anon', 'authenticated', 'service_role')
     AND (TG_OP = 'INSERT' OR NEW.source IS DISTINCT FROM OLD.source OR NEW.source_id IS DISTINCT FROM OLD.source_id)
     AND NEW.source IN ('ai_report', 'level_defense_evidence', 'level_defense_test', 'diagnostic_test') THEN
    RAISE EXCEPTION 'A CEFR level a model made is a draft until a teacher approves it (cefr_assessment_drafts, approve_cefr_draft)'
      USING ERRCODE = '42501', HINT = 'CEFR_MODEL_DRAFT';
  END IF;
  RETURN NEW;
END
$function$;

-- ---------------------------------------------------------------- 2 diagnostic tests & item responses
CREATE TABLE IF NOT EXISTS public.cefr_diagnostic_tests (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id           uuid REFERENCES public.students(id) ON DELETE SET NULL,
  class_id             uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  website_signup_id    uuid,
  candidate_name       text NOT NULL CHECK (length(btrim(candidate_name)) BETWEEN 1 AND 200),
  candidate_age        int CHECK (candidate_age IS NULL OR candidate_age BETWEEN 3 AND 25),
  school_grade         int CHECK (school_grade IS NULL OR school_grade BETWEEN 1 AND 12),
  parent_contact       text CHECK (parent_contact IS NULL OR length(parent_contact) <= 300),
  staff_note           text CHECK (staff_note IS NULL OR length(staff_note) <= 500),
  welcome_note         text CHECK (welcome_note IS NULL OR length(welcome_note) <= 300),
  access_mode          text NOT NULL DEFAULT 'both' CHECK (access_mode IN ('link', 'portal', 'both')),
  invite_token         text UNIQUE CHECK (invite_token IS NULL OR invite_token ~ '^[0-9a-f]{32}$'),
  token_expires_at     timestamptz,
  token_revoked_at     timestamptz,
  include_writing      boolean NOT NULL DEFAULT true,
  start_level          text NOT NULL DEFAULT 'A2' CHECK (start_level IN ('Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1')),
  status               text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'in_progress', 'submitted', 'graded', 'cancelled')),
  cat_state            jsonb,
  writing_responses    jsonb NOT NULL DEFAULT '[]'::jsonb,
  result               jsonb,
  draft_id             uuid REFERENCES public.cefr_assessment_drafts(id) ON DELETE SET NULL,
  recommended_class_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  approved_level       text CHECK (approved_level IS NULL OR approved_level IN ('Pre-A1', 'A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C2')),
  approved_by          uuid,
  approved_at          timestamptz,
  live_stage_label     text,
  live_phase           text,
  live_question_num    int,
  live_skill           text,
  live_focused         boolean NOT NULL DEFAULT true,
  live_last_seen_at    timestamptz,
  proctor_flag_count   int NOT NULL DEFAULT 0,
  proctor_paste_count  int NOT NULL DEFAULT 0,
  proctor_away_count   int NOT NULL DEFAULT 0,
  proctor_events       jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by           uuid,
  started_at           timestamptz,
  completed_at         timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cefr_diagnostic_tests_student
  ON public.cefr_diagnostic_tests(student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cefr_diagnostic_tests_status
  ON public.cefr_diagnostic_tests(status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.cefr_diagnostic_item_responses (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  diagnostic_test_id uuid NOT NULL REFERENCES public.cefr_diagnostic_tests(id) ON DELETE CASCADE,
  student_id         uuid REFERENCES public.students(id) ON DELETE SET NULL,
  item_id            uuid NOT NULL REFERENCES public.defense_items(id) ON DELETE CASCADE,
  seq                int NOT NULL CHECK (seq BETWEEN 1 AND 200),
  scored             boolean NOT NULL,
  answer             int CHECK (answer IS NULL OR answer BETWEEN 0 AND 3),
  correct            boolean NOT NULL,
  theta_before       numeric,
  theta_final        numeric,
  created_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (diagnostic_test_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_cefr_diagnostic_item_resp_item
  ON public.cefr_diagnostic_item_responses(item_id)
  WHERE theta_final IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cefr_diagnostic_item_resp_student
  ON public.cefr_diagnostic_item_responses(student_id, created_at DESC);

-- ---------------------------------------------------------------- 3 RLS & explicit grants
ALTER TABLE public.cefr_diagnostic_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cefr_diagnostic_item_responses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.cefr_diagnostic_tests FROM PUBLIC, anon;
REVOKE ALL ON public.cefr_diagnostic_item_responses FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cefr_diagnostic_tests TO authenticated;
GRANT SELECT ON public.cefr_diagnostic_item_responses TO authenticated;
GRANT ALL ON public.cefr_diagnostic_tests TO service_role;
GRANT ALL ON public.cefr_diagnostic_item_responses TO service_role;

DROP POLICY IF EXISTS cefr_diagnostic_tests_admin_all ON public.cefr_diagnostic_tests;
CREATE POLICY cefr_diagnostic_tests_admin_all ON public.cefr_diagnostic_tests
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

-- Teachers see only diagnostics tied to students or classes they teach (never by created_by or bare role).
DROP POLICY IF EXISTS cefr_diagnostic_tests_teacher_select ON public.cefr_diagnostic_tests;
CREATE POLICY cefr_diagnostic_tests_teacher_select ON public.cefr_diagnostic_tests
  FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'teacher'::public.app_role)
    AND (
      (student_id IS NOT NULL AND public.can_view_student_in_class(student_id, auth.uid()))
      OR (class_id IS NOT NULL AND public.is_teacher_of_class(auth.uid(), class_id))
      OR (recommended_class_id IS NOT NULL AND public.is_teacher_of_class(auth.uid(), recommended_class_id))
    )
  );

DROP POLICY IF EXISTS cefr_diagnostic_item_responses_admin_read ON public.cefr_diagnostic_item_responses;
CREATE POLICY cefr_diagnostic_item_responses_admin_read ON public.cefr_diagnostic_item_responses
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role));

COMMIT;
