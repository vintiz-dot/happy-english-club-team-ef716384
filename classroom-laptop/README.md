# HEC Classroom (the classroom laptop's app)

Owner, 5 Dec 2026: the school's classroom laptop gets its own Windows app. Teachers, students and families keep
using the website everywhere else; this is only for the laptop that records lessons and takes the Lark mics.

It is a window onto the same website (`https://user.hanoienglish.com`), Chromium inside (Electron 45), so the
recorder, voice points, the Lark import and every page work exactly as in Chrome, and a push to main reaches the app
with no new install. What it adds:

| What | How |
| --- | --- |
| **The laptop stays awake** until the recording is saved and the Lark mics are on the server | The website tells the app what it is doing (`src/lib/desktop.ts`: the reasons `recorder`, `recorder-saving`, `lark-import`, from `keepAwake.ts` and the recorder session). While any is held, Windows is kept from sleeping (`lib/power.cjs`). On power, closing the lid then does nothing too (tray option, on by default): the laptop's own lid setting is put back when the work ends, when the app quits, or at the next start. On battery a closed lid still sleeps. |
| **Closing the window does not stop anything** | The window hides; the app stays in the tray (bottom right) with the page loaded and running at full speed. Quit is in the tray menu, and asks first while work is going. It starts with Windows (tray option), hidden. |
| **Lark transmitters: tick, Read, Upload** (10 Dec 2026) | Every 4 s the app looks at every drive letter for the transmitter's number file `HEC-LARK-MIC.json` (`lib/drives.cjs`) and hands the list to the page. NOTHING uploads because a drive was plugged in. The page's card (`DesktopLarkMics.tsx`, `LarkDrivesUpload.tsx`) shows a tick box per transmitter; **Read** lists each drive's recordings through the app (`lib/larkIpc.cjs`, no folder dialog) and puts each under the lesson it was made in, among the lessons recorded on THIS laptop in the last 36 hours (`src/lib/larkImports/selectUpload.ts`); **Upload** sends them through the website's one queue. The app hands the page each recording as an ordinary file by setting it on a hidden file input (`lib/pageFiles.cjs`), so nothing is copied to the laptop and a drive letter that changes does not matter. Recordings the server has checked are deleted from the transmitter by the app (`hec:lark-clear`), only when the page asks after a press. |
| **The files go up by rclone, straight from the transmitter** (7 Dec 2026) | For each WAV the page gets keys for that one file from the Worker (op `s3-keys`, 12 hours) and the app runs rclone (`lib/rclone.cjs`, shipped in the installer by `scripts/get-rclone.mjs`, pinned version checked against rclone's SHA256SUMS) straight to R2's S3 address: 16 MB parts, retried on their own, on through a page reload. Nothing is copied to the laptop's disk. Set-up and fallbacks: `docs/LARK_RCLONE.md`. |
| **Updates itself** | The website inside is always live. The app around it updates from the public R2 bucket `hec-classroom-updates` (`lib/updater.cjs`): every push to main that touches it builds version 1.0.&lt;run&gt; and uploads it there; the app checks every 6 hours, downloads quietly, and installs only when nothing is going and the window is hidden, then restarts by itself. |
| **Reception TV helper** | `scripts/reception-tv.mjs watch` ships inside the app and runs with the app's own Node (no Node install needed), restarted 30 s after it ends (`lib/tvHelper.cjs`). It needs that computer's `%USERPROFILE%\.hec-reception\config.json` (display token, TV key): tray > "Import TV helper settings..." copies it from the PC that ran the helper. If the old Startup-folder helper is running, the tray offers to take it over. |
| **The voice points talk key works from any window** (11 Dec 2026) | While voice points listens, the website names the key the teacher chose and the app asks Windows for it everywhere (`lib/talkKey.cjs`): F1-F24, Page Up / Page Down (a clicker), the media and volume buttons, the number pad. Never a letter, a digit or an arrow. A press reaches the page whatever is in front; the key does nothing else meanwhile and is given back when voice points stops listening. Any key is also heard in the app's other windows (the board window). |
| **A lesson's papers are printed before it starts** (10 Dec 2026) | The website makes the pages (the cover, the run sheet, last lesson's quiz for each child by name, the answer key) and decides when; the app prints them with nobody at a print dialog (`lib/printing.cjs`). Only on a printer chosen by name: the one picked on the Lesson packs page or in the tray menu ("Printer for lesson papers"), or the club's `Canon LBP251 (Copy 1)` until someone picks. Never Windows' default printer. A4, black and white, both sides, one print job per document. Pages still waiting in the Windows queue after a few minutes are cancelled, so nothing comes out hours later. Rules: `docs/agents/lesson-pack.md`. |

