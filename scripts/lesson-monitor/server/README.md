# The lesson monitor on a server (Oracle Cloud Always Free, 27 Nov 2026)

After a lesson the only human step is the teacher approving the report. Everything else runs here:

```
in-app recorder ──► Cloudflare R2 (hec-files, class-recorder-audio)
                         │  5-minute read links, asked AS THE JOB ACCOUNT (file_access_can)
                         ▼
Oracle VM (hec-lesson-monitor.service, nightly.py --watch --remote)
   1. lesson_monitor_begin            consent + class switch + the pilot's teacher, as on the laptop
   2. download chunks to a tmpfs      audio is only ever in RAM on the VM
   3. Groq whisper-large-v3  ┐        each ~10-minute piece, consent asked before EVERY upload
      Cloudflare large-v3-turbo ┘
   4. reconcile                       agree = stands; disagree = beam-5 re-check here; still unclear = unsure
   5. six voice models                (embedders.py) who said each line, voiceprints sealed on disk
   6. lesson_monitor_save_report      only after the database says "ok" (15-minute grace on a Wi-Fi blip)
   7. audio copy deleted, proven (0 files)
   8. class report                    lesson-report-draft (from_monitor), once the class work's OCR is done;
                                      rebuilt while unapproved when more class work arrives (classwork.py)
                         ▼
teacher's bell: "Lesson report ready to review" ──► /teacher/lesson-report/:sessionId ──► Approve
                         ▼
recorder-retention (hourly): R2 + Supabase copies deleted 3 h after the report, but only
                                      once its voice groups are answered (or the report is 7 days old; 20261127140000)
```

## Who receives the audio

Families consented (owner, 27 Nov 2026) to the lesson audio being processed outside the school. These receive it:

| Vendor | What | Retention / training |
| --- | --- | --- |
| Cloudflare R2 (`hec-files`) | the recorder's chunks (private bucket) | deleted by `recorder-retention` 3 h after the report; kept while its voice groups wait for a teacher, at most 7 days (20261127140000) |
| Groq (`whisper-large-v3`) | 10-minute pieces, 16-bit FLAC, over HTTPS | turn ON Zero Data Retention: console.groq.com > Settings > Data Controls. Groq does not train on API data |
| Cloudflare Workers AI (`@cf/openai/whisper-large-v3-turbo`) | the same pieces | Cloudflare states Workers AI does not store or train on customer inputs/outputs |
| Oracle Cloud (the VM) | everything above, in RAM (tmpfs) while one lesson is worked on | wiped after each lesson and at every start |

Nobody else. Transcripts go only to the school's database (the teacher of the lesson reads them).

## What only the owner does (once)

1. **Oracle account and VM.** cloud.oracle.com, sign up (Always Free; a card is asked for identity, nothing is charged for
   Always Free shapes). Home region: **Singapore (ap-singapore-1)** or **Tokyo** (closest to Hanoi; it cannot be changed later).
   Compute > Instances > Create: image **Ubuntu 24.04 (aarch64)**, shape **VM.Standard.A1.Flex, 4 OCPU, 24 GB**, boot volume 100 GB,
   "Generate a key pair" OFF, paste YOUR public key (make one on the PC: `ssh-keygen -t ed25519 -f $HOME\.ssh\hec-oracle`).
   Keep the VCN's default security list (only TCP 22 in). Note the public IP.
   If Oracle says "out of capacity" for A1, try again later or another availability domain.
2. **Groq key.** console.groq.com > API Keys > Create. Settings > Data Controls: Zero Data Retention ON.
3. **Cloudflare Workers AI token.** dash.cloudflare.com > My Profile > API Tokens > Create Token > Custom: permission
   *Account / Workers AI / Read*, the HEC account only. Note the account id (dash right column).
4. **The job account.** Admin > Users: create a separate login for the server (e.g. `lesson-monitor@...`) with the admin
   role, a long password from your password manager. It is used only by the VM (separate login = every action it
   takes is attributed to it in the audit logs). Signing it out everywhere in the app ends the VM's access at once.
5. **Paste the migrations** in the Supabase SQL editor, in this order: `20261127090000_recorder_audio_in_r2.sql`,
   `20261127100000_lesson_report_ready_notice.sql`, `20261127110000_lesson_monitor_report_voice_part.sql` (without
   this last one every report with voice groups is refused: "unknown part: voice").

## Install (about 20 minutes)

