# Database backups

Since 8 Dec 2026 a copy of the whole database is made every night (owner: "build the nightly backup"). The Supabase
free plan keeps no backups of its own.

- **When:** every night at 03:23 Hanoi, by the Oracle lesson server (since 10 Dec 2026). GitHub never started the
  workflow's own schedule in this repository (0 scheduled runs, for any workflow), so the server's clock does it:
  `hec-db-backup.timer` runs `scripts/lesson-monitor/standby/db_backup.py`. By hand: Actions > Database backup > Run
  workflow (`.github/workflows/db-backup.yml`, same files, same bucket).
- **How (the server):** it signs in through the IPv4 pooler as `hec_standby` (the backup copy's read-only login,
  20261209120000; no new key), runs the Supabase CLI 3.5.0's own dump scripts (`standby/dump/*.sh`, the same files
  the CLI makes, byte for byte) inside the backup copy's Docker container, checks them, waits while a lesson is
  recording, tries 3 times 15 minutes apart. The lesson monitor's job account then sends the file to R2 through the
  hec-files Worker (`PUT /v1/backup`, allowed only for that account: `ops_backup_can_store`, 20261210130000) and
  writes the Fix it row (`backup_hook.py`). The first install of the timer makes one copy at once.
- **Also on the server:** the last 14 nights (and 12 monthly copies) in `/var/lib/hec-standby/backups`, root only:
  a copy outside Supabase even if Cloudflare cannot be reached. `sudo bash setup_standby.sh status` lists them;
  `journalctl -u hec-db-backup` is the log.
- **Where:** Cloudflare R2, private bucket `hec-backups`. `daily/YYYY-MM-DD.tar.gz` (Hanoi date) kept 14 days by a
  lifecycle rule; `monthly/YYYY-MM.tar.gz` (the copy made on the 1st) kept until deleted by hand.
