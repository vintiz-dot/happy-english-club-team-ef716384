# Lark mics sent with rclone in the HEC Classroom app (owner, 7 Dec 2026)

The owner chose "Use rclone inside the app" for the transmitters' files, straight from the transmitters (the laptop
has no free disk for a copy). Raw WAV files stay raw.

## How it works
1. The page (`src/lib/larkImports/index.ts` -> `rclone.ts`) still lays out each transmitter and calls `lark_raw_begin`.
2. For each WAV it asks the Worker for keys: `POST /v1/sign {op:"s3-keys", bucket:"lark-raw", path, size}`. The Worker
   adds the `file_objects` row (as the teacher, the same check as before) and asks Cloudflare for **temporary R2
   keys that open only that one object for 12 hours** (R2 temporary credentials API). No lasting key is on the laptop.
3. The app (`classroom-laptop/lib/rclone.cjs`) finds the file on the transmitter's drive (its relative path and size)
   and runs `rclone copyto` straight to `https://<account>.r2.cloudflarestorage.com`, bucket `hec-files`, key
   `lark-raw/<path>`: 16 MB parts, 4 at once per file, 10 retries and 30 low-level retries. The keys go in rclone's
   environment, not its command line. The run belongs to the app, so a page reload does not stop it; asking again
   for the same file joins the running one.
4. Then `lark_raw_uploaded` and the VM as before. Nothing changes in the database or on the VM.

The page's own upload (Worker multipart) is still used when: the app is older or has no rclone; the Worker is not set
up (answers 501); the file is not on a plugged-in transmitter (the two-channel kit's students' mic); rclone cannot start
or fails on that file after its own retries (for example keys refused). So it is never worse than before.

Known limit (rclone's own): a file cut off half way (app quit, laptop off) starts that file again from its first part.
Lark files are a few hundred MB each, so this costs minutes.

## Owner set-up, once (until then everything uploads the old way)
1. Cloudflare dashboard > R2 > **Manage API tokens** > **Create API token**:
   permission **Object Read & Write**, apply to bucket **hec-files** only, no expiry (or a long one).
   Keep the **Token value** and the **Access Key ID** it shows.
2. In `hec-files/worker`:
   ```
   npx wrangler secret put R2_PARENT_TOKEN      # paste the Token value
   npx wrangler secret put R2_PARENT_KEY_ID     # paste the Access Key ID
   npm run deploy
   ```
   (`CF_ACCOUNT_ID` and `R2_S3_BUCKET` are already in `wrangler.toml`.)
3. The app updates itself to the version with rclone (tray > Version shows it; tray > Restart to update).

## Checks
- `scripts/pgtest/hec-files-worker.test.mjs` (op s3-keys), `scripts/pgtest/lark-rclone.test.mjs` (the page side inside the
  real `runLarkRaw`), `classroom-laptop/test/classroom-laptop.test.mjs` section 6 (args, keys not on the command line,
  finding the file, a stand-in rclone).
- Not yet run on the real laptop with real transmitters. The app's log (tray > Open the app's log) has a line per file:
  `rclone: E:\...\x.wav -> lark-raw/... (bytes)` and `... done` or the reason it stopped.

## When Cloudflare refuses the keys (SKY 1, 8 Dec 2026)

The first real lesson paused at 0 of 56 parts with "Could not get upload keys". Since then:

- The page never pauses for that: if the file service cannot give keys, or rclone fails on a file, that file and the
  rest of the page's uploads go the page's own way.
- If Cloudflare's key service refuses, the file service makes the same one-object keys itself (Cloudflare's documented
  local signing), and says Cloudflare's reason in its answer and its log.
- Admin > Fix it has a "Fast Lark upload" line (from `/healthz?keys=1`) with the reason and what to do.
