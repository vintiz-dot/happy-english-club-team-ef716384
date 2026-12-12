-- Encrypted Google Drive secondary backup & restore verification status on public.ops_backups (12 Dec 2026).
--
-- Keeps encrypted (.tar.gz.age) copies in Google Drive beside R2 so losing both Supabase and Oracle/R2 still
-- leaves a verified, decryptable copy. Records status on ops_backups.gdrive via ops_backup_gdrive_note(jsonb).
-- Safe to run twice. Needs 20261208235000_ops_backups.sql and 20261210130000_db_backup_on_server.sql.

DO $pre$
BEGIN
  IF to_regclass('public.ops_backups') IS NULL
     OR to_regprocedure('public.ops_backup_can_store()') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: 20261208235000_ops_backups.sql and 20261210130000_db_backup_on_server.sql first';
  END IF;
END
$pre$;

ALTER TABLE public.ops_backups ADD COLUMN IF NOT EXISTS gdrive jsonb;
COMMENT ON COLUMN public.ops_backups.gdrive IS
  'Encrypted Google Drive backup & restore verification (gdrive_backup.py): {ok, configured, encrypted, key, day, cipher_bytes, plain_bytes, sha256, sha_ok, decrypt_ok, restore_ok, restore_tables, restore_rows, uploaded_at, verified_at, mode, error}. NULL = not configured/run.';

CREATE OR REPLACE FUNCTION public.ops_backup_gdrive_note(p_gdrive jsonb)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE v_id bigint;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.ops_backup_can_store() THEN
    RAISE EXCEPTION 'Only service_role or the lesson server can record Google Drive backup results' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_gdrive IS NULL OR jsonb_typeof(p_gdrive) <> 'object' OR octet_length(p_gdrive::text) > 20000 THEN
    RETURN NULL;
  END IF;
  SELECT id INTO v_id FROM public.ops_backups WHERE ok ORDER BY at DESC, id DESC LIMIT 1;
  IF v_id IS NULL THEN
    RETURN NULL;
  END IF;
  UPDATE public.ops_backups SET gdrive = p_gdrive WHERE id = v_id;
  RETURN v_id;
END
$f$;
REVOKE ALL ON FUNCTION public.ops_backup_gdrive_note(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_backup_gdrive_note(jsonb) TO authenticated, service_role;
