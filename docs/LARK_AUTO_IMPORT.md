# Lark mics: plug in, and it uploads (5 Dec 2026)

> **Replaced on 10 Dec 2026.** The owner asked for automatic upload to be removed: the teacher plugs the transmitters
> in, ticks them in HEC Classroom, presses Read, then Upload. The rules are in `docs/agents/recording-and-voice.md`,
> "Lark mics: tick the drives, Read, Upload; nothing by itself". What follows is the history of the plug-and-go
> design; the number file `HEC-LARK-MIC.json`, the late-joining transmitters and the clearing rule are still true,
> the folder dialog, the remembered places and the automatic start are gone.

## What changed

"Add Lark mics" has a new box at the top, **Plug in, and it uploads** (`src/components/recorder/LarkAutoImport.tsx`,
logic in `src/lib/larkImports/drives.ts`, tests in `scripts/pgtest/lark-drives.test.mjs`).

- **Once per transmitter:** plug it in by USB, press *Add a transmitter to this computer*, choose its drive, and pick
  its sticker number. The app writes a small file, `HEC-LARK-MIC.json`, at the top of the transmitter (a random id
  and the number). That file is the transmitter's identity from then on.
- **After class:** open "Add Lark mics" for the lesson and plug the transmitters in (all four on a hub, or one after
  another). Every 4 seconds the app looks at every drive it has seen before, reads each transmitter's number file,
  checks its WAVs like picked files (layout, length against the lesson) and starts the upload through the usual queue
  once two looks in a row agree. No file picking and no number dropdown.
- **Safety:** a file already sent to another lesson (a transmitter that was not wiped) is left out; a transmitter
  with only old files says "wipe it"; two transmitters claiming the same number both wait; a transmitter whose files
  do not fit the lesson is refused with the reason. One upload per lesson at a time, as before: a transmitter found
  during an upload waits and starts when it finishes.
- **Freeing the transmitter (5 Dec 2026):** once the server has checked a transmitter's track complete, the panel
  deletes from the transmitter exactly the files that track lists by name, size AND last-modified time (and files a
  complete track of another lesson lists, from a transmitter that was not wiped). The number file and anything else
  stay. Deleting needs write access to the drive: granted when the drive was chosen in this visit, else one tap on
  *Free the space on transmitter N*. Files chosen with the old picker are never deleted. It happens while "Add Lark
  mics" is open; a transmitter left plugged in is cleared the next time the panel is opened.
- **Telling the teacher:** on the computer, a toast (and a system notification where the teacher allowed them) says
  the transmitter is uploaded and cleared. In the app's bell, `20261205120000_lark_mics_added_notice.sql` gives the
  lesson's teacher "Lark mics uploaded" with every mic the server holds, opening the lesson's report page
  (`lark-mics-added-notice.test.mjs`). That bell notice starts only once the owner pastes the migration.
- The old way (Pick files / Pick a folder + dropdown) is unchanged underneath, for anything this cannot do.

## Leaving before the upload ends (5 Dec 2026)

Owner: "the teacher has to go after 20 mins max". Measured on real lessons (28 Nov - 5 Dec): the room recording is on
the server about 10-24 minutes after the lesson's end (it records until 10 minutes after, then sends what is left),
but the four Lark mics took 32-90 minutes after class (7 h once, a laptop that slept). Reading and encoding a
transmitter is not the limit (about 1 s of CPU per 4-minute part); the school's UPLOAD speed is: a 30-second room
piece takes 11-60 s to upload, reading it back 1.5-2.6 s. So the fix is that nobody waits for it:

- **Transmitters plugged in late join** the upload under way (queue.ts `joining`): the parts on their way land, then
  all go on together. Before, a transmitter found during an upload waited for it to END, so transmitters plugged in
  one after another went one after another (e.g. 28 + 31 + 8 + 7 minutes).
- **The laptop is kept awake** (src/lib/keepAwake.ts, a Screen Wake Lock) while a Lark import runs or waits, and
  while the recording's last pieces are sent. The words tell the teacher they may go, leaving the laptop open, on
  power, with the transmitters in. A closed lid or a closed browser still pauses it (nothing is lost).
- **No read-back when storage checked the part** (hec-files Worker, `sha256=` on the upload link: R2 refuses bytes
  that differ and answers with the checksum it holds). Saves one download and one signing call per part. Needs the
  Worker deployed (`cd hec-files/worker && npm run deploy`); until then every part is read back as before.

Still to decide: smaller Lark files (Opus instead of FLAC) would cut the upload about 3-4 times, at some cost to the
audio the voice recognition hears.

## Why a number file

The LARK MAX 2's WAV files carry no serial number, no transmitter number and (clocks unset) no usable date, and a
web page cannot read a USB device's serial number (WebUSB refuses storage devices). So the app gives each
transmitter its identity itself.

## Guesses to check on the real laptop and transmitters

1. The transmitter appears as an ordinary USB drive and Chrome/Edge let the page choose its top folder and write a
   small file there. (If the transmitter is read-only, the number cannot be saved and the old way stays.)
2. The number file survives normal use. Formatting a transmitter from the Hollyland app probably removes it; the app
   then shows "a transmitter the app does not know yet" and asks the number once more.
3. The browser handle to a drive follows the place (E:\ on Windows, /Volumes/... on a Mac). A transmitter that
   arrives at a drive letter the app has never seen needs *Add a transmitter to this computer* once for that letter.
   Up to 8 places are remembered.
4. Chrome/Edge may ask for one *Allow reading the transmitters* tap per visit, unless the teacher chooses "Allow on
   every visit" in the browser's prompt.
5. A transmitter must stay plugged in until its line says it may be wiped (the files are read from it while
   uploading).

## Assessment: streaming the Lark receiver live into the recorder

**Short answer: possible, but not with one receiver for four children, and not as a replacement for the
transmitters' own recordings. Recommended: not now; revisit after plug-and-go has run for a few weeks.**

- One LARK MAX 2 receiver takes up to 4 transmitters, but in that mode its output puts two transmitters on the
  left channel and two on the right ([Newsshooter review](https://www.newsshooter.com/?p=278017)). Mixed pairs
  cannot be split back into children, which is what voice naming needs. Four separate live tracks need **two
  receivers**, each with two transmitters in stereo mode, as two USB audio devices on the laptop. (Guess: the
  receiver's USB output carries the two transmitters as left and right in stereo mode; to test with one receiver.)
- The recorder has exactly two tracks today, `teacher` and `room` (`src/lib/recorder/controller.ts`); four more live
  tracks touch capture, the chunker, the health checks, the server's track description and the floating bar. That is
  the code that must never fail to start (Mars, 30 Nov), so it is a careful, separate piece of work.
- Wireless drops: children move and sit between the transmitter and receiver; a live track loses those seconds,
  while the transmitter's internal 32-bit float file does not. So the internal files would still be needed as the
  backup, and the upload step would not go away entirely.
- What it would buy: the report minutes after class with no after-class step, and the mics on the room's own clock
  (no claps). Plug-and-go already removes most of the teacher's time for a fraction of the risk.
