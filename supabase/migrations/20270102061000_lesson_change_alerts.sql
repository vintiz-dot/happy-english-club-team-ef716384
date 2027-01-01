-- A lesson is cancelled, put back or moved: its families are told (the class calendar, 2 Jan 2027). STARTS OFF.
--
--   lesson_notice_settings  One row: a mode for each kind of message (off | test | on; both start off) and the one phone
--                           a test goes to. Only an admin changes them (Admin > Fix it).
--   lesson_changes          One open row per lesson that changed, with what the families were last told (was_*). A
--                           second change before the message goes keeps was_* and starts the wait again, so two quick
--                           changes are one message with the last state, and a lesson put back as it was is none.
--   lesson_notice_sends     One row per child, per way of sending (phone alert, Zalo). lesson_notice_tick turns the
--                           changes that are due into these; the edge functions parent-push and zalo-bot send them.
--
-- RULES
--   - Queued by a trigger on sessions, because several screens and functions change lessons. The trigger swallows its
--     own errors: a lesson is saved whatever happens here.
--   - Only a lesson still to come; only children enrolled that day and not on a break (pause_windows).
--   - All of a child's changes that are due go as ONE message: closing a day is one message, not one per lesson.
--   - From 08:00 up to 22:00 Hanoi. A lesson that starts within 12 hours goes at once, but never from 23:00 up to 06:00.
--   - Test writes only to the owner: the phone chosen here and the Zalo chosen for the bot's own tests, for one child.
--   - Zalo also obeys the bot's own switch, its class choice (zalo_bot__may_send) and is counted in its month.
--   - Turning a kind off, or from one mode to another, drops what waited.

CREATE TABLE IF NOT EXISTS public.lesson_notice_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  change_mode text NOT NULL DEFAULT 'off' CHECK (change_mode IN ('off', 'test', 'on')),
  reminder_mode text NOT NULL DEFAULT 'off' CHECK (reminder_mode IN ('off', 'test', 'on')),
  test_phone uuid REFERENCES public.parent_push_subs(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.lesson_notice_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.lesson_notice_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lesson_notice_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.lesson_notice_settings TO service_role;

CREATE TABLE IF NOT EXISTS public.lesson_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  was_date date NOT NULL,
  was_start time NOT NULL,
  was_end time,
  was_off boolean NOT NULL,
  first_at timestamptz NOT NULL DEFAULT now(),
  changed_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'told', 'dropped')),
  why text,
  closed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS lesson_changes_one_open ON public.lesson_changes (session_id) WHERE state = 'open';
CREATE INDEX IF NOT EXISTS lesson_changes_session ON public.lesson_changes (session_id);
ALTER TABLE public.lesson_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lesson_changes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.lesson_changes TO service_role;

CREATE TABLE IF NOT EXISTS public.lesson_notice_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('change', 'reminder')),
  channel text NOT NULL CHECK (channel IN ('phone', 'zalo')),
  mode text NOT NULL CHECK (mode IN ('test', 'on')),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  once text NOT NULL,                  -- what this message is about: the same one is never made twice
  items jsonb NOT NULL,
  first_start timestamp NOT NULL,      -- Hanoi time of the nearest lesson in it (for the hours rule)
  useless_at timestamptz NOT NULL,     -- never sent from this moment on
  state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'sending', 'sent', 'failed', 'expired')),
  attempts integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  reached integer,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  CONSTRAINT lesson_notice_sends_once UNIQUE (kind, channel, mode, student_id, once)
);
CREATE INDEX IF NOT EXISTS lesson_notice_sends_state ON public.lesson_notice_sends (state, next_try_at);
CREATE INDEX IF NOT EXISTS lesson_notice_sends_queued ON public.lesson_notice_sends (queued_at DESC);
CREATE INDEX IF NOT EXISTS lesson_notice_sends_student ON public.lesson_notice_sends (student_id);
ALTER TABLE public.lesson_notice_sends ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lesson_notice_sends FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.lesson_notice_sends TO service_role;

-- ------------------------------------------------------------------ the trigger

