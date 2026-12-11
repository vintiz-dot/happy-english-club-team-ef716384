-- Keep the audio of the two lessons of 3 Dec 2026 (Venus, Jupiter) until each recording's own last day.
--
-- The owner's decision, 11 Dec 2026 19:54 Hanoi, on the card "Keep the two 3 Dec lessons' audio 30 more days for
-- the test set?": "Keep both for 30 more days". Without it the early rule takes Venus on 12 Dec at about 22:17
-- Hanoi and Jupiter an hour later (7 days after their reports). The hold ends at each recording's delete_after
-- (2 Jan 2027), which is NOT moved: that is as far as 20261211150000 lets a hold go, and less than the 30 days asked.
--
-- Data only: one row per lesson in recorder_audio_holds, set_by NULL (a migration, on the owner's decision).
-- A lesson whose audio is already gone, or whose deletion was asked for, is left alone. Run twice it adds nothing,
-- and it never brings back a hold an admin has ended. No other lesson is touched: each one is the owner's decision.
--
-- Applied by the automatic deploy, after 20261211150000. Test: scripts/pgtest/recorder-audio-hold.test.mjs.

BEGIN;

DO $hold$
DECLARE
  v_reason constant text := 'Voice test set: the owner''s decision of 11 Dec 2026 to keep this lesson''s audio';
  v_rec record;
BEGIN
  IF to_regclass('public.recorder_audio_holds') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261211150000 (recorder_audio_holds)';
  END IF;
  FOR v_rec IN
    SELECT r.id, r.delete_after
      FROM public.class_recordings r
     WHERE r.id IN ('c4b1bbee-e8e4-4941-8a57-f4c94d3774d5'::uuid,    -- Venus, 3 Dec 2026
                    '351e3eab-6438-4966-bcf6-d1f1ca3c8f39'::uuid)    -- Jupiter, 3 Dec 2026
       AND r.audio_deleted_at IS NULL
       AND r.status <> 'deleted'
       AND r.deletion_requested_at IS NULL
       AND r.delete_after > now()
       AND NOT EXISTS (SELECT 1 FROM public.recorder_audio_holds h WHERE h.recording_id = r.id)
  LOOP
    INSERT INTO public.recorder_audio_holds (recording_id, hold_until, reason, set_by)
    VALUES (v_rec.id, v_rec.delete_after, v_reason, NULL);
  END LOOP;
END
$hold$;

COMMIT;
