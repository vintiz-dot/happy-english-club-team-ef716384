-- Step 5 (HEC app check, 31 Dec 2026): Stop moved lessons disappearing.
--
-- Why: moving a lesson to a new date or time through move_session_checked (or manage-session's same-day move) left
-- sessions.is_manual = false. At 09:00 Hanoi (02:00 UTC) the next morning, schedule-sessions deleted every future
-- Scheduled session with is_manual = false whose new time was not in the class's weekly template.
--
-- Fix:
--   1. BEFORE UPDATE trigger aa_session_move_marks_manual on public.sessions (runs before zz_session_change_guard_upd
--      and zz2_session_pay_guard, without altering _session_change_apply's reviewed MD5 body): any human/checked date
--      or time change (hec.session_change_ack set by move_session_checked, or auth.uid() IS NOT NULL) stamps
--      is_manual = true and preserves or records manual_reason. Automated service-role updates (auth.uid() IS NULL
--      with no checked override ack, such as schedule-sessions include-held) are left untouched.
--   2. Backfill any existing session that has a recorded 'move' override in public.session_cancel_overrides so it is
--      also marked is_manual = true.

CREATE OR REPLACE FUNCTION public.session_move_marks_manual()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_ack text := NULLIF(current_setting('hec.session_change_ack', true), '');
  v_override_reason text;
BEGIN
  IF v_ack IS NOT NULL OR auth.uid() IS NOT NULL THEN
    NEW.is_manual := true;
    IF NULLIF(btrim(COALESCE(NEW.manual_reason, '')), '') IS NULL THEN
      IF v_ack IS NOT NULL THEN
        SELECT o.reason INTO v_override_reason
          FROM public.session_cancel_overrides o
         WHERE o.id::text = v_ack;
      END IF;
      NEW.manual_reason := COALESCE(
        NULLIF(btrim(COALESCE(v_override_reason, '')), ''),
        format('Moved from %s %s', OLD.date::text, OLD.start_time::text)
      );
    END IF;
  END IF;
  RETURN NEW;
END
$fn$;

REVOKE ALL ON FUNCTION public.session_move_marks_manual() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS aa_session_move_marks_manual ON public.sessions;
CREATE TRIGGER aa_session_move_marks_manual
  BEFORE UPDATE ON public.sessions
  FOR EACH ROW
  WHEN (OLD.date IS DISTINCT FROM NEW.date
     OR OLD.start_time IS DISTINCT FROM NEW.start_time
     OR OLD.end_time IS DISTINCT FROM NEW.end_time)
  EXECUTE FUNCTION public.session_move_marks_manual();

-- Backfill any session previously moved via move_session_checked that still carries is_manual = false.
UPDATE public.sessions s
   SET is_manual = true,
       manual_reason = COALESCE(NULLIF(btrim(s.manual_reason), ''), o.reason, 'Moved by hand')
  FROM (
    SELECT DISTINCT ON (session_id) session_id, reason
      FROM public.session_cancel_overrides
     WHERE action = 'move'
     ORDER BY session_id, created_at DESC
  ) o
 WHERE s.id = o.session_id
   AND s.is_manual = false;