CREATE OR REPLACE FUNCTION public.lesson_changes__note()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_now timestamp := now() AT TIME ZONE 'Asia/Ho_Chi_Minh';
BEGIN
  BEGIN
    IF (SELECT change_mode FROM public.lesson_notice_settings WHERE id = 1) IN ('test', 'on')
       AND greatest(OLD.date + OLD.start_time, NEW.date + NEW.start_time) > v_now THEN
      INSERT INTO public.lesson_changes AS c (session_id, was_date, was_start, was_end, was_off)
      VALUES (NEW.id, OLD.date, OLD.start_time, OLD.end_time, OLD.status::text = 'Canceled')
      ON CONFLICT (session_id) WHERE state = 'open' DO UPDATE SET changed_at = now();
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'lesson change queue: %', SQLERRM;
  END;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_changes__note() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS lesson_changes__note ON public.sessions;
CREATE TRIGGER lesson_changes__note AFTER UPDATE OF status, date, start_time, end_time ON public.sessions
  FOR EACH ROW
  WHEN (OLD.date IS DISTINCT FROM NEW.date OR OLD.start_time IS DISTINCT FROM NEW.start_time
        OR OLD.end_time IS DISTINCT FROM NEW.end_time
        OR (OLD.status::text = 'Canceled') IS DISTINCT FROM (NEW.status::text = 'Canceled'))
  EXECUTE FUNCTION public.lesson_changes__note();

-- ------------------------------------------------------------------ helpers (nobody signed in may call them)

