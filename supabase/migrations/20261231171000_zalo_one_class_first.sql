-- Zalo messages to parents start with ONE class (owner's decision list, 31 Dec 2026: pilot first, target 80 % connected).
--
-- Found while preparing it: the reminders before class (zalo_preclass_queue_due) never looked at the Off / Test / On
-- switch, so a parent would have been messaged the moment they connected, even in Test. And nothing could keep
-- messages to one class.
--
--   1. zalo_bot_settings.pilot_only / pilot_class: while pilot_only, only children enrolled today in pilot_class get
--      messages. pilot_only with no class (or a deleted one) means NOBODY, never everybody.
--   2. zalo_bot__may_send(student): the one answer. True only when the switch is On and the child is in the pilot.
--   3. Three guards on the send lists (reports, homework, before class): a message for a child who may not be sent to
--      is never queued, and one put back in the queue fails with why. In Test, reports and homework still go to the
--      owner's own Zalo as before; reminders before class have no test form, so in Test none is queued.
--   4. The "Get each report on Zalo" card on a child's page shows only for the pilot class.
--   5. zalo_bot_pilot / zalo_bot_set_pilot (admin): how many of the class are connected, and the choice of class.
--
-- Sets pilot_only for the class named Venus (most report pages opened by its families). Leaves the switch on Test:
-- this file sends nothing. A message an admin writes and sends by hand (broadcast) is not limited here.
-- Safe to run twice: a later choice of class is kept. Test: scripts/pgtest/zalo-pilot.test.mjs.

BEGIN;

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                  AND table_name = 'zalo_bot_settings' AND column_name = 'pilot_only') THEN
    ALTER TABLE public.zalo_bot_settings
      ADD COLUMN pilot_only boolean NOT NULL DEFAULT true,
      ADD COLUMN pilot_class uuid REFERENCES public.classes(id) ON DELETE SET NULL;
    UPDATE public.zalo_bot_settings SET pilot_class = (SELECT id FROM public.classes WHERE name = 'Venus' ORDER BY id LIMIT 1);
  END IF;
END
$do$;

