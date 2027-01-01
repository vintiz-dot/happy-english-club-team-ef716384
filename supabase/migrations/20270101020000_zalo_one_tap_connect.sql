-- Connecting a parent's Zalo with no code to copy, and a list of classes instead of one (owner, 1 Jan 2027: "Include
-- Jupiter and mars also sky 1 and sun class", "One tap secure activation. They don't need to copy and remember codes",
-- "no parent can access a wrong student").
--
-- What Zalo allows decides the shape: a bot may write only to a person who wrote to it first, its link carries no
-- extra data, and it has no buttons. So:
--   1. on the child's own page the parent taps one button. The page has registered a random one-time secret for THIS
--      child (an "ask"); the tap keeps it in that browser and opens the bot;
--   2. the parent sends the bot anything. The bot answers that Zalo, and only it, with a one-time link (an "invite");
--   3. tapping the link in the same browser joins the two: this child (the ask) to that Zalo (the invite).
-- Nobody is matched by name, phone number or time of day. One half alone opens nothing: a person who has only the
-- bot's link has no child, and a person who has only a child's ask has no Zalo. The invite must be YOUNGER than the
-- ask, so a link somebody prepared earlier and sends to a parent connects nothing. Both are random (122 bits or
-- more), kept only as a hash, work once, and die after an hour or two. A new link for a child kills its open asks.
--
-- Classes: zalo_bot_classes lists who may get messages while pilot_only. An empty list means NOBODY, never everybody.
-- zalo_bot_settings.pilot_class is no longer read. First list: Venus, Jupiter, Mars, SKY 1, Sun Class.
-- Sends nothing. Safe to run twice: a later choice of classes is kept. Test: scripts/pgtest/zalo-connect.test.mjs.

BEGIN;

-- ------------------------------------------------------------------ the classes

DO $do$
BEGIN
  IF to_regclass('public.zalo_bot_classes') IS NULL THEN
    CREATE TABLE public.zalo_bot_classes (
      class_id uuid PRIMARY KEY REFERENCES public.classes(id) ON DELETE CASCADE
    );
    INSERT INTO public.zalo_bot_classes (class_id)
    SELECT id FROM public.classes WHERE name IN ('Venus', 'Jupiter', 'Mars', 'SKY 1', 'Sun Class')
    UNION SELECT pilot_class FROM public.zalo_bot_settings WHERE pilot_class IS NOT NULL;
  END IF;
END
$do$;
ALTER TABLE public.zalo_bot_classes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zalo_bot_classes FROM anon, authenticated;
GRANT ALL ON public.zalo_bot_classes TO service_role;

CREATE OR REPLACE FUNCTION public.zalo_bot__may_send(p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT COALESCE((
    SELECT z.mode = 'on' AND (NOT z.pilot_only OR EXISTS (
             SELECT 1 FROM public.enrollments e JOIN public.zalo_bot_classes k ON k.class_id = e.class_id
              WHERE e.student_id = p_student
                AND e.start_date <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                AND (e.end_date IS NULL OR e.end_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)))
      FROM public.zalo_bot_settings z WHERE z.id = 1), false)
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot__may_send(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__may_send(uuid) TO service_role;

-- {only, classes: [{id, name, children, connected}], children, connected, class_id, class_name}. children: enrolled
-- today in a listed class, each counted once in the total. class_id / class_name: for a screen loaded before this.
CREATE OR REPLACE FUNCTION public.zalo_bot_pilot()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date; v_classes jsonb; v_children integer; v_connected integer;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  WITH kids AS (
    SELECT DISTINCT k.class_id, e.student_id,
           EXISTS (SELECT 1 FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
                    WHERE l.student_id = e.student_id AND c.blocked_at IS NULL) AS joined
      FROM public.zalo_bot_classes k JOIN public.enrollments e ON e.class_id = k.class_id
      JOIN public.students s ON s.id = e.student_id AND s.is_active
     WHERE e.start_date <= v_today AND (e.end_date IS NULL OR e.end_date >= v_today))
  SELECT (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name,
                   'children', (SELECT count(*) FROM kids WHERE class_id = c.id),
                   'connected', (SELECT count(*) FROM kids WHERE class_id = c.id AND joined)) ORDER BY c.name), '[]'::jsonb)
            FROM public.zalo_bot_classes k JOIN public.classes c ON c.id = k.class_id),
         (SELECT count(DISTINCT student_id) FROM kids), (SELECT count(DISTINCT student_id) FROM kids WHERE joined)
    INTO v_classes, v_children, v_connected;
  RETURN jsonb_build_object('only', (SELECT pilot_only FROM public.zalo_bot_settings WHERE id = 1),
    'classes', v_classes, 'children', v_children, 'connected', v_connected,
    'class_id', v_classes -> 0 ->> 'id',
    'class_name', (SELECT string_agg(x ->> 'name', ', ') FROM jsonb_array_elements(v_classes) x));
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_pilot() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_pilot() TO authenticated;