On the PC, from the repo:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\lesson-monitor\server\push_to_vm.ps1 -Vm ubuntu@<VM IP> -Key $HOME\.ssh\hec-oracle
```

It sends the committed code and only a list of the models' sha256 hashes: the VM downloads the public models from
Hugging Face at pinned revisions (`fetch_models.sh`), keeps each only if its hash is the PC's, and the PC copies just
what is still missing (the sherpa voice models, always: the public release files differ from the PC's).

Then on the VM (`ssh -i $HOME\.ssh\hec-oracle ubuntu@<VM IP>`), `S=/opt/hec-monitor/code/scripts/lesson-monitor/server/setup_oracle_vm.sh`:

```
sudo bash $S seal-key
sudo bash $S set-groq          # paste the Groq key (hidden)
sudo bash $S set-cloudflare    # account id, then the token (hidden)
sudo bash $S signin            # the job account's email and password (hidden; only a sealed refresh token is kept)
sudo bash $S selftest
sudo bash $S enable
```

Every day after that: nothing. `sudo bash $S status` / `logs` shows what it did (ids, counts, timings, codes).

## Lesson highlights, live (owner, 1 Dec 2026)

A second service, `hec-lesson-highlights` (`highlights_live.py`), runs beside the nightly job. While a lesson is
recorded it turns the teacher's speaker taps, stars ("Great moment") and in-class awards into short windows, one child
each (`highlight_windows.py`), transcribes just those windows with Groq + Cloudflare as the pieces arrive, and when
the lesson is over sends the WORDS (never audio) to the `lesson-highlights-judge` edge function, which drafts at most
one card per child for the lesson's staff to approve (`docs/LESSON_HIGHLIGHTS_BUILD.md`, WP5).

```
every 30 s   lesson_highlights_live_queue()          today's recorded lessons not settled yet
             speaker taps, stars, awards -> windows   tap: to the next mark, 2-60 s; star: 30 s before, 2 s after;
                                                      award to ONE child: 25 s before, 3 s after; merged per child
             pieces under a window CONFIRMED?         else the window waits; fetched as the nightly job does (R2 first),
                                                      decoded and cut in RAM only: no audio file is written
             lesson_highlights_may_continue = ok?     asked before EVERY upload; any other answer stops every upload of
                                                      that lesson and sets its run `skipped` with that code
             Groq + Cloudflare, word by word          a word counts only where both engines heard it (no local re-check)
