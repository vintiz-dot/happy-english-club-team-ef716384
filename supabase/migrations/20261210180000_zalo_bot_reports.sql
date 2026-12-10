-- Lesson reports to parents on Zalo by a free Zalo Bot (owner, 10 Dec 2026: "once the teacher approves the reports
-- the parents gets notified automatically on zalo"; the paid ZNS route of 20261209200000 stays parked).
--
-- Zalo Bot Platform (docs.zaloplatforms.com/docs/BOT, read 10 Dec 2026): a bot is made inside Zalo ("Zalo Bot
-- Manager" > Tạo bot), free: up to 3 bots, 50 people per bot, 3,000 messages a month. A bot can only write to a
-- person who wrote to it first. So a parent CONNECTS once: the child's report page shows an 8-digit code, the parent
-- sends it to the bot, and from then on every approved report for that child (and the child's brothers and sisters
-- in the same family) arrives as a Zalo message with the link to the page. The edge function zalo-bot talks to Zalo;
-- this file keeps the state.
--
--   zalo_bots            Up to 3 rows, service role only: the bot's token, the secret Zalo sends back on every
--                        message to us (X-Bot-Api-Secret-Token), the name and link parents see.
--   zalo_bot_settings    One row: mode off (nothing is queued, the page shows no card), test (each report's FIRST
--                        child only, to the owner's own chat, never to a parent), on (to parents).
--   report_parent_links.zalo_code   The child's 8-digit code, made the first time the page asks. A new link (New
--                        link on Fix it) drops the code and every Zalo connected through it.
--   zalo_bot_chats       One row per person who wrote to a bot. 5 wrong codes lock the chat for 24 hours.
--   zalo_bot_links       Which children a chat gets (at most 6 chats per child).
--   zalo_bot_sends       One row per (report, child), made when the child's part is written by an approval. A
--                        re-approval writes the parts again: ON CONFLICT DO NOTHING, so a parent never gets the same
--                        lesson twice.
--   zalo_bot_usage       Messages sent per bot per Hanoi month (the free plan's 3,000).
--
-- Nothing here sends anything, and an approval never fails because of Zalo: the queueing trigger swallows its own
-- errors with a warning.

-- ------------------------------------------------------------------ the bots (service role only)

CREATE TABLE IF NOT EXISTS public.zalo_bots (
  id smallint PRIMARY KEY CHECK (id BETWEEN 1 AND 3),
  token text CHECK (token IS NULL OR length(token) BETWEEN 10 AND 400),
  secret text CHECK (secret IS NULL OR length(secret) BETWEEN 8 AND 256),
  bot_id text CHECK (bot_id IS NULL OR length(bot_id) <= 60),
  account_name text CHECK (account_name IS NULL OR length(account_name) <= 120),
  display_name text CHECK (display_name IS NULL OR length(display_name) <= 80),
  share_link text CHECK (share_link IS NULL OR share_link ~ '^https://zalo\.me/[A-Za-z0-9/_.?=&%-]{1,200}$'),
  connected_at timestamptz,
  webhook_ok boolean,
  webhook_hint text CHECK (webhook_hint IS NULL OR length(webhook_hint) <= 300),
  checked_at timestamptz,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  last_error_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.zalo_bots (id) VALUES (1), (2), (3) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.zalo_bots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zalo_bots FROM anon, authenticated;
GRANT ALL ON public.zalo_bots TO service_role;

CREATE TABLE IF NOT EXISTS public.zalo_bot_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot smallint NOT NULL REFERENCES public.zalo_bots(id),
  chat_id text NOT NULL CHECK (length(chat_id) BETWEEN 1 AND 100),
  display_name text CHECK (display_name IS NULL OR length(display_name) <= 120),
  first_at timestamptz NOT NULL DEFAULT now(),
  last_in_at timestamptz NOT NULL DEFAULT now(),
  wrong_tries integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_help_at timestamptz,
  blocked_at timestamptz,
  last_ok_at timestamptz,
  fails integer NOT NULL DEFAULT 0,
  CONSTRAINT zalo_bot_chats_once UNIQUE (bot, chat_id)
);
ALTER TABLE public.zalo_bot_chats ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_bot_chats_admin_read ON public.zalo_bot_chats;
CREATE POLICY zalo_bot_chats_admin_read ON public.zalo_bot_chats FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.zalo_bot_chats FROM anon, authenticated;
GRANT SELECT ON public.zalo_bot_chats TO authenticated;
GRANT ALL ON public.zalo_bot_chats TO service_role;

CREATE TABLE IF NOT EXISTS public.zalo_bot_links (
  chat uuid NOT NULL REFERENCES public.zalo_bot_chats(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat, student_id)
);
CREATE INDEX IF NOT EXISTS zalo_bot_links_student ON public.zalo_bot_links (student_id);
ALTER TABLE public.zalo_bot_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_bot_links_admin_read ON public.zalo_bot_links;
CREATE POLICY zalo_bot_links_admin_read ON public.zalo_bot_links FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.zalo_bot_links FROM anon, authenticated;
GRANT SELECT ON public.zalo_bot_links TO authenticated;
GRANT ALL ON public.zalo_bot_links TO service_role;

CREATE TABLE IF NOT EXISTS public.zalo_bot_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mode text NOT NULL DEFAULT 'off' CHECK (mode IN ('off', 'test', 'on')),
  test_chat uuid REFERENCES public.zalo_bot_chats(id) ON DELETE SET NULL,
  link_base text NOT NULL DEFAULT 'https://happy-class-mate.pages.dev'
    CHECK (link_base ~ '^https://[a-z0-9.-]{3,100}$'),
  last_run_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.zalo_bot_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.zalo_bot_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zalo_bot_settings FROM anon, authenticated;
GRANT ALL ON public.zalo_bot_settings TO service_role;

CREATE TABLE IF NOT EXISTS public.zalo_bot_usage (
  bot smallint NOT NULL REFERENCES public.zalo_bots(id),
  month date NOT NULL,
  messages integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bot, month)
);
ALTER TABLE public.zalo_bot_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zalo_bot_usage FROM anon, authenticated;
GRANT ALL ON public.zalo_bot_usage TO service_role;

-- ------------------------------------------------------------------ the child's code

ALTER TABLE public.report_parent_links ADD COLUMN IF NOT EXISTS zalo_code text;
ALTER TABLE public.report_parent_links DROP CONSTRAINT IF EXISTS report_parent_links_zalo_code_shape;
ALTER TABLE public.report_parent_links ADD CONSTRAINT report_parent_links_zalo_code_shape
  CHECK (zalo_code IS NULL OR zalo_code ~ '^[0-9]{8}$');
CREATE UNIQUE INDEX IF NOT EXISTS report_parent_links_zalo_code ON public.report_parent_links (zalo_code)
  WHERE zalo_code IS NOT NULL;

-- The child's code, made the first time (the page link too). Eight digits, never starting with 0, drawn from
-- gen_random_uuid's random bits; tried again on the rare clash. Eight, not six: with five tries a day per Zalo
-- account, ten accounts guessing all year have about 1 chance in 100 of hitting one of sixty children's codes (with
-- six digits it would be better than even).
CREATE OR REPLACE FUNCTION public.zalo_bot__code(p_student uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_code text; v_try integer := 0;
BEGIN
  PERFORM public.report_parent_link_token(p_student);
  SELECT zalo_code INTO v_code FROM public.report_parent_links WHERE student_id = p_student;
  WHILE v_code IS NULL AND v_try < 20 LOOP
    v_try := v_try + 1;
    BEGIN
      UPDATE public.report_parent_links
         SET zalo_code = (10000000 + (('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 90000000))::text
       WHERE student_id = p_student AND zalo_code IS NULL;
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    SELECT zalo_code INTO v_code FROM public.report_parent_links WHERE student_id = p_student;
  END LOOP;
  RETURN v_code;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot__code(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__code(uuid) TO service_role;

-- A new link for a child: the old code stops working and every Zalo connected through it stops getting this child.
CREATE OR REPLACE FUNCTION public.report_parent_links__zalo_reset()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NEW.token IS DISTINCT FROM OLD.token THEN
    NEW.zalo_code := NULL;
    DELETE FROM public.zalo_bot_links WHERE student_id = NEW.student_id;
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS report_parent_links__zalo_reset ON public.report_parent_links;
CREATE TRIGGER report_parent_links__zalo_reset BEFORE UPDATE OF token ON public.report_parent_links
  FOR EACH ROW EXECUTE FUNCTION public.report_parent_links__zalo_reset();

-- The bot a new parent is pointed to: the first connected bot with room (50 people on the free plan; 48 leaves the
-- owner's own chat and one spare). NULL when none.
CREATE OR REPLACE FUNCTION public.zalo_bot__open_bot()
RETURNS smallint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT b.id FROM public.zalo_bots b
   WHERE b.token IS NOT NULL AND b.secret IS NOT NULL
     AND (SELECT count(*) FROM public.zalo_bot_chats c WHERE c.bot = b.id AND c.blocked_at IS NULL) < 48
   ORDER BY b.id LIMIT 1
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot__open_bot() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__open_bot() TO service_role;

-- The page's "Get each report on Zalo" card (anon, by the secret link). on = false: show nothing.
CREATE OR REPLACE FUNCTION public.parent_link_zalo(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid := public.parent_link_student(p_token);
  v_bot smallint; v_connected integer; b public.zalo_bots%ROWTYPE;
BEGIN
  IF v_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  IF (SELECT mode FROM public.zalo_bot_settings WHERE id = 1) IS DISTINCT FROM 'on' THEN
    RETURN jsonb_build_object('on', false);
  END IF;
  SELECT count(*)::integer INTO v_connected
    FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
   WHERE l.student_id = v_student AND c.blocked_at IS NULL;
  -- A family already connected keeps seeing its own bot; a new one gets the bot with room.
  SELECT c.bot INTO v_bot FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
    JOIN public.zalo_bots zb ON zb.id = c.bot AND zb.token IS NOT NULL
   WHERE l.student_id = v_student AND c.blocked_at IS NULL ORDER BY l.created_at LIMIT 1;
  v_bot := coalesce(v_bot, public.zalo_bot__open_bot());
  IF v_bot IS NULL THEN RETURN jsonb_build_object('on', false); END IF;
  SELECT * INTO b FROM public.zalo_bots WHERE id = v_bot;
  RETURN jsonb_build_object(
    'on', true,
    'code', public.zalo_bot__code(v_student),
    'bot_name', coalesce(nullif(b.display_name, ''), 'Bot Happy English Club'),
    'bot_link', b.share_link,
    'connected', v_connected);
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_zalo(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_zalo(text) TO anon, authenticated, service_role;

-- ------------------------------------------------------------------ a message from a person to a bot (service role)

-- What the edge function should answer. reply: linked | full | wrong | locked | stopped | help | help_linked.
-- send = false: say nothing (the help text goes at most once in 12 hours to one chat, so chatter does not use up the
-- month's messages). names: the children this chat now gets. left: tries left before the lock.
CREATE OR REPLACE FUNCTION public.zalo_bot_message(p_bot smallint, p_chat text, p_name text, p_text text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  c public.zalo_bot_chats%ROWTYPE;
  v_text text := lower(btrim(coalesce(p_text, '')));
  v_code text; v_student uuid; v_family uuid; v_added integer := 0; v_n integer; k record;
  v_names jsonb; v_send boolean;
BEGIN
  IF p_chat IS NULL OR btrim(p_chat) = '' OR NOT EXISTS (SELECT 1 FROM public.zalo_bots WHERE id = p_bot) THEN
    RETURN jsonb_build_object('reply', 'none', 'send', false);
  END IF;
  INSERT INTO public.zalo_bot_chats (bot, chat_id, display_name)
  VALUES (p_bot, left(btrim(p_chat), 100), nullif(left(btrim(coalesce(p_name, '')), 120), ''))
  ON CONFLICT ON CONSTRAINT zalo_bot_chats_once
  DO UPDATE SET last_in_at = now(), blocked_at = NULL, fails = 0,
                display_name = coalesce(EXCLUDED.display_name, public.zalo_bot_chats.display_name)
  RETURNING * INTO c;

  IF v_text ~ '^(stop|dừng|dung|hủy|huy|ngừng|ngung)[ .!]*$' THEN
    DELETE FROM public.zalo_bot_links WHERE chat = c.id;
    RETURN jsonb_build_object('reply', 'stopped', 'send', true, 'names', '[]'::jsonb);
  END IF;

  -- "48291357", "4829 1357", "mã 48291357": one group of exactly eight digits.
  v_code := substring(regexp_replace(v_text, '([0-9])[ .-]([0-9])', '\1\2', 'g') from '(?:^|[^0-9])([0-9]{8})(?:[^0-9]|$)');

  IF v_code IS NOT NULL THEN
    IF c.locked_until IS NOT NULL AND c.locked_until > now() THEN
      RETURN jsonb_build_object('reply', 'locked', 'send', true, 'names', '[]'::jsonb);
    END IF;
    SELECT l.student_id INTO v_student FROM public.report_parent_links l WHERE l.zalo_code = v_code;
    IF v_student IS NULL THEN
      IF c.wrong_tries + 1 >= 5 THEN
        UPDATE public.zalo_bot_chats SET wrong_tries = 0, locked_until = now() + interval '24 hours' WHERE id = c.id;
        RETURN jsonb_build_object('reply', 'locked', 'send', true, 'names', '[]'::jsonb);
      END IF;
      UPDATE public.zalo_bot_chats SET wrong_tries = wrong_tries + 1 WHERE id = c.id;
      RETURN jsonb_build_object('reply', 'wrong', 'send', true, 'left', 5 - (c.wrong_tries + 1), 'names', '[]'::jsonb);
    END IF;

    SELECT s.family_id INTO v_family FROM public.students s WHERE s.id = v_student;
    FOR k IN
      SELECT s.id FROM public.students s
       WHERE s.id = v_student OR (v_family IS NOT NULL AND s.family_id = v_family AND s.is_active)
    LOOP
      IF EXISTS (SELECT 1 FROM public.zalo_bot_links WHERE chat = c.id AND student_id = k.id) THEN
        v_added := v_added + 1;
        CONTINUE;
      END IF;
      SELECT count(*) INTO v_n FROM public.zalo_bot_links l JOIN public.zalo_bot_chats cc ON cc.id = l.chat
       WHERE l.student_id = k.id AND cc.blocked_at IS NULL;
      IF v_n >= 6 THEN CONTINUE; END IF;
      INSERT INTO public.zalo_bot_links (chat, student_id) VALUES (c.id, k.id) ON CONFLICT DO NOTHING;
      v_added := v_added + 1;
    END LOOP;
    UPDATE public.zalo_bot_chats SET wrong_tries = 0, locked_until = NULL WHERE id = c.id;
    IF v_added = 0 THEN
      RETURN jsonb_build_object('reply', 'full', 'send', true, 'names', '[]'::jsonb);
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(s.full_name ORDER BY s.full_name), '[]'::jsonb) INTO v_names
    FROM public.zalo_bot_links l JOIN public.students s ON s.id = l.student_id WHERE l.chat = c.id;

  IF v_code IS NOT NULL THEN
    RETURN jsonb_build_object('reply', 'linked', 'send', true, 'names', v_names);
  END IF;

  v_send := c.last_help_at IS NULL OR c.last_help_at < now() - interval '12 hours';
  IF v_send THEN UPDATE public.zalo_bot_chats SET last_help_at = now() WHERE id = c.id; END IF;
  RETURN jsonb_build_object('reply', CASE WHEN jsonb_array_length(v_names) > 0 THEN 'help_linked' ELSE 'help' END,
                            'send', v_send, 'names', v_names);
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_message(smallint, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot_message(smallint, text, text, text) TO service_role;

-- One more message went out through a bot (reports, answers, tests): the month's count.
CREATE OR REPLACE FUNCTION public.zalo_bot_count(p_bot smallint, p_n integer DEFAULT 1)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $f$
  INSERT INTO public.zalo_bot_usage (bot, month, messages)
  VALUES (p_bot, date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, greatest(coalesce(p_n, 1), 0))
  ON CONFLICT (bot, month) DO UPDATE SET messages = public.zalo_bot_usage.messages + EXCLUDED.messages
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot_count(smallint, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot_count(smallint, integer) TO service_role;

-- ------------------------------------------------------------------ the queue

CREATE TABLE IF NOT EXISTS public.zalo_bot_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.lesson_reports(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'waiting'
    CHECK (state IN ('waiting', 'sending', 'sent', 'test_sent', 'test_skipped', 'failed', 'expired')),
  mode text CHECK (mode IS NULL OR mode IN ('test', 'on')),
  chats integer,
  attempts integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text CHECK (last_error IS NULL OR length(last_error) <= 500),
  CONSTRAINT zalo_bot_sends_once UNIQUE (report_id, student_id)
);
CREATE INDEX IF NOT EXISTS zalo_bot_sends_state ON public.zalo_bot_sends (state, next_try_at);
CREATE INDEX IF NOT EXISTS zalo_bot_sends_queued ON public.zalo_bot_sends (queued_at DESC);
ALTER TABLE public.zalo_bot_sends ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS zalo_bot_sends_admin_read ON public.zalo_bot_sends;
CREATE POLICY zalo_bot_sends_admin_read ON public.zalo_bot_sends FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.zalo_bot_sends FROM anon, authenticated;
GRANT SELECT ON public.zalo_bot_sends TO authenticated;
GRANT ALL ON public.zalo_bot_sends TO service_role;

-- Queued when a child's part is written by an approval: in test mode always (the claim keeps one per lesson), when
-- on only for a child with a Zalo connected. Only lessons of the last 3 days: a report approved again long after its
-- lesson is not news. Never stops the approval.
CREATE OR REPLACE FUNCTION public.zalo_bot_sends__queue()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_mode text;
BEGIN
  BEGIN
    SELECT mode INTO v_mode FROM public.zalo_bot_settings WHERE id = 1;
    IF v_mode IN ('test', 'on')
       AND (v_mode = 'test' OR EXISTS (SELECT 1 FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
                                        WHERE l.student_id = NEW.student_id AND c.blocked_at IS NULL))
       AND EXISTS (SELECT 1 FROM public.lesson_reports r JOIN public.sessions s ON s.id = r.session_id
                    WHERE r.id = NEW.report_id AND s.date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 3) THEN
      INSERT INTO public.zalo_bot_sends (report_id, student_id)
      VALUES (NEW.report_id, NEW.student_id)
      ON CONFLICT ON CONSTRAINT zalo_bot_sends_once DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'zalo bot queue: %', SQLERRM;
  END;
  RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS zalo_bot_sends__queue ON public.lesson_report_students;
CREATE TRIGGER zalo_bot_sends__queue AFTER INSERT ON public.lesson_report_students
  FOR EACH ROW EXECUTE FUNCTION public.zalo_bot_sends__queue();

-- ------------------------------------------------------------------ the sender's side (service role)

-- Up to p_limit messages to send now, each marked 'sending', with the chats to write to. Housekeeping first:
--   - waiting more than 48 h: expired;
--   - 'sending' for more than 15 min (the function stopped mid-way): failed, "may or may not have arrived";
--   - test mode: only each report's first child (by name) is sent, to the owner's chat; the rest test_skipped;
--   - on: a child with no Zalo connected any more: failed with why.
CREATE OR REPLACE FUNCTION public.zalo_bot_claim(p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  z public.zalo_bot_settings%ROWTYPE;
  v_out jsonb := '[]'::jsonb;
  r record;
  v_chats jsonb;
  v_clips integer;
BEGIN
  SELECT * INTO z FROM public.zalo_bot_settings WHERE id = 1;
  UPDATE public.zalo_bot_settings SET last_run_at = now() WHERE id = 1;

  UPDATE public.zalo_bot_sends SET state = 'expired', last_error = coalesce(last_error, 'Could not be sent within 48 hours')
   WHERE state = 'waiting' AND queued_at < now() - interval '48 hours';
  UPDATE public.zalo_bot_sends
     SET state = 'failed', last_error = 'The send was interrupted; it may or may not have arrived. Send again only if the parent did not get it.'
   WHERE state = 'sending' AND claimed_at < now() - interval '15 minutes';

  IF z.mode NOT IN ('test', 'on') THEN RETURN v_out; END IF;

  IF z.mode = 'test' THEN
    UPDATE public.zalo_bot_sends x SET state = 'test_skipped', last_error = 'Test: one message per lesson, to your own Zalo'
     WHERE x.state = 'waiting'
       AND EXISTS (SELECT 1 FROM public.zalo_bot_sends y JOIN public.students sy ON sy.id = y.student_id
                    JOIN public.students sx ON sx.id = x.student_id
                   WHERE y.report_id = x.report_id AND y.id <> x.id
                     AND (y.state IN ('sending', 'test_sent')
                          OR (y.state = 'waiting' AND (sy.full_name, y.id::text) < (sx.full_name, x.id::text))));
  END IF;

  FOR r IN
    SELECT x.id, x.report_id, x.student_id, s.full_name, c.name AS class_name, ss.date AS lesson_date,
           coalesce(nullif(rp.class_part -> 'lesson' ->> 'title_vi', ''), nullif(rp.class_part -> 'lesson' ->> 'title', '')) AS lesson_title,
           CASE WHEN (ls.part ->> 'points') ~ '^[0-9]{1,4}$' THEN (ls.part ->> 'points')::integer ELSE 0 END AS points
      FROM public.zalo_bot_sends x
      JOIN public.students s ON s.id = x.student_id
      JOIN public.lesson_reports rp ON rp.id = x.report_id
      JOIN public.sessions ss ON ss.id = rp.session_id
      LEFT JOIN public.classes c ON c.id = ss.class_id
      LEFT JOIN public.lesson_report_students ls ON ls.report_id = x.report_id AND ls.student_id = x.student_id
     WHERE x.state = 'waiting' AND x.next_try_at <= now()
     ORDER BY x.queued_at
     LIMIT greatest(1, least(coalesce(p_limit, 20), 100))
     FOR UPDATE OF x SKIP LOCKED
  LOOP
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
      UPDATE public.zalo_bot_sends
         SET state = 'failed',
             last_error = CASE WHEN z.mode = 'test' THEN 'Choose your own Zalo for tests first'
                               ELSE 'No Zalo is connected for this child any more' END
       WHERE id = r.id;
      CONTINUE;
    END IF;
    v_clips := 0;
    BEGIN
      SELECT count(*)::integer INTO v_clips FROM public._lesson_report_clips(r.student_id, ARRAY[r.report_id]);
    EXCEPTION WHEN OTHERS THEN v_clips := 0;
    END;
    UPDATE public.zalo_bot_sends SET state = 'sending', mode = z.mode, claimed_at = now(), attempts = attempts + 1
     WHERE id = r.id;
    v_out := v_out || jsonb_build_object(
      'id', r.id, 'student_name', r.full_name, 'class_name', coalesce(r.class_name, ''),
      'lesson_date', to_char(r.lesson_date, 'YYYY-MM-DD'), 'lesson_title', coalesce(r.lesson_title, ''),
      'points', coalesce(r.points, 0), 'clips', coalesce(v_clips, 0),
      'link', z.link_base || '/r/' || public.report_parent_link_token(r.student_id),
      'mode', z.mode, 'chats', v_chats);
  END LOOP;
  RETURN v_out;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_claim(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot_claim(integer) TO service_role;

-- What Zalo answered for one report. p_ok: chats that took it; p_gone: chats Zalo will not deliver to (the person
-- removed or blocked the bot: marked, not deleted, and writing to the bot again brings them back); p_bad: other
-- refusals. Any chat took it: sent. Otherwise p_retry (network, Zalo busy) tries again later, up to 5 times.
CREATE OR REPLACE FUNCTION public.zalo_bot_done(p_id uuid, p_ok uuid[], p_gone uuid[], p_bad uuid[],
  p_error text DEFAULT NULL, p_retry boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  UPDATE public.zalo_bot_chats SET blocked_at = now() WHERE id = ANY (coalesce(p_gone, '{}'));
  UPDATE public.zalo_bot_chats SET last_ok_at = now(), fails = 0 WHERE id = ANY (coalesce(p_ok, '{}'));
  UPDATE public.zalo_bot_chats SET fails = fails + 1 WHERE id = ANY (coalesce(p_bad, '{}'));

  IF coalesce(cardinality(p_ok), 0) > 0 THEN
    UPDATE public.zalo_bot_sends
       SET state = CASE WHEN mode = 'test' THEN 'test_sent' ELSE 'sent' END, sent_at = now(),
           chats = cardinality(p_ok), last_error = NULL
     WHERE id = p_id AND state = 'sending';
  ELSIF p_retry THEN
    UPDATE public.zalo_bot_sends
       SET state = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'waiting' END,
           next_try_at = now() + make_interval(mins => 5 * attempts), last_error = left(p_error, 500)
     WHERE id = p_id AND state = 'sending';
  ELSE
    UPDATE public.zalo_bot_sends
       SET state = 'failed', last_error = left(coalesce(p_error, 'Zalo did not take the message'), 500)
     WHERE id = p_id AND state = 'sending';
  END IF;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_done(uuid, uuid[], uuid[], uuid[], text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot_done(uuid, uuid[], uuid[], uuid[], text, boolean) TO service_role;

-- ------------------------------------------------------------------ admin (Fix it)

CREATE OR REPLACE FUNCTION public.zalo_bot_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  z public.zalo_bot_settings%ROWTYPE;
  v_month date := date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can see the Zalo Bot' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO z FROM public.zalo_bot_settings WHERE id = 1;
  RETURN jsonb_build_object(
    'mode', z.mode,
    'link_base', z.link_base,
    'last_run_at', z.last_run_at,
    'test_chat', (SELECT jsonb_build_object('id', c.id, 'name', coalesce(c.display_name, 'No name'), 'bot', c.bot)
                    FROM public.zalo_bot_chats c WHERE c.id = z.test_chat),
    'bots', (SELECT jsonb_agg(jsonb_build_object(
               'id', b.id, 'connected', b.token IS NOT NULL AND b.secret IS NOT NULL,
               'name', b.display_name, 'account_name', b.account_name, 'share_link', b.share_link,
               'connected_at', b.connected_at, 'webhook_ok', b.webhook_ok, 'webhook_hint', b.webhook_hint,
               'checked_at', b.checked_at, 'last_error', b.last_error, 'last_error_at', b.last_error_at,
               'people', (SELECT count(*) FROM public.zalo_bot_chats c WHERE c.bot = b.id AND c.blocked_at IS NULL),
               'month_messages', coalesce((SELECT u.messages FROM public.zalo_bot_usage u WHERE u.bot = b.id AND u.month = v_month), 0))
               ORDER BY b.id) FROM public.zalo_bots b),
    'waiting', (SELECT count(*) FROM public.zalo_bot_sends WHERE state IN ('waiting', 'sending')),
    'sent_7d', (SELECT count(*) FROM public.zalo_bot_sends WHERE state IN ('sent', 'test_sent') AND sent_at > now() - interval '7 days'),
    'failed_7d', (SELECT count(*) FROM public.zalo_bot_sends WHERE state IN ('failed', 'expired') AND queued_at > now() - interval '7 days'),
    'children', (SELECT count(*) FROM public.students s WHERE s.is_active),
    'children_connected', (SELECT count(DISTINCT l.student_id) FROM public.zalo_bot_links l
                             JOIN public.zalo_bot_chats c ON c.id = l.chat AND c.blocked_at IS NULL
                             JOIN public.students s ON s.id = l.student_id AND s.is_active),
    'chats', (SELECT coalesce(jsonb_agg(x ORDER BY x.last_in_at DESC), '[]'::jsonb) FROM (
                SELECT c.id, c.bot, coalesce(c.display_name, 'No name') AS name, c.last_in_at, c.blocked_at IS NOT NULL AS blocked,
                       c.locked_until IS NOT NULL AND c.locked_until > now() AS locked,
                       (SELECT coalesce(jsonb_agg(s.full_name ORDER BY s.full_name), '[]'::jsonb)
                          FROM public.zalo_bot_links l JOIN public.students s ON s.id = l.student_id WHERE l.chat = c.id) AS children
                  FROM public.zalo_bot_chats c ORDER BY c.last_in_at DESC LIMIT 200) x));
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_status() TO authenticated;

-- The name parents are told to look for and the bot's link (both typed by an admin). '' clears the link.
CREATE OR REPLACE FUNCTION public.zalo_bot_save(p_bot smallint, p_name text DEFAULT NULL, p_link text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_link text := nullif(btrim(coalesce(p_link, '')), '');
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can change the Zalo Bot' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_link IS NOT NULL AND v_link !~ '^https://zalo\.me/[A-Za-z0-9/_.?=&%-]{1,200}$' THEN
    RAISE EXCEPTION 'The bot''s link starts with https://zalo.me/' USING ERRCODE = '22023';
  END IF;
  UPDATE public.zalo_bots SET
    display_name = CASE WHEN p_name IS NULL THEN display_name ELSE nullif(left(btrim(p_name), 80), '') END,
    share_link = CASE WHEN p_link IS NULL THEN share_link ELSE v_link END,
    updated_at = now()
  WHERE id = p_bot;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such bot' USING ERRCODE = 'P0002'; END IF;
  RETURN public.zalo_bot_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_save(smallint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_save(smallint, text, text) TO authenticated;

-- "This is me": the chat that gets test messages.
CREATE OR REPLACE FUNCTION public.zalo_bot_set_test_chat(p_chat uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can change the Zalo Bot' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_chat IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.zalo_bot_chats WHERE id = p_chat) THEN
    RAISE EXCEPTION 'That Zalo has not written to the bot' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.zalo_bot_settings SET test_chat = p_chat, updated_at = now() WHERE id = 1;
  RETURN public.zalo_bot_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_set_test_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_set_test_chat(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.zalo_bot_set_mode(p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE z public.zalo_bot_settings%ROWTYPE;
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can turn the Zalo Bot on or off' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_mode NOT IN ('off', 'test', 'on') THEN RAISE EXCEPTION 'mode is off, test or on' USING ERRCODE = '22023'; END IF;
  SELECT * INTO z FROM public.zalo_bot_settings WHERE id = 1;
  IF p_mode <> 'off' AND NOT EXISTS (SELECT 1 FROM public.zalo_bots WHERE token IS NOT NULL AND secret IS NOT NULL) THEN
    RAISE EXCEPTION 'Connect a bot first' USING ERRCODE = '22023';
  END IF;
  IF p_mode = 'test' AND z.test_chat IS NULL THEN
    RAISE EXCEPTION 'Write to the bot from your own Zalo and press "This is me" first' USING ERRCODE = '22023';
  END IF;
  UPDATE public.zalo_bot_settings SET mode = p_mode, updated_at = now() WHERE id = 1;
  -- Switching mode starts fresh: what waited under the old mode is not sent under the new one.
  IF p_mode IS DISTINCT FROM z.mode THEN
    UPDATE public.zalo_bot_sends SET state = 'expired', last_error = 'Waiting when the mode changed'
     WHERE state = 'waiting';
  END IF;
  RETURN public.zalo_bot_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_set_mode(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_set_mode(text) TO authenticated;

-- A Zalo connected to the wrong child (a code read out to the wrong person): it stops getting any child.
CREATE OR REPLACE FUNCTION public.zalo_bot_forget_chat(p_chat uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can change the Zalo Bot' USING ERRCODE = 'insufficient_privilege';
  END IF;
  DELETE FROM public.zalo_bot_links WHERE chat = p_chat;
  UPDATE public.zalo_bot_chats SET wrong_tries = 0, locked_until = NULL WHERE id = p_chat;
  RETURN public.zalo_bot_status();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_forget_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_forget_chat(uuid) TO authenticated;

-- A failed or expired message goes again (once more through the queue).
CREATE OR REPLACE FUNCTION public.zalo_bot_send_again(p_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT public.zalo__admin() THEN
    RAISE EXCEPTION 'Only an admin can send a Zalo message again' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.zalo_bot_sends SET state = 'waiting', attempts = 0, next_try_at = now(), queued_at = now(), last_error = NULL
   WHERE id = p_id AND state IN ('failed', 'expired', 'test_skipped');
  RETURN FOUND;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_send_again(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_send_again(uuid) TO authenticated;

-- ------------------------------------------------------------------ the timer
-- Every minute, ONLY when a message is waiting (one cheap EXISTS otherwise). The runner token is read at run time.
-- Skipped with a NOTICE where pg_cron / pg_net / the runner table are missing (the test database).
DO $do$
DECLARE
  v_cron boolean := to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL;
  v_net boolean := to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') IS NOT NULL;
  v_runner boolean := to_regclass('public.schedule_runner') IS NOT NULL;
BEGIN
  IF NOT (v_cron AND v_net AND v_runner) THEN
    RAISE NOTICE 'zalo bot: pg_cron, pg_net or schedule_runner missing - no timer. Admin > Fix it > Send waiting now works by hand.';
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
    where exists (select 1 from public.zalo_bot_sends where state = 'waiting' and next_try_at <= now());
    $cmd$);
END
$do$;
