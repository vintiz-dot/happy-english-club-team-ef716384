-- Always allow uploading Lark transmitter files when the primary laptop recording fails, crashes,
-- stops early, or stops after the lesson window (owner, 15 Dec 2026: "I MUST BE ABLE TO UPLOAD LARK
-- FILES INCASE THE PRIMARY option fails").
--
-- Why: Lark transmitters record internally as an independent backup. Previously, recorder__mic_target_ok
-- required an abandoned recording to have abandon_reason = 'stopped after the lesson window' AND at least
-- 60 % of both room and teacher tracks, which blocked Lark uploads whenever the primary recorder crashed
-- early (e.g. SKY 1 on 15 Dec 2026, 23 of 90 min) or failed completely (0 min / 'never finished').
--
-- What changes:
--   1. recorder__mic_target_ok: allows any 'complete' or 'abandoned' recording whose audio has not been
--      deleted and has no deletion request, as long as it was NOT withdrawn on purpose
--      ('switch_off', 'session_canceled', 'deletion requested'). No minimum room/teacher audio floor.
--   2. lesson_monitor__readable: allows an abandoned (non-withdrawn) recording to be transcribed if it
--      has confirmed audio on either the room track OR any uploaded Lark mic track (mic1..mic8).
--
-- Attendance proof is untouched (the recording remains 'abandoned').

BEGIN;

CREATE OR REPLACE FUNCTION public.recorder__mic_target_ok(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_recordings r
    WHERE r.id = p_recording
      AND r.audio_deleted_at IS NULL
      AND r.deletion_requested_at IS NULL
      AND (
        r.status = 'complete'
        OR (
          r.status = 'abandoned'
          AND lower(btrim(COALESCE(r.abandon_reason, ''))) NOT IN ('switch_off', 'session_canceled', 'deletion requested')
        )
      ));
$function$;
REVOKE ALL ON FUNCTION public.recorder__mic_target_ok(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recorder__mic_target_ok(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.lesson_monitor__readable(p_recording uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_recordings r
     WHERE r.id = p_recording
       AND (
         r.status = 'complete'
         OR (r.status = 'abandoned'
             AND lower(btrim(COALESCE(r.abandon_reason, ''))) NOT IN ('switch_off', 'session_canceled', 'deletion requested')
             AND EXISTS (SELECT 1 FROM public.class_recording_chunks c
                          WHERE c.recording_id = r.id
                            AND (c.track = 'room' OR c.track LIKE 'mic%')
                            AND c.confirmed_at IS NOT NULL))
       ));
$function$;
REVOKE ALL ON FUNCTION public.lesson_monitor__readable(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_monitor__readable(uuid) TO authenticated, service_role;

COMMIT;
