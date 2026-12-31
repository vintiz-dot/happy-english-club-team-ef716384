-- Step 11 (HEC app check, 31 Dec 2026): Fix the placement test before first use.
--
-- Fixes all three diagnostic placement faults at the database layer (alongside cefr-diagnostic):
--   1. Never say "approved" and publish nothing:
--      `cefr_diagnostic_tests.approved_level` / `approved_at` may be set ONLY when a matching published row
--      exists in `public.cefr_assessments` (`id = draft_id`, `student_id = student_id`, `level = approved_level`).
--   2. Never keep an old draft when discarded, superseded, or relinked:
--      - At most one undecided `'draft'` row in `public.cefr_assessment_drafts` per diagnostic test (`source_id`),
--        and at most one published `'diagnostic_test'` row in `public.cefr_assessments` per diagnostic test.
--      - Relinking `cefr_diagnostic_tests.student_id` (or replacing `draft_id`) automatically discards any open
--        old draft on the previous student and clears stale `draft_id` / `approved_*` pointers; relinking is
--        refused while an approved level is still published on the previous student.
--      - Discarding or unpublishing a `diagnostic_test` draft automatically clears `approved_*` (and `draft_id`
--        on discard) on `cefr_diagnostic_tests`.
--   3. Updating an already-approved `diagnostic_test` placement level through `approve_cefr_draft` atomically
--      updates its single published `cefr_assessments` row instead of duplicating or silently skipping it.

DO $pre$
BEGIN
  IF to_regclass('public.cefr_diagnostic_tests') IS NULL
     OR to_regclass('public.cefr_assessment_drafts') IS NULL
     OR to_regclass('public.cefr_assessments') IS NULL THEN
    RAISE EXCEPTION 'fix_placement_test_before_first_use: requires 20261226170000_adaptive_diagnostic_tests.sql installed first';
  END IF;
END
$pre$;

-- ------------------------------------------------------------------ 1. Clean any pre-existing stale drafts or false approvals

WITH ranked AS (
  SELECT id,
         row_number() OVER (PARTITION BY source_id ORDER BY created_at DESC, id DESC) AS rn
    FROM public.cefr_assessment_drafts
   WHERE source = 'diagnostic_test'
     AND status = 'draft'
     AND source_id IS NOT NULL
)
UPDATE public.cefr_assessment_drafts d
   SET status = 'discarded',
       decided_by = COALESCE(d.requested_by, '00000000-0000-0000-0000-000000000000'::uuid),
       decided_at = now(),
       approved_level = NULL,
       history = COALESCE(d.history, '[]'::jsonb) || jsonb_build_array(
         jsonb_build_object('event', 'discarded', 'reason', 'dedupe_open_drafts', 'at', now())
       )
  FROM ranked r
 WHERE d.id = r.id
   AND r.rn > 1;

UPDATE public.cefr_diagnostic_tests dt
   SET approved_level = NULL,
       approved_by = NULL,
       approved_at = NULL
 WHERE (dt.approved_level IS NOT NULL OR dt.approved_at IS NOT NULL OR dt.approved_by IS NOT NULL)
   AND (
     dt.student_id IS NULL
     OR dt.draft_id IS NULL
     OR dt.approved_level IS NULL
     OR NOT EXISTS (
       SELECT 1
         FROM public.cefr_assessments ca
        WHERE ca.id = dt.draft_id
          AND ca.student_id = dt.student_id
          AND ca.level = dt.approved_level
     )
   );

UPDATE public.cefr_diagnostic_tests dt
   SET draft_id = NULL
 WHERE dt.draft_id IS NOT NULL
   AND NOT EXISTS (
     SELECT 1
       FROM public.cefr_assessment_drafts d
      WHERE d.id = dt.draft_id
        AND d.status IN ('draft', 'approved')
        AND (dt.student_id IS NULL OR d.student_id = dt.student_id)
   );

CREATE UNIQUE INDEX IF NOT EXISTS idx_cefr_drafts_one_open_per_diagnostic
  ON public.cefr_assessment_drafts (source_id)
  WHERE source = 'diagnostic_test' AND status = 'draft' AND source_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cefr_assessments_one_per_diagnostic
  ON public.cefr_assessments (source_id)
  WHERE source = 'diagnostic_test' AND source_id IS NOT NULL;

-- ------------------------------------------------------------------ 2. Atomic re-level support in approve_cefr_draft for diagnostic_test

