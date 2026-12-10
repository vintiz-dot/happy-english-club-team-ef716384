-- A lesson another screen recorded in full is not recorded a second time by a late send.
--
-- Jupiter, 10 Dec 2026 (session e2440894): the HEC Classroom app recorded the lesson (bf89a26a, 19:25 to 21:09,
-- complete, four Lark mics). A Chrome window on the same laptop had the recorder open too. The server refused its
-- arm ("already live"), it recorded on the laptop anyway (laptop first, 8 Dec 2026) and, a second after the lesson,
-- sent its copy late (4bacab8b, 19:36 to 21:09). recorder_late_begin made a SECOND complete recording of the same
-- lesson: it got its own wait for Lark mics that belong to the other one, and then its own report of a lesson that
-- already has one.
--
-- The copy on the laptop is still worth keeping while the lesson runs: if the other screen dies, it is the only
-- audio. So the recorder goes on as before, and the server decides at the late send:
--   * another recording of this lesson is COMPLETE and holds this audio's whole time (give or take 2 minutes at
--     each end): refused for good, "already recorded from another screen ... takes no more audio". The page then
--     drops its copy quietly (pages from before this change read "takes no more audio" as final and say the
--     audio is kept on the laptop but cannot be sent);
--   * another recording that began in time is still recording, or stopped and still saving: refused FOR NOW (a
--     wording no page reads as final, so the page asks again): the copy is taken only if that one never completes.
--     The wait has an end, because a screen that died leaves its row as it was and this copy is then the only
--     audio: a row still 'recording' is waited for only while the server would still take its Stop (the window's
--     close + late_after), and one still saving only for 2 hours after it stopped. After that the copy is taken
--     (a late send is accepted for 7 days; the sweep of stale uploads comes later than that);
--   * anything else is taken as before: no other recording, one that was given up or deleted, one that began later
--     or stopped earlier than this audio by more than 2 minutes (then this copy holds lesson time the other lacks).
-- A late send that was already taken (its own row, marked imported) carries on as before.
--
-- recorder_late_begin is patched in its installed text at one marker, found exactly once (as 20261209000000 patched
-- the update trigger). Nothing else of it changes. Safe to run twice. Nothing that already exists is deleted:
-- the spare recording of 10 Dec stays until the owner deletes it in the app.

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.recorder_late_begin(uuid,uuid,text,integer,timestamptz,bigint,jsonb,uuid,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the late send (20261209000000) is not installed';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.recorder__late_send_check(p_recording uuid, p_session uuid, p_from timestamptz, p_to timestamptz, p_now timestamptz)
RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  o record;
  v_slack constant interval := INTERVAL '2 minutes';
  v_save  constant interval := INTERVAL '2 hours';
BEGIN
  -- This late send was taken before (an answer that was lost): it carries on.
  IF EXISTS (SELECT 1 FROM public.class_recordings r WHERE r.id = p_recording AND r.imported_at IS NOT NULL) THEN
    RETURN;
  END IF;
  FOR o IN
    SELECT r.status, r.ended_at, r.capture_closes_at, r.late_after_ms
      FROM public.class_recordings r
     WHERE r.armed_session_id = p_session AND r.id <> p_recording
       AND r.status IN ('recording', 'uploading', 'complete')
       AND r.audio_deleted_at IS NULL AND r.deletion_requested_at IS NULL
       AND r.started_at IS NOT NULL
       AND r.started_at - (COALESCE(r.pre_start_ms, 0) * INTERVAL '1 millisecond') <= p_from + v_slack
     ORDER BY (r.status = 'complete') DESC, r.started_at
  LOOP
    IF o.status = 'complete' AND o.ended_at >= p_to - v_slack THEN
      RAISE EXCEPTION 'This lesson is already recorded from another screen, so this copy is not needed: the lesson takes no more audio';
    END IF;
    IF (o.status = 'recording' AND p_now <= o.capture_closes_at + (o.late_after_ms * INTERVAL '1 millisecond'))
       OR (o.status = 'uploading' AND o.ended_at >= p_to - v_slack AND p_now < o.ended_at + v_save) THEN
      RAISE EXCEPTION 'Another screen has this lesson and is still saving it: this copy waits until that one has finished';
    END IF;
  END LOOP;
END
$f$;
REVOKE ALL ON FUNCTION public.recorder__late_send_check(uuid, uuid, timestamptz, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

DO $patch$
DECLARE
  v_sig constant regprocedure := 'public.recorder_late_begin(uuid,uuid,text,integer,timestamptz,bigint,jsonb,uuid,jsonb)'::regprocedure;
  v_def text := pg_get_functiondef(v_sig);
  v_old constant text := '  SELECT * INTO v_old FROM public.class_recordings WHERE id = p_recording FOR UPDATE;';
  v_new constant text := '  PERFORM public.recorder__late_send_check(p_recording, v_sess.id, p_started_at, v_file_end, v_now);' || E'\n'
                      || '  SELECT * INTO v_old FROM public.class_recordings WHERE id = p_recording FOR UPDATE;';
BEGIN
  IF position('recorder__late_send_check' IN v_def) > 0 THEN
    NULL;   -- installed already
  ELSIF (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: recorder_late_begin is not the one this file was written against';
  ELSE
    EXECUTE replace(v_def, v_old, v_new);
  END IF;
END
$patch$;

DO $post$
BEGIN
  IF pg_get_functiondef('public.recorder_late_begin(uuid,uuid,text,integer,timestamptz,bigint,jsonb,uuid,jsonb)'::regprocedure) NOT LIKE '%recorder__late_send_check(p_recording, v_sess.id, p_started_at, v_file_end, v_now)%' THEN
    RAISE EXCEPTION 'recorder_late_begin does not ask whether the lesson is already recorded';
  END IF;
END
$post$;

COMMIT;
