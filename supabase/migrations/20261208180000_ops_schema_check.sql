-- Admin > Fix it, the database check (owner, 8 Dec 2026: "i need every fix available through the app").
--
-- Migrations reach the database by being pasted into the SQL editor, and a pasted file leaves no record:
-- supabase_migrations.schema_migrations stops at 20261125164245. So nobody could tell which files on main are in the
-- database without asking Claude to compare them by hand.
--
--   ops_schema_check(markers)  Admins only. Answers { recorded: [the versions Supabase's own list has],
--                              ok: [one answer per marker] }. The page builds the markers from the migration files
--                              at each site build (scripts/vite/migration-check.mjs): for each file, the functions
--                              whose body it wrote last and the tables, columns, views, indexes, triggers, row
--                              policies and types it made first, and for a file that patches a function in place,
--                              the text its own check says the definition now holds. An answer is 1 (there), 0 (not there) or, for a
--                              function, 2 (there with another body). A body is compared after taking out comments
--                              and every whitespace character, exactly as the page does, so a body pasted from Windows
--                              or without its comment lines still matches.
--
-- It reads the catalog only and changes nothing. Safe to paste twice. Needs the Fix it uploads part (20261208150000)
-- for its admin check.

DO $pre$
BEGIN
  IF to_regprocedure('public.ops_fix__admin()') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: paste 20261208150000_ops_fix_it_uploads.sql first';
  END IF;
END
$pre$;

CREATE OR REPLACE FUNCTION public.ops_schema_check(p_markers jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_catalog AS $fn$
DECLARE
  v_recorded jsonb := '[]'::jsonb;
  v_ok jsonb;
BEGIN
  IF NOT public.ops_fix__admin() THEN
    RAISE EXCEPTION 'Only an admin can check the database' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_markers IS NULL OR jsonb_typeof(p_markers) <> 'array' THEN
    RAISE EXCEPTION 'The markers must be a list' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_markers) > 20000 THEN
    RAISE EXCEPTION 'Too many markers (% > 20000)', jsonb_array_length(p_markers) USING ERRCODE = '22023';
  END IF;

  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    EXECUTE 'SELECT COALESCE(jsonb_agg(version ORDER BY version), ''[]''::jsonb) FROM supabase_migrations.schema_migrations'
      INTO v_recorded;
  END IF;

  SELECT COALESCE(jsonb_agg(x.r ORDER BY x.ord), '[]'::jsonb) INTO v_ok
  FROM (
    SELECT m.ord,
      CASE m.e->>0
        WHEN 'f' THEN (
          SELECT CASE
                   WHEN bool_or(left(encode(sha256(convert_to(
                          regexp_replace(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '/\*.*?\*/', '', 'g'), '\s+', '', 'g'),
                          'UTF8')), 'hex'), length(m.e->>3)) = m.e->>3) THEN 1
                   WHEN count(*) > 0 THEN 2
                   ELSE 0
                 END
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = m.e->>1 AND p.proname = m.e->>2)
        WHEN 'fc' THEN (EXISTS (
          SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = m.e->>1 AND p.proname = m.e->>2 AND p.prokind IN ('f', 'p')
            AND position(m.e->>3 IN pg_get_functiondef(p.oid)) > 0))::int
        WHEN 'fx' THEN (EXISTS (
          SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname = m.e->>1 AND p.proname = m.e->>2))::int
        WHEN 't' THEN (EXISTS (
          SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = m.e->>1 AND c.relname = m.e->>2 AND c.relkind IN ('r', 'p', 'f')))::int
        WHEN 'v' THEN (EXISTS (
          SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = m.e->>1 AND c.relname = m.e->>2 AND c.relkind IN ('v', 'm')))::int
        WHEN 'i' THEN (EXISTS (
          SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = m.e->>1 AND c.relname = m.e->>2 AND c.relkind IN ('i', 'I')))::int
        WHEN 'c' THEN (EXISTS (
          SELECT 1 FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = m.e->>1 AND c.relname = m.e->>2 AND a.attname = m.e->>3 AND a.attnum > 0 AND NOT a.attisdropped))::int
        WHEN 'tr' THEN (EXISTS (
          SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = m.e->>1 AND c.relname = m.e->>2 AND t.tgname = m.e->>3 AND NOT t.tgisinternal))::int
        WHEN 'p' THEN (EXISTS (
          SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = m.e->>1 AND c.relname = m.e->>2 AND p.polname = m.e->>3))::int
        WHEN 'ty' THEN (EXISTS (
          SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE n.nspname = m.e->>1 AND t.typname = m.e->>2))::int
        WHEN 'e' THEN (EXISTS (
          SELECT 1 FROM pg_enum en JOIN pg_type t ON t.oid = en.enumtypid JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE n.nspname = m.e->>1 AND t.typname = m.e->>2 AND en.enumlabel = m.e->>3))::int
        ELSE NULL
      END AS r
    FROM jsonb_array_elements(p_markers) WITH ORDINALITY AS m(e, ord)
  ) x;

  RETURN jsonb_build_object('recorded', v_recorded, 'ok', v_ok);
END
$fn$;

REVOKE ALL ON FUNCTION public.ops_schema_check(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ops_schema_check(jsonb) TO authenticated;
