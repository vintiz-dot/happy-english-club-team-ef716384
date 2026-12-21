-- Resolve stale or unconfigured Google Drive backups from the Admin UI (17 Dec 2026).
--
-- Two things kept the owner from fixing "Google Drive copy is more than two days old" inside the app:
--   1. The Oracle lesson server had no way to receive or update Google Drive credentials and age encryption keys from
--      the Admin UI (only root SSH files or GitHub Secrets existed), so nightly runs on the server skipped Drive.
--   2. Neither Admin > Fix it nor Admin > Control center had a button to trigger an immediate encrypted Google Drive
--      upload (sync_gdrive) or a full database + Drive backup run (run_backup) on the lesson server.
--
-- What this file adds:
--   - Extends ops_server_commands / ops_server_command_request with 'run_backup' (starts hec-db-backup.service) and
--     'sync_gdrive' (starts hec-backup-gdrive.service: encrypts & uploads the newest kept backup, or makes a fresh one).
--   - public.ops_gdrive_backup_config: single-row secret store (RLS on, no direct anon/authenticated access).
--   - public.ops_gdrive_backup_status(): admin-only redacted status (never exposes secrets, private keys or tokens).
--   - public.ops_gdrive_backup_save(...): admin-only save/clear with Drive folder link extraction, service-account JSON
--     validation, age key format checks, and secret preservation when fields are left blank.
--   - public.ops_gdrive_backup_server_config(): callable ONLY by the lesson server's checked-in job account
--     (ops_backup_can_store()), so even a browser session cannot read raw secrets back out.
--
-- Safe to run twice. Single-transaction compatible.

DO $pre$
BEGIN
  IF to_regclass('public.ops_server_commands') IS NULL
     OR to_regprocedure('public.ops_server_command_request(text,text)') IS NULL
     OR to_regprocedure('public.ops_backup_can_store()') IS NULL
     OR to_regprocedure('public.ops_fix__admin()') IS NULL
     OR to_regprocedure('public.ops_fix__log(text,uuid,integer,jsonb,jsonb)') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'ops_backups' AND column_name = 'gdrive') THEN
    RAISE EXCEPTION 'Refusing to install: needs 20261210010000_ops_control_center.sql, 20261212040000_backup_test_button.sql and 20261212042000_ops_backups_gdrive.sql first';
  END IF;
END
$pre$;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Lesson server commands: add run_backup and sync_gdrive.

ALTER TABLE public.ops_server_commands DROP CONSTRAINT IF EXISTS ops_server_commands_command_check;
ALTER TABLE public.ops_server_commands ADD CONSTRAINT ops_server_commands_command_check
  CHECK (command IN ('restart_monitor', 'restart_backup', 'fresh_copy', 'reboot', 'test_backup', 'run_backup', 'sync_gdrive'));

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
  IF p_command IS NULL OR p_command NOT IN ('restart_monitor', 'restart_backup', 'fresh_copy', 'reboot', 'test_backup', 'run_backup', 'sync_gdrive') THEN
    RAISE EXCEPTION 'Unknown command';
  END IF;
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
-- 2. Encrypted Google Drive backup configuration (secrets write-only to browser; readable only by lesson server).

CREATE TABLE IF NOT EXISTS public.ops_gdrive_backup_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mode text NOT NULL DEFAULT 'off' CHECK (mode IN ('off', 'oauth', 'sa')),
  age_recipient text CHECK (age_recipient IS NULL OR age_recipient ~ '^age1[0-9a-z]{50,90}$'),
  age_key text CHECK (age_key IS NULL OR age_key ~ '^AGE-SECRET-KEY-1[0-9A-Z]{50,90}$'),
  verify_on_backup boolean NOT NULL DEFAULT false,
  client_id text CHECK (client_id IS NULL OR (length(client_id) BETWEEN 4 AND 300 AND client_id !~ '[\r\n]')),
  client_secret text CHECK (client_secret IS NULL OR (length(client_secret) BETWEEN 4 AND 300 AND client_secret !~ '[\r\n]')),
  refresh_token text CHECK (refresh_token IS NULL OR (length(refresh_token) BETWEEN 8 AND 2000 AND refresh_token !~ '[\r\n]')),
  folder_id text CHECK (folder_id IS NULL OR (length(folder_id) BETWEEN 3 AND 200 AND folder_id ~ '^[A-Za-z0-9_-]+$')),
  sa_json text CHECK (sa_json IS NULL OR length(sa_json) BETWEEN 20 AND 16000),
  sa_client_email text CHECK (sa_client_email IS NULL OR length(sa_client_email) <= 320),
  shared_drive_id text CHECK (shared_drive_id IS NULL OR (length(shared_drive_id) BETWEEN 3 AND 200 AND shared_drive_id ~ '^[A-Za-z0-9_-]+$')),
  updated_at timestamptz,
  updated_by uuid
);
INSERT INTO public.ops_gdrive_backup_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.ops_gdrive_backup_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ops_gdrive_backup_config FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ops_gdrive_backup_config TO service_role;
COMMENT ON TABLE public.ops_gdrive_backup_config IS
  'Google Drive secondary backup credentials and age encryption key for the Oracle lesson server. No direct browser access; admins see redacted metadata via ops_gdrive_backup_status().';

