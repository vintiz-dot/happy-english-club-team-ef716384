-- "Lark mics uploaded" in the teacher's notification bell (owner, 5 Dec 2026: "delete lark files after upload to save
-- space on drive, notify teacher when done").
--
-- When a lesson's Lark mic track becomes complete (recorder_lark_finish sets import_state 'complete' only after the
-- server has checked every part), the lesson's teacher (sessions.teacher_id, else the class's default teacher) gets
-- ONE unread notice of type 'lark_mics_added' for that recording, naming the class, the date and every mic the server
-- now holds; the next mic replaces the unread notice instead of adding another. The bell
-- (src/components/NotificationBell.tsx) opens /teacher/lesson-report/<session id>. It uses the existing notifications
-- table and its policies (a person reads only their own rows). The notice names no child. A failure here never
-- blocks the import (the notice is skipped with a warning).
--
-- PASTE: after 20261128120000_recorder_lark_tracks.sql, in the Supabase SQL editor. Idempotent. Refuses to install
-- without the Lark tracks or the notifications table. Deploy nothing for it.

BEGIN;

DO $pre$
BEGIN
  IF to_regclass('public.notifications') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: there is no notifications table';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_schema = 'public' AND table_name = 'class_recording_tracks' AND column_name = 'import_state') THEN
    RAISE EXCEPTION 'Refusing to install: the Lark mic tracks (20261128120000) are not installed';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.recorder__lark_added_notice()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session uuid;
  v_class_id uuid;
  v_user uuid;
  v_class text;
  v_date date;
  v_mics text;
  v_n integer;
BEGIN
  IF NEW.import_state IS DISTINCT FROM 'complete' OR NEW.track NOT IN ('mic1', 'mic2', 'mic3', 'mic4') THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.import_state = 'complete' THEN RETURN NEW; END IF;
  BEGIN
    SELECT COALESCE(r.session_id, r.armed_session_id), r.class_id INTO v_session, v_class_id
      FROM public.class_recordings r WHERE r.id = NEW.recording_id;
    SELECT t.user_id, c.name, s.date INTO v_user, v_class, v_date
      FROM public.sessions s
      JOIN public.classes c ON c.id = s.class_id
      LEFT JOIN public.teachers t ON t.id = COALESCE(s.teacher_id, c.default_teacher_id)
     WHERE s.id = v_session;
    IF v_user IS NULL THEN RETURN NEW; END IF;
    SELECT string_agg(substr(x.track, 4), ', ' ORDER BY x.track), count(*) INTO v_mics, v_n
      FROM public.class_recording_tracks x
     WHERE x.recording_id = NEW.recording_id AND x.import_state = 'complete' AND x.track IN ('mic1', 'mic2', 'mic3', 'mic4');
    DELETE FROM public.notifications
     WHERE user_id = v_user AND type = 'lark_mics_added' AND is_read = false
       AND metadata ->> 'recording_id' = NEW.recording_id::text;
    INSERT INTO public.notifications (user_id, type, title, message, metadata)
    VALUES (v_user, 'lark_mics_added', 'Lark mics uploaded',
            COALESCE(v_class, 'Your class') || COALESCE(', ' || to_char(v_date, 'DD Mon'), '')
              || ': Lark mic' || CASE WHEN v_n = 1 THEN ' ' ELSE 's ' END || v_mics
              || CASE WHEN v_n = 1 THEN ' is' ELSE ' are' END || ' uploaded and checked.',
            jsonb_build_object('recording_id', NEW.recording_id, 'session_id', v_session, 'class_id', v_class_id,
                               'class_name', v_class, 'lesson_date', v_date, 'mics', v_mics));
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Lark mics notice skipped: %', SQLSTATE;
  END;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.recorder__lark_added_notice() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS class_recording_tracks_lark_added_notice ON public.class_recording_tracks;
CREATE TRIGGER class_recording_tracks_lark_added_notice
  AFTER INSERT OR UPDATE OF import_state ON public.class_recording_tracks
  FOR EACH ROW EXECUTE FUNCTION public.recorder__lark_added_notice();

COMMIT;
