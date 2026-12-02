# R13-TEACHER: the teacher portal, round 13 (after C9)

Reviewer: independent, read-only. I built none of this and wrote none of the earlier reviews.

- **Code read** at HEAD `49a3cd82` (main). Candidate `d8889138`, deployed at https://2aff4651.happy-class-mate.pages.dev (not opened: judged from the repo and the captures).
- **Diffs read:**
  - the C9 teacher merge `76022c18` (`aurelia/c9-tch`: `AttendanceDrawer.tsx`, `teacherDay.ts`, `liveChip.ts`, `LiveEngagementHUD.tsx`, `copy/teacherPayroll.ts` (new), `TeacherPayroll.tsx`, `c7tch.ts`, `bell-routes-render.mjs` (new), `register-draft`, `teacher-pages-c1`, `navigation-reachability`);
  - the lead's `0adbf6b2` (`journalInvitationRoute.ts`, the bell's route, `TeacherJournalViewEnhanced.tsx` `?student=`), `74fba72d` (the bell's teacher filter), `19d89a87` (the section strip in the page's column, `Layout.tsx`), `f65b7386` (toasts on the 200 ms token), `0a9d5ada` and `a374c20b` (Motion Off in CSS, the press at Off), `bffc5361` (`TextLink`'s arrow an icon).
- **Screenshots looked at, every one I rely on** (`r13\teacher\` unless said):
  - `c9-register-discard-reset-1-1280`, `-pointer-coarse-reset-1-375x812`, `-theme-dark-reset-1-1280`;
  - `c7-register-failed-reset-1-1280`, `-read-ok-reset-1-1280`, `-fail-server-reset-1-1280`, `-fail-server-pointer-coarse-reset-1-375x812`, `-pointer-coarse-reset-1-375x812`, `-pointer-coarse-theme-dark-reset-1-375x812`, `-theme-dark-reset-1-1280`;
  - `c8-register-saved-open-reset-1-1280`, `-pointer-coarse-reset-1-375x812`, `-pointer-coarse-reset-1-768x1024`; `c8-register-marking-pointer-coarse-reset-1-375x812`;
  - `c9-hud-quiet-1280`, `-pointer-coarse-390x844`, `-theme-dark-1280`; `c8-hud-between-pointer-coarse-390x844`; `c8-hud-second-lesson-pointer-coarse-390x844`;
  - `c7-teacher-payroll-unavailable-1280`, `-pointer-coarse-375x812`, `-pointer-coarse-768x1024`, `-theme-dark-1280`;
  - `c7-home-links-before-1280`, `-before-1024x768`, `-during-pointer-coarse-768x1024`;
  - `c6-journal-class-note-1280`, `-pointer-coarse-390x844`; `c6-class-materials-pointer-coarse-390x844`;
  - outside my folder, for the strip on a reading page: `r13\li\c9-list-1280.png`;
  - before: R12's frames as R12 describes them (`r12\teacher\register-network-*`, `register-saved-open-1280`, `hud-*`, `payroll-unavailable-1280`).
- **Measured, not eyeballed,** where a finding rests on a few pixels: three PNGs read pixel by pixel (System.Drawing into my scratchpad; nothing in the repo touched). Numbers are given where used.
- **Conditions:** made-up data; reduced motion forced. A 375 / 390 image is a phone frame inside a 520 px image (viewport x 74-448 / 65-455); 768 and 1024 frames are the full image. The fixture's odd times (a lesson 11:09-12:39 "saved at 13:39") are the fixture's. On the class page at 390 the phone bar repeats the class name over the h1 because the fixture's id `cls-c1-sun` is not id-shaped (`Layout.tsx:219-222` names the level above only for an id-shaped address; `c7-class-uuid` exists for that): the fixture's, not the page's.
- **What I did not run:** no tsc, vite, tests or dev server; git read-only.
- **Motion is judged from code, not seen.**

## 1. Verdict

| Interface | R12 | R13 | Bar | Result |
|---|---|---|---|---|
| Teacher home | 97 (97.0) | **99** (98.6) | 95 | PASS |
| Attendance page | 91 (91.0) | **91** (91.0) | 95 | NEEDS REFINEMENT |
| Register sheet | 93 (93.0) | **94** (94.0) | 95 | NEEDS REFINEMENT |
| Assignments and grading, incl. video review | 87 (87.4) | **90** (90.4) | 90 | PASS (on a test, not a capture) |
| Class page, in-lesson tools, materials | 93 (93.4) | **90** (90.4) | 90 | PASS (down 3) |
| Teacher navigation | 86 (86.0) | **86** (86.0) | 90 | NEEDS REFINEMENT |
| Payroll page | 91 (91.0) | **94** (94.0) | 90 | PASS |

No Blocker, no Major. Ten Minors (N1-N10). All seven R12 Minors are fixed as R12 worded them, six of them seen; two of the fixes brought a new problem with them (N1/N6 from the Live engagement rule, N3 from the discard question).

### What C9 and the lead got right, checked in code and seen where captured

- **R12 N6 is fixed and seen.** "Discard changes" now asks, naming the count: "Discard your 2 changes?" with "Keep my changes" filled, focused and on the safe side (`c9-register-discard-reset-1-1280.png` dialog y 340-560, Keep x 712-871 with its focus ring; 375: Keep on top y 433-479, Discard y 487-529). The link is soft ink and underlined, 16 px clear of the button on a phone (`c8-register-marking-...-375x812.png` link y 714, Save y 752). After a discard the focus goes to the first mark, never Save (`AttendanceDrawer.tsx:1548-1556`). `discardChanges` itself is unchanged; nothing is written.
- **R12 N5 is fixed and seen.** With the connection dropped the alert says only "At 13:39 the save did not go through." (`c7-register-failed-reset-1-1280.png` y 857; 375 one line, y 785); the word "connection" is in the amber note only. A blip without the note keeps the cause in the alert (`-read-ok-` y 836-857), and the server's own words are still said in full (`-fail-server-` y 836-857). `failureLine`'s new branch is narrow (no answer AND the note up), `teacherDay.ts:115-124`.
- **R12 N4 is fixed and seen.** A held, unchanged register's Save is an outline at 1280, 768 and 375 (`c8-register-saved-open-*`: x 1064-1256 y 824-868; 768 y 948-992; 375 y 752-796); one change and it is filled again (`nothingToSend`, `:814`).
- **R12 N3 is fixed and seen.** One separator at every width ("· Wednesday 2 December · 11:09" at 1280 y 70), and on a phone the date and time stay together on the second line: "Sunflowers (Tue/Thu evening) ·" / "Wed 2 Dec · 10:51" in every 375 frame (y 58 / 80).
- **R12 N2 is fixed and seen.** The sentence names what is missing: "Payroll did not send your earned amount or the amount of your scheduled lessons for this month, so the projected total is unavailable too; they show here once it does." over a Lost income that was sent (`c7-teacher-payroll-unavailable-1280.png` y 446-489 against 270.000 ₫ y 790; dark, 768 and 375 the same). `payrollMissingSentence` is pure and covers every mix.
- **R12 N1 is fixed as R12 asked.** Past ten minutes into the lesson a child with no point yet is quiet like a child whose last point is that old, and "never" is a ring while "a while ago" is a filled dot (`liveChip.ts:96-102`, `LiveEngagementHUD.tsx:315-331`; `c9-hud-quiet-1280.png` y 410-566). The rule now reaches children nobody has marked (new N1) and makes amber the resting colour of the panel (new N6).
- **R12 N7 is fixed for the case named (lead).** The bell shows a child's journal invitation to the person invited (`NotificationBell.tsx:78-82`) and opens `/teacher/journal?student=<id>`, which selects that child (`journalInvitationRoute.ts`, `TeacherJournalViewEnhanced.tsx:87-107`). The bell's routes are now clicked in jsdom (`bell-routes-render.mjs`: class journal, child's journal, submitted homework). 20261202130100 is pasted (KNOWN_ISSUES A42). One case still leads nowhere (new N7).
- **R10 N13 is fixed on workspace pages and seen (lead).** The strip's box and the h1 share x 288 on the Attendance page and the Journal at 1280 (`c9-register-discard-reset-1-1280.png` y 114 against y 212-251; `c6-journal-class-note-1280.png` y 114 against y 212-251) and x 97 at 390. Reading-width pages under the same strip are still off (new N5).
- **R10 N10 is fixed and seen.** The Journal's class picker is said once, with "Chosen by the link that opened this page." under it (`c6-journal-class-note-1280.png` y 489-551).
- **R8 N7 is mostly fixed (lead).** A toast now moves in 200 ms (`index.css` `[data-sonner-toast]`, sonner's own rules are `:where()`), Off and reduced motion still zero it (`!important` blocks above). Its height still transitions (new N10).
- **Motion Off is honoured in CSS (lead).** `html[data-hec-motion=off]` zeroes every `--hec-motion-*`, every element's animation and transition, spinners, and the kit button's press (`index.css`, `button.tsx`).
- **The captures C8-TCH listed are taken:** 768 (three), dark (five), the home before a lesson at 1024 and 1280, the HUD at 390, payroll at 375, `&fail=server`, the Journal, Materials at 390.
- **No rule moved.** The diff to the register is presentation, a question and copy: `mark-attendance`'s invoke, the batch, what marks a child present and the proof lock are as they were (`AttendanceDrawer.tsx:355-423` untouched).

### Why the rest does not pass

1. **Register (94.0, bar 95):** a refusal from the server is still offered as something Try again will fix, in bold, above the server's own "ask an administrator" (N2, seen for the first time); the new discard question can come back by itself after a re-read (N3, code); and the question enters at 420 ms, the shell's dialog speed, not the contract's 280 (N10).
2. **Attendance page (91.0):** still never captured uncovered; "N changes not saved" is still this device's count.
3. **Navigation (86.0):** still no "My classes"; the strip is 48 px left of every reading-width page in Class notes & reports and the crumb's link sits 11 px high on a touch tablet (N5); a child's journal invitation for a child outside the teacher's classes lands on "Choose a student" with nothing said (N7); two tab strips drawn two ways (N8).
4. **Class page (90.4, passes by 0.4):** the Live engagement rule now calls an unmarked child quiet (N1) and paints most of a class amber most of a lesson (N6); R10 N9 is seen for the first time and is not fixed (N4).

## 2. Checks carried from R12

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | "Saved" and the toast only in `onSuccess` (`AttendanceDrawer.tsx:384-406`); unchanged. |
| A failure said once, with its retry in reach | **Yes for a dropped connection; no for a refusal** | The connection is said once now (N5 fixed). A refusal is said in the alert and contradicted by the bold sentence above it (new N2). |
| The register and proof (AGENTS.md) | **Unchanged** | The lock beside Lê Minh Châu in every register frame (1280 y 611 / 531; 375 y 352 / 473); no call, rule or write moved. |
| Destructive actions behind a named confirmation | **Yes, new** | "Discard your 2 changes?", the count in the title and the button, Keep focused (`c9-register-discard-*`). |
| Absent red with its word | **Yes** | HUD `c9-hud-quiet-1280.png` y 566; register 375 y 468 / 477. |
| Teacher motion within 200 ms on repeated tasks | **Yes for the sheet and toasts; the new question is 420 ms** | Sheet 200 ms both ways (`AttendanceDrawer.tsx:985`); toasts 200 ms (`index.css`); dialogs `animate-hec-in` = `--hec-dur-3` 420 ms (N10). |
| Money never animated, truncated or invented | **Yes** | Payroll: nothing animates; the unavailable figures are words; the sentence names only what is missing. |
| Class and lesson context on every link | **Yes, with one dead end** | The bell's three routes clicked in jsdom; a child outside the teacher's classes is not selected and nothing says why (N7). |
| Dark mode | **Holds, seen for the first time** | Five dark frames: the amber note, the danger alert, the question's dialog, the HUD chips and the payroll statement keep their contrast. Excused in dark is a near-black chip on a dark card, readable by its border and word (`c9-hud-quiet-theme-dark-1280.png` y 566). |

## 3. Scores

### Teacher home: 99/100 (98.6; R12 97.0, bar 95) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Before a lesson: NEXT card, four links on one line at 1280 and 2 × 2 at 1024, Needs you aside, Today (`c7-home-links-before-1280.png`, `-1024x768.png`). A nit only: "Open attendance →" is said twice on that first screen, in Needs you (y 430) and over Today (y 630). |
| Information hierarchy and usability | 15 | 5 | 15 | NEXT says when the register opens ("The register opens at 13:51, 5 minutes after the lesson starts.", y 472); no filled action while there is nothing to do yet. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8 | Was 4. 768 during, 1024 and 1280 before, all seen: one filled action, links 2 × 2 at 768 and 1024, no overflow, the Today links stack at 768 (`-during-...-768x1024.png` y 829 / 881). The daily reading's line is still not captured. |
| Accessibility | 7 | 4 | 5.6 | No keyboard walk captured. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Attendance page: 91/100 (91.0; R12 91.0, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R10 N13 is fixed here and seen through the scrim: the strip's box and the h1 at x 288 (`c9-register-discard-reset-1-1280.png` y 114 / 251). R12's condition for 5 was the page captured uncovered; it still is not (every frame has the sheet over its right half). |
| Information hierarchy and usability | 15 | 5 | 15 | "Two registers need you"; the failed row says "Not saved" and why. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | "N changes not saved" is still this device's count (R6 Minor 15). |
| Navigation and discoverability | 10 | 4 | 8 | No keyboard walk with the focus return. |
| Responsive behaviour | 8 | 5 | 8 | From code (the page itself is not captured on a phone). |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Register sheet: 94/100 (94.0; R12 93.0, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4. N3 fixed and seen in seven 375 frames; one "·" at 1280. The question is one card, serif title, two buttons of the right weights, in light and dark (`c9-register-discard-*`). A nit: the refusal alert leaves "it." alone on its last line at 375 (`-fail-server-...-375x812.png` y 785; the alert has no `text-pretty`), folded into N2's fix. |
| Information hierarchy and usability | 15 | 4 | 12 | R12's three reasons are fixed and seen (N4 outline Save, N5 the cause said once, N6 the question). New: after a refusal, the bold sentence "Your marks are still here. Try again sends them again." and the filled Try again stand above the server's "Please ask an administrator to change it." (N2). |
| Animation and interaction (code) | 15 | 4 | 12 | Was 5. The question's open state is `confirmDiscard && unsavedCount > 0` (`:1538`): a re-read that empties the count closes it without resetting `confirmDiscard`, so the next mark tapped reopens it unasked (N3). It enters at 420 ms, not the contract's 280 (N10). |
| Functional completeness | 15 | 5 | 15 | The marks can be sent, discarded only after a named question, and kept on the device. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8 | 375, 768 and 1280, light and dark, coarse pointer: 44 px marks, the tap hint without its keyboard half at 375 and 768, the question's buttons full width with Keep on top at 375. |
| Accessibility | 7 | 5 | 7 | The question focuses Keep; Escape and X keep; after a discard the focus lands on the first mark (`:1548-1556`); the alert keeps `role="alert"`. |
| Performance | 5 | 5 | 5 | Nothing new per render beyond a pure string helper. |
| Design consistency | 5 | 5 | 5 | The question uses `destructive-quiet`, the system's named-destructive look. |

### Assignments and grading, incl. video review: 90/100 (90.4; R12 87.4, bar 90) - PASS, on a test

No C9 change to the grading files and no capture since R11. The one R12 reason that moved: the bell's `homework_submitted` route is now clicked in jsdom and must open `/teacher/assignments?tab=grade&class=<id>&submission=<id>` (`bell-routes-render.mjs`, asserted in `navigation-reachability.test.mjs`), which the grading page reads (`teacherPageContext.ts:236`). Functional 4 -> 5. Every other R11/R12 reason stands: grading at 390 not captured (responsive 4); the shared class read still pages through every session (performance 4); two tab strips and the eyebrow above the list on a phone (hierarchy 4); visual craft not recaptured (4). The pass rests on that test: this area has not been seen for two rounds.

### Class page, in-lesson tools, materials: 90/100 (90.4; R12 93.4, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The HUD at 390 seen for the first time: chips 44 px, names whole (the three-part name wraps inside its chip, `c8-hud-between-...-390x844.png` y 770-822). A nit: on a phone "Hide the children" wraps under the heading and its label starts 12 px right of the heading and the sentence (x 126 against 114; its `px-3`). |
| Information hierarchy and usability | 15 | 4 | 12 | Was 5. Twenty minutes into a lesson 12 of 14 chips are amber (`c9-hud-quiet-1280.png` y 388-587), 13 of 14 at 390 (`c8-hud-second-lesson-...-390x844.png`); in name order, "never" and "a while ago" differ by an 8 px ring or dot, and the meter is danger red, Absent's colour on the same panel (N6). |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged; the meter on `dur.page`, `initial={false}`, instant at Off. |
| Functional completeness | 15 | 4 | 12 | R12 N1 fixed. New reason: a child nobody has marked yet turns amber "quiet" after minute ten, although the meter right above does not count them (N1). |
| Navigation and discoverability | 10 | 4 | 8 | No "My classes": a class page lights Home (`c9-hud-quiet-1280.png` y 103; deliberate since R4, `navSections.ts:62-63`). |
| Responsive behaviour | 8 | 4 | 6.4 | R10 N9 seen for the first time and not fixed: the selected "Materials" tab is still under the strip's fade at 390 (N4). |
| Accessibility | 7 | 5 | 7 | Chips say their state to a screen reader; Absent and Excused say it on screen. |
| Performance | 5 | 5 | 5 | `minutesIntoLesson` comes with the query's answer; no new read. |
| Design consistency | 5 | 5 | 5 | HUD and register draw Absent and Excused alike. |

### Teacher navigation: 86/100 (86.0; R12 86.0, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | R10 N13 fixed on workspace pages. On the reading-width pages of the same section the strip now starts 48 px LEFT of the h1 (`r13\li\c9-list-1280.png`: strip box x 288, h1 x 336); on a touch tablet the crumb's link sits 11 px above the current page (N5). |
| Information hierarchy and usability | 15 | 4 | 12 | No "My classes"; a class page lights Home. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | R12 N7 done for the teacher who teaches the child; a child outside the teacher's classes lands on "Choose a student" with the id in the address and nothing said (N7). |
| Navigation and discoverability | 10 | 4 | 8 | "Classes" in the crumb and the phone bar, no menu entry. |
| Responsive behaviour | 8 | 5 | 8 | The strip at 390 starts with the page (x 97). |
| Accessibility | 7 | 5 | 7 | One current crumb; the strip's `aria-current`. |
| Performance | 5 | 4 | 4 | Unchanged (shell observers, per-route measure). |
| Design consistency | 5 | 4 | 4 | The section strip and the page's own tabs are two looks on one page: labels 16 px vs 4 px in, inactive weight regular vs medium, one fades at its edge and one cuts a label (N8). |

### Payroll page: 94/100 (94.0; R12 91.0, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Calm statement; one emphasis on Earned; light and dark alike (`-theme-dark-1280.png`). |
| Information hierarchy and usability | 15 | 5 | 15 | The missing sentence sits once, under the statement's title. |
| Animation and interaction (code) | 15 | 5 | 15 | Nothing animates. |
| Functional completeness | 15 | 5 | 15 | Was 4. R12 N2 fixed: the sentence names Earned and the scheduled amount, never Lost income, which was sent (y 446-489 against y 790). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | Now captured at 375 and 768. At 768 "Projected for the month" breaks "Figure / unavailable" over two lines while Earned's stays on one (y 730 / 756 against y 664); the 375 frame stops at Hours (y 764), so Earned, the figure the page is for, is under the first screen there and is not seen (N9). |
| Accessibility | 7 | 4 | 5.6 | The tools tab peeks 24 px at the right edge (x 1255-1280, y 828-884): a deliberate trade-off over money pages (`ClassroomToolsLauncher.tsx:150-156`, R7 N4), but a 24 px target on a touch screen. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Held badges outlines; `TextLink`'s arrow is now the icon the rows use (`bffc5361`, y 862). |

## 4. R12 findings: state in R13

| R12 finding | State | Evidence |
|---|---|---|
| N1: inside one lesson, the takers flagged and the silent left neutral | **Fixed as asked, seen; two consequences** | `liveChip.ts:96-102`, `LiveEngagementHUD.tsx:315-331`; `c9-hud-quiet-1280.png`, `-390x844`, dark. The rule reaches unmarked children (new N1) and makes amber the panel's resting colour (new N6). |
| N2: payroll's sentence over-claimed | **Fixed, seen** | `copy/teacherPayroll.ts`; `c7-teacher-payroll-unavailable-*` (1280, 768, 375, dark) y 446-489. |
| N3: the phone header's broken line and two separators | **Fixed, seen** | `AttendanceDrawer.tsx:1003-1010`; every 375 frame y 58 / 80; 1280 y 70. |
| N4: a saved register's filled Save | **Fixed, seen** | `:814`, `:1442`; `c8-register-saved-open-*` at 1280, 768, 375. |
| N5: the connection said twice | **Fixed, seen** | `teacherDay.ts:111-124`, `AttendanceDrawer.tsx:832`; `c7-register-failed-reset-1-1280.png` y 857, 375 y 785; blip and server words unchanged. |
| N6: one-tap Discard 8 px above Try again | **Fixed, seen; one defect in the new question** | `:770-780`, `:1428`, `:1533-1570`; `c9-register-discard-*` (1280, 375, dark); 16 px at 375. The open state can outlive its question (new N3). |
| N7: the journal invitation's route | **Fixed for a child the teacher teaches (lead)** | `journalInvitationRoute.ts`; `NotificationBell.tsx:78-82`; `TeacherJournalViewEnhanced.tsx:87-107`; clicked in `bell-routes-render.mjs`; 20261202130100 pasted (KNOWN_ISSUES A42). A child outside the teacher's classes: new N7. |

### Older findings carried

| Finding | State | Evidence |
|---|---|---|
| R10 N13: section strip 32 px left of the page | **Fixed on workspace pages, seen; not on reading pages** | `Layout.tsx:742`; Attendance and Journal at x 288 (1280) and x 97 (390). Lesson reports: strip x 288, h1 x 336 (`r13\li\c9-list-1280.png`); new N5. |
| R10 N9: Materials under the strip's fade at 390 | **Seen for the first time: not fixed** | `c6-class-materials-pointer-coarse-390x844.png`; new N4. |
| R10 N10: the Journal's class picker said twice | **Fixed, seen** | `c6-journal-class-note-1280.png` y 470-551; 390 y 425-507. |
| R8 N7: sonner's 400 ms entrance with height | **Mostly fixed (lead)** | 200 ms for all four properties (`index.css` `[data-sonner-toast]`); R8 asked for none on height (new N10). No capture shows a toast. |
| R6 Minor 15: device draft count | **Not fixed** | Unchanged. |
| R6 Major 2's bell test; A42 | **Done** | The bell's journal (class and child) and homework routes clicked in jsdom; migration pasted. |
| "My classes" in the menu | **Not done** | A class page lights Home (`c9-hud-quiet-1280.png` y 103), deliberately (`navSections.ts:62-63`). |
| Payroll's peeking tools tab | **Unchanged, deliberate** | `ClassroomToolsLauncher.tsx:150-156` (R7 N4). |
| Capture gaps (R12 section 7) | **Mostly closed** | 768, dark, the home before a lesson, the HUD on a phone, payroll at 375, `&fail=server`, the Journal, Materials at 390 are shot. Still not: any keyboard walk, grading, a toast, the attendance page uncovered, the daily reading's line, Earned at 375. |

### Builders' and the lead's claims checked

| Claim | Holds? |
|---|---|
| C9-TCH N6: one tap asks, naming the count; Keep focused and what Escape / X do; focus after a discard on the first mark; 16 px on a phone | **Yes, seen and in code.** The question can come back by itself (N3). |
| C9-TCH N4: outline Save when nothing is to send; filled again after one change | **Yes, seen** at three widths. |
| C9-TCH N5: "connection" in one element of the sheet | **Yes, seen** (1280 and 375). |
| C9-TCH N1: past ten minutes a child with no point is quiet; a ring for "never" | **Yes.** The claim's own rule is what N1 and N6 below are about. |
| C9-TCH N2: "with Earned missing and Lost income sent (the captured state)" the sentence reads "Payroll did not send your earned amount for this month, so …" | **The code is right; the account of the capture is not.** The captured state also lacks the scheduled amount, and the frame reads "your earned amount or the amount of your scheduled lessons" (y 446-467), which is the right sentence for it. |
| C9-TCH N3: no line starts with "·", the time never alone | **Yes, seen.** |
| C9-TCH N7: the bell clicked in jsdom; a child's invitation hidden by the class filter | **Yes**; the lead's `74fba72d` took the filter line as proposed. |
| C9-TCH: "No rpc, write, calculation, permission, migration or edge function changed" | **Yes** (diff). |
| Lead `19d89a87`: "the first tab and the h1 both at x 288 at 1280" | **On the Journal and the Attendance page, yes.** Not on the reading-width pages of the same section (N5). |
| Lead `f65b7386`: toasts in 200 ms | **Yes in code**; height included (N10). |
| Lead `0a9d5ada`, `a374c20b`: Off stills spinners, durations, CSS entrances, the press | **Yes in code.** |
| Lead `bffc5361`: one arrow form | **Yes**, seen on payroll (y 862) and the home (y 430, 630). |

**Tally.** R12's seven: 6 fixed and seen (N1-N6), 1 fixed for its case (N7). Older: 2 newly done (R10 N10 seen; the bell test and A42), 2 partly (R10 N13, R8 N7), 1 seen and not fixed (R10 N9), 3 open (R6 Minor 15, "My classes", the peeking tab by design).

## 5. New findings, most severe first

No Blockers. No Majors.

**[Minor] N1. A child nobody has marked yet turns amber "quiet" after a lesson's tenth minute, while the meter right above leaves the same child out.**
- **Evidence:**
  - `liveChip.ts:91-102`: Absent and Excused are read from `attendance`; a child with no attendance row (the register not taken) falls through to the running branch, and with no point and `minutesIntoLesson > 10` gets `cold`, the amber tint, hint "No points yet this lesson".
  - `LiveEngagementHUD.tsx:200-217`: the meter counts Present and Late only ("a child not marked yet is not counted", `:202`) and says "No child is marked here yet." when none is (`:267`). Attendance is the running lesson's (`:127-137`).
  - The register opens five minutes after the start and is often saved late (the attendance page's own "1 finished, not marked", `c7-register-failed-reset-1-1280.png` y 366). From minute 11 until it is saved, every chip is amber under a sentence that says no child is marked; a child who is absent but not marked yet is drawn as a quiet child to bring in.
  - Before C9 such a child was `none`, neutral: this is new with the R12 N1 fix. In code only: every captured lesson has its marks.
- **Why it matters:** one panel says two things about the same children, and the amber points the teacher at children who may not be in the room.
- **Fix (TCH):** the quiet look for "no point yet" only for a child who is here (Present / Late, the meter's `isHere`, `LiveEngagementHUD.tsx:55`; move it into `liveChip.ts` so both read one rule). An unmarked child keeps the soft ring with the hint "Not marked yet · no points yet this lesson". Cases in `teacher-pages-c1`: 20 min in, attendance null, no point: not `cold`; Present, no point: `cold`.
- **Files:** `src/components/teacher/liveChip.ts`, `src/components/teacher/LiveEngagementHUD.tsx`.

**[Minor] N2. After the server refuses a register, the sheet still says in bold that Try again will send the marks, and the filled Try again is the one action, above the server's own next step.**
- **Evidence:**
  - `c7-register-failed-fail-server-reset-1-1280.png`: "Your marks are still here. Try again sends them again." in bold ink (y 730), the filled "Try again" (y 769-813), then the alert "At 13:41 the server said: This lesson is more than a week old. Please ask an administrator to change it." (y 836-857).
  - The phone: the footer takes y 497-812 of 812 (39 % of the screen), the reason comes after the button (y 742-785) and ends with "it." alone (`-fail-server-...-375x812.png`).
  - Code: that sentence follows every failure (`AttendanceDrawer.tsx:1388-1389`), the button is the filled "Try again" for every failure (`:810`, `:1437-1446`), and the page's row says "Open and try again" for every failed save (`teacherDay.ts:236-242`). `saveFailureOf` records whose words they are, not whether sending again can help.
  - Reach: the captured sentence (`mark-attendance/index.ts:250-266`) cannot reach a teacher through the 24-hour register window (`registerWindow.ts`): the fixture's choice of message. The footer is the same for refusals that do: a lesson cancelled while the sheet is open (409 "cancelled lessons must remain Excused"), the proof lock raised by the trigger (409), and on this shared sheet an admin's old billed lesson ("… Open the class's Past Attendance to give the reason.", `moneyGuard.ts:221-226`).
- **Why it matters:** the server has said no and named the way forward; the sheet's strongest words and only filled button say "press me". The teacher presses, gets the same refusal, and the attendance page keeps asking to "Open and try again".
- **Fix:** carry `refused` beside `fromServer` (an HTTP 4xx answer other than 401, 408 and 429: the server's decision, not a fault) through `saveError` / `setOutcome`. For a refusal: the sentence "The server did not take these marks. They are still here; why is below."; the alert placed before the link and the button, with `text-pretty`; Try again kept but `variant="outline"`; the row's action "Open the register", not "Open and try again". A case in `register-draft` with `&fail=server`, and capture it at 375.
- **Files:** `src/components/admin/class/AttendanceDrawer.tsx` (shared; the lead decides who edits), `src/lib/copy/teacherDay.ts`.

**[Minor] N3. The new discard question can come back by itself: a re-read that empties the change count closes it without resetting it, and the next mark tapped opens it again.**
- **Evidence (code, not seen):**
  - `AttendanceDrawer.tsx:1537-1539`: `open={confirmDiscard && unsavedCount > 0}`; `confirmDiscard` is reset only by Keep, Discard, or Radix's own close request (`onOpenChange`). A change of the `open` prop does not call `onOpenChange`.
  - The count can fall to 0 while the question is up: the register re-reads after a failed save (`void refetchStudents()`, `:420`), and `restoreDraft` lets the server's marks win (`:712`). That is the no-answer case the note above is about, when the save did reach the server and only its answer was lost. The proof map's effect can also put a refused kept mark back (`:736-752`).
  - Then the question vanishes (focus returns to the link, which is no longer rendered), `confirmDiscard` stays true, and the next mark the teacher taps (count 1) opens "Discard your change?" unasked, focus on Keep.
- **Why it matters:** a destructive question appearing on its own while the teacher marks a child in front of the class. Keep is focused, so nothing is lost by default, but the tap that opened it was meant for a child's mark.
- **Fix:** `open={confirmDiscard}`, and an effect that, when `confirmDiscard && unsavedCount === 0`, sets it false and focuses the first mark (`firstMark()`). A rendered case in `register-draft` section 11: open the question, re-read with the server holding the screen's marks, tap a mark: no question.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx`.

**[Minor] N4. R10 N9 is not fixed: at 390 the selected "Materials" tab is still under the strip's fade.**
- **Evidence:** `c6-class-materials-pointer-coarse-390x844.png`, measured: the darkest pixel of "Materials" is 34 (0-255) over x 350-400 and 123 over x 400-412, so its last letters are washed out; its brass underline (y 601-602) is rgb(116,86,26) to x 390 and fades to rgb(218,207,187) at x 413. The strip is not scrolled (Calendar starts at x 98).
- **Cause:** the step that scrolls the selected tab clear of the fade runs on `[tabsWrap, activeTab]` only (`TeacherClassDetail.tsx:88-96`). The Roster count arrives later and widens Roster (`:430`, `count` undefined while loading), pushing Materials into the fade with nothing to run again. `UnderlineTabs` re-reveals on resize (`UnderlineTabs.tsx:101-127`) but only into the strip's box, not clear of a fade.
- **Why it matters:** on a phone the selected tab is the one that must read as selected; it reads as the faintest.
- **Fix:** observe the tab list and its tabs (ResizeObserver, as `UnderlineTabs` does since R11) and re-run the clear-of-fade step; or give `UnderlineTabs` a `revealMargin` (the fade's 32 px) so its own observer keeps the selected tab clear. Recapture at 390 with the roster count arriving after the tabs.
- **Files:** `src/pages/TeacherClassDetail.tsx` (TCH) or `src/components/aurelia/UnderlineTabs.tsx` (lead).

**[Minor] N5. The teacher's chrome still does not line up with the page: the section strip starts 48 px left of every reading-width page in Class notes & reports, and on a touch tablet the crumb's link sits 11 px above the page it leads from.**
- **Evidence:**
  - `r13\li\c9-list-1280.png`: the strip's first tab box at x 288 (label x 304), the h1 "Lesson reports" at x 336; the strip's rule runs to x 1220, the page's cards end at x 1168.
  - Cause: the strip is wrapped in the workspace frame (`Layout.tsx:742`, centred `max-w-6xl`), while Lesson reports, Lesson monitor and every lesson report are `Page variant="reading" className="max-w-4xl"` (`TeacherClassReports.tsx:227`, `TeacherLessonReports.tsx:80`, `TeacherLessonReportReview.tsx:1192`), centred in the same column: (992 - 896) / 2 = 48 px further right at 1280, 128 px at 1700. Before C9 the gap was 80 px on these pages; it is smaller, not gone.
  - `c7-teacher-payroll-unavailable-pointer-coarse-768x1024.png`, measured: the crumb "Teacher" is drawn on y 14-23, "›" on 26-33 and "Payroll" on 25-37. Cause: `index.css:784-789` gives every `<a>` 44 px of min-height under `(hover: none)`; the crumb's link is an `<a>` (`AdminTopBar.tsx:144-149`) whose text sits at the top of that box, while the current page is a short `<span>`. Every touch tablet that shows the desktop top bar.
- **Why it matters:** the strip and the crumb are the teacher's way around; misaligned, they read as belonging to another page, on the pages a teacher opens after every lesson.
- **Fix (lead):**
  - The strip takes the page's frame: give the reading pages of a sectioned area `Page variant="workspace"` with their content in an inner `max-w-4xl` that starts at the column's edge (as the Journal does), or let `Page` publish its width for `Layout` to wrap the strip in.
  - The crumb's link `inline-flex items-center` in Ivory (its 44 px box then centres its text; the target stays).
  - Recapture Lesson reports at 1280 and any two-level crumb at 768 coarse.
- **Files:** `src/components/Layout.tsx`, the three pages above, `src/components/AdminTopBar.tsx` or `src/components/ui/breadcrumb.tsx`.

**[Minor] N6. Amber is now the resting colour of Live engagement: most of a class is amber most of a lesson, in name order, with "never" and "a while ago" told apart by an 8 px ring, and the meter in Absent's red.**
- **Evidence:**
  - `c9-hud-quiet-1280.png` (20 minutes in): 12 of 14 children here are amber (y 388-587); one green, one white. `c8-hud-second-lesson-...-390x844.png`: 13 of 14 amber. By the rule (`liveChip.ts:96-108`) any child not given a point in the last ten minutes is amber, which in an ordinary lesson is most children most of the time.
  - Chips are sorted by name (`LiveEngagementHUD.tsx:155`), so the children with no point at all this lesson are scattered among the rest; what tells them apart is a 2 px ring against a filled 8 px dot (`:318-331`). The words are in a tooltip and for screen readers only; nothing on screen explains amber, white, green, ring or dot.
  - The chips' "+4" is today's points (`hint`), so a chip can show "+4" beside a ring that means "no points yet this lesson" (Phạm Đức Duy, y 514).
  - Below 40 % the meter is `bg-hec-danger` (`:277`), the red Absent wears two rows below.
- **Why it matters:** the panel exists so a teacher can see at a glance whom to bring in. When almost everyone carries the warning, it singles out no one, and the children who have not spoken at all this lesson have to be found chip by chip.
- **Fix (TCH):**
  - While a lesson runs, order the chips by how long since this lesson's last point, "no point yet" first, Absent and Excused last (name order between lessons, as now).
  - Say the count the teacher needs in the sentence: "2 of 14 engaged in the last 10 minutes · 9 with no point yet this lesson".
  - The meter in `hec-warn` below 40 % (never `hec-danger`, which is Absent's).
  - Optionally one quiet key under the chips ("● took part · ○ not yet · amber: over 10 minutes").
  - Cases in `teacher-pages-c1` for the order.
- **File:** `src/components/teacher/LiveEngagementHUD.tsx`.

**[Minor] N7. A journal invitation about a child outside the teacher's classes opens "Choose a student" with nothing said, and the journal cannot be reached from the page.**
- **Evidence:**
  - Any active teacher can be invited (`JournalEditor.tsx:66-71` lists every active teacher).
  - `?student=` selects the child only if the child is in the invitee's own classes (`TeacherJournalViewEnhanced.tsx:89-97`, `students` from `getStaffClassIdsForUser`, `:125-158`); otherwise nothing happens and the Student tab shows "Choose a student" (`:280-284`), with the id left in the address.
  - The Student tab lists a journal only for a selected child (`JournalList.tsx:72-77`), so the journal the teacher was invited to is on no tab.
  - Not captured.
- **Why it matters:** the bell says "You have been invited to collaborate on journal: …" and the click leads to an empty picker. The teacher cannot tell whether the link is broken or the journal is gone.
- **Fix (lead):** route the invitation by its journal (`journal_id` is on the notification): `/teacher/journal?journal=<id>` opens that entry read-only or editable as the membership allows; at the least, when `?student=` names a child not listed, say so under the picker: "This invitation is about a child who is not in your classes, so their journal is not listed here." A case in `journal-invitation.test.mjs`.
- **Files:** `src/lib/journalInvitationRoute.ts`, `src/components/teacher/TeacherJournalViewEnhanced.tsx`, `src/components/NotificationBell.tsx`.

**[Minor] N8. The Journal, seen for the first time since R10 N10, stacks two tab strips drawn two ways; at 390 the inner one cuts "Private journals" to "Private jou" with no cue; New entry floats between the picker and its hint.**
- **Evidence:**
  - `c6-journal-class-note-1280.png`: the section strip's label "Journal" at x 304 (`SectionTabs.tsx:63`, `px-4`), the page's own tab "Student journals" at x 292 (`UnderlineTabs.tsx:156`, `px-1`); inactive section tabs are regular weight, inactive page tabs medium.
  - `c6-journal-class-note-pointer-coarse-390x844.png`, measured: the section strip fades "Lesson monitor" (darkest ink 82, then 99, 158, 240 across x 360-428), the page's tabs end in full ink at x 423 and paper after it: "Private jou". `TeacherJournalViewEnhanced.tsx:239` passes no fade and `UnderlineTabs` draws none.
  - New entry (y 517-561) is aligned to neither the select (y 489-533) nor the row: its bottom meets the hint "Chosen by the link that opened this page." (y 551).
- **Why it matters:** two tab rows under one heading that look different read as two kinds of thing; a label cut mid-word with no fade does not say it scrolls.
- **Fix:** one "more this way" fade inside `UnderlineTabs`, only while there is more (what `TeacherClassDetail` adds by hand); the section strip's label inset and weights matched to `UnderlineTabs` (lead); New entry aligned with the select, the hint under the whole row (TCH).
- **Files:** `src/components/aurelia/UnderlineTabs.tsx`, `src/components/SectionTabs.tsx` (lead); `src/components/teacher/TeacherJournalViewEnhanced.tsx`.

**[Minor] N9. Payroll at 768 breaks one "Figure unavailable" over two lines beside the other on one; at 375 the statement's Earned line is below the first screen and not captured.**
- **Evidence:**
  - `c7-teacher-payroll-unavailable-pointer-coarse-768x1024.png`: Earned "Figure unavailable" on one line (y 664); Projected "Figure" / "unavailable" (y 730 / 756) beside its two-line caption. The `dd` is `min-w-0 text-right` (`TeacherPayroll.tsx:476`), so it gives way to the caption.
  - `-375x812.png`: the frame ends at Hours (y 764). Above the statement: the eyebrow, the h1, a three-line description, the month arrows, a full-width Export CSV, a three-line open-month note, a two-line h2 and the four-line missing sentence.
- **Why it matters:** R11 N3 made "one way to draw an unavailable figure"; at 768 there are two again. On a phone the teacher scrolls past an export button and three notes to reach the figure the page is for.
- **Fix:** `whitespace-nowrap shrink-0` on both unavailable `dd`s (the caption wraps instead); on a phone put Export CSV on the arrows' row; capture 375 down to Earned.
- **File:** `src/pages/TeacherPayroll.tsx`.

**[Minor] N10. Motion: the register's questions open at 420 ms, not the contract's 280, and a toast's height still animates.**
- **Evidence (code, not seen):**
  - `ui/dialog.tsx:54`: Ivory `DialogContent` enters with `animate-hec-in`, which is `var(--hec-dur-3, 420ms)` (`tailwind.config.ts:365`; `--hec-dur-3: 420ms`, `index.css:1804`). MOTION_SYSTEM: dialogs on `overlay`, 280 ms (rows 25, 41); DESIGN_CONTRACT §0 names 420 ms dialogs as what the semantic tokens replace.
  - The new discard question and the register's close question are such dialogs; the register sheet itself is 200 ms (`AttendanceDrawer.tsx:985`).
  - `index.css` `[data-sonner-toast]`: transform, opacity AND height on 200 ms. R8 N7 asked for none on height; MOTION_SYSTEM allows transform, opacity and clip-path only (line 91).
- **Why it matters:** a question in the middle of marking should be there at once; a height transition moves the toasts beside it.
- **Fix (lead):** Ivory dialogs enter on `--hec-motion-overlay` (`hec-in` with `var(--hec-motion-overlay)`); the toast rule `200ms, 200ms, 0s, 140ms`.
- **Files:** `src/components/ui/dialog.tsx` or `tailwind.config.ts`, `src/index.css`.

## 6. What is genuinely good and must not be lost

- **The destructive question is right in every detail that shows:** the count in the title and on the button, Keep filled and focused on the safe side, Discard in the system's quiet destructive look, Keep on top on a phone, the focus after a discard on a child's mark and never on Save. Only its open state needs one more line (N3).
- **A failure said once, in the right place.** The note carries the connection; the alert carries the time; the blip and the server's words keep their cause. `failureLine`'s new branch is narrow and named.
- **"Nothing to send" is an outline.** The filled primary on the register now means one thing.
- **The header line keeps the date and time together** with a no-break space and a `whitespace-nowrap` span, so the time that tells two lessons apart is never alone.
- **Payroll's missing sentence is a pure, tested function** that names only what payroll did not send and says the projected total is unavailable as a consequence, not as a second failure.
- **The bell's routes are clicked, not grepped:** `bell-routes-render.mjs` renders the real bell over a fake client and reads react-router's address.
- **Motion Off is the device's reduced-motion block, for the app's own switch,** including spinners and the press.
- **Dark mode holds** on the register's failure states, the question, the HUD and the payroll statement, seen in five frames for the first time.
- **The register's save, its batch and the proof lock are untouched,** and the lock stays drawn with the connection down.

## 7. What I could not judge and why

- **Motion:** from code only (reduced motion forced). The question's 420 ms and the toasts' height are code readings.
- **N1, N3 and N7:** in code only. No fixture lesson runs with its register untaken past minute ten; no capture opens the question during a re-read; no capture follows an invitation for a child outside the teacher's classes.
- **A toast:** no capture shows one, at any width.
- **The attendance page uncovered,** at any width; **grading and the video review** (no change, no capture for two rounds); **the daily reading's line** on the home; **Earned at 375**.
- **Keyboard walks:** the home, the attendance page, the register, the question.
- **The deployed candidate:** not opened.

## 8. What would raise each score to its bar

- **Home (95, now 98.6): passes.** To hold it: a keyboard walk (accessibility 5): 100.
- **Attendance page (95, now 91.0):** a capture of the page uncovered at 1280 and 375 (craft 5): 95.0, the bar; the device count checked against the server (functional 5): 98.0; a keyboard walk with the focus return (navigation 5): 100.
- **Register (95, now 94.0):** N2 (hierarchy 5): 97.0, past the bar; N3 and N10's dialog speed (interaction 5): 100. Either alone passes.
- **Grading (90, now 90.4): passes, on a test.** To hold it: a 390 capture with the 44 px tab (responsive 5): 92.0; a recapture at 1280 (craft 5 if it holds): 96.0.
- **Class page (90, now 90.4): passes by 0.4.** N1 (functional 5): 93.4; N6 (hierarchy 5): 96.4; N4 (responsive 5): 98.0; "My classes" (navigation 5): 100.
- **Navigation (90, now 86.0):** "My classes" lit on a class page (hierarchy 5, discoverability 5): 91.0, past the bar; N5 (craft 5): 95.0; N7 (functional 5): 98.0; N8 (consistency 5): 99.0.
- **Payroll (90, now 94.0): passes.** To hold it: N9 (responsive 5): 95.6; a peek that is still a 44 px target on touch (accessibility 5): 97.0.
