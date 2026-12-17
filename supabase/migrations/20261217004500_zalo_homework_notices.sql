-- New homework reaches parents on Zalo through the school's free Zalo Bot (owner, 17 Dec 2026: "check if the zalo
-- bot notifies parents when a homework is set for their students ... if not make it notify the parents").
--
-- Until now the bot sent approved lesson reports, pre-class reminders and admin broadcasts, but nothing when a
-- teacher set homework (the only notice was the in-app bell, notify_homework_assigned, which reaches a child's or
-- family's login and never Zalo). This file keeps the state; the edge function zalo-bot sends (runHomework) and the
-- words are homeworkMessage in _lib/zalo-bot-text.ts.
--
--   zalo_homework_settings  One row: enabled (default TRUE: the owner asked for it) and delay_minutes (default 10):
--                           a homework waits that long before it goes, so a teacher who fixes a typo, adds the due
--                           date or deletes a homework set by mistake does not send the wrong thing. The bot's own
--                           switch (zalo_bot_settings.mode) still rules: off sends nothing, test sends to the owner's
--                           chat only, on sends to parents.
--   zalo_homework_sends     One row per (homework, child), queued by a trigger on homeworks. ON CONFLICT DO NOTHING.
--                           Deleting the homework deletes its rows, so a homework removed within the delay is never
--                           announced. The sender groups what waits for one child into ONE message (a week of tiered
--                           homework posted at once is one message, not four).
--
-- Who is told: the children the homework is for (homework_is_for: student_ids, or the whole class when NULL), active,
-- enrolled in the class today, with a Zalo connected that has not blocked the bot. Not announced:
--   - homework already past its due date (history coming across from Pixel Pal, an old homework re-entered);
--   - homework from Pixel Pal (stars_homework_map) without a due date: the sync brings history too, and without a
--     due date there is no telling news from history;
--   - a lesson report's review quiz (lesson_review_quizzes): the report's own Zalo message goes at the same moment
--     with the link that opens the quiz.
-- Nothing here sends anything, and setting homework never fails because of Zalo: the trigger swallows its own errors.

-- ------------------------------------------------------------------ settings (service role; admins through functions)

CREATE TABLE IF NOT EXISTS public.zalo_homework_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  delay_minutes integer NOT NULL DEFAULT 10 CHECK (delay_minutes BETWEEN 0 AND 120),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.zalo_homework_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.zalo_homework_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zalo_homework_settings FROM anon, authenticated;
GRANT ALL ON public.zalo_homework_settings TO service_role;

-- ------------------------------------------------------------------ the queue

CREATE TABLE IF NOT EXISTS public.zalo_homework_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id uuid NOT NULL REFERENCES public.homeworks(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'waiting'
    CHECK (state IN ('waiting', 'sending', 'sent', 'test_sent', 'test_skipped', 'skipped', 'failed', 'expired')),
  mode text CHECK (mode IS NULL OR mode IN ('test', 'on')),
  chats integer,
  attempts integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  CONSTRAINT zalo_homework_sends_once UNIQUE (homework_id, student_id)
);
CREATE INDEX IF NOT EXISTS zalo_homework_sends_state ON public.zalo_homework_sends (state, next_try_at);
CREATE INDEX IF NOT EXISTS zalo_homework_sends_student ON public.zalo_homework_sends (student_id, state);
CREATE INDEX IF NOT EXISTS zalo_homework_sends_queued ON public.zalo_homework_sends (queued_at DESC);
ALTER TABLE public.zalo_homework_sends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_homework_sends_admin_read ON public.zalo_homework_sends;
CREATE POLICY zalo_homework_sends_admin_read ON public.zalo_homework_sends FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.zalo_homework_sends FROM anon, authenticated;
GRANT SELECT ON public.zalo_homework_sends TO authenticated;
GRANT ALL ON public.zalo_homework_sends TO service_role;

-- Queued when a homework is inserted (by a teacher, the lesson decks, the Pixel Pal sync or a report's quiz; the
-- claim sorts out the last two). Test mode queues every child the homework is for (the claim keeps one per homework);
-- on queues only a child with a Zalo connected. Never stops the insert.
CREATE OR REPLACE FUNCTION public.zalo_homework_sends__queue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_mode text;
  v_on boolean;
  v_delay integer;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
  BEGIN
    SELECT mode INTO v_mode FROM public.zalo_bot_settings WHERE id = 1;
    SELECT enabled, delay_minutes INTO v_on, v_delay FROM public.zalo_homework_settings WHERE id = 1;
    IF v_mode IN ('test', 'on') AND coalesce(v_on, false)
       AND (NEW.due_date IS NULL OR NEW.due_date >= v_today) THEN
      INSERT INTO public.zalo_homework_sends (homework_id, student_id, next_try_at)
      SELECT DISTINCT NEW.id, e.student_id, now() + make_interval(mins => coalesce(v_delay, 10))
        FROM public.enrollments e
        JOIN public.students s ON s.id = e.student_id AND s.is_active
       WHERE e.class_id = NEW.class_id
         AND e.start_date <= greatest(v_today, coalesce(NEW.due_date, v_today))
         AND (e.end_date IS NULL OR e.end_date >= v_today)
         AND public.homework_is_for(NEW.student_ids, e.student_id)
         AND (v_mode = 'test' OR EXISTS (SELECT 1 FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
                                          WHERE l.student_id = e.student_id AND c.blocked_at IS NULL))
      ON CONFLICT ON CONSTRAINT zalo_homework_sends_once DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'zalo homework queue: %', SQLERRM;
  END;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_homework_sends__queue() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zalo_homework_sends__queue ON public.homeworks;
CREATE TRIGGER zalo_homework_sends__queue AFTER INSERT ON public.homeworks
  FOR EACH ROW EXECUTE FUNCTION public.zalo_homework_sends__queue();

-- ------------------------------------------------------------------ the sender's side (service role)

-- Up to p_limit CHILDREN to write to now; each job carries every homework waiting for that child, marked 'sending',
-- and the chats to write to. Housekeeping first:
--   - waiting more than 48 h: expired;  'sending' for more than 15 min (the function stopped mid-way): failed;
--   - not news (see the top of the file), a child no longer in the class or no longer active: skipped, with why;
--   - test mode: only each homework's first child (by name) is sent, to the owner's chat; the rest test_skipped;
--   - on: a child with no Zalo connected any more: failed with why.
CREATE OR REPLACE FUNCTION public.zalo_homework_claim(p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  z public.zalo_bot_settings%ROWTYPE;
  v_on boolean;
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_out jsonb := '[]'::jsonb;
  r record;
  v_ids uuid[];
  v_chats jsonb;
  v_items jsonb;
BEGIN
  SELECT * INTO z FROM public.zalo_bot_settings WHERE id = 1;
  SELECT enabled INTO v_on FROM public.zalo_homework_settings WHERE id = 1;

  UPDATE public.zalo_homework_sends SET state = 'expired', last_error = coalesce(last_error, 'Could not be sent within 48 hours')
   WHERE state = 'waiting' AND queued_at < now() - interval '48 hours';
  UPDATE public.zalo_homework_sends
     SET state = 'failed', last_error = 'The send was interrupted; it may or may not have arrived. Send again only if the parent did not get it.'
   WHERE state = 'sending' AND claimed_at < now() - interval '15 minutes';

  IF z.mode IS NULL OR z.mode NOT IN ('test', 'on') OR NOT coalesce(v_on, false) THEN RETURN v_out; END IF;

  -- Not news, or not this child's any more.
  UPDATE public.zalo_homework_sends x SET state = 'skipped', last_error = 'The due date has passed'
    FROM public.homeworks h
   WHERE x.state = 'waiting' AND x.next_try_at <= now() AND h.id = x.homework_id AND h.due_date < v_today;
  UPDATE public.zalo_homework_sends x SET state = 'skipped', last_error = 'No longer in the class'
    FROM public.homeworks h
   WHERE x.state = 'waiting' AND x.next_try_at <= now() AND h.id = x.homework_id
     AND (NOT public.homework_is_for(h.student_ids, x.student_id)
          OR NOT EXISTS (SELECT 1 FROM public.enrollments e JOIN public.students s ON s.id = e.student_id AND s.is_active
                          WHERE e.student_id = x.student_id AND e.class_id = h.class_id
                            AND (e.end_date IS NULL OR e.end_date >= v_today)));
  IF to_regclass('public.lesson_review_quizzes') IS NOT NULL THEN
    EXECUTE $q$
      UPDATE public.zalo_homework_sends x SET state = 'skipped', last_error = 'A lesson report''s review quiz: the report''s message carries it'
       WHERE x.state = 'waiting' AND x.next_try_at <= now()
         AND EXISTS (SELECT 1 FROM public.lesson_review_quizzes lq WHERE lq.homework_id = x.homework_id)
    $q$;
  END IF;
  IF to_regclass('public.stars_homework_map') IS NOT NULL THEN
    EXECUTE $q$
      UPDATE public.zalo_homework_sends x SET state = 'skipped', last_error = 'From Pixel Pal without a due date: may be history'
        FROM public.homeworks h
       WHERE x.state = 'waiting' AND x.next_try_at <= now() AND h.id = x.homework_id AND h.due_date IS NULL
         AND EXISTS (SELECT 1 FROM public.stars_homework_map m WHERE m.homework_id = x.homework_id)
    $q$;
  END IF;

  IF z.mode = 'test' THEN
    UPDATE public.zalo_homework_sends x SET state = 'test_skipped', last_error = 'Test: one message per homework, to your own Zalo'
     WHERE x.state = 'waiting'
       AND EXISTS (SELECT 1 FROM public.zalo_homework_sends y JOIN public.students sy ON sy.id = y.student_id
                    JOIN public.students sx ON sx.id = x.student_id
                   WHERE y.homework_id = x.homework_id AND y.id <> x.id
                     AND (y.state IN ('sending', 'test_sent')
                          OR (y.state = 'waiting' AND (sy.full_name, y.id::text) < (sx.full_name, x.id::text))));
  END IF;

  FOR r IN
    SELECT x.student_id, min(x.queued_at) AS first_at
      FROM public.zalo_homework_sends x
     WHERE x.state = 'waiting' AND x.next_try_at <= now()
     GROUP BY x.student_id
     ORDER BY min(x.queued_at)
     LIMIT greatest(1, least(coalesce(p_limit, 20), 100))
  LOOP
    -- The claim itself: a second runner finds nothing 'waiting' left for this child.
    WITH c AS (
      UPDATE public.zalo_homework_sends
         SET state = 'sending', mode = z.mode, claimed_at = now(), attempts = attempts + 1
       WHERE student_id = r.student_id AND state = 'waiting' AND next_try_at <= now()
      RETURNING id)
    SELECT array_agg(id) INTO v_ids FROM c;
    IF v_ids IS NULL THEN CONTINUE; END IF;

    IF z.mode = 'test' THEN
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', ch.id, 'bot', ch.bot, 'chat_id', ch.chat_id)), '[]'::jsonb)
        INTO v_chats FROM public.zalo_bot_chats ch JOIN public.zalo_bots b ON b.id = ch.bot AND b.token IS NOT NULL
       WHERE ch.id = z.test_chat;
    ELSE
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', ch.id, 'bot', ch.bot, 'chat_id', ch.chat_id) ORDER BY l.created_at), '[]'::jsonb)
        INTO v_chats
        FROM public.zalo_bot_links l JOIN public.zalo_bot_chats ch ON ch.id = l.chat
        JOIN public.zalo_bots b ON b.id = ch.bot AND b.token IS NOT NULL
       WHERE l.student_id = r.student_id AND ch.blocked_at IS NULL;
    END IF;
    IF jsonb_array_length(v_chats) = 0 THEN
      UPDATE public.zalo_homework_sends
         SET state = 'failed',
             last_error = CASE WHEN z.mode = 'test' THEN 'Choose your own Zalo for tests first'
                               ELSE 'No Zalo is connected for this child any more' END
       WHERE id = ANY (v_ids);
      CONTINUE;
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'title', h.title,
             'body', left(coalesce(h.body, ''), 600),
             'due_date', CASE WHEN h.due_date IS NULL THEN NULL ELSE to_char(h.due_date, 'YYYY-MM-DD') END,
             'class_name', coalesce(c.name, ''),
             'kind', coalesce(h.submission_type, 'standard'))
             ORDER BY h.due_date NULLS LAST, h.created_at, h.id), '[]'::jsonb)
      INTO v_items
      FROM public.zalo_homework_sends x
      JOIN public.homeworks h ON h.id = x.homework_id
      LEFT JOIN public.classes c ON c.id = h.class_id
     WHERE x.id = ANY (v_ids);

    v_out := v_out || jsonb_build_object(
      'ids', to_jsonb(v_ids),
      'student_name', (SELECT s.full_name FROM public.students s WHERE s.id = r.student_id),
      'items', v_items,
      'link', z.link_base || '/student/assignments',
      'mode', z.mode,
      'chats', v_chats);
  END LOOP;
  RETURN v_out;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_homework_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_homework_claim(integer) TO service_role;