-- Accepts either a bare Drive folder / Shared Drive ID or a full Google Drive folder URL.
CREATE OR REPLACE FUNCTION public.ops_gdrive_extract_id(p_raw text, p_label text DEFAULT 'Folder ID')
RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $f$
DECLARE
  v text := NULLIF(btrim(COALESCE(p_raw, '')), '');
  m text[];
BEGIN
  IF v IS NULL THEN
    RETURN NULL;
  END IF;
  m := regexp_match(v, '/folders/([A-Za-z0-9_-]{3,200})');
  IF m IS NOT NULL THEN
    RETURN m[1];
  END IF;
  IF v ~ '^[A-Za-z0-9_-]{3,200}$' THEN
    RETURN v;
  END IF;
  RAISE EXCEPTION '% must be a Google Drive folder ID or folder link', COALESCE(p_label, 'Folder ID')
    USING ERRCODE = 'invalid_parameter_value';
END
$f$;
REVOKE ALL ON FUNCTION public.ops_gdrive_extract_id(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ops_gdrive_extract_id(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.ops_gdrive_backup_status()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  r public.ops_gdrive_backup_config%ROWTYPE;
  v_configured boolean;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can view Google Drive backup settings' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.ops_gdrive_backup_config WHERE id = 1;
  v_configured := r.age_recipient IS NOT NULL AND (
    (r.mode = 'oauth' AND r.client_id IS NOT NULL AND r.client_secret IS NOT NULL AND r.refresh_token IS NOT NULL AND r.folder_id IS NOT NULL)
    OR
    (r.mode = 'sa' AND r.sa_json IS NOT NULL AND r.shared_drive_id IS NOT NULL)
  );
  RETURN jsonb_build_object(
    'configured', COALESCE(v_configured, false),
    'mode', COALESCE(r.mode, 'off'),
    'age_recipient', r.age_recipient,
    'has_age_key', r.age_key IS NOT NULL,
    'verify_on_backup', COALESCE(r.verify_on_backup, false),
    'client_id', r.client_id,
    'has_client_secret', r.client_secret IS NOT NULL,
    'has_refresh_token', r.refresh_token IS NOT NULL,
    'folder_id', r.folder_id,
    'shared_drive_id', r.shared_drive_id,
    'has_sa_json', r.sa_json IS NOT NULL,
    'sa_client_email', r.sa_client_email,
    'updated_at', r.updated_at
  );
END
$f$;
REVOKE ALL ON FUNCTION public.ops_gdrive_backup_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_gdrive_backup_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.ops_gdrive_backup_save(
  p_mode text,
  p_age_recipient text DEFAULT NULL,
  p_age_key text DEFAULT NULL,
  p_clear_age_key boolean DEFAULT false,
  p_verify_on_backup boolean DEFAULT false,
  p_client_id text DEFAULT NULL,
  p_client_secret text DEFAULT NULL,
  p_refresh_token text DEFAULT NULL,
  p_folder_id text DEFAULT NULL,
  p_sa_json text DEFAULT NULL,
  p_shared_drive_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  r public.ops_gdrive_backup_config%ROWTYPE;
  v_mode text := lower(btrim(COALESCE(p_mode, '')));
  v_recipient text;
  v_age_key text;
  v_client_id text;
  v_client_secret text;
  v_refresh_token text;
  v_folder_id text;
  v_sa_raw text;
  v_sa_parsed jsonb;
  v_sa_json text;
  v_sa_email text;
  v_shared_drive text;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can change Google Drive backup settings' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_mode NOT IN ('off', 'oauth', 'sa') THEN
    RAISE EXCEPTION 'Choose Personal Google Drive (OAuth), Shared Drive (Service Account), or Off' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO r FROM public.ops_gdrive_backup_config WHERE id = 1 FOR UPDATE;

  IF v_mode = 'off' THEN
    UPDATE public.ops_gdrive_backup_config
       SET mode = 'off',
           age_recipient = NULL,
           age_key = NULL,
           verify_on_backup = false,
           client_id = NULL,
           client_secret = NULL,
           refresh_token = NULL,
           folder_id = NULL,
           sa_json = NULL,
           sa_client_email = NULL,
           shared_drive_id = NULL,
           updated_at = now(),
           updated_by = auth.uid()
     WHERE id = 1;
    PERFORM public.ops_fix__log('gdrive_config_save', NULL, NULL,
      jsonb_build_object('ok', true, 'mode', 'off'), jsonb_build_object('mode', 'off', 'configured', false));
    RETURN public.ops_gdrive_backup_status();
  END IF;

  v_recipient := COALESCE(NULLIF(btrim(COALESCE(p_age_recipient, '')), ''), r.age_recipient);
  IF v_recipient IS NULL OR v_recipient !~ '^age1[0-9a-z]{50,90}$' THEN
    RAISE EXCEPTION 'Enter a valid age public encryption key (starts with age1...)' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF COALESCE(p_clear_age_key, false) THEN
    v_age_key := NULL;
  ELSIF NULLIF(btrim(COALESCE(p_age_key, '')), '') IS NOT NULL THEN
    v_age_key := btrim(p_age_key);
    IF v_age_key !~ '^AGE-SECRET-KEY-1[0-9A-Z]{50,90}$' THEN
      RAISE EXCEPTION 'The optional age secret key must start with AGE-SECRET-KEY-1...' USING ERRCODE = 'invalid_parameter_value';
    END IF;
  ELSE
    v_age_key := r.age_key;
  END IF;

  IF COALESCE(p_verify_on_backup, false) AND v_age_key IS NULL THEN
    RAISE EXCEPTION 'Automated Drive restore verification needs an AGE-SECRET-KEY-1... key' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  v_folder_id := public.ops_gdrive_extract_id(p_folder_id, 'Google Drive folder ID');
  v_shared_drive := public.ops_gdrive_extract_id(p_shared_drive_id, 'Shared Drive ID');

  IF v_mode = 'oauth' THEN
    v_client_id := COALESCE(NULLIF(btrim(COALESCE(p_client_id, '')), ''), r.client_id);
    v_client_secret := COALESCE(NULLIF(btrim(COALESCE(p_client_secret, '')), ''), r.client_secret);
    v_refresh_token := COALESCE(NULLIF(btrim(COALESCE(p_refresh_token, '')), ''), r.refresh_token);
    v_folder_id := COALESCE(v_folder_id, r.folder_id);
    IF v_client_id IS NULL OR v_client_secret IS NULL OR v_refresh_token IS NULL OR v_folder_id IS NULL THEN
      RAISE EXCEPTION 'Personal Google Drive needs Client ID, Client Secret, Refresh Token, and Folder ID' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    IF v_client_id ~ '[\r\n]' OR v_client_secret ~ '[\r\n]' OR v_refresh_token ~ '[\r\n]' THEN
      RAISE EXCEPTION 'OAuth credentials cannot contain line breaks' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    v_sa_json := NULL;
    v_sa_email := NULL;
    v_shared_drive := NULL;
  ELSE
    v_sa_raw := NULLIF(btrim(COALESCE(p_sa_json, '')), '');
    IF v_sa_raw IS NOT NULL THEN
      BEGIN
        v_sa_parsed := v_sa_raw::jsonb;
      EXCEPTION WHEN OTHERS THEN
        RAISE EXCEPTION 'Service account key must be valid JSON' USING ERRCODE = 'invalid_parameter_value';
      END;
      IF jsonb_typeof(v_sa_parsed) <> 'object'
         OR COALESCE(v_sa_parsed ->> 'type', '') <> 'service_account'
         OR COALESCE(btrim(v_sa_parsed ->> 'private_key'), '') = ''
         OR COALESCE(btrim(v_sa_parsed ->> 'client_email'), '') = '' THEN
        RAISE EXCEPTION 'Paste a Google Cloud service_account JSON key (with client_email and private_key)' USING ERRCODE = 'invalid_parameter_value';
      END IF;
      v_sa_json := v_sa_raw;
      v_sa_email := left(btrim(v_sa_parsed ->> 'client_email'), 320);
    ELSE
      v_sa_json := r.sa_json;
      v_sa_email := r.sa_client_email;
    END IF;
    v_shared_drive := COALESCE(v_shared_drive, r.shared_drive_id);
    IF v_sa_json IS NULL OR v_shared_drive IS NULL THEN
      RAISE EXCEPTION 'Shared Drive mode needs a Service Account JSON key and a Shared Drive ID' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    v_client_id := NULL;
    v_client_secret := NULL;
    v_refresh_token := NULL;
  END IF;

  UPDATE public.ops_gdrive_backup_config
     SET mode = v_mode,
         age_recipient = v_recipient,
         age_key = v_age_key,
         verify_on_backup = COALESCE(p_verify_on_backup, false) AND (v_age_key IS NOT NULL),
         client_id = v_client_id,
         client_secret = v_client_secret,
         refresh_token = v_refresh_token,
         folder_id = v_folder_id,
         sa_json = v_sa_json,
         sa_client_email = v_sa_email,
         shared_drive_id = v_shared_drive,
         updated_at = now(),
         updated_by = auth.uid()
   WHERE id = 1;

  PERFORM public.ops_fix__log('gdrive_config_save', NULL, NULL,
    jsonb_build_object('ok', true, 'mode', v_mode),
    jsonb_build_object('mode', v_mode, 'configured', true, 'verify_on_backup', COALESCE(p_verify_on_backup, false) AND (v_age_key IS NOT NULL)));

  RETURN public.ops_gdrive_backup_status();
END
$f$;
REVOKE ALL ON FUNCTION public.ops_gdrive_backup_save(text, text, text, boolean, boolean, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_gdrive_backup_save(text, text, text, boolean, boolean, text, text, text, text, text, text) TO authenticated;

-- Lesson server only: pulls the saved Google Drive backup credentials into /var/lib/hec-monitor/gdrive/config.json.
CREATE OR REPLACE FUNCTION public.ops_gdrive_backup_server_config()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  r public.ops_gdrive_backup_config%ROWTYPE;
  v_configured boolean;
BEGIN
  IF NOT public.ops_backup_can_store() THEN
    RAISE EXCEPTION 'Only the lesson server reads Google Drive backup credentials' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO r FROM public.ops_gdrive_backup_config WHERE id = 1;
  v_configured := r.age_recipient IS NOT NULL AND (
    (r.mode = 'oauth' AND r.client_id IS NOT NULL AND r.client_secret IS NOT NULL AND r.refresh_token IS NOT NULL AND r.folder_id IS NOT NULL)
    OR
    (r.mode = 'sa' AND r.sa_json IS NOT NULL AND r.shared_drive_id IS NOT NULL)
  );
  IF NOT COALESCE(v_configured, false) THEN
    RETURN jsonb_build_object(
      'configured', false,
      'mode', COALESCE(r.mode, 'off')
    );
  END IF;
  RETURN jsonb_build_object(
    'configured', true,
    'mode', r.mode,
    'age_recipient', r.age_recipient,
    'age_key', r.age_key,
    'verify_on_backup', COALESCE(r.verify_on_backup, false),
    'client_id', r.client_id,
    'client_secret', r.client_secret,
    'refresh_token', r.refresh_token,
    'folder_id', r.folder_id,
    'sa_json', r.sa_json,
    'shared_drive_id', r.shared_drive_id
  );
END
$f$;
REVOKE ALL ON FUNCTION public.ops_gdrive_backup_server_config() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_gdrive_backup_server_config() TO authenticated;
