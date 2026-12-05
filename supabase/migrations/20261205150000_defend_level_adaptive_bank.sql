-- Defend My Level: an adaptive test on a reviewed question bank (owner, 5 Dec 2026)
-- ==================================================================================
-- Before: cefr-defense had GPT-4o write three stages of questions while the
-- child waited, and moved a level up or down on 75% / 37.5%. Nothing told how
-- hard a question really was.
--
-- Now (the method behind the GRE, the Duolingo English Test and PTE): a BANK
-- of questions written once, each checked by a teacher, each with a difficulty
-- on one Rasch (IRT) scale. The test asks one question at a time, re-estimates
-- the child's ability after every answer, picks the most informative next
-- question, and stops when it is sure (supabase/functions/_lib/cat-engine.ts).
-- Writing stays: two short tasks, banded on a CEFR rubric, confirmed by a
-- teacher like every level.
--
-- 1. defense_items: the bank. MCQ (grammar, vocabulary, reading, listening)
--    and writing tasks. `difficulty` is in logits; it starts at the prior its
--    CEFR level gives (`difficulty_prior`) and is re-measured from children's
--    answers. Status: draft (made, not checked) -> live (used and scored) or
--    pretest (asked unscored, to measure it) -> retired. ANSWER KEYS: no
--    student or family policy; staff read through cefr-defense.
-- 2. defense_item_responses: every answer, one row per test and item. The
--    child's final ability is copied in when the test is graded (theta_final):
--    that is what calibration reads.
-- 3. cefr_defense_tests.engine ('mst' the old stages, 'cat' the new test) and
--    cat_state (the running estimate, the questions asked; never sent to a
--    child). Old tests keep working as they were.
-- 4. defense_calibration_runs: one row per re-measurement, for the record.
--
-- Writes all go through cefr-defense (service role), which checks the caller.
-- Policies here are for reading: admins all; a teacher may read the bank
-- (it holds no child data) and nothing else.

CREATE TABLE IF NOT EXISTS public.defense_items (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind               text NOT NULL DEFAULT 'mcq' CHECK (kind IN ('mcq','writing')),
  skill              text NOT NULL CHECK (skill IN ('grammar','vocabulary','reading','listening','writing')),
  cefr_level         text NOT NULL CHECK (cefr_level IN ('Pre-A1','A1','A2','B1','B2','C1')),
  descriptor         text CHECK (descriptor IS NULL OR length(descriptor) <= 400),
  passage            text CHECK (passage IS NULL OR length(passage) <= 2000),
  audio_script       text CHECK (audio_script IS NULL OR length(audio_script) <= 2000),
  prompt             text NOT NULL CHECK (length(btrim(prompt)) BETWEEN 1 AND 1000),
  options            jsonb,
  correct_index      int,
  explanation        text CHECK (explanation IS NULL OR length(explanation) <= 1000),
  expected_words     int CHECK (expected_words IS NULL OR expected_words BETWEEN 5 AND 400),
  difficulty         numeric NOT NULL,
  difficulty_prior   numeric NOT NULL,
  difficulty_se      numeric,
  calibration_n      int NOT NULL DEFAULT 0,
  calibrated_at      timestamptz,
  fit                jsonb,
  needs_review       boolean NOT NULL DEFAULT false,
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pretest','live','retired')),
  source             text NOT NULL DEFAULT 'ai_draft' CHECK (source IN ('ai_draft','teacher')),
  review_note        text CHECK (review_note IS NULL OR length(review_note) <= 300),
  created_by         uuid,
  reviewed_by        uuid,
  reviewed_at        timestamptz,
  content_changed_at timestamptz NOT NULL DEFAULT now(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  -- A multiple-choice question has four options and one key; a writing task has neither.
  CONSTRAINT defense_items_shape CHECK (
    (kind = 'mcq' AND skill <> 'writing'
      AND jsonb_typeof(options) = 'array' AND jsonb_array_length(options) = 4
      AND correct_index BETWEEN 0 AND 3)
    OR (kind = 'writing' AND skill = 'writing' AND options IS NULL AND correct_index IS NULL)
  ),
  -- A listening question is something to hear.
  CONSTRAINT defense_items_listening CHECK (skill <> 'listening' OR length(btrim(coalesce(audio_script, ''))) > 0),
  -- Only a teacher's review makes a question count.
  CONSTRAINT defense_items_reviewed CHECK (status IN ('draft','retired') OR reviewed_by IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_defense_items_pick ON public.defense_items(kind, status, cefr_level, skill);

CREATE TABLE IF NOT EXISTS public.defense_item_responses (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id      uuid NOT NULL REFERENCES public.cefr_defense_tests(id) ON DELETE CASCADE,
  student_id   uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  item_id      uuid NOT NULL REFERENCES public.defense_items(id) ON DELETE CASCADE,
  seq          int NOT NULL CHECK (seq BETWEEN 1 AND 200),
  scored       boolean NOT NULL,
  answer       int CHECK (answer IS NULL OR answer BETWEEN 0 AND 3),
  correct      boolean NOT NULL,
  theta_before numeric,
  theta_final  numeric,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (test_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_defense_item_responses_item ON public.defense_item_responses(item_id) WHERE theta_final IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_defense_item_responses_student ON public.defense_item_responses(student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.defense_calibration_runs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_by        uuid,
  trigger       text NOT NULL CHECK (trigger IN ('manual','after_test')),
  items_updated int NOT NULL DEFAULT 0,
  promoted      int NOT NULL DEFAULT 0,
  flagged       int NOT NULL DEFAULT 0,
  shift         numeric,
  agreement     jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cefr_defense_tests
  ADD COLUMN IF NOT EXISTS engine    text NOT NULL DEFAULT 'mst',
  ADD COLUMN IF NOT EXISTS cat_state jsonb;

DO $$ BEGIN
  ALTER TABLE public.cefr_defense_tests ADD CONSTRAINT cefr_defense_tests_engine CHECK (engine IN ('mst','cat'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.defense_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.defense_item_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.defense_calibration_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS defense_items_admin_all ON public.defense_items;
CREATE POLICY defense_items_admin_all ON public.defense_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- The bank is the school's questions, not a child's record: a teacher may read
-- it. Answer keys are in it, so never a student or family policy.
DROP POLICY IF EXISTS defense_items_teacher_read ON public.defense_items;
CREATE POLICY defense_items_teacher_read ON public.defense_items
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'teacher'));

DROP POLICY IF EXISTS defense_item_responses_admin_read ON public.defense_item_responses;
CREATE POLICY defense_item_responses_admin_read ON public.defense_item_responses
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS defense_calibration_runs_admin_read ON public.defense_calibration_runs;
CREATE POLICY defense_calibration_runs_admin_read ON public.defense_calibration_runs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Explicit grants: 20260712023825 revoked the defaults on public.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.defense_items TO authenticated;
GRANT SELECT ON public.defense_item_responses TO authenticated;
GRANT SELECT ON public.defense_calibration_runs TO authenticated;
GRANT ALL ON public.defense_items TO service_role;
GRANT ALL ON public.defense_item_responses TO service_role;
GRANT ALL ON public.defense_calibration_runs TO service_role;
