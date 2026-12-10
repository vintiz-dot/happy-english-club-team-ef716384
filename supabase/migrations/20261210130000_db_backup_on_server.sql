-- The nightly database backup moves to the lesson server (10 Dec 2026). GitHub has never started a scheduled run in
-- this repository (actions/runs?event=schedule: 0, for every workflow), so .github/workflows/db-backup.yml only ever
-- ran by hand (8 and 9 Dec). The Oracle lesson server has its own clock and already signs in to this database
-- read-only (hec_standby, 20261209120000), so it makes the copy itself:
--
--   03:23 Hanoi   hec-db-backup.timer (root) runs standby/db_backup.py: the same three files the Supabase CLI
--                 makes (roles, schema, data) through the pooler as hec_standby, checked and packed.
--   then          the lesson monitor (its job account) sends the file to the private R2 bucket hec-backups through
--                 the hec-files Worker (PUT /v1/backup) and writes the row Admin > Fix it reads.
--
--   ops_backup_can_store()   The Worker asks it as the caller: true only for the lesson server's account (the one
--                            named by its check-in, as ops_standby_set_secret does), while it is still an admin.
--   ops_backup_note(...)     The lesson server writes one ops_backups row per night (ok or not, size, where).
--
-- The workflow stays as the by-hand way (Run workflow) and still writes its own rows. Safe to run twice.

ALTER TABLE public.ops_backups ADD COLUMN IF NOT EXISTS made_by text;
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ops_backups_made_by_check') THEN
    ALTER TABLE public.ops_backups ADD CONSTRAINT ops_backups_made_by_check CHECK (made_by IS NULL OR made_by IN ('github', 'server'));
  END IF;
END
$do$;
COMMENT ON COLUMN public.ops_backups.made_by IS 'github: db-backup.yml (by hand); server: the lesson server''s nightly timer. NULL = github (before 10 Dec 2026).';

CREATE OR REPLACE FUNCTION public.ops_backup_can_store() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $f$
  SELECT auth.uid() IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.ops_server_checkins WHERE server = 'lesson-monitor' AND user_id = auth.uid())
     AND COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false);
$f$;
REVOKE ALL ON FUNCTION public.ops_backup_can_store() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_backup_can_store() TO authenticated;

CREATE OR REPLACE FUNCTION public.ops_backup_note(p_ok boolean, p_bytes bigint, p_key text, p_error text)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_id bigint;
BEGIN
  IF NOT public.ops_backup_can_store() THEN
    RAISE EXCEPTION 'only the lesson server writes backup results';
  END IF;
  IF p_ok IS NULL THEN RAISE EXCEPTION 'ok or not?'; END IF;
  IF p_key IS NOT NULL AND p_key !~ '^(daily/\d{4}-\d{2}-\d{2}|monthly/\d{4}-\d{2})\.tar\.gz$' THEN
    RAISE EXCEPTION 'not a backup file name';
  END IF;
  INSERT INTO public.ops_backups (ok, bytes, object_key, error, run_url, made_by)
  VALUES (p_ok, CASE WHEN p_bytes >= 0 THEN p_bytes END, p_key, NULLIF(left(p_error, 500), ''), NULL, 'server')
  RETURNING id INTO v_id;
  RETURN v_id;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_backup_note(boolean, bigint, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_backup_note(boolean, bigint, text, text) TO authenticated;
