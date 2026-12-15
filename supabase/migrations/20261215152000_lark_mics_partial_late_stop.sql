-- Allow adding Lark mics to late-stopped recordings that captured at least 20 % of the lesson
-- (down from 60 % in 20261130160000).
--
-- Why: SKY 1 (15 Dec 2026) recorded 23 of 90 minutes (25.6 %) before the classroom laptop tab stopped
-- and crash-recovered after the lesson window (status = 'abandoned', abandon_reason = 'stopped after the
-- lesson window'). The hold trigger waited for Lark mics ("Waiting for your Lark mics"), but the 60 %
-- floor in recorder__mic_target_ok and canAddLarkMics hid "Add Lark mics" and refused uploads — even
-- though Lark transmitters record internally for the full lesson and are the exact recovery path.
--
-- Short failed starts (e.g. 2 of 20 min = 10 %) remain refused. Attendance proof is untouched (the
-- recording remains 'abandoned').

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
          AND lower(btrim(COALESCE(r.abandon_reason, ''))) = 'stopped after the lesson window'
          AND (SELECT COALESCE(sum(c.t_end_ms - c.t_start_ms), 0) FROM public.class_recording_chunks c
                WHERE c.recording_id = r.id AND c.track = 'room' AND c.confirmed_at IS NOT NULL) * 10
              >= floor(extract(epoch FROM (r.scheduled_end - r.scheduled_start)) * 1000)::bigint * 2
          AND (SELECT COALESCE(sum(c.t_end_ms - c.t_start_ms), 0) FROM public.class_recording_chunks c
                WHERE c.recording_id = r.id AND c.track = 'teacher' AND c.confirmed_at IS NOT NULL) * 10
              >= floor(extract(epoch FROM (r.scheduled_end - r.scheduled_start)) * 1000)::bigint * 2
        )
      ));
$function$;
REVOKE ALL ON FUNCTION public.recorder__mic_target_ok(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recorder__mic_target_ok(uuid) TO service_role;

COMMIT;
