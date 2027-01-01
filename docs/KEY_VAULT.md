# The key vault (Bitwarden Secrets Manager, free plan)

Every key the school's software needs is kept once in Bitwarden (owner, 1 January 2027). Never put a key in a chat,
a commit, a pull request or a log: this repository is public. Names are fine, values never.

| Project | Holds |
| --- | --- |
| `hec-app` | what the app and the server need |
| `hec-deploy` | what GitHub needs (the repository secrets) |

The free plan allows 3 projects and 3 machine accounts. `hec-mover` can write, and exists only for the move;
`hec-server` (reads `hec-app`) and `hec-github` (reads `hec-deploy`) come with the move to our own server.

## Our own server

`scripts/own-server/vault_sync.py` fetches `hec-app` with the read-only account `hec-server` and writes
`/etc/hec-supabase/vault.env` (root only). The owner gives the server its access token once, on the laptop: double-click
`Give the server its key.cmd` (kept with `server-key.ps1` and `server-address.txt` in the laptop's `keys.local` folder).
`Connect Cloudflare.cmd` (same folder, with `tunnel-name.txt`) makes the server's tunnel once; the sign-in is deleted after.
A new or changed key in Bitwarden reaches the server with `vault_sync.py`, then `setup_hec_supabase.py`.

## How keys get there

- **From GitHub:** Actions > move-keys > Run workflow (`.github/workflows/move-keys.yml`). Copies the repository
  secrets to `hec-deploy`, and the old Supabase project's JWT secret, anon key and service key to `hec-app`. It reads
  the old project and changes nothing there. Needs the repository secret `BWS_ACCESS_TOKEN`.
- **From the laptop:** double-click `scripts/keys/Move my keys.cmd` and paste the access token. Copies the file
  service's key, the reception TV's settings and, when they are in `~/.keys`, the two Google files.
- **Saved only in Supabase's functions** (the AI, speech, OCR, Firebase and Cloud Run keys): Supabase never shows
  them again, so they are not copied by either of these. A function can still read them once the project answers again.

Both can be run again: a key already there is skipped, and one there with ANOTHER value is left alone and reported.
Each new key is read back and compared. Nothing is deleted at the old place.

After the move: in Bitwarden, revoke `hec-mover`'s access token; in GitHub, delete the secret `BWS_ACCESS_TOKEN`.
