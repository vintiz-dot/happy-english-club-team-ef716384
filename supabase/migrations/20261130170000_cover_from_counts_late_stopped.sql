-- Moving a class's lesson-monitor start date back counts late-stopped recordings too (30 Nov 2026).
--
-- Why: 20261130140000 lets the lesson monitor take a recording that was stopped after its lesson window (status
-- 'abandoned', audio kept) through lesson_monitor__readable. lesson_monitor_cover_from still counted only
-- 'complete' recordings when an admin moves the start date back, so its "lessons_added" figure and its consent
-- pre-check left such lessons out. Not a privacy hole (lesson_monitor_begin re-checks every child's consent per
-- lesson), but the admin was told fewer lessons than the monitor would then take.
--
-- What changes: in lesson_monitor_cover_from, `r.status = 'complete'` becomes `public.lesson_monitor__readable(r.id)`,
-- the same rule as lesson_monitor_pending / _begin / _save_report. Patched in its INSTALLED text at one marker,
-- found exactly once; nothing is installed otherwise.
--
-- PASTE: in the Supabase SQL editor, after 20261130160000. Idempotent. No edge function to deploy.

BEGIN;

DO $patch$
DECLARE
  v_def text;
  v_n integer;
  v_marker text := 'r.purpose = ''lesson'' AND r.status = ''complete''';
  v_repl text := 'r.purpose = ''lesson'' AND public.lesson_monitor__readable(r.id)';
BEGIN
  IF to_regprocedure('public.lesson_monitor__readable(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: lesson_monitor__readable (20261130140000) is not installed';
  END IF;
  v_def := pg_get_functiondef('public.lesson_monitor_cover_from(uuid,date)'::regprocedure);
  IF position(v_repl IN v_def) > 0 THEN
    RETURN;  -- already patched
  END IF;
  v_n := (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker);
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: lesson_monitor_cover_from has the marker % time(s), not once', v_n;
  END IF;
  EXECUTE replace(v_def, v_marker, v_repl);
END
$patch$;

DO $post$
BEGIN
  IF pg_get_functiondef('public.lesson_monitor_cover_from(uuid,date)'::regprocedure) NOT LIKE '%lesson_monitor__readable%' THEN
    RAISE EXCEPTION 'lesson_monitor_cover_from was not patched as expected: nothing installed';
  END IF;
END
$post$;

COMMIT;
