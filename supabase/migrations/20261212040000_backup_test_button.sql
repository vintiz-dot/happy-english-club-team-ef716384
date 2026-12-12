-- "Test last night's backup" (owner v, 12 Dec 2026: "how can i test to see that i can run the site safely if
-- superbase goes down or locks me out?").
--
-- Each night the lesson server restores the night's backup into a throwaway database and checks it against the live
-- one (standby/restore_test.py, 20261211193000). Since 12 Dec 2026 it then rebuilds the school on that restored copy
-- with no Supabase at all (standby/rebuild_drill.py): Supabase's own sign-in and data services are started on it, an
-- admin, a teacher and a student account look at their lists, and a point is given the classroom way. This file lets
-- the owner ask for that test at any time. It runs on the copy the lesson server already holds, so the live database
-- is not read again:
--
--   1. ops_server_commands takes a fifth command, test_backup ("Test last night's backup" in Admin > Control center,
--      "Test it now" in Admin > Fix it). It is asked, taken and answered like the other four (20261210010000), so it
--      is refused while the server works on a lesson. The server's helper (server/control.sh) starts the test and
--      answers 'testing'; 'no_test' when the server needs one update first; 'test_failed' when it did not start.
--   2. ops_backup_retest_note(restore): the test's result, written by the lesson server over `restore` on the newest
--      good backup row, where Fix it reads it. It makes no row of its own: a test is not a backup.
--
-- Safe to run twice. Needs the control center (20261210010000) and the restore test's column (20261211193000).

DO $pre$
BEGIN
  IF to_regclass('public.ops_server_commands') IS NULL
     OR to_regprocedure('public.ops_server_command_request(text,text)') IS NULL
     OR to_regprocedure('public.ops_backup_can_store()') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'ops_backups' AND column_name = 'restore') THEN
    RAISE EXCEPTION 'Refusing to install: 20261210010000_ops_control_center.sql and 20261211193000_backup_restore_and_files.sql first';
  END IF;
END
$pre$;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. The fifth command.

-- The table's list of commands was written inline in 20261210010000, so PostgreSQL named the rule
-- ops_server_commands_command_check (checked on the live database, 12 Dec 2026). Dropped and added again under the
-- same name, so this file can run twice.
ALTER TABLE public.ops_server_commands DROP CONSTRAINT IF EXISTS ops_server_commands_command_check;
ALTER TABLE public.ops_server_commands ADD CONSTRAINT ops_server_commands_command_check
  CHECK (command IN ('restart_monitor', 'restart_backup', 'fresh_copy', 'reboot', 'test_backup'));

-- The same function as in 20261210010000, with test_backup in its list and nothing else changed.
CREATE OR REPLACE FUNCTION public.ops_server_command_request(p_command text, p_server text DEFAULT 'lesson-monitor')
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  c public.ops_server_checkins%ROWTYPE;
  o public.ops_server_commands%ROWTYPE;
  v_id uuid;
  v_cmd jsonb := jsonb_build_object('command', p_command);
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can control the server' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_server IS NULL OR p_server !~ '^[a-z][a-z0-9-]{1,39}$' THEN RAISE EXCEPTION 'Name the server'; END IF;
  IF p_command IS NULL OR p_command NOT IN ('restart_monitor', 'restart_backup', 'fresh_copy', 'reboot', 'test_backup') THEN
    RAISE EXCEPTION 'Unknown command';
  END IF;
  -- One press at a time per server, so two quick presses cannot both insert.
  PERFORM pg_advisory_xact_lock(hashtext('ops_server_command:' || p_server));
  PERFORM public.ops__server_command_settle(p_server);
  SELECT * INTO o FROM public.ops_server_commands WHERE server = p_server AND state IN ('waiting', 'taken');
  IF FOUND THEN
    RETURN jsonb_build_object('ok', o.command = p_command, 'already', true, 'id', o.id, 'state', o.state,
      'command', o.command, 'reason', CASE WHEN o.command = p_command THEN NULL ELSE 'other_open' END);
  END IF;
  IF EXISTS (SELECT 1 FROM public.ops_server_updates WHERE server = p_server AND state IN ('waiting', 'taken')) THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'updating'), v_cmd);
  END IF;
  SELECT * INTO c FROM public.ops_server_checkins WHERE server = p_server;
  IF NOT FOUND THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'never_checked_in'), v_cmd);
  END IF;
  IF c.state = 'stopping' THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'stopped'), v_cmd);
  END IF;
  IF c.state = 'working' THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL,
      jsonb_build_object('ok', false, 'reason', 'busy', 'doing', COALESCE(c.detail ->> 'doing', 'lesson')), v_cmd);
  END IF;
  IF c.last_seen < now() - interval '20 minutes' THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'not_reporting'), v_cmd);
  END IF;
  IF COALESCE(c.detail -> 'control', 'false'::jsonb) <> 'true'::jsonb THEN
    RETURN public.ops_fix__log('server_control', NULL, NULL, jsonb_build_object('ok', false, 'reason', 'no_control'), v_cmd);
  END IF;
  INSERT INTO public.ops_server_commands (server, command, asked_by)
  VALUES (p_server, p_command, auth.uid())
  RETURNING id INTO v_id;
  RETURN public.ops_fix__log('server_control', NULL, NULL,
    jsonb_build_object('ok', true, 'id', v_id, 'command', p_command), v_cmd);
END
$f$;
REVOKE ALL ON FUNCTION public.ops_server_command_request(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_server_command_request(text, text) TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. The test's result.

-- Only the lesson server's account writes it (ops_backup_can_store, 20261210130000: the account its check-in names,
-- while it is still an admin). The result goes on the newest good backup row. NULL, and nothing changed, when there
-- is no good row yet or the result is not an object of at most 20,000 bytes (the limit the nightly note has).
CREATE OR REPLACE FUNCTION public.ops_backup_retest_note(p_restore jsonb)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_id bigint;
BEGIN
  IF NOT public.ops_backup_can_store() THEN
    RAISE EXCEPTION 'only the lesson server writes backup results';
  END IF;
  IF p_restore IS NULL OR jsonb_typeof(p_restore) <> 'object' OR octet_length(p_restore::text) > 20000 THEN
    RETURN NULL;
  END IF;
  SELECT id INTO v_id FROM public.ops_backups WHERE ok ORDER BY at DESC, id DESC LIMIT 1;
  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;
  UPDATE public.ops_backups SET restore = p_restore WHERE id = v_id;
  RETURN v_id;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_backup_retest_note(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_backup_retest_note(jsonb) TO authenticated;
COMMENT ON FUNCTION public.ops_backup_retest_note(jsonb) IS
  'The lesson server only: the result of "Test last night''s backup" (db_backup.py --retest), written over restore on the newest good ops_backups row. Makes no row.';

COMMENT ON COLUMN public.ops_backups.restore IS
  'The restore test (restore_test.py) and the rebuild drill on the restored copy (rebuild_drill.py): {ok, strict_ok, tables, rows, auth_users, objects, problems[], parts[], tested_at, took_s, retest (asked with the button), compared (false: restored, not compared), drill: {ok, took_s, skipped, versions, steps[]}}. NULL = not tested.';
