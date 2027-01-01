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
  (password hashes, so people keep their passwords) and Storage's file list; `cron.sql` (the scheduled jobs, which
  `pg_dump` skips); `authstorage.sql` and `authstorage_changes.sql` (baseline `auth` and `storage` definitions split
  from the app's policies and triggers); `default_acl.sql` (recorded `pg_default_acl` and platform schema grants); and
  `supabase_migrations.sql` (migration history when present). All read in one moment (`pg_export_snapshot` +
  `pg_dump --snapshot`).
- **Self-hosted database mode (`HEC_BACKUP_SOURCE=own-server`):** setting `HEC_BACKUP_SOURCE=own-server` (in
  `/etc/hec-supabase/backup.env` or `/var/lib/hec-standby/backup-source`) points `standby/db_backup.py`,
  `standby/portable.py` and `standby/restore_test.py` at the self-hosted primary `hec-supa-db` container instead of the
  cloud pooler (`scripts/own-server/hec_supa_backup.py` delegates straight to `standby/db_backup.py`). Every run takes
  one snapshot, builds the full portable archive above, runs `restore_test.py` + `rebuild_drill.py` on nightly runs, and
  exits non-zero on any missing prerequisite, snapshot error, restore mismatch or hand-over error.
- **Hourly encrypted off-server copies (`hec-db-backup-hourly.timer` -> `db_backup.py --hourly`):** every hour at `:13`
  UTC (`Nice=19`, `IOSchedulingClass=idle`), `db_backup.py --hourly` makes a single-snapshot archive, keeps the newest
  **48 hourly copies** locally in `<backups>/hourly/YYYY-MM-DDTHH.tar.gz`, encrypts the archive client-side with `age`
  (`BACKUP_AGE_RECIPIENT`), and uploads `hourly/YYYY-MM-DDTHH.tar.gz.age` off-server to R2 `hec-backups` (pruned past
  **48 hourly copies / 2 days**). Refuses to run unencrypted and exits non-zero if off-server upload fails.
- **The files inside Supabase Storage** (photos, videos, avatars; ~414 MB in 139 files on 11 Dec 2026):
  - Hosted project: edge function `storage-backup` (pg_cron hourly at :41, migration 20261211193000) copies every file
    not yet copied, or changed since, to `hec-backups` under `storage/<bucket>/<path>` through the Worker
    (`PUT /v1/storage-backup`, service key only), never while a lesson records.
  - Self-hosted server: `hec-storage-backup.timer` (hourly at `:41` UTC) runs `standby/storage_backup.py`, copying new
    or updated `storage.objects` files to `hec-backups/storage/<bucket>/<path>` and updating `public.ops_storage_backups`
    and `public.ops_storage_backup_runs` for Admin > Fix it. Run `python3 standby/storage_backup.py --status` (add
    `--require-zero` to fail when `without_copy > 0`) to count total files, copied files and files without an R2 copy.
  - Nothing is deleted in `hec-backups/storage/` when a file is deleted in Storage. Recordings and Lark files live in R2
    already.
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
- **Seen in the app:** Admin > Fix it, "Database backup" line, from `public.ops_backups` (one row per run); the age of
  the newest hourly copy on Admin > Control center, read from the bucket itself (`GET /v1/backup/newest`).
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
   # Use default_acl.sql from the archive when present; otherwise save restore_test.POST_RESTORE_DEFAULT_ACL_SQL -> default_acl.sql
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql \
     --command 'DROP SCHEMA IF EXISTS auth CASCADE' \
     --command 'DROP SCHEMA IF EXISTS storage CASCADE' \
     --file clear_default_acl.sql \
     --file authstorage.sql \
     --command 'DROP SCHEMA IF EXISTS supabase_migrations CASCADE' \
     --file clear_default_acl.sql \
     --file supabase_migrations.sql \
     --file clear_default_acl.sql \
     --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql \
     --command 'RESET session_replication_role' \
     --file authstorage_changes.sql \
     --file clear_default_acl.sql \
     --file default_acl.sql \
     --command 'SET ROLE postgres' \
     --file cron.sql \
     --command 'RESET ROLE' \
     --dbname "$NEW_DB_URL"
   ```
   *(For older archives made before `supabase_migrations.sql` was packed, omit the `supabase_migrations` lines. When
   restoring into a managed Supabase project that manages its own `auth`, `storage` and `supabase_migrations` schemas,
   omit the `DROP SCHEMA`, `authstorage.sql` and `supabase_migrations.sql` lines, and keep `clear_default_acl.sql`
   before `schema.sql`, `authstorage_changes.sql` after `data.sql`, and `default_acl.sql` afterwards.)*

   Then the stored files: `npx wrangler r2 object get hec-backups/storage/<bucket>/<path> ...` (or
   `hydrate_storage_from_r2.py` on the self-hosted server) into the new instance's Storage (same bucket and path).
3. Check students, bills and sign-in there before pointing anything at it.

## R2 10 GB free-tier budget (`r2_offsite.r2_budget_summary`)

Cloudflare R2's free plan covers **10.00 GB-months** ($10^{10}$ bytes) across the entire Cloudflare account (`hec-backups` + `hec-files`), 1,000,000 Class A operations/month, and 10,000,000 Class B operations/month. Scheduler history (`cron.job_run_details`) is excluded from `data.sql`, keeping each compressed database archive (`tar.gz` and `tar.gz.age`) around **22 MB** today (~45 MB if the database doubles).

| Bucket & prefix | Retention rule | Unit size (now / 2x) | Steady now | Lifecycle peak now | Peak at 2x DB & files |
| --- | --- | --- | ---: | ---: | ---: |
| `hec-backups/hourly/*.tar.gz.age` | **48 hourly copies** (pruned at 48 via S3 or 2-day R2 lifecycle rule, up to +24h evaluation lag = 72 max) | 22 MB / 45 MB | 1.056 GB | 1.584 GB | 2.160 GB (S3 prune at 48) |
| `hec-backups/daily/*.tar.gz` | **14 daily copies** (14-day R2 lifecycle rule) | 22 MB / 45 MB | 0.308 GB | 0.308 GB | 0.630 GB |
| `hec-backups/monthly/*.tar.gz` | **12 monthly copies** (pruned past 12 months) | 22 MB / 45 MB | 0.264 GB | 0.264 GB | 0.540 GB |
| `hec-backups/storage/<bucket>/<path>` | Uploaded Storage files (append-only) | ~200 files | 0.450 GB | 0.450 GB | 1.000 GB |
| **`hec-backups` subtotal** | | | **2.078 GB** | **2.606 GB** | **4.330 GB** |
| **`hec-files` live bucket** | Active homework, student work, course media, highlights, short-lived recorder/Lark audio | bounded by 15-min Lark cut & recorder retention | **3.500 GB** | **3.500 GB** | **4.500 GB** |
| **Account-wide R2 total** | **Must stay `< 10.000 GB`** | | **5.578 GB** | **6.106 GB** | **8.830 GB** |
| **Free-tier headroom remaining** | `10.000 GB - total` | | **4.422 GB** | **3.894 GB** | **1.170 GB** |

Monthly R2 Class A operations for backups: `24/day * 31 = 744` hourly uploads (+ manifests/deletes) + `31` daily + `1` monthly + new Storage file copies ≈ **< 2,500 Class A ops/month** (**< 0.25%** of the 1,000,000/month free allowance).

---

## If the server dies: rebuild in order (one-page guide)

Follow these steps **in exact order** on a replacement Ubuntu 24.04 ARM64 server. Keep outbound notifications and scheduled jobs **OFF** until Step 8 passes.

1. **Protect free-tier limits & freeze outbound messaging (~2 min)**
   - Confirm the failed VM is terminated before provisioning its replacement so total compute never exceeds the single-instance free allowance. Open **only SSH (port 22)** on the security list; never expose Postgres, PostgREST, GoTrue, or Studio publicly.
   - Keep the public switch / tunnel pointed away from the new host and keep `HEC_DISABLE_OUTBOUND=1` and `HEC_ENABLE_CRON=0` until verification passes.

2. **Install packages, check out `main`, and render secrets from the vault (~5 min)**
   - Install `docker.io`, `age`, `rclone`, `python3-venv`, `git`, and `cloudflared`; enable `docker`.
   - Clone the repository at `main` into `/opt/hec-monitor/code`.
   - Place the read-only Bitwarden machine token (`hec-server`) in its root-only `0600` file and run the vault sync service to populate `/etc/hec-supabase/` (`0700`, files `0600`), including the database passwords, JWT secret, `HEC_FILES_SERVER_KEY`, and `BACKUP_AGE_RECIPIENT`. Keep the `age` decryption key in a temporary `0600` root file for Step 3 only, then `shred -u` / delete it.

3. **Download and decrypt the newest off-server database archive (~1 min)**
   - List `hec-backups/hourly/` in Cloudflare R2 and download the newest `hourly/YYYY-MM-DDTHH.tar.gz.age` (at most 1 hour old; if R2 is unreachable, fetch the newest `daily/YYYY-MM-DD.tar.gz.age` from Google Drive).
   - Verify ciphertext SHA-256 against its manifest (when present), decrypt with `age -d -i /root/recovery-age.key -o db.tar.gz <file>.tar.gz.age`, unpack into a `0700` work directory, and delete `/root/recovery-age.key`.

4. **Start `hec-supa-db` with `pg_cron` quieted and restore in one transaction (~3 min)**
   - Start `hec-supa-db` (`supabase/postgres:17.6.1.054`) bound to `127.0.0.1` only (`--network hec-supa-net`), immediately run `ALTER SYSTEM SET cron.launch_active_jobs = off; SELECT pg_reload_conf();` so no imported job can fire early.
   - Run the single-transaction restore from `## Restoring` above (`roles.sql` -> drop `auth`, `storage`, `supabase_migrations` -> `clear_default_acl.sql` -> `authstorage.sql` -> `supabase_migrations.sql` -> `clear_default_acl.sql` -> `schema.sql` -> `SET session_replication_role = replica` + `data.sql` + `RESET` -> `authstorage_changes.sql` -> `clear_default_acl.sql` + `default_acl.sql` -> `cron.sql` as `postgres`).
   - Immediately run `UPDATE cron.job SET active = false;`, replace any legacy project URL in `cron.job.command` with the internal gateway URL, apply any `supabase/migrations/*.sql` newer than `public.ops_migration_ledger`, and advance owned sequences to `max(col)`.

5. **Verify rights, row counts, and roles before starting web services (~2 min)**
   - Run `restore_test.py`'s `FINGERPRINT_SQL` on `hec-supa-db` and confirm: row counts, functions, policies, triggers, `default_acl` and `grants` match expectations; `anon` cannot execute restricted `SECURITY DEFINER` functions; and `SELECT count(*) FROM cron.job WHERE active` is `0`.

6. **Hydrate uploaded Storage files from R2 and verify `without_copy = 0` (~3 min)**
   - Run `hydrate_storage_from_r2.py` to pull every `storage.objects` file from `hec-backups/storage/<bucket>/<path>` into `/var/lib/hec-supabase/storage/stub/stub`.
   - Run `python3 scripts/lesson-monitor/standby/storage_backup.py --status --require-zero` and confirm `without_copy` is `0`.

7. **Start local application containers on `127.0.0.1:8000` and run smoke checks (~4 min)**
   - Start GoTrue, PostgREST, Realtime, Storage API, Edge Functions Runtime (with `HEC_DISABLE_OUTBOUND=1` and least-privilege env), and the Nginx gateway bound to `127.0.0.1:8000`.
   - Verify `/healthz`, auth sign-in, RLS visibility for `anon` / `student` / `family` / `teacher` / `admin`, private function JWT rejection, and a sample bill total.

8. **Reconnect tunnel, enable backups, then re-enable non-messaging jobs one by one (~5 min; ~25 min total)**
   - Start the tunnel (`scripts/own-server/tunnel.sh`; it points at port 8001, which needs the gate key, never at 8000) and verify external health through the Pages proxy.
   - Write `HEC_BACKUP_SOURCE=own-server` in `/etc/hec-supabase/backup.env`, run `setup_standby.sh install` (enabling `hec-db-backup.timer`, `hec-db-backup-hourly.timer`, and `hec-storage-backup.timer`), and trigger one immediate `db_backup.py --hourly` test to confirm off-server R2 backup works on the rebuilt host.
   - Point the lesson monitor at `http://127.0.0.1:8000`.
   - Re-enable `cron.launch_active_jobs = on`, turn on **non-messaging** `pg_cron` jobs one at a time while watching logs, and inspect/cancel any stale queued notifications before asking the owner to approve turning `HEC_DISABLE_OUTBOUND` off and enabling messaging jobs.

## Nightly database restart (8 Dec 2026)
- `.github/workflows/db-restart.yml` restarts the database server when run by hand; the NIGHTLY restart (04:17 Hanoi) is pg_cron job db-nightly-restart calling edge function db-nightly-restart (migration 20261210100000), because GitHub never fires schedules in this repository. Each night writes a row in ops_db_restarts, shown in Fix it. The function needs the secret HEC_MGMT_TOKEN: Actions > Database restart > Run workflow, give-key, because the free Nano server (0.5 GB) slowly fills its swap and froze on 8 Dec at 19:20. The owner chose this over a bigger paid server.
- It skips a night when a lesson is recording or a Lark upload moved in the last 30 minutes, and waits until the project is ACTIVE_HEALTHY and answers SQL again (about 4 minutes).
- Restart now: Actions > Database restart > Run workflow, or Supabase > Settings > General > Restart project. Admin > Fix it shows the server's memory (ops-db-memory).