-- What Zalo answered for one child's message (every homework row in it). Same rules as zalo_bot_done: any chat took
-- it: sent; otherwise p_retry tries again later, up to 5 times; a chat Zalo will not deliver to is marked.
CREATE OR REPLACE FUNCTION public.zalo_homework_done(p_ids uuid[], p_ok uuid[], p_gone uuid[], p_bad uuid[],
  p_error text DEFAULT NULL, p_retry boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  UPDATE public.zalo_bot_chats SET blocked_at = now() WHERE id = ANY (coalesce(p_gone, '{}'));
  UPDATE public.zalo_bot_chats SET last_ok_at = now(), fails = 0 WHERE id = ANY (coalesce(p_ok, '{}'));
  UPDATE public.zalo_bot_chats SET fails = fails + 1 WHERE id = ANY (coalesce(p_bad, '{}'));

  IF coalesce(cardinality(p_ok), 0) > 0 THEN
    UPDATE public.zalo_homework_sends
       SET state = CASE WHEN mode = 'test' THEN 'test_sent' ELSE 'sent' END, sent_at = now(),
           chats = cardinality(p_ok), last_error = NULL
     WHERE id = ANY (coalesce(p_ids, '{}')) AND state = 'sending';
  ELSIF p_retry THEN
    UPDATE public.zalo_homework_sends
       SET state = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'waiting' END,
           next_try_at = now() + make_interval(mins => 5 * attempts), last_error = left(p_error, 500)
     WHERE id = ANY (coalesce(p_ids, '{}')) AND state = 'sending';
  ELSE
    UPDATE public.zalo_homework_sends
       SET state = 'failed', last_error = left(coalesce(p_error, 'Zalo did not take the message'), 500)
     WHERE id = ANY (coalesce(p_ids, '{}')) AND state = 'sending';
  END IF;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_homework_done(uuid[], uuid[], uuid[], uuid[], text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_homework_done(uuid[], uuid[], uuid[], uuid[], text, boolean) TO service_role;

-- Switching the bot's mode starts fresh, as for reports: what waited under the old mode is not sent under the new one.
CREATE OR REPLACE FUNCTION public.zalo_homework_sends__mode_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NEW.mode IS DISTINCT FROM OLD.mode THEN
    UPDATE public.zalo_homework_sends SET state = 'expired', last_error = 'Waiting when the mode changed'
     WHERE state = 'waiting';
  END IF;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_homework_sends__mode_changed() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zalo_homework_sends__mode_changed ON public.zalo_bot_settings;
CREATE TRIGGER zalo_homework_sends__mode_changed AFTER UPDATE OF mode ON public.zalo_bot_settings
  FOR EACH ROW EXECUTE FUNCTION public.zalo_homework_sends__mode_changed();

-- ------------------------------------------------------------------ admin (Fix it)

CREATE OR REPLACE FUNCTION public.zalo_homework_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE h public.zalo_homework_settings%ROWTYPE;
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can see the Zalo homework notices' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO h FROM public.zalo_homework_settings WHERE id = 1;
  RETURN jsonb_build_object(
    'enabled', coalesce(h.enabled, false),
    'delay_minutes', coalesce(h.delay_minutes, 10),
    'bot_mode', (SELECT mode FROM public.zalo_bot_settings WHERE id = 1),
    'waiting', (SELECT count(*) FROM public.zalo_homework_sends WHERE state IN ('waiting', 'sending')),
    'sent_7d', (SELECT count(*) FROM public.zalo_homework_sends WHERE state IN ('sent', 'test_sent') AND sent_at > now() - interval '7 days'),
    'failed_7d', (SELECT count(*) FROM public.zalo_homework_sends WHERE state IN ('failed', 'expired') AND queued_at > now() - interval '7 days'),
    'recent', (SELECT coalesce(jsonb_agg(x ORDER BY x.queued_at DESC), '[]'::jsonb) FROM (
                 SELECT z.id, z.state, z.queued_at, z.sent_at, z.last_error, z.chats,
                        s.full_name AS student_name, hw.title AS homework_title, hw.due_date, c.name AS class_name
                   FROM public.zalo_homework_sends z
                   JOIN public.students s ON s.id = z.student_id
                   JOIN public.homeworks hw ON hw.id = z.homework_id
                   LEFT JOIN public.classes c ON c.id = hw.class_id
                  ORDER BY z.queued_at DESC LIMIT 30) x));
END $f$;
REVOKE ALL ON FUNCTION public.zalo_homework_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_homework_status() TO authenticated;

-- On or off, and the wait. Turning it off expires what waited (nothing goes out later by surprise).
CREATE OR REPLACE FUNCTION public.zalo_homework_set(p_enabled boolean DEFAULT NULL, p_delay_minutes integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can change the Zalo homework notices' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_delay_minutes IS NOT NULL AND p_delay_minutes NOT BETWEEN 0 AND 120 THEN
    RAISE EXCEPTION 'The wait is 0 to 120 minutes' USING ERRCODE = '22023';
  END IF;
  UPDATE public.zalo_homework_settings
     SET enabled = coalesce(p_enabled, enabled), delay_minutes = coalesce(p_delay_minutes, delay_minutes), updated_at = now()
   WHERE id = 1;
  IF p_enabled IS FALSE THEN
    UPDATE public.zalo_homework_sends SET state = 'expired', last_error = 'Homework notices were switched off'
     WHERE state = 'waiting';
  END IF;
  RETURN public.zalo_homework_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_homework_set(boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_homework_set(boolean, integer) TO authenticated;

-- A failed or expired homework message goes again (once more through the queue).
CREATE OR REPLACE FUNCTION public.zalo_homework_send_again(p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can send a Zalo message again' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.zalo_homework_sends SET state = 'waiting', attempts = 0, next_try_at = now(), queued_at = now(), last_error = NULL
   WHERE id = p_id AND state IN ('failed', 'expired', 'test_skipped');
  RETURN FOUND;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_homework_send_again(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_homework_send_again(uuid) TO authenticated;

-- ------------------------------------------------------------------ the timer
-- Every minute, ONLY when a homework message is due (one cheap EXISTS otherwise). "run" also sends reports,
-- reminders and teachers' messages, exactly as the zalo-bot timer does. Skipped with a NOTICE where pg_cron / pg_net /
-- the runner table are missing (the test database).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'zalo homework notices: pg_cron, pg_net or schedule_runner missing - no timer. Admin > Fix it > Send waiting now works by hand.';
    RETURN;
  END IF;
  BEGIN PERFORM cron.unschedule('zalo-bot-homework'); EXCEPTION WHEN OTHERS THEN NULL; END;
  PERFORM cron.schedule(
    'zalo-bot-homework',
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
    where exists (select 1 from public.zalo_homework_sends where state = 'waiting' and next_try_at <= now());
    $cmd$);
END
$do$;
