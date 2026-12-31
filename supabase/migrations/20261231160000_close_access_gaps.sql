-- Three access gaps found in the 12 and 31 December reviews (owner, 31 Dec 2026: "start some of the unfinished task").
--
-- 1. journal_members: "Members can update their membership" had no check on the new row, so a member could make
--    themselves the owner or move their row to another child's journal. A trigger now says who may change what.
-- 2. ops_server_checkins: any admin account could check in as the lesson server, and the server's buttons and
--    unfinished uploads then went to that account. A live server keeps its account; a replaced server can check in
--    with a new account 24 hours after the old one was last seen.
-- 3. Zalo codes: five wrong codes lock one chat, but nothing counted the chats together. After 100 wrong codes in a
--    day (Hanoi) no code is taken until midnight. Families already connected are not touched.
--
-- Safe to run twice. Changes no existing row.

-- ------------------------------------------------------------------ 1. journal members

CREATE OR REPLACE FUNCTION public.journal_members__guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  -- the service role and the database's own work
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::public.app_role) THEN RETURN NEW; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.journal_id IS DISTINCT FROM OLD.journal_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'A membership stays with its journal and its person' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.role IS DISTINCT FROM OLD.role
     AND (NEW.role = 'owner' OR OLD.role = 'owner' OR NOT public.is_journal_owner(OLD.journal_id, auth.uid())) THEN
    RAISE EXCEPTION 'Only the journal''s owner can change what a member may do' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.journal_members__guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS journal_members_guard ON public.journal_members;
CREATE TRIGGER journal_members_guard BEFORE UPDATE ON public.journal_members
  FOR EACH ROW EXECUTE FUNCTION public.journal_members__guard();

-- ------------------------------------------------------------------ 2. the lesson server's account

CREATE OR REPLACE FUNCTION public.ops_server_checkins__guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF EXISTS (SELECT 1 FROM public.ops_server_checkins c
              WHERE c.user_id IS DISTINCT FROM NEW.user_id AND c.last_seen > now() - interval '24 hours') THEN
    RAISE EXCEPTION 'The lesson server is checking in with another account' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.ops_server_checkins__guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS ops_server_checkins_guard ON public.ops_server_checkins;
CREATE TRIGGER ops_server_checkins_guard BEFORE INSERT OR UPDATE ON public.ops_server_checkins
  FOR EACH ROW EXECUTE FUNCTION public.ops_server_checkins__guard();

-- ------------------------------------------------------------------ 3. guessing Zalo codes

CREATE TABLE IF NOT EXISTS public.zalo_bot_guesses (
  day date PRIMARY KEY,
  wrong integer NOT NULL DEFAULT 0
);
ALTER TABLE public.zalo_bot_guesses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zalo_bot_guesses FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.zalo_bot_guesses TO service_role;

CREATE OR REPLACE FUNCTION public.zalo_bot__guessing_paused()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT EXISTS (SELECT 1 FROM public.zalo_bot_guesses
                  WHERE day = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AND wrong >= 100)
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot__guessing_paused() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__guessing_paused() TO service_role;

CREATE OR REPLACE FUNCTION public.zalo_bot__count_guess()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $f$
  INSERT INTO public.zalo_bot_guesses (day, wrong) VALUES ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, 1)
  ON CONFLICT (day) DO UPDATE SET wrong = public.zalo_bot_guesses.wrong + 1
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot__count_guess() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__count_guess() TO service_role;

-- As 20261210180000, with the day's count.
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
    IF (c.locked_until IS NOT NULL AND c.locked_until > now()) OR public.zalo_bot__guessing_paused() THEN
      RETURN jsonb_build_object('reply', 'locked', 'send', true, 'names', '[]'::jsonb);
    END IF;
    SELECT l.student_id INTO v_student FROM public.report_parent_links l WHERE l.zalo_code = v_code;
    IF v_student IS NULL THEN
      PERFORM public.zalo_bot__count_guess();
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

