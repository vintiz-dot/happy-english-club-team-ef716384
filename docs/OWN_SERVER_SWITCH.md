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

Remove the two settings, deploy the site again, put the workers' address back, `own_server_switch.py jobs off`, `tunnel.sh stop`.
It only helps while the old project answers, and what was written on our own server since the switch stays there: make a
copy of it first (`db_backup.py --hourly`).

## The rehearsal

1. The same two settings in Cloudflare Pages, preview only. They count for previews made after that.
2. On the server: `rehearsal_setup.py https://<preview>/sb` writes the settings of a made-up class (it holds passwords:
   never in a log or a commit).
3. `tunnel.sh start`, `node scripts/own-server/rehearsal-walk.mjs --config <file>`, `tunnel.sh stop`.

## Updates after the switch (1 Jan 2027, 19:07 Hanoi)

`deploy.yml` no longer sends database updates or edge functions to the hosted project; a change that has them turns its
"Database updates" job red. Put main's code in `/opt/hec-supabase/code`, apply the new files of `supabase/migrations` as
`postgres` (`scripts/ci/apply-migrations.mjs`), and restart the functions. `scripts/own-server/deploy.own-server.yml` is the
draft that will do this by itself.
