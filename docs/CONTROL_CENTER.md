# Admin > Control center

Owner, 9 Dec 2026: "build an intuitive interface that shows me and lets me control superbase and oracle vm from the
admin page. use apple design skills for this. i want a real control center".

**Since 1 Jan 2027 the app runs on our own server.** One setting says so: `APP_HOST` in
`supabase/functions/_lib/app-host.ts`, read by the page and by the functions. While it is `own-server`:

- the database card is `OwnDatabasePanel.tsx` (words in `src/lib/ops/ownServer.ts`): the database's own figures
  (`ops_db_vitals`), the newest hourly copy as the file store holds it (`GET /v1/backup/newest` of `hec-files`, admins
  only; amber past 2 hours, red past 26, "No backup seen" when there is none), the nightly copy and its restore test
  (`ops_backups`). It has no button and no link;
- `ops-control` `restart`, `db-nightly-restart` and `rebuild-kit` answer 409 "not on this server" and call nobody;
- the old server's memory levels, the copy that followed it, its restart history, the Google guard, the by-hand copy on
  GitHub and the SQL editor are not shown or offered, here or in Fix it: all of them are about the project we left;
- restarting the lesson server's machine also takes the app offline, and its confirmation says so.

`scripts/pgtest/own-server-control.test.mjs` counts the calls, in both settings. The rest of this page describes the
hosted setting (`hosted`), which still works and is the way back.

One page (Admin > System > Control center, `/admin?tab=control-center`) for the two machines the app runs on:

| Card | Machine | What it shows | Its buttons |
| --- | --- | --- | --- |
| Main database | Supabase, free plan ("Nano", 0.5 GB memory) | running / not answering / restarting / paused; memory (and the disk it borrows when short), size against the free 500 MB, connections; how fast it answers (a line of the last 24 answers); Supabase's six services; how long since its last restart; lessons using it now; the nightly backup | Restart the database; Open Supabase |
| Lesson server | Oracle Cloud VM (4 cores, 24 GB) | running / working on a lesson / not reporting / stopped; processor, memory, disk; how long it has run; its last check-in; its version; the backup copy of the database | Update the server; Restart the lesson monitor; Restart the backup copy; Make a fresh backup copy; Restart the whole server; Open Oracle Cloud |

The line at the top says whether anything needs the owner ("Everything is running", "One thing needs you"), and when
the database needs a restart its button is right there. Every press is logged in `ops_fix_log` and listed under
"Recent presses". Fix it stays the page for single lessons' problems; it no longer lists the control center's presses.

## Where things are

- Words, gauges and every state's sentence: `src/lib/ops/controlCenter.ts` (pure; `scripts/controlCenter.test.ts`).
- Reads and calls: `src/components/admin/control/data.ts`. Cards: `DatabasePanel.tsx`, `ServerPanel.tsx`, `parts.tsx`,
  `SetupSheet.tsx`. Page: `src/components/admin/tabs/ControlCenterTab.tsx`.
- Database: `supabase/migrations/20261210010000_ops_control_center.sql` (`ops_db_vitals`, `ops__control_busy`,
  `ops_server_commands` and `ops_server_command_request / _take / _done`; `scripts/pgtest/ops-control-center.test.mjs`).
- Supabase itself: the edge function `supabase/functions/ops-control` (`status`, `restart`), its pure parts in
  `supabase/functions/_lib/ops-control.ts` (`scripts/opsControl.test.ts`). `verify_jwt = true` must stay.
- Lesson server: `scripts/lesson-monitor/control.py` (takes a press between lessons), `checkin.py` (`detail.vm` figures,
  `detail.control`), `nightly.py` (looks for a press every minute while idle), and the root helper
  `server/control.sh` with `hec-monitor-control.path/.service`, installed by `setup_oracle_vm.sh install`
  (`tests/test_control.py`).

## How often it reads

- The database's own figures (`ops_db_vitals`): every 20 s, every 10 s while it does not answer. Each read gives up
  after 8 s, and a read that does not answer (or a Supabase 5xx / Cloudflare 522) turns the card to "Not answering".
- Supabase's view (`ops-control` status: project state, services, the server's memory): every minute, every 15 s
  while the database is silent or restarting. React Query stops both while the tab is in the background.
- The lesson server's check-in: every 30 s (it checks in every few minutes, its figures every 2 minutes).

## Safety

- Restart the database asks first (the whole app is offline for about 4 minutes). While a lesson is recording or a
  Lark upload is moving, `ops-control` refuses and the page asks a second time ("Restart anyway"). It is refused while
  Supabase is already restarting it, while the project is paused (that needs Restore, not restart) and within
  10 minutes of the last restart from the page. A frozen database that cannot say what is recording is restarted:
  that is what the button is for (the nightly restart does the same).
