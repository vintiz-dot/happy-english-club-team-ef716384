-- A lesson that was moved stays moved (12 Dec 2026).
--
-- WHAT WENT WRONG. The morning rebuild (supabase/functions/schedule-sessions, pg_cron 09:00 Hanoi) brings the
-- coming lessons into line with each class's timetable: it deletes every coming Scheduled lesson whose
-- class | date | start time is not on the timetable unless the lesson is marked is_manual, and it makes a
-- lesson for every timetable slot that has none. Moving a lesson never set is_manual:
--   * Move (move_session_checked -> _session_change_apply, 20261112091000),
--   * a new time on the same day (manage-session's plain update of start_time / end_time),
--   * the checked change of a lesson's times ('session', 'retime' in _money_exec__session, 20261114093000).
-- So the morning after a lesson was moved, the rebuild deleted it with its register rows and made the old
-- slot again: the move was undone and nobody was told. A new time given before 09:00 for a lesson of the same
-- day was deleted that morning and not made again.
--
-- WHAT THIS ADDS
--   columns  sessions.moved_from_date, sessions.moved_from_start_time
--            The slot a lesson was first moved away from. NULL: never moved.
--   trigger  zzz_session_moved_stays, BEFORE UPDATE on sessions, when the date or the start time changes.
--            1. It remembers the slot the lesson leaves (the first one only: a lesson moved twice still
--               belongs to the slot it first left).
--            2. If the lesson is Scheduled after the change and not manual yet, it sets is_manual and
--               manual_reason 'Moved' (a reason already there is kept). The rebuild leaves manual lessons alone.
-- The rebuild reads the two columns and does not fill a slot a lesson was moved away from. Without that the
-- moved lesson would stay AND the old slot would be made again: one lesson too many, with every child of the
-- class seeded Present in it, which is a bill for a lesson nobody planned.
--
-- WHY A TRIGGER and not a change to the three writers: every writer, today's and tomorrow's, goes through
-- it (one of the three is a plain update from an edge function), and no reviewed guard function is rewritten
-- (_session_change_apply is pinned by md5 in the preflight of 20261114095000).
--
-- THE GUARDS ARE NOT CHANGED. BEFORE triggers fire in name order: update_sessions_updated_at,
-- validate_session_status_trigger, zz0_session_evidence_keep, zz2_session_pay_guard (D4),
-- zz_session_change_guard_upd (D2), then this one ('zzz' sorts after 'zz_'). So the guards judge the write
-- exactly as before, a write they refuse never gets here, and this trigger sees the status they leave (the
-- pay guard can keep a lesson Held). It changes is_manual, manual_reason and the two new columns only, which
-- no guard reads.
--
-- NOT CHANGED: a Held lesson is never marked manual here (the rebuild never deletes a Held lesson; its
-- "include held" mode keeps correcting the end time of Held lessons that are not manual). A change of the
-- end time alone is not a move: the lesson keeps its slot. No row is changed by this file: lessons moved
-- before today that are still there were already kept some other way.
--
-- A lesson moved back to its slot stays manual: the rebuild then leaves it alone, as it does every other
-- manual lesson. To hand one back to the timetable, set is_manual = false on it.
--
-- Rollback: DROP TRIGGER zzz_session_moved_stays ON public.sessions; (the columns can stay).
-- Test: scripts/pgtest/moved-lessons-stay.test.mjs. Safe to run twice.

ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS moved_from_date date,
  ADD COLUMN IF NOT EXISTS moved_from_start_time time without time zone;

COMMENT ON COLUMN public.sessions.moved_from_date IS
  'The date this lesson was first moved away from (zzz_session_moved_stays). The rebuild does not fill that slot again. NULL: never moved.';
COMMENT ON COLUMN public.sessions.moved_from_start_time IS
  'The start time this lesson was first moved away from (zzz_session_moved_stays). NULL: never moved.';

-- Not SECURITY DEFINER: it only changes the row being written, as whoever writes it.
CREATE OR REPLACE FUNCTION public.session_moved_stays()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
  IF NEW.moved_from_date IS NULL OR NEW.moved_from_start_time IS NULL THEN
    NEW.moved_from_date := OLD.date;
    NEW.moved_from_start_time := OLD.start_time;
  END IF;
  IF NEW.status = 'Scheduled' AND NOT COALESCE(NEW.is_manual, false) THEN
    NEW.is_manual := true;
    NEW.manual_reason := COALESCE(NEW.manual_reason, 'Moved');
  END IF;
  RETURN NEW;
END $fn$;

REVOKE EXECUTE ON FUNCTION public.session_moved_stays() FROM anon, authenticated, PUBLIC;

DROP TRIGGER IF EXISTS zzz_session_moved_stays ON public.sessions;
CREATE TRIGGER zzz_session_moved_stays BEFORE UPDATE ON public.sessions FOR EACH ROW
  WHEN (OLD.date IS DISTINCT FROM NEW.date OR OLD.start_time IS DISTINCT FROM NEW.start_time)
  EXECUTE FUNCTION public.session_moved_stays();
