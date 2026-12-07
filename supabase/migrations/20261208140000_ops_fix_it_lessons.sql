-- Admin > Fix it, lessons part (owner, 8 Dec 2026: "i need every fix available through the app").
--
-- Two admin-only functions behind the page's buttons. Neither deletes anything, touches audio, a mic track or a
-- transmitter, or changes a function that already exists.
--
--   ops_consent_gaps(recording)   READ ONLY. The children the lesson monitor counts for that lesson (enrolled in
--                                 the class that day, or marked Present/Late at its lesson that day: the same rule
--                                 as lesson_monitor__children_without_consent) who have no current 'granted' row,
--                                 by name, with why: missing / old_wording / withdrawn. The page lets the admin tick
--                                 the children whose parents agreed and records each with the existing
--                                 lesson_monitor_record_child_consent(child, 'granted', note).
--   ops_retry_refused(recording)  A refused run is final for the server (nightly.py FINAL_REFUSALS), so fixing its
--                                 cause did not bring the lesson back: Venus, 7 Dec 2026, needed a hand-written
--                                 migration (20261207200000). This puts ONE refused lesson back in the queue, only
--                                 when the cause is gone now:
--                                   consent_missing  every counted child has current consent
--                                   other_teacher    the class's pilot teacher is the lesson's teacher now
--                                   no_teacher       the lesson has a teacher now
--                                 It writes the same 'failed / rerun_requested' run that lesson_monitor_start_now
--                                 writes (the server's watch loop takes those again), audits it, and ends any hold.
--                                 Anything else (audio_gone, room_track_incomplete, unknown) is refused.
--
-- Safe to paste twice. Needs the lesson monitor (20261117090000) and the hold (20261130190000).

DO $pre$
BEGIN
  IF to_regprocedure('public.lesson_monitor__children_without_consent(uuid,date)') IS NULL
     OR to_regprocedure('public.lesson_monitor__pilot_teacher_taught(uuid,uuid)') IS NULL
     OR to_regprocedure('public.lesson_monitor__lesson_teacher(uuid,uuid)') IS NULL
     OR to_regprocedure('public.lesson_monitor__class_on(uuid,date)') IS NULL
     OR to_regprocedure('public.lesson_monitor__audit(text,uuid,uuid,uuid,uuid,jsonb)') IS NULL
     OR to_regclass('public.lesson_monitor_holds') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the lesson monitor (20261117090000) and its hold (20261130190000) come first';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.ops_consent_gaps(p_recording uuid)
RETURNS TABLE (student_id uuid, full_name text, state text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.class_recordings%ROWTYPE;
  v_current text;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can see who is missing consent' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.class_recordings WHERE id = p_recording;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such recording'; END IF;
  SELECT s.consent_wording_version INTO v_current FROM public.lesson_monitor_settings s WHERE s.id = 1;
  RETURN QUERY
    SELECT p.sid, COALESCE(st.full_name, 'A child'),
           CASE WHEN cc.student_id IS NULL THEN 'missing'
                WHEN cc.status = 'withdrawn' THEN 'withdrawn'
                ELSE 'old_wording' END
      FROM (
        SELECT e.student_id AS sid FROM public.enrollments e
         WHERE e.class_id = r.class_id AND e.start_date <= r.session_date
           AND (e.end_date IS NULL OR e.end_date >= r.session_date)
        UNION
        SELECT a.student_id FROM public.attendance a JOIN public.sessions s ON s.id = a.session_id
         WHERE s.class_id = r.class_id AND s.date = r.session_date AND a.status IN ('Present', 'Late')
      ) p
      LEFT JOIN public.students st ON st.id = p.sid
      LEFT JOIN public.lesson_monitor_child_consents cc ON cc.student_id = p.sid
     WHERE NOT (cc.student_id IS NOT NULL AND cc.status = 'granted' AND cc.wording_version IS NOT DISTINCT FROM v_current)
     ORDER BY 2;
END;
$$;
REVOKE ALL ON FUNCTION public.ops_consent_gaps(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_consent_gaps(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.ops_retry_refused(p_recording uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  r public.class_recordings%ROWTYPE;
  v_run public.lesson_monitor_runs%ROWTYPE;
  v_missing integer;
BEGIN
  IF v_uid IS NULL OR NOT COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can put a refused lesson back in the queue' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.class_recordings WHERE id = p_recording;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such recording'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('lesson_monitor_start_now:' || r.id::text, 0));

  SELECT * INTO v_run FROM public.lesson_monitor_runs WHERE recording_id = r.id FOR UPDATE;
  IF NOT FOUND OR v_run.outcome <> 'refused' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_refused');
  END IF;
  IF r.status = 'deleted' OR r.audio_deleted_at IS NOT NULL OR r.deletion_requested_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'audio_gone');
  END IF;
  IF EXISTS (SELECT 1 FROM public.lesson_monitor_reports rep WHERE rep.recording_id = r.id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'has_report');
  END IF;
  IF NOT public.lesson_monitor__class_on(r.class_id, r.session_date) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'class_off');
  END IF;

  IF v_run.reason = 'consent_missing' THEN
    v_missing := public.lesson_monitor__children_without_consent(r.class_id, r.session_date);
    IF v_missing IS NULL OR v_missing > 0 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'consent_missing', 'missing', v_missing);
    END IF;
  ELSIF v_run.reason = 'other_teacher' THEN
    IF NOT public.lesson_monitor__pilot_teacher_taught(r.class_id, r.session_id) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'still_refused');
    END IF;
  ELSIF v_run.reason = 'no_teacher' THEN
    IF public.lesson_monitor__lesson_teacher(r.class_id, r.session_id) IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'still_refused');
    END IF;
  ELSE
    RETURN jsonb_build_object('ok', false, 'reason', 'cannot_retry');
  END IF;

  UPDATE public.lesson_monitor_runs
     SET outcome = 'failed', reason = 'rerun_requested', by_user = v_uid, at = now(),
         audio_seconds = NULL, processing_seconds = NULL
   WHERE recording_id = r.id;
  PERFORM public.lesson_monitor__audit('run_recorded', r.class_id, r.id, NULL, NULL,
    jsonb_build_object('outcome', 'failed', 'reason', 'rerun_requested', 'was', v_run.reason, 'source', 'fix_it'));
  UPDATE public.lesson_monitor_holds SET released_by = v_uid, released_at = now()
   WHERE recording_id = r.id AND released_at IS NULL;
  RETURN jsonb_build_object('ok', true, 'was', v_run.reason);
END;
$$;
REVOKE ALL ON FUNCTION public.ops_retry_refused(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_retry_refused(uuid) TO authenticated;
