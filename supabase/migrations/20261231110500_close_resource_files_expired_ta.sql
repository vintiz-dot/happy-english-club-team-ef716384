-- Step 6 (HEC app check, 31 Dec 2026): Close the resource files to expired teaching assistants and students.
--
-- Why: 20261226180000_ta_lesson_expiry_window.sql installed scoped storage.objects policies for bucket 'resources'
-- (resources_files_select, resources_files_insert, resources_files_update, resources_files_delete) and dropped the
-- original May 2026 policy names, but two July 2026 policies had different names and remained active on production:
--   1. "Authenticated read resources own folder" (20260711235319): allowed ANY user with app_role = 'teacher'
--      (which teaching assistants carry) to SELECT all files in bucket 'resources', bypassing the 48-hour TA window.
--   2. "Users upload resources to own folder" (20260711235255): allowed ANY signed-in user (including students,
--      families, and teaching assistants) to INSERT into bucket 'resources' under their own uid prefix.
--
-- Fix:
--   1. Drop both legacy July 2026 policies (and idempotently drop any May 2026 names).
--   2. Enforce a postflight pg_policies check on storage.objects refusing to install if ANY policy reaching
--      'resources' or 'lesson-resources' exists outside the exact reviewed set.

DROP POLICY IF EXISTS "Authenticated read resources own folder" ON storage.objects;
DROP POLICY IF EXISTS "Users upload resources to own folder" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view resources" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload resources" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update own resources" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete own resources" ON storage.objects;

DO $postflight$
DECLARE
  r record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'resources_files_select'
  ) THEN
    RAISE EXCEPTION 'Refusing to install: 20261226180000_ta_lesson_expiry_window.sql (resources_files_select) is missing';
  END IF;

  FOR r IN
    SELECT policyname, cmd
      FROM pg_policies
     WHERE schemaname = 'storage'
       AND tablename = 'objects'
       AND concat_ws(' ', qual, with_check) ~ 'bucket_id = ''resources''(::text)?([ )]|$)'
       AND policyname NOT IN (
         'resources_files_select',
         'resources_files_insert',
         'resources_files_update',
         'resources_files_delete'
       )
  LOOP
    RAISE EXCEPTION 'Refusing to install: storage policy "%" (%) still reaches bucket resources and this file does not allow it',
      r.policyname, r.cmd;
  END LOOP;

  FOR r IN
    SELECT policyname, cmd
      FROM pg_policies
     WHERE schemaname = 'storage'
       AND tablename = 'objects'
       AND concat_ws(' ', qual, with_check) ~ 'bucket_id = ''lesson-resources''(::text)?([ )]|$)'
       AND policyname NOT IN (
         'lesson_resource_files_admin_all',
         'lesson_resource_files_staff_all',
         'lesson_resource_files_ta_select',
         'students_read_lesson_resource_files'
       )
  LOOP
    RAISE EXCEPTION 'Refusing to install: storage policy "%" (%) still reaches bucket lesson-resources and this file does not allow it',
      r.policyname, r.cmd;
  END LOOP;
END
$postflight$;
