# R9-TEACHER: the teacher portal, round 9 (after C5)

Reviewer: independent, read-only. I built none of this and wrote none of the earlier reviews.

- **Code read** at HEAD `16b17292` (main). Candidate `194632c6` (checkpoint 8).
- **Diffs read:**
  - the C5 teacher merge `8b72c917` (`aurelia/c5-tch`: `54ee6a32`, `684c5c2c`, `520926ad`, `db3c9d8d`, `5bd8ed8d`);
  - C5 ADM's part of the teacher day (`4437949f`: `ClassLessonsBlock.tsx`, the week grid's length gate, the `AttendanceDrawer.tsx` invalidations);
  - the lead's Hanoi month defaults (`78283d16`);
  - another session's `892f69f9` ("Teaching materials opens on today's lesson deck"), merged into the candidate by `29e648ba` / `194632c6`. It changes the teacher home's links, the register sheet's header, the class page's Materials tab and the menu's Teaching materials entry;
  - after the candidate, on main: the voice session's `b026baaa` (`RollCallLessonAction` in `LessonActions.tsx`, `VoiceStatusPill` in `Layout.tsx`) and `83833a62` (the register header's phone row). Named as theirs below.
- **Screenshots looked at:**
  - after: every file in `r9\teacher\` (home 390 / 1024 / 1280, journal 1280, slow 390, toast 1280, tools bar 390) and `r9\admin\class-next-saved-1280.png`;
  - before: `r8\teacher\c4-register-toast-1280`, `c4-register-failed-390`; `r7\teacher\w-tch-home-1024`.
- **Conditions:** made-up data, reduced motion forced, 390 px is a phone frame. The fixture's odd times are not defects.
- **The captures predate the candidate.** They were written 13:39-14:04 on 1 Dec; `892f69f9` landed at 14:55 and the candidate at 15:17. So the home's fifth link, the register's third header card and the class page's eight Materials links are judged from code only (N1, N2, section 7).
- **What I did not run:** no tsc, vite, tests or dev server; git read-only.
- **Motion is judged from code, not seen.**

## 1. Verdict

| Interface | R8 | R9 | Bar | Result |
|---|---|---|---|---|
| Teacher home | 92 | **92** | 95 | NEEDS REFINEMENT |
| Attendance page | 90 | **91** | 95 | NEEDS REFINEMENT |
| Register sheet | 89 (89.4) | **92** (92.4) | 95 | NEEDS REFINEMENT |
| Assignments and grading, incl. video review | 87 (87.4) | **87** (87.4) | 90 | NEEDS REFINEMENT |
| Class page, in-lesson tools, materials | 82 | **87** (87.4) | 90 | NEEDS REFINEMENT |
| Teacher navigation | 84 | **84** | 90 | NEEDS REFINEMENT |
| Payroll page | 86 | **86** | 90 | NEEDS REFINEMENT |

No Blockers and no Majors this round. Nothing passes.

### What C5 got right, checked in code and, where captured, on screen

- **R8's one Major (N1) is fixed and seen.**
  - The read is keyed `[DAY_LESSONS_KEY, "class-next", classId, today]` (`ClassLessonsBlock.tsx:75`). The register's save, teacher swap, cancel and move all invalidate `[DAY_LESSONS_KEY]` (`AttendanceDrawer.tsx:357, 410, 1393, 1407`), and nothing writes to that key family with `setQueriesData`, so the shared prefix is safe.
  - The row's "Mark attendance" / "Check marks" opens the same sheet in place (`:129-135, :141`), with the default toast. One act, one route, one confirmation.
  - `class-next-saved-1280.png` y 595-622: after the row's own save, "Today 11:34 – 13:04 · Lesson held · Check marks".
  - `toast-1280.png`: the toast and "Lesson held" on screen together after a week-block save, where R8's `c4-register-toast-1280.png` y 608 showed "Register not marked".
  - A source test guards it (`schedule-grid-c5adm.test.mjs:109`).
- **The tools tab is 44 × 56 and the 1.5 s poll is gone.** `w-11`, `TAB_W = 44`. The clear test also probes `vw - 48`, a 4 px margin (`ClassroomToolsLauncher.tsx:154-157, 207`). It now measures on route change, resize, scroll end and child-list changes, at most once per 400 ms (`:312-356`).
- **The home's links fit one line at 1280.** `home-1280.png` y 543, and the NOW card is 291 px tall (y 296-587), as in R7.
- **Both day lists say "to".** `home-1280.png` y 745: "08:44 / to 09:44", as the attendance page does.
- **The Journal's clear button no longer promises every class.** `journal-1280.png` y 400: "Choose another class".
- **Two of R8's three missing states are now seen:**
  - `slow-390.png` y 693-828: "Still saving", the tally, and an honest sentence ("Your marks stay on this device until the server answers; you can wait or close the register"), with Save disabled as "Saving…";
  - `toast-1280.png`: the toast.
- **R7 N6 is fixed (C5 ADM).** A teacher on a class page no longer gets the week box's wrong-length timer: `showVarianceChip = isAdmin || !singleClass` (`PremiumCalendar.tsx:429`) is passed as `showVariance` (`:687`, `TimeGridView.tsx:124`).
- **The month defaults follow Hanoi** (`78283d16`). The teacher's own payroll page already used `monthKey()` (`TeacherPayroll.tsx:57`); the admin's view of a teacher now does too (`TeacherProfile.tsx`, `TeacherProfileOverview.tsx`).

### Why nothing passes

1. **Captures are missing or wrong for the riskiest new states:**
   - the tools bar capture shows no bar (fourth capture in a row; N4);
   - the candidate's own home, register header and Materials tab were never captured (they postdate the captures);
   - the toast is shown in sonner's default skin, not the app's (N5).
2. **The home at 1024 still leaves a link alone on its line.** It is R7 N9's 1024 half, now captured (`home-1024.png` y 639). The candidate's fifth link does the same on a phone while a lesson runs (N1).
3. **Lead-owned carry-overs are untouched:**
   - the crumb "Teacher › Classes" → home;
   - `journal_collaboration` → a bare Journal, and no test for the bell's routes;
   - payroll's h1-sized "Figure unavailable";
   - no "My classes" (a class page lights "Home", `toast-1280.png` y 103);
   - the failed-save footer (R8 N3);
   - the toast's 400 ms height transition (R8 N7).
4. **New small truths on the class page:**
   - Next lessons ignores a failed or unfinished save that the home and the attendance page report (N3);
   - "Each opens on this class" is false for one of the Materials links (N2);
   - Live engagement counts Excused children as present (N6).

## 2. Checks carried from R8

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | "Saved" and the toast only in `onSuccess` (`AttendanceDrawer.tsx:349-370`). The slow state holds Save disabled and says why (`slow-390.png`). |
| A save confirmed on every entry point | **Yes, seen** | The toast (`toast-1280.png`). "Lesson held" on the row above it (`toast-1280`, `class-next-saved-1280`). None beside a refused Held (`:366-369`). |
| TA restrictions | **Aurelia unchanged; one question** | The hero links are still teacher-only (`TeacherDashboard.tsx:183-184`). The voice session's daily reading is not gated the same way (N9). |
| Absent red with its word | **Yes** | `slow-390.png` y 486-527: red "Absent" with its ×. |
| Teacher motion within 200 ms on repeated tasks | **Mostly** | Tab 140 ms, transform only. The toast is still sonner's 400 ms, including height (R8 N7, not fixed). |
| Money never animated, truncated or invented | **Yes** | Nothing on the payroll page or the home's figures changed. |
| Class and lesson context on every link | **Mostly** | The new "Lesson deck" link carries class and lesson (`TeacherDashboard.tsx:187`). "Picture sets" on the class page carries neither (N2). `journal_collaboration` is still bare (`NotificationBell.tsx:142-143`). |
| The register and proof (AGENTS.md) | **Unchanged** | No C5 diff touches the proof lock, the marks or the save. The lock still sits inline (`slow-390.png` y 391). |

## 3. Scores

### Teacher home: 92/100 (R8 92, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | At 1280 the card is tidy again: links on one line (y 543), card 291 px, rows "to". At 1024 (`home-1024.png`):<br>• "Class roster · Materials · Homework to grade" (y 595), then "Leaderboard" alone (y 639);<br>• the card is 387 px (y 296-683);<br>• each row's two links stack 52 px apart (y 821 / 873).<br>R7 flagged the same orphan (`w-tch-home-1024.png` y 639). At the candidate a fifth link makes the phone orphan it too (N1). |
| Information hierarchy and usability | 15 | 5 | 15 | NOW card, one filled action, Needs you, Today. Unchanged and right. |
| Animation and interaction (code) | 15 | 5 | 15 | No entrance. The tab is a 140 ms transform. |
| Functional completeness | 15 | 5 | 15 | Unchanged; the counts and money guards hold (R8). |
| Navigation and discoverability | 10 | 5 | 10 | Hero links carry class and lesson. "Lesson deck" (`892f69f9`) adds home → deck in one tap. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 is clean: the tab (x 411-455, y 700-756) is clear of "See them →" (y 711, ends x 187) and "Open attendance →" (y 787). 1024 has the orphan and the stacked row links. 768 and the TA home were not captured. The candidate's five links at 390 are unseen. |
| Accessibility | 7 | 4 | 5.6 | The tab is now a 44 px target. Still no keyboard walk captured. |
| Performance | 5 | 5 | 5 | One counted read. |
| Design consistency | 5 | 4 | 4 | Time ranges now follow one rule: "–" inline, "to" when stacked. But at the candidate the hero's "Materials" opens Resources while the menu's "Teaching materials" opens Lesson decks & books (`navSections.ts:110-116`; N2). |

### Attendance page: 91/100 (R8 90, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Not recaptured. R8's double green badge ("Lesson held" + "Saved at") is unchanged in code. |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | "N changes not saved" is still this device's count (R6 Minor 15). |
| Navigation and discoverability | 10 | 4 | 8 | No keyboard walk. |
| Responsive behaviour | 8 | 5 | 8 | Kept at 5, but now from code only. The tab is 12 px wider than R8's proof (x 411 against the cards' edge at x 423), not recaptured. By code that strip is card padding and the dodge clears controls. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | R8 N5 fixed: the home's rows say "to" too. |

### Register sheet: 92/100 (92.4; R8 89.4, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The slow footer is calm and short (`slow-390.png` y 657-844). R8 N3's failed footer is unchanged: "Not saved" three times and the split sentence (`AttendanceDrawer.tsx:1242, 1270-1275`). The toast's start time wraps alone and reads like a save time (N5). |
| Information hierarchy and usability | 15 | 5 | 15 | Slow: badge, tally, the reason, the disabled button. Failed: Try again is the one primary. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged; R8 N7 (sonner 400 ms with height) is still open and Minor. |
| Functional completeness | 15 | 5 | 15 | Both states R8 could not see are now seen: Still saving (`slow-390.png`) and the toast with the row (`toast-1280.png`). |
| Navigation and discoverability | 10 | 4 | 8 | Closing a `?session=` sheet still returns focus to `<body>` (R7). |
| Responsive behaviour | 8 | 4 | 6.4 | The 375 × 812 capture is still missing (fifth round). At the candidate the header has a third card, "Deck" (`892f69f9`, another session). Its own fix message says it clipped "Speaking" below sm until `83833a62` (after the candidate, on main). Unseen either way. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Assignments and grading, incl. video review: 87/100 (87.4; R8 87.4, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | No change in C5 and no capture. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged: two tab strips and the eyebrow above the list on a phone. |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | Still no test for the bell's `homework_submitted` route (`teacher-pages-c1.test.mjs` has no `NotificationBell` case). The video heading still leaves with the first video's card. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | Grading at 390 with the (now wider) tab was not captured. |
| Accessibility | 7 | 5 | 7 | Unchanged. |
| Performance | 5 | 4 | 4 | Unchanged: the shared class read pages through every session. |
| Design consistency | 5 | 5 | 5 | Unchanged. |

### Class page, in-lesson tools, materials: 87/100 (87.4; R8 82, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Next lessons is clean, and the timer is gone for a teacher. But:<br>• the Materials tab now holds eight centred links in four label patterns (N2);<br>• the toast covers the tools tab's left 12 px (`toast-1280.png` x 1236-1248; N5);<br>• Live engagement's leaf dot and empty meter sit above the lessons when none runs (N6). |
| Information hierarchy and usability | 15 | 5 | 15 | The lesson's time and state come first, and the register opens in place. |
| Animation and interaction (code) | 15 | 5 | 15 | Tab transform 140 ms, none at reduced or Off. The row's badge swaps without the home's one-time fade (`StateChange`), which is acceptable on a working screen. |
| Functional completeness | 15 | 4 | 12 | N1 is fixed and seen. Not 5:<br>• Next lessons reads no device note, so a failed save here leaves the row on "Register not marked · Mark attendance" while the home says "Not saved · Open and try again" (N3);<br>• "Picture sets" does not open on this class, though the sentence says each link does (N2);<br>• Live engagement counts Excused as present (N6). |
| Navigation and discoverability | 10 | 4 | 8 | Fixed: the two routes are now one. Still: the crumb "Teacher › Classes ›" with "Classes" → home (`breadcrumbs.ts:33`; `toast-1280.png` y 30), and the menu lights "Home" (y 103). |
| Responsive behaviour | 8 | 4 | 6.4 | No 390 class capture this round. Resources and Journal at 390 are still not captured. On a phone the toast covers the tab for its 4 s (N5). |
| Accessibility | 7 | 5 | 7 | The tab is 44 × 56. Next lessons is an `<ol>` with `<time>`. The register's trigger is a real button, so focus returns to it (Radix); Safari does not focus a tapped button, so on iPad focus returns to `<body>`. |
| Performance | 5 | 4 | 4 | The interval is gone. The observer watches the whole `<body>` subtree on every staff page; it is bounded to one measure per 400 ms, but that is faster than the old 1.5 s on any page that adds and removes nodes continuously (N8). |
| Design consistency | 5 | 4 | 4 | "Picture sets" here, "Language support" in the menu; "Materials" means Resources on the home and Lesson decks in the menu (N2). |

### Teacher navigation: 84/100 (R8 84, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | Unchanged; the Install control is themed (`home-1280.png` y 800-843). |
| Information hierarchy and usability | 15 | 4 | 12 | Still no "My classes": a class page lights "Home" (`toast-1280.png` y 103). |
| Animation and interaction (code) | 15 | 4 | 12 | The marker glide is unchanged. The voice session's header pill scales its dot with the live voice and has no reduced-motion or Off branch (N9). |
| Functional completeness | 15 | 4 | 12 | `journal_collaboration` → `/teacher/journal` with no class (`NotificationBell.tsx:142-143`). |
| Navigation and discoverability | 10 | 4 | 8 | The crumb root "Teacher" and "Classes" → home (R6 Minor 7). "Teaching materials" now enters Lesson decks & books (`navSections.ts:110-111`), while the home's "Materials" opens Resources. |
| Responsive behaviour | 8 | 4 | 6.4 | Tab strips cut at 390 (R8) were not recaptured. The phone header gains a 44 px voice pill beside the bell when voice points is on (`Layout.tsx:548`), so long titles wrap sooner. Unseen. |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, labelled nav, 44 px entries. |
| Performance | 5 | 4 | 4 | Pure matching. |
| Design consistency | 5 | 4 | 4 | The crumb and the menu still name one place two ways. |

### Payroll page: 86/100 (R8 86, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | `TeacherPayroll.tsx:416`: "Figure unavailable" is still `text-hec-h1`, `whitespace-nowrap shrink-0` (R7 N7). |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 5 | 15 | Nothing animates. The tab now peeks 24 px (was 14). |
| Functional completeness | 15 | 4 | 12 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | Never captured in its unavailable state, at any width. |
| Accessibility | 7 | 4 | 5.6 | The peeking tab is a 24 px target at every width, including phones (`ClassroomToolsLauncher.tsx:358-363`). With a 44 px tab a full tab would cover the money column on a phone, so the peek is the right trade; it is still under the contract's 44 px. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Lost Income's amount is still "—" with its words in the caption. |

## 4. R8 findings: state in R9

### R8's own findings

| R8 finding | State | Evidence |
|---|---|---|
| **Major N1**: Next lessons not refreshed; two routes | **Fixed, seen** | `ClassLessonsBlock.tsx:75, 129-141`; `AttendanceDrawer.tsx:357`. `class-next-saved-1280.png` y 595-622 and `toast-1280.png`. Test at `schedule-grid-c5adm.test.mjs:109`. |
| N2: tab under 44 px; poll every 1.5 s | **Mostly fixed** | `w-11`, no `setInterval`, `vw - 48` margin probe. Left:<br>• the comment at `:143-144` still says the tab "overlaps the page by about as much as the gutter and no more". On a phone it now reaches 12 px into the content column (`home-390.png`: tab from x 411, content to x 423), so C5-TCH's "the extra 12 px is the page gutter" is true only from 1024;<br>• the peek is 24 px;<br>• the observer is body-wide (N8). |
| N3: failed footer says "Not saved" three times, splits its sentence | **Not fixed** | `AttendanceDrawer.tsx:1242, 1270-1275` unchanged. C5-TCH left it (not its file), and the lead did not take it. |
| N4: home links a 2 × 2 grid below 1536 | **Partly** | Fixed at 1280 (`home-1280.png` y 543, card 291 px). Not fixed at 1024 (`home-1024.png` y 639, "Leaderboard" alone). 768 was not captured. The candidate's fifth link brings the orphan back on a phone (N1). |
| N5: three ways to write a time range | **Fixed** | `DayTimeline.tsx:82` "to"; `home-1280.png` y 745. `timeRange()` was not shared, which is fine now that the rule is one. |
| N6: three captures not showing their state | **Partly** | Toast: seen. Still saving: seen. Tools bar: still no bar (`tools-bar-390.png`; N4). |
| N7: sonner's 400 ms toast with height | **Not fixed** | `ui/sonner.tsx` unchanged (lead, shell). |
| N8: Journal "Show every class" | **Fixed** | `TeacherJournalViewEnhanced.tsx:219`; `journal-1280.png` y 400. The note's placement is a separate issue (N7). |

### Older findings carried through R8

| Finding | State | Evidence |
|---|---|---|
| R7 N6: week box timer for a teacher | **Fixed** (C5 ADM) | `PremiumCalendar.tsx:429, 687`; `TimeGridView.tsx:124`. |
| R7 N7: payroll "Figure unavailable" at h1 | **Not fixed** | `TeacherPayroll.tsx:416`. |
| R7 N9: wraps and orphans on the home | **Partly** | Buttons are now equal at 1024 (both full width, y 472 / 524). The links still orphan "Leaderboard" (y 639). |
| R6 Minor 7: crumb "Teacher › Classes" → home | **Not fixed** | `breadcrumbs.ts:33`; `toast-1280.png` y 30. |
| R6 Minor 15: device draft count | **Not fixed** | Unchanged. |
| R6 Major 2's bell test; `journal_collaboration` | **Not done** | `NotificationBell.tsx:142-143`; no `NotificationBell` case in `teacher-pages-c1.test.mjs`. |
| "My classes" in the menu | **Not done** | `toast-1280.png` y 103. |

### Builders' claims checked

| Claim | Holds? |
|---|---|
| C5-TCH: "the extra 12 px is the page gutter" | Only from 1024. On a phone the gutter is 32 px and the tab 44 px. |
| C5-TCH: `c4-tools-bar` "scrolls … so the phone approval bar is fixed to the first screen" | **No.** `tools-bar-390.png` shows the editor and no bar (N4). |
| C5-TCH: "a touch or hover brings it fully out first" | Imprecise, harmlessly: one tap both slides it out and opens the panel (`onClick` at `:371-380`). |
| C5-TCH: "1024 px still to be captured" | Captured since; it shows the orphan. |
| C5-ADM: `c5adm-class-next-saved` shows the toast and "Lesson held" | The row, yes. The toast, no: the harness's toaster times out after sonner's default 4 s (`c5adm.ts:121`), before the capture. |
| C5-ADM: Next lessons' read keyed under the day family; the sheet in place; focus back to the button | Yes in code (with the Safari caveat above). |

**Tally:**
- R8's Major: fixed.
- R8's 7 Minors: 3 fixed, 2 partly or mostly, 2 not fixed.
- Older carried items: 1 fixed, 1 partly, 5 not done (all lead-owned).

## 5. New findings, most severe first

No Blockers. No Majors.

**[Minor] N1. The home's links still leave one alone on a line: at 1024 in every capture, and at the candidate on a phone while a lesson runs.**
- **Evidence:**
  - `home-1024.png`: "Class roster", "Materials", "Homework to grade" on y 595, "Leaderboard" alone on y 639. The card is 387 px (y 296-683) against 291 px at 1280. R7's `w-tch-home-1024.png` y 639 shows the same.
  - The cause at 1024 is the home's `Split`. The side column takes 192 px from 1024, leaving the main column 431 px, so the card's inner width is 382 px. The links `sm:flex sm:flex-wrap` (`NowNext.tsx:159`) do not fit there (73 + 58 + 128 + 80 px, plus 16 px gaps). For the same reason the row links stack (`DayTimeline.tsx:50`: `5.5rem_minmax(10rem,1fr)_auto` in 431 px; "Check marks" y 821, "Lesson report" y 873).
  - At the candidate there are five links in progress: "Lesson deck" was added at `TeacherDashboard.tsx:187-188` by `892f69f9` (another session). At 390 the `grid-cols-2` puts "Leaderboard" alone on a third row, and the card gains 44 px. At 1024 before a lesson starts (four links) the widths measured above put "Homework to grade" alone on line 2. Neither state was captured.
- **Why it matters:**
  - The NOW card is the teacher's first screen.
  - A link stranded on its own line reads as a leftover and costs a 44 px row on the phone, where the card already holds two full-width buttons.
  - The brief names orphans; R7 and R8 asked for this at 1024.
- **Fix:**
  - Start the home's side column at 1280, not 1024. That gives `Split` a breakpoint prop (lead, shared primitive), or the page stacks Needs you under Today below `xl`. At 1024 the main column is then about 672 px: links on one line, row links on one line.
  - On a phone, keep an even count: fold "Materials" into the class page's Materials tab (the hero already has "Lesson deck"), or let an odd last link span both columns (`[&>*:last-child:nth-child(odd)]:col-span-2`).
  - Recapture 390 / 768 / 1024 both before a lesson and in progress, at the candidate's code.
- **Files:** `src/pages/TeacherDashboard.tsx`, `src/components/teacher/day/NowNext.tsx` (TCH); `Split` (lead).

**[Minor] N2. The class page's Materials tab promises "Each opens on this class", and one of its eight links does not. "Materials" now names two different places.**
- **Evidence:**
  - `TeacherClassDetail.tsx:452-467`: eight centred arrow links in four label patterns:
    - bare nouns: "Lesson decks", "Class book", "Picture sets";
    - "Open …": "Open Assignments", "Open Resources", "Open the Journal";
    - "… for this class": "Smart upload for this class";
    - a bare page name: "Vocabulary audit".
  - "Picture sets" goes to `/teacher/language-support` with no `?class=`, against the body's "Each opens on this class". The menu calls that page "Language support" (`navSections.ts:116`).
  - The first three links and the menu change are `892f69f9`'s (another session), merged into the candidate.
  - The home's "Materials" opens Resources (`TeacherDashboard.tsx:189`), while the menu's "Teaching materials" now opens Lesson decks & books (`navSections.ts:110-111`).
- **Why it matters:**
  - A sentence that is false on one of its own links.
  - Two names for one page, and one name for two pages, on the screens a teacher uses between lessons.
- **Fix:**
  - Drop the sentence's "Each opens on this class" or pass the class to Language support if it reads one.
  - Use the menu's names ("Language support").
  - Give all eight one pattern, grouped:
    - Teach: Lesson decks, Class book, Language support;
    - Homework and notes: Assignments, Journal;
    - Files: Resources, Smart upload, Vocabulary audit.
  - Rename the hero's "Materials" to "Resources", the page it opens.
- **Files:** `src/pages/TeacherClassDetail.tsx`, `src/pages/TeacherDashboard.tsx`.

**[Minor] N3. Next lessons does not show what this device knows about the save, now that the save happens on this page.**
- **Evidence:**
  - `ClassLessonsBlock.tsx:104-138` reads no `useRegisterNotes`.
  - The home (`DayTimeline.tsx:95`, `LessonActions.tsx:66`) and the attendance page (`TeacherAttendance.tsx:57`) do. They turn a failed save into "Not saved" with "Open and try again", and marks left unsaved into "N changes not saved" with "Finish marking".
  - Since C5 the class page opens and saves the register in place. After a failed save or a closed half-marked sheet, its row still says "Register not marked · Mark attendance".
- **Why it matters:** the same register reads two ways a tap apart. On this page it hides a failed save once the error toast has gone.
- **Fix:** call `useRegisterNotes(q.data.map(l => l.id))`, render `RegisterNoteBadge` beside the state badge, and use `note.action` as the row's link text, as `LessonActions` does. Add a case to `schedule-grid-c5adm.test.mjs` or `teacher-pages-c1.test.mjs`.
- **File:** `src/components/teacher/ClassLessonsBlock.tsx`.

**[Minor] N4. The lesson report's phone approval bar is not on screen in any capture, so the tab's lift rule is still unproven. The code suggests the bar never sticks on a phone.**
- **Evidence:**
  - `tools-bar-390.png`: the harness scrolled the editor into view ("The lesson" at y 185), and there is no bar at the foot. R8's `c4-tools-bar-390.png` and `c4lead\teacher\tools-bar-390.png` showed none either.
  - The bar is `sticky bottom-0` inside `<main>` (`TeacherLessonReportReview.tsx:813`). `<main>` is `flex-1 overflow-auto` (`Layout.tsx:639`) in a `min-h-screen` shell whose sidebar is `sticky top-0 h-screen` (`:289, :306`). So the document scrolls, not `<main>`.
  - A sticky element sticks within its nearest scroll container, here `<main>`, which never scrolls. The bar would then sit at its place under the last section, never at the screen's foot.
  - I could not run it. Verify before fixing.
- **Why it matters:**
  - On a phone the teacher would have to scroll to the end of the draft to approve or to see what is left to fix, which the comment promises is always in reach.
  - If the cause is `<main>`, every `sticky` inside `<main>` in the app is affected.
- **Fix:**
  - Check in a phone browser: scroll the lesson report and look for the bar.
  - If it does not stick, make `<main>` clip rather than scroll (`overflow-x-clip`, which creates no scroll container), or make `<main>` the scroller (an `h-dvh` shell).
  - Then recapture `c4-tools-bar` at 390.
- **Files:** `src/components/Layout.tsx` (lead, shell), `src/pages/TeacherLessonReportReview.tsx` (C5-LI). The LI reviewer should weigh it for that page.

**[Minor] N5. The save toast: the lesson's start time wraps alone and reads like the time of the save, and the toast sits on the tools tab.**
- **Evidence:**
  - `toast-1280.png`: the toast spans x 892-1248, y 797-868. Its text is "Register saved · Sunflowers (Tue/Thu evening)", then "11:09" on its own line.
  - The 11:09 is the lesson's start (`AttendanceDrawer.tsx:368-369`); elsewhere "Saved at 09:54" puts the save's time in that position.
  - The tab (x 1236-1280, y 828-884) is under the toast's last 12 px. The app's toaster is sonner's default bottom-right (`ui/sonner.tsx`, no position), and the tab's measure ignores `[data-sonner-toaster]` (`ClassroomToolsLauncher.tsx:162`). On a phone sonner's full-width toast covers the tab entirely for its 4 s.
  - Both harnesses mount sonner's raw `Toaster` (`c4tch.ts:24`, `c5adm.ts:28`), not the app's `@/components/ui/sonner`. The capture therefore shows sonner's default skin, not the Aurelia toast or its Off rule.
- **Why it matters:**
  - A bare time after "saved" invites "saved at 11:09?", which is wrong.
  - The teacher's way into the timer disappears whenever a save is confirmed.
- **Fix:**
  - Word it "Register saved · Sunflowers (Tue/Thu evening), 11:09 lesson" (or "the lesson at 11:09").
  - Give the Toaster an offset that clears the 44 px tab (right offset ≥ 56 px from `md`), or let the tab lift above a visible toaster as it does above a bar.
  - Mount `@/components/ui/sonner` in both harnesses.
- **Files:** `AttendanceDrawer.tsx` (wording); `ui/sonner.tsx` or the launcher (lead, shell); `preview/visual-ux/screens/c4tch.ts`, `c5adm.ts`.

**[Minor] N6. Live engagement counts Excused (and unmarked) children as present, and shows a "live" dot and an empty meter when no lesson runs.**
- **Evidence:**
  - `LiveEngagementHUD.tsx:174`: `present = students.filter((s) => attendance !== "absent")`, so Excused and not-yet-marked children are in the denominator and listed as "quiet". It renders whenever the class has students (`:202`), with the leaf dot (`:216`).
  - `toast-1280.png` and `class-next-saved-1280.png` y 269-403 read "0 of 16 children engaged in the last 10 minutes" after the only lesson had ended (13:04 / 12:39).
  - The "16" just after a save with one Absent may be the preview, which has no realtime. The Excused rule is the code's.
  - The meter turns amber below 70 % and red below 40 % (`:244`), so every Excused child counted pushes the class towards red.
- **Why it matters:**
  - An Excused child is not in the room. Listing them as "quiet" nudges the teacher towards a child who is not there.
  - A red engagement meter is a judgement of the class that the data does not support.
  - "0 of 16" between lessons is a figure with no lesson behind it.
- **Fix:**
  - Count Present and Late only, and say "of N here".
  - With no lesson of this class in progress, collapse the panel to one line ("No lesson running · Show the children") without the leaf dot or the meter.
- **File:** `src/components/teacher/LiveEngagementHUD.tsx` (TCH).

**[Minor] N7. The Journal's note "Showing Flyers Comets only." stays above the Student and Private tabs, which it does not filter, and its button repeats the class picker under it.**
- **Evidence:**
  - `journal-1280.png`: the note is at y 365-435, above the three tabs (y 481); the class picker is at y 583-627.
  - `TeacherJournalViewEnhanced.tsx:215-225`: the note sits outside `UnderlineTabs`. Only the class tab passes `classId` (`:178-180`).
- **Why it matters:** on Private journals the page says "Showing Flyers Comets only" over entries that have no class.
- **Fix:**
  - Render the note inside the Class journals tab, or only while `activeTab === "class"`.
  - With the picker right below it, the note needs no button: drop "Choose another class", or make it focus the picker.
- **File:** `src/components/teacher/TeacherJournalViewEnhanced.tsx`.

**[Minor] N8. The tools tab's contract comment is now false, and its observer watches the whole page.**
- **Evidence:**
  - `ClassroomToolsLauncher.tsx:143-144`: "the page keeps a 16 px gutter, so the tab overlaps the page by about as much as the gutter and no more". At 44 px it overlaps a 16 px gutter by 28 px; on the teacher's phone pages it reaches 12 px into the content column (`home-390.png`).
  - `:330-345` observes `document.body`, `subtree: true`, on every staff page. A page that adds and removes nodes continuously would now be measured every 400 ms (up to about 75 `elementsFromPoint` calls and the ancestor style walks), faster than the 1.5 s poll it replaced. Examples: a recorder bar with a level meter, a voice-award overlay, an animated list.
  - I found no teacher page that does this continuously, but nothing bounds it.
- **Why it matters:**
  - The comment is the contract the next builder reads.
  - The cost lands while a lesson is being taught.
- **Fix:**
  - Rewrite the comment to say what is true: the tab may cover up to 12 px of a phone's content column, never a control.
  - Observe `<main>` (bars outside it are fixed and found on route change and resize), or back off: after three measures in 2 s, wait for scroll end or resize.
- **File:** `src/components/classroom-tools/ClassroomToolsLauncher.tsx` (lead, shell).

**[Minor] N9. The voice session's additions sit in the teacher's day without the day's own rules** (voice session, `b026baaa`, after the candidate; not Aurelia's work).
- **Evidence (code; the made-up data has no Lark class, so none of this is captured):**
  - `LessonActions.tsx:118` appends `RollCallLessonAction`. In the hero it is a third, outline button (`RollCallLessonAction.tsx:49-56`).
    - In the hero's `sm:grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] sm:max-w-xl`, it sits alone, half width, on a second row from 640 to 1535 px.
    - At 390 it adds a 52 px row to a card that, with five links, is already about 420 px tall.
  - It has no `staffType` gate, while the home's rule is "a teaching assistant sees no new action" (`TeacherDashboard.tsx:182`). A TA is lesson staff, so the RPC will not hide it.
  - `VoiceStatusPill.tsx:56-58`: the header dot scales (up to 1.6×) and fades with the live voice on every staff page, with no reduced-motion or Off branch. MOTION_SYSTEM §5: a device that asks for reduced motion is always "off".
  - Motion judged from code.
- **Why it matters:**
  - The NOW card's one-filled-plus-one-outline balance and its height are what C4 and C5 tuned.
  - A TA's home must not grow new actions without the owner's say.
  - A pulsing header dot for a whole lesson is exactly what reduced motion asks to stop.
- **Fix:**
  - Put the daily reading with the quiet links under the hero's buttons (it is a link in the rows already), or confirm the third button with the lead.
  - Gate it like `lessonLinks`, or ask the owner whether a TA runs the daily reading.
  - Under `useMotionLevel() !== "full"`, show the level as a static dot with stepped opacity, no scale.
- **Files:** `src/components/voiceRollCall/RollCallLessonAction.tsx`, `src/components/voiceAward/VoiceStatusPill.tsx` (voice session); `LessonActions.tsx` (TCH, where it is mounted).

## 6. What is genuinely good and must not be lost

- **The N1 fix is the right shape.** One key family for every list that shows a register's state, refreshed by the one mutation, and the sheet opened in place with the same confirmation. It is also guarded by a source test.
- **The slow save is honest and calm:** "Still saving", the tally, what happens to the marks, and Save held disabled so two saves can never race (`slow-390.png`).
- **The register's save path is untouched:** one mutation, "saved" only in `onSuccess`, the failure keeps every mark, Try again sends the same marks. The proof lock is inline.
- **The tools tab is a real 44 px target,** and the forever-poll is gone. Its measure stays read-only and skips while a dialog is open.
- **The home at 1280 is back to R7's compact card,** and both lists now write a time range the same way.
- **The week grid no longer shows a teacher a wrong-length timer** they cannot filter.

## 7. What I could not judge and why

- **Motion:** from code only (reduced motion is forced in the captures).
- **The candidate's own teacher home, register header and Materials tab:** the captures were taken before `892f69f9` and the candidate's merges. That means the fifth hero link, the third "Deck" card in the register header (which clipped "Speaking" at the candidate per `83833a62`'s message) and the eight Materials links are judged from code (N1, N2).
- **The approval bar and the tab above it:** not on screen (N4).
- **Dark mode:** no R9 dark capture.
- **Not captured:**
  - the home at 768;
  - the TA home;
  - the attendance page and grading at 390 with the 44 px tab;
  - the register at 375 × 812 coarse;
  - the failed save (R8 N3 still open in code);
  - the payroll page in any state;
  - Resources and Journal at 390;
  - the class page at 390;
  - the voice session's daily reading and header pill.
- **Whether the body-wide observer measures often in practice:** depends on pages I could not run (N8).

## 8. What would raise each score to its bar

- **Home (95, now 92):**
  - N1 plus captures at 390 / 768 / 1024 at the candidate's code (craft 5, responsive 5);
  - one name for Materials (N2; consistency 5);
  - a keyboard walk (accessibility 5).

  That gives about 100. N1 with its captures alone reaches 97.6.
- **Attendance page (95, now 91):**
  - recapture the draft row and settle the double green badge (craft 5);
  - the device count checked against the server (functional 5);
  - a keyboard walk (navigation 5).

  That gives about 100.
- **Register (95, now 92):**
  - R8 N3 and N5's wording (craft 5);
  - focus returned to the row or the page heading after a `?session=` sheet closes (navigation 5);
  - the 375 × 812 coarse capture, with the candidate's three header cards (responsive 5).

  That gives 100. N3 and N5 alone reach 96.4.
- **Grading (90, now 87):**
  - the bell-route test and the video heading outside the leaving card (functional 5);
  - a 390 capture with the 44 px tab (responsive 5).

  That gives about 92.
- **Class page and tools (90, now 87):**
  - N3 and N6, plus N2's false sentence (functional 5);
  - N2's labels (consistency 5);
  - N8's observer narrowed (performance 5);
  - R6 Minor 7 (navigation 5).

  That gives about 97. N3 with N6 alone reaches 90.4.
- **Navigation (90, now 84):**
  - "My classes" lit on a class page (hierarchy 5, discoverability 5);
  - `journal_collaboration` → `/teacher/journal?class=` with a bell test (functional 5);
  - tab strips that show they scroll at 390 (responsive 5).

  That gives about 94.
- **Payroll (90, now 86):** R7 N7 plus captures of the unavailable state at 375 and 1280 (craft 5, consistency 5, responsive 5). That gives about 92.
