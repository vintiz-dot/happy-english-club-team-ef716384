# R11-TEACHER: the teacher portal, round 11 (after C7)

Reviewer: independent, read-only. I built none of this and wrote none of the earlier reviews.

- **Code read** at HEAD `6108df03` (main). Candidate `4677a6ca`, deployed at https://ccd98aa1.happy-class-mate.pages.dev (not opened: judged from the repo and the captures).
- **Diffs read:**
  - the C7 teacher merge `c615a24b` (`aurelia/c7-tch`: `1ee1e711`, `74f60f26`, `f802c613`, `303e0f50`, `6c754761`, `314456b2`, `15943169`, `70abd207`, `202a1af5`, `5733a0f5`);
  - the lead's shell commit `18605fb7` (crumb, `--hec-sticky-top`, sidebar foot fade, Toaster offset, UnderlineTabs' remembered spot) and integration `4ba8817d` (one-current-crumb test, payroll copy "Earned").
- **Libraries checked in `node_modules`** (versions in the lockfiles): sonner 1.7.4 (object `offset` and `mobileOffset` are supported; mobile styles at `max-width: 600px`, 16 px side offsets), @tanstack/react-query 5.83.0, Tailwind 3.4 (adds spaces around `-` inside `calc()`, so the sidebar's `calc(100%-2.5rem)` mask is valid).
- **Screenshots looked at, every one I rely on:**
  - after (`r11\teacher\`): `register-failed-1280`, `register-failed-network-390`, `class-next-failed-1280`, `class-uuid-390`, `class-materials-1280`, `home-links-before-390`, `home-links-during-390`, `-1024`, `-1280`, `payroll-unavailable-1280`;
  - before: `r10\teacher\class-next-failed-1280`, `home-links-1280`; `r10\shell\teacher-class-390`; `r9\teacher\tools-bar-390`.
- **Conditions:** made-up data, reduced motion forced, a 390 image is a phone frame (viewport y 0-843 inside a 520 × 864 image). The fixture's odd times ("00:00 to 00:44", saves "at 04:41" for a 02:11 lesson) come from the fixture shifting lessons around the capture time, not from the pages.
- **What I did not run:** no tsc, vite, tests or dev server; git read-only.
- **Motion is judged from code, not seen.**

## 1. Verdict

| Interface | R10 | R11 | Bar | Result |
|---|---|---|---|---|
| Teacher home | 93 (93.0) | **97** (97.0) | 95 | PASS |
| Attendance page | 91 | **91** (91.0) | 95 | NEEDS REFINEMENT |
| Register sheet | 85 (85.0) | **88** (88.4) | 95 | NEEDS REFINEMENT |
| Assignments and grading, incl. video review | 87 (87.4) | **87** (87.4) | 90 | NEEDS REFINEMENT |
| Class page, in-lesson tools, materials | 87 (87.0) | **93** (93.4) | 90 | PASS |
| Teacher navigation | 83 (83.0) | **84** (84.4) | 90 | NEEDS REFINEMENT |
| Payroll page | 86 (86.0) | **87** (87.0) | 90 | NEEDS REFINEMENT |

One Major (N1: the register's real network failure). Two interfaces pass for the first time: the home and the class page.

### What C7 and the lead got right, checked in code and, where captured, on screen

- **R10 N1 is fixed and seen.** No toast while the register is open. The harness mounts the app's own Toaster and holds every toast forever (`c7tch.ts:43-49`), and none appears in `register-failed-1280.png` or `register-failed-network-390.png`. The footer is the one place the failure is said: the badge, the tally, "Your marks are still here. Try again sends them again.", one `role="alert"` line, and Try again in full view (1280: y 711-865; 390: y 628-826). A toast is made only when the sheet has closed (`AttendanceDrawer.tsx:404-407`), as on the success path.
- **R10 N4 is fixed for the network case and seen.** "At 04:41 the save did not go through: No answer came back from the server. Check the connection." (`register-failed-1280.png` y 836-857). "The server said" is kept for the function's own sentence (`saveFailureOf`, `teacherDay.ts:89-99`). Both readers clone the response, so the second read is not "body already used" (`moneyGuard.ts:215-217`, `AttendanceDrawer.tsx:81-86`).
- **R10 N7 is fixed and seen.** The three cards share one row (`register-failed-1280.png` y 97-186).
- **R10 N2 is fixed and seen.** Four links, 2 × 2 below `xl`:
  - `home-links-before-390.png` y 508-552;
  - `home-links-during-390.png` y 552-596;
  - `home-links-during-1024.png` y 595-639.

  One row of four at 1280 (`home-links-during-1280.png` y 543). The 1024 card is 387 px (y 296-683), R9's height again. Leaderboard takes Resources' place while the lesson runs (`quietLinks.ts:63-74`).
- **R9 N3 is finally seen.** With the sheet closed, Next lessons says "Not saved" beside "Register not marked", and its action is "Open and try again" (`class-next-failed-1280.png` y 578-606).
- **R10 N3 is fixed (lead) and seen.** "Classes" is a plain `<span>` in soft ink, not a `BreadcrumbPage` (`AdminTopBar.tsx:150-156`; `class-materials-1280.png` y 30). A test asserts one current crumb per trail (`4ba8817d`).
- **R10 N8 is fixed and seen.** No empty-state face. One clause, then three named, left-aligned lists (`class-materials-1280.png` y 517-741; `TeacherClassDetail.tsx:265-294, 497-523`).
- **R10 N11 is fixed and seen.** The statement is in sentence case with "lessons" throughout. Lost income is a plain ink-soft row under a hairline: no warn card, no icon (`payroll-unavailable-1280.png` y 721-780).
- **R7 N7 is seen at last.** Earned's "Figure unavailable" is a quiet body-size line, never a zero (`payroll-unavailable-1280.png` y 607).
- **The phone bar's level-above-a-record rule is seen.** "Classes" in the bar, the class name as the h1 (`class-uuid-390.png` y 17-47 against y 100-165).
- **R10 N5 and N6 are fixed in code.** Between lessons every chip that is not Absent or Excused is neutral, with no dot and the day's points in words. Absent is drawn as in the register: danger tint, ×, its word. Excused is sunken, with ⊖ and its word. Nothing is struck through (`liveChip.ts:41-58`, `LiveEngagementHUD.tsx:281-330`). The read uses the school's date and clock (`:81, :120`).
- **R10 N9 and N10 are fixed in code.** N9: a fixed 2rem fade, and a phone-only layout effect that scrolls the selected tab clear of it, with no animation (`TeacherClassDetail.tsx:85-96, 427`). N10: the Journal note's button is gone, and the link's class is said under the picker, tied by `aria-describedby` (`TeacherJournalViewEnhanced.tsx:81, 271-295`).
- **The R7 carry-over (focus after a `?session=` sheet) is fixed in code.** The drawer is unmounted at once (`TeacherAttendance.tsx:138-141`). Radix's own return then lands on `<body>`, and 60 ms later the lesson's row takes focus (`:120-135`).

### Why the rest does not pass

1. **The register's real network failure is not the state that was captured** (N1, Major). When the connection drops, the save and the re-read after it both fail. The whole list and the Save bar are then replaced by an error that does not say the marks are kept, and that tells the teacher to press "Save the register", a button that will then read "Try again". The capture named "network failure" fails only the save, so the reads succeed.
2. **The lead's Toaster offset puts a phone toast on the classroom-tools tab**, the opposite of its comment, and on desktop it does not clear a sheet's footer (N2).
3. **Small truths and craft left on the register and payroll:**
   - the register header's titles start at two heights (N4);
   - the failed footer's sentence has a 44 px second line (N5);
   - payroll says "Figure unavailable from 2 scheduled lessons" and draws the same words in two weights (N3).
4. **Carried and still open:**
   - no "My classes" (a class page lights "Home");
   - the section tab strip 32 px left of the page (R10 N13, seen again);
   - `journal_collaboration` with no class (A42);
   - sonner's 400 ms toast with height (R8 N7);
   - the device-only draft count (R6 Minor 15);
   - no bell-route test for `homework_submitted`;
   - the register at 375 × 812 on a coarse pointer (never captured: the 390 frames are a fine pointer, N7).

## 2. Checks carried from R10

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | Toasts and "Saved" only in `onSuccess` (`AttendanceDrawer.tsx:367-396`). |
| A failure said once, with its retry in reach | **Yes when the re-read succeeds; no when it fails too** | Footer only while open (`:398-407`; both captures). When the re-read also fails, the list and the footer go (N1). |
| TA restrictions | **Yes** | Hero links still teacher-only (`TeacherDashboard.tsx:181-184`). The daily reading is still gated (`RollCallLessonAction.tsx:41-46`). |
| Absent red with its word | **Yes, register and HUD (HUD in code)** | `liveChip.ts:42`; `LiveEngagementHUD.tsx:304-305, 312-317`. |
| Teacher motion within 200 ms on repeated tasks | **Mostly** | Nothing new animates: chips `transition-colors` at press speed; the phone tab scroll is instant. Sonner's 400 ms toast with height is still there (R8 N7). |
| Money never animated, truncated or invented | **Yes** | Payroll: nothing animates; three unavailable figures are words. One caption is ill-formed (N3). |
| Class and lesson context on every link | **Mostly** | Hero and Materials links carry `?class=`/`&session=`; `journal_collaboration` still bare (`NotificationBell.tsx:142-143`; A42). |
| The register and proof (AGENTS.md) | **Unchanged** | C7 changes no call, no mark rule and no proof check. `mark-attendance`'s invoke, the batch and the proof lock are as before. Only the error is wrapped (`AttendanceDrawer.tsx:357`), and the save's outcome gains an optional `fromServer` (`registerDraft.ts:179-180`). |

## 3. Scores

### Teacher home: 97/100 (97.0; R10 93.0, bar 95) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4. No link stands alone at any captured width; the 1024 card is back to 387 px (`home-links-during-1024.png` y 296-683). The dark hairline at the card's foot is the lesson's `NowLine` progress bar, about 22 % at the capture time (`NowNext.tsx:174`, `fx/NowLine.tsx:51-64`), labelled, intended. |
| Information hierarchy and usability | 15 | 5 | 15 | NOW card, one filled action, Needs you, Today. |
| Animation and interaction (code) | 15 | 5 | 15 | No entrance; the state fades once on change; `NowLine` moves by transform and is still at Off. |
| Functional completeness | 15 | 5 | 15 | Four links with class and lesson; the voice line is gated. |
| Navigation and discoverability | 10 | 5 | 10 | One tap to deck, roster, resources or board, and grading. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 and 1024 good. Not captured: 768; before a lesson at 1024 or 1280; the daily reading line. On a phone the new toast offset lands a "Register saved" toast on the tools tab (N2). |
| Accessibility | 7 | 4 | 5.6 | 44 px links, `<time>`, the live state line. No keyboard walk captured. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Words match the menu and the pages they open. |

### Attendance page: 91/100 (R10 91, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen only behind the scrim (`register-failed-1280.png`). The section strip still starts at x 256 while the eyebrow and h1 start at x 288 (y 100-130 against y 212-270; R10 N13, lead). |
| Information hierarchy and usability | 15 | 5 | 15 | "Two registers need you" first; the failed row says "Not saved" with its sentence (behind the sheet, y 476-546). |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | "N changes not saved" is still this device's count (R6 Minor 15). |
| Navigation and discoverability | 10 | 4 | 8 | Focus now returns to the lesson's row after a `?session=` sheet (in code). No keyboard walk captured. |
| Responsive behaviour | 8 | 5 | 8 | From code only, as before. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | The row and the register say "did not go through" alike. |

### Register sheet: 88/100 (88.4; R10 85.0, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The footer is clear and the three cards share a row. But:<br>• the cards' titles start at y 123 / 123 / 132, because each card's content is centred and the captions run 2 / 2 / 1 lines (N4);<br>• the footer's second line sits 33 px under its first ("2 marks" y 758, "were kept on this device…" y 791), lifted by the inline 44 px "Discard changes" (N5). |
| Information hierarchy and usability | 15 | 4 | 12 | Was 4; R10's reason (N1) is gone. A new one: when the connection drops, the save and the re-read both fail. The teacher then loses sight of every mark and the footer, and the sentence names a "Save the register" button that will not be there (N1). |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. No toast now animates over the open sheet. |
| Functional completeness | 15 | 4 | 12 | N4's wording is fixed. N1 (same state) is functional too: the marks are kept but cannot be seen, checked or changed until a read succeeds. |
| Navigation and discoverability | 10 | 5 | 10 | Was 4. Focus returns to the row after a `?session=` sheet (`TeacherAttendance.tsx:120-135`). |
| Responsive behaviour | 8 | 4 | 6.4 | The 390 failed state is captured (`register-failed-network-390.png`), but in a fine-pointer frame: it shows the keyboard hint the sheet hides on a coarse pointer (y 140-195; `MarkChip.tsx:62-63`). 375 × 812 coarse: seventh round uncaptured (N7). |
| Accessibility | 7 | 5 | 7 | Was 4. The failure is announced once (`role="alert"`, no sonner live region). Try again is visible and focused. A failing re-read moves focus to its own Try again (`:649-656`). |
| Performance | 5 | 5 | 5 | The second clone-read on failure only. |
| Design consistency | 5 | 5 | 5 | Same words on the row, the footer and the closed-sheet toast. |

### Assignments and grading, incl. video review: 87/100 (87.4; R10 87.4, bar 90)

No C7 change and no capture. Every R10 reason stands:
- the bell's `homework_submitted` route still has no test (functional 4);
- grading at 390 is not captured (responsive 4);
- the shared class read still pages through every session (performance 4);
- two tab strips and the eyebrow sit above the list on a phone (hierarchy 4);
- visual craft is not recaptured (4).

### Class page, in-lesson tools, materials: 93/100 (93.4; R10 87.0, bar 90) - PASS

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Was 4. Materials is a hub now: one clause, three headed lists on the page's left edge (`class-materials-1280.png` y 517-741). Between lessons the HUD is one still line (y 270-387). N9's phone fade is fixed in code only (no 390 Materials capture). |
| Information hierarchy and usability | 15 | 5 | 15 | Title, Give points, Open attendance, the still line, the tabs, Next lessons with its "Not saved" (`class-next-failed-1280.png`). |
| Animation and interaction (code) | 15 | 5 | 15 | The phone tab scroll is instant and moves only the strip. Chips change colour at press speed. The meter animates only while a lesson runs. |
| Functional completeness | 15 | 4 | 12 | N5 is fixed between lessons. During a class's second lesson of a day, recency still counts the first lesson's points, so its takers turn amber while children with no points stay neutral (N6). |
| Navigation and discoverability | 10 | 4 | 8 | Still no "My classes": a class page lights "Home" (`class-materials-1280.png` y 103). |
| Responsive behaviour | 8 | 4 | 6.4 | 390 seen (`class-uuid-390.png`): full-width buttons, the folded HUD, scrolling tabs. Not seen: the selected-tab reveal (N9). A phone toast now covers the tools tab (N2). |
| Accessibility | 7 | 5 | 7 | Was 4. One `aria-current` in the trail (N3 fixed). Materials groups are `section`s labelled by `h2`s. The chips say their state in words. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Was 4. The HUD draws Absent and Excused as the register does (in code). |

### Teacher navigation: 84/100 (84.4; R10 83.0, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The crumb is right now: "Teacher" and "Classes" soft, the leaf semibold (`class-next-failed-1280.png` y 30). The section strip still starts at x 256 against the page's x 288 (`register-failed-1280.png`; R10 N13, not done). |
| Information hierarchy and usability | 15 | 4 | 12 | No "My classes"; a class page lights Home. |
| Animation and interaction (code) | 15 | 5 | 15 | The sidebar's foot fade is a mask toggled without animation, set only while more is below (`Layout.tsx:111-122, 420-426`). |
| Functional completeness | 15 | 4 | 12 | `journal_collaboration` → `/teacher/journal`, no class (A42, deferred with a reason). |
| Navigation and discoverability | 10 | 4 | 8 | The crumb and the phone bar name a "Classes" level the teacher's menu does not have (`class-uuid-390.png` y 28). |
| Responsive behaviour | 8 | 4 | 6.4 | The phone-bar rule is seen. The Toaster's `mobileOffset` puts toasts on the tools tab (N2). |
| Accessibility | 7 | 5 | 7 | Was 4. One `aria-current="page"` per trail (`AdminTopBar.tsx:150-156`, breadcrumbs test). |
| Performance | 5 | 4 | 4 | Two more observers in the shell, each cleaned up. `--hec-sticky-top` is re-measured per route with `querySelectorAll`. Fine, but not free. |
| Design consistency | 5 | 4 | 4 | "Classes" in crumb and bar; no menu entry. |

### Payroll page: 87/100 (87.0; R10 86.0, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Was 4. The warn card is gone. The same words "Figure unavailable" are now drawn two ways on one card: Earned's is soft (y 607), Projected's is full ink like a figure (y 674). N3. |
| Information hierarchy and usability | 15 | 5 | 15 | Earned is the statement's only emphasis; Lost income is quiet (y 746-770). |
| Animation and interaction (code) | 15 | 5 | 15 | Nothing animates. |
| Functional completeness | 15 | 4 | 12 | Projected's caption reads "Figure unavailable from 2 scheduled lessons" (y 698; `TeacherPayroll.tsx:445`), a sentence with no meaning. N3. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The unavailable state is captured at 1280 only; the builder's own list asked for 375 too. |
| Accessibility | 7 | 4 | 5.6 | The tools tab still peeks 24 px wide (x 1255-1280, y 828-884). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Was 4. Sentence case, "lessons", "Lesson details", "Your lessons in …"; the closed-month line says "Earned" (`4ba8817d`). |

## 4. R10 findings: state in R11

### R10's own findings

| R10 finding | State | Evidence |
|---|---|---|
| N1 (Major): the error toast over Try again; the failure said twice | **Fixed, seen** | No toast while open (`AttendanceDrawer.tsx:398-407`); app Toaster mounted and held (`c7tch.ts:43-49`); `register-failed-1280.png`, `register-failed-network-390.png`. The lead's offset half is new N2. The re-read-fails state is new N1. |
| N2: home link alone at 390 and 1024 | **Fixed, seen** | 390 before and during, 1024 during, 1280 during. Before a lesson at 1024 and 1280, and anything at 768, not captured. The daily reading's own line is in code only (`NowNext.tsx:160-171`). |
| N3: "Classes" a second current page | **Fixed (lead), seen** | `AdminTopBar.tsx:150-156`; `class-next-failed-1280.png` y 30; `breadcrumbs.test.mjs` case. |
| N4: "the server said" for the app's words | **Fixed; network wording seen** | `teacherDay.ts:78-114`; `register-failed-1280.png` y 836-857. The server's-own-words branch (`&fail=server`) is not captured. |
| N5: chips judge engagement between lessons | **Fixed in code; a residue** | `liveChip.ts:44`. Not seen open. On two-lesson days the inversion remains during the second lesson (new N6). |
| N6: Excused drawn as Absent, struck through | **Fixed in code** | `liveChip.ts:42-43`; `LiveEngagementHUD.tsx:304-305, 312-317`. Not seen. |
| N7: "Lesson deck" alone on a second row | **Fixed, seen** | `register-failed-1280.png` y 97-186. Titles misaligned (new N4). |
| N8: Materials listed twice, empty face | **Fixed, seen** | `class-materials-1280.png`. "Homework and notes" is not a menu name (the menu says "Assignments" and "Class notes & reports"), though the status says the lists use "the menu's words". A nit, not a finding. |
| N9: phone active tab under the fade | **Fixed in code, not seen** | `TeacherClassDetail.tsx:85-96, 427`. No 390 Materials capture (`class-uuid-390.png` has Calendar selected). |
| N10: Journal button repeats the picker | **Fixed in code, not seen** | `TeacherJournalViewEnhanced.tsx:271-295`. No Journal capture this round. |
| N11: payroll warn card, Title Case, "Sessions" | **Fixed, seen** | `payroll-unavailable-1280.png` y 461-800. The same edit left a broken caption (new N3). |
| N12: captures that did not show their state | **Mostly fixed** | The closed-sheet row, the unavailable payroll, the UUID class and the app's Toaster are all done. Left: the network capture fails only the save (N1); the 390 frames are a fine pointer (N7); several states still unseen (N7). |
| N13: section strip 32 px left of the page | **Not fixed (lead)** | `Layout.tsx:727` unchanged; seen again in `register-failed-1280.png` (strip x 256, page x 288). |

### Older findings carried through R10

| Finding | State | Evidence |
|---|---|---|
| R7: register focus after a `?session=` sheet | **Fixed in code** | `TeacherAttendance.tsx:120-135`, `TodayRegisterList.tsx:187, 266`. No keyboard walk captured. |
| R7 N7: payroll "Figure unavailable" at h1 | **Fixed, seen** | `payroll-unavailable-1280.png` y 607. |
| R8 N7: sonner's 400 ms toast with height | **Not fixed** | `ui/sonner.tsx` gained offsets only. |
| R9 N5: the toast on the tools tab | **Worse on a phone** | `mobileOffset={{ bottom: 72 }}` (`ui/sonner.tsx:22-23`) now places a toast exactly over the tab (N2). Desktop is clear (right 64). |
| R6 Minor 15: device draft count | **Not fixed** | Unchanged. |
| R6 Major 2's bell test; `journal_collaboration` | **Not done** | `NotificationBell.tsx:142-143`; KNOWN_ISSUES A42; no `homework_submitted` case in `navigation-reachability.test.mjs`. |
| "My classes" in the menu | **Not done** | `class-materials-1280.png` y 103: Home lit on a class page. |
| Register at 375 × 812 coarse | **Not captured** | Seventh round. The 390 frame is a fine pointer (N7). |

### Builders' and the lead's claims checked

| Claim | Holds? |
|---|---|
| C7-TCH N1: "the read's error … says the save's failure … and takes the focus" | **True as code, and that state is the problem.** It replaces the list and the Save bar, says nothing of the kept marks, and names a "Save the register" button that will read "Try again" (N1). |
| C7-TCH capture `c7-register-failed` "&fail=network: what a dropped classroom connection gives" | **No.** The fake fails only `mark-attendance` (`c7tch.ts:97-107, 123`); the register's reads succeed, which a dropped connection does not allow. The state a dropped connection gives is not captured (N1). |
| C7-TCH N2: "no row of one anywhere from 320 to 1920" | **Holds where captured** (390, 1024, 1280). The test models columns from the class string (`quietLinks.ts:85-105`), not the rendered rows, but the captures agree. |
| C7-TCH N7: "three fit one row" | **Yes**, seen. Their titles do not align (N4). |
| C7-TCH N8: "under the menu's words" | **Partly.** "Teaching materials" and "Student work" are menu names; "Homework and notes" is not. |
| C7-TCH N11: "Fixed" | **Yes for the asked items.** The touched caption still reads "Figure unavailable from 2 scheduled lessons" (N3). |
| C7-TCH "Capture … 375 × 812 and 1280" (register), "375 and 1280" (payroll) | **Not delivered.** The register is captured at 390 in a fine-pointer frame; payroll at 1280 only. |
| Lead `18605fb7`: "The Toaster sits clear of the classroom-tools tab and the sheets' footers" | **No.** On a phone the toast now covers the tab. On desktop a toast still lies on a right-hand sheet's footer (N2). |
| Lead: one current crumb | **Yes**, seen and tested. |
| Lead: sidebar foot fade | **Plausible in code, not seen** (the teacher menu fits at 900 px). Tailwind normalises `calc(100%-2.5rem)`, so the mask is valid. |
| Lead `4ba8817d`: payroll copy says "Earned" | **Yes** (`payrollReports.ts`; `TeacherPayroll.tsx:371, 418`). |

**Tally:**
- R10's thirteen findings:
  - 7 fixed and seen (N1, N2, N3, N4 for the network case, N7, N8, N11);
  - 4 fixed in code only (N5, N6, N9, N10);
  - 1 mostly fixed (N12);
  - 1 not fixed (N13).
- Older items:
  - 2 fixed (R7 focus in code, R7 N7 seen);
  - 1 made worse on a phone (R9 N5);
  - 5 still open (R8 N7, R6 Minor 15, the bell and A42, "My classes", the 375 coarse capture).

## 5. New findings, most severe first

No Blockers. One Major.

**[Major] N1. When the connection drops, the register's re-read fails too: every mark and the Save bar disappear, the error does not say the marks are kept, and it names a button that will not be there. The capture said to show this case does not.**
- **Evidence:**
  - After a failed save, `onError` reads the register again (`AttendanceDrawer.tsx:411`). With the app's `retry: 1` (`App.tsx:117`), that read fails twice about a second later when the network is down.
  - `studentsFailed` is react-query's `isError` (`:234`). In v5 that is true after a failed refetch even though the earlier data is still held (an `isRefetchError`).
  - Three parts are drawn only while `!studentsFailed`: the rows (`:1216`), the search (`:1190`) and the whole footer with Save, the tally, "Discard changes" and the alert (`:1249`). They are replaced by C7's `ErrorState` (`:1159-1167`).
  - The error reads: "Not saved, and the register could not be read again. At 04:41 the save did not go through: No answer came back from the server. Check the connection. Try again reads the register; then Save the register sends your marks again."
    - Nothing says the marks are still here.
    - Once the read succeeds, the footer's button reads "Try again", not "Save the register", because `failure` is still set (`:1340`).
  - When does this happen?
    - With the device marked offline, react-query pauses both the save and the read (network mode "online"), so the sheet shows the slow-save sentence instead. That is fine.
    - The case above is a classroom on Wi-Fi with no internet, or a server it cannot reach: `navigator.onLine` is true and every request fails.
    - The builder's own status says "a dropped connection takes both" (C7-TCH N1).
  - `register-failed-network-390.png` and `register-failed-1280.png` show the list and the footer intact, because the harness fails only `mark-attendance` (`c7tch.ts:105-106, 123`) and lets the reads succeed. Its comment calls this "what a dropped classroom connection gives". It is the transient-blip case.
- **Why it matters:**
  - This is the register's commonest real failure: in class, on school Wi-Fi.
  - The teacher sees all sixteen marks vanish under the words "Not saved". Nothing on screen says they are kept, so a teacher may mark again from memory, or give up and mark on paper.
  - They cannot check or change a mark until the network returns, and the instruction then points at a button with another name.
  - The marks are not lost: they are kept in state and on the device, and come back when a read succeeds. The harm is what the teacher believes and cannot do in those minutes.
- **Fix (TCH):**
  - Treat a failed *re-read* that still has data as a note, not a page:
    - draw the full `ErrorState` only for `isLoadingError` (no data);
    - with data in hand, keep the rows and the footer, and add one line to the footer's alert: "The register could not be read again either. Your marks are still here; Try again will check and send them when the connection is back."
  - If the full error must stay, its body must:
    - say "Your N marks are kept on this device";
    - name the footer's real label ("then Try again sends them");
    - keep "Discard changes" reachable.
  - Add `&read=fail` to `c7-register-failed` so the reads fail after the save, and capture it at 375 × 812 coarse and 1280.
  - A case in `register-draft.test.mjs`: after a failed save and a failed re-read, the rows and the Save bar stay rendered.
- **Files:** `src/components/admin/class/AttendanceDrawer.tsx` (shared with admin; TCH edited it this round), `preview/visual-ux/screens/c7tch.ts`, `scripts/pgtest/register-draft.test.mjs`.

**[Minor] N2. The Toaster's new offsets put a phone toast on the classroom-tools tab and do not clear a sheet's footer on desktop, though the comment says both.**
- **Evidence:**
  - `ui/sonner.tsx:20-23`: `offset={{ right: 64, bottom: 24 }}`, `mobileOffset={{ bottom: 72 }}`.
  - Sonner 1.7.4 uses the mobile offsets up to 600 px, with 16 px sides: the toast spans the width minus 32 px, its foot 72 px above the viewport's bottom.
  - On every phone capture the tools tab sits at y 700-755 of an 844 px viewport, 89-144 px from the bottom (`class-uuid-390.png`, `home-links-during-390.png`, `r9\tools-bar-390.png`, all x 411-455).
  - A one-line toast (about 52 px) covers 72-124 px from the bottom, and one with a description (about 70 px) covers 72-142, so either covers the tab's lower half or nearly all of it. The old 16 px offset sat at 16-68 / 16-86, below the tab.
  - On desktop the toast now runs x 860-1216, y about 806-876. A right-hand sheet's footer runs x 608-1280, y 690-900 (`register-failed-1280.png`), so the toast still lies on Try again's foot and the alert.
  - The register no longer toasts while open, so on desktop this matters only for other sheets.
- **Why it matters:** on a phone, "Register saved · Sunflowers, 02:12 lesson" (the home's and the class page's register confirm by toast, `confirm="toast"`) now sits on the tools tab for 4 s. The tab is the teacher's next tap in class: points, the timer. R9 N5 asked for the opposite.
- **Fix (lead):**
  - On a phone, move toasts above the tab or to the top: `mobileOffset={{ bottom: 160 }}`, or `position="top-center"` below `sm`. Better, have the launcher publish its rect as a CSS variable and offset by it.
  - On desktop, offset by the open sheet's width while one is open (`[data-state=open][role=dialog]`), or place toasts top-right from `md`.
  - Correct the comment.
- **File:** `src/components/ui/sonner.tsx` (lead).

**[Minor] N3. Payroll with no earned figure: "Figure unavailable from 2 scheduled lessons", and the same words drawn as a quiet line once and as a figure once.**
- **Evidence (`payroll-unavailable-1280.png`):**
  - Earned: "Figure unavailable" in soft ink at body size (y 607).
  - Projected for the month: "Figure unavailable" in full ink at the figure's place (y 674; `TeacherPayroll.tsx:448`, `formatVND(totalProjected, { fallback })` inheriting `text-hec-ink`).
  - Under it, "Figure unavailable from 2 scheduled lessons" (y 698). The template is `"<+amount> from N scheduled lessons"` with the amount swapped for the words (`:444-445`). C7 edited this line to add "lessons".
  - Three "Figure unavailable"s in one card, and nowhere a sentence saying why or what to do.
- **Why it matters:** the owner's rule is "a missing field shows 'figure unavailable', never a browser price". That is kept. But the card reads as broken: one sentence that says nothing, and an unavailable projection styled more strongly than the unavailable pay it depends on.
- **Fix (TCH):**
  - Draw every unavailable value as Earned's is (`text-hec-ink-soft font-normal`).
  - Make the caption "2 scheduled lessons still to come" when the amount is unknown, and "+X from 2 scheduled lessons" otherwise.
  - Say once, under the statement's description: "Payroll did not send this month's amounts; they show here once it does." (one quiet line, or FIN's `WITHHELD` copy if it fits).
  - Capture at 375 and 1280.
- **File:** `src/pages/TeacherPayroll.tsx` (TCH).

**[Minor] N4. The register's three header cards are one row now, but their titles start at two heights.**
- **Evidence:**
  - `register-failed-1280.png`: "Lesson report" and "Who's speaking" at y 123, "Lesson deck" at y 132.
  - The icons also sit at three heights (y 146, 142, 141).
  - Each card is a `Button` (`items-center`), so its content is centred vertically; the captions run 2, 2 and 1 lines (`AttendanceDrawer.tsx:948-998`, captions at `:956, 974, 994`).
- **Why it matters:** three cards in a row read as a set only when they start on one line. This is the register's header, seen every lesson.
- **Fix:** add `sm:items-start` to the three cards (keep the phone's `items-center`, where they are one-line buttons), and align the icon to the title with `mt-0.5`.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx` (shared; the lead decides who edits).

**[Minor] N5. The failed footer's sentence breaks into two lines 33 px apart, because "Discard changes" is a 44 px inline box.**
- **Evidence:**
  - `register-failed-1280.png`: "Your marks are still here. Try again sends them again. 2 marks" at y 758, then "were kept on this device from earlier. Discard changes" at y 791. Lines elsewhere in the sheet are about 20 px apart.
  - The same in R10's capture (y 780 → 812). Pre-existing, not raised.
  - `TextLink` is `inline-flex min-h-hec-target` (`TextLink.tsx:16`), placed inline in the sentence (`AttendanceDrawer.tsx:1320-1328`).
- **Why it matters:** at the failure moment the footer should read as one calm paragraph. It reads as two, with "2 marks" stranded at a line end.
- **Fix:** end the sentence, then put "Discard changes" on its own line as a block-level `TextLink` (it keeps its 44 px target), or give the inline link `min-h-0` with an invisible hit area (`relative before:absolute before:-inset-y-3`).
- **File:** `src/components/admin/class/AttendanceDrawer.tsx`.

**[Minor] N6. During a class's second lesson of the day, Live engagement still judges by the first lesson's points.**
- **Evidence:**
  - The chips' recency comes from `lastActivityAt`, the latest point of the whole school day (`point_transactions` with `date = today`, `LiveEngagementHUD.tsx:99-103, 136-153`), not from the running lesson.
  - The read itself expects two lessons a day (`:104-106`, R2 N8).
  - So in the second lesson:
    - a child who earned points in the first is "cold": the amber warn tint, "Last engaged 180 min ago" (`liveChip.ts:52-57`);
    - a child with no points all day is neutral: "No activity yet this lesson".
  - R10 N5's inversion is fixed between lessons but survives here. In code; not captured.
- **Why it matters:** the children who took part earlier are flagged as the quiet ones from the first minute of the second lesson, while those who never did look fine.
- **Fix (TCH):**
  - Count recency only from points created at or after the running lesson's start (`created_at >= <date>T<start_time>` on the school's zone). Keep `pointsToday` for the words.
  - A case in `teacher-pages-c1` with two lessons.
- **File:** `src/components/teacher/LiveEngagementHUD.tsx` (TCH).

**[Minor] N7. The captures still leave the phone register and four fixes unseen.**
- **Evidence:**
  - The 390 frames run in a desktop browser with a fine pointer. `register-failed-network-390.png` shows "Keyboard: 1 Present, 2 Absent, 3 Excused; …" (y 140-195), which the sheet hides on a coarse pointer (`MarkChip.tsx:62-63`). So it is not the phone a teacher holds, and 375 × 812 coarse is uncaptured for the seventh round.
  - Not captured:
    - the Materials tab at 390 (N9);
    - the HUD chips open, between lessons and during one (N5, N6);
    - the Journal note under the picker (N10);
    - the daily reading's own line;
    - the home before a lesson at 1024 and 1280;
    - any 768;
    - payroll at 375;
    - the `&fail=server` wording;
    - anything in dark mode.
- **Why it matters:** two of the four interfaces short of their bar need exactly these states to be judged.
- **Fix (lead, preview):**
  - Emulate a coarse pointer in the phone frame (`matchMedia` override, or CDP touch emulation).
  - Add the captures listed, including N1's `&read=fail`.
- **Files:** `preview/visual-ux/phone.html` (or the capture script), `screens/c7tch.ts`.

## 6. What is genuinely good and must not be lost

- **The register's failure footer, when the read is fine:**
  - one badge and one sentence that reassures;
  - one alert that names the cause without blaming the server for the app's words;
  - one primary, visible, with nothing on top of it (`register-failed-1280.png`, `register-failed-network-390.png`).
- **A toast only when nothing else can say it**, on both the success and the failure path (`AttendanceDrawer.tsx:393, 404`).
- **"The server said" kept for the server's own sentence**, by a pure, tested rule (`saveFailureOf`). A request with no answer says "Check the connection", the only useful next step.
- **The NOW card's four links:** 2 × 2 on a phone and a laptop, one row from 1280, with no orphan. Leaderboard takes Resources' place only while the lesson runs. `NowLine` is labelled and still at Off.
- **Next lessons, the attendance page and the home tell one story about an unsaved register**, from one note with one rule (`class-next-failed-1280.png` y 578-606).
- **Live engagement is honest between lessons.** It shows Absent and Excused as the register does, with words, and strikes nothing through.
- **Materials is a hub, not an empty state.** Payroll's statement has one emphasis, and the money that is not pay is quiet.
- **The crumb names one place as "here"**, to the eye and to a screen reader, and a test holds it.
- **No rpc, write, rule or proof check moved in C7.** The register's save call and what marks a child present are as before.

## 7. What I could not judge and why

- **Motion:** from code only (reduced motion is forced in the captures).
- **The state a dropped connection really produces** (N1): not captured; judged from code and react-query 5.83's documented `isError` semantics.
- **N5, N6, N9, N10:** fixed in code, no capture.
- **The phone register on a coarse pointer** (N7).
- **The sidebar's foot fade:** the teacher menu fits at 900 px, so nothing fades in any capture.
- **`--hec-sticky-top` on a teacher page:** no teacher capture with a sticky table head or bar.
- **Dark mode:** no R11 dark capture.
- **Keyboard walks:** the home, the attendance page (including the new focus return) and the register.
- **Grading and the video review:** no change, no capture.

## 8. What would raise each score to its bar

- **Home (95, now 97.0): passes.** To hold it:
  - capture 768, and before a lesson at 1024 and 1280;
  - fix N2's phone offset (responsive 5): 98.6;
  - a keyboard walk (accessibility 5): 100.
- **Attendance page (95, now 91):** as in R10:
  - recapture the page uncovered, with N13 fixed (craft 5);
  - the device count checked against the server (functional 5);
  - a keyboard walk including the new focus return (navigation 5).

  That gives about 100.
- **Register (95, now 88.4):**
  - N1 (hierarchy 5, functional 5): 94.4;
  - N4 and N5 (craft 5): 98.4;
  - the 375 × 812 coarse capture, failed state included, with N1's `&read=fail` (responsive 5): 100.
- **Grading (90, now 87.4):**
  - the bell-route test (functional 5);
  - a 390 capture with the 44 px tab (responsive 5).

  That gives about 92.
- **Class page (90, now 93.4): passes.** To hold it:
  - N6 (functional 5): 96.4;
  - "My classes" lit (navigation 5): 98.4;
  - N9 seen at 390 with N2 fixed (responsive 5): 100.
- **Navigation (90, now 84.4):**
  - "My classes" lit on a class page (hierarchy 5, discoverability 5): 89.4;
  - N13 (craft 5): 93.4, past the bar;
  - N2 (responsive 5): 95.
- **Payroll (90, now 87.0):** N3 (craft 5, functional 5) plus the unavailable state captured at 375 (responsive 5): 95.6.
