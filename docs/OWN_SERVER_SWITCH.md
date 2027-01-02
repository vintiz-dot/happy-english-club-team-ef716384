# The switch to our own server, and the way back

The app reaches its back end through `/sb` and `/cal` on the school's site. Two Cloudflare Pages settings decide which one:
`SUPABASE_UPSTREAM_URL` and `SUPABASE_UPSTREAM_GATE`. Without them the app uses the hosted Supabase project.

## Before (the owner has said yes, and no lesson is on)

1. A fresh copy of the old database: `db_backup.py` with the old project as its source.
2. `setup_hec_supabase.py --archive <that copy> --rebuild-db`; it must end with ALL SERVICES RUNNING. This also removes the
   rehearsal's made-up people.
3. `hydrate_storage_from_r2.py`: 0 failed.
4. `rights.sql` on both: every line the same. Number of rows in every table: the same, or explained.
5. The rehearsal (below) passed on this code.

## The switch

1. The old project's scheduled jobs off (only `active = false`), so that nothing runs twice when it opens again.
2. `tunnel.sh start`.
3. The two settings in Cloudflare Pages, production; then deploy the site again.
4. The file and document workers: `SUPABASE_URL = https://user.hanoienglish.com/sb`.
5. `HEC_BACKUP_SOURCE=own-server` in `backup.env`, then `setup_standby.sh install`; one `db_backup.py --hourly` must arrive in R2.
6. The lesson monitor points at `http://127.0.0.1:8000` and signs in.
7. `own_server_switch.py jobs on`. Messages to families stay off until the owner says yes to them: first look at what waited.

## The way back

Remove the two settings, deploy the site again, put the workers' address back, set repository variable
`HEC_DEPLOY_TARGET=supabase` in GitHub if automatic deploys should target the old project again,
`own_server_switch.py jobs off`, `tunnel.sh stop`. It only helps while the old project answers, and what was written on
our own server since the switch stays there: make a copy of it first (`db_backup.py --hourly`).

## The rehearsal

1. The same two settings in Cloudflare Pages, preview only. They count for previews made after that.
2. On the server: `rehearsal_setup.py https://<preview>/sb` writes the settings of a made-up class (it holds passwords:
   never in a log or a commit).
3. `tunnel.sh start`, `node scripts/own-server/rehearsal-walk.mjs --config <file>`, `tunnel.sh stop`.

## Updates after the switch (1 Jan 2027)

`deploy.yml` defaults to `own-server` (`scripts/ci/deploy-target.mjs`) and never sends database updates or edge
functions to the old hosted project unless `HEC_DEPLOY_TARGET` is explicitly set to `supabase`.

- **Before automatic server deploys are installed**: merges that only change the website stay green; merges touching
  `supabase/migrations`, `supabase/functions`, `supabase/config.toml`, or `scripts/own-server` turn the "Database
  updates" job red ("Not on the server yet") so they are applied on the server by hand.
- **Installing automatic server deploys (once on the server)**:
  1. Run `sudo bash /opt/hec-supabase/code/scripts/own-server/install_deploy_gate.sh --pubkey-file <deploy_key.pub>`.
     It installs `/usr/local/sbin/hec-deploy-gate` and `/etc/sudoers.d/hec-deploy`, locks `~hec-deploy/.ssh/authorized_keys`
     to `/usr/local/sbin/hec-deploy-gate` (no port forwarding, no PTY), and moves `/opt/hec-supabase/code` once into
     `/opt/hec-supabase/releases/<commit>` with `/opt/hec-supabase/code` linked to it and `/opt/hec-supabase/live-commit`
     recorded (`/opt/hec-supabase/nginx.conf` and `/opt/hec-supabase/bin` stay outside `releases/`).
  2. Add `OWN_SERVER_SSH_HOST`, `OWN_SERVER_SSH_KEY`, and `OWN_SERVER_SSH_KNOWN_HOSTS` (plus Cloudflare Access SSH
     settings when used) to Bitwarden project `hec-deploy` (`BWS_ACCESS_TOKEN` in GitHub secrets) or GitHub repository
     secrets (`docs/DEPLOYS.md`).
- **How each automatic deploy runs**: GitHub sends only `deploy <40-hex commit>` (or `record-migration <file>`), with
  nothing read from stdin. Under one lock, `hec-deploy-gate` fetches `main` from this repository, extracts
  `/opt/hec-supabase/releases/<commit>`, waits up to 5 hours if a lesson is being recorded, runs `db_backup.py --hourly`
  from `/opt/hec-monitor/code` before database updates, applies new migrations one at a time as non-superuser `postgres`,
  rebuilds and restarts `/opt/hec-supabase/functions` via `install_functions` and `start_functions` from the release's
  `setup_hec_supabase.py`, validates and reloads `/opt/hec-supabase/nginx.conf` if changed (rolling back functions and
  `nginx.conf` if checks fail), updates `/opt/hec-supabase/code` and `/opt/hec-supabase/live-commit`, and keeps the last
  3 releases.

## No mail service yet (2 Jan 2027)
Our server sends no mail and self sign-up is off. The sign-in page says so: "Forgot password?" points to a school code and `/claim`, and an admin sets a teacher's password in Data > Sign-in accounts > More > "Set a new password" (`manage-admin-users`, `setTeacherPassword`: teachers only, never an administrator). When a mail service is connected, build the website with `VITE_AUTH_MAIL=on` and the reset mail is back. Test: suite "sign in help".

## Shared address at school: sign-in (2 Jan 2027)
All devices on the school Wi-Fi reach `/auth/v1/token` from one shared internet address (`X-Forwarded-For`, set in
`scripts/own-server/setup_hec_supabase.py` through `GOTRUE_RATE_LIMIT_HEADER`). GoTrue's setting for `/auth/v1/token`
is `GOTRUE_RATE_LIMIT_TOKEN_REFRESH`, left unchanged at its default of **150 requests in 5 minutes for each address**
(shared between password sign-ins and automatic session token renewals).

When 150 requests from that address are reached within 5 minutes:
- `/auth/v1/token` answers **HTTP 429** until earlier requests age out of the 5-minute window.
- A person signing in on `/auth` is not signed in yet and sees `"Too many tries in a short time. Wait a few minutes, then try again."` (with the Vietnamese line beneath).
- A family finishing `/claim` keeps the new password just saved and lands on `/auth` with their login filled in, ready to sign in after waiting.
- Tabs already signed in keep working until their 1-hour access token expires and retry token renewal with backoff once the 5-minute window moves on.