- **What:** `roles.sql`, `schema.sql`, `data.sql` from `supabase db dump`: every table, the sign-in accounts
  (password hashes, so people keep their passwords) and Storage's file list; since 11 Dec 2026 also `cron.sql`, the
  scheduled jobs (pg_dump leaves pg_cron's jobs out; the first restore test found them missing). All read in one
  moment (`pg_export_snapshot` + `pg_dump --snapshot`).
- **The files inside Supabase Storage** (photos, videos, avatars; ~414 MB in 139 files on 11 Dec 2026), since 11 Dec
  2026: edge function `storage-backup` (pg_cron hourly at :41, migration 20261211193000) copies every file not yet
  copied, or changed since, to the same private bucket under `storage/<bucket>/<path>` through the Worker
  (`PUT /v1/storage-backup`, service key only), at most ~45 MB a run, never while a lesson records. Nothing is deleted
  there when a file is deleted in Supabase. `public.ops_storage_backups` lists what was copied. Recordings and Lark
  files live in R2 already.
- **Restore test, every night** (outside review, 11 Dec 2026: "a backup that has never been restored is an unproven
  backup"): right after the dump, `standby/restore_test.py` restores it into a throwaway `supabase/postgres` container
  on the lesson server (no network), clearing pre-existing target default privileges first, loading main's own auth and
  storage definitions, restoring schema and data, reapplying source default privileges, and comparing every table of
  public, auth, storage and cron (row count + a hash of every row), the functions, access rules, triggers, views,
  indexes, constraints, list types, scheduled jobs, the app's roles, and grants, owners and default privileges across
  schemas, functions, tables, views, sequences, columns and types (for `PUBLIC`, `anon`, `authenticated` and
  `service_role`) with main **in the same moment** the dump read. The result is stored on the night's
  `ops_backups.restore` and shown in Fix it under the backup line. If the documented one-transaction restore stops on
  an error, it says so and restores again past the errors to see whether anything would be lost.
- **Seen in the app:** Admin > Fix it, "Database backup" line, from `public.ops_backups` (one row per run).
- **Encrypted Google Drive secondary copy (12 Dec 2026; Admin UI controls added 17 Dec 2026):** every nightly backup can
  also be encrypted with `age` (`age1...` public recipient) and uploaded via `rclone` to Google Drive (`daily/*.tar.gz.age`
  + `monthly/*.tar.gz.age`, keeping 14 daily and 12 monthly encrypted copies). From **Admin > System > Fix it** or
  **Admin > System > Control center** ("Nightly backup"), an admin can:
  - Generate an `age` X25519 keypair in the browser and save Google Drive credentials (Personal OAuth2 or Workspace
    Shared Drive Service Account) into `public.ops_gdrive_backup_config` (`20261221044000_gdrive_backup_admin_ui.sql`).
    Raw secrets are write-only to the browser and readable only by the checked-in lesson server (`gdrive_hook.py` ->
    `/var/lib/hec-monitor/gdrive/config.json`, `0600`).
  - Press **Upload to Drive now** (`sync_gdrive` -> `hec-backup-gdrive.service` -> `db_backup.py --gdrive-sync`), which
    encrypts and uploads the newest local backup (reusing any local copy `<= 26h` old without touching Supabase) and
    updates `ops_backups.gdrive`.
  - Press **Back up on lesson server** (`run_backup` -> `hec-db-backup.service`) or open **Run on GitHub**
    (`.github/workflows/db-backup.yml`) as a fallback when the lesson server is offline.
- **Keys:** the server needs none beyond what it has for R2; Google Drive credentials can be configured in the Admin UI
  (or via `/etc/hec-monitor.env` / GitHub Secrets). The by-hand workflow uses `SUPABASE_DB_URL` and
  `CLOUDFLARE_API_TOKEN` (R2), the same repository secrets the deploys use.

## Restoring (a developer's job; never over the live database without the owner's go-ahead)

1. Download the copy: `npx wrangler r2 object get hec-backups/daily/2026-12-09.tar.gz --file db.tar.gz --remote`
   (or take it from `/var/lib/hec-standby/backups/daily/` on the lesson server), then `tar -xzf db.tar.gz`.
2. Into a NEW `supabase/postgres` instance (or a new project / local `supabase start`), clearing pre-existing target
   default privileges before loading schema definitions and reapplying the source default privileges afterwards (the
   exact sequence `scripts/lesson-monitor/standby/restore_test.py` runs in one transaction):

   ```bash
   # Save restore_test.PRE_RESTORE_CLEAR_DEFAULT_ACL_SQL -> clear_default_acl.sql
   # Save restore_test.POST_RESTORE_DEFAULT_ACL_SQL      -> post_default_acl.sql (when default_acl.sql is not in the archive)
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql \
     --command 'DROP SCHEMA IF EXISTS auth CASCADE' \
     --command 'DROP SCHEMA IF EXISTS storage CASCADE' \
     --file clear_default_acl.sql \
     --file authstorage.sql \
     --file clear_default_acl.sql \
     --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --command 'RESET session_replication_role' \
     --file authstorage_changes.sql \
     --file clear_default_acl.sql \
     --file post_default_acl.sql \
     --command 'SET ROLE postgres' \
     --file cron.sql \
     --command 'RESET ROLE' \
     --dbname "$NEW_DB_URL"
   ```
   *(When restoring into a managed Supabase project that manages its own `auth` and `storage` schemas, omit the two
   `DROP SCHEMA` commands and `--file authstorage.sql`, and keep `clear_default_acl.sql` before `schema.sql`,
   `authstorage_changes.sql` after `data.sql`, and `post_default_acl.sql` afterwards.)*

   Then the stored files: `npx wrangler r2 object get hec-backups/storage/<bucket>/<path> ...` for each, into the new
   instance's Storage (same bucket and path).
3. Check students, bills and sign-in there before pointing anything at it.

## Nightly database restart (8 Dec 2026)
- `.github/workflows/db-restart.yml` restarts the database server when run by hand; the NIGHTLY restart (04:17 Hanoi) is pg_cron job db-nightly-restart calling edge function db-nightly-restart (migration 20261210100000), because GitHub never fires schedules in this repository. Each night writes a row in ops_db_restarts, shown in Fix it. The function needs the secret HEC_MGMT_TOKEN: Actions > Database restart > Run workflow, give-key, because the free Nano server (0.5 GB) slowly fills its swap and froze on 8 Dec at 19:20. The owner chose this over a bigger paid server.
- It skips a night when a lesson is recording or a Lark upload moved in the last 30 minutes, and waits until the project is ACTIVE_HEALTHY and answers SQL again (about 4 minutes).
- Restart now: Actions > Database restart > Run workflow, or Supabase > Settings > General > Restart project. Admin > Fix it shows the server's memory (ops-db-memory).
