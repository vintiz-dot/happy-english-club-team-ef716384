# Automatic deploys (8 Dec 2026)

A change merged to main used to reach the school only after someone deployed it by hand: the website did it on its
own (Cloudflare builds main), but the file service and the edge functions waited for a command on Victor. Now
`.github/workflows/deploy.yml` does it. When the website checks pass on main, it deploys that commit:

- **File service** (the Cloudflare Worker `hec-files`, `hec-files/worker`): deployed when the running one's code
  differs from main's. It compares code fingerprints, so a change that did not touch the Worker deploys nothing.
- **Edge functions** (`supabase/functions`): only those whose code changed since the last deploy that worked. That is
  the function's folder, any `_lib` file it imports (directly or through another), or its `verify_jwt` in
  `supabase/config.toml`. Each is deployed on its own and then asked to start; one that does not start is put back
  to the code of the last deploy that worked. A function whose `index.ts` is empty is never deployed.

It does **not** apply database updates (`supabase/migrations`): those are still pasted into the SQL editor, and
Admin > Fix it lists the ones missing. It does not update the lesson server or the classroom laptop's app (the app
updates itself; the server's update command is on Fix it).

Admin > Fix it > "Is everything on main's code?" shows the newest deploy. When one fails, that line says why (the
deploy's own error text) and links to the place to fix it.

## The two keys it needs (once)

Both go in GitHub: the repository, **Settings**, **Secrets and variables**, **Actions**, **New repository secret**.
Until a key is there, the part that needs it fails with "add the repository secret ...", and Fix it says so.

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

## Deploying now, or a function that did not change

Actions, **deploy**, **Run workflow**, branch main. It deploys main's newest commit. To deploy a function whose code
did not change (for example one deployed by hand from an older copy), type its name in the box, several separated by
spaces.

## When it goes red

- "No Cloudflare token" / "No Supabase token": add the key above, then Re-run failed jobs.
- "Supabase refused the deploy" or "Cloudflare refused the deploy": the step's log says why (usually a code error the
  checks did not catch). What did not deploy keeps running its older version.
- "Edge function put back": main's version did not start, so the older code was deployed again. Main needs a fix.
- "Not deployed: ... is no longer main's newest": not an error. A newer merge came in, and its own run deploys.

Re-running a failed run is safe: the Worker deploys only if it still differs, and the functions run compares with
the last deploy that worked, so everything missed is caught up.
