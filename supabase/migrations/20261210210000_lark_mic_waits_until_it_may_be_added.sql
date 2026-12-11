-- A Lark mic sent whole waits on the server until its parts may be added, instead of failing for good.
--
-- Venus, 10 Dec 2026 (recording 97301795): all three mics (transmitters 1 and 4, the students' mic 5) were in
-- storage a few minutes after class, and all three failed with "Too soon after the lesson to add this part: try
-- again in a few minutes". Nothing tried again: the lesson server reads any refusal as final, the rows sat 'failed',
-- the three mic tracks sat half made ('importing'), and the report waited for mics that were never coming.
--
-- Why "too soon": recorder_lark_chunk takes a mic part that ends at t on the recording's timeline only after
-- started_at - pre_start_ms + t + late_after (10 minutes), so a mic part can never count as proof that a lesson ran
-- (recorder_session_evidence counts a part registered within late_after of its own time). That rule stays exactly
-- as it is. It never bit before because the files reached the server 50 minutes or more after class. Since
-- 10 Dec the students' mic is sent a minute after class, and its last part ends when the recording ends, so it can
-- only be added 10 minutes after class: EVERY lesson's students' mic would now fail this way, and every transmitter
-- plugged in within about 10 minutes of the end. A transmitter switched on before a recording that started late
-- waits longer (its files are laid end to end from the recording's start: Venus started 38 minutes late and
-- transmitter 4 held 33 minutes from before it, so its last part ends 29 minutes after the recording does).
--
-- What changes (nothing else: no check on a mic part, a track or the evidence view is touched):
--   lark_raw__ready_at(upload)  When the row's last part may be added: the recording's started_at - pre_start_ms
--                               + the row's duration + late_after, plus 30 seconds. NULL when the recording has
--                               no start (then nothing waits, as before).
--   lark_raw_claim              The server is not handed a row before that time (it answers false, as for a row
--                               another run holds; the row stays 'uploaded', so the lesson and its report wait).
--   lark_raw_done               A "too soon" answer puts the row back in line whatever the caller said, with no
--                               error on it: it is a wait, not a failure. (The server's own code says the same
--                               from its next update; this covers the code it runs today.)
--   once, here                  Rows that failed with "too soon" and whose mic is not complete go back in line
--                               (Venus 10 Dec's three). The server carries on from the parts already added.
--
-- Safe to run twice.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.lark_raw_uploads') IS NULL
     OR to_regprocedure('public.lark_raw__admin()') IS NULL
     OR to_regprocedure('public.lark_raw_claim(uuid)') IS NULL
     OR to_regprocedure('public.lark_raw_done(uuid,text,boolean)') IS NULL THEN
    RAISE EXCEPTION 'The whole-file Lark uploads (20261205170000) are not installed';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.lark_raw__ready_at(p_id uuid)
RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
  SELECT r.started_at - (COALESCE(r.pre_start_ms, 0) * INTERVAL '1 millisecond')
         + ((u.duration_ms + COALESCE(r.late_after_ms, 0)) * INTERVAL '1 millisecond') + INTERVAL '30 seconds'
    FROM public.lark_raw_uploads u
    JOIN public.class_recordings r ON r.id = u.recording_id
   WHERE u.id = p_id
$f$;
REVOKE ALL ON FUNCTION public.lark_raw__ready_at(uuid) FROM PUBLIC, anon, authenticated;

-- The monitor takes a row: only one run gets it (a claim older than 2 hours is taken again), and not before its
-- last part may be added.
CREATE OR REPLACE FUNCTION public.lark_raw_claim(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  v_ready timestamptz;
BEGIN
  IF NOT public.lark_raw__admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege'; END IF;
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

-- Done (p_error NULL) or failed (the reason, said on the teacher's panel); 'requeue' puts it back. "Too soon after
-- the lesson" always puts it back: the part may be added a few minutes later.
CREATE OR REPLACE FUNCTION public.lark_raw_done(p_id uuid, p_error text DEFAULT NULL, p_requeue boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET row_security = off AS $f$
DECLARE
  v_soon boolean := COALESCE(p_error ILIKE '%too soon after the lesson%', false);
BEGIN
  IF NOT public.lark_raw__admin() THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege'; END IF;
  UPDATE public.lark_raw_uploads
     SET state = CASE WHEN p_requeue OR v_soon THEN 'uploaded' WHEN p_error IS NULL THEN 'done' ELSE 'failed' END,
         error = CASE WHEN v_soon THEN NULL ELSE left(p_error, 500) END,
         processed_at = CASE WHEN p_requeue OR v_soon THEN NULL ELSE now() END, updated_at = now()
   WHERE id = p_id;
END
$f$;
REVOKE ALL ON FUNCTION public.lark_raw_done(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lark_raw_done(uuid, text, boolean) TO authenticated;

-- The rows this already stopped: back in line, unless the mic is complete or the lesson's audio is gone.
UPDATE public.lark_raw_uploads u
   SET state = 'uploaded', error = NULL, processed_at = NULL, updated_at = now()
 WHERE u.state = 'failed' AND u.error ILIKE '%too soon after the lesson%'
   AND EXISTS (SELECT 1 FROM public.class_recordings r WHERE r.id = u.recording_id
               AND r.audio_deleted_at IS NULL AND r.deletion_requested_at IS NULL)
   AND NOT EXISTS (SELECT 1 FROM public.class_recording_tracks t WHERE t.recording_id = u.recording_id
                   AND t.track = 'mic' || u.transmitter AND t.import_state = 'complete');

COMMIT;
