-- A Lark mic sent while its lesson's recording is still being saved waits on the server for the recording.
--
-- Owner, 10 Dec 2026: "uploading is more important than transcribing". The teacher plugs the transmitters in as soon
-- as the lesson is over, ticks them, presses Upload and leaves (src/lib/larkImports/selectUpload.ts). At that moment
-- the room recording is often not saved yet: the recorder runs up to 10 minutes past the lesson's end and then sends
-- its last pieces, so the recording is still 'recording' or 'uploading'. The laptop may send a transmitter's files
-- whole all the same (lark_raw_begin never asked for a saved recording), but the lesson server would then take the
-- row, ask recorder_lark_begin for the mic track, and be told "microphones are added to a complete recording": a
-- final refusal, said on the row, for a mic that only had to wait a few minutes.
--
-- What changes (one function, plus one that only answers "yes"):
--   lark_raw_claim                  The server is not handed a row while its lesson's recording is still 'armed',
--                                   'recording' or 'uploading': it answers false, as for a row whose time has not
--                                   come (20261210210000), the row stays 'uploaded', and the lesson's report waits
--                                   for it as for any mic on its way (lesson_monitor__mics_in). Everything else is
--                                   as 20261210210000 left it: the wait until the last part may be added, a stale
--                                   claim taken again, admins only.
--   lark_raw_waits_for_recording()  true. The laptop asks it before it offers to upload to a lesson whose recording
--                                   is not saved yet; without this migration the call fails and the laptop waits
--                                   for the saved recording, as before.
--
-- Nothing about a mic part, a track, the "too soon" rule or the evidence view is touched. A recording that ends
-- 'abandoned' is handed out and answered by recorder_lark_begin as today (a late stop that kept its audio takes
-- mics, 20261130160000; any other is refused with its reason).
--
-- Applied by the automatic deploy. Safe to run twice. No edge function.
-- Test: scripts/pgtest/lark-mic-waits-for-recording.test.mjs.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.lark_raw_uploads') IS NULL
     OR to_regprocedure('public.lark_raw__admin()') IS NULL
     OR to_regprocedure('public.lark_raw__ready_at(uuid)') IS NULL
     OR to_regprocedure('public.lark_raw_claim(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261205170000 (files sent whole) and 20261210210000 (a mic waits until it may be added)';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.lark_raw_claim(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  v_ready timestamptz;
BEGIN
  IF NOT public.lark_raw__admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege'; END IF;
  -- The recording is not saved yet: the mic waits for it.
  IF EXISTS (SELECT 1 FROM public.lark_raw_uploads u JOIN public.class_recordings r ON r.id = u.recording_id
              WHERE u.id = p_id AND r.status IN ('armed', 'recording', 'uploading')) THEN
    RETURN false;
  END IF;
  v_ready := public.lark_raw__ready_at(p_id);
  IF v_ready IS NOT NULL AND clock_timestamp() <= v_ready THEN
    RETURN false;
  END IF;
  UPDATE public.lark_raw_uploads SET state = 'processing', updated_at = now(), error = NULL
   WHERE id = p_id AND (state = 'uploaded' OR (state = 'processing' AND updated_at < now() - interval '2 hours'));
  RETURN FOUND;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_claim(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_claim(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.lark_raw_waits_for_recording()
RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $f$
  SELECT true
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_waits_for_recording() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_waits_for_recording() TO authenticated;

COMMIT;
