# Automatic deploys (8 Dec 2026; own-server switch 1 Jan 2027)

When the website checks (`website.yml`) pass on a push to `main`, `.github/workflows/deploy.yml` puts that commit live:

- **File service** (the Cloudflare Worker `hec-files`, `hec-files/worker`): deployed when the running Worker's code
  fingerprint differs from `main`'s. A change that did not touch the Worker deploys nothing.

- **Back end (database updates, edge functions, and gateway configuration)**:
  One repository variable, `HEC_DEPLOY_TARGET` (`scripts/ci/deploy-target.mjs`), chooses where updates go:
  - **Unset or `own-server` (default since 1 Jan 2027)**: sends only the 40-character commit SHA over pinned-host-key
    SSH (`scripts/ci/deploy-own-server.mjs`, `scripts/ci/own-server-gate.mjs`) to `/usr/local/sbin/hec-deploy-gate` on
    the school's own server (`deploy <commit>`, zero stdin). Under a single lock on the server, the gate:
    1. fetches `main` from this repository into `/opt/hec-supabase/repo.git`, checks that `<commit>` is on `origin/main`
       and not older than `/opt/hec-supabase/live-commit`, and extracts `/opt/hec-supabase/releases/<commit>`;
    2. waits up to 5 hours while any lesson recording or Lark upload is active (stopping with
       `a lesson is on, run again later` if still busy after 5 hours, leaving nothing changed);
    3. when there are database updates to apply, runs the hourly backup (`db_backup.py --hourly`) first and stops if the
       backup fails;
    4. checks again that no lesson has started, verifies the database connection runs as non-superuser `postgres`, and
       applies every file of `supabase/migrations` not in `public.ops_migration_ledger`, one at a time, each in one
       transaction with a 15-second lock timeout and its ledger row;
    5. when functions, `_lib`, `supabase/config.toml`, `edge_main_index.ts` or `setup_hec_supabase.py` changed since the
       live commit, builds `/opt/hec-supabase/functions` and recreates `hec-supa-functions` through that release's own
       `setup_hec_supabase.py` (`install_functions` and `start_functions`), then verifies start;
    6. when `scripts/own-server/nginx.conf` changed, checks it with `nginx -t`, updates `/opt/hec-supabase/nginx.conf`,
       recreates `hec-supa-gateway`, and checks `/healthz` and the tunnel door on `:8001`;
    7. moves `/opt/hec-supabase/code` and `/opt/hec-supabase/live-commit` to the new release and keeps the last 3
       releases in `/opt/hec-supabase/releases/`.

    If step 5 or step 6 fails, the previous `/opt/hec-supabase/functions` and `/opt/hec-supabase/nginx.conf` are put
    back, started, and checked; database updates already applied in step 4 stay in, `/opt/hec-supabase/live-commit`
    stays on the previous release, and the error text lists which database updates are in. The gate, its sudoers rule,
    and its installer never update themselves (if they differ in a commit, `deploy` warns and continues).

    Until the own-server SSH credentials are added, website-only merges finish green, while merges touching
    `supabase/migrations`, `supabase/functions`, `supabase/config.toml`, or `scripts/own-server` turn red with
    "Not on the server yet" so they are put on the server by hand (`docs/OWN_SERVER_SWITCH.md`).

  - **`supabase` (explicit rollback target only)**: applies database updates with `scripts/ci/apply-migrations.mjs`
    (`SUPABASE_DB_URL`) and deploys changed functions one at a time with `scripts/ci/deploy-functions.sh`
    (`SUPABASE_ACCESS_TOKEN`).

It does not update the lesson monitor or the classroom laptop's app (the laptop app updates itself; the lesson
monitor's update command is on Admin > Fix it).

Do not paste database updates by hand once automatic updates are active: the deploy would try to apply them again and
stop with "already exists". A file that must go in at a chosen time starts with `-- deploy: by hand` in its first 10
lines; the deploy leaves it and warns each time until it is recorded (below).

