-- Nightly database backup (owner, 8 Dec 2026: "build the nightly backup"). The free plan keeps no backups.
--
-- .github/workflows/db-backup.yml copies the whole database every night to the private R2 bucket hec-backups
-- (daily/ kept 14 days, monthly/ kept). Each run writes one row here, so Admin > Fix it can say when the last good
-- copy was made and why the last one failed, without opening GitHub.
--
--   ops_backups   One row per run: when, ok or not, size, where it went, the error in plain words.
--
-- Written only by the workflow over the database address (no write policy); read by admins.
-- Safe to run twice.

CREATE TABLE IF NOT EXISTS public.ops_backups (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  ok boolean NOT NULL,
  bytes bigint CHECK (bytes IS NULL OR bytes >= 0),
  object_key text CHECK (object_key IS NULL OR length(object_key) <= 200),
  error text CHECK (error IS NULL OR length(error) <= 500),
  run_url text CHECK (run_url IS NULL OR length(run_url) <= 300)
);
CREATE INDEX IF NOT EXISTS ops_backups_at ON public.ops_backups (at DESC);

ALTER TABLE public.ops_backups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ops_backups_admin_read ON public.ops_backups;
CREATE POLICY ops_backups_admin_read ON public.ops_backups FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));
REVOKE ALL ON public.ops_backups FROM anon;
GRANT SELECT ON public.ops_backups TO authenticated;
GRANT ALL ON public.ops_backups TO service_role;
