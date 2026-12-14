-- Teacher Zalo Bot alerts when lesson uploads arrive on the server and when lesson reports are ready
-- (owner, 14 Dec 2026: "the bot should tell the teacher when the uploads get to the server, when the reports are done also").
--
-- Uses the existing free Zalo Bot connection teachers already set up with their 8-digit code (lesson_pack_zalo,
-- 20261210200000_lesson_packs.sql) and respects lesson_pack_settings.teacher_zalo.
--
-- Three alert kinds, queued into public.zalo_teacher_alerts:
--   1. recording_uploaded  - class_recordings.status becomes 'complete' (classroom teacher + room audio reached the server).
--                            Waits 45 s so a two-channel BOYA students' mic (uploaded right after) is reflected in the same note.
--   2. lark_uploaded       - Lark transmitter upload reaches the server (lark_raw_uploads.state -> 'uploaded', or legacy
--                            class_recording_tracks.import_state -> 'complete' when no lark_raw_uploads row exists).
--                            Coalesces transmitters uploaded within 90 s into ONE message so 4 mics never spam 4 messages.
--                            Excludes the automatic BOYA students-mic-* track from triggering a duplicate mic alert.
--   3. report_ready        - lesson_report_drafts.status becomes 'ready' (or a rebuild finishes with a new run) while the
--                            lesson report is not yet approved, mirroring the teacher bell (20261127100000).
--
-- Triggers swallow their own errors so Zalo can NEVER block a recording finish, Lark upload, or report draft.
-- Updates the 1-minute pg_cron job `zalo-bot` to wake the edge function whenever a teacher alert waits.

DO $pre$
BEGIN
  IF to_regclass('public.lesson_pack_zalo') IS NULL OR to_regclass('public.lesson_pack_settings') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: lesson packs (20261210200000) are not installed';
  END IF;
  IF to_regclass('public.zalo_bot_chats') IS NULL OR to_regclass('public.zalo_bots') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the Zalo Bot (20261210180000) is not installed';
  END IF;
  IF to_regclass('public.class_recordings') IS NULL OR to_regclass('public.class_recording_tracks') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: class recorder (20261112100000) is not installed';
  END IF;
  IF to_regclass('public.lark_raw_uploads') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: lark_raw_uploads (20261205170000) is not installed';
  END IF;
  IF to_regclass('public.lesson_report_drafts') IS NULL OR to_regclass('public.lesson_reports') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: lesson reports (20261121130000) are not installed';
  END IF;
END
$pre$;

-- ------------------------------------------------------------------ queue table

CREATE TABLE IF NOT EXISTS public.zalo_teacher_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  recording_id uuid REFERENCES public.class_recordings(id) ON DELETE SET NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('recording_uploaded', 'lark_uploaded', 'report_ready')),
  dedupe_key text NOT NULL CHECK (length(btrim(dedupe_key)) BETWEEN 1 AND 180),
  state text NOT NULL DEFAULT 'waiting'
    CHECK (state IN ('waiting', 'sending', 'sent', 'failed', 'no_zalo', 'expired')),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(detail) = 'object'),
  tries integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zalo_teacher_alerts_once UNIQUE (dedupe_key, user_id)
);

CREATE INDEX IF NOT EXISTS zalo_teacher_alerts_waiting
  ON public.zalo_teacher_alerts (next_try_at)
  WHERE state = 'waiting';

CREATE INDEX IF NOT EXISTS zalo_teacher_alerts_session
  ON public.zalo_teacher_alerts (session_id, kind, created_at DESC);

ALTER TABLE public.zalo_teacher_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS zalo_teacher_alerts_admin_read ON public.zalo_teacher_alerts;
CREATE POLICY zalo_teacher_alerts_admin_read ON public.zalo_teacher_alerts
  FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));

DROP POLICY IF EXISTS zalo_teacher_alerts_own_read ON public.zalo_teacher_alerts;
CREATE POLICY zalo_teacher_alerts_own_read ON public.zalo_teacher_alerts
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON public.zalo_teacher_alerts FROM anon, authenticated;
GRANT SELECT ON public.zalo_teacher_alerts TO authenticated;
GRANT ALL ON public.zalo_teacher_alerts TO service_role;

-- ------------------------------------------------------------------ internal helpers

