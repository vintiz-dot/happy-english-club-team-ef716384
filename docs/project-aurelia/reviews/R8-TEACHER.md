# R8-TEACHER: the teacher portal, round 8 (after C4)

Reviewer: independent, read-only. I built none of this and wrote none of the earlier reviews.

- **Code read** at HEAD `7fa2d612` (main), app code `b1a6ee8e`, deployed as abdbffd0.
- **Diffs read:**
  - the C4 teacher merge `c701d493` (`aurelia/c4-tch`);
  - the lead's `50dafda4` (home Projected), `e2a7d72f` (no toast beside the refused-Held warning; the tab comes back on widening), `4d6966a4` and `356659b1` (themed Install control, menu scroll);
  - C4 ADM's week-grid commits `7ea4be6f` and `e6f7aa97`, because the teacher's Schedule and class page render that grid.
- **Screenshots looked at:**
  - after: every file in `r8\teacher\`, plus `c4lead\teacher\tools-{bar-390,home-390,home-768}.png` and `c4lead\finance\tools-fin-1280.png`;
  - before: `r7\teacher\tch-home-1280`, `w-tch-home-768`, `tch-class-1280`, `tch-register-390`.
- **Conditions:** made-up data, reduced motion forced, 390 px is a phone frame. The fixture's odd times are not defects.
- **What I did not run:** no tsc, vite, tests or dev server; git read-only.
- **Motion is judged from code, not seen.**

## 1. Verdict

| Interface | R7 | R8 | Bar | Result |
|---|---|---|---|---|
| Teacher home | 89 | **92** | 95 | NEEDS REFINEMENT |
| Attendance page | 89 (89.4) | **90** | 95 | NEEDS REFINEMENT |
| Register sheet | 88 | **89** (89.4) | 95 | NEEDS REFINEMENT |
| Assignments and grading, incl. video review | 82 | **87** (87.4) | 90 | NEEDS REFINEMENT |
| Class page, in-lesson tools, materials | 83 | **82** | 90 | NEEDS REFINEMENT |
| Teacher navigation | 80 | **84** | 90 | NEEDS REFINEMENT |
| Payroll page | 86 | **86** | 90 | NEEDS REFINEMENT |

### What C4 got right, checked in code and, where captured, on screen

- **R7's one Major (N1) is fixed.** The home's Projected now reads `payrollKnown && payrollView?.projectedTotal != null ? <Money …/> : unavailable` (`TeacherDashboard.tsx:658`, `50dafda4`), and a source assertion guards it.
- **The register at 1280 is no longer blank.** `c1-register-1280.png` shows the whole sheet: title, both link cards, rows, tally and Save. R7's blank capture was the capture's timing.
- **The proof lock no longer breaks short names.** "Lê Minh Châu" and the lock sit on one line (`c1-register-1280.png` y 512; `c4-register-failed-390.png` y 391).
- **The fixture now proves the to-grade count.** "3 homework submissions to grade" (`c4-home-grading-1280.png` y 527; `-390` and `-768` "· 3 to grade").
- **The classroom-tools edge tab covers nothing in any capture:**
  - home at 390 and 768 (`tools-home-768.png`: the tab at x 736-768, clear of "Lesson report", which R7 found covered);
  - attendance at 390 and 1280;
  - the class page at 390 and 1280;
  - finance at 1280, where it peeks 14 px.
- **Twelve of the fourteen R6 Minors still open in R7 are fixed in code,** including the leaderboard's picked class in the address, Smart upload and Vocabulary audit linked from the class page, the per-person save outcome, the honest list label, and the grading exit using opacity and x only.
- **The class page states each lesson's time first** at 1280 and 390 ("Today / 07:29 – 08:57 / Register not marked / Mark attendance", `c4-class-1280.png` y 595-622; `c4-class-390.png` y 689-785).

### Why nothing passes

1. **A new Major on the screen C4 built.** The class page's "Next lessons" is a query the register save never refreshes (N1 below). A teacher who saves the register from that page's week grid gets the toast "Register saved · Sunflowers …" while the row above still says "Register not marked", for up to 60 s.
2. **The new states are only half captured:**
   - `c4-register-toast-1280.png` shows no toast and no opened sheet;
   - `c4-register-slow-390.png` shows the attendance page after the answer, not "Still saving";
   - `c4-tools-bar-390.png` and `c4lead\teacher\tools-bar-390.png` show no bottom bar for the tab to rise above.

   So N3's toast, the slow state and the tab-over-a-bar rule are judged from code only (N6).
3. **The tools tab breaks the contract's 44 px target rule,** and it pays for its placement with a layout poll every 1.5 s on every staff page (N2).
4. **Lead-owned items are untouched:**
   - the crumb "Teacher › Classes" → home;
   - `journal_collaboration` → a bare Journal;
   - payroll's h1-sized "Figure unavailable" and Lost Income's dash (R7 N7);
   - the week block's timer icon for teachers (R7 N6);
   - no "My classes" in the menu.

   These hold navigation, payroll and the class page below their bars.
5. **The home lost some craft at 768 and 1280** while fixing 390 and 1024. The four links are now a 2 × 2 grid below 1536 px, where R7's single line fitted, and the time range is written one way on the home's rows and another on the attendance page (N4, N5).

## 2. Checks carried from R7

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes** | "Saved" and the toast are set only in `onSuccess` (`AttendanceDrawer.tsx:349-368`); the failed state keeps the marks (`c4-register-failed-390.png`). |
| A save confirmed on every entry point | **Yes in code, not seen** | `confirm` defaults to `"toast"`; only `TeacherAttendance.tsx:127` passes `"row"`; no toast beside the refused-Held warning (`e2a7d72f`). The toast capture shows none (N6). |
| TA restrictions | **Unchanged** | No C4 diff touches a role check. The TA home was not recaptured. |
| Absent red with its word | **Yes** | `c4-register-failed-390.png` y 485-528: red "Absent" with its icon. |
| Teacher motion within 200 ms on repeated tasks | **Mostly** | Tab 140 ms, transform only, none at reduced or Off (`ClassroomToolsLauncher.tsx:367-368`). The grading exit is 180 ms, opacity and x (`HomeworkGradingList.tsx` exit). New: the save toast is sonner 1.7.4's own 400 ms entrance, including `height` (N7). |
| Money never animated, truncated or invented | **Yes** | Home Projected fixed; nothing on the payroll page animates. |
| Class and lesson context on every link | **Mostly** | Smart upload and Vocabulary audit now carry `?class=` (`TeacherClassDetail.tsx` Materials tab). `journal_collaboration` is still bare (`NotificationBell.tsx:138-139`). |

## 3. Scores

### Teacher home: 92/100 (R7 89, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | At 390 the hero is tidy: two full-width actions, the links a 2 × 2 grid, no orphan (`c4-home-grading-390.png` y 430-610). The Install control is themed (y 800-843 at 1280). But at 768 and 1280, where R7's links fitted one line, they are now a sparse 2 × 2 grid with a 284 px gutter, and the NOW card grows from 292 to 336 px (`c4-home-grading-1280.png` y 296-632 against `r7\tch-home-1280.png` y 296-588; N4). Each Today row starts its second line with a dash, "– 06:02" (y 789; N5). |
| Information hierarchy and usability | 15 | 5 | 15 | The NOW card, one filled action, Needs you ("2 registers waiting", "3 homework submissions to grade"), then Today. |
| Animation and interaction (code) | 15 | 5 | 15 | No entrance. The tab is a 140 ms transform and never moved in these captures. |
| Functional completeness | 15 | 5 | 15 | R7 N1 is fixed (`:658`) and Earned is guarded the same way (`:653`). The to-grade count is now verified on screen. The video line says "No video homework waiting for review." because the fixture has no `video_submissions` rows (`VideoReviewQueue.tsx:23-29`). That is data, not page. C4-TCH's "2 video submissions" claim is wrong. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged: class and lesson on the hero links. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 and 768 are clean, and the tab clears "Lesson report" at 768 (`tools-home-768.png` x 736). Not 5:<br>• no 1024 capture, which is where R7 found the ragged buttons;<br>• the TA home was not recaptured;<br>• at 390 the tab sits 2 px from "Open attendance →" (`tools-home-390.png`: the arrow ends at x ≈ 421, the tab starts at x 423, y 772-828), so a thumb on the arrow can open the tools instead. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. No keyboard walk captured. The tab's target is 32 px wide (N2). |
| Performance | 5 | 5 | 5 | One counted read. The tab's poll is charged to the tools line. |
| Design consistency | 5 | 4 | 4 | "Figure unavailable" now matches the payroll page (`:300`). But a lesson's time range is written three ways:<br>• the hero: "09:42 – 11:12";<br>• the home's rows: "05:02" over "– 06:02" (`DayTimeline.tsx:82`);<br>• the attendance page's rows: "09:34" over "to 11:04" (`TodayRegisterList.tsx:143`). |

### Attendance page: 90/100 (R7 89.4, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The tab no longer overlaps the Done card (`c4-register-saved-1280.png`: the card ends at x 1216, the tab starts at x 1248). The kept-marks row's sentence is shorter in code ("Kept on this device.", `teacherDay.ts:128`), but `tch-register-draft-390` was not recaptured, so I cannot credit it. A saved row wears two green badges that say nearly the same thing, "Lesson held" and "Saved at 09:54" (y 769). |
| Information hierarchy and usability | 15 | 5 | 15 | "One register needs you · 1 open now" first; Done is held before cancelled, each in start order (`TodayRegisterList.tsx:133-135`, intended). |
| Animation and interaction (code) | 15 | 5 | 15 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | R6 Minor 12 is fixed: outcomes are bound to the person (`registerDraft.ts` `bindOutcomesTo`, called from `RegisterNote.tsx`). The row's "N changes not saved" is still this device's count (C4-TCH says so itself). |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. No keyboard walk. |
| Responsive behaviour | 8 | 5 | 8 | At 390 the tab is clear of every card (`c4-register-slow-390.png` x 423-455). The cut fourth tab is charged to navigation. |
| Accessibility | 7 | 5 | 7 | Unchanged: one button per row, named with its reason. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Its rows say "to 11:04" where the home's rows now say "– 06:02" (N5). In R7 the two lists agreed. |

### Register sheet: 89/100 (89.4; R7 88, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The 1280 sheet is real and clean (`c1-register-1280.png`). The lock sits inline (R6 Minor 11 fixed). The first row's ring in both captures is the harness: it opens the sheet with no pointer input, so the programmatic focus matches `:focus-visible`; R6 Minor 3 is fixed in code (`AttendanceDrawer.tsx:136`). The failed state at 390 is heavy (N3):<br>• the footer takes y 588-840 of 844;<br>• "Not saved" is said three times (badge, bold sentence, alert);<br>• "…from" and "earlier. Discard changes" are split by a 32 px gap (y 671 / 703), because the 44 px TextLink sits inline in a paragraph. |
| Information hierarchy and usability | 15 | 5 | 15 | Failed: Try again is the one primary, and the reason and the time are in the alert. Saved: the row says "Saved at". |
| Animation and interaction (code) | 15 | 5 | 15 | No Seal; sheet and marks unchanged. The toast's 400 ms entrance is sonner's (N7, Minor). |
| Functional completeness | 15 | 4 | 12 | Toast in `onSuccess` only, none beside the refused-Held warning (`:362-366`). The failed state is captured and right. Not captured:<br>• "Still saving" (the slow capture is after the answer);<br>• the toast (N6).<br>Not 5 until those are seen. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged: closing a sheet opened by `?session=` still returns focus to `<body>` (R7). |
| Responsive behaviour | 8 | 4 | 6.4 | 390 is good. The 375 × 812 coarse capture is still missing (fourth round). |
| Accessibility | 7 | 5 | 7 | R6 Minor 2 is fixed in code: a failed read focuses Try again on open and when the read fails later (`:610-614, :623-628`), and the title draws no ring. Radio groups and `role="alert"` are intact (`:1269`). |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | The same words as the queue. |

### Assignments and grading, incl. video review: 87/100 (87.4; R7 82, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | No new capture. Written work comes first, then "For the video review (n)" (`HomeworkGradingList.tsx` around `:926-930`), so the chip counts the cards above that heading. Unseen. |
| Information hierarchy and usability | 15 | 4 | 12 | Unchanged: two tab strips and the eyebrow above the list on a phone. |
| Animation and interaction (code) | 15 | 5 | 15 | R6 Minor 14 fixed: the exit is `{ opacity: 0, x: -16 }`, 180 ms, opacity only below full motion. |
| Functional completeness | 15 | 4 | 12 | R6 Minors 5 and 13 are fixed. Still no test for the bell's `homework_submitted` route (R6 Major 2's request; `teacher-pages-c1.test.mjs` has no `NotificationBell` case) and no capture of the landing. The video heading sits inside the first video's `motion.li`, so it leaves with that card when it is reviewed and redraws on the next. |
| Navigation and discoverability | 10 | 5 | 10 | The address contract is intact. |
| Responsive behaviour | 8 | 4 | 6.4 | `tch-grading-390` was not recaptured with the new tab, so R7's covered first card cannot be confirmed fixed here. |
| Accessibility | 7 | 5 | 7 | The list's name now follows the order (`orderWords`). |
| Performance | 5 | 4 | 4 | The shared class read still pages through every session (`HomeworkGradingClasses.tsx`, unchanged). |
| Design consistency | 5 | 5 | 5 | "Reset filters" and "Show every class" here; "Clear the link" is gone everywhere (`PageContext.tsx:99`). |

### Class page, in-lesson tools, materials: 82/100 (R7 83, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | "Next lessons" is a clean row: day, time, state badge, action (`c4-class-1280.png` y 571-645). But:<br>• the week block below is unchanged and still draws the amber timer for a teacher (`TimeGridView.tsx:220`; R7 N6);<br>• at 390 the shell title wraps to two lines over an h1 that repeats it (`c4-class-390.png` y 17-39 and y 103-165);<br>• the Materials empty state now has five links in three label patterns ("Open Assignments", "Smart upload for this class", "Vocabulary audit"). |
| Information hierarchy and usability | 15 | 5 | 15 | R6 Major 3's ask is met: the lesson's time and state are on the first screen at 1280 and 390, before the grid. |
| Animation and interaction (code) | 15 | 5 | 15 | Tab: transform 140 ms, none at reduced or Off (`ClassroomToolsLauncher.tsx:336-341, 367-368`). It moves itself only when a control is under it, which the 32 px teacher gutter makes rare. |
| Functional completeness | 15 | 3 | 9 | **N1 (Major):** "Next lessons" is never refreshed by a save. The Leaderboard's class is now in the address (R6 Minor 10 fixed), and Smart upload and Vocabulary audit are linked with the class (R6 Minor 9 fixed). The Materials tab still only points away. The Journal's "Show every class" lands on "Choose a class" (N8). |
| Navigation and discoverability | 10 | 4 | 8 | The crumb still reads "Teacher › Classes ›" and "Classes" goes home (`breadcrumbs.ts:33`; `c4-class-1280.png` y 30). On this page "Mark attendance" in Next lessons leaves for `/teacher/attendance`, while the week block opens the sheet in place: one act, two routes and two confirmations (N1). |
| Responsive behaviour | 8 | 4 | 6.4 | The class page at 390 is proven at last (`c4-class-390.png`). Resources and Journal at 390 are still not captured. |
| Accessibility | 7 | 4 | 5.6 | Next lessons is an `<ol>` with an `aria-label` and `<time>` elements. The tools tab is 32 px wide and 14 px when it peeks, against the contract's 44 px (N2). |
| Performance | 5 | 3 | 3 | The tab runs `measurePlace` every 1.5 s forever on every teacher and admin page (`:323`): up to about 50 `elementsFromPoint` calls plus `getComputedStyle` walks of each element's ancestors (`:183-216`). Each run forces layout (N2). |
| Design consistency | 5 | 4 | 4 | The clear-link labels differ by page on purpose ("Show every class", "Use my usual class", "Use my first class"), but the Journal's is false (N8). |

### Teacher navigation: 84/100 (R7 80, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | R7 N5 is fixed: the `<install>` control takes surface, ink-soft, line and radius tokens as HSL triples, which is the format the tokens use (`PWAInstallButton.tsx:15-21`; `index.css:1673, 1726`). It draws as an outline button in `c4-home-grading-1280.png` y 800-843. Dark is not captured. |
| Information hierarchy and usability | 15 | 4 | 12 | Still no "My classes": a class page lights "Home" (`c4-class-1280.png` y 103). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged marker glide. The new menu scroll-into-view sets `scrollTop` instantly (`Layout.tsx` effect), and the nine teacher entries never need it. |
| Functional completeness | 15 | 4 | 12 | `journal_collaboration` still lands on an unfiltered Journal (`NotificationBell.tsx:138-139`). |
| Navigation and discoverability | 10 | 4 | 8 | The crumb root is "Teacher" while the menu says "Home", and "Classes" goes home (R6 Minor 7, not fixed). |
| Responsive behaviour | 8 | 4 | 6.4 | At 390, tab strips still cut their last entry: Attendance's "V[oice roll call]" (`c4-register-slow-390.png` x 431), the class page's "Settings" and the lesson report's "Who spok[e]" (`c4-tools-bar-390.png` y 455). |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, a labelled nav, 44 px entries. |
| Performance | 5 | 4 | 4 | Pure matching. |
| Design consistency | 5 | 4 | 4 | The crumb and the menu still name one place two ways. |

### Payroll page: 86/100 (R7 86, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | `TeacherPayroll.tsx` is unchanged since R7. "Figure unavailable" is still set at `text-hec-h1`, `whitespace-nowrap shrink-0`, beside "Amount Earned" (R7 N7). |
| Information hierarchy and usability | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 5 | 15 | Nothing animates. The tab peeks 14 px at every width on `/teacher/payroll` (`ClassroomToolsLauncher.tsx:300`), and comes out on hover or focus with a 140 ms transform. |
| Functional completeness | 15 | 4 | 12 | Unchanged. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged. |
| Responsive behaviour | 8 | 4 | 6.4 | The tab now peeks at 768 and above too, where R7 found it covering money. But the payroll page was not captured in R8 at any width, and its unavailable state never has been. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | The home now says "Figure unavailable" too. Lost Income's amount is still "—" with the words in its caption. |

## 4. R7 findings: state in R8

### R7's own findings

| R7 finding | State | Evidence |
|---|---|---|
| **Major N1**: home "Projected" prints 0 ₫ | **Fixed** | `TeacherDashboard.tsx:658` (`50dafda4`); source assertions in `teacher-payroll-totals` and `teacher-pages-c1`. |
| N2: fixture made the to-grade capture false | **Fixed** | `c1tchday.ts` nests `homeworks`; the fake honours `or(…, { referencedTable })`. `c4-home-grading-1280.png` y 527 shows "3 homework submissions to grade". C4-TCH's "2 video submissions" is wrong: the video line reads `video_submissions`, which the fixture lacks. |
| N3: no confirmation of a save from a calendar or the tools | **Fixed in code, not seen** | `AttendanceDrawer.tsx:362-366`; `confirm="row"` only on the attendance page; none beside a refused Held. `c4-register-toast-1280.png` shows neither the sheet nor a toast (N6). |
| N4: the launcher covers links | **Fixed where captured** | Edge tab plus `measurePlace`. Clear on the home at 390 and 768, attendance at 390 and 1280, the class page at 390 and 1280, finance at 1280. Not recaptured: TA home, grading at 390. New costs in N2. |
| N5: unthemed Install control | **Fixed** (light only) | `PWAInstallButton.tsx:15-21`; `c4-home-grading-1280.png` y 800-843. |
| N6: week block has no time; timer icon for teachers | **Partly** | The time is now said in Next lessons above the grid. The block itself and `TimeGridView.tsx:220`'s timer are unchanged (a lead file, which C4 ADM since rewrote). |
| N7: payroll "Figure unavailable" at h1; three spellings | **Partly** | The home's spelling now matches (`:300`). `TeacherPayroll.tsx` is unchanged: h1 size, and Lost Income's "—". |
| N8: dead code after the Seal | **Fixed** | `save()`; `saveAllAttendance` returns nothing; comments and the test name are true (`register-draft.test.mjs:255`). |
| N9: wraps and orphans on the home | **Partly** | 390 fixed (2 × 2, equal buttons). 1024 not captured. 768 and 1280 now wrap links that fitted one line (N4). |
| N10: two hairlines on a failed read | **Fixed in code** | `AttendanceDrawer.tsx` list class: no `divide-y` or `border-y` without rows. Not recaptured. |

### R6 findings carried through R7

| R6 finding | State | Evidence |
|---|---|---|
| Minor 1: launcher | as R7 N4 | |
| Minor 2: failed read focuses a ringed title | **Fixed in code** | `:610-614, :623-628`; the title has no ring. |
| Minor 3: untouched first row drawn current | **Fixed in code** | `has-[:focus-visible]` (`:136`). The ring in `c1-register-1280` and `c4-register-failed-390` comes from the harness's input-less open. |
| Minor 5: "To grade 0" above a video | **Fixed in code** | Written first, then the video heading (`HomeworkGradingList.tsx:926-930`). |
| Minor 6: "Clear the link" | **Fixed, one label false** | Gone everywhere, but the Journal's new "Show every class" lands on "Choose a class" (N8). |
| Minor 7: crumb "Teacher › Classes" → home | **Not fixed** | `breadcrumbs.ts:33`. |
| Minor 8: stale comment | **Fixed** | `TeacherDashboard.tsx:609`. |
| Minor 9: Smart upload / Vocabulary audit unlinked | **Fixed** | Materials tab links with `?class=`. |
| Minor 10: Leaderboard's class is page state | **Fixed** | `TeacherLeaderboards.tsx` writes `?class=` (replace). |
| Minor 11: lock breaks short names | **Fixed** | Captures above. |
| Minor 12: outcome per tab | **Fixed** | `bindOutcomesTo`. |
| Minor 13: "oldest first" always | **Fixed** | `orderWords`. |
| Minor 14: exit animates layout | **Fixed** | Opacity and x. |
| Minor 15: draft row, device count, time formats | **Partly** | Sentence shortened (not captured). Count still the device's. The two time formats were moved, not merged (N5). |
| R6 Major 2's test for the bell route; `journal_collaboration` | **Not done** | No `NotificationBell` case; `:138-139` unchanged. |

**Tally:**
- R7's 1 Major: fixed.
- R7's 9 Minors: 6 fixed (two only in code), 3 partly.
- R6's 14 open Minors: 12 fixed (one with a false label), 1 partly, 1 not fixed.
- The bell test and the `journal_collaboration` link: not done.

## 5. New findings, most severe first

No Blockers.

**[Major] N1. The class page's "Next lessons" says "Register not marked" after the register on that page was saved, beside the toast that says it was saved.**
- **Evidence:**
  - `ClassLessonsBlock.tsx:47-61` keys its read `["teacher-class-next-lessons", classId, today]`.
  - The register's `onSuccess` invalidates `attendance-proof`, `session-students`, `calendar-sessions`, `DAY_LESSONS_KEY` and `attendance-tool-counts` (`AttendanceDrawer.tsx:352-358`), and the teacher swap invalidates `calendar-sessions`, `enhanced-class-sessions` and `DAY_LESSONS_KEY` (`:404-407`). None of these is this key.
  - The app's defaults are `staleTime: 60_000` and `refetchOnWindowFocus: false` (`App.tsx:106-107`).
  - On the class page the week block opens the register in place (`GlobalCalendar.tsx:574-575`; `TeacherClassDetail.tsx` passes no `onSelectSession`), with the default `confirm="toast"`.
- **What the teacher sees:**
  - they save from the week block;
  - "Register saved · Sunflowers (Tue/Thu evening) 07:27" appears;
  - the week block turns held, because `calendar-sessions` refetched;
  - the row directly above still shows the amber "Register not marked" and "Mark attendance";
  - after Back from the attendance page within a minute, the row is stale too.
- **Why it matters:**
  - This is the block C4 added to answer "when is my lesson and is it done".
  - It contradicts a success the server confirmed, on the teacher's highest-stakes repeated act (proof, pay, bills), and invites a second save.
  - The brief's Truth rule: no label the data does not support.
- **Also:** the row's "Mark attendance" leaves the page for `/teacher/attendance?session=` (a "Saved at" row, no toast), while the block 200 px below opens the sheet in place (toast). That is one act with two routes and two confirmations on one screen.
- **Fix:**
  - Key the read under the day family, for example `queryKey: [DAY_LESSONS_KEY, "class-next", classId, today]`, so the existing invalidation covers it. Or add `queryClient.invalidateQueries({ queryKey: ["teacher-class-next-lessons"] })` beside `:357` and `:407`.
  - Make the row's action open the same in-place sheet. Either link to `/teacher/classes/<id>?tab=calendar&session=<id>` and have `TeacherClassDetail` read `session` and pass it as `GlobalCalendar`'s `initialSessionId` (its deep link opens the sheet once, `wantsDeepLink`, `GlobalCalendar.tsx:270`), or lift the drawer state into `TeacherClassDetail`.
  - Add a source assertion to `register-draft.test.mjs` that every query read by a page that mounts the drawer is invalidated by `onSuccess`.
  - Recapture `c4-register-saved-toast` showing both the toast and the row reading "Lesson held".
- **Files:** `src/components/teacher/ClassLessonsBlock.tsx` (TCH); `AttendanceDrawer.tsx` if the drawer gets the invalidation.

**[Minor] N2. The classroom-tools tab is below the 44 px target rule, and keeps its place by polling layout every 1.5 s on every staff page.**
- **Evidence:**
  - `ClassroomToolsLauncher.tsx:152-154, 367`: `h-14 w-8`, a 32 × 56 tab. When peeking, 14 px shows (`TAB_PEEK`, `:153, :336-341`). That happens on payroll, tuition and finance at every width, and wherever every place up the edge is "blocked".
  - DESIGN_CONTRACT §6.5: "Every pressable thing is 44 px". R7's button was 56 px.
  - `:322-323`: three timed runs, then `setInterval(run, 1500)` with no end. Each `measurePlace`:
    - calls `elementsFromPoint` 2 times for the bar, and 10 to 50 times for the dodge (`:193, :199-215`);
    - walks every hit element's ancestors with `getComputedStyle` (`:183-191`).

    That forces layout every 1.5 s while the teacher reads or teaches, including on the classroom board.
  - At 390 the tab abuts "Open attendance →" with a 2 px gap (`tools-home-390.png`, x 421 / 423).
- **Why it matters:**
  - The tab is the teacher's way into the timer and the picker in front of a class.
  - A 14 px sliver on a touch screen is a miss waiting to happen.
  - A perpetual layout poll costs battery and frames on the weakest devices the school uses.
- **Fix:**
  - Give the tab a 44 px hit area: a 44 × 56 box with the 32 px visual tab inside, or simply `w-11`. Move the hit-test x positions to `vw - 41` and `vw - 3` so the dodge still guarantees nothing pressable is under the wider area.
  - Peek at no less than 24 px, and on a phone not at all: the money pages already give it room in the gutter.
  - Drop the interval. Measure on route change, resize, scroll end and a `ResizeObserver` on `<main>`, which together cover a bar that arrives late.
  - Add a 4 px clear margin to the left of the tab in `clearAt` so it never abuts a link.
- **File:** `src/components/classroom-tools/ClassroomToolsLauncher.tsx` (lead, shell).

**[Minor] N3. The failed-save footer says "Not saved" three times, splits its own sentence, and takes 30 % of a phone.**
- **Evidence:** `c4-register-failed-390.png`, footer y 588-840 of 844:
  - the "Not saved" badge (y 623);
  - "Your marks are still here, not saved. Try again sends them again." (y 651);
  - the alert "Not saved at 09:55: …" (y 797-817).

  "…kept on this device from" (y 671) and "earlier. Discard changes" (y 703) are 32 px apart. The cause: `TextLink` is `inline-flex min-h-hec-target` (`TextLink.tsx` BASE) inside the `<p>` at `AttendanceDrawer.tsx:1243-1250`. In a failure, "2 marks were kept on this device from earlier" describes marks the teacher has just sent; it is noise.
- **Why it matters:** the list shows six children while the footer repeats itself, and a broken sentence reads like a layout bug at the moment trust is lowest.
- **Fix:**
  - In a failure, the sentence is "Your marks are still here. Try again sends them." The badge and the alert already say "Not saved".
  - Skip the `restoredCount` sentence when `failure`.
  - Put `Discard changes` on its own line (`<div className="flex">` after the `<p>`, not inside it).
  - Recapture at 390 and 375.
- **File:** `src/components/admin/class/AttendanceDrawer.tsx`.

**[Minor] N4. The home's four links became a 2 × 2 grid at every width below 1536 px, where one line fitted before.**
- **Evidence:** `NowNext.tsx:159` sets `grid grid-cols-2 … 2xl:flex`, and `LessonActions.tsx:64, 111` stretch the buttons below `2xl`.
  - `c4-home-grading-1280.png`: "Class roster / Materials" and "Homework to grade / Leaderboard" sit in two rows with a 284 px gutter (y 543, 587), and the card is 336 px tall.
  - `r7\tch-home-1280.png`: one line at y 543, card 292 px.
  - The same at 768 (`c4-home-grading-768.png` y 535 / 579 against `r7\w-tch-home-768.png` y 535).
- **Why it matters:** the home's first screen loses 44 px at the two commonest widths, and the links read as a sparse table rather than a row of shortcuts. R7 asked for the grid "below the container's sm".
- **Fix:**
  - Grid only where one line cannot hold the links: `grid grid-cols-2 sm:flex sm:flex-wrap sm:gap-x-4`, or a container query on the card.
  - Keep the equal-width buttons, which are good.
  - Capture 1024, which R7 flagged and C4 did not capture.
- **Files:** `src/components/teacher/day/NowNext.tsx`, `LessonActions.tsx`.

**[Minor] N5. A lesson's time range is now written three ways, and the home's rows start a line with a dash.**
- **Evidence:**
  - The hero and Next lessons: "09:42 – 11:12".
  - The home's rows: "05:02" with "– 06:02" under it (`DayTimeline.tsx:82`; `c4-home-grading-1280.png` y 766 / 789).
  - The attendance page's rows: "09:34" with "to 11:04" under it (`TodayRegisterList.tsx:143`; `c4-register-saved-1280.png` y 427 / 450).
  - In R7 the two lists matched ("to"); C4 changed one of them.
- **Why it matters:** the same lesson is shown in two lists a tap apart, written two ways, and a line beginning "–" reads as a stray mark.
- **Fix:** one formatter, `timeRange()` from `ClassLessonsBlock.tsx:41`, moved to `lessonState.ts`. Rows show it on one line where they fit (`whitespace-nowrap`), or keep two lines with "to" in both lists. Pick one and use it in `DayTimeline` and `TodayRegisterList`.
- **Files:** `DayTimeline.tsx`, `TodayRegisterList.tsx`.

**[Minor] N6. Three of C4's new captures do not show the state they are named for, so three claims rest on code alone.**
- `c4-register-toast-1280.png`: the class page, no sheet, no toast; the row still reads "Register not marked" (y 608). The autopilot looks for `button[aria-label^="Sunflowers"]` (`c4tch.ts:77`). Since C4 ADM, a narrow week box's accessible name starts with its number and start time (`TimeGridView.tsx:189-201`), which is probably why it never matched.
- `c4-register-slow-390.png`: the attendance page after the 6 s answer, not "Still saving".
- `c4-tools-bar-390.png` and `c4lead\teacher\tools-bar-390.png`: no bottom bar. The phone approval bar is `sticky bottom-0` at the end of the editor (`TeacherLessonReportReview.tsx:749`), so it only sticks once the editor is in view, and the capture is at the top of the page.
- **Why it matters:** N3's toast, the slow save and the tab's lift rule are the riskiest parts of C4 and are unproven on screen.
- **Fix (harness):**
  - select the lesson by `[data-event-id="<id>"]`;
  - capture the slow screen at about 4 s;
  - scroll the lesson report to the editor (or give the screen a `&scroll=approve` step) before the shot.
- **Files:** `preview/visual-ux/screens/c4tch.ts`.

**[Minor] N7. The register's new success toast enters with sonner's 400 ms transition, which also animates height, on a repeated teacher task.**
- **Evidence:** `node_modules/sonner/dist/styles.css` (1.7.4): `transition: transform 400ms, opacity 400ms, height 400ms`. `ui/sonner.tsx` turns it off only for motion Off and the OS request.
- MOTION_SYSTEM and the contract: teacher, "nothing above `tab` (200 ms) on a repeated task"; transform, opacity and clip-path only.
- Motion is judged from code, not seen.
- **Fix:** set the toast's transition to `duration-hec-tab` for transform and opacity, and none for height, in the `Toaster`'s `toast` class (`[transition-duration:200ms]`, or `--hec-motion-tab` through `style`). That is a shell change, so it covers every portal's toasts at once.
- **File:** `src/components/ui/sonner.tsx` (lead, shell).

**[Minor] N8. The Journal's clear button says "Show every class" but leads to "Choose a class".**
- **Evidence:**
  - `TeacherJournalViewEnhanced.tsx:219-223`: `clearLabel="Show every class"`, and `onClear` sets the class to `""`.
  - `:306-311`: an empty class renders "Choose a class. Pick a class to read the journal entries written for it."
  - The same note's own sentence says "so no class is chosen yet" (`instead`, `:218`).
  - C4-TCH gave the Leaderboard and the Vocabulary audit honest labels precisely because "every class" would be false there; the Journal's class tab is the same case.
- **Why it matters:** a label that promises a view the page then does not show.
- **Fix:** `clearLabel="Choose another class"`, or keep the link's class and drop only the note. Assert the label in `teacher-pages-c1.test.mjs`.
- **File:** `src/components/teacher/TeacherJournalViewEnhanced.tsx`.

## 6. What is genuinely good and must not be lost

- **The register's save path is untouched:** one mutation, "saved" only in `onSuccess`, the failure keeps every mark, and Try again sends the same marks. `c4-register-failed-390.png` is a correct failed state, with the reason and the time in a `role="alert"`.
- **The toast rule is careful.** It is quiet, names the lesson, is skipped where a row says it, and is skipped beside a refused Held, which already says "saved, but…".
- **`ClassLessonsBlock` has all four states**, including a failed read with Try again that is never "no lessons" (`:66-77`). A cancelled lesson stays, worded as cancelled.
- **The edge tab, in principle.** Sitting in the gutter at the edge removes the cover-up R6 and R7 flagged, in every capture. `measurePlace` reads only, fails safe and skips while a dialog is open. The keyboard always brings the tab back.
- **`bindOutcomesTo` keeps the save outcome to the person who made it,** with no storage.
- **The leaderboard's class in the address** makes Back and reload honest.

## 7. What I could not judge and why

- **Motion:** from code only (reduced motion is forced in the captures).
- **The toast, the slow save and the tab over a bar:** not in their captures (N6).
- **Dark mode:** no R8 dark capture. The Install control's tokens resolve correctly in both themes by code.
- **Not captured:**
  - the home at 1024;
  - the TA home;
  - grading at 390 with the new tab;
  - the register at 375 × 812 coarse;
  - the failed read;
  - the payroll page in any state;
  - Resources and Journal at 390.
- **The C4 ADM week grid on a one-class teacher calendar:** it may now number narrow boxes and show a key (`TimeGridView.tsx:405-407, 596-602`). On a page about one class a numbered key is noise, but the grid is below the fold in every class capture, so I could not see it.

## 8. What would raise each score to its bar

- **Home (95, now 92):**
  - N4 plus a 1024 capture (craft 5, responsive 5);
  - N5 (consistency 5);
  - a keyboard walk (accessibility 5).

  That gives about 100; N4 and the 1024 capture alone reach 97.6.
- **Attendance page (95, now 90):**
  - recapture the draft row and settle the double green badge (craft 5);
  - the device count checked against the server (functional 5);
  - a keyboard walk (navigation 5);
  - N5 (consistency 5).

  That gives about 100.
- **Register (95, now 89):**
  - N3 (craft 5);
  - captures of Still saving and the toast (functional 5);
  - focus returned to the row or the page heading after a `?session=` sheet closes (navigation 5);
  - the 375 × 812 coarse capture (responsive 5).

  That gives about 100.
- **Grading (90, now 87):**
  - a test for the bell's route and the video heading outside the leaving card (functional 5);
  - a 390 capture with the tab clear (responsive 5).

  That gives about 92.
- **Class page and tools (90, now 82):**
  - N1 (functional 4, or 5 with the Materials tab doing something on the page);
  - N2 (accessibility 5, performance 4-5);
  - R7 N6's timer gated on the length chip (craft 5);
  - R6 Minor 7 (navigation 5);
  - Resources and Journal at 390 (responsive 5).

  That gives about 96 (99 with the Materials tab at 5). N1 and N2 alone reach about 88.
- **Navigation (90, now 84):**
  - "My classes" lit on a class page (hierarchy 5, discoverability 5);
  - `journal_collaboration` → `/teacher/journal?class=` (functional 5);
  - tab strips that show they scroll at 390 (responsive 5).

  That gives about 94.
- **Payroll (90, now 86):** R7 N7 plus captures of the unavailable state at 375 and 1280 (craft 5, consistency 5, responsive 5). That gives about 92.