-- The list of classes; NULL: every class; an empty list: nobody. What waits for a child no longer served is dropped.
CREATE OR REPLACE FUNCTION public.zalo_bot_set_classes(p_classes uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_classes IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM unnest(p_classes) x WHERE NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = x)) THEN
      RAISE EXCEPTION 'That class is not there any more';
    END IF;
    DELETE FROM public.zalo_bot_classes WHERE NOT (class_id = ANY (p_classes));
    INSERT INTO public.zalo_bot_classes SELECT DISTINCT x FROM unnest(p_classes) x ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.zalo_bot_settings SET pilot_only = p_classes IS NOT NULL WHERE id = 1;
  IF (SELECT mode FROM public.zalo_bot_settings WHERE id = 1) = 'on' THEN
    UPDATE public.zalo_preclass_sends SET state = 'skipped', last_error = 'Waiting when the Zalo settings changed'
     WHERE state = 'waiting' AND NOT public.zalo_bot__may_send(student_id);
    UPDATE public.zalo_bot_sends SET state = 'expired', last_error = 'Waiting when the Zalo settings changed'
     WHERE state = 'waiting' AND NOT public.zalo_bot__may_send(student_id);
    UPDATE public.zalo_homework_sends SET state = 'expired', last_error = 'Waiting when the Zalo settings changed'
     WHERE state = 'waiting' AND NOT public.zalo_bot__may_send(student_id);
  END IF;
  RETURN public.zalo_bot_pilot();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_set_classes(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_set_classes(uuid[]) TO authenticated;

-- A screen loaded before this still works: one class, or every class.
CREATE OR REPLACE FUNCTION public.zalo_bot_set_pilot(p_class uuid)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public AS $f$
  SELECT public.zalo_bot_set_classes(CASE WHEN p_class IS NULL THEN NULL ELSE ARRAY[p_class] END)
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot_set_pilot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_set_pilot(uuid) TO authenticated;

-- ------------------------------------------------------------------ the two halves

CREATE TABLE IF NOT EXISTS public.zalo_bot_asks (
  ask_hash text PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS zalo_bot_asks_student ON public.zalo_bot_asks (student_id, created_at DESC);
CREATE TABLE IF NOT EXISTS public.zalo_bot_invites (
  key_hash text PRIMARY KEY,
  chat uuid NOT NULL REFERENCES public.zalo_bot_chats(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  ask_hash text -- the ask it was joined with, once used
);
CREATE INDEX IF NOT EXISTS zalo_bot_invites_chat ON public.zalo_bot_invites (chat, created_at DESC);
ALTER TABLE public.zalo_bot_asks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zalo_bot_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.zalo_bot_asks, public.zalo_bot_invites FROM anon, authenticated;
GRANT ALL ON public.zalo_bot_asks, public.zalo_bot_invites TO service_role;

CREATE OR REPLACE FUNCTION public.zalo_bot__hash(p text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $f$
  SELECT encode(sha256(convert_to(p, 'UTF8')), 'hex')
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot__hash(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__hash(text) TO service_role;

-- A new link for a child: what was begun from the old one connects nothing.
CREATE OR REPLACE FUNCTION public.report_parent_links__zalo_asks()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  DELETE FROM public.zalo_bot_asks WHERE student_id = NEW.student_id;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.report_parent_links__zalo_asks() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS report_parent_links__zalo_asks ON public.report_parent_links;
CREATE TRIGGER report_parent_links__zalo_asks AFTER UPDATE OF token ON public.report_parent_links
  FOR EACH ROW WHEN (NEW.token IS DISTINCT FROM OLD.token) EXECUTE FUNCTION public.report_parent_links__zalo_asks();

-- Half one, from the child's page (anon, by the child's secret link). p_ask: 32 hex the browser made.
CREATE OR REPLACE FUNCTION public.parent_zalo_ask(p_token text, p_ask text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_student uuid := public.parent_link_student(p_token);
BEGIN
  IF v_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  IF p_ask IS NULL OR p_ask !~ '^[0-9a-f]{32}$' OR NOT public.zalo_bot__may_send(v_student) THEN RETURN false; END IF;
  DELETE FROM public.zalo_bot_asks WHERE created_at < now() - interval '1 day';
  IF (SELECT count(*) FROM public.zalo_bot_asks WHERE student_id = v_student AND created_at > now() - interval '1 hour') >= 60 THEN
    RETURN false;
  END IF;
  INSERT INTO public.zalo_bot_asks (ask_hash, student_id) VALUES (public.zalo_bot__hash(p_ask), v_student) ON CONFLICT DO NOTHING;
  RETURN EXISTS (SELECT 1 FROM public.zalo_bot_asks WHERE ask_hash = public.zalo_bot__hash(p_ask) AND student_id = v_student AND used_at IS NULL);
END $f$;
REVOKE ALL ON FUNCTION public.parent_zalo_ask(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_zalo_ask(text, text) TO anon, authenticated, service_role;

-- Half two, when a person wrote to the bot (service role). p_reply is what zalo_bot_message answered: a Zalo with no
-- child ('help') gets a link; one that has a child ('help_linked') only when somebody has just begun for a child it
-- does not get, so ordinary chatter is not answered with links. NULL: answer as before.
CREATE OR REPLACE FUNCTION public.zalo_bot_invite(p_bot smallint, p_chat text, p_reply text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_chat uuid; v_key text;
BEGIN
  IF p_reply IS NULL OR p_reply NOT IN ('help', 'help_linked')
     OR (SELECT mode FROM public.zalo_bot_settings WHERE id = 1) IS DISTINCT FROM 'on' THEN RETURN NULL; END IF;
  SELECT id INTO v_chat FROM public.zalo_bot_chats WHERE bot = p_bot AND chat_id = left(btrim(p_chat), 100) FOR UPDATE;
  IF v_chat IS NULL THEN RETURN NULL; END IF;
  IF p_reply = 'help_linked' AND NOT EXISTS (
       SELECT 1 FROM public.zalo_bot_asks a WHERE a.used_at IS NULL AND a.created_at > now() - interval '30 minutes'
          AND NOT EXISTS (SELECT 1 FROM public.zalo_bot_links l WHERE l.chat = v_chat AND l.student_id = a.student_id)) THEN
    RETURN NULL;
  END IF;
  DELETE FROM public.zalo_bot_invites WHERE created_at < now() - interval '2 days';
  -- Three messages in a row get one link; at most ten links a day to one Zalo.
  IF EXISTS (SELECT 1 FROM public.zalo_bot_invites WHERE chat = v_chat AND ask_hash IS NULL AND created_at > now() - interval '30 seconds')
     OR (SELECT count(*) FROM public.zalo_bot_invites WHERE chat = v_chat AND created_at > now() - interval '1 day') >= 10 THEN
    RETURN NULL;
  END IF;
  v_key := replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.zalo_bot_invites (key_hash, chat) VALUES (public.zalo_bot__hash(v_key), v_chat);
  RETURN v_key;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_invite(smallint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot_invite(smallint, text, text) TO service_role;

-- The two halves meet (anon). {ok: true, names, who} or {ok: false, why: expired | full}. 'expired' also stands for
-- wrong, so the answer tells a guesser nothing. Who gets what is the code's rule (zalo_bot_message): the child, and
-- the child's active brothers and sisters in the same family record; at most 6 Zalo per child.
CREATE OR REPLACE FUNCTION public.parent_zalo_finish(p_ask text, p_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  a public.zalo_bot_asks%ROWTYPE; i public.zalo_bot_invites%ROWTYPE;
  v_no jsonb := jsonb_build_object('ok', false, 'why', 'expired');
  v_family uuid; v_got uuid[] := '{}'; k record;
BEGIN
  IF p_ask IS NULL OR p_key IS NULL OR p_ask !~ '^[0-9a-f]{32}$' OR p_key !~ '^[0-9a-f]{32}$' THEN RETURN v_no; END IF;
  SELECT * INTO i FROM public.zalo_bot_invites WHERE key_hash = public.zalo_bot__hash(p_key) FOR UPDATE;
  IF NOT FOUND THEN RETURN v_no; END IF;
  SELECT * INTO a FROM public.zalo_bot_asks WHERE ask_hash = public.zalo_bot__hash(p_ask) FOR UPDATE;
  IF NOT FOUND OR NOT public.zalo_bot__may_send(a.student_id) THEN RETURN v_no; END IF;
  SELECT family_id INTO v_family FROM public.students WHERE id = a.student_id;

  IF i.ask_hash IS NULL THEN
    IF a.used_at IS NOT NULL OR a.created_at < now() - interval '2 hours'
       OR i.created_at < now() - interval '1 hour' OR i.created_at <= a.created_at THEN RETURN v_no; END IF;
    FOR k IN SELECT s.id FROM public.students s
              WHERE s.id = a.student_id OR (v_family IS NOT NULL AND s.family_id = v_family AND s.is_active)
              ORDER BY s.id FOR UPDATE
    LOOP
      IF NOT EXISTS (SELECT 1 FROM public.zalo_bot_links WHERE chat = i.chat AND student_id = k.id) THEN
        IF (SELECT count(*) FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
             WHERE l.student_id = k.id AND c.blocked_at IS NULL) >= 6 THEN CONTINUE; END IF;
        INSERT INTO public.zalo_bot_links (chat, student_id) VALUES (i.chat, k.id) ON CONFLICT DO NOTHING;
      END IF;
      v_got := v_got || k.id;
    END LOOP;
    IF NOT (a.student_id = ANY (v_got)) THEN RETURN jsonb_build_object('ok', false, 'why', 'full'); END IF;
    UPDATE public.zalo_bot_invites SET ask_hash = a.ask_hash WHERE key_hash = i.key_hash;
    UPDATE public.zalo_bot_asks SET used_at = now() WHERE ask_hash = a.ask_hash;
  ELSIF i.ask_hash <> a.ask_hash
     OR NOT EXISTS (SELECT 1 FROM public.zalo_bot_links WHERE chat = i.chat AND student_id = a.student_id) THEN
    RETURN v_no; -- used with another child's ask, or disconnected since
  END IF; -- else: the same page loaded again; say the same

  RETURN jsonb_build_object('ok', true,
    'names', (SELECT COALESCE(jsonb_agg(s.full_name ORDER BY s.full_name), '[]'::jsonb)
                FROM public.zalo_bot_links l JOIN public.students s ON s.id = l.student_id
               WHERE l.chat = i.chat AND (s.id = a.student_id OR (v_family IS NOT NULL AND s.family_id = v_family))),
    'who', (SELECT display_name FROM public.zalo_bot_chats WHERE id = i.chat));
END $f$;
REVOKE ALL ON FUNCTION public.parent_zalo_finish(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_zalo_finish(text, text) TO anon, authenticated, service_role;

COMMIT;
