-- Lark mics 5 to 8 (owner, 8 Dec 2026: "the text for transmitter 4 is wrong, that's transmitter 5, and it was for
-- Robot in Jupiter class").
--
-- The school now has more than four Lark transmitters, and the BOYA students' mic is also sent as a Lark-style mic
-- (mic 4 by default). Everything stopped at mic 4: the transmitter tag, the track names, the mic board, the upload
-- checks. On 8 Dec Jupiter a fifth transmitter had been numbered 4 (the only numbers offered were 1 to 4) and was
-- refused as "already added" because mic 4 held the BOYA students' mic.
--
-- This widens every server check from mic1..mic4 to mic1..mic8. It does so by rewriting the live definitions
-- (pg_get_functiondef) rather than pasting copies of 16 long functions, so nothing else in them can drift:
--   * function bodies: the list 'mic1', 'mic2', 'mic3', 'mic4' gains 'mic5'..'mic8'; the pattern mic[1-4] becomes
--     mic[1-8]; transmitter / mic numbers BETWEEN 1 AND 4 become BETWEEN 1 AND 8 (only in the functions that check
--     a transmitter or mic, listed below), with their messages; lark_raw_can's transmitter folder ^[1-4]$ -> ^[1-8]$;
--   * table checks: class_recording_tracks.track, recorder_lark_file_decisions.track, lesson_mic_seats.mic,
--     lark_raw_uploads.transmitter, ops_fix_log.mic;
--   * the lesson monitor's hold trigger (its WHEN clause lists the mic tracks).
-- Running it twice changes nothing more (each rewrite looks for the old text only).

DO $$
DECLARE
  f record;
  v_def text;
  v_new text;
  v_n integer := 0;
BEGIN
  FOR f IN
    SELECT p.oid, p.proname
    FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
    WHERE s.nspname = 'public' AND p.prokind = 'f'
      AND (p.prosrc LIKE '%''mic1'', ''mic2'', ''mic3'', ''mic4''%'
           OR p.prosrc LIKE '%mic[1-4]%'
           OR (p.proname IN ('recorder_lark_begin', 'lark_raw_begin', 'ops_fix_note') AND p.prosrc ~* 'between 1 and 4')
           OR (p.proname = 'lark_raw_can' AND p.prosrc LIKE '%''^[1-4]$''%'))
  LOOP
    v_def := pg_get_functiondef(f.oid);
    v_new := regexp_replace(v_def, '''mic1'', ''mic2'', ''mic3'', ''mic4''(?!, ''mic5'')',
                            '''mic1'', ''mic2'', ''mic3'', ''mic4'', ''mic5'', ''mic6'', ''mic7'', ''mic8''', 'g');
    v_new := replace(v_new, 'mic[1-4]', 'mic[1-8]');
    v_new := replace(v_new, 'mic1 to mic4', 'mic1 to mic8');
    IF f.proname IN ('recorder_lark_begin', 'lark_raw_begin', 'ops_fix_note') THEN
      v_new := regexp_replace(v_new, 'BETWEEN 1 AND 4', 'BETWEEN 1 AND 8', 'gi');
      v_new := replace(v_new, '1 to 4', '1 to 8');
      v_new := replace(v_new, '1, 2, 3 or 4', '1 to 8');
    END IF;
    IF f.proname = 'lark_raw_can' THEN
      v_new := replace(v_new, '''^[1-4]$''', '''^[1-8]$''');  -- the transmitter's folder in {recording}/{tx}/{file}
    END IF;
    IF v_new <> v_def THEN
      EXECUTE v_new;
      v_n := v_n + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'lark mics up to 8: % functions widened', v_n;
END $$;

ALTER TABLE public.class_recording_tracks DROP CONSTRAINT IF EXISTS class_recording_tracks_track_check;
ALTER TABLE public.class_recording_tracks ADD CONSTRAINT class_recording_tracks_track_check
  CHECK (track IN ('teacher', 'room', 'mic1', 'mic2', 'mic3', 'mic4', 'mic5', 'mic6', 'mic7', 'mic8'));

DO $$
BEGIN
  IF to_regclass('public.recorder_lark_file_decisions') IS NOT NULL THEN
    ALTER TABLE public.recorder_lark_file_decisions DROP CONSTRAINT IF EXISTS recorder_lark_file_decisions_track;
    ALTER TABLE public.recorder_lark_file_decisions ADD CONSTRAINT recorder_lark_file_decisions_track
      CHECK (track IN ('mic1', 'mic2', 'mic3', 'mic4', 'mic5', 'mic6', 'mic7', 'mic8'));
  END IF;
  IF to_regclass('public.lesson_mic_seats') IS NOT NULL THEN
    ALTER TABLE public.lesson_mic_seats DROP CONSTRAINT IF EXISTS lesson_mic_seats_mic_check;
    ALTER TABLE public.lesson_mic_seats ADD CONSTRAINT lesson_mic_seats_mic_check CHECK (mic BETWEEN 1 AND 8);
  END IF;
  IF to_regclass('public.lark_raw_uploads') IS NOT NULL THEN
    ALTER TABLE public.lark_raw_uploads DROP CONSTRAINT IF EXISTS lark_raw_uploads_transmitter_check;
    ALTER TABLE public.lark_raw_uploads ADD CONSTRAINT lark_raw_uploads_transmitter_check CHECK (transmitter BETWEEN 1 AND 8);
  END IF;
  IF to_regclass('public.ops_fix_log') IS NOT NULL THEN
    ALTER TABLE public.ops_fix_log DROP CONSTRAINT IF EXISTS ops_fix_log_mic_check;
    ALTER TABLE public.ops_fix_log ADD CONSTRAINT ops_fix_log_mic_check CHECK (mic IS NULL OR mic BETWEEN 1 AND 8);
  END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'zz_lesson_monitor_hold_on_mic_import'
              AND tgrelid = 'public.class_recording_tracks'::regclass) THEN
    DROP TRIGGER zz_lesson_monitor_hold_on_mic_import ON public.class_recording_tracks;
    CREATE TRIGGER zz_lesson_monitor_hold_on_mic_import
      AFTER INSERT OR UPDATE OF import_state ON public.class_recording_tracks
      FOR EACH ROW
      WHEN (NEW.track IN ('mic1', 'mic2', 'mic3', 'mic4', 'mic5', 'mic6', 'mic7', 'mic8') AND NEW.import_state = 'importing')
      EXECUTE FUNCTION public.lesson_monitor__hold_on_mic_import();
  END IF;
END $$;

-- Fix it's "is this file in?" check, and a stop if a rewrite above did not take.
DO $$
BEGIN
  IF to_regprocedure('public.recorder_lark_begin(uuid,integer,bigint,jsonb)') IS NOT NULL THEN
    IF pg_get_functiondef('public.recorder_lark_begin(uuid,integer,bigint,jsonb)'::regprocedure) NOT LIKE '%BETWEEN 1 AND 8%' THEN
      RAISE EXCEPTION 'recorder_lark_begin still stops at transmitter 4';
    END IF;
  END IF;
  IF to_regprocedure('public.lark_raw_begin(uuid,integer,bigint,jsonb,jsonb)') IS NOT NULL THEN
    IF pg_get_functiondef('public.lark_raw_begin(uuid,integer,bigint,jsonb,jsonb)'::regprocedure) NOT LIKE '%BETWEEN 1 AND 8%' THEN
      RAISE EXCEPTION 'lark_raw_begin still stops at transmitter 4';
    END IF;
  END IF;
  IF to_regprocedure('public.recorder_path_parts(text)') IS NOT NULL THEN
    IF pg_get_functiondef('public.recorder_path_parts(text)'::regprocedure) NOT LIKE '%mic[1-8]%' THEN
      RAISE EXCEPTION 'recorder_path_parts still stops at mic4';
    END IF;
  END IF;
END $$;
