-- Renewing a child's report link also resets the Zalo connections made with it (2 Jan 2027).
--
-- Connecting a Zalo with one child's link or code adds the child's active brothers and sisters too (zalo_bot_message,
-- parent_zalo_finish). Renewing took away the renewed child only, so that Zalo kept the others. Now every Zalo that had
-- the renewed child loses that child and the children of the same family record. zalo_bot_links does not say which
-- child's link made a row, so a parent who also used a brother's own link connects again with that link, which still works.
-- Kept: a Zalo never connected to the renewed child; other families' children on the same Zalo; the chats themselves.
-- Nothing is sent. Safe to run twice. Tests: scripts/pgtest/zalo-connect.test.mjs, zalo-bot-reports.test.mjs.
CREATE OR REPLACE FUNCTION public.report_parent_links__zalo_reset()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
BEGIN
  IF NEW.token IS DISTINCT FROM OLD.token THEN
    NEW.zalo_code := NULL;
    DELETE FROM public.zalo_bot_links l
     WHERE l.chat IN (SELECT mine.chat FROM public.zalo_bot_links mine WHERE mine.student_id = NEW.student_id)
       AND (l.student_id = NEW.student_id OR EXISTS (
             SELECT 1 FROM public.students me JOIN public.students s ON s.family_id = me.family_id
              WHERE me.id = NEW.student_id AND s.id = l.student_id));
  END IF;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.report_parent_links__zalo_reset() FROM PUBLIC, anon, authenticated;