CREATE OR REPLACE FUNCTION public.zalo_bot__may_send(p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT COALESCE((
    SELECT z.mode = 'on' AND (NOT z.pilot_only OR EXISTS (
             SELECT 1 FROM public.enrollments e
              WHERE e.student_id = p_student AND e.class_id = z.pilot_class
                AND e.start_date <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                AND (e.end_date IS NULL OR e.end_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)))
      FROM public.zalo_bot_settings z WHERE z.id = 1), false)
$f$;
REVOKE ALL ON FUNCTION public.zalo_bot__may_send(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.zalo_bot__may_send(uuid) TO service_role;

-- Runs only for a row that is about to wait. TG_ARGV[0] = 'test_ok': the list has a test form (to the owner's Zalo).
CREATE OR REPLACE FUNCTION public.zalo_bot__pilot_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF public.zalo_bot__may_send(NEW.student_id) THEN RETURN NEW; END IF;
  IF TG_ARGV[0] = 'test_ok' AND (SELECT mode FROM public.zalo_bot_settings WHERE id = 1) IS DISTINCT FROM 'on' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN RETURN NULL; END IF;
  NEW.state := 'failed';
  NEW.last_error := 'Not sent: Zalo messages to parents are not on for this child''s class';
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot__pilot_guard() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zalo_bot_sends__pilot ON public.zalo_bot_sends;
CREATE TRIGGER zalo_bot_sends__pilot BEFORE INSERT OR UPDATE OF state ON public.zalo_bot_sends
  FOR EACH ROW WHEN (NEW.state = 'waiting') EXECUTE FUNCTION public.zalo_bot__pilot_guard('test_ok');
DROP TRIGGER IF EXISTS zalo_homework_sends__pilot ON public.zalo_homework_sends;
CREATE TRIGGER zalo_homework_sends__pilot BEFORE INSERT OR UPDATE OF state ON public.zalo_homework_sends
  FOR EACH ROW WHEN (NEW.state = 'waiting') EXECUTE FUNCTION public.zalo_bot__pilot_guard('test_ok');
DROP TRIGGER IF EXISTS zalo_preclass_sends__pilot ON public.zalo_preclass_sends;
CREATE TRIGGER zalo_preclass_sends__pilot BEFORE INSERT OR UPDATE OF state ON public.zalo_preclass_sends
  FOR EACH ROW WHEN (NEW.state = 'waiting') EXECUTE FUNCTION public.zalo_bot__pilot_guard('live_only');

-- What was waiting under the old choice is not sent under the new one. (Reports and homework already do this when the
-- switch itself changes: 20261210180000, 20261217004500.)
CREATE OR REPLACE FUNCTION public.zalo_bot__audience_changed()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF (NEW.mode, NEW.pilot_only, NEW.pilot_class) IS NOT DISTINCT FROM (OLD.mode, OLD.pilot_only, OLD.pilot_class) THEN RETURN NULL; END IF;
  UPDATE public.zalo_preclass_sends SET state = 'skipped', last_error = 'Waiting when the Zalo settings changed' WHERE state = 'waiting';
  UPDATE public.zalo_bot_sends SET state = 'expired', last_error = 'Waiting when the Zalo settings changed' WHERE state = 'waiting';
  UPDATE public.zalo_homework_sends SET state = 'expired', last_error = 'Waiting when the Zalo settings changed' WHERE state = 'waiting';
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot__audience_changed() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zalo_bot_settings__audience_changed ON public.zalo_bot_settings;
CREATE TRIGGER zalo_bot_settings__audience_changed AFTER UPDATE OF mode, pilot_only, pilot_class ON public.zalo_bot_settings
  FOR EACH ROW EXECUTE FUNCTION public.zalo_bot__audience_changed();

-- As in 20261210180000, shown only where messages may go.
CREATE OR REPLACE FUNCTION public.parent_link_zalo(p_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid := public.parent_link_student(p_token);
  v_bot smallint; v_connected integer; b public.zalo_bots%ROWTYPE;
BEGIN
  IF v_student IS NULL THEN RAISE EXCEPTION 'Link not found' USING ERRCODE = 'P0002'; END IF;
  IF NOT public.zalo_bot__may_send(v_student) THEN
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

-- {only, class_id, class_name, children, connected}: children enrolled today in the pilot class, and how many of them
-- have at least one Zalo connected.
CREATE OR REPLACE FUNCTION public.zalo_bot_pilot()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE z public.zalo_bot_settings%ROWTYPE; v_children integer; v_connected integer;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO z FROM public.zalo_bot_settings WHERE id = 1;
  SELECT count(*)::integer, (count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM public.zalo_bot_links l JOIN public.zalo_bot_chats c ON c.id = l.chat
            WHERE l.student_id = k.student_id AND c.blocked_at IS NULL)))::integer
    INTO v_children, v_connected
    FROM (SELECT DISTINCT e.student_id FROM public.enrollments e JOIN public.students s ON s.id = e.student_id AND s.is_active
           WHERE e.class_id = z.pilot_class AND e.start_date <= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
             AND (e.end_date IS NULL OR e.end_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)) k;
  RETURN jsonb_build_object('only', z.pilot_only, 'class_id', z.pilot_class,
    'class_name', (SELECT name FROM public.classes WHERE id = z.pilot_class), 'children', v_children, 'connected', v_connected);
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_pilot() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_pilot() TO authenticated;

-- A class: only that class. NULL: every class.
CREATE OR REPLACE FUNCTION public.zalo_bot_set_pilot(p_class uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Admins only' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_class IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.classes WHERE id = p_class) THEN
    RAISE EXCEPTION 'That class is not there any more';
  END IF;
  UPDATE public.zalo_bot_settings SET pilot_only = p_class IS NOT NULL, pilot_class = p_class WHERE id = 1;
  RETURN public.zalo_bot_pilot();
END $f$;
REVOKE ALL ON FUNCTION public.zalo_bot_set_pilot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.zalo_bot_set_pilot(uuid) TO authenticated;

COMMIT;