Admin > Fix it > "Is everything on main's code?" shows the newest deploy. When one fails, that line says why and links
to the place to fix it.

## The three keys it needs (once)

All repository secrets go in GitHub: **Settings**, **Secrets and variables**, **Actions**, **New repository secret**
(or in Bitwarden Secrets Manager project `hec-deploy`, read via `BWS_ACCESS_TOKEN`).

0. `CLOUDFLARE_WORKERS_TOKEN`, for the file service.
   - On dash.cloudflare.com: **My Profile**, **API Tokens**, **Create Token**, template **Edit Cloudflare Workers**,
     choose the school's account, **Continue to summary**, **Create Token**.
   - The existing `CLOUDFLARE_API_TOKEN` is used if `CLOUDFLARE_WORKERS_TOKEN` is absent and has Workers Scripts: Edit.

1. Own-server deploy credentials (default `own-server` target), after running
   `sudo bash scripts/own-server/install_deploy_gate.sh --pubkey-file <deploy_key.pub>` once on the server:
   - `BWS_ACCESS_TOKEN` in GitHub secrets (machine token reading Bitwarden project `hec-deploy`), or direct GitHub
     secrets:
     - `OWN_SERVER_SSH_HOST` (and optional `OWN_SERVER_SSH_USER`, default `hec-deploy`)
     - `OWN_SERVER_SSH_KEY` (private key restricted in `~hec-deploy/.ssh/authorized_keys` to `/usr/local/sbin/hec-deploy-gate`)
     - `OWN_SERVER_SSH_KNOWN_HOSTS` (pinned host public key line for `StrictHostKeyChecking=yes`)
   - When SSH goes through Cloudflare Access: `OWN_SERVER_CF_ACCESS_HOST`, `CF_ACCESS_CLIENT_ID`, and
     `CF_ACCESS_CLIENT_SECRET`.

2. Legacy rollback keys (used only if repository variable `HEC_DEPLOY_TARGET` is explicitly set to `supabase`):
   - `SUPABASE_DB_URL`: Session pooler connection URI from the hosted Supabase project.
   - `SUPABASE_ACCESS_TOKEN`: personal access token from supabase.com (**Account preferences**, **Access Tokens**).

## Deploying now, or recording a file pasted by hand

Actions, **deploy**, **Run workflow**, branch `main`. It deploys `main`'s newest commit. To record database update files
that were pasted by hand so they are not applied again, type their file names in `already_in` (separated by spaces): on
`own-server`, `hec-deploy-gate record-migration <file>` checks that the file exists in the live release or `origin/main`
and records its SHA-256 as `'by hand'` without running it. The `functions` box applies only when `HEC_DEPLOY_TARGET` is
set to `supabase` (on `own-server`, `deploy` always compares `main` with the server's live commit and logs a warning if
names were typed in `functions`). Full diagnostic logs on the server are appended to `/var/log/hec-supabase/deploy.log`
(`0600`, root only).

## When it goes red

- "Not on the server yet": automatic own-server SSH credentials are not configured yet and the commit changed database
  updates, edge functions, or server files. Update the server by hand (`docs/OWN_SERVER_SWITCH.md`).
- "No Cloudflare token": add `CLOUDFLARE_WORKERS_TOKEN`, then press **Re-run failed jobs**.
- "Database busy with lesson recording" (`a lesson is on, run again later`): lessons or Lark uploads ran continuously
  past the 5-hour wait limit; nothing was changed. Re-run when lessons finish.
- "Database update failed": either the pre-migration hourly backup failed (nothing applied) or a migration rolled back
  its transaction. Any earlier migrations applied in the same run are named in the message and stay recorded in
  `public.ops_migration_ledger`. Fix the failing migration on `main` (it rolled back cleanly, so it may be changed) and
  merge.
- "Edge function put back": a changed function or `nginx.conf` failed its start check, so the previous functions and
  gateway configuration were put back and verified. `main` needs a fix.
- "Not deployed: ... is no longer main's newest": not an error. A newer merge came in, and its own run deploys.
