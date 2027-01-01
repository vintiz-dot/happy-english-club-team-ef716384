-- A lesson cannot be marked Held before it has started: the check now reads the right clock (12 Dec 2026).
--
-- validate_session_status_on_change (20251016045745, its only definition; later files only REVOKE on it) turns
-- Held back into Scheduled until 5 minutes after the lesson's start. It worked out "now" as
--   v_now_bkk := now() AT TIME ZONE 'Asia/Bangkok';
-- which is a wall-clock time with no zone, put into a timestamptz variable. The database runs in UTC, so that
-- wall-clock time was read back as UTC: "now" came out 7 hours ahead. A lesson could therefore be set Held from
-- about 6 hours 55 minutes before it starts. A child marked from the class page at 10:00 for a 16:00 lesson made
-- the lesson Held; the teacher was then never asked for the register, and the other children kept the seeded,
-- billable Present.
--
-- This file: the same function, copied from 20251016045745, with one change. The time now is now() itself, and
-- the lesson's start is its Hanoi wall-clock time, the form session_has_started uses (20261112091000):
--   now() < ((NEW.date + NEW.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh') + interval '5 minutes'
-- (Asia/Ho_Chi_Minh and Asia/Bangkok are the same offset.) Everything else it does is unchanged: it only ever
-- turns Held into Scheduled, on INSERT and UPDATE, and says so in a NOTICE. The trigger itself is not touched,
-- and no row is changed: a lesson already Held stays Held.
--
-- What changes for people: nothing after the first five minutes of a lesson, which is when the register opens
-- for a teacher (src/components/teacher/day/registerWindow.ts). A mark made earlier than that (from the class
-- page) is still saved; the lesson simply stays Scheduled until the register is saved.
--
-- scripts/pgtest/held-guard-hanoi-time.test.mjs runs the old function and then this file with the database's
-- time zone set to UTC, as production is. Safe to run twice.

CREATE OR REPLACE FUNCTION public.validate_session_status_on_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_start timestamp with time zone;
  v_five_minutes_after timestamp with time zone;
BEGIN
  -- Only validate if status is being set to 'Held'
  IF NEW.status = 'Held' THEN
    -- The lesson's start: its date and time are Hanoi wall-clock time
    v_session_start := (NEW.date + NEW.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';
    v_five_minutes_after := v_session_start + interval '5 minutes';

    -- If session hasn't reached start_time + 5 minutes yet, revert to Scheduled
    IF now() < v_five_minutes_after THEN
      NEW.status := 'Scheduled';
      RAISE NOTICE 'Auto-corrected session % status from Held to Scheduled (session not yet started)', NEW.id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- As 20260711235255 left it: only the trigger calls it.
REVOKE EXECUTE ON FUNCTION public.validate_session_status_on_change() FROM anon, authenticated, PUBLIC;