-- May a message about a lesson that starts at p_start (Hanoi) go out now?
CREATE OR REPLACE FUNCTION public.lesson_notice__hours_ok(p_start timestamp, p_now timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $f$
  SELECT CASE WHEN l.t::time >= TIME '08:00' AND l.t::time < TIME '22:00' THEN true
              ELSE p_start <= l.t + interval '12 hours' AND l.t::time >= TIME '06:00' AND l.t::time < TIME '23:00' END
    FROM (SELECT p_now AT TIME ZONE 'Asia/Ho_Chi_Minh' AS t) l
$f$;
REVOKE ALL ON FUNCTION public.lesson_notice__hours_ok(timestamp, timestamptz) FROM PUBLIC, anon, authenticated;

-- Is the child in this class on this day, and not on a break?
CREATE OR REPLACE FUNCTION public.lesson_notice__comes(p_student uuid, p_class uuid, p_date date)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT public.student_enrolled_on(p_student, p_class, p_date)
     AND NOT EXISTS (SELECT 1 FROM public.pause_windows p
                      WHERE p.student_id = p_student AND p.class_id = p_class AND p_date BETWEEN p.from_date AND p.to_date)
$f$;
REVOKE ALL ON FUNCTION public.lesson_notice__comes(uuid, uuid, date) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ changes -> messages (the timer, every minute)

-- A change waits 3 minutes after the lesson was last touched, and for a batch that is still running (any change in the
-- last minute), but never more than 10 minutes.
CREATE OR REPLACE FUNCTION public.lesson_notice_tick(p_now timestamptz DEFAULT now())
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_mode text;
  v_local timestamp := p_now AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_ids uuid[];
  v_n integer := 0;
BEGIN
  SELECT change_mode INTO v_mode FROM public.lesson_notice_settings WHERE id = 1;
  IF v_mode IS NULL OR v_mode = 'off' THEN RETURN 0; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.lesson_changes WHERE state = 'open') THEN RETURN 0; END IF;
  IF NOT pg_try_advisory_xact_lock(hashtext('lesson_notice_tick')) THEN RETURN 0; END IF;

  -- What there is to say about each open change that has settled.
  CREATE TEMP TABLE IF NOT EXISTS _lesson_notice_ready (
    id uuid, class_id uuid, what text, was_date date, now_date date, rel timestamp, item jsonb) ON COMMIT DROP;
  TRUNCATE _lesson_notice_ready;
  INSERT INTO _lesson_notice_ready
  SELECT x.id, x.class_id, x.what, x.was_date, x.date,
         CASE x.what WHEN 'cancelled' THEN x.was_date + x.was_start WHEN 'back' THEN x.date + x.start_time
              ELSE (SELECT min(v) FROM (VALUES (x.was_date + x.was_start), (x.date + x.start_time)) t(v) WHERE v > v_local) END,
         jsonb_strip_nulls(jsonb_build_object('what', x.what, 'class', btrim(x.class_name),
           'date', CASE WHEN x.what = 'cancelled' THEN x.was_date ELSE x.date END,
           'start', to_char(CASE WHEN x.what = 'cancelled' THEN x.was_start ELSE x.start_time END, 'HH24:MI'),
           'end', to_char(CASE WHEN x.what = 'cancelled' THEN x.was_end ELSE x.end_time END, 'HH24:MI'),
           'was_date', CASE WHEN x.what = 'moved' THEN x.was_date END,
           'was_start', CASE WHEN x.what = 'moved' THEN to_char(x.was_start, 'HH24:MI') END,
           'closed_vi', CASE WHEN x.what = 'cancelled' THEN z.name_vi END,
           'closed_en', CASE WHEN x.what = 'cancelled' THEN z.name_en END))
    FROM (
      SELECT c.id, c.was_date, c.was_start, c.was_end, s.class_id, s.date, s.start_time, s.end_time, k.name AS class_name,
             CASE WHEN NOT k.is_active OR s.status::text = 'Held' THEN 'none'
                  WHEN NOT c.was_off AND s.status::text = 'Canceled' THEN 'cancelled'
                  WHEN c.was_off AND s.status::text <> 'Canceled' THEN 'back'
                  WHEN c.was_off OR (c.was_date, c.was_start, c.was_end) IS NOT DISTINCT FROM (s.date, s.start_time, s.end_time) THEN 'none'
                  ELSE 'moved' END AS what
        FROM public.lesson_changes c JOIN public.sessions s ON s.id = c.session_id JOIN public.classes k ON k.id = s.class_id
       WHERE c.state = 'open' AND c.changed_at <= p_now - interval '3 minutes'
         AND (c.changed_at <= p_now - interval '10 minutes'
              OR NOT EXISTS (SELECT 1 FROM public.lesson_changes o WHERE o.state = 'open' AND o.changed_at > p_now - interval '1 minute'))
         FOR UPDATE OF c
    ) x
    LEFT JOIN public.closed_days z ON z.date = x.was_date AND z.opened_at IS NULL;

  UPDATE public.lesson_changes c
     SET state = 'dropped', closed_at = p_now, why = CASE WHEN r.what = 'none' THEN 'as it was before' ELSE 'the lesson has started' END
    FROM _lesson_notice_ready r
   WHERE c.id = r.id AND (r.what = 'none' OR r.rel IS NULL OR r.rel <= v_local);
  DELETE FROM _lesson_notice_ready WHERE what = 'none' OR rel IS NULL OR rel <= v_local;
  -- Not the hour for it: it stays open, so what changes in the night is one message in the morning.
  DELETE FROM _lesson_notice_ready WHERE NOT public.lesson_notice__hours_ok(rel, p_now);
  SELECT array_agg(id) INTO v_ids FROM _lesson_notice_ready;
  IF v_ids IS NULL THEN RETURN 0; END IF;

  WITH kids AS (
    SELECT r.id, r.item, r.rel, st.id AS student_id,
           row_number() OVER (PARTITION BY r.id ORDER BY st.full_name, st.id) AS nth
      FROM _lesson_notice_ready r
      JOIN public.students st ON st.is_active
       AND EXISTS (SELECT 1 FROM public.enrollments e WHERE e.student_id = st.id AND e.class_id = r.class_id)
       AND ((r.what <> 'back' AND public.lesson_notice__comes(st.id, r.class_id, r.was_date))
            OR (r.what <> 'cancelled' AND public.lesson_notice__comes(st.id, r.class_id, r.now_date)))
  ), messages AS (
    SELECT student_id, jsonb_agg(item ORDER BY rel, id) AS items, min(rel) AS first_start, max(rel) AS last_start,
           md5(string_agg(id::text, ',' ORDER BY id)) AS once
      FROM kids WHERE v_mode = 'on' OR nth = 1
     GROUP BY student_id
  )
  INSERT INTO public.lesson_notice_sends (kind, channel, mode, student_id, once, items, first_start, useless_at, next_try_at, queued_at)
  SELECT 'change', w.channel, v_mode, m.student_id, m.once, m.items, m.first_start,
         m.last_start AT TIME ZONE 'Asia/Ho_Chi_Minh', p_now, p_now
    FROM messages m CROSS JOIN (VALUES ('phone'), ('zalo')) w(channel)
   WHERE public.lesson_notice__reachable(m.student_id, w.channel, v_mode)
  ON CONFLICT ON CONSTRAINT lesson_notice_sends_once DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  UPDATE public.lesson_changes SET state = 'told', closed_at = p_now WHERE id = ANY (v_ids);
  RETURN v_n;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_notice_tick(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_notice_tick(timestamptz) TO service_role;

-- Is there anywhere to send it? Test: the owner's own phone or Zalo. On: a phone of the child's page, or a Zalo the
-- bot may write to now.
CREATE OR REPLACE FUNCTION public.lesson_notice__reachable(p_student uuid, p_channel text, p_mode text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT CASE
    WHEN p_channel = 'phone' AND p_mode = 'test' THEN
      EXISTS (SELECT 1 FROM public.lesson_notice_settings n WHERE n.id = 1 AND n.test_phone IS NOT NULL)
    WHEN p_channel = 'phone' THEN EXISTS (SELECT 1 FROM public.parent_push_subs p WHERE p.student_id = p_student)
    WHEN p_mode = 'test' THEN
      EXISTS (SELECT 1 FROM public.zalo_bot_settings z WHERE z.id = 1 AND z.mode IN ('test', 'on') AND z.test_chat IS NOT NULL)
    ELSE public.zalo_bot__may_send(p_student)
      AND EXISTS (SELECT 1 FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
                   WHERE l.student_id = p_student AND c.blocked_at IS NULL) END
$f$;
REVOKE ALL ON FUNCTION public.lesson_notice__reachable(uuid, text, text) FROM PUBLIC, anon, authenticated;

-- ------------------------------------------------------------------ the sender's side (service role)

-- Up to p_limit messages to send now by this channel, each marked 'sending' and never handed out twice.
CREATE OR REPLACE FUNCTION public.lesson_notice_claim(p_channel text, p_limit integer DEFAULT 20, p_now timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  n public.lesson_notice_settings%ROWTYPE;
  v_out jsonb := '[]'::jsonb;
  v_to jsonb;
  r record;
BEGIN
  SELECT * INTO n FROM public.lesson_notice_settings WHERE id = 1;
  UPDATE public.lesson_notice_sends SET state = 'expired', last_error = coalesce(last_error, 'Too late: it is no longer news')
   WHERE state = 'waiting' AND channel = p_channel AND useless_at <= p_now;
  UPDATE public.lesson_notice_sends SET state = 'failed', last_error = 'The send was interrupted; it may or may not have arrived.'
   WHERE state = 'sending' AND channel = p_channel AND claimed_at < p_now - interval '15 minutes';
  UPDATE public.lesson_notice_sends SET state = 'expired', last_error = 'Waiting when the mode changed'
   WHERE state = 'waiting' AND channel = p_channel
     AND mode IS DISTINCT FROM CASE kind WHEN 'change' THEN n.change_mode ELSE n.reminder_mode END;

  FOR r IN
    SELECT x.id, x.kind, x.mode, x.student_id, x.items, s.full_name
      FROM public.lesson_notice_sends x JOIN public.students s ON s.id = x.student_id
     WHERE x.state = 'waiting' AND x.channel = p_channel AND x.next_try_at <= p_now
       AND public.lesson_notice__hours_ok(x.first_start, p_now)
     ORDER BY x.queued_at, x.id
     LIMIT greatest(1, least(coalesce(p_limit, 20), 100))
     FOR UPDATE OF x SKIP LOCKED
  LOOP
    IF NOT public.lesson_notice__reachable(r.student_id, p_channel, r.mode) THEN
      v_to := '[]'::jsonb;
    ELSIF p_channel = 'phone' THEN
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth) ORDER BY p.created_at), '[]'::jsonb)
        INTO v_to FROM public.parent_push_subs p
       WHERE CASE WHEN r.mode = 'test' THEN p.id = n.test_phone ELSE p.student_id = r.student_id END;
    ELSE
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'bot', c.bot, 'chat_id', c.chat_id) ORDER BY c.id), '[]'::jsonb)
        INTO v_to FROM public.zalo_bot_chats c JOIN public.zalo_bots b ON b.id = c.bot AND b.token IS NOT NULL
       WHERE CASE WHEN r.mode = 'test' THEN c.id = (SELECT z.test_chat FROM public.zalo_bot_settings z WHERE z.id = 1)
                  ELSE c.blocked_at IS NULL AND c.id IN (SELECT l.chat FROM public.zalo_bot_links l WHERE l.student_id = r.student_id) END;
    END IF;
    IF jsonb_array_length(v_to) = 0 THEN
      UPDATE public.lesson_notice_sends SET state = 'failed', last_error = 'Nowhere to send it any more' WHERE id = r.id;
      CONTINUE;
    END IF;
    UPDATE public.lesson_notice_sends SET state = 'sending', claimed_at = p_now, attempts = attempts + 1 WHERE id = r.id;
    v_out := v_out || jsonb_build_object('id', r.id, 'kind', r.kind, 'mode', r.mode, 'student_name', r.full_name, 'items', r.items,
      'token', public.report_parent_link_token(r.student_id), 'to', v_to,
      'link_base', (SELECT z.link_base FROM public.zalo_bot_settings z WHERE z.id = 1));
  END LOOP;
  RETURN v_out;
