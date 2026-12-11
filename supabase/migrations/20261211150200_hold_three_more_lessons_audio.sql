-- Keep the audio of three more lessons until each recording's own last day: SKY 1 of 5 Dec, Mars of 7 Dec and
-- SKY 1 of 8 Dec 2026.
--
-- The owner's decision, 11 Dec 2026 20:16 Hanoi, on the card "Keep three more lessons' audio until early January
-- for the test set?": "Keep all three". Without it the early rule takes them on 13, 15 and 16 Dec (7 days after
-- their reports). Each hold ends at the recording's delete_after (4, 6 and 7 Jan 2027), which is NOT moved.
-- SKY 1 of 8 Dec has a second, abandoned recording with no report: the early rule never takes that one, so it
-- needs no hold and gets none.
--
-- Data only, exactly as 20261211150100: one row per lesson in recorder_audio_holds, set_by NULL. A lesson whose
-- audio is already gone, or whose deletion was asked for, is left alone. Run twice it adds nothing, and it never
-- brings back a hold an admin has ended. No other lesson is touched: each one is the owner's decision.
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
     WHERE r.id IN ('5623947a-a3a0-477f-aad7-e5971a38056f'::uuid,    -- SKY 1, 5 Dec 2026
                    'a55969b6-7f80-4a24-84c8-b144cfb376be'::uuid,    -- Mars, 7 Dec 2026
                    'b49315bf-6d8f-45ff-8a2d-8e2a898f4e2b'::uuid)    -- SKY 1, 8 Dec 2026 (the complete recording)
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