-- As 20261210200000, with the day's count.
CREATE OR REPLACE FUNCTION public.lesson_pack_zalo_message(p_bot smallint, p_chat text, p_name text, p_text text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  c public.zalo_bot_chats%ROWTYPE;
  v_text text := lower(btrim(COALESCE(p_text, '')));
  v_code text; z public.lesson_pack_zalo%ROWTYPE; v_name text;
BEGIN
  IF p_chat IS NULL OR btrim(p_chat) = '' OR NOT EXISTS (SELECT 1 FROM public.zalo_bots WHERE id = p_bot) THEN
    RETURN jsonb_build_object('handled', false);
  END IF;
  SELECT * INTO c FROM public.zalo_bot_chats WHERE bot = p_bot AND chat_id = left(btrim(p_chat), 100);

  IF v_text ~ '^(stop|dừng|dung|hủy|huy|ngừng|ngung)[ .!]*$' THEN
    IF c.id IS NOT NULL AND EXISTS (SELECT 1 FROM public.lesson_pack_zalo WHERE chat = c.id) THEN
      UPDATE public.lesson_pack_zalo SET chat = NULL, linked_at = NULL WHERE chat = c.id;
      DELETE FROM public.zalo_bot_links WHERE chat = c.id;
      UPDATE public.zalo_bot_chats SET last_in_at = now(), blocked_at = NULL, fails = 0 WHERE id = c.id;
      RETURN jsonb_build_object('handled', true, 'reply', 'staff_stopped');
    END IF;
    RETURN jsonb_build_object('handled', false);
  END IF;

  v_code := substring(regexp_replace(v_text, '([0-9])[ .-]([0-9])', '\1\2', 'g') from '(?:^|[^0-9])([0-9]{8})(?:[^0-9]|$)');
  IF v_code IS NULL THEN RETURN jsonb_build_object('handled', false); END IF;
  IF (c.id IS NOT NULL AND c.locked_until IS NOT NULL AND c.locked_until > now()) OR public.zalo_bot__guessing_paused() THEN
    RETURN jsonb_build_object('handled', false);
  END IF;
  SELECT * INTO z FROM public.lesson_pack_zalo WHERE code = v_code;
  IF z.user_id IS NULL THEN RETURN jsonb_build_object('handled', false); END IF;

  INSERT INTO public.zalo_bot_chats (bot, chat_id, display_name)
  VALUES (p_bot, left(btrim(p_chat), 100), nullif(left(btrim(COALESCE(p_name, '')), 120), ''))
  ON CONFLICT ON CONSTRAINT zalo_bot_chats_once
  DO UPDATE SET last_in_at = now(), blocked_at = NULL, fails = 0, wrong_tries = 0, locked_until = NULL,
                display_name = COALESCE(EXCLUDED.display_name, public.zalo_bot_chats.display_name)
  RETURNING * INTO c;
  UPDATE public.lesson_pack_zalo SET chat = c.id, linked_at = now() WHERE user_id = z.user_id;
  -- Messages that could not go for want of a Zalo, for lessons still to come, may go now.
  UPDATE public.lesson_pack_sends q SET state = 'waiting', next_try_at = now()
    FROM public.sessions se
   WHERE se.id = q.session_id AND q.user_id = z.user_id AND q.state = 'no_zalo' AND q.kind = 'evening'
     AND (se.date + se.start_time) > (now() AT TIME ZONE 'Asia/Ho_Chi_Minh');
  SELECT COALESCE((SELECT btrim(t.full_name) FROM public.teachers t WHERE t.user_id = z.user_id LIMIT 1),
                  (SELECT btrim(a.full_name) FROM public.teaching_assistants a WHERE a.user_id = z.user_id LIMIT 1)) INTO v_name;
  RETURN jsonb_build_object('handled', true, 'reply', 'staff_linked', 'name', v_name);
END $f$;
REVOKE ALL ON FUNCTION public.lesson_pack_zalo_message(smallint, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lesson_pack_zalo_message(smallint, text, text, text) TO service_role;
