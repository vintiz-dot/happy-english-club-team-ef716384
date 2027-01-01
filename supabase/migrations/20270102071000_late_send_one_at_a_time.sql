-- Two windows sending one lesson's late audio at the same moment (bug audit A4, 2 Jan 2027).
--
-- recorder_late_begin asks recorder__late_send_check whether the lesson already has a recording. Two windows at
-- once each asked before the other had saved its row, and both could pass. Two changes, each of a few words; the
-- rest of both functions stays as it is installed:
--   1. recorder_late_begin: one window at a time for a lesson, before the lesson is read.
--   2. recorder__late_send_check: the two hours another screen has to finish saving count from when its late send
--      began, not only from the end of the lesson. Sent the next morning, the second copy was let in at once.
--      After those two hours it goes ahead as before (a screen that died), so no audio is stranded.
--
-- scripts/pgtest/late-send-not-second.test.mjs runs it. Idempotent.

DO $patch$
DECLARE
  v_def text := pg_get_functiondef('public.recorder_late_begin(uuid,uuid,text,integer,timestamptz,bigint,jsonb,uuid,jsonb)'::regprocedure);
  v_old text := '  SELECT s.id, s.class_id, s.date, s.start_time, s.end_time, s.status';
  v_lock text := '  PERFORM pg_advisory_xact_lock(hashtextextended(''recorder_late_begin:'' || p_session::text, 0));' || chr(10);
  v_chk text := pg_get_functiondef('public.recorder__late_send_check(uuid,uuid,timestamptz,timestamptz,timestamptz)'::regprocedure);
  v_cols text := 'SELECT r.status, r.ended_at, r.capture_closes_at, r.late_after_ms';
  v_rule text := 'p_now < o.ended_at + v_save';
BEGIN
  IF position('recorder_late_begin:' IN v_def) > 0 THEN
    NULL;   -- installed already
  ELSIF (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: recorder_late_begin is not the one this file was written against';
  ELSE
    EXECUTE replace(v_def, v_old, v_lock || v_old);
  END IF;

  IF position('GREATEST(o.ended_at, o.imported_at)' IN v_chk) > 0 THEN
    NULL;   -- installed already
  ELSIF (length(v_chk) - length(replace(v_chk, v_cols, ''))) / length(v_cols) <> 1
     OR (length(v_chk) - length(replace(v_chk, v_rule, ''))) / length(v_rule) <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: recorder__late_send_check is not the one this file was written against';
  ELSE
    EXECUTE replace(replace(v_chk, v_cols, v_cols || ', r.imported_at'), v_rule, 'p_now < GREATEST(o.ended_at, o.imported_at) + v_save');
  END IF;
END
$patch$;
