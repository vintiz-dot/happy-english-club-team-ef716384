# Database backups

Since 8 Dec 2026 a copy of the whole database is made every night (owner: "build the nightly backup"). The Supabase
free plan keeps no backups of its own.

- **When:** 03:23 Hanoi (moved off the hour 9 Dec 2026: GitHub skipped the 03:00 run), by `.github/workflows/db-backup.yml`. Actions > Database backup > Run workflow makes one now.
- **Where:** Cloudflare R2, private bucket `hec-backups`. `daily/YYYY-MM-DD.tar.gz` (Hanoi date) kept 14 days by a
  lifecycle rule; `monthly/YYYY-MM.tar.gz` (the copy made on the 1st) kept until deleted by hand.
- **What:** `roles.sql`, `schema.sql`, `data.sql` from `supabase db dump`: every table, the sign-in accounts
  (password hashes, so people keep their passwords) and Storage's file list. NOT the files inside Supabase Storage
  (photos, avatars, about 400 MB); recordings and Lark files live in R2 already.
- **Seen in the app:** Admin > Fix it, "Database backup" line, from `public.ops_backups` (one row per run).
- **Keys:** `SUPABASE_DB_URL` and `CLOUDFLARE_API_TOKEN` (R2), the same repository secrets the deploys use.

## Restoring (a developer's job; never over the live database without the owner's go-ahead)

1. Download the copy: `npx wrangler r2 object get hec-backups/daily/2026-12-09.tar.gz --file db.tar.gz --remote`,
   then `tar -xzf db.tar.gz`.
2. Into a NEW Supabase project (or a local `supabase start`), as Supabase's guide
   (https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) does:

   ```
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' --file data.sql \
     --dbname "$NEW_DB_URL"
   ```
3. Check students, bills and sign-in there before pointing anything at it.

## Nightly database restart (8 Dec 2026)
- `.github/workflows/db-restart.yml` restarts the database server when run by hand; the NIGHTLY restart (04:17 Hanoi) is pg_cron job db-nightly-restart calling edge function db-nightly-restart (migration 20261210090000), because GitHub never fires schedules in this repository. Each night writes a row in ops_db_restarts, shown in Fix it. The function needs the secret HEC_MGMT_TOKEN: Actions > Database restart > Run workflow, give-key, because the free Nano server (0.5 GB) slowly fills its swap and froze on 8 Dec at 19:20. The owner chose this over a bigger paid server.
- It skips a night when a lesson is recording or a Lark upload moved in the last 30 minutes, and waits until the project is ACTIVE_HEALTHY and answers SQL again (about 4 minutes).
- Restart now: Actions > Database restart > Run workflow, or Supabase > Settings > General > Restart project. Admin > Fix it shows the server's memory (ops-db-memory).
