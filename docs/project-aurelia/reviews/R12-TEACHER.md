# R12-TEACHER: the teacher portal, round 12 (after C8)

Reviewer: independent, read-only. I built none of this and wrote none of the earlier reviews.

- **Code read** at HEAD `95c7d245` (main). Candidate `20e68685`, deployed at https://85532396.happy-class-mate.pages.dev (not opened: judged from the repo and the captures).
- **Diffs read:**
  - the C8 teacher merge `687101a3` (`aurelia/c8-tch`: `AttendanceDrawer.tsx`, `teacherDay.ts`, `liveChip.ts`, `LiveEngagementHUD.tsx`, `TeacherPayroll.tsx`, `c7tch.ts`, `c8tch-pointer.ts`, `register-draft.test.mjs`, `teacher-pages-c1.test.mjs`);
  - the finance merge's touch on `TeacherPayroll.tsx` (`bf9c7dae`: the Lost income bracket, outline Held badges; the teacher's statement layout kept, as the brief says);
  - the lead's `58633df9` (toasts at the top, UnderlineTabs watching every tab, DataTable's head) and `ed4e8d57` (`useAttendanceProof` throws on a failed read, `EmptyState` icon, the bell's journal route);
  - migration `20261202130100_journal_invitation_names_its_journal.sql` (not pasted yet).
- **Screenshots looked at, every one I rely on:**
  - after (`r12\teacher\`): `register-network-1280`, `register-network-coarse-375x812`, `register-blip-1280`, `register-marking-coarse-375x812`, `register-saved-open-1280`, `hud-between-1280`, `hud-second-lesson-1280`, `payroll-unavailable-1280`, `home-during-390`, `home-during-1024`;
  - before: `r11\teacher\register-failed-1280`, `register-failed-network-390`, `home-links-during-390`, `home-links-during-1024`.
- **Conditions:** made-up data; reduced motion forced; a 375 / 390 image is a phone frame inside a wider image (375: viewport x 74-448 of 520). The two `-coarse-375x812` frames really are a coarse pointer: the register's tap hint shows without its keyboard half (`register-network-coarse-375x812.png` y 289). The fixture's odd times (a 06:15 lesson "saved at 08:45") and the HUD's Absent / Excused beside a lesson still "Register not marked" (`hud-between-1280.png` y 476-518 against y 740) are the fixture's (`c7tch.ts:226-258` writes marks without a Held status), not the pages'.
- **What I did not run:** no tsc, vite, tests or dev server; git read-only.
- **Motion is judged from code, not seen.**

## 1. Verdict

| Interface | R11 | R12 | Bar | Result |
|---|---|---|---|---|
| Teacher home | 97 (97.0) | **97** (97.0) | 95 | PASS |
| Attendance page | 91 (91.0) | **91** (91.0) | 95 | NEEDS REFINEMENT |
| Register sheet | 88 (88.4) | **93** (93.0) | 95 | NEEDS REFINEMENT |
| Assignments and grading, incl. video review | 87 (87.4) | **87** (87.4) | 90 | NEEDS REFINEMENT |
| Class page, in-lesson tools, materials | 93 (93.4) | **93** (93.4) | 90 | PASS |
| Teacher navigation | 84 (84.4) | **86** (86.0) | 90 | NEEDS REFINEMENT |
| Payroll page | 87 (87.0) | **91** (91.0) | 90 | PASS |

No Blocker, no Major. Seven Minors (N1-N7). C8 did not take the home or the class page below their bars; payroll passes for the first time.

### What C8 and the lead got right, checked in code and seen where captured

- **R11 N1 (Major) is fixed and seen.** With the connection dropped, the rows, the marks, the search and the Save bar stay. One amber note above the list says what happened, that "Your 2 changed marks are kept on this device", and names the button by the label it shows: "Once the connection is back, Try again sends them" (`register-network-1280.png` y 204-268; `register-network-coarse-375x812.png` y 158-266).
  - The split is right: `studentsFailed = isError && !data`, `rereadFailed = isError && !!data` (`AttendanceDrawer.tsx:300-301`). Only a first read with no rows draws the full-sheet error (`:1226-1235`), and that error now says when this device keeps marks (`teacherDay.ts` `firstReadFailedText`).
  - "The connection" is said only when the read got no answer (`readGotNoAnswer`: no code and the browser's fetch words). supabase-js's postgrest error on a dead fetch carries `code: ''` and "TypeError: Failed to fetch", so the rule matches what production throws.
  - The close question names the button by its label too (`:1473`).
  - The harness now drops the reads with the save (`c7tch.ts:141-146`), so the capture shows the state a classroom Wi-Fi with no internet gives. `&read=ok` keeps C7's blip (`register-blip-1280.png`).
- **The proof lock no longer vanishes when the connection drops (lead).** `useAttendanceProof` throws on a failed read, so react-query keeps the last map (`useAttendanceProof.ts:21-25`); with no answer at all, nobody is locked, as before. Seen: the lock stays beside Lê Minh Châu in both dropped-connection captures (1280 y 611; 375 y 473). The server's guard was never in doubt; the screen now agrees with it.
- **R11 N4 is fixed and seen.** The three header cards' titles and icons share one line (`register-blip-1280.png` y 123; `AttendanceDrawer.tsx:994, 1012, 1029`: `sm:items-start`, icon `sm:mt-0.5`).
- **R11 N5 is fixed and seen.** "Discard changes" is its own 44 px line after the sentence (`:1390-1394`). The blip's two lines are now 22 px apart (`register-blip-1280.png` y 730 / 752), the R11 gap was 33 px.
- **R11 N6 is fixed for the case it named, and seen.** Recency counts only points given in the running lesson (`liveChip.ts` `pointsByChild`, `LiveEngagementHUD.tsx:142-143`, on the school's clock: `dayjs.tz.setDefault("Asia/Bangkok")`). In the class's second lesson the morning's takers (Đỗ Quang Huy +2, Lê Minh Châu +3, Phạm Đức Duy +4, …) are neutral like everyone else, and the child with a point two minutes ago is the one green chip (`hud-second-lesson-1280.png` y 388-430). A residue inside one lesson is new N1.
- **R10 N5 and N6 are seen at last.** Between lessons: one still line, no meter, every chip neutral with its points; Absent in the danger tint with × and its word, Excused sunken with ⊖ and its word, nothing struck through (`hud-between-1280.png` y 349, 372-520).
- **R11 N3 is fixed and seen.** Both unavailable figures are drawn alike, soft and body size (`payroll-unavailable-1280.png` y 630, 696); the caption is a sentence, "2 lessons still scheduled; their amount is unavailable" (y 719); the reason is said once, in the description (y 446-467). The new sentence over-claims, though (N2).
- **R11 N2 is fixed in code (lead).** Toasts sit at the top, under the measured sticky header: top-right from 600 px, across the width below (`ui/sonner.tsx:20-26`). `--hec-sticky-top` is set on `<html>` (`Layout.tsx:166`), so the Toaster, outside the shell, inherits it. Nothing at the bottom (tools tab, a sheet's Try again) is covered now. No capture shows a toast.
- **R11 N7 is mostly done.** A real coarse-pointer emulation (`c8tch-pointer.ts`), and the register at 375 × 812 on it, failed and while marking: the seventh-round gap is closed.
- **The register's rules are untouched.** No change to `mark-attendance`'s invoke, the batch, what marks a child present, or the proof check (`:355-423` unchanged by C8; the diff is presentation, focus and copy).

### Why the rest does not pass

1. **Register (93.0, bar 95):** four small things a teacher meets every lesson or at the worst moment:
   - on a phone the header line breaks as "· Wed 2 Dec ·" / "07:21", though the code says one line (N3);
   - a reopened, saved register still offers a filled "Save the register" as its one action (N4);
   - a dropped connection is said at both ends of the sheet, in amber and in red (N5);
   - "Discard changes" deletes the only copy of unsaved marks in one tap, now 8 px above Try again on a phone (N6).
2. **Attendance page (91):** unchanged; the section strip is still 32 px left of the page (R10 N13, lead), and "N changes not saved" is still the device's count.
3. **Grading (87.4):** no change and no capture this round.
4. **Navigation (86.0):** still no "My classes" (a class page lights Home, `hud-between-1280.png` y 103); the strip offset; the journal invitation's route waits on a paste and skips student journals (N7).

## 2. Checks carried from R11

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | "Saved" and the toast only in `onSuccess` (`AttendanceDrawer.tsx:384-406`); the sheet closes after it (`:467-471`). |
| A failure said once, with its retry in reach | **Yes, with a duplicate cause** | The marks and Try again stay in every captured failure. With the connection dropped the cause is said twice (N5). |
| The register and proof (AGENTS.md) | **Unchanged, and the screen now matches the server** | The lock survives a failed proof read (`useAttendanceProof.ts`; both network captures). No call, rule or write moved. |
| TA restrictions | **Yes** | Unchanged. |
| Absent red with its word | **Yes, seen in the HUD for the first time** | `hud-between-1280.png` x 586-758, y 476-518. |
| Teacher motion within 200 ms on repeated tasks | **Mostly** | The note appears without animation. Chips `transition-colors` at press speed. Sonner's own 400 ms entrance with height is still there (R8 N7). |
| Money never animated, truncated or invented | **Yes** | Payroll: nothing animates; unavailable figures are words. One sentence over-claims (N2). |
| Class and lesson context on every link | **Mostly** | `journal_collaboration` opens a class journal's class once 20261202130100 is pasted; a student journal still opens the bare page (N7). |

## 3. Scores

### Teacher home: 97/100 (97.0; R11 97.0, bar 95) - PASS

No C8 change to the home's files. `home-during-390.png` and `home-during-1024.png` match R11's frames pixel for pixel apart from the clock: the NOW card, one filled action, the four links 2 × 2, Needs you, Today.

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | As R11; no orphan link at 390 or 1024 (`home-during-390.png` y 552-596; `-1024` y 595-639). |
| Information hierarchy and usability | 15 | 5 | 15 | NOW card first, one filled action. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | R11's toast-on-the-tab reason is gone (toasts at the top). Still not captured: 768, before a lesson at 1024 and 1280, the daily reading's line. |
| Accessibility | 7 | 4 | 5.6 | No keyboard walk captured. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Attendance page: 91/100 (91.0; R11 91.0, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen only behind the scrim again. The strip's "Schedule" starts at x 272 (its box at 256) while the eyebrow and h1 start at x 288 (`register-network-1280.png` y 114 against y 212-251; R10 N13, lead, `Layout.tsx` unchanged). |
| Information hierarchy and usability | 15 | 5 | 15 | "Two registers need you"; the failed row says "Not saved" and why (y 488-546). |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | "N changes not saved" is still this device's count (R6 Minor 15). |
| Navigation and discoverability | 10 | 4 | 8 | Focus return after a `?session=` sheet in code only; no keyboard walk. |
| Responsive behaviour | 8 | 5 | 8 | From code, as in R11 (the page itself is not captured on a phone; the 375 frames show the sheet over it). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | The row and the sheet use the same failure words (y 528-546 against the sheet's footer). |

### Register sheet: 93/100 (93.0; R11 88.4, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | N4 and N5 fixed and seen (titles on y 123; the blip's lines 22 px apart). But on a phone the header's one line breaks with the separator stranded and the time alone ("· Wed 2 Dec ·" / "07:21", `register-network-coarse-375x812.png` y 58-80; also `register-marking-coarse-375x812.png`), and the same line uses "•" from 640 px and "·" below it (N3). |
| Information hierarchy and usability | 15 | 4 | 12 | Was 4 for R11 N1, which is fixed. New reasons:<br>• a reopened, saved register's one filled action is still "Save the register" (`register-saved-open-1280.png` y 824-868, N4);<br>• a dropped connection is said twice: the amber note at the top and the red alert's "Check the connection" at the foot (N5);<br>• "Discard changes" removes the only copy of unsaved marks in one tap, with no undo, 8 px above Try again on a phone (N6). |
| Animation and interaction (code) | 15 | 5 | 15 | The note appears without animation; nothing new moves. |
| Functional completeness | 15 | 5 | 15 | Was 4. The marks can be seen, checked, changed and sent while the connection is down; the proof lock stays drawn (both network captures). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8 | Was 4. 375 × 812 under a coarse pointer, seen for the first time: 44 px marks, the tap hint without the keyboard half, one-word header buttons, Try again / Save full-width at the thumb (y 701-745 / 752-796), no overflow; a stored Late takes the documented 2 × 2 block (`register-marking-coarse-375x812.png` y 530-600; `AttendanceDrawer.tsx:1264-1265`). |
| Accessibility | 7 | 5 | 7 | The note sits in an always-present `role="status"` (`:1190`), so it is announced when it appears, and its words do not change while Try again sends (`restingSendLabel`). A focus lost to the page during a retry goes back to the Save bar's button (`:822-830`). |
| Performance | 5 | 5 | 5 | A localStorage read per render only while the first read has failed (`:808`). |
| Design consistency | 5 | 5 | 5 | The same words on the page's row, the sheet's footer and the close question. |

### Assignments and grading, incl. video review: 87/100 (87.4; R11 87.4, bar 90)

No C8 change and no capture. Every R11 reason stands:
- no bell-route test for `homework_submitted` (functional 4; `navigation-reachability.test.mjs` still has no case);
- grading at 390 not captured (responsive 4);
- the shared class read still pages through every session (performance 4);
- two tab strips and the eyebrow above the list on a phone (hierarchy 4);
- visual craft not recaptured (4).

### Class page, in-lesson tools, materials: 93/100 (93.4; R11 93.4, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The HUD open, seen for the first time: one line, chips in one rhythm, Absent and Excused with words (`hud-between-1280.png` y 296-536; `hud-second-lesson-1280.png` y 296-604). |
| Information hierarchy and usability | 15 | 5 | 15 | Title, Give points, Open attendance, the HUD line, tabs, Next lessons. |
| Animation and interaction (code) | 15 | 5 | 15 | The meter scales on `dur.page` (420 ms) with `initial={false}`, only while a lesson runs, instant at Off (`LiveEngagementHUD.tsx:265-271`). |
| Functional completeness | 15 | 4 | 12 | R11 N6 fixed across lessons. Inside one lesson the same inversion returns after its tenth minute: a child who took part early turns amber while a child who never did stays neutral (N1). |
| Navigation and discoverability | 10 | 4 | 8 | No "My classes": a class page lights Home (`hud-between-1280.png` y 103). |
| Responsive behaviour | 8 | 4 | 6.4 | Toasts no longer cover the tools tab (code). Still not seen: the selected-tab reveal at 390 (R10 N9), the HUD on a phone. |
| Accessibility | 7 | 5 | 7 | Chips say their state to a screen reader; Absent and Excused say it on screen. |
| Performance | 5 | 5 | 5 | `pointsByChild` is one pass over the day's rows. |
| Design consistency | 5 | 5 | 5 | HUD and register draw Absent and Excused alike, now seen. |

### Teacher navigation: 86/100 (86.0; R11 84.4, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The section strip still starts 32 px left of the page (`register-network-1280.png`; R10 N13, lead). |
| Information hierarchy and usability | 15 | 4 | 12 | No "My classes"; a class page lights Home. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | A42 partly: a class journal's invitation opens its class once 20261202130100 is pasted; a student journal's still opens the bare page; no bell-route test (N7). |
| Navigation and discoverability | 10 | 4 | 8 | "Classes" in the crumb and phone bar, no menu entry (`hud-between-1280.png` y 30). |
| Responsive behaviour | 8 | 5 | 8 | Was 4. Toasts at the top on every width: the tools tab and a sheet's footer are clear (`ui/sonner.tsx:24-26`, code only). |
| Accessibility | 7 | 5 | 7 | One current crumb. |
| Performance | 5 | 4 | 4 | Unchanged (shell observers, per-route measure). |
| Design consistency | 5 | 4 | 4 | "Classes" level without a menu entry. |

### Payroll page: 91/100 (91.0; R11 87.0, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4. One way to draw "Figure unavailable" (y 630, 696); the statement reads calm, Earned's rule the one emphasis. |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 5 | 15 | Nothing animates. |
| Functional completeness | 15 | 4 | 12 | The caption is fixed. The new sentence says "Payroll did not send this month's amounts" over a statement that shows one it did send: Lost income 270.000 ₫ (y 446-467 against y 768; N2). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The unavailable state is still captured at 1280 only; C8-TCH gave the 375 URL, it was not shot. |
| Accessibility | 7 | 4 | 5.6 | The tools tab still peeks 25 px at the right edge (x 1255-1280, y 828-884). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Held badges are outlines now, like the rest of the statement (`bf9c7dae`). |

## 4. R11 findings: state in R12

| R11 finding | State | Evidence |
|---|---|---|
| N1 (Major): a dropped connection hid the marks and the Save bar | **Fixed, seen** | `AttendanceDrawer.tsx:300-301, 1190-1201, 1226-1235, 1307`; `register-network-1280.png`, `register-network-coarse-375x812.png`. The cause is now said twice (new N5). |
| N2: phone toast on the tools tab; desktop toast on a sheet's footer | **Fixed in code (lead), not seen** | `ui/sonner.tsx:20-26`: top-right under `--hec-sticky-top`, across the width below 600 px. No capture shows a toast. |
| N3: "Figure unavailable from 2 scheduled lessons"; two weights | **Fixed, seen** | `TeacherPayroll.tsx:313-316, 457-472`; `payroll-unavailable-1280.png` y 630-719. The description it added over-claims (new N2). |
| N4: header titles at two heights | **Fixed, seen** | `register-blip-1280.png` y 123 (three titles), icons on the title line. |
| N5: the failed footer's lines 33 px apart | **Fixed, seen** | `register-blip-1280.png` y 730 / 752; Discard on its own line (y 791; 375: y 671). Its new place is new N6's concern. |
| N6: the second lesson judged by the first's points | **Fixed, seen** | `liveChip.ts` `pointsByChild`; `hud-second-lesson-1280.png`. The inversion inside one lesson is new N1. |
| N7: the phone register and four fixes unseen | **Mostly fixed** | Coarse pointer real (`c8tch-pointer.ts`); the register at 375 × 812 failed and marking. Still unseen: R10 N9 (Materials at 390), R10 N10 (Journal), the HUD on a phone, payroll at 375, `&fail=server`, the blip or the saved sheet on a phone, any 768, anything in dark mode, any keyboard walk. C8-TCH listed URLs for most of them; they were not shot. |

### Older findings carried

| Finding | State | Evidence |
|---|---|---|
| R10 N13: section strip 32 px left of the page | **Not fixed (lead)** | `Layout.tsx` unchanged in C8; seen in `register-network-1280.png`, `register-blip-1280.png`. |
| R10 N9, N10 | **Fixed in code, still not seen** | No capture. |
| R8 N7: sonner's 400 ms entrance with height | **Not fixed** | Only the position changed. |
| R6 Minor 15: device draft count | **Not fixed** | Unchanged. |
| R6 Major 2's bell test; A42 | **Partly** | Route for class journals after the paste (`NotificationBell.tsx:142-147`); student journals not routed; no route test (N7). |
| "My classes" in the menu | **Not done** | `hud-between-1280.png` y 103. |
| Register at 375 × 812 coarse | **Captured** | Seventh-round gap closed. |

### Builders' and the lead's claims checked

| Claim | Holds? |
|---|---|
| C8-TCH N1: rows, marks, search and Save stay; one note; the button named by its label; footer not repeating it | **Yes, seen.** But the footer's alert still names the connection (N5). |
| C8-TCH N1: "`&fail=network` now drops the connection from the failed save on" | **Yes** (`c7tch.ts:130-146`); the note reads "The connection is down" in the capture. |
| C8-TCH N3: one look, a caption that is a sentence, the reason said once | **Yes, seen.** The reason's wording is wider than the data (N2). |
| C8-TCH N4, N5 | **Yes, seen.** |
| C8-TCH N6: "recency only from points created at or after the RUNNING lesson's start" | **Yes**, and seen. It does not cover the same inversion inside one lesson (N1). |
| C8-TCH N7: captures | **The tooling is delivered**; half the listed captures were not taken (above). |
| C8-TCH: "No change to what marks a child present, the save call, the write or the proof lock" | **Yes** (diff). |
| Lead `ed4e8d57`: the proof lock keeps its last answer | **Yes, seen** (the lock beside Lê Minh Châu with the connection down). |
| Lead `ed4e8d57`: the bell opens a journal invitation's class | **For class journals, after the paste.** The migration sends `student_id` and `journal_type` too; the bell reads only `class_id` (N7). |
| Lead `58633df9`: toasts at the top clear of the tab and the footers | **Yes in code**; not captured. |

**Tally.** R11's seven: 5 fixed and seen (N1, N3, N4, N5, N6), 1 fixed in code (N2), 1 mostly (N7). Older: 1 newly done (the 375 coarse capture), 1 partly (A42), 5 open (N13, R8 N7, R6 Minor 15, "My classes", the bell test), 2 fixed in code and still unseen (R10 N9, N10).

## 5. New findings, most severe first

No Blockers. No Majors.

**[Minor] N1. Inside one running lesson, Live engagement still flags the children who took part and leaves the ones who never did neutral.**
- **Evidence:**
  - `liveChip.ts:83`: a child with no point in the running lesson is `none`, a neutral chip with a faint dot (`LiveEngagementHUD.tsx:302, 315`), hint "No activity yet this lesson".
  - `liveChip.ts:85`: a child whose last point in this lesson is over `QUIET_MINUTES` (10) ago is `cold`: the amber warn tint and dot (`:299, 314`).
  - So from a lesson's eleventh minute, a child who answered at minute 2 is amber, and the twelve who have not answered at all look like the calm chips around them. The meter already counts both as not engaged (`:202-205`).
  - `warm` (engaged 5-10 min ago, ink-soft dot) and `none` (faint dot) differ only by a dot's shade; the words are sr-only and in a tooltip.
  - `hud-second-lesson-1280.png` shows one hot chip and thirteen `none` chips 20 minutes in: the fixture gives no child a point 10+ minutes into the lesson, so the amber case is in code only.
- **Why it matters:** the chips exist so a teacher can see whom to bring in. Mid-lesson the amber chips point at the children who already spoke, and the silent ones do not stand out. This is R10 N5 / R11 N6's inversion, inside one lesson instead of across two.
- **Fix (TCH):**
  - Pass the running lesson's start (already computed, `LiveEngagementHUD.tsx:142`) into `liveChip`.
  - Once the lesson has run longer than `QUIET_MINUTES`, a `none` child takes the `cold` look, worded "No points yet this lesson".
  - Give `warm` and `cold` / `none` a visible difference besides a dot's shade (the tint already does it for `cold`; keep `warm` plain, never the same as "not yet").
  - A case in `teacher-pages-c1`: lesson started 20 min ago, child A one point at minute 2, child B none: both quiet, B not calmer than A.
- **Files:** `src/components/teacher/liveChip.ts`, `src/components/teacher/LiveEngagementHUD.tsx`.

**[Minor] N2. Payroll's new sentence says the month's amounts were not sent, over a statement that shows one that was.**
- **Evidence:** `payroll-unavailable-1280.png`: "Payroll did not send this month's amounts; they show here once it does." (y 446-467), then Lost income "270.000 ₫" (y 768). The sentence is added whenever Earned is unavailable (`TeacherPayroll.tsx:428-429`); Earned and Lost income are separate fields of the response (`teacherPayrollView.ts:234, 304`), so this mix is a real state, not only the fixture's.
- **Why it matters:** "Figure unavailable, never a browser price" is kept. But the teacher is told no amounts came, then shown one, and has to guess whether 270.000 ₫ is real. A statement about pay must not contradict itself.
- **Fix (TCH):** name what is missing: "Payroll did not send your earned amount for this month; it shows here once it does." (and, when Projected is missing too, "your earned and projected amounts"). Or use FIN's `WITHHELD` wording if it names the fields. A case in `teacher-pages-c1` with Earned missing and Lost income sent.
- **File:** `src/pages/TeacherPayroll.tsx`.

**[Minor] N3. On a phone, the register's header line breaks into "· Wed 2 Dec ·" and a lone time, though the code says it is one line; desktop and phone use two separators.**
- **Evidence:**
  - `register-network-coarse-375x812.png` y 58-80: "Sunflowers (Tue/Thu evening) · Wed 2 Dec ·" then "07:21" alone; `register-marking-coarse-375x812.png` the same with "06:17".
  - The comment says "One line on a phone: class · Mon 30 Nov · 10:53" (`AttendanceDrawer.tsx:970-975`). "Sunflowers (Tue/Thu evening)" is an ordinary class name, not a long one.
  - From 640 px the same line uses "•" (`:977`; `register-network-1280.png` y 70), below it "·"; the app's other meta lines use "·" (the home: "5 lessons today · 1 cancelled").
- **Why it matters:** it is the first thing under the title every time a teacher opens a register on a phone, and the lesson's start time, the one fact that tells two lessons of a class apart, is the orphan.
- **Fix:** keep the date and time together (`<span className="whitespace-nowrap">Wed 2 Dec · 07:21</span>`), so the line breaks after the class name if it must, never before the time; use "·" at every width.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx` (shared; the lead decides who edits).

**[Minor] N4. A reopened register that is saved and unchanged still offers a filled "Save the register" as its one action.**
- **Evidence:** `register-saved-open-1280.png`: "Lesson held", "The lesson is held. Saved at 08:47 from this device." (y 812-857), and beside it the navy primary "Save the register" (y 824-868). The button is filled and enabled in every state but saving (`AttendanceDrawer.tsx:1396-1407`).
- **Why it matters:** a teacher reopens a register to check it. The badge says done, but the sheet's single strongest element asks for a save, which reads as "something is still pending". On a phone the full-width navy bar is the most prominent thing on the screen. Pressing it re-sends every mark read at opening, so a change someone else made meanwhile can be overwritten for nothing.
- **Fix:** when `registerSaved && unsavedCount === 0 && !failure && !isFutureSession`, draw the button as `variant="outline"` (still 44 px, still the same save). The filled primary is kept for "there is something to send". Capture `c8-register-saved-open` at 375 too.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx`.

**[Minor] N5. With the connection down, the sheet says the connection twice, in two colours, at its two ends.**
- **Evidence:** `register-network-1280.png`: the amber note "The connection is down: … Once the connection is back, Try again sends them." (y 204-268), and the red alert "At 08:45 the save did not go through: No answer came back from the server. Check the connection." (y 826-866), plus the "Not saved" badge (y 734-762). On the phone the note is 4 lines (y 158-266), the alert 2 (y 755-795): about fifty words of failure on one screen. The code means the alert to be "the save's own failure" (`:1183-1189`), but `failureLine` still carries the no-answer cause (`teacherDay.ts` `NO_ANSWER_SENTENCE`).
- **Why it matters:** in class, under pressure, a teacher reads the top and the bottom. Both say the connection, in different words and colours, so it reads as two problems. R10 N1's rule was one failure, said once.
- **Fix:** while `rereadNote` is up and the read got no answer, shorten the alert to the time and the fact ("At 08:45 the save did not go through.") and let the note carry the cause. Keep `role="alert"` on it. A case in `register-draft` section 10.
- **Files:** `src/components/admin/class/AttendanceDrawer.tsx`, `src/lib/copy/teacherDay.ts`.

**[Minor] N6. "Discard changes" deletes the only copy of unsaved marks in one tap, with no confirmation and no undo, and on a phone it now sits 8 px above Try again.**
- **Evidence:**
  - `discardChanges` resets the marks and deletes this device's kept copy at once (`AttendanceDrawer.tsx:755-760`); only a screen reader hears "Changes discarded".
  - C8 moved it onto its own line directly above the primary: `register-network-coarse-375x812.png` Discard's 44 px box y 649-693, Try again y 701-745.
  - With the connection down, the note itself says those marks exist only "on this device".
- **Why it matters:** the house rule is a named confirmation for anything destructive. A slip of the thumb while reaching for Try again loses every changed mark of the lesson, with the class in front of the teacher and no way back.
- **Fix:** keep one tap, add an undo. After a discard, the same line reads "Changes discarded. Undo" for 10 s, restoring the marks and the kept copy (hold the previous `attendance` and draft in a ref). Or ask once, naming the count ("Discard 2 changed marks?"), with Keep focused. Also put 12-16 px between the link's box and the button on a phone.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx`.

**[Minor] N7. The journal invitation's route covers class journals only, waits on a paste, and nothing tests the bell's routes.**
- **Evidence:**
  - `NotificationBell.tsx:142-147` routes on `metadata.class_id` only.
  - The migration adds `student_id` and `journal_type` as well (`20261202130100:37-38, 47`). A student journal is saved with `student_id` and no `class_id` (`JournalEditor.tsx:143-147`), so its invitation still opens the bare Journal page.
  - Until the owner pastes the migration, every invitation does.
  - `navigation-reachability.test.mjs` has no `homework_submitted` or `journal_collaboration` case; `journal-invitation.test.mjs` tests the SQL, not the route.
- **Why it matters:** the bell is how a teacher learns a colleague shared a journal. For a child's journal it still lands on a page where the teacher has to find the child themselves.
- **Fix (lead):**
  - When `journal_type === "student"` and `student_id` is set, open `/teacher/journal?student=<id>` and have `TeacherJournalViewEnhanced` select that child on the Student tab, as it does for `?class=`.
  - Add the two bell routes to `navigation-reachability.test.mjs`.
  - List 20261202130100 in the owner's paste order.
- **Files:** `src/components/NotificationBell.tsx`, `src/components/teacher/TeacherJournalViewEnhanced.tsx`, `scripts/pgtest/navigation-reachability.test.mjs`.

## 6. What is genuinely good and must not be lost

- **A failed re-read is a note, not a page.** `isError && !!data` keeps the register usable offline. The note names the button by the label it wears and does not change its words under a retry. The first read's error says when marks are kept (`AttendanceDrawer.tsx:295-301, 786-818`).
- **"The connection" only when nothing answered.** A pure, tested rule over the browsers' own fetch words; anything with a code is never blamed on the Wi-Fi (`readGotNoAnswer`).
- **The proof lock trusts its last answer.** The screen no longer shows a locked child as unlocked while the server refuses the mark.
- **The phone register under a real coarse pointer:** 44 px marks, the right hint, one-word header buttons, the primary at the thumb, names whole (the three-line name in both 375 frames).
- **Live engagement tells the truth between lessons and across lessons**, and draws Absent and Excused as the register does, with words.
- **Payroll's unavailable state is one quiet style**, its caption a real sentence, the statement's one emphasis kept on Earned.
- **Toasts moved to the one place nothing works:** the top, under the measured header, on every width.
- **The register's save, its batch and the proof check are untouched**, and the suite renders the sheet with the connection dropped (`register-draft.test.mjs` section 10).

## 7. What I could not judge and why

- **Motion:** from code only (reduced motion is forced).
- **A toast at the top:** no capture shows one, on any width.
- **N1's amber case:** the fixture has no child whose last point in the running lesson is over 10 minutes old.
- **Dark mode:** no dark capture again (the amber note uses `hec-warn-tint` / `hec-warn/30` tokens, so it should hold, but it is unseen).
- **Keyboard walks:** the home, the attendance page, the register.
- **R10 N9 and N10, the HUD on a phone, payroll at 375, `&fail=server`, 768, the home before a lesson at 1024 and 1280:** not captured.
- **Grading and the video review:** no change, no capture.
- **The deployed candidate:** not opened.

## 8. What would raise each score to its bar

- **Home (95, now 97.0): passes.** To hold it: capture 768 and before a lesson at 1024 and 1280 (responsive 5): 98.6; a keyboard walk (accessibility 5): 100.
- **Attendance page (95, now 91.0):** N13 fixed and the page recaptured uncovered (craft 5); the device count checked against the server (functional 5); a keyboard walk with the focus return (navigation 5): 100.
- **Register (95, now 93.0):** N3 (craft 5): 97.0; N4, N5 and N6 (hierarchy 5): 100.
- **Grading (90, now 87.4):** the bell-route test (functional 5) and a 390 capture with the 44 px tab (responsive 5): about 92.
- **Class page (90, now 93.4): passes.** To hold it: N1 (functional 5): 96.4; "My classes" (navigation 5): 98.4; R10 N9 and the HUD seen at 390 (responsive 5): 100.
- **Navigation (90, now 86.0):** "My classes" lit on a class page (hierarchy 5, discoverability 5): 91.0, past the bar; N13 (craft 5): 95.0; N7 (functional 5): 98.0.
- **Payroll (90, now 91.0): passes.** To hold it: N2 (functional 5): 94.0; the unavailable state captured at 375 (responsive 5): 95.6; the tools tab not peeking (accessibility 5): 97.