- The lesson server's buttons go through the database (`ops_server_commands`). The server takes a press only between
  lessons, one at a time; a press it has not taken in 30 minutes expires. `ops_server_command_request` refuses while
  the server is working, updating, not reporting, stopped, or does not have the helper yet (`detail.control`). Only
  Restart the whole server and Make a fresh backup copy ask first; the others cannot interrupt a lesson.
- The root helper (`control.sh`) runs only four fixed commands, reads one line, removes the request at once (no loops),
  refuses symlinks and anything that is not `<uuid> <command>`, and writes its answer for the monitor to report.
- No key ever reaches the browser. `ops-control` holds the Supabase key; the page gets answers.

## The two settings (set once by the owner, in Supabase)

The restart button and Supabase's own view need two Edge Function secrets. Until they are there the card still shows
the database's own figures and links to Supabase's Restart button. The page's "Set up" sheet walks through it:

1. Supabase > Account > Access tokens > Generate new token, named `HEC control center`, scoped to this project only
   with Project settings: Read and write (enough for get project, services health and restart). Copy it.
2. Supabase > Edge Functions > Secrets: `HEC_SUPABASE_MGMT_TOKEN` = that token; `HEC_CONTROL_ADMINS` = the admins'
   user ids, comma-separated (the sheet shows them with a copy button; ids are not secret). Save.
3. Check again on the page: both lines turn green. Secrets take effect without a redeploy.

A token made only for this can be revoked on its own. (Copying the CI token into the function from a workflow was
considered and not done: the owner sets this key themselves.)

## While the database is frozen

That is when the restart matters (8 Dec 2026). `ops-control` normally checks the caller's admin role in the database;
when the database or sign-in does not answer within 6 s it lets in a valid session whose user id is in
`HEC_CONTROL_ADMINS` (the token's signature and expiry were already checked by Supabase, `verify_jwt = true`).
Limits: the session token lasts about an hour and cannot be renewed while sign-in is down; and opening the app fresh
during a freeze depends on the app remembering the admin's role on this device (`useAuth`; the offline-classroom work
adds that). A page already open keeps working. Supabase's own Restart button is always linked as the fallback.

While the database is silent the lesson server card says "Waiting for the main database" instead of "not reporting"
(the server checks in through the database), and its buttons wait.

## Not built (yet)

- Rebooting the Oracle VM from outside (when it does not answer at all) needs an Oracle Cloud API key; the card links
  to the Oracle console for that.
- Stopping a single slow database request: little to gain, easy to get wrong.

## The database server's memory: what is usual (10 Dec 2026)
- Measured on Supabase's own charts for 9-10 Dec (Observability > Database), after the owner restarted for a warning that was not one, and saw the same warning afterwards: the free Nano server (406 MB) always borrows disk. The restart took it from about 400 MB to 285 MB; 20 minutes later it was back at about 370 MB. The whole day before it sat between 320 and 440 MB, with one-minute peaks near 500 MB, the disk idle (2 to 4 operations a second) through every lesson. Its programs are promised about 1.1 to 1.3 GB at all times, which is why Supabase's "Memory commitment" chart always says SEVERE. So a restart does not lower the figure for longer than a few minutes. On 8 Dec it froze near 900 MB of the 1,024 MB there is.
- So the levels are `SWAP_WATCH_MB` 600 and `SWAP_ACT_MB` 800 (`src/lib/ops/dbMemoryCheck.ts`; the control center uses the same two). Below 600 the Fix it line says "usual level". Do not lower them without new measurements: at 150 / 400 the line asked for a restart every day.
- The Fix it line reads every minute while the page is open and says when it read (`readWords`). It used to read once, when the page opened: on 10 Dec it showed a reading taken 30 seconds before the restart until the owner reloaded the page.
- `public.ops_db_memory_samples` (20261210140000) keeps a reading every half hour for 30 days (timer `ops-db-memory-sample` -> edge function `ops-db-memory` with the schedule runner token). Supabase keeps one day of charts on the free plan, so this table is the only record of how memory fills over days; the Fix it line says the last 7 days' band from it (`src/lib/ops/dbMemoryHistory.ts`). Each reading also leaves one line in the function's log.
- Nothing of ours was found using the memory (10 Dec: 21 connections, no long request, empty queues). It is what Supabase's programs and its stock database settings (224 MB of shared buffers) need on this size of server. The one setting we could change is `shared_buffers` (Supabase CLI `postgres-config update`, needs a restart); not done, not measured.