lesson over  (a minute after the recording stops, or 3 min after the lesson's end with no new piece)
             run `judging` -> lesson-highlights-judge (words + agree flags) -> the judge sets ready / failed / skipped;
             a failed call is tried twice more, then the run is `failed` with a code
```

It is separate on purpose: the nightly job can spend over an hour on one lesson, and highlights must not wait behind
it. It has its OWN sealed sign-in (`/var/lib/hec-monitor/highlights/session.bin`: refresh tokens are single-use, so
two processes sharing one would sign each other out) and its OWN quota books (`/var/lib/hec-monitor/highlights/state`).
The two services keep separate books, so the free allowances are shared out between them: `enable-highlights` gives
this service a quarter (`/etc/hec-monitor/limits-highlights.json`) and the nightly job the other three quarters
(`/etc/hec-monitor/limits.json`), both with the 0.9 safety margin, so together they stay inside the vendors' real
limits. If you already had your own `limits.json`, it is left alone and `enable-highlights` prints the numbers to lower
it to. The nightly job reads its limits when it starts: stop and start it once, between lessons.
An engine out of its allowance is not a failure: a window waits for it, and only 2 minutes after the lesson is due
for judging is a window that one engine heard sent alone (the run's reason then says `one_engine_windows_<n>`).
Same vendors as above (Groq with Zero Data Retention ON, Cloudflare Workers AI): only the windows' audio, a few
minutes a lesson. Its log carries ids, counts and codes: never a child's name, never a word.

**Owner's steps on the VM (once):** first paste `20261201180000_lesson_highlights.sql` in the Supabase SQL editor and
have `lesson-highlights-judge` deployed (before that the service only logs "queue not read" every 30 s). Then:

1. On the PC, from the repo: `powershell -ExecutionPolicy Bypass -File scripts\lesson-monitor\server\push_to_vm.ps1 -Vm ubuntu@<VM IP> -Key $HOME\.ssh\hec-oracle -SkipModels`
2. On the VM (`S` as above): `sudo bash $S signin-highlights` - the SAME job account's email and password again
   (hidden). It makes a second, separate session; the nightly job's sign-in is not touched.
3. `sudo bash $S enable-highlights` - installs the service, writes `limits-highlights.json` and the nightly job's
   `limits.json` if they are missing, starts it now and at every boot. Then, between lessons, `sudo bash $S stop` and
   `sudo bash $S start` so the nightly job takes its three quarters.

Groq Zero Data Retention stays ON (console.groq.com > Settings > Data Controls).

After every later push of the code, run `sudo bash $S enable-highlights` again: it restarts the service on the new
code. Watch it: `journalctl -u hec-lesson-highlights --no-pager -n 80`. Stop it: `sudo systemctl stop
hec-lesson-highlights` (`start` again). The kill switch (`kill-switch on`) also stops its work: while the STOP file
exists it fetches and sends nothing and forgets what it held. A sign-in that the app refuses (signed out everywhere,
password changed) shows in the log as "the sign-in is no longer accepted" (the service stops after 5 refused looks
in a row and systemd tries again a minute later): run `signin-highlights` again.
`HEC_PROVIDERS=groq` in `/etc/hec-monitor/highlights.env` makes it use Groq only (then no word is "agreed" and the
judge makes no card: keep both).

## Updates from Admin > Fix it (owner, 8 Dec 2026)

After the server has its updater, an update is one button: Admin > System > Fix it, the Lesson server line, **Update
the server**. Nothing is typed and Victor is not needed.

- The page asks (`ops_server_update_request`, `20261208220000_ops_server_update.sql`). It is refused, with the reason
  in words, while the server works on a lesson, Lark mics or phone recordings, is stopped by its kill switch, has not
  reported for 20 minutes, or has no updater yet. A second press answers the ask already open.
- The lesson monitor takes the ask at the top of its next look for work, before starting anything new
  (`self_update.py`): it writes the ask's id to `/var/lib/hec-monitor/update/request`, says it is updating, and waits.
- `hec-monitor-update.path` sees the file and starts `hec-monitor-update.service`, which runs `self_update.sh` as root:
  it asks GitHub for main's newest commit, downloads that commit's `scripts/lesson-monitor` and
  `scripts/lesson-eval/common.py` (the repository is public; no key), stops the monitor (and lesson highlights when it
  runs), keeps the old code as `/opt/hec-monitor/code.prev`, runs the NEW code's `setup_oracle_vm.sh install`, and
  starts the services again. If the install fails, the old code goes back. Models, keys and the sign-in are not
  touched.
- The restarted monitor tells the page how it went (`update/result.json` -> `ops_server_update_done`): "Updated", "It
  already had the newest version", or why not (download failed, install failed). An ask the server never took expires
  after 4 hours; one taken and never answered is settled after 30 minutes from the server's own check-in.

Its log: `journalctl -u hec-monitor-update --no-pager -n 80`. `setup_oracle_vm.sh install` sets the updater up, so a
server gets it from one last `push_to_vm.ps1` (above); after that the button does every update. `push_to_vm.ps1` keeps
working the same way, and is the way back if the updater itself is ever broken.

## Retiring the laptop pilot (owner, 27 Nov 2026: no laptop fallback)

Once the server has saved its first real report (`sudo bash $S logs` shows "report saved"), on the PC, in PowerShell as
administrator, from the repo:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\lesson-monitor\retire_laptop.ps1 -ServerHasSavedAReport -RemoveUser
```

It refuses while any `nightly.py` runs, removes the scheduled task, deletes the laptop's audio copies, drafts, voiceprints
and logs (`delete_pilot.py --local-only`: the app's reports, switches and consents are NOT touched), the remembered
sign-in, `C:\hec-pilot` and, with `-RemoveUser`, the `hec-pilot` Windows account. `-DryRun` shows what would go.
The laptop's voiceprints are not moved (sealed to that Windows account): the server learns voices again from the
teachers' taps and answers.

## Stop, kill switch, delete everything

- `sudo bash $S stop` / `start`: the service.
- `sudo bash $S kill-switch on`: nothing downloads; a running lesson stops and its audio copy is deleted. `off` lifts it.
  The app's own switches (class monitor off, a consent withdrawn) reach the VM at its next check (every 15 s while working).
- `sudo bash $S delete-everything`: service, user, sign-in, voiceprints, keys, models, code. Then sign the job account
  out in the app, revoke the Groq key and Cloudflare token, and terminate the VM in the Oracle console.

## Settings

- Free-tier limits (checked 27 Nov 2026): `providers/quota.py`. Override in `/etc/hec-monitor/limits.json`, e.g.
  `{"groq": {"ash": 7200, "asd": 28800}, "cloudflare": {"neurons_per_day": 10000}}`.
- `HEC_PROVIDERS=groq` (in `/etc/hec-monitor/env`) uses Groq only; `none` makes every piece local (beam 5).
- Fallback when a provider is out of allowance or down: Groq + Cloudflare -> Groq only -> Cloudflare only -> local beam 5,
  per piece. The report's `settings` says which providers and models made it and how much was re-checked.

## Where things are on the VM

`/opt/hec-monitor/code` (the job, root-owned), `/opt/hec-monitor/venv`, `/var/lib/hec-monitor` (user `hecmon`, 0700):
`session.bin` (sealed refresh token), `pilot/voiceprints` (sealed), `pilot/state` (quota books, follow-up list:
ids and numbers), `pilot/audio` (tmpfs, empty between lessons), `models/`. Secrets: `/etc/credstore.encrypted/{seal-key,
groq-key,cloudflare-ai}`, sealed with the machine's key by `systemd-creds`; the service sees them decrypted only in
its private credential folder while it runs.

Security note: the sealed files are protected against a copy of the data folder, but a full boot-volume image or
snapshot of the VM also contains systemd's machine credential secret and could open them. So do not enable
boot-volume backups or share images/snapshots outside the owner's own Oracle account. To retire the VM, run
`delete-everything` and then terminate the VM.