END $f$;
REVOKE ALL ON FUNCTION public.lesson_notice_claim(text, integer, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_notice_claim(text, integer, timestamptz) TO service_role;

-- What happened to one message. The same rules as parent_push_done and zalo_bot_done: any phone or chat took it: sent;
-- otherwise p_retry tries again later, at most 5 times.
CREATE OR REPLACE FUNCTION public.lesson_notice_done(p_id uuid, p_ok uuid[], p_gone uuid[], p_bad uuid[],
  p_error text DEFAULT NULL, p_retry boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_channel text := (SELECT channel FROM public.lesson_notice_sends WHERE id = p_id);
BEGIN
  IF v_channel = 'phone' THEN
    DELETE FROM public.parent_push_subs WHERE id = ANY (coalesce(p_gone, '{}'));
    UPDATE public.parent_push_subs SET last_ok_at = now(), fails = 0, last_error = NULL WHERE id = ANY (coalesce(p_ok, '{}'));
    UPDATE public.parent_push_subs SET fails = fails + 1, last_error = left(p_error, 300) WHERE id = ANY (coalesce(p_bad, '{}'));
  ELSIF v_channel = 'zalo' THEN
    UPDATE public.zalo_bot_chats SET blocked_at = now() WHERE id = ANY (coalesce(p_gone, '{}'));
    UPDATE public.zalo_bot_chats SET last_ok_at = now(), fails = 0 WHERE id = ANY (coalesce(p_ok, '{}'));
    UPDATE public.zalo_bot_chats SET fails = fails + 1 WHERE id = ANY (coalesce(p_bad, '{}'));
  END IF;
  UPDATE public.lesson_notice_sends
     SET state = CASE WHEN coalesce(cardinality(p_ok), 0) > 0 THEN 'sent' WHEN p_retry AND attempts < 5 THEN 'waiting' ELSE 'failed' END,
         sent_at = CASE WHEN coalesce(cardinality(p_ok), 0) > 0 THEN now() END,
         reached = coalesce(cardinality(p_ok), 0),
         next_try_at = now() + make_interval(mins => 5 * attempts),
         last_error = CASE WHEN coalesce(cardinality(p_ok), 0) > 0 THEN NULL ELSE left(coalesce(p_error, 'Nobody took the message'), 500) END
   WHERE id = p_id AND state = 'sending';
END $f$;
REVOKE ALL ON FUNCTION public.lesson_notice_done(uuid, uuid[], uuid[], uuid[], text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_notice_done(uuid, uuid[], uuid[], uuid[], text, boolean) TO service_role;

-- ------------------------------------------------------------------ admin (Fix it)

CREATE OR REPLACE FUNCTION public.lesson_notice_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  n public.lesson_notice_settings%ROWTYPE;
  v_timers integer;  -- of the three below; fewer means messages wait for "Send waiting now"
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can see the lesson messages' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO n FROM public.lesson_notice_settings WHERE id = 1;
  BEGIN
    EXECUTE 'SELECT count(*) FROM cron.job WHERE active AND jobname IN (''lesson-notice-tick'', ''lesson-notice-phone'', ''lesson-notice-zalo'')' INTO v_timers;
  EXCEPTION WHEN OTHERS THEN v_timers := 0;
  END;
  RETURN jsonb_build_object(
    'timers_ready', v_timers = 3,
    'change_mode', n.change_mode, 'reminder_mode', n.reminder_mode, 'test_phone', n.test_phone,
    'zalo_mode', (SELECT z.mode FROM public.zalo_bot_settings z WHERE z.id = 1),
    'zalo_test_ready', (SELECT z.test_chat IS NOT NULL FROM public.zalo_bot_settings z WHERE z.id = 1),
    'changes_waiting', (SELECT count(*) FROM public.lesson_changes c WHERE c.state = 'open'),
    'phones', (SELECT coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'device', p.device, 'since', p.created_at, 'child', s.full_name)
                                         ORDER BY p.created_at DESC), '[]'::jsonb)
                 FROM public.parent_push_subs p JOIN public.students s ON s.id = p.student_id),
    'recent', (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.queued_at DESC), '[]'::jsonb) FROM (
                 SELECT m.id, m.kind, m.channel, m.mode, m.state, m.queued_at, m.sent_at, m.reached, m.last_error, m.items, s.full_name AS child
                   FROM public.lesson_notice_sends m JOIN public.students s ON s.id = m.student_id
                  ORDER BY m.queued_at DESC LIMIT 30) x));
