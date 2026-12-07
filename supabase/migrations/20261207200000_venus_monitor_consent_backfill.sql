-- Venus: backfill the lesson monitor's per-child consent, then put the
-- 7 Dec 2026 lesson back in the monitor's queue.
--
-- Why: the monitor (lesson_monitor__children_without_consent) refuses a lesson
-- when ANY child enrolled that day, or marked Present/Late, has no 'granted'
-- row in lesson_monitor_child_consents under the current wording. On 7 Dec the
-- only Venus child without a row was the one who joined Venus on 1 Dec 2026
-- (shown in the app as "Spider baby"); every other Venus child was recorded on
-- 21 Nov. The monitor then wrote a final 'refused / consent_missing' run for
-- recording a464a8c6-c772-4317-8b35-3dc5adafb8df, so even with consent fixed it
-- would never pick the lesson up again by itself.
--
-- Consent: the owner (school admin) confirmed on 7 Dec 2026 that the families
-- gave permission. That is written into each new row's note.
--
-- Scope and safety:
--   * Venus only. Children who are on the Venus roster today, or who were
--     enrolled in / marked present at a Venus lesson inside its pilot dates.
--   * Inserts only where a child has NO consent row at all. A 'withdrawn' row,
--     or any existing row, is never touched (ON CONFLICT DO NOTHING).
--   * Re-queues only Venus runs that were refused for 'consent_missing' and
--     whose consent is now complete, by turning them into the same
--     'failed / rerun_requested' row that the "start now" button writes.
--   * Safe to run twice: the second run finds nothing to do.

BEGIN;

DO $backfill$
DECLARE
  v_class    uuid;
  v_admin    uuid;
  v_version  text;
  v_from     date;
  v_to       date;
  v_today    date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_student  uuid;
  v_added    integer := 0;
  v_requeued integer := 0;
  v_rec      record;
BEGIN
  SELECT c.id INTO v_class FROM public.classes c WHERE c.id = '00be2f6a-f0ec-422f-b539-4a1a85a10c2b';
  IF v_class IS NULL THEN
    RAISE NOTICE 'Venus class not found: nothing to do';
    RETURN;
  END IF;

  SELECT s.consent_wording_version INTO v_version FROM public.lesson_monitor_settings s WHERE s.id = 1;
  SELECT m.enabled_by, m.starts_on, m.ends_on INTO v_admin, v_from, v_to
    FROM public.lesson_monitor_classes m WHERE m.class_id = v_class;
  -- The admin who switched Venus on records the consent; fall back to any admin.
  IF v_admin IS NULL OR NOT COALESCE(public.has_role(v_admin, 'admin'::public.app_role), false) THEN
    SELECT ur.user_id INTO v_admin FROM public.user_roles ur WHERE ur.role = 'admin'::public.app_role ORDER BY ur.user_id LIMIT 1;
  END IF;
  IF v_version IS NULL OR v_admin IS NULL THEN
    RAISE EXCEPTION 'Venus consent backfill: no monitor settings or no admin to record it';
  END IF;
  v_from := LEAST(COALESCE(v_from, v_today), v_today);
  v_to   := GREATEST(COALESCE(v_to, v_today), v_today);

  FOR v_student IN
    SELECT DISTINCT p.student_id FROM (
      SELECT e.student_id FROM public.enrollments e
       WHERE e.class_id = v_class AND e.start_date <= v_to AND (e.end_date IS NULL OR e.end_date >= v_from)
      UNION
      SELECT a.student_id FROM public.attendance a JOIN public.sessions s ON s.id = a.session_id
       WHERE s.class_id = v_class AND s.date BETWEEN v_from AND v_to AND a.status IN ('Present', 'Late')
    ) p
    WHERE NOT EXISTS (SELECT 1 FROM public.lesson_monitor_child_consents cc WHERE cc.student_id = p.student_id)
  LOOP
    INSERT INTO public.lesson_monitor_child_consents (student_id, status, wording_version, note, recorded_by, recorded_at)
    VALUES (v_student, 'granted', v_version,
            'families confirmed to the owner (admin), 7 Dec 2026; Venus backfill', v_admin, now())
    ON CONFLICT (student_id) DO NOTHING;
    IF FOUND THEN
      v_added := v_added + 1;
      INSERT INTO public.lesson_monitor_audit (actor, action, class_id, student_id, detail)
      VALUES (v_admin, 'consent_granted', v_class, v_student,
              jsonb_build_object('wording_version', v_version, 'source', 'venus_backfill_20261207'));
    END IF;
  END LOOP;

  FOR v_rec IN
    SELECT run.recording_id, r.class_id
      FROM public.lesson_monitor_runs run
      JOIN public.class_recordings r ON r.id = run.recording_id
     WHERE r.class_id = v_class
       AND run.outcome = 'refused' AND run.reason = 'consent_missing'
       AND r.status = 'complete' AND r.audio_deleted_at IS NULL AND r.deletion_requested_at IS NULL
       AND public.lesson_monitor__children_without_consent(r.class_id, r.session_date) = 0
       AND NOT EXISTS (SELECT 1 FROM public.lesson_monitor_reports rep WHERE rep.recording_id = r.id)
     FOR UPDATE OF run
  LOOP
    UPDATE public.lesson_monitor_runs
       SET outcome = 'failed', reason = 'rerun_requested', by_user = v_admin, at = now(),
           audio_seconds = NULL, processing_seconds = NULL
     WHERE recording_id = v_rec.recording_id;
    INSERT INTO public.lesson_monitor_audit (actor, action, class_id, recording_id, detail)
    VALUES (v_admin, 'run_recorded', v_rec.class_id, v_rec.recording_id,
            jsonb_build_object('outcome', 'failed', 'reason', 'rerun_requested', 'source', 'venus_backfill_20261207'));
    v_requeued := v_requeued + 1;
  END LOOP;

  RAISE NOTICE 'Venus consent backfill: % child consent(s) added, % lesson(s) put back in the monitor queue', v_added, v_requeued;
END
$backfill$;

COMMIT;
