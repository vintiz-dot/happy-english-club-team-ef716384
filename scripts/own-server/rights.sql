-- One line per kind of access rule: how many, and a fingerprint. Run on the old project and on our own server: every
-- line must be the same. Reads only. Roles that exist only to run the platform are left out.
-- The names are written as seen from "public, extensions": set that search_path first.
WITH who AS (
  SELECT oid, rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
), o AS (
  SELECT 'function' k, w.rolname || ' ' || p.oid::regprocedure::text || ' definer=' || p.prosecdef v
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace CROSS JOIN who w
   WHERE n.nspname = 'public' AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
     AND has_function_privilege(w.oid, p.oid, 'EXECUTE')
  UNION ALL
  SELECT CASE n.nspname WHEN 'public' THEN 'table' ELSE 'table (files)' END, w.rolname || ' ' || c.oid::regclass::text || ' ' || x
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace CROSS JOIN who w
   CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) x
   WHERE n.nspname IN ('public', 'storage') AND c.relkind IN ('r', 'v', 'm', 'p') AND has_table_privilege(w.oid, c.oid, x)
  UNION ALL
  SELECT 'column', w.rolname || ' ' || c.oid::regclass::text || '.' || a.attname || ' ' || x
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid
   CROSS JOIN who w CROSS JOIN unnest(ARRAY['SELECT', 'INSERT', 'UPDATE']) x
   WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'm', 'p') AND a.attnum > 0 AND NOT a.attisdropped
     AND a.attacl IS NOT NULL AND has_column_privilege(w.oid, c.oid, a.attnum, x)
  UNION ALL
  SELECT 'sequence', w.rolname || ' ' || c.oid::regclass::text || ' ' || x
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace CROSS JOIN who w
   CROSS JOIN unnest(ARRAY['USAGE', 'SELECT', 'UPDATE']) x
   WHERE n.nspname = 'public' AND c.relkind = 'S' AND has_sequence_privilege(w.oid, c.oid, x)
  UNION ALL
  SELECT CASE n.nspname WHEN 'public' THEN 'row rules on' ELSE 'row rules on (files)' END, c.oid::regclass::text || ' ' || c.relrowsecurity || c.relforcerowsecurity
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname IN ('public', 'storage') AND c.relkind IN ('r', 'p')
  UNION ALL
  SELECT 'policy ' || schemaname, schemaname || '.' || tablename || ' ' || policyname || ' ' || permissive || ' ' || roles::text || ' '
         || cmd || ' ' || coalesce(qual, '') || ' ' || coalesce(with_check, '')
    FROM pg_policies WHERE schemaname IN ('public', 'storage', 'realtime')
  UNION ALL
  SELECT 'live update', schemaname || '.' || tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime'
  UNION ALL
  SELECT 'new tables', e.evtname || ' ' || e.evtevent || ' ' || e.evtenabled::text || ' ' || e.evtfoid::regprocedure::text || ' ' || coalesce(e.evttags::text, '')
    FROM pg_event_trigger e JOIN pg_proc p ON p.oid = e.evtfoid WHERE p.pronamespace = 'public'::regnamespace
  UNION ALL
  SELECT 'owner', c.oid::regclass::text || ' ' || pg_get_userbyid(c.relowner)
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r', 'v', 'm', 'p', 'S')
)
SELECT k || '|' || count(*) || '|' || md5(string_agg(v, E'\n' ORDER BY v COLLATE "C")) AS line FROM o GROUP BY k ORDER BY k;