## Install on the classroom laptop

1. Download and run the newest installer, always at
   `https://pub-d50c1c7f5d86471992449f9cc53a2e5f.r2.dev/HEC-Classroom-Setup.exe` (also the artifact
   `HEC-Classroom-Setup` of each GitHub Actions run "classroom-laptop"). It installs for the signed-in Windows user, no administrator needed. Windows SmartScreen
   may say "unknown publisher" (the installer is not code-signed): More info > Run anyway.
2. Sign in as the teacher (or the admin) the laptop records with. Allow the microphones when asked (once).
3. Once per transmitter and drive letter: plug the transmitter in; the corner card (or "Add Lark mics") says
   "Add a transmitter to this computer"; choose its drive. Transmitters already numbered keep their number file.
4. Optional, for the TV: tray > Import TV helper settings... and choose `config.json` from the `.hec-reception`
   folder of the PC that runs the helper now. Then stop the helper on that PC (delete "HEC Reception TV helper.vbs"
   from its Startup folder and restart it), so only ONE computer runs it.

## Turning on updates (once)

1. Cloudflare > R2 > `hec-classroom-updates` > Settings > Public Development URL: allow. Copy the address
   (`https://pub-....r2.dev`). It holds only the installer; nothing private goes there.
2. Cloudflare > My Profile > API Tokens: create a token with "Workers R2 Storage: Edit" on this account.
3. GitHub > this repository > Settings > Secrets and variables > Actions: secret `CLOUDFLARE_API_TOKEN` (the token),
   variable `HEC_UPDATES_URL` (the address from step 1).
4. Install the first build made after that by hand (earlier builds do not know the address); from then on it updates itself.

## What it cannot do

- A shut-down, a restart for Windows Update, or a flat battery stops it (it carries on at the next start: the
  website's queues keep their place). Keep the laptop plugged in.
- A transmitter at a drive letter the laptop was never shown needs step 3 once for that letter (a web page cannot open
  a drive by its letter). The card names the letter.
- A plugged-in transmitter goes to a lesson recorded on this laptop only. A lesson recorded elsewhere is chosen by hand
  in Recorded in class > Add Lark mics, as before.

The icon is the school's gold logo in a deeper gold with a dark rim, on a transparent background (`assets/icon.ico` /
`icon.png`), made by `scripts/make-icon.py` from `public/reception-tv/assets/logo-gold.png` (owner, 7 Dec 2026). At
taskbar sizes it leaves out the small tagline.

Taskbar icon and updates (8 Dec 2026): an update briefly removes the install folder and tells Explorer that icons
changed before the new exe is in place, so a pinned button could turn blank. Every shortcut (Start, Desktop and the
taskbar pin) therefore takes its icon from a copy kept in `%APPDATA%\HEC Classroom\taskbar-icon.ico`, which updates
never touch, and the first start of each new version refreshes Windows' icon cache. Tray > "Fix the taskbar icon" does
both on demand. If it is still blank after that: unpin it, open HEC Classroom from Start and pin it again.

## Build and check

```
cd classroom-laptop
npm ci
npm test              # drives, power, settings, TV helper (no Electron needed)
npm start             # run it from the repo (uses ../scripts/reception-tv.mjs)
npm run dist:win      # the installer, in dist/ (on Windows; on Linux it needs a working Wine)
```

`.github/workflows/classroom-laptop.yml` builds the installer on a Windows runner on every push that touches this
folder or the TV helper. Settings and the app's log are in `%APPDATA%\HEC Classroom\` (`settings.json`, `app.log`);
`settings.json` can point `site` at a preview build. The website's side is tested by `scripts/pgtest/lark-select-upload.test.mjs`.

`node test/e2e/run.mjs` runs the whole Lark flow in a real app window with a test-only main (`test/e2e/main.cjs`, its own
data folder), pretend transmitters and a pretend server: plug in, tick, Read, Upload, a reload with a moved drive
letter, the server's check, the clearing. `--real --lesson "Venus|2026-12-10T17:30+07:00|2026-12-10T19:00+07:00"` reads
THIS computer's transmitters instead (read only: nothing is deleted and nothing leaves the computer). Never run the
real `main.cjs` from the repo on the school laptop: it shares the installed app's data folder.
