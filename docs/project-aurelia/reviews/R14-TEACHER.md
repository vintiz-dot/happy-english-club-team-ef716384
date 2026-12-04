# R14-TEACHER: the teacher portal, round 14 (after C10)

Reviewer: independent, read-only. I built none of this and wrote none of the earlier reviews.

- **Code read** at HEAD `f20ac6f3` (main; deployed as Cloudflare `c59d6481`, not opened: judged from the repo and the captures).
- **Diffs read:**
  - the C10 teacher merge `a914650d` (`aurelia/c10-tch`: `AttendanceDrawer.tsx`, `teacherDay.ts`, `registerDraft.ts`, `liveChip.ts`, `LiveEngagementHUD.tsx`, `TeacherClassDetail.tsx`, `TeacherJournalViewEnhanced.tsx`, `TeacherPayroll.tsx`, `c7tch.ts`, `register-draft`, `teacher-pages-c1`);
  - the lead's `f7081d63` (N5: `Page.tsx` publishes `--hec-strip-left/-width`, `Layout.tsx` `.hec-strip-col`, `index.css`; the crumb `inline-flex`, `AdminTopBar.tsx`; N10: `tailwind.config.ts` `hec-in` / `hec-out`, the toast's height; the press at Off, `button.tsx`), `38840a59` (N8: `SectionTabs.tsx` drawn as UnderlineTabs), `38a1c52c` (PREVIEW_SCREENS, the journal-invitation line).
  - Nothing else in `d038e267..f20ac6f3` touches a teacher file except the C10 LI merge (`3ff57e06`, the lesson-report pages: the LI reviewer's).
- **Screenshots looked at, every one I rely on** (`r14\teacher\` unless said):
  - register: `c10-register-refused-1280`, `-pointer-coarse-375x812`, `-pointer-coarse-768x1024`, `-theme-dark-1280`; `c10-register-failed-1280`; `c10-register-failed-blip-pointer-coarse-375x812`; `c10-register-discard-pointer-coarse-375x812`;
  - attendance page: `c10-attendance-1280`, `-pointer-coarse-375x812`, `-pointer-coarse-768x1024`, `-draft-1280`, `-refused-1280`, `-refused-pointer-coarse-375x812`;
  - class page: `c10-hud-typical-1280`, `-pointer-coarse-390x844`; `c10-hud-few-quiet-1280`, `-pointer-coarse-390x1300`, `-theme-dark-1280`; `c10-hud-register-not-taken-1280`, `-pointer-coarse-390x1300`; `c10-hud-between-1280`; `c10-class-materials-pointer-coarse-390x844`, `-375x812`;
  - journal: `c10-journal-class-note-1280`, `-pointer-coarse-375x812`, `-390x844`; `c10-journal-outside-child-1280`, `-pointer-coarse-390x844`;
  - payroll: `c10-teacher-payroll-unavailable-1280`, `-pointer-coarse-768x1024`, `-375x812`, `-375x1100`;
  - assignments and grading: `c10-assignments-1280`, `-pointer-coarse-390x844`; `c10-grading-1280`, `-pointer-coarse-390x844`, `-pointer-coarse-768x1024`, `-submission-1280`, `-twins-video-1280`;
  - outside my folder, for the strip on sibling pages: `r14\li\c10-list-1280`, `c10-list-390`, `c10-monitor-1280`;
  - before: `r13\teacher\c9-hud-quiet-pointer-coarse-390x844` and R13's own measurements of its frames.
- **Measured, not eyeballed,** where a finding rests on a few pixels: PNGs read pixel by pixel with System.Drawing in memory (nothing written anywhere but this file). Numbers are given where used.
- **Conditions:** made-up data; reduced motion forced. A 375 / 390 image is a phone frame inside a 520 px image (viewport x 74-448 / 65-455); 768 and 1280 frames are the full image. The fixture's odd times and its message ("more than a week old" on a lesson of today) are the fixture's. The class name over the h1 in the phone bar is the fixture's id (R13 explains it).
- **The capture tool:** no frame carries a red failed-check band. Every frame shows the state its name says, with one exception noted where used: `c10-hud-typical-*` shows 14 children here and 11 without a point, not the "2 of 12 · 9" the builder's shot list promised (the code is right; the account of the frame is not).
- **What I did not run:** no tsc, vite, tests or dev server; git read-only.
- **Motion is judged from code, not seen.**

## 1. Verdict

| Interface | R13 | R14 | Bar | Result |
|---|---|---|---|---|
| Teacher home | 99 (98.6) | **99** (98.6, not recaptured) | 95 | PASS |
| Attendance page | 91 (91.0) | **92** (92.0) | 95 | NEEDS REFINEMENT |
| Register sheet | 94 (94.0) | **96** (96.0) | 95 | PASS |
| Assignments and grading, incl. video review | 90 (90.4) | **92** (92.0) | 90 | PASS (seen this time) |
| Class page, in-lesson tools, materials | 90 (90.4) | **94** (93.6) | 90 | PASS |
| Teacher navigation | 86 (86.0) | **87** (87.0) | 90 | NEEDS REFINEMENT |
| Payroll page | 94 (94.0) | **94** (94.0) | 90 | PASS |

No Blocker, no Major. Seven new Minors (N1-N7). Of R13's ten Minors: seven fixed (N1, N2, N4, N8, N9 seen; N3, N10 in code), one mostly (N6), two partly (N5, N7). Two of the fixes brought a new problem with them: N5's measured column makes the section strip jump sideways between sibling tabs (new N1), and N9's one-line "Figure unavailable" squeezes the projection's caption into a 120 px column at 375 (new N6).

### What C10 and the lead got right, checked in code and seen where captured

- **R13 N2 is fixed and seen.** After a refusal the sentence is plain ("The server did not take these marks. They are still here; why is below."), the server's own words sit above "Discard changes" and Try again, and Try again is an outline: `c10-register-refused-1280.png` alert y 786-807, Discard y 846, outline Try again x 1064-1256 y 824-868; 768 y 910-931 / 970; 375 y 634-677 / 714 / 752-796; dark the same. Nothing in the sheet is filled after a refusal. A fault is unchanged: filled Try again with the alert under it (`c10-register-failed-1280.png` y 790-834 / 857, where the connection note at the top carries the sentence), and in the blip at 375 the bold "Your marks are still here. Try again sends them again." too (y 607, Try again y 701-745, alert y 764-785). The attendance page's row says "The server did not take the save at 13:17: …" with "Open the register" (`c10-attendance-refused-1280.png` y 518-539 / 456-500). `refusedByServer` is narrow (a 4xx other than 401 / 408 / 429; `teacherDay.ts:115-118`) and read from the same Response the words come from (`AttendanceDrawer.tsx:93`). A mark changed since the refusal makes Try again filled again (`:834-837`), which is right: other marks are a new try.
- **R13 N3 is fixed in code.** The dialog follows `confirmDiscard` alone (`:1578`); an effect clears it, focuses the first mark and says why when nothing is left to discard (`:790-796`). Discard and Keep still set the flag in the same handler as the discard (`:776-780`), so the effect never fires for them.
- **R13 N4 (and R10 N9) is fixed and seen.** At 390 "Materials" is in full ink to its last letter (darkest 34 over x 320-392, then paper) and its brass line runs x 319-390 undimmed (`c10-class-materials-pointer-coarse-390x844.png` y 589-590); at 375 the same. A ResizeObserver on the list and every tab re-runs the step (`TeacherClassDetail.tsx:88-111`).
- **R13 N1 is fixed and seen.** A child nobody has marked is never amber; the sentence counts them: "1 of 4 children here engaged in the last 10 minutes · 2 with no point yet this lesson · 10 not marked yet" (`c10-hud-register-not-taken-1280.png` y 349). One rule for meter and chips, `isHere` in `liveChip.ts:45-48`.
- **R13 N6 is mostly fixed and seen.** While a lesson runs the chips are in order of need, no-point-yet first, Absent and Excused last (`c10-hud-typical-1280.png`: eleven rings y 388-483, then the two who took part, then Absent / Excused y 545-586); the sentence carries the counts; the meter is ink blue on its track, never red (`bg-hec-chart-1`, `LiveEngagementHUD.tsx:273`); a key under the chips says what dot, ring, amber and "+N" mean (y 609). Amber is now rare: three children in a class that mostly took part (`c10-hud-few-quiet-1280.png` y 388-431), none when most have not (typical). What is left is new N4.
- **R13 N8 is fixed and seen.** The section strip is drawn as UnderlineTabs (`SectionTabs.tsx:72-86`): on the Journal both strips' labels start at x 292, both medium, both with the brass line (`c10-journal-class-note-1280.png` y 115 / 387). On a phone the Journal's kinds read "Students / Classes / Private", whole (375 y 342; 390 y 343). New entry stands level with the select at 1280 (both y 489-533) and under the picker's note on a phone.
- **R13 N9 is fixed and seen,** with a cost (new N6). Both "Figure unavailable" on one line at 768 (y 664 and y 730); Export CSV on the arrows' row; Earned on the first 375 screen (y 760 of 812).
- **R13 N5 is fixed as worded, and measured.** On every page the strip and the h1 share an edge: Journal label x 292 / h1 x 288, Lesson reports label x 340 / h1 x 338 (`r14\li\c10-list-1280.png`), Attendance x 292 / 288. The crumb's link is centred in its 44 px box on a touch tablet: "Teacher" y 25-34, "›" 26-33, "Payroll" 25-37 (`c10-teacher-payroll-unavailable-pointer-coarse-768x1024.png`; R13 had "Teacher" at 14-23). The way it was done is new N1.
- **R13 N10 is fixed in code.** `animate-hec-in` is `var(--hec-motion-overlay, 280ms)`, `-out` 180 ms (`tailwind.config.ts:366-367`), used by Ivory `Dialog` and `AlertDialog` only; both tokens are zeroed by Off and reduced motion (`index.css:2189-2207`). A toast's height is `0s` (`index.css:2229-2230`).
- **R13 N7 is partly fixed and seen:** "Not in your classes" with the reason, a lock, tied to the picker by `aria-describedby` (`c10-journal-outside-child-1280.png` y 581-698), and only after the pickers loaded without error (`TeacherJournalViewEnhanced.tsx:102-103`).
- **The attendance page is seen uncovered for the first time,** at 1280, 768 and 375, and it is good at 1280 and 375: the answer first ("Two registers need you" / "1 finished, not marked · 1 open now"), one filled action on the lesson that needs it, Later today and Done today quiet below.
- **Grading is seen for the first time since R11,** at 1280, 768 and 390, with the grade dialog and the video twin: 44 px views, the filters folded into one control on a phone, the dialog's focus on the grade with its ring.
- **No rule moved.** `mark-attendance`'s invoke, the batch, what marks a child present and the proof lock are as they were (`AttendanceDrawer.tsx:358-384` untouched); the lock still stands beside Lê Minh Châu in every register frame (1280 y 531; 375 y 329).

### Why the rest does not pass

1. **Attendance page (92.0, bar 95):** a returned focus is a 2 px brass line under the row and nothing at all in a one-row group (N2); at 768 "Register not marked" breaks into a two-line pill (N3); "N changes not saved" is still this device's count.
2. **Navigation (87.0, bar 90):** still no "My classes"; the strip now jumps 48 px sideways between Journal and Lesson reports at 1280, 128 px from 1440 up, and the page header changes with it (N1); the journal an invitation names still cannot be opened (R13 N7, partly).

## 2. Checks carried from R13

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | "Saved" and the toast only in `onSuccess` (`AttendanceDrawer.tsx:386-407`); unchanged. |
| A failure said once, with its retry in reach | **Yes, now also for a refusal** | A refusal: the server's words above an outline Try again, no bold promise (`c10-register-refused-*`). A fault: unchanged. |
| The register and proof (AGENTS.md) | **Unchanged** | Lock beside Lê Minh Châu in every register frame; no call, rule or write moved. The HUD does not count a child with a point but no mark as here, which is right: a point may be an "award to many", which is not proof. |
| Destructive actions behind a named confirmation | **Yes** | "Discard your 2 changes?", Keep focused (`c10-register-discard-pointer-coarse-375x812.png` y 287-529). |
| Absent red with its word | **Yes** | HUD y 566 in every frame; register 375 y 455. |
| Teacher motion within 200 ms on repeated tasks | **Yes for the sheet and toasts; dialogs 280 ms by the contract** | Sheet 200 ms; toasts 200 ms with height at once; dialogs on `overlay` 280 ms, which MOTION_SYSTEM gives dialogs. |
| Money never animated, truncated or invented | **Yes** | Payroll: nothing animates; the unavailable figures are words, kept whole. |
| Visible focus ring on every pressable thing | **No on the attendance page** | N2. |
| Dark mode | **Holds** | `c10-register-refused-theme-dark-1280.png`, `c10-hud-few-quiet-theme-dark-1280.png`. The amber key swatch is a dark brown 16 × 10 px block, barely there in dark (y 602-612); its words carry it. |

## 3. Scores

### Teacher home: 99/100 (98.6; R13 98.6, bar 95) - PASS, not recaptured

No frame of the home in `r14`. C10 changed one thing it shows: a refused save's row reads "Open the register" in Next lessons (`teacherDay.ts:259-274`), which is right and is seen on the attendance page. R13's table stands: craft 5, hierarchy 5, interaction 5, functional 5, navigation 5, responsive 5, accessibility 4 (no keyboard walk), performance 5, consistency 5.

### Attendance page: 92/100 (92.0; R13 91.0, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4 (never seen uncovered). `c10-attendance-1280.png`: strip label x 292 over the h1 at x 288; three groups under quiet headings; one filled "Mark attendance" (x 1055-1195 y 415-459), the open lesson's an outline; no card inside a card. 375 the same, action full width. |
| Information hierarchy and usability | 15 | 5 | 15 | "Two registers need you" then why ("1 finished, not marked · 1 open now"); a refused row says "Not saved", the server's sentence and "Open the register" (`-refused-1280.png` y 488-539). |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged; the sheet 200 ms. |
| Functional completeness | 15 | 4 | 12 | "2 changes not saved · Kept on this device." is still this device's count (`-draft-1280.png` y 488; R6 Minor 15). |
| Navigation and discoverability | 10 | 4 | 8 | Focus returns to the lesson's row after the sheet closes (`TeacherAttendance.tsx:126-134`), but what it returns to cannot be seen (N2); no keyboard walk captured. |
| Responsive behaviour | 8 | 4 | 6.4 | Was 5 from code. 375 seen and right. 768 seen: the badge breaks into "Register not / marked" inside its pill and "Register open. Not / marked." in a 150 px text column (N3). |
| Accessibility | 7 | 4 | 5.6 | Was 5. The returned focus is drawn as a 2 px line under the row, clipped by the list on three sides; a one-row group shows none (N2). |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Same badges and words as the home and the class page. |

### Register sheet: 96/100 (96.0; R13 94.0, bar 95) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Was 5. The refusal's footer runs two sentences together: "…They are still here; why is below. 2 marks were kept on this device from earlier." then the alert, so "below" lands on the wrong line; and the count breaks from its noun, "below. 2" / "marks were kept" at 768 (y 860 / 882) and "again. 2" / "marks were" in the 375 fault frame (y 607 / 628) (N5). |
| Information hierarchy and usability | 15 | 5 | 15 | Was 4. R13 N2 fixed and seen at 1280, 768, 375 and dark: the server's next step before the buttons, no filled action while the marks are the refused ones. |
| Animation and interaction (code) | 15 | 5 | 15 | Was 4. R13 N3 fixed (`:790-796`, `:1578`); dialogs on 280 ms (N10). |
| Functional completeness | 15 | 5 | 15 | Refused marks are kept with the outcome (`sent`, memory only), so a register opened again in the tab tells the same (`registerDraft.ts:184`). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 5 | 8 | 375, 768 and 1280: the alert, Discard and Try again stack in that order on a phone. The footer is still 39 % of a 375 screen after a failure (y 497-812), as in R13; not counted again. |
| Accessibility | 7 | 5 | 7 | One `role="alert"` element (`failureAlert`, `:869-874`), placed by the case; Keep focused; focus to the first mark when the question closes by itself. |
| Performance | 5 | 5 | 5 | One `Object.keys().some()` over the marks per render. |
| Design consistency | 5 | 5 | 5 | The outline-when-nothing-to-send rule (R12 N4) now covers "nothing worth sending again". |

### Assignments and grading, incl. video review: 92/100 (92.0; R13 90.4, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen again: clean cards, names whole, the grade dialog's ring on the grade field (`c10-grading-submission-1280.png` y 355-401). At 768 the three filters stack at three widths, 320 / 256 / 192 px (`-768x1024.png` y 533-751); the dialog's "More actions" is cut at its bottom edge with no cue that it scrolls (y 823, dialog ends y 830) (N7). |
| Information hierarchy and usability | 15 | 4 | 12 | The work to grade starts at y 665 of 900 at 1280 and y 690 of 844 at 390, under the strip, the eyebrow and h1, Create / Grade, the four views and the filters. On Create, "Show class" (a filter for the list below the form) is the first field, 160 px above the form's own "Class (required)" (`c10-assignments-1280.png` y 446 / 656) (N7). |
| Animation and interaction (code) | 15 | 5 | 15 | The grade dialog on 280 ms. |
| Functional completeness | 15 | 5 | 15 | Unchanged; the bell's route is clicked in jsdom. |
| Navigation and discoverability | 10 | 5 | 10 | Crumb "Teacher › Assignments › Grade", centred on touch. |
| Responsive behaviour | 8 | 5 | 8 | Was 4 (not captured). 390: views 2 × 2 at 44 px, Search and one "Filters · Every class · oldest first" control (`-390x844.png` y 337-631). |
| Accessibility | 7 | 5 | 7 | Views are `aria-pressed` buttons in a labelled group (`HomeworkGradingList.tsx:787-800`). |
| Performance | 5 | 4 | 4 | Unchanged (the shared class read). |
| Design consistency | 5 | 5 | 5 | A view switch is drawn as filled navy pills here and as a white segmented control on the class calendar (`c10-hud-between-1280.png` y 797-841); noted, not counted: both are clear. |

### Class page, in-lesson tools, materials: 94/100 (93.6; R13 90.4, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The key is one quiet line at 1280 (y 609); chips 44 px, names whole in every frame (the three-part name wraps inside its chip at 390, `-few-quiet-...-390x1300.png` y 630-684). The R13 nit stands: "Hide the children" starts 12 px right of the heading at 390. |
| Information hierarchy and usability | 15 | 4 | 12 | Was 4. The order of need and the counts are right. But the sentence counts "engaged in the last 10 minutes" while only a point in the last 5 turns a chip green: "2 of 14 engaged", one green chip, and the 7-minute and 18-minute children drawn alike (`c10-hud-typical-1280.png` y 491-535) (N4). |
| Animation and interaction (code) | 15 | 5 | 15 | Meter on `dur.page`, `initial={false}`, instant at Off; the 30 s clock now moves it (no stale memo). |
| Functional completeness | 15 | 5 | 15 | Was 4. R13 N1 fixed and seen. |
| Navigation and discoverability | 10 | 4 | 8 | No "My classes": a class page lights Home (y 103 in every frame), deliberately (`navSections.ts:62-63`). |
| Responsive behaviour | 8 | 5 | 8 | Was 4. R10 N9 / R13 N4 fixed and seen at 390 and 375. |
| Accessibility | 7 | 4 | 5.6 | Was 5. Two states are told apart by a line's shade alone: a child here who took part a while ago (`border-hec-line-strong`) and a child not marked yet who took part (`border-hec-line`), both white with a filled dot (`c10-hud-register-not-taken-1280.png`: Lê Minh Châu y 388-431 against Hoàng Gia Khánh y 440-483); `docs/DESIGN_SYSTEM.md:186` says `hec-line` must never be the only cue. Green is not in the key (N4). |
| Performance | 5 | 5 | 5 | `quietIds` is quadratic over at most a class; no new read. |
| Design consistency | 5 | 5 | 5 | HUD and register draw Absent and Excused alike. |

### Teacher navigation: 87/100 (87.0; R13 86.0, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Each page now lines up with its strip (N5 fixed, measured). But the strip moves to wherever the page is: Journal label x 292, Lesson reports and Lesson monitor x 340 (`c10-journal-class-note-1280.png` y 115 against `r14\li\c10-list-1280.png`, `c10-monitor-1280.png` y 115), 128 px from 1440 up by the Page widths; and the h1 moves with it, from y 251 under an eyebrow to y 224 with none (N1). |
| Information hierarchy and usability | 15 | 4 | 12 | No "My classes"; a class page lights Home. |
| Animation and interaction (code) | 15 | 5 | 15 | The strip's underline is static on a route change (right for page navigation); its fade follows fonts and the list (`SectionTabs.tsx:40-49`). |
| Functional completeness | 15 | 4 | 12 | R13 N7 partly: the page now says the child is not in the teacher's classes, but the journal the teacher was invited to still cannot be opened from the invitation. |
| Navigation and discoverability | 10 | 4 | 8 | "Classes" in the crumb, no menu entry. |
| Responsive behaviour | 8 | 5 | 8 | The strip at 375 / 390 starts with the page and fades its cut tab (`c10-attendance-pointer-coarse-375x812.png` y 99; Journal 390 y 99). |
| Accessibility | 7 | 5 | 7 | `aria-current` on the strip; its focus ring inset (`outline-offset-[-2px]`), so it shows inside its scroller. |
| Performance | 5 | 4 | 4 | Every `Page` now measures itself and `<main>` with a ResizeObserver and a window listener, and writes three things on `<html>` (`Page.tsx:84-99`); cheap, but more shell work on every route. |
| Design consistency | 5 | 5 | 5 | Was 4. R13 N8 fixed: one strip style, seen at 1280 and on phones. |

### Payroll page: 94/100 (94.0; R13 94.0, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Calm statement; one emphasis on Earned; month arrows and Export on one row (`-1280.png` y 238-282). |
| Information hierarchy and usability | 15 | 5 | 15 | The missing sentence once, under the statement's title. Earned now on the first 375 screen (y 760). |
| Animation and interaction (code) | 15 | 5 | 15 | Nothing animates. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | R13 N9 fixed and seen. New: at 375 the one-line "Figure unavailable" leaves the projection's label and caption a 120 px column: "Projected for the / month / 2 lessons still / scheduled; their / amount is / unavailable", six lines (`-375x1100.png` y 826-941) (N6). |
| Accessibility | 7 | 4 | 5.6 | The tools tab still peeks 24 px at 1280 (x 1255-1280, y 828-884), deliberate (R7 N4). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Both unavailable figures drawn one way at every width. |

## 4. R13 findings: state in R14

| R13 finding | State | Evidence |
|---|---|---|
| N1: an unmarked child amber after minute ten | **Fixed, seen** | `liveChip.ts:45-48`, `:199-207`; `c10-hud-register-not-taken-1280.png`, `-390x1300.png`: unmarked chips neutral, "· 10 not marked yet". |
| N2: a refusal offered as something Try again fixes | **Fixed, seen** | `teacherDay.ts:115-124`, `AttendanceDrawer.tsx:834-837`, `:1433`, `:1463`, `:1489-1490`; `c10-register-refused-*` (1280, 768, 375, dark), `c10-attendance-refused-*`. |
| N3: the discard question coming back by itself | **Fixed in code** | `:790-796`, `:1578`; rendered case 4b in `register-draft` (read, not run). Not captured. |
| N4: Materials under the fade at 390 | **Fixed, seen** | `TeacherClassDetail.tsx:88-111`; `c10-class-materials-*` (390, 375), measured. |
| N5: strip 48 px left of reading pages; the crumb 11 px high on touch | **Fixed as worded, measured; a new problem from the way it was done** | Strip and h1 share an edge on Journal, Lesson reports, Lesson monitor, Attendance; crumb centred at 768 coarse. The strip now jumps between sibling tabs (new N1). |
| N6: amber the resting colour; "never" and "a while ago" scattered | **Mostly fixed, seen** | Order of need, counts in the sentence, the key, the meter in ink blue (`c10-hud-typical-*`, `-few-quiet-*`). The chips still cannot show the sentence's count, and two states differ by a line's shade (new N4). |
| N7: an invitation's child outside the teacher's classes | **Partly fixed, seen** | The page says why (`c10-journal-outside-child-*`); the route and the journal itself unchanged (`journalInvitationRoute.ts`), so the invited journal is still on no tab. The journal-invitation suite holds it by a source regex, not a render. |
| N8: two tab strips drawn two ways; "Private jou" | **Fixed, seen** | `SectionTabs.tsx:72-86`; `TeacherJournalViewEnhanced.tsx:249-256`; Journal at 1280, 375, 390. |
| N9: payroll's two unavailable figures; Earned under the 375 fold | **Fixed, seen; one cost** | `TeacherPayroll.tsx:229-251`, `:456`, `:479`; 768 one line each; 375 Earned y 760. The caption's squeeze is new N6. |
| N10: dialogs at 420 ms; a toast's height animating | **Fixed in code** | `tailwind.config.ts:366-367`; `index.css:2229-2230`. |

### Older findings carried

| Finding | State | Evidence |
|---|---|---|
| R10 N9: Materials under the fade at 390 | **Fixed, seen** | As R13 N4. |
| R10 N13: strip left of the page | **Fixed** | As R13 N5. |
| R8 N7: sonner's 400 ms with height | **Fixed in code** | 200 ms, height `0s`. No capture shows a toast. |
| R6 Minor 15: device draft count | **Not fixed** | `c10-attendance-draft-1280.png` y 488. |
| "My classes" in the menu | **Not done** | A class page lights Home, deliberately. |
| Payroll's peeking tools tab | **Unchanged, deliberate** | R7 N4. |
| Capture gaps (R13 section 7) | **Mostly closed** | Shot: the attendance page uncovered (1280, 768, 375), grading (1280, 768, 390, the dialog, the video twin), Earned at 375. Still not: any keyboard walk, a toast, the home this round, the daily reading's line, the discard question during a re-read. |

### Builders' and the lead's claims checked

| Claim | Holds? |
|---|---|
| C10-TCH N2: alert above Discard, outline Try again, plain sentence; the row "Open the register"; a fault unchanged | **Yes, seen** at 1280, 768, 375 and dark. |
| C10-TCH N3: open exactly while `confirmDiscard`; the effect closes it, focuses the first mark | **Yes in code.** |
| C10-TCH N1: an unmarked child never amber; "· N not marked yet" | **Yes, seen.** |
| C10-TCH N6: "R13's frame (12 here, 9 without a point) now shows no amber … '2 of 12 … · 9 with no point yet'" | **The rule holds; the numbers do not.** The frame reads "2 of 14 … · 11 with no point yet this lesson" (y 349), as R13's own count of that fixture (14 here) says. |
| C10-TCH N6: "a key … answering R13's '+4 beside a ring'" | **Yes**; the key names dot, ring, amber and "+N", not green (N4). |
| C10-TCH N4, N7, N8, N9 | **Yes, seen**; N9 has the cost in N6. |
| C10-TCH: "No rpc, write, calculation, permission, migration or edge function changed" | **Yes** (diff). |
| Lead `f7081d63` N5: "first tab and h1 at x 331 on the lesson reports list at 1280 … the Journal at 288" | **Yes** within 2-4 px (I measure rule x 332, label 340, h1 338; Journal rule 284, label 292, h1 288). Unsaid: those two numbers are the same strip in two places (N1). |
| Lead: the crumb centred on touch | **Yes, measured** (y 25-34 / 26-33 / 25-37). |
| Lead: dialogs 280 ms, toast height 0s, no press shrink at Off | **Yes in code.** |
| Lead `38840a59`: "the section strip and the page's own tabs now read as one kind" | **Yes, seen.** |
| Lead `38a1c52c`: journal-invitation holds "not in your classes" | **Yes, by a regex over the source** (`journal-invitation.test.mjs:85`), not a render. |

**Tally.** R13's ten: 7 fixed (N1, N2, N4, N8, N9 seen; N3, N10 in code), 1 mostly (N6), 2 partly (N5 brought N1; N7). Older: R10 N9, R10 N13 and R8 N7 now closed; R6 Minor 15 and "My classes" open; the peeking tab by design.

## 5. New findings, most severe first

No Blockers. No Majors.

**[Minor] N1. The section strip now jumps sideways when the teacher moves between sibling tabs: 48 px at 1280, 128 px from 1440 up, with the page title moving too.**
- **Evidence:**
  - `c10-journal-class-note-1280.png`: strip rule from x 284, "Journal" label x 292, h1 x 288 (y 251, under the eyebrow "CLASS NOTES AND REPORTS").
  - `r14\li\c10-list-1280.png` and `c10-monitor-1280.png`, the next two tabs of the same strip: rule from x 332, "Journal" label x 340, h1 x 338 (y 224, no eyebrow). So the "Lesson reports" tab is at x 371-463 on the Journal and x 418-511 once clicked; the tab the teacher just pressed slides 48 px out from under the pointer, and back again on Exam reports or Level defence (workspace).
  - Cause: `Page.tsx:25-50` publishes the outermost Page's content column and `index.css` `.hec-strip-col` puts the strip there, per page. The section mixes frames: Journal, Exam reports, Level defence are `workspace` (`TeacherJournal.tsx`, `TeacherExamReports.tsx`, `TeacherLevelDefense.tsx`); Lesson reports, Lesson monitor and every lesson report are `reading max-w-4xl` (`TeacherClassReports.tsx:229`, `TeacherLessonReports.tsx:80`, `TeacherLessonReportReview.tsx:1236`). By those widths the jump is (min(column, 1152) - 896) / 2: 48 px at 1280, 128 px at 1440 and 1700 (computed, not captured). Schedule (`wide`) against Attendance (`workspace`) does the same from about 1460 px (130 px at 1700, computed).
  - R13 N5 offered two fixes; the one taken aligns each page by moving the navigation.
- **Why it matters:** the strip is how a teacher moves between Journal and Lesson reports after every lesson; a tab bar that shifts after each click makes the next click land on the wrong tab, and the page reads as a different frame each time.
- **Fix (lead):** one frame per section, the strip still. Give the reading pages of a sectioned area `Page variant="workspace"` with their content in an inner `max-w-4xl` that starts at the column's left edge (as the Journal's content does), so the strip never needs to move; keep `.hec-strip-col` only as a fallback, or publish per SECTION (the widest member's column) rather than per page. Same eyebrow on every page of one section (or none). Capture Journal and Lesson reports at 1280 and 1440 and compare the strip's x.
- **Files:** `src/components/aurelia/Page.tsx`, `src/index.css`, `src/pages/TeacherClassReports.tsx`, `src/pages/TeacherLessonReports.tsx`, `src/pages/TeacherLessonReportReview.tsx` (the last three are LI's: the lead decides who edits).

**[Minor] N2. On the attendance page a focused row has no visible ring: the list clips it to a 2 px line under the row, and a group of one row shows nothing at all.**
- **Evidence:**
  - `c10-attendance-refused-1280.png`, the sheet just closed with the focus returned to the Sunflowers row (`TeacherAttendance.tsx:126-134`): brass rgb(116,86,26) at y 568-569 from x 289 to 1214, the full inner width, and nowhere else around the row (paper at x 289 y 460; nothing at y 388-392). 375: the same line at y 691-692.
  - Cause: the rows use the house `FOCUS` (`outline-2 outline-offset-2`, `TodayRegisterList.tsx:53-54`) inside lists that are `overflow-hidden rounded-hec-lg` (`:306`, `:316`, `:326`). The outline sits 2-4 px outside a full-width row, so the list cuts its sides; only an edge that overlaps the next row survives. "Later today" here has one row (Moonbeam Movers): its whole ring is cut.
  - The section strip above solves the same problem with an inset ring (`SectionTabs.tsx`, `outline-offset-[-2px]`).
- **Why it matters:** DESIGN_CONTRACT §6 rule 5 ("every pressable thing … has a visible focus ring"). R7 and R10 worked to return the focus to the lesson's row; a keyboard user lands on a row that looks like a divider, or like nothing.
- **Fix (TCH):** the rows' ring inside the row: `focus-visible:outline-offset-[-2px]` (or `ring-2 ring-inset ring-hec-ring`), with the list's corner radius on the first and last row so the inset ring is not cut at the corners. Capture `c10-attendance-refused` at 1280 with the focus on a one-row group.
- **File:** `src/components/teacher/day/TodayRegisterList.tsx`.

**[Minor] N3. At 768 "Register not marked" breaks into a two-line pill, the defect StatusBadge's own rule was made to prevent; its label is one character over that rule.**
- **Evidence:**
  - `c10-attendance-pointer-coarse-768x1024.png`, measured: the badge's words on y 421-429 ("Register not") and y 440-449 ("marked") inside x 411-498; beside it "Register open. Not" / "marked." (y 594 / 616). The text column is about 150 px (x 397-545) because the sidebar is shown and the action keeps its own column.
  - `StatusBadge.tsx:33-38`: a label of 18 characters or fewer stays on one line ("Register not taken", R7-ADMIN Major H4 named "Register / not / taken"). The label is now "Register not marked" (`lessonState.ts`, `UNMARKED_WORD`): 19 characters, so it wraps.
- **Why it matters:** the state word is what the teacher scans the list for; a tall broken pill reads as two things and pushes the row's height around on the tablet a teacher carries in class.
- **Fix:** `nowrap` on the badge in `TodayRegisterList.tsx` (`badge()`, `:154`), and at widths where the sidebar leaves the row under about 600 px put the action under the text (the phone form) instead of in a third column; or raise `SHORT_LABEL` to 19 after checking the narrowest row that carries it. Capture 768 again.
- **Files:** `src/components/teacher/day/TodayRegisterList.tsx` (TCH) or `src/components/aurelia/StatusBadge.tsx` (lead).

**[Minor] N4. Live engagement's chips cannot show what its sentence counts, and two of its states differ only by a line's shade.**
- **Evidence:**
  - Two windows: the sentence counts a point in the last 10 minutes as engaged (`LiveEngagementHUD.tsx`, `engagedCount`, `<= QUIET_MINUTES`, `:207`); a chip is green only for 5 (`liveChip.ts:214`, `m <= 5 ? "hot"`). `c10-hud-typical-1280.png` (fixture `c7tch.ts:285-301`: points 2, 7 and 18 minutes ago) says "2 of 14 … engaged", shows one green chip (Hoàng Gia Khánh), and draws the 18-minute child (Nguyễn Hoàng Phương Thảo Nguyên Khánh Linh) and the 7-minute child (Lê Minh Châu) the same, white with a filled dot (y 491-535). One of them is counted, one is not; nothing on screen says which.
  - The key names dot, ring, amber and "+N" (y 609) but not green.
  - A child here who took part a while ago and a child not marked yet who took part are both white with a filled dot; only the border differs, `hec-line-strong` against `hec-line` (`LiveEngagementHUD.tsx:305`, `:309`; `c10-hud-register-not-taken-1280.png` Lê Minh Châu y 388-431 against Hoàng Gia Khánh y 440-483). `docs/DESIGN_SYSTEM.md:186`: `hec-line` "must never be the only cue". The ten unmarked children follow the four here with no boundary drawn, so the sentence's "10 not marked yet" cannot be found on the panel.
  - At 390 the sentence breaks "· 10" / "not marked yet" (`-register-not-taken-...-390x1300.png` y 488-509).
  - In code only: with one or two children here nobody can be amber (`liveChip.ts:80`, `asLong * QUIET_ONE_IN <= here.length` is false for 1 of 2), so in a two-child class a child silent for half the lesson is never flagged.
- **Why it matters:** the panel is read at a glance mid-lesson; a count the chips do not show, and a state carried by a hairline, send the teacher to the tooltip one child at a time.
- **Fix (TCH):**
  - One window: green means a point in the last `QUIET_MINUTES`, so the green chips are the sentence's "engaged"; the key says it ("green: took part in the last 10 minutes").
  - A child not marked yet carries the register's word on the chip, as Absent and Excused do ("Not marked", caption, ink-soft), so the group is visible and the shade is not the only cue.
  - Each " · " part of the sentence kept whole (`whitespace-nowrap` per part).
  - For fewer than three children here, amber for a child who has waited over `QUIET_MINUTES` while another has not (`Math.max(1, floor(here / 3))`).
  - Cases in `teacher-pages-c1` for each.
- **Files:** `src/components/teacher/liveChip.ts`, `src/components/teacher/LiveEngagementHUD.tsx`.

**[Minor] N5. The register's failure footer runs two sentences into each other, and the kept count breaks from its noun.**
- **Evidence:**
  - `c10-register-refused-1280.png` y 736-758: "The server did not take these marks. They are still here; why is below. 2 marks were kept on this device from earlier." The next line is the alert, but the sentence "below" points at is the count about earlier marks. Code: `REFUSED_SENTENCE` (`teacherDay.ts:124`) followed in the same `<p>` by the restored count (`AttendanceDrawer.tsx:1457-1459`).
  - The count is "`${n} marks were`" with an ordinary space: "below. 2" / "marks were kept…" at 768 (`-768x1024.png` y 860 / 882); "again. 2" / "marks were kept…" in the fault frame at 375 (`c10-register-failed-blip-pointer-coarse-375x812.png` y 607 / 628).
- **Why it matters:** after a refusal the teacher reads this footer to decide what to do; the pointer "why is below" should land on the reason, and a figure alone at a line's end reads as a stray number.
- **Fix:** after a refusal, say the kept count inside the first sentence ("The server did not take these marks. They are still here, 2 of them kept on this device from earlier; why is below.") or move the count line after the alert; a no-break space between the number and "marks" (`${n} marks`) wherever the count is said.
- **Files:** `src/components/admin/class/AttendanceDrawer.tsx` (shared; the lead decides who edits), `src/lib/copy/teacherDay.ts`.

**[Minor] N6. Payroll at 375: the one-line "Figure unavailable" squeezes the projection's label and caption into a 120 px column.**
- **Evidence:** `c10-teacher-payroll-unavailable-pointer-coarse-375x1100.png` y 826-941: "Projected for the" / "month" / "2 lessons still" / "scheduled; their" / "amount is" / "unavailable", six lines beside a one-line figure; Lost income the same, two lines (y 1013-1035). The caption lives inside the `dt` (`TeacherPayroll.tsx:465-473`), and the `dd` is now `shrink-0 whitespace-nowrap` (`:479`, R13 N9).
- **Why it matters:** "month" alone and a caption at three words a line are the statement's only untidy lines; the fix for 768 moved the problem to the phone.
- **Fix:** the caption as a full-width line under the label-and-figure row (out of the flex row, or `basis-full` in a wrapping row), so the label keeps its line and the caption the card's width.
- **File:** `src/pages/TeacherPayroll.tsx`.

**[Minor] N7. Assignments, seen for the first time since R11: the Create tab opens on a list filter that reads as the form's first field; the grading filters stack at three widths at 768; the grade dialog cuts its last row with no cue.**
- **Evidence:**
  - `c10-assignments-1280.png`: "Show class: Every class" (y 446-509) above "Set new homework", whose first field is "Class (required): Choose a class" (y 656-719). "Show class" filters the list under the form and seeds its class (`TeacherAssignments.tsx:104-109`, `AssignmentUpload.tsx:44-48`); on the first screen it is the first thing to choose. 390 the same (y 350-413 against 566-629).
  - `c10-grading-pointer-coarse-768x1024.png`: Search 320 px, Show class 256 px, Order 192 px, one under another (y 533-751); the first piece of work starts at y 808.
  - `c10-grading-submission-1280.png`: the dialog ends at y 830 with "More actions" at y 823, half a row, no fade (it scrolls, `max-h-[85dvh] overflow-y-auto`, `ui/dialog.tsx:54`).
- **Why it matters:** two class pickers 160 px apart invite the teacher to choose the class in the wrong one; on the tablet the work to grade is pushed below three ragged rows of controls.
- **Fix (TCH):** on Create, put "Show class" with the list it filters (under the form, as that section's filter), so the form's own Class is the first choice; at 768 the three filters on one row (`sm:grid-cols-[minmax(0,1fr)_12rem_10rem]`), as at 1280; a soft fade at the dialog's bottom edge while it can scroll.
- **Files:** `src/pages/TeacherAssignments.tsx`, `src/components/teacher/HomeworkGradingList.tsx`, `src/components/ui/dialog.tsx` (lead, for the fade).

## 6. What is genuinely good and must not be lost

- **A refusal and a fault are now two different footers,** decided by one narrow function on the HTTP status, with the server's words before the buttons and no filled action while the marks are the ones it refused. The refused marks travel with the outcome, in memory only, so the sheet tells the same story when reopened.
- **The discard question cannot outlive its reason,** and when it closes by itself it says why to a screen reader and puts the focus on a child's mark.
- **Live engagement now leads with need:** no-point-yet first, the counts in words, the meter in a data colour, amber kept for the few the class moved on without. The unmarked child is never judged.
- **One strip style across the shell and the kit,** and the strip lines up with every page it sits over; the crumb's text is centred in its touch box.
- **Dialogs on the overlay token and toasts without a height animation,** with Off and reduced motion zeroing both.
- **Payroll draws an unavailable figure one way at every width,** and Earned is on the first phone screen.
- **The register's save, its batch and the proof lock are untouched,** and the lock stays drawn in every failure state.

## 7. What I could not judge and why

- **Motion:** from code only (reduced motion forced).
- **R13 N3:** in code only; no capture opens the question during a re-read.
- **N1 at 1440 and 1700, and Schedule against Attendance:** computed from the Page widths, not captured.
- **N4's two-child case:** in code only.
- **The teacher home:** not recaptured this round.
- **A toast,** at any width; **keyboard walks** (home, attendance page, register, question); **the daily reading's line**.
- **The video twin's card** further down the grading list (the frame stops at the first card).
- **The deployed candidate:** not opened.

## 8. What would raise each score to its bar

- **Home (95, now 98.6): passes.** A keyboard walk (accessibility 5): 100.
- **Attendance page (95, now 92.0):** N2 (accessibility 5): 93.4; N3 (responsive 5): 95.0, the bar; the device count checked against the server (functional 5): 98.0; a keyboard walk with the visible returned focus (navigation 5): 100.
- **Register (95, now 96.0): passes.** N5 (craft 5): 100.
- **Grading (90, now 92.0): passes.** N7 (craft 5, hierarchy 5): 99.0.
- **Class page (90, now 93.6): passes.** N4 (hierarchy 5, accessibility 5): 98.0; "My classes" (navigation 5): 100.
- **Navigation (90, now 87.0):** "My classes" lit on a class page (hierarchy 5, discoverability 5): 92.0, past the bar; N1 (craft 5): 96.0; the invited journal opened from the invitation (R13 N7's route, functional 5): 99.0.
- **Payroll (90, now 94.0): passes.** N6 (responsive 5): 95.6; a peek that is a 44 px target on touch (accessibility 5): 97.0.