END $f$;
REVOKE ALL ON FUNCTION public.lesson_notice_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_notice_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.lesson_notice_set(p_kind text, p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_was text := (SELECT change_mode FROM public.lesson_notice_settings WHERE id = 1);
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can change the lesson messages' USING ERRCODE = '42501';
  END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('change', 'reminder') OR p_mode IS NULL OR p_mode NOT IN ('off', 'test', 'on') THEN
    RAISE EXCEPTION 'Choose Off, Test or On' USING ERRCODE = '22023';
  END IF;
  UPDATE public.lesson_notice_settings
     SET change_mode = CASE WHEN p_kind = 'change' THEN p_mode ELSE change_mode END,
         reminder_mode = CASE WHEN p_kind = 'reminder' THEN p_mode ELSE reminder_mode END, updated_at = now()
   WHERE id = 1;
  UPDATE public.lesson_notice_sends SET state = 'expired', last_error = 'Waiting when the mode changed'
   WHERE kind = p_kind AND state = 'waiting' AND mode <> p_mode;
  IF p_kind = 'change' AND v_was <> p_mode THEN
    UPDATE public.lesson_changes SET state = 'dropped', why = 'the mode changed', closed_at = now() WHERE state = 'open';
  END IF;
  RETURN public.lesson_notice_status();
END $f$;
REVOKE ALL ON FUNCTION public.lesson_notice_set(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_notice_set(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.lesson_notice_test_phone(p_phone uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can choose the phone for tests' USING ERRCODE = '42501';
  END IF;
  IF p_phone IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.parent_push_subs WHERE id = p_phone) THEN
    RAISE EXCEPTION 'That phone has turned its alerts off' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.lesson_notice_settings SET test_phone = p_phone, updated_at = now() WHERE id = 1;
  RETURN public.lesson_notice_status();
END $f$;
REVOKE ALL ON FUNCTION public.lesson_notice_test_phone(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lesson_notice_test_phone(uuid) TO authenticated;

-- ------------------------------------------------------------------ the timers
-- One job turns changes into messages; two more wake the functions, only when a message waits. Their address and keys
-- are taken from the jobs that already wake those functions, so nothing about the server is written here.
DO $do$
DECLARE v_job text; v_from text; v_channel text; v_cmd text;
BEGIN
  IF to_regprocedure('cron.schedule(text,text,text)') IS NULL OR to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'lesson messages: no pg_cron, no timer.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('lesson-notice-tick'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule('lesson-notice-tick', '* * * * *', 'SELECT public.lesson_notice_tick();');
  FOR v_job, v_from, v_channel IN VALUES ('lesson-notice-phone', 'parent-push', 'phone'), ('lesson-notice-zalo', 'zalo-bot-homework', 'zalo') LOOP
    EXECUTE 'SELECT command FROM cron.job WHERE jobname = $1' INTO v_cmd USING v_from;
    IF v_cmd IS NULL OR v_cmd !~* '\mwhere\s+exists\M' THEN
      RAISE WARNING 'lesson messages: no timer % to copy, so % waits for a run by hand', v_from, v_channel;
      CONTINUE;
    END IF;
    v_cmd := regexp_replace(v_cmd, '\mwhere\s+exists\M.*$', '', 'i')
      || format('where exists (select 1 from public.lesson_notice_sends where state = ''waiting'' and channel = %L and next_try_at <= now());', v_channel);
    BEGIN EXECUTE 'SELECT cron.unschedule($1)' USING v_job; EXCEPTION WHEN OTHERS THEN NULL; END;
    EXECUTE 'SELECT cron.schedule($1, $2, $3)' USING v_job, '* * * * *', v_cmd;
  END LOOP;
END $do$;
