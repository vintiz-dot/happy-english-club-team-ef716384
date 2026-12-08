# Automatic deploys (8 Dec 2026)

A change merged to main used to reach the school only after someone deployed it by hand: the website did it on its
own (Cloudflare builds main), but database updates waited to be pasted and the file service and the edge functions
waited for a command on Victor. Now `.github/workflows/deploy.yml` does it. When the website checks pass on main, it
deploys that commit:

- **Database updates** (`supabase/migrations`; owner, 8 Dec 2026: "Apply them on merge"): every file not in the
  record `public.ops_migration_ledger`, in name order, each once, with psql (`scripts/ci/apply-migrations.mjs`). A
  file without its own BEGIN/COMMIT runs in one transaction with its record; one with them runs as written. Each
  waits at most 15 seconds for a busy table. The first failure stops the run, and nothing after it is applied. The
  first run makes the record itself (`20261208200000_ops_migration_ledger.sql`), with the catch-up of everything
  pasted by hand before: every file on main when it was written, except three that count only if what they make is
  there (`20261208160000`, `180000`, `190000`).

- **File service** (the Cloudflare Worker `hec-files`, `hec-files/worker`): deployed when the running one's code
  differs from main's. It compares code fingerprints, so a change that did not touch the Worker deploys nothing.
- **Edge functions** (`supabase/functions`): only those whose code changed since the last deploy that worked. That is
  the function's folder, any `_lib` file it imports (directly or through another), or its `verify_jwt` in
  `supabase/config.toml`. Each is deployed on its own and then asked to start; one that does not start is put back
  to the code of the last deploy that worked. A function whose `index.ts` is empty is never deployed.

The edge functions wait for the database updates, since a function may need what they add. It does not update the
lesson server or the classroom laptop's app (the app updates itself; the server's update command is on Fix it).

Do not paste database updates by hand any more: the deploy would then try to apply them again and stop with
"already exists". A file that must go in at a chosen time (a big data change during the holidays, say) starts with
`-- deploy: by hand` in its first lines; the deploy leaves it and warns each time until it is recorded (below).

Admin > Fix it > "Is everything on main's code?" shows the newest deploy. When one fails, that line says why (the
deploy's own error text) and links to the place to fix it.

## The three keys it needs (once)

All three go in GitHub: the repository, **Settings**, **Secrets and variables**, **Actions**, **New repository
secret**. Until a key is there, the part that needs it fails with "add the repository secret ...", and Fix it says so.

0. `SUPABASE_DB_URL`, for the database updates.
   - On supabase.com, the school's project: **Connect** (top of the page), **Connection String**, method
     **Session pooler**. Copy the URI. It reads `postgresql://postgres.aswgmbefikhsnhogtryv:[YOUR-PASSWORD]@...`.
   - Replace `[YOUR-PASSWORD]` with the database password (Project Settings, Database; reset it there if nobody knows
     it, which signs nothing else out).
   - In GitHub: Name `SUPABASE_DB_URL`, Secret: the whole URI with the password in it.
   - Use the Session pooler one: GitHub's machines cannot reach the direct address.

1. `SUPABASE_ACCESS_TOKEN`, for the edge functions.
   - On supabase.com: your avatar, **Account preferences**, **Access Tokens**, **Generate new token**. Name it
     "GitHub deploys" and copy it (it is shown once).
   - In GitHub: Name `SUPABASE_ACCESS_TOKEN`, Secret: the token.
2. `CLOUDFLARE_WORKERS_TOKEN`, for the file service.
   - On dash.cloudflare.com: **My Profile**, **API Tokens**, **Create Token**, template **Edit Cloudflare Workers**,
     **Use template**. Under Account Resources choose the school's account; Zone Resources can stay "All zones".
     **Continue to summary**, **Create Token**, copy it.
   - In GitHub: Name `CLOUDFLARE_WORKERS_TOKEN`, Secret: the token.
   - The existing `CLOUDFLARE_API_TOKEN` (R2 only, for the laptop app's updates) is used instead if this one is not
     there, so it works only if that token also has Workers Scripts: Edit.

Then open the newest failed deploy (Actions, deploy) and press **Re-run failed jobs**, or wait for the next merge.

## Deploying now, a function that did not change, or a file pasted by hand

Actions, **deploy**, **Run workflow**, branch main. It deploys main's newest commit. To deploy a function whose code
did not change (for example one deployed by hand from an older copy), type its name in the first box, several
separated by spaces. To record database update files that were pasted by hand, so they are not applied again, type
their file names in the second box: they are recorded as in without running.

## When it goes red

- "No Cloudflare token" / "No Supabase token": add the key above, then Re-run failed jobs.
- "Supabase refused the deploy" or "Cloudflare refused the deploy": the step's log says why (usually a code error the
  checks did not catch). What did not deploy keeps running its older version.
- "Database update failed": the database's own error. None of that file is in, and nothing after it ran. "already
  exists" usually means it was pasted by hand: record it (above). "lock timeout" means the school was busy: re-run
  later. Anything else: fix the file on main (it never ran, so changing it is fine) and merge.
- "No database key" or "Database not reached": add or correct `SUPABASE_DB_URL` (above).
- "Edge function put back": main's version did not start, so the older code was deployed again. Main needs a fix.
- "Not deployed: ... is no longer main's newest": not an error. A newer merge came in, and its own run deploys.

Re-running a failed run is safe: the Worker deploys only if it still differs, and the functions run compares with
the last deploy that worked, so everything missed is caught up.
