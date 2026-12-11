-- An admin can keep ONE lesson's audio past the early deletion, up to the recording's own last day.
--
-- Why (owner, 11 Dec 2026, the outside review of the voice work: "prove it on a test set of 300 hand-checked turns
-- before any automatic name"). A test set needs lessons whose audio still exists. Today a lesson's audio is deleted
-- 3 hours after its report, or 7 days after it while voice questions wait (recorder_transcribed_audio_deletable,
-- the EARLY rule), long before the recording's own last day (delete_after, lesson end + 30 days). There was no way to
-- say "keep this one": the two lessons of 3 Dec were due on 12 Dec.
--
-- What it adds:
--   recorder_audio_holds            Who asked to keep which recording's audio, until when and why. Rows are never
--                                   deleted by the app: a hold that is renewed or ended is marked released, so the
--                                   table is the record. At most one open row per recording.
--   recorder_hold_audio(rec, until, reason)
--                                   Admins only (a person, signed in). The hold can never pass the recording's own
--                                   delete_after: a later date is cut to it and the answer says so ("capped").
--                                   Refused once the audio is deleted, after a deletion was requested, and without
--                                   a reason. Holding again replaces the open hold (the old row is marked released).
--   recorder_release_audio_hold(rec)
--                                   Admins only. Ends the hold now; the early rule applies again at once.
--   recorder__audio_held(rec, now)  true while an open hold has not ended. Asked by the early rule.
--   recorder_transcribed_audio_deletable
--                                   also answers false while the audio is held (patched in place at the one marker
--                                   20261130190000 and 20261130200000 used, which is left as it was).
--
-- What it does NOT change:
--   - delete_after and the 30-day rule: recorder_retention_due takes a recording at delete_after whatever a hold
--     says, and the hold is cut to that date when it is set.
--   - a deletion request (recorder_request_deletion brings delete_after to now): it deletes a held lesson as any other.
--   - by itself, nothing: no row is added here. Keeping children's audio longer is the owner's decision, per lesson.
--
-- Applied by the automatic deploy. Safe to run twice. No edge function.
-- Test: scripts/pgtest/recorder-audio-hold.test.mjs.

BEGIN;

DO $pre$
DECLARE
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
  v_def text;
  v_n integer;
BEGIN
  IF to_regclass('public.class_recordings') IS NULL
     OR to_regprocedure('public.recorder_transcribed_audio_deletable(uuid,timestamptz)') IS NULL
     OR to_regprocedure('public.recorder_retention_due(timestamptz)') IS NULL
     OR to_regprocedure('public.recorder_mic_import_in_progress(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs the recorder (20261112100000), its early deletion rule (20261124140000) and the Lark tracks (20261128120000)';
  END IF;
  v_def := pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure);
  v_n := (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker);
  IF v_n <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: recorder_transcribed_audio_deletable has the marker "%" % time(s), not once', v_marker, v_n;
  END IF;
END
$pre$;

-- ================================================================ the record
CREATE TABLE IF NOT EXISTS public.recorder_audio_holds (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recording_id  uuid NOT NULL REFERENCES public.class_recordings(id) ON DELETE CASCADE,
  hold_until    timestamptz NOT NULL,
  reason        text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 300),
  -- NULL only for a row written by a migration on the owner's decision (the reason says which).
  set_by        uuid,
  set_at        timestamptz NOT NULL DEFAULT now(),
  released_at   timestamptz,
  released_by   uuid,
  CONSTRAINT recorder_audio_holds_ends_later CHECK (hold_until > set_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS recorder_audio_holds_one_open
  ON public.recorder_audio_holds (recording_id) WHERE released_at IS NULL;

ALTER TABLE public.recorder_audio_holds ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS recorder_audio_holds_admin_read ON public.recorder_audio_holds;
CREATE POLICY recorder_audio_holds_admin_read ON public.recorder_audio_holds
  FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.recorder_audio_holds FROM PUBLIC, anon;
-- All four, as every new table (20260712023825 revoked the defaults); the one policy is a read, so a signed-in
-- person writes nothing here directly: writes go through the two functions.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recorder_audio_holds TO authenticated;
GRANT ALL ON public.recorder_audio_holds TO service_role;

-- ================================================================ is it held?
-- The early rule is SECURITY INVOKER and is asked as whoever calls it (the retention list, the recording's update
-- trigger), so this one reads the table as its owner and answers a bare yes or no.
CREATE OR REPLACE FUNCTION public.recorder__audio_held(p_recording uuid, p_now timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.recorder_audio_holds h
     WHERE h.recording_id = p_recording AND h.released_at IS NULL AND h.hold_until > p_now
  );
$function$;
REVOKE ALL ON FUNCTION public.recorder__audio_held(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder__audio_held(uuid, timestamptz) TO authenticated, service_role;

-- ================================================================ hold
CREATE OR REPLACE FUNCTION public.recorder_hold_audio(p_recording uuid, p_until timestamptz, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_rec record;
  v_until timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  IF NOT COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can keep a lesson''s audio longer' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) < 3 OR length(btrim(p_reason)) > 300 THEN
    RAISE EXCEPTION 'Say why this lesson''s audio is kept (3 to 300 characters)';
  END IF;
  SELECT r.id, r.status, r.delete_after, r.audio_deleted_at, r.deletion_requested_at
    INTO v_rec FROM public.class_recordings r WHERE r.id = p_recording FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No such recording';
  END IF;
  IF v_rec.audio_deleted_at IS NOT NULL OR v_rec.status = 'deleted' THEN
    RAISE EXCEPTION 'This lesson''s audio is already deleted';
  END IF;
  IF v_rec.deletion_requested_at IS NOT NULL THEN
    RAISE EXCEPTION 'A deletion was requested for this lesson: its audio cannot be kept longer';
  END IF;
  IF p_until IS NULL OR p_until <= v_now THEN
    RAISE EXCEPTION 'The hold must end in the future';
  END IF;
  v_until := LEAST(p_until, v_rec.delete_after);
  IF v_until <= v_now THEN
    RAISE EXCEPTION 'This lesson''s audio is at its last day: nothing to keep';
  END IF;
  UPDATE public.recorder_audio_holds
     SET released_at = v_now, released_by = v_uid
   WHERE recording_id = p_recording AND released_at IS NULL;
  INSERT INTO public.recorder_audio_holds (recording_id, hold_until, reason, set_by, set_at)
  VALUES (p_recording, v_until, btrim(p_reason), v_uid, v_now);
  RETURN jsonb_build_object('ok', true, 'until', v_until, 'capped', v_until < p_until);
END;
$function$;
REVOKE ALL ON FUNCTION public.recorder_hold_audio(uuid, timestamptz, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_hold_audio(uuid, timestamptz, text) TO authenticated;

-- ================================================================ release
CREATE OR REPLACE FUNCTION public.recorder_release_audio_hold(p_recording uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_n integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  IF NOT COALESCE(public.has_role(v_uid, 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can end a hold on a lesson''s audio' USING ERRCODE = '42501';
  END IF;
  UPDATE public.recorder_audio_holds
     SET released_at = now(), released_by = v_uid
   WHERE recording_id = p_recording AND released_at IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('ok', true, 'released', v_n > 0);
END;
$function$;
REVOKE ALL ON FUNCTION public.recorder_release_audio_hold(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_release_audio_hold(uuid) TO authenticated;

-- ================================================================ no early deletion while held
DO $patch$
DECLARE
  v_fn constant text := 'public.recorder_transcribed_audio_deletable(uuid,timestamptz)';
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
  v_def text;
BEGIN
  v_def := pg_get_functiondef(v_fn::regprocedure);
  IF v_def LIKE '%recorder__audio_held%' THEN
    RETURN;  -- already patched
  END IF;
  -- The same function (language, volatility, SECURITY INVOKER, as installed), with one condition added.
  EXECUTE replace(v_def, v_marker, v_marker || E'\n      AND NOT public.recorder__audio_held(r.id, p_now)');
END
$patch$;

DO $post$
DECLARE
  v_def text := pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure);
  v_call constant text := 'recorder__audio_held(r.id, p_now)';
  -- Left exactly as it was, once: a later migration may patch the function at this same line.
  v_marker constant text := 'AND NOT public.recorder_mic_import_in_progress(r.id, p_now)';
BEGIN
  IF pg_get_functiondef('public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure) NOT LIKE '%recorder__audio_held%' THEN
    RAISE EXCEPTION 'The deletion rule was not patched as expected: nothing installed';
  END IF;
  IF (length(v_def) - length(replace(v_def, v_call, ''))) / length(v_call) <> 1
     OR (length(v_def) - length(replace(v_def, v_marker, ''))) / length(v_marker) <> 1 THEN
    RAISE EXCEPTION 'The deletion rule was not patched as expected: nothing installed';
  END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = 'public.recorder_transcribed_audio_deletable(uuid,timestamptz)'::regprocedure)
     OR (SELECT prosecdef FROM pg_proc WHERE oid = 'public.recorder_retention_due(timestamptz)'::regprocedure) THEN
    RAISE EXCEPTION 'The deletion rule and the retention list must stay SECURITY INVOKER: nothing installed';
  END IF;
END
$post$;

COMMIT;