-- Identifies the automatic BOYA 2-channel students' mic track so it doesn't fire a separate Lark-mic alert.
CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts__is_students_mic(p_source jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $f$
  SELECT COALESCE(p_source #>> '{files,0,name}', '') LIKE 'students-mic-%';
$f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts__is_students_mic(jsonb) FROM PUBLIC, anon, authenticated;

-- Enqueue one teacher alert for each staff member of the lesson (teacher + assistants from lesson_pack__staff).
-- When p_coalesce_waiting = true and p_mic is given, merges newly arrived Lark transmitter numbers into an
-- existing waiting alert for the same (session_id, user_id, kind) and resets the quiet window, avoiding spam.
CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts__enqueue(
  p_session uuid,
  p_recording uuid,
  p_kind text,
  p_dedupe_key text,
  p_detail jsonb DEFAULT '{}'::jsonb,
  p_delay_seconds integer DEFAULT 0,
  p_coalesce_waiting boolean DEFAULT false,
  p_mic integer DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  st record;
  s record;
  f record;
  v_bot boolean;
  v_zalo boolean;
  v_existing public.zalo_teacher_alerts%ROWTYPE;
  v_mics jsonb;
  v_new integer := 0;
  v_id uuid;
  v_delay integer := GREATEST(0, LEAST(COALESCE(p_delay_seconds, 0), 600));
BEGIN
  IF p_session IS NULL THEN RETURN 0; END IF;
  SELECT se.id, se.date INTO s FROM public.sessions se WHERE se.id = p_session;
  IF NOT FOUND THEN RETURN 0; END IF;
  -- Only lessons from the last 7 days (Hanoi): historical imports or old rebuilds should not surprise teachers.
  IF s.date < (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 7 THEN RETURN 0; END IF;

  SELECT * INTO st FROM public.lesson_pack_settings WHERE id = 1;
  v_bot := EXISTS (SELECT 1 FROM public.zalo_bots b WHERE b.token IS NOT NULL);

  FOR f IN SELECT * FROM public.lesson_pack__staff(p_session) LOOP
    -- For Lark mics, never re-alert about a transmitter number already covered in a waiting/sending/sent alert.
    IF p_kind = 'lark_uploaded' AND p_mic IS NOT NULL THEN
      IF EXISTS (
        SELECT 1 FROM public.zalo_teacher_alerts a
         WHERE a.session_id = p_session
           AND a.user_id = f.user_id
           AND a.kind = 'lark_uploaded'
           AND a.state IN ('waiting', 'sending', 'sent')
           AND jsonb_typeof(a.detail -> 'mics') = 'array'
           AND (a.detail -> 'mics') ? (p_mic::text)
      ) THEN
        CONTINUE;
      END IF;
    END IF;

    v_zalo := COALESCE(st.teacher_zalo, true) AND v_bot AND EXISTS (
      SELECT 1
        FROM public.lesson_pack_zalo z
        JOIN public.zalo_bot_chats c ON c.id = z.chat
        JOIN public.zalo_bots b ON b.id = c.bot AND b.token IS NOT NULL
       WHERE z.user_id = f.user_id AND c.blocked_at IS NULL
    );

    IF p_coalesce_waiting AND v_zalo THEN
      SELECT * INTO v_existing
        FROM public.zalo_teacher_alerts a
       WHERE a.session_id = p_session
         AND a.user_id = f.user_id
         AND a.kind = p_kind
         AND a.state = 'waiting'
       ORDER BY a.created_at DESC
       LIMIT 1
       FOR UPDATE;

      IF FOUND THEN
        IF p_mic IS NOT NULL THEN
          SELECT COALESCE(jsonb_agg(m ORDER BY (m::int)), '[]'::jsonb)
            INTO v_mics
            FROM (
              SELECT DISTINCT elem AS m
                FROM jsonb_array_elements_text(
                  CASE WHEN jsonb_typeof(v_existing.detail -> 'mics') = 'array'
                       THEN v_existing.detail -> 'mics' ELSE '[]'::jsonb END
                ) AS elem
              UNION
              SELECT p_mic::text
            ) u
           WHERE m ~ '^[1-8]$';

          UPDATE public.zalo_teacher_alerts
             SET detail = COALESCE(detail, '{}'::jsonb) || COALESCE(p_detail, '{}'::jsonb) || jsonb_build_object('mics', v_mics),
                 next_try_at = now() + make_interval(secs => v_delay)
           WHERE id = v_existing.id;
        ELSE
          UPDATE public.zalo_teacher_alerts
             SET detail = COALESCE(detail, '{}'::jsonb) || COALESCE(p_detail, '{}'::jsonb),
                 next_try_at = now() + make_interval(secs => v_delay)
           WHERE id = v_existing.id;
        END IF;
        CONTINUE;
      END IF;
    END IF;

    v_id := NULL;
    INSERT INTO public.zalo_teacher_alerts (
      session_id, recording_id, user_id, kind, dedupe_key, state, detail, next_try_at
    )
    VALUES (
      p_session,
      p_recording,
      f.user_id,
      p_kind,
      p_dedupe_key,
      CASE WHEN v_zalo THEN 'waiting' ELSE 'no_zalo' END,
      COALESCE(p_detail, '{}'::jsonb),
      now() + make_interval(secs => v_delay)
    )
    ON CONFLICT ON CONSTRAINT zalo_teacher_alerts_once DO NOTHING
    RETURNING id INTO v_id;

    IF v_id IS NOT NULL THEN
      v_new := v_new + 1;
    END IF;
  END LOOP;

  RETURN v_new;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts__enqueue(uuid, uuid, text, text, jsonb, integer, boolean, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_teacher_alerts__enqueue(uuid, uuid, text, text, jsonb, integer, boolean, integer)
  TO service_role;

-- ------------------------------------------------------------------ triggers

-- 1. Classroom recording finished uploading to the server
CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts__on_recording_complete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_session uuid;
  v_mins integer;
BEGIN
  IF NEW.status IS DISTINCT FROM 'complete' OR NEW.purpose IS DISTINCT FROM 'lesson' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'complete' THEN RETURN NEW; END IF;
  BEGIN
    v_session := COALESCE(NEW.session_id, NEW.armed_session_id);
    v_mins := CASE
      WHEN NEW.started_at IS NOT NULL AND NEW.ended_at IS NOT NULL AND NEW.ended_at >= NEW.started_at
      THEN GREATEST(1, ROUND(EXTRACT(EPOCH FROM (NEW.ended_at - NEW.started_at)) / 60.0 + COALESCE(NEW.pre_start_ms, 0) / 60000.0)::integer)
      ELSE NULL
    END;
    PERFORM public.zalo_teacher_alerts__enqueue(
      v_session,
      NEW.id,
      'recording_uploaded',
      'rec:' || NEW.id::text,
      jsonb_build_object('recording_id', NEW.id, 'minutes', v_mins),
      45,
      false,
      NULL
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'zalo teacher alert (recording) skipped: %', SQLSTATE;
  END;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts__on_recording_complete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_zalo_teacher_recording_uploaded ON public.class_recordings;
CREATE TRIGGER zz_zalo_teacher_recording_uploaded
  AFTER UPDATE OF status ON public.class_recordings
  FOR EACH ROW
  WHEN (NEW.status = 'complete' AND OLD.status IS DISTINCT FROM 'complete' AND NEW.purpose = 'lesson')
  EXECUTE FUNCTION public.zalo_teacher_alerts__on_recording_complete();

-- 2a. Lark raw upload reached the server (R2 lark-raw)
CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts__on_lark_raw_uploaded()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_session uuid;
  v_purpose text;
BEGIN
  IF NEW.state IS DISTINCT FROM 'uploaded' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.state = 'uploaded' THEN RETURN NEW; END IF;
  IF public.zalo_teacher_alerts__is_students_mic(NEW.source) THEN RETURN NEW; END IF;
  BEGIN
    SELECT COALESCE(r.session_id, r.armed_session_id), r.purpose INTO v_session, v_purpose
      FROM public.class_recordings r WHERE r.id = NEW.recording_id;
    IF v_session IS NULL OR v_purpose IS DISTINCT FROM 'lesson' THEN RETURN NEW; END IF;
    PERFORM public.zalo_teacher_alerts__enqueue(
      v_session,
      NEW.recording_id,
      'lark_uploaded',
      'lark:' || NEW.recording_id::text || ':tx:' || NEW.transmitter::text,
      jsonb_build_object('recording_id', NEW.recording_id, 'mics', jsonb_build_array(NEW.transmitter::text), 'via', 'raw'),
      90,
      true,
      NEW.transmitter
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'zalo teacher alert (lark raw) skipped: %', SQLSTATE;
  END;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts__on_lark_raw_uploaded() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_zalo_teacher_lark_raw_uploaded ON public.lark_raw_uploads;
CREATE TRIGGER zz_zalo_teacher_lark_raw_uploaded
  AFTER INSERT OR UPDATE OF state ON public.lark_raw_uploads
  FOR EACH ROW
  WHEN (NEW.state = 'uploaded')
  EXECUTE FUNCTION public.zalo_teacher_alerts__on_lark_raw_uploaded();

-- 2b. Legacy/direct Lark track finished uploading without going through lark_raw_uploads
CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts__on_lark_track_complete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_session uuid;
  v_purpose text;
  v_tx integer;
BEGIN
  IF NEW.import_state IS DISTINCT FROM 'complete' OR NEW.track !~ '^mic[1-8]$' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.import_state = 'complete' THEN RETURN NEW; END IF;
  IF public.zalo_teacher_alerts__is_students_mic(NEW.source) THEN RETURN NEW; END IF;
  BEGIN
    v_tx := substring(NEW.track from 4)::integer;
    -- Skip when lark_raw_uploads already tracked this transmitter reaching the server.
    IF EXISTS (
      SELECT 1 FROM public.lark_raw_uploads u
       WHERE u.recording_id = NEW.recording_id
         AND u.transmitter = v_tx
         AND u.state IN ('uploaded', 'processing', 'done')
    ) THEN
      RETURN NEW;
    END IF;
    SELECT COALESCE(r.session_id, r.armed_session_id), r.purpose INTO v_session, v_purpose
      FROM public.class_recordings r WHERE r.id = NEW.recording_id;
    IF v_session IS NULL OR v_purpose IS DISTINCT FROM 'lesson' THEN RETURN NEW; END IF;
    PERFORM public.zalo_teacher_alerts__enqueue(
      v_session,
      NEW.recording_id,
      'lark_uploaded',
      'lark:' || NEW.recording_id::text || ':tx:' || v_tx::text,
      jsonb_build_object('recording_id', NEW.recording_id, 'mics', jsonb_build_array(v_tx::text), 'via', 'track'),
      90,
      true,
      v_tx
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'zalo teacher alert (lark track) skipped: %', SQLSTATE;
  END;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts__on_lark_track_complete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_zalo_teacher_lark_track_complete ON public.class_recording_tracks;
CREATE TRIGGER zz_zalo_teacher_lark_track_complete
  AFTER INSERT OR UPDATE OF import_state ON public.class_recording_tracks
  FOR EACH ROW
  WHEN (NEW.import_state = 'complete' AND NEW.track ~ '^mic[1-8]$')
  EXECUTE FUNCTION public.zalo_teacher_alerts__on_lark_track_complete();

-- 3. Lesson report draft is ready to review
CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts__on_report_ready()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  v_title text;
BEGIN
  IF NEW.status IS DISTINCT FROM 'ready' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'ready' AND OLD.run = NEW.run THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.lesson_reports r WHERE r.session_id = NEW.session_id) THEN RETURN NEW; END IF;
  BEGIN
    v_title := NULLIF(btrim(COALESCE(NEW.body -> 'lesson' ->> 'title', '')), '');
    PERFORM public.zalo_teacher_alerts__enqueue(
      NEW.session_id,
      NULL,
      'report_ready',
      'report:' || NEW.session_id::text || ':run:' || NEW.run::text,
      jsonb_build_object('run', NEW.run, 'rebuild', NEW.run > 1, 'lesson_title', v_title),
      0,
      false,
      NULL
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'zalo teacher alert (report ready) skipped: %', SQLSTATE;
  END;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts__on_report_ready() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zz_zalo_teacher_report_ready ON public.lesson_report_drafts;
CREATE TRIGGER zz_zalo_teacher_report_ready
  AFTER INSERT OR UPDATE OF status, run ON public.lesson_report_drafts
  FOR EACH ROW
  WHEN (NEW.status = 'ready')
  EXECUTE FUNCTION public.zalo_teacher_alerts__on_report_ready();

-- ------------------------------------------------------------------ service-role queue claim & done

CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts_claim(p_limit integer DEFAULT 20)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  st record;
  k record;
  v_chat record;
  v_sess record;
  v_out jsonb := '[]'::jsonb;
  v_rec_id uuid;
  v_rec_complete boolean;
  v_students_mic boolean;
  v_all_mics jsonb;
  v_voice_q integer;
  v_has_voice_tbl boolean := to_regclass('public.lesson_monitor_voice_groups') IS NOT NULL
                         AND to_regclass('public.lesson_monitor_reports') IS NOT NULL;
BEGIN
  SELECT * INTO st FROM public.lesson_pack_settings WHERE id = 1;

  -- Reclaim rows left in 'sending' after a crashed worker, and expire anything older than 48 h.
  UPDATE public.zalo_teacher_alerts
     SET state = 'waiting'
   WHERE state = 'sending' AND claimed_at < now() - interval '5 minutes';

  UPDATE public.zalo_teacher_alerts
     SET state = 'expired', last_error = COALESCE(last_error, 'Could not be sent within 48 hours')
   WHERE state = 'waiting' AND created_at < now() - interval '48 hours';

  FOR k IN
    SELECT q.*
      FROM public.zalo_teacher_alerts q
     WHERE q.state = 'waiting' AND q.next_try_at <= now()
     ORDER BY q.created_at
     LIMIT GREATEST(LEAST(COALESCE(p_limit, 20), 40), 1)
     FOR UPDATE SKIP LOCKED
  LOOP
    IF NOT COALESCE(st.teacher_zalo, true) THEN
      UPDATE public.zalo_teacher_alerts SET state = 'expired', last_error = 'Teacher Zalo messages are switched off' WHERE id = k.id;
      CONTINUE;
    END IF;

    SELECT c.id, c.bot, c.chat_id INTO v_chat
      FROM public.lesson_pack_zalo z
      JOIN public.zalo_bot_chats c ON c.id = z.chat
      JOIN public.zalo_bots b ON b.id = c.bot AND b.token IS NOT NULL
     WHERE z.user_id = k.user_id AND c.blocked_at IS NULL;

    IF v_chat.id IS NULL THEN
      UPDATE public.zalo_teacher_alerts SET state = 'no_zalo' WHERE id = k.id;
      CONTINUE;
    END IF;

    SELECT se.id, se.date, se.start_time, se.end_time, c.name AS class_name INTO v_sess
      FROM public.sessions se
      JOIN public.classes c ON c.id = se.class_id
     WHERE se.id = k.session_id;

    IF NOT FOUND THEN
      UPDATE public.zalo_teacher_alerts SET state = 'expired', last_error = 'The lesson is no longer on the timetable' WHERE id = k.id;
      CONTINUE;
    END IF;

    -- Enrich with fresh upload/report state at send time.
    v_rec_id := k.recording_id;
    IF v_rec_id IS NULL THEN
      SELECT r.id INTO v_rec_id
        FROM public.class_recordings r
       WHERE (r.session_id = k.session_id OR r.armed_session_id = k.session_id)
         AND r.purpose = 'lesson' AND r.status <> 'deleted'
       ORDER BY (r.status = 'complete') DESC, r.created_at DESC
       LIMIT 1;
    END IF;

    v_rec_complete := false;
    v_students_mic := false;
    v_all_mics := '[]'::jsonb;
    v_voice_q := 0;

    IF v_rec_id IS NOT NULL THEN
      SELECT (r.status = 'complete') INTO v_rec_complete FROM public.class_recordings r WHERE r.id = v_rec_id;
      v_rec_complete := COALESCE(v_rec_complete, false);

      SELECT EXISTS (
        SELECT 1 FROM public.lark_raw_uploads u
         WHERE u.recording_id = v_rec_id AND u.state IN ('uploaded', 'processing', 'done')
           AND public.zalo_teacher_alerts__is_students_mic(u.source)
      ) OR EXISTS (
        SELECT 1 FROM public.class_recording_tracks t
         WHERE t.recording_id = v_rec_id AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
           AND public.zalo_teacher_alerts__is_students_mic(t.source)
      ) INTO v_students_mic;

      SELECT COALESCE(jsonb_agg(m ORDER BY (m::int)), '[]'::jsonb) INTO v_all_mics
        FROM (
          SELECT DISTINCT u.transmitter::text AS m
            FROM public.lark_raw_uploads u
           WHERE u.recording_id = v_rec_id AND u.state IN ('uploaded', 'processing', 'done')
             AND NOT public.zalo_teacher_alerts__is_students_mic(u.source)
          UNION
          SELECT DISTINCT substring(t.track from 4) AS m
            FROM public.class_recording_tracks t
           WHERE t.recording_id = v_rec_id AND t.track ~ '^mic[1-8]$' AND t.import_state = 'complete'
             AND NOT public.zalo_teacher_alerts__is_students_mic(t.source)
        ) x
       WHERE m ~ '^[1-8]$';

      IF k.kind = 'report_ready' AND v_has_voice_tbl THEN
        EXECUTE $q$
          SELECT count(*)::integer
            FROM public.lesson_monitor_voice_groups g
            JOIN public.lesson_monitor_reports mr ON mr.id = g.report_id
           WHERE mr.recording_id = $1 AND g.answer IS NULL
        $q$ INTO v_voice_q USING v_rec_id;
        v_voice_q := COALESCE(v_voice_q, 0);
      END IF;
    END IF;

    UPDATE public.zalo_teacher_alerts
       SET state = 'sending', claimed_at = now(), tries = tries + 1
     WHERE id = k.id;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', k.id,
      'kind', k.kind,
      'session_id', k.session_id,
      'bot', v_chat.bot,
      'chat', v_chat.id,
      'chat_id', v_chat.chat_id,
      'class_name', v_sess.class_name,
      'lesson_date', v_sess.date,
      'start_time', v_sess.start_time,
      'end_time', v_sess.end_time,
      'site_base', COALESCE(st.site_base, 'https://user.hanoienglish.com'),
      'recording_complete', v_rec_complete,
      'has_students_mic', v_students_mic,
      'all_mics', v_all_mics,
      'voice_questions', v_voice_q,
      'detail', k.detail
    ));
  END LOOP;

  RETURN v_out;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_teacher_alerts_claim(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.zalo_teacher_alerts_done(
  p_id uuid,
  p_outcome text,
  p_error text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $f$
DECLARE
  q public.zalo_teacher_alerts%ROWTYPE;
BEGIN
  SELECT * INTO q FROM public.zalo_teacher_alerts WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  IF p_outcome = 'ok' THEN
    UPDATE public.zalo_teacher_alerts
       SET state = 'sent', sent_at = now(), last_error = NULL
     WHERE id = p_id;
    UPDATE public.zalo_bot_chats c
       SET last_ok_at = now(), fails = 0
      FROM public.lesson_pack_zalo z
     WHERE z.user_id = q.user_id AND c.id = z.chat;
  ELSIF p_outcome = 'retry' AND q.tries < 5 THEN
    UPDATE public.zalo_teacher_alerts
       SET state = 'waiting',
           next_try_at = now() + make_interval(mins => 5 * q.tries),
           last_error = left(p_error, 500)
     WHERE id = p_id;
  ELSE
    UPDATE public.zalo_teacher_alerts
       SET state = 'failed',
           last_error = left(COALESCE(p_error, p_outcome), 500)
     WHERE id = p_id;
    IF p_outcome = 'gone' THEN
      UPDATE public.zalo_bot_chats c
         SET blocked_at = now()
        FROM public.lesson_pack_zalo z
       WHERE z.user_id = q.user_id AND c.id = z.chat;
    END IF;
  END IF;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_teacher_alerts_done(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_teacher_alerts_done(uuid, text, text) TO service_role;

-- ------------------------------------------------------------------ wake zalo-bot every minute when teacher alerts wait

DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'zalo teacher alerts: pg_cron, pg_net or schedule_runner missing - no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('zalo-bot'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'zalo-bot',
    '* * * * *',
    $cmd$
    select net.http_post(
      url := 'https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/zalo-bot',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFzd2dtYmVmaWtoc25ob2d0cnl2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc3MzQwNTYsImV4cCI6MjA5MzMxMDA1Nn0.ELWucKWBlB-SSW5XfewHiNeHWpIkzHe2W_gQYlJc2Gw',
        'x-schedule-runner-secret', (select token from public.schedule_runner where id = 1)),
      body := '{"action":"run"}'::jsonb,
      timeout_milliseconds := 120000)
    where exists (select 1 from public.zalo_bot_sends where state = 'waiting' and next_try_at <= now())
       or exists (select 1 from public.zalo_teacher_alerts where state = 'waiting' and next_try_at <= now());
    $cmd$);
END
$do$;
