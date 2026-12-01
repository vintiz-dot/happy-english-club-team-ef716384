-- A journal invitation says which journal, class and kind it is about (Project Aurelia KNOWN_ISSUES A42; 2 Dec 2026).
-- PASTE: in the Supabase SQL editor, after 20261202130000. Idempotent. No edge function to deploy.
--
-- Why: the bell's "Journal Collaboration Invitation" opened the Journal page with nothing chosen, because the
-- notification carried only the journal's id, the role and who invited. The journal row knows its class, its
-- student and its kind; the invitation now carries them, so the bell can open the right class's journals.
--
-- What:
--   1. notify_journal_collaboration() (the AFTER INSERT trigger on journal_members) adds class_id, student_id and
--      journal_type to the notification's metadata. Everything it wrote before is unchanged: the same user, type,
--      title, message, journal_id, role and invited_by. Only editor and viewer invitations notify, as before.
--   2. Earlier invitations get the same three keys from their journal, only where they are missing (re-running
--      this file changes nothing). No other notification is touched.
-- Tested in scripts/pgtest/journal-invitation.test.mjs.

CREATE OR REPLACE FUNCTION public.notify_journal_collaboration()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  journal_title text;
  journal_owner_id uuid;
  journal_class uuid;
  journal_student uuid;
  journal_kind text;
BEGIN
  SELECT title, owner_user_id, class_id, student_id, type::text
    INTO journal_title, journal_owner_id, journal_class, journal_student, journal_kind
    FROM journals WHERE id = NEW.journal_id;
  IF NEW.role IN ('editor', 'viewer') THEN
    INSERT INTO notifications (user_id, type, title, message, journal_id, metadata)
    VALUES (NEW.user_id, 'journal_collaboration', 'Journal Collaboration Invitation',
      'You have been invited to collaborate on journal: ' || journal_title,
      NEW.journal_id,
      jsonb_build_object('role', NEW.role, 'invited_by', journal_owner_id,
                         'class_id', journal_class, 'student_id', journal_student, 'journal_type', journal_kind));
  END IF;
  RETURN NEW;
END;
$function$;

-- The invitations already sent: the same three keys, from their journal, where they are missing.
UPDATE public.notifications n
   SET metadata = coalesce(n.metadata, '{}'::jsonb)
                  || jsonb_build_object('class_id', j.class_id, 'student_id', j.student_id, 'journal_type', j.type::text)
  FROM public.journals j
 WHERE n.type = 'journal_collaboration'
   AND n.journal_id = j.id
   AND NOT (coalesce(n.metadata, '{}'::jsonb) ? 'journal_type');