CREATE OR REPLACE FUNCTION public.approve_cefr_draft(p_draft uuid, p_level text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  d public.cefr_assessment_drafts%ROWTYPE;
  v_level text;
  v_score numeric;
  v_evidence text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to approve a CEFR level' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO d FROM public.cefr_assessment_drafts WHERE id = p_draft FOR UPDATE;
  IF NOT FOUND OR NOT public.cefr_draft_staff_can(d.class_id, d.student_id) THEN
    RAISE EXCEPTION 'No such CEFR draft, or it is not about a child you teach' USING ERRCODE = '42501';
  END IF;

  v_level := coalesce(nullif(btrim(p_level), ''), d.level);
  v_score := CASE v_level
    WHEN 'Pre-A1' THEN 0 WHEN 'A1' THEN 1 WHEN 'A1+' THEN 1.5 WHEN 'A2' THEN 2 WHEN 'A2+' THEN 2.5
    WHEN 'B1' THEN 3 WHEN 'B1+' THEN 3.5 WHEN 'B2' THEN 4 WHEN 'B2+' THEN 4.5 WHEN 'C1' THEN 5 WHEN 'C2' THEN 6 END;
  IF v_score IS NULL THEN
    RAISE EXCEPTION '% is not a CEFR level', v_level USING ERRCODE = '22023';
  END IF;

  v_evidence := CASE WHEN v_level = d.level THEN d.evidence
                     ELSE left('Set by the teacher (the AI suggested ' || d.level || ')' || coalesce(': ' || d.evidence, ''), 1000) END;

  -- Allow updating an already-approved diagnostic_test placement level in place so the student keeps ONE published level.
  IF d.status = 'approved' AND d.source = 'diagnostic_test' AND v_level IS DISTINCT FROM d.approved_level THEN
    INSERT INTO public.cefr_assessments
      (id, student_id, class_id, source, level, level_score, sub_scores, confidence, evidence, assessed_at, created_by, source_id)
    VALUES
      (d.id, d.student_id, d.class_id, d.source, v_level, v_score, d.sub_scores,
       CASE WHEN v_level = d.level THEN d.confidence END, v_evidence, d.assessed_at, v_uid, d.source_id)
    ON CONFLICT (id) DO UPDATE
      SET level = EXCLUDED.level,
          level_score = EXCLUDED.level_score,
          confidence = EXCLUDED.confidence,
          evidence = EXCLUDED.evidence,
          created_by = EXCLUDED.created_by;

    UPDATE public.cefr_assessment_drafts
       SET approved_level = v_level,
           decided_by = v_uid,
           decided_at = now(),
           history = history || jsonb_build_array(jsonb_build_object('event', 'reapproved', 'by', v_uid, 'at', now(), 'level', v_level))
     WHERE id = d.id;
    RETURN d.id;
  END IF;

  IF d.status <> 'draft' THEN
    RAISE EXCEPTION 'This CEFR draft was already %', d.status USING ERRCODE = '55000';
  END IF;
  IF EXISTS (SELECT 1 FROM public.cefr_assessments WHERE id = d.id) THEN
    RAISE EXCEPTION 'This CEFR level is already published' USING ERRCODE = '55000';
  END IF;

  INSERT INTO public.cefr_assessments
    (id, student_id, class_id, source, level, level_score, sub_scores, confidence, evidence, assessed_at, created_by, source_id)
  VALUES
    (d.id, d.student_id, d.class_id, d.source, v_level, v_score, d.sub_scores,
     CASE WHEN v_level = d.level THEN d.confidence END, v_evidence, d.assessed_at, v_uid, d.source_id);

  UPDATE public.cefr_assessment_drafts
     SET status = 'approved', decided_by = v_uid, decided_at = now(), approved_level = v_level,
         history = history || jsonb_build_array(jsonb_build_object('event', 'approved', 'by', v_uid, 'at', now(), 'level', v_level))
   WHERE id = d.id;
  RETURN d.id;
END
$function$;

REVOKE EXECUTE ON FUNCTION public.approve_cefr_draft(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_cefr_draft(uuid, text) TO authenticated;

-- ------------------------------------------------------------------ 3. Triggers enforcing draft cleanup & true approval

CREATE OR REPLACE FUNCTION public.cefr_diagnostic_draft_and_approval_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.student_id IS DISTINCT FROM OLD.student_id THEN
    IF OLD.student_id IS NOT NULL AND EXISTS (
      SELECT 1
        FROM public.cefr_assessments ca
       WHERE (ca.source = 'diagnostic_test' AND ca.source_id = OLD.id)
          OR (OLD.draft_id IS NOT NULL AND ca.id = OLD.draft_id)
    ) THEN
      RAISE EXCEPTION 'Unpublish the approved CEFR level from the previous student''s growth chart before relinking this diagnostic'
        USING ERRCODE = '55000';
    END IF;

    IF NEW.draft_id IS NOT DISTINCT FROM OLD.draft_id OR NEW.student_id IS NULL THEN
      NEW.draft_id := NULL;
    END IF;
    NEW.approved_level := NULL;
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
  END IF;

  -- Never allow a diagnostic row to claim "approved" unless a matching published CEFR assessment exists!
  IF NEW.approved_level IS NOT NULL OR NEW.approved_at IS NOT NULL OR NEW.approved_by IS NOT NULL THEN
    IF NEW.student_id IS NULL OR NEW.draft_id IS NULL OR NEW.approved_level IS NULL THEN
      RAISE EXCEPTION 'Cannot mark diagnostic placement approved without a linked student, draft, and approved level'
        USING ERRCODE = '55000';
    END IF;
    IF NOT EXISTS (
      SELECT 1
        FROM public.cefr_assessments ca
       WHERE ca.id = NEW.draft_id
         AND ca.student_id = NEW.student_id
         AND ca.level = NEW.approved_level
    ) THEN
      RAISE EXCEPTION 'Cannot mark diagnostic placement approved without a matching published CEFR assessment'
        USING ERRCODE = '55000';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.cefr_diagnostic_draft_and_approval_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS aa_cefr_diagnostic_draft_and_approval_guard ON public.cefr_diagnostic_tests;
CREATE TRIGGER aa_cefr_diagnostic_draft_and_approval_guard
  BEFORE INSERT OR UPDATE ON public.cefr_diagnostic_tests
  FOR EACH ROW
  EXECUTE FUNCTION public.cefr_diagnostic_draft_and_approval_guard();

-- AFTER UPDATE trigger discards superseded or previous-student open drafts without re-entering the row being updated.
CREATE OR REPLACE FUNCTION public.cefr_diagnostic_cleanup_old_drafts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := COALESCE(auth.uid(), NEW.approved_by, NEW.created_by, OLD.created_by, '00000000-0000-0000-0000-000000000000'::uuid);
BEGIN
  IF NEW.student_id IS DISTINCT FROM OLD.student_id THEN
    UPDATE public.cefr_assessment_drafts d
       SET status = 'discarded',
           decided_by = v_actor,
           decided_at = now(),
           approved_level = NULL,
           history = COALESCE(d.history, '[]'::jsonb) || jsonb_build_array(
             jsonb_build_object('event', 'discarded', 'reason', 'diagnostic_relinked', 'by', v_actor, 'at', now())
           )
     WHERE d.status = 'draft'
       AND (
         (d.source = 'diagnostic_test' AND d.source_id = OLD.id AND (NEW.draft_id IS NULL OR d.id <> NEW.draft_id))
         OR (OLD.draft_id IS NOT NULL AND d.id = OLD.draft_id AND (NEW.draft_id IS NULL OR d.id <> NEW.draft_id))
       );
  ELSIF OLD.draft_id IS NOT NULL AND NEW.draft_id IS DISTINCT FROM OLD.draft_id THEN
    UPDATE public.cefr_assessment_drafts d
       SET status = 'discarded',
           decided_by = v_actor,
           decided_at = now(),
           approved_level = NULL,
           history = COALESCE(d.history, '[]'::jsonb) || jsonb_build_array(
             jsonb_build_object('event', 'discarded', 'reason', 'diagnostic_draft_superseded', 'by', v_actor, 'at', now())
           )
     WHERE d.id = OLD.draft_id
       AND d.status = 'draft';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.cefr_diagnostic_cleanup_old_drafts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_cefr_diagnostic_cleanup_old_drafts ON public.cefr_diagnostic_tests;
CREATE TRIGGER zz_cefr_diagnostic_cleanup_old_drafts
  AFTER UPDATE OF student_id, draft_id ON public.cefr_diagnostic_tests
  FOR EACH ROW
  EXECUTE FUNCTION public.cefr_diagnostic_cleanup_old_drafts();

CREATE OR REPLACE FUNCTION public.cefr_diagnostic_sync_draft_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.source = 'diagnostic_test' THEN
    IF NEW.status = 'discarded' THEN
      UPDATE public.cefr_diagnostic_tests dt
         SET draft_id = CASE WHEN dt.draft_id = NEW.id THEN NULL ELSE dt.draft_id END,
             approved_level = NULL,
             approved_by = NULL,
             approved_at = NULL,
             updated_at = now()
       WHERE dt.draft_id = NEW.id
         AND (dt.draft_id IS NOT NULL OR dt.approved_level IS NOT NULL OR dt.approved_at IS NOT NULL);
    ELSIF OLD.status = 'approved' AND NEW.status <> 'approved' THEN
      UPDATE public.cefr_diagnostic_tests dt
         SET approved_level = NULL,
             approved_by = NULL,
             approved_at = NULL,
             updated_at = now()
       WHERE (dt.draft_id = NEW.id OR (NEW.source_id IS NOT NULL AND dt.id = NEW.source_id))
         AND (dt.approved_level IS NOT NULL OR dt.approved_at IS NOT NULL OR dt.approved_by IS NOT NULL);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.cefr_diagnostic_sync_draft_decision() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_cefr_diagnostic_sync_draft_decision ON public.cefr_assessment_drafts;
CREATE TRIGGER zz_cefr_diagnostic_sync_draft_decision
  AFTER UPDATE OF status ON public.cefr_assessment_drafts
  FOR EACH ROW
  EXECUTE FUNCTION public.cefr_diagnostic_sync_draft_decision();
