-- A second device may carry on recording a lesson when the first one has gone offline (owner, 30 Nov 2026).
--
-- Before: class_recordings_one_live_per_session refuses a second live recording of a lesson, so when the
-- laptop that was recording died (battery, Wi-Fi, a closed lid), a teacher on another device was told "This
-- lesson is already being recorded" for the rest of the lesson.
--
-- Now: when a teacher who may record the lesson arms it and the live recording of that lesson has shown no
-- sign of life for 120 seconds, the server closes the quiet one and lets the new one in:
--   * a 'recording' one becomes 'uploading' (stop_reason 'device_lost'): everything it captured stays, and its
--     device may still send what it holds - the chunk checks use ended_at, which is now, so audio captured
--     before the hand-over is still accepted and nothing captured after it is;
--   * an 'armed' one that never started (120 s after its capture window opened) is abandoned, with its reason.
-- Sign of life = the latest of: armed, started, a chunk reaching the server. A device that is alive but slow
-- keeps its place: the gap is measured from the server's own clock, never the laptop's.
-- Every check that arming already makes (consent, window, may-record, switch) has run before this trigger
-- (it is named to fire last), so a person who may not record the lesson takes nothing over.
CREATE OR REPLACE FUNCTION public.recorder__takeover_stale_live()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old public.class_recordings%ROWTYPE;
  v_seen timestamptz;
  v_quiet interval := interval '120 seconds';
BEGIN
  -- Locked, so two devices taking over at once close it once and one of them then meets the index.
  SELECT * INTO v_old FROM public.class_recordings
   WHERE armed_session_id = NEW.armed_session_id AND status IN ('armed', 'recording')
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF v_old.status = 'recording' THEN
    v_seen := GREATEST(v_old.armed_at, COALESCE(v_old.started_at, v_old.armed_at),
                       COALESCE((SELECT max(c.registered_at) FROM public.class_recording_chunks c WHERE c.recording_id = v_old.id), v_old.armed_at));
  ELSE
    v_seen := GREATEST(v_old.armed_at, v_old.capture_opens_at);
  END IF;
  IF clock_timestamp() - v_seen <= v_quiet THEN
    RETURN NEW;   -- still alive: the unique index refuses the second arm, as before
  END IF;

  IF v_old.status = 'recording' THEN
    UPDATE public.class_recordings SET status = 'uploading', stop_reason = 'device_lost' WHERE id = v_old.id;
  ELSE
    PERFORM set_config('recorder.server_write', 'abandon:replaced by another device', true);
    UPDATE public.class_recordings SET status = 'abandoned' WHERE id = v_old.id;
    PERFORM set_config('recorder.server_write', '', true);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.recorder__takeover_stale_live() FROM PUBLIC, anon, authenticated;

-- 'z': fires after class_recordings_before_insert, which makes every arming check.
DROP TRIGGER IF EXISTS class_recordings_z_takeover ON public.class_recordings;
CREATE TRIGGER class_recordings_z_takeover
  BEFORE INSERT ON public.class_recordings
  FOR EACH ROW EXECUTE FUNCTION public.recorder__takeover_stale_live();
