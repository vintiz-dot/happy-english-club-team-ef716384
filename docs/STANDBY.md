# Backup database (live copy on the lesson server)

Owner, 8 Dec 2026, after three lesson-time freezes of the free Nano database: "i want a backup db incase this one
fails again". Chosen on cards: **live copy + switch button**, and while the backup is in use, **classroom only**
(sign in, schedule, attendance, points, recording; bills, AI and file uploads wait for the main database).

## Step 1: the live copy (this change)

- Where: the Oracle lesson server, in a Docker container `hec-standby-db` (`supabase/postgres`, the build Supabase
  runs), listening on 127.0.0.1:54322 only. Data in `/var/lib/hec-standby`.
- How it stays up to date: the free plan's direct database address is IPv6 only and the server has no IPv6, so normal
  replication cannot reach it. `scripts/lesson-monitor/standby/standby_sync.py` (service `hec-standby-sync`) signs in
  through the IPv4 pooler as `hec_standby`, reads changes from the logical slot `hec_standby` (wal2json) every 10 s
  and writes them into the copy (upsert / delete by key, triggers off). This is NOT Postgres streaming replication
  (that needs the IPv6 direct address): it is SQL over the session pooler, polling a logical slot, every 20 s since
  11 Dec 2026 (10 s before).
- A new table or column (a migration): since 11 Dec 2026 only THAT table is read again (`refresh_table`: its
  definition if new, missing columns added, its rows copied with COPY). Before, a whole copy was taken after every
  migration, and on 9 Dec that sent 463 MB out of the free plan's 5 GB a month (usage page, "Shared Pooler Egress").
  A whole copy (pg_dump of public, auth, storage) is still made once a week at night (02:00-05:00 Hanoi), after more
  than 8 table refreshes in a row, or when a refresh fails; never while a lesson records. While main does not answer
  it backs off (15 s, 30 s ... 5 min).
- What it is for: a second live copy of the data on another machine. It is NOT a backup: a mistaken delete is copied
  within seconds. The nightly backup (`docs/BACKUPS.md`) and its restore test are the backup.
- `hec_standby` (migration `20261209120000_standby_copy.sql`) can only read (`pg_read_all_data`) and use slots. Its
  password is made on the server; only the SCRAM verifier reaches the database, sent by the lesson monitor
  (`standby_hook.py` -> `ops_standby_set_secret`, which only the monitor's account may call).
- Safety for the main database: `max_slot_wal_keep_size` is 512 MB there, and `ops_standby_guard` (pg_cron, every
  5 minutes) drops the slot if it holds more than 200 MB or was not read for 6 hours. The server then starts again
  with a fresh copy by itself.
- Installed by `setup_oracle_vm.sh install` (so by Admin > Fix it, "Update the server"), which calls
  `standby/setup_standby.sh install`; a failure there never fails the update.
- Seen in Admin > Fix it, "Backup database" line (`public.ops_standby`, `StandbyCheck.tsx`).

## Step 2 (next): the switch

- On the server: sign-in (GoTrue) and the data API (PostgREST) in front of the copy, reached through a Cloudflare
  Tunnel (the server lets in nothing but SSH).
- The app asks the file service Worker which database to use. The Worker checks the main one every 30 s and moves
  every open screen to the backup after about 2 minutes of silence; a PIN page on the Worker ("Use backup now" /
  "Go back to main") works even when the app does not load.
- Going back copies what was written on the backup during the outage (classroom tables only) into the main database.
