# R7-TEACHER: the teacher portal, round 7 (after C3 and the two post-C3 fixes)

Reviewer: independent and read-only. I built none of this and wrote none of the earlier reviews. Code read at HEAD `fefafc49` (main, deployed). Teacher changes read as diffs: C3 lead commits `4fdaded2` (no Seal, bell, launcher on money pages), `88322a4e` (home to-grade count), `5c0a1c36` (confirm tone), `1e92bb0d` (titles); the class-calendar part of the C3 ADM merge `076a5cfa` (`singleClass`); after C3, `73c01218` (payroll totals "Figure unavailable") and `0f46f44c` (week grid names). Screenshots: `aurelia-cont-shots\r6\teacher\*.png` (before) and `...\r7\teacher\*.png` (after), plus the new `w-tch-home-{768,1024,1440,1920}.png` and `zoom200-tch-home-1280.png`. Made-up data, reduced motion forced; 390 px is a phone frame; the fixture's odd times are not defects.

I ran nothing: no tsc, vite, tests or dev server; git read-only. **Motion is judged from code, not seen.**

Six R7 captures are byte-identical to R6 (MD5): `tch-assign-link-1280`, `tch-grading-1280`, `tch-grading-390`, `tch-grading-twins-1280`, `tch-journal-1280`, `tch-resources-1280`. Their code did not change in C3 either, so they still describe HEAD. But nothing new was captured for grading, the bell's new route or the payroll "Figure unavailable" state.

## 1. Verdict

| Interface | R7 | R6 | Bar | Result |
|---|---|---|---|---|
| Teacher home | **89** | 89 | 95 | NEEDS REFINEMENT |
| Attendance page | **89** (89.4) | 89 (89.4) | 95 | NEEDS REFINEMENT |
| Register sheet | **88** | 85 | 95 | NEEDS REFINEMENT |
| Assignments and grading, incl. video review | **82** | 82 | 90 | NEEDS REFINEMENT |
| Class page, in-lesson tools, materials | **83** | 80 | 90 | NEEDS REFINEMENT |
| Teacher navigation | **80** | 80 | 90 | NEEDS REFINEMENT |
| Payroll page (new line: R6 did not score it) | 86 | - | 90 | NEEDS REFINEMENT |

What C3 got right, all checked in code and, where captured, on screen:

- **R6 Major 1 is fixed.** The register no longer plays the Seal after a save. `showSeal` is no longer imported (`AttendanceDrawer.tsx:722-732`), and the suite asserts it is gone (`register-draft.test.mjs:237-239`).
- **R6 Major 2 is fixed** for `homework_submitted`. The bell now opens `/teacher/assignments?tab=grade&class=…&submission=…`, built with `URLSearchParams` and type-checked strings (`NotificationBell.tsx:131-138`).
- **R6 Major 3 is partly fixed.** On a one-class calendar the Class and Teacher filters and the length chip are gone, and the rest is folded behind "Filters". The grid opens on today's lesson. In tch-class-1280.png the first block starts at y 820, against y 885 in R6.
- **R6 Minor 4 is fixed.** The home's to-grade figure is one counted HEAD read, joined `homeworks!inner` (`TeacherDashboard.tsx:240-248`). The query is right for PostgREST.
- **The launcher steps aside on the teacher payroll page on a phone** (tch-payroll-390.png, against R6's covered "₫").
- **A38 is fixed on the payroll page, its CSV and "Earned" on the home.** A missing total now reads "Figure unavailable", never 0.

Why nothing passes:

1. **New Major: A38 is only half done on the teacher home.** "Projected" still prints `0 ₫` when calculate-payroll did not send the total (`TeacherDashboard.tsx:658`).
2. **The home's evidence now contradicts its data.** Every R7 home capture says "No homework waiting to be graded." while the fixture holds three written submissions. This is a fixture fault, not a page fault (see N2), but the one figure C3 rewrote is now unverified in any capture or running test.
3. **Most R6 Minors are untouched.** Of the 15, 14 remain open: one partly fixed and thirteen not done. These carry the craft, consistency and accessibility points that the 95 bars need.
4. **The evidence gaps R6 named are still open:**
   - `tch-register-1280.png` now shows the sheet open but **blank** (third round without a usable desktop register).
   - There is still no 375 coarse capture and no capture of the save states.
   - There is still no 390 capture of the class page, Resources or Journal.

## 2. Checks carried from R6

| Check | Result | Evidence |
|---|---|---|
| Success only after the server | **Yes, but now silent on two entry points** | "Saved" is set only in `onSuccess` (`AttendanceDrawer.tsx:338-353`). With the Seal gone, a save made with the sheet open has no toast (`:352`, `!mountedRef.current` only). The attendance page and the home say "Saved at". The calendars (`GlobalCalendar.tsx:575`, `ClassCalendarEnhanced`) and the classroom tools (`AttendanceTool.tsx:209`) have no such row, and the code's own comment says so (`:347-350`). There the sheet simply closes. See N3. |
| TA restrictions | **Yes, unchanged** | tch-home-ta-390.png: no hero links. The C3 diffs touch no role check. |
| Absent red with its word | **Yes** | Unchanged `MarkChip`. tch-register-390.png shows icon and word on every option. |
| Teacher motion within 200 ms on repeated tasks | **Yes, except one leftover** | The Seal is gone. Sheet 200 ms (`:848`); marks 140 ms; the launcher's step-aside is a 140 ms transform, off at reduced motion and Off (`ClassroomToolsLauncher.tsx:240-243`). Leftover: the graded card's exit still animates `height` and `paddingBottom` (`HomeworkGradingList.tsx` exit prop, about line 915; R6 Minor 14). |
| Money never animated, truncated or invented | **No, one place** | Payroll page and CSV: correct (`TeacherPayroll.tsx:197-199, 293-295, 416-428`). Home "Projected": invents 0 (N1). |
| Class and lesson context on every link that reads it | **Mostly** | Bell `homework_submitted`: fixed. `journal_collaboration`: still bare `/teacher/journal` (`NotificationBell.tsx:139-140`). Smart upload and Vocabulary audit: still linked from the menu only (R6 Minor 9). |

## 3. Scores

### Teacher home: 89/100 (R6 89, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One reading line at 1280, 1440 and 1920 (w-tch-home-1920.png puts the actions to the right of the lesson, which is fine). At 1024 the two hero buttons wrap into a ragged stack of unequal widths, and "Leaderboard" sits alone on a second link line (w-tch-home-1024.png, y 472-640). The same orphan appears at 390 (tch-home-390.png, y 596). The launcher covers "Lesson re[port]" at 768 (w-tch-home-768.png, x 688-744, y 820-876) and sits against "Open attendance →" at 390 (tch-home-390.png, y 765-773). The browser's own Install control is an unthemed grey slab in the sidebar (N5). |
| Information hierarchy and usability | 15 | 5 | 15 | The NOW card, one filled action, Needs you, then Today. At 200 % zoom (zoom200-tch-home-1280.png) the phone layout keeps that order. |
| Animation and interaction (code) | 15 | 5 | 15 | No entrance. `StateChange` once per state. NowLine moves by `transform` every 30 s (`fx/NowLine.tsx`). |
| Functional completeness | 15 | 4 | 12 | One counted read for to-grade (good). "Projected" prints `0 ₫` for a total the function did not send (N1). The to-grade line cannot be checked in any capture (N2). |
| Navigation and discoverability | 10 | 5 | 10 | The hero links carry class and lesson (teachers only), and the bell's submitted-work route now lands on the work. |
| Responsive behaviour | 8 | 4 | 6.4 | Good at 390, 1440, 1920 and 200 %. The launcher covers a working link at 768 (N4), and 1024 is ragged. |
| Accessibility | 7 | 4 | 5.6 | Unchanged: labelled hero, `<time>`, a polite region. No keyboard walk captured. |
| Performance | 5 | 5 | 5 | R6 Minor 4 fixed: a HEAD count with no id list (`TeacherDashboard.tsx:240-248`). |
| Design consistency | 5 | 4 | 4 | Two time-range formats on one screen: "21:58 – 23:28" in the hero, "17:18 / to 18:18" in the rows. "figure unavailable" (home, lower case, `:300`) against "Figure unavailable" (payroll page). |

### Attendance page: 89/100 (89.4; R6 89.4, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Unchanged. The draft row is still two badges and two sentences before Finish marking (tch-register-draft-390.png, y 395-520). The launcher overlaps the Done card's right edge at 1280 (tch-attendance-1280.png, x 1200-1256, y 820-876). |
| Information hierarchy and usability | 15 | 5 | 15 | "Two registers need you · 1 finished, not marked · 1 open now" is read first. |
| Animation and interaction (code) | 15 | 5 | 15 | No entrance; 140 ms hover; Done fades once. |
| Functional completeness | 15 | 4 | 12 | The row's "2 changes not saved" is still the device's count. The outcome memory is still per tab (`registerDraft.ts:181`, a module `Map`). |
| Navigation and discoverability | 10 | 4 | 8 | `?session=` and `?calendar=open` intact. A "Voice roll call" tab is new beside Who's speaking. No keyboard walk captured. |
| Responsive behaviour | 8 | 4 | 6.4 | The launcher sits over the Later card at 390 (tch-attendance-390.png, y 772-828). |
| Accessibility | 7 | 5 | 7 | Each row is one button named with its reason; `aria-current` on the open one. |
| Performance | 5 | 5 | 5 | Unchanged. |
| Design consistency | 5 | 5 | 5 | Same words on the home, the queue and the sheet. |

### Register sheet: 88/100 (R6 85, bar 95)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One line per child at 390 (tch-register-390.png), but:<br>• the untouched first row still wears the brass ring (y 205-298; R6 Minor 3);<br>• "Lê Minh / Châu" is still broken by the lock column (y 368-410; R6 Minor 11);<br>• the failed-read sheet stacks two hairlines with nothing between them (tch-register-readfail-390.png, y 330 and 356);<br>• the 1280 capture is blank (section 6). |
| Information hierarchy and usability | 15 | 5 | 15 | The badge, the tally ("15 present, 1 late") and Save answer "what will Save do". |
| Animation and interaction (code) | 15 | 5 | 15 | The Seal is gone (`AttendanceDrawer.tsx:722-732`). The sheet is 200 ms and marks 140 ms. Nothing replays. |
| Functional completeness | 15 | 4 | 12 | Saved only after the server. A save from a calendar or the classroom tools is now confirmed by nothing but the sheet closing (N3). The outcome memory is per tab (R6 Minor 12). The saving, still-saving, failed and kept states are still not captured. |
| Navigation and discoverability | 10 | 4 | 8 | Unchanged: Keep editing is focused on a close with changes. When the sheet was opened by `?session=`, closing returns focus to `<body>`. |
| Responsive behaviour | 8 | 4 | 6.4 | About seven children per 390 × 844 screen. The 375 × 812 coarse capture is still missing. |
| Accessibility | 7 | 4 | 5.6 | On a failed read the focused title still wears a text-field ring, and "Try again" is not focused (tch-register-readfail-390.png, y 13-46; R6 Minor 2). Radio groups, roving focus and `role="alert"` are intact. |
| Performance | 5 | 5 | 5 | Memoised rows; one read. |
| Design consistency | 5 | 5 | 5 | "Changed" and "Not saved" are distinct; the accent rule is shared with grading. |

### Assignments and grading, incl. video review: 82/100 (R6 82, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Unchanged captures (byte-identical). The chip still counts written work only while video cards are listed under it (`HomeworkGradingList.tsx:785`; R6 Minor 5). |
| Information hierarchy and usability | 15 | 4 | 12 | On a phone the answer sentence comes before the filters (tch-grading-390.png). Two tab strips, the eyebrow and the title still take the top of the page. |
| Animation and interaction (code) | 15 | 4 | 12 | The graded card's exit animates `height` and `paddingBottom` (exit prop around `:915`). The contract allows transform, opacity and clip-path only (R6 Minor 14, not fixed). |
| Functional completeness | 15 | 4 | 12 | The bell now opens the submitted work on its class (R6 Major 2 fixed, but no test asserts the route and no capture shows the landing). "To grade 0" above a listed video remains. |
| Navigation and discoverability | 10 | 5 | 10 | The address contract is intact, and the notification now uses it. |
| Responsive behaviour | 8 | 4 | 6.4 | tch-grading-390.png: the launcher still covers the first card's corner (not a money page, so it does not step aside). 375 not captured. |
| Accessibility | 7 | 4 | 5.6 | The list is still named "Work waiting for a grade, oldest first" whatever the order (`HomeworkGradingList.tsx` around `:891`; `orderWords` exists at `:665`; R6 Minor 13). |
| Performance | 5 | 4 | 4 | The shared class read still pages through every session the teacher ever had (`HomeworkGradingClasses.tsx`). `88322a4e` removed only the home's id list. |
| Design consistency | 5 | 4 | 4 | "Reset filters" / "Show every class" here; "Clear the link" on Journal, Leaderboard, Vocabulary audit and every problem note (`PageContext.tsx:99`, `TeacherJournalViewEnhanced.tsx:219`, `TeacherLeaderboards.tsx:261`, `TeacherVocabularyAudit.tsx:426`). |

### Class page, in-lesson tools, materials: 83/100 (R6 80, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The toolbar is now one line with "Filters". The first block reads "Movers / Sparks / (Tue/Thu)" over three lines, then "Cô Trần Thu Hà", with no time (tch-class-1280.png, x 358-478, y 820-900). Its amber timer icon is still drawn for a teacher although the length chip was hidden from teachers (`TimeGridView.tsx:214`; N6). |
| Information hierarchy and usability | 15 | 4 | 12 | Improved from 3: the class's lesson is on the first screen at 1280 (block at y 820 of 900; the day header says "1 lesson"). Not 5: the block shows the class name and the teacher (both known on this page) instead of the time, and the default view is still Week, not the List R6 asked for. |
| Animation and interaction (code) | 15 | 5 | 15 | No entrance. The Filters fold is a `Disclosure`. The calendar cross-fade is 140 ms. |
| Functional completeness | 15 | 4 | 12 | The Materials tab is still an empty state pointing away. Leaderboard's hand-picked class is still `useState` (`TeacherLeaderboards.tsx:34`), lost on Back. |
| Navigation and discoverability | 10 | 4 | 8 | The crumb still reads "Teacher › Classes ›", with "Classes" mapped to the home (`breadcrumbs.ts` `PARENT_PAGES["/teacher/classes"]`; tch-class-1280.png y 30). |
| Responsive behaviour | 8 | 4 | 6.4 | **Provisional for the third round:** no 390 capture of the class page, Resources or Journal. C3's claim of "today's lessons in the first screen" is unproven on a phone. |
| Accessibility | 7 | 4 | 5.6 | The Filters button has `aria-expanded` and `aria-controls`. State icons are `aria-hidden`, with the state in the block's accessible name. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | "Clear the link" (tch-journal-1280.png) against "Show every class" (Resources, Assignments). |

### Teacher navigation: 80/100 (R6 80, bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nine calm entries with a clear lit state. The Install control at the sidebar foot is the browser's unthemed `<install>` element: grey, system font, a mid-grey slab in dark mode (tch-home-dark-1280.png, x 20-203, y 800-818; N5). |
| Information hierarchy and usability | 15 | 4 | 12 | Still no "My classes": a class page lights "Home" (tch-class-1280.png). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged marker glide. |
| Functional completeness | 15 | 4 | 12 | `homework_submitted` fixed. `journal_collaboration` still lands on an unfiltered Journal (`NotificationBell.tsx:139-140`). |
| Navigation and discoverability | 10 | 4 | 8 | The crumb root is "Teacher" while the menu says "Home", and "Classes" goes home (R6 Minor 7, not fixed). |
| Responsive behaviour | 8 | 4 | 6.4 | The 390 header fits. The Attendance tab strip now scrolls a fourth tab ("Voice roll call") off the edge at 390 (tch-attendance-390.png, x 431). |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, labelled nav, 44 px targets. |
| Performance | 5 | 4 | 4 | Pure matching. |
| Design consistency | 5 | 4 | 4 | The crumb and the menu name one place two ways. |

### Payroll page: 86/100 (new line; bar 90)

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | A clean statement at 390 with nothing covering it now (tch-payroll-390.png). The unavailable state was never captured. "Figure unavailable" set in `text-hec-h1`, `whitespace-nowrap shrink-0` beside "Amount Earned" (`TeacherPayroll.tsx:416`) is about 225 px of a roughly 290 px row at 390, so it crowds the label (N7). |
| Information hierarchy and usability | 15 | 5 | 15 | Source sentence, the open-month note, then Amount Earned as the one large figure. |
| Animation and interaction (code) | 15 | 5 | 15 | No animation anywhere on the page (grep). |
| Functional completeness | 15 | 4 | 12 | Totals, still-to-come and the CSV say a missing figure in words (`:197-199, :425-428`). Export is disabled without a view (`:233`). The admin's TA drawer and teacher-profile payroll are also fixed. |
| Navigation and discoverability | 10 | 4 | 8 | Labelled month arrows (`:219, :226`); the month is in the address. |
| Responsive behaviour | 8 | 4 | 6.4 | 390 is clean. No 1280 capture this round. |
| Accessibility | 7 | 4 | 5.6 | `dl` / `dt` / `dd`; labelled arrows. Not walked. |
| Performance | 5 | 4 | 4 | One function read. |
| Design consistency | 5 | 4 | 4 | One missing figure is said three ways:<br>• "Figure unavailable" for the totals;<br>• "—" for Lost Income, with the words in the caption (`:439`);<br>• "figure unavailable" on the home. |

## 4. R6 findings: state in R7

| R6 finding | State | Evidence |
|---|---|---|
| Major 1: Seal after every register save | **Fixed** | `AttendanceDrawer.tsx:722-732`; import removed. Two leftovers:<br>• `saveAndSeal` is now just a wrapper, and `saveAllAttendance` still returns a boolean nobody reads (`:409-414`);<br>• the `onSuccess` comment (`:347-350`) still says "the Seal and the row's 'Saved at' say it". The test name claims "the toast" confirms (`register-draft.test.mjs:238`), but no toast fires while the sheet is open (N3, N8). |
| Major 2: bell "homework submitted" → Create tab | **Fixed** (no test, no capture) | `NotificationBell.tsx:131-138`. The R6 fix asked for a case in `teacher-pages-c1.test.mjs` asserting `tab=grade`, `class` and `submission`; none was added (`4fdaded2` touched only `register-draft.test.mjs`). `journal_collaboration` is unchanged (`:139-140`). |
| Major 3: class page lessons at the fold | **Partly** | `singleClass` (`PremiumCalendar.tsx`, `GlobalCalendar.tsx`, `TeacherClassDetail.tsx:401-404`). At 1280 the block is on screen (y 820). Its time is not in the block, the List view is not the default, and there is no 390 proof (N6). |
| Minor 1: launcher covers first-screen content | **Partly** | Money pages fixed on a phone (`ClassroomToolsLauncher.tsx:214-219`; tch-payroll-390.png). Still covered at arrival:<br>• home 390 (touching "Open attendance");<br>• TA home 390 (the first row's Mark attendance, tch-home-ta-390.png, x 383-438, y 773-828);<br>• attendance 390 (the Later card);<br>• grading 390 (the first card);<br>• home at 768, where "Lesson report" is covered because the step-aside is phone-only (N4). |
| Minor 2: failed read focuses a ringed title | **Not fixed** | tch-register-readfail-390.png, y 13-46. |
| Minor 3: untouched first row drawn as current | **Not fixed** | `AttendanceDrawer.tsx:132` still `focus-within:`; tch-register-390.png, y 205-298. |
| Minor 4: home count reads too much | **Fixed** | `88322a4e`. The shared class read's paging (grading performance) remains. |
| Minor 5: "To grade 0" above a listed video | **Not fixed** | `HomeworkGradingList.tsx:785` unchanged. |
| Minor 6: "Clear the link" | **Not fixed** | Four places (grep, section 3). |
| Minor 7: crumb "Teacher › Classes" → home | **Not fixed** | tch-class-1280.png; `breadcrumbs.ts` `PARENT_PAGES`. |
| Minor 8: stale "not deep-linkable" comment | **Not fixed** | `TeacherDashboard.tsx:609`. |
| Minor 9: Smart upload / Vocabulary audit linked from nowhere with a class | **Not fixed** | No `smart-upload` or `vocabulary-audit` in `TeacherClassDetail.tsx` (grep). |
| Minor 10: Leaderboard's picked class is page state | **Not fixed** | `TeacherLeaderboards.tsx:34`. |
| Minor 11: proof lock breaks short names | **Not fixed** | tch-register-390.png, "Lê Minh / Châu". |
| Minor 12: save outcome per tab, not per person | **Not fixed** | `registerDraft.ts:181` module `Map`, never cleared on a user change. |
| Minor 13: list label says "oldest first" always | **Not fixed** | Literal still in the `ul`'s `aria-label`. |
| Minor 14: graded card's exit animates layout | **Not fixed** | `height: 0, paddingBottom: 0` in the exit. |
| Minor 15: draft row; draft count vs server; two time formats | **Not fixed** | tch-register-draft-390.png; tch-home-1280.png ("21:58 – 23:28" vs "17:18 / to 18:18"). |

Score: 3 Majors → 2 fixed, 1 partly. 15 Minors → 1 fixed, 1 partly, 13 not fixed.

## 5. New findings, most severe first

No Blockers. (The blank 1280 register capture would be one if it reproduces; see section 7.)

**[Major] N1. The teacher home's "Projected" still prints 0 ₫ for a total calculate-payroll did not send (A38 half done).**
- **Evidence:** `src/pages/TeacherDashboard.tsx:658`: `payrollKnown ? <Money amount={payrollView?.projectedTotal ?? 0} /> : unavailable`. Since `73c01218`, `projectedTotal` is `number | null` and is null whenever either total is missing (`teacherPayrollView.ts:256, :327`). `?? 0` turns that null back into `0 ₫`.
- The commit message says "the teacher home say[s] so", but only "Earned" (`:653`) was changed. The new suite `teacher-payroll-totals.test.mjs` drives the view module only, so it cannot see this.
- **Why it matters:** AGENTS.md says "A missing field shows 'figure unavailable', never a browser price", and the brief says a failed read must never look like 0. In case 3 of the suite (the projected total missing), a teacher sees "Earned 2.160.000 ₫" beside "Projected 0 ₫" and reads that nothing more is coming this month. That is false and money-related.
- **Fix:** `value={<PrivateValue>{payrollKnown && payrollView?.projectedTotal != null ? <Money amount={payrollView.projectedTotal} /> : unavailable}</PrivateValue>}`. Add a source assertion to `teacher-payroll-totals.test.mjs` (or `teacher-pages-c1.test.mjs`) that no `projectedTotal ?? 0`, `earned ?? 0` or `stillToCome ?? 0` remains in `TeacherDashboard.tsx` or `TeacherPayroll.tsx`.
- **File:** `src/pages/TeacherDashboard.tsx` (lead; payroll is calculate-payroll's, so this is rendering only).

**[Minor] N2. The home's to-grade capture is now false because of the fixture, so the rewritten count is unverified.**
- **Evidence:** in tch-home-1280.png, tch-home-dark-1280.png and w-tch-home-1024/1440/1920.png, Needs you says "No homework waiting to be graded." (y 525). R6's capture of the same fixture said "3 homework submissions to grade".
- The fixture's `homework_submissions` rows carry no nested `homeworks` object (`preview/visual-ux/screens/c1tchday.ts:206-214`). The fake narrows a parent row on a dotted filter only through the nested object (`preview/visual-ux/fakeSupabase.ts:293-316`), and ignores `or(…, { referencedTable })` (`:347-348`). So `.in("homeworks.class_id", …)` drops every row.
- In production the query is right: `!inner` plus the embedded filters narrow the parent in PostgREST. So this is the data's fault, not the page's.
- **Why it matters:** the one live figure C3 rewrote has no capture and no running test, only a regex over the source (`teacher-pages-c1.test.mjs:144-147`). It is also the figure that drives the home's "all graded" Seal (`TeacherDashboard.tsx:258-279`). In the preview it now goes 3 → 0 for anyone with the old localStorage value, a celebration with nothing graded.
- **Fix:** give each fixture submission `homeworks: { class_id, submission_type }` (as `fixtures.ts:549` already does for `teacher-grading`), and make the fake honour `or(…, { referencedTable })` on the embed. Recapture tch-home-1280.png: it must say "3 homework submissions to grade", matching tch-grading-twins-1280.png's written count.
- **Files:** `preview/visual-ux/screens/c1tchday.ts`, `preview/visual-ux/fakeSupabase.ts` (lead, harness).

**[Minor] N3. With the Seal gone, a register saved from a calendar or the classroom tools is confirmed by nothing.**
- **Evidence:** `onSuccess` toasts only when the sheet was closed mid-save (`AttendanceDrawer.tsx:352`), and the sheet then closes itself (`:411-413`). The code's own comment says "the calendars and the classroom tools have no 'Saved at' row" (`:348-350`). The sheet is opened from `GlobalCalendar.tsx:575` (Schedule and class page), `ClassCalendarEnhanced.tsx` and `AttendanceTool.tsx:209`.
- **Why it matters:** this is the most repeated and highest-stakes act (proof, pay, bills). On those three paths the only sign of success is the block's amber icon vanishing after a refetch, so a teacher may open it again to check. R6 asked for the Seal to go; it did not ask for success to go unsaid.
- **Fix:** a `confirm` prop on `AttendanceDrawer`, default `"row"`. `GlobalCalendar`, `ClassCalendarEnhanced` and `AttendanceTool` pass `"toast"`. In `onSuccess`, when `confirm === "toast"` and nothing was kept, call `toast.success(`Register saved · ${className} ${start}`)`. No motion beyond the toast.
- **Files:** `src/components/admin/class/AttendanceDrawer.tsx` and the three callers.

**[Minor] N4. The classroom-tools button still covers working links outside money pages.** w-tch-home-768.png: at `md` the step-aside is off by design (`ClassroomToolsLauncher.tsx:188, 243` "always in place from md"), and the button sits on the first Today row's "Lesson report" (x 688-744, y 820-876). At 390 it touches "Open attendance →" (tch-home-390.png, y 765-773). It covers the TA's first "Mark attendance" (tch-home-ta-390.png) and the first grading card (tch-grading-390.png). **Fix:** R6's: below `lg`, put the launcher in the top bar beside the bell (a 44 px icon button with the same handler and label). Or give `<main>` `pb-24` on every page that mounts the launcher and start it tucked until the first upward scroll. Prove it with 390 and 768 captures of the home, TA home and grading. **File:** `src/components/classroom-tools/ClassroomToolsLauncher.tsx` (lead, shell).

**[Minor] N5. The sidebar's Install control is the browser's unthemed `<install>` element.** tch-home-1280.png and every staff capture: a grey box with system-font "Install" (x 20-203, y 800-818). In tch-home-dark-1280.png it is a mid-grey slab, the one element on the page outside the palette. `PWAInstallButton.tsx` renders {% raw %}`<install style={{ display: "block", width: "100%", height: "100%" }} />`{% endraw %} when `HTMLInstallElement` exists. **Fix:** style the element with the theme's tokens where the browser allows (`background: var(--hec-raised)`, `color: var(--hec-ink-soft)`, `border: 1px solid var(--hec-line)`, `font: inherit`, `border-radius`), or hide it in the sidebar and keep only the custom `Button` fallback with `beforeinstallprompt`. Capture it in both themes. **File:** `src/components/PWAInstallButton.tsx` (lead, shell, all staff portals).

**[Minor] N6. On the teacher's own class page the week block drops the time before the teacher's name, and still shows the length icon.** tch-class-1280.png (x 358-478, y 820-900): "Movers / Sparks / (Tue/Thu)" then "Cô Trần Thu Hà", with no time. A warning triangle and an amber timer sit by the name. `singleClass` hid the length chip from teachers ("for admins only", `PremiumCalendar.tsx` `showVarianceChip`), but `TimeGridView.tsx:214` draws the `Timer` for every viewer. On a class page the class name and (for a teacher) the teacher name are known; the time is what the block should say. **Fix:** in `TimeGridView`'s fit order, when the calendar is `singleClass`, show the time before the teacher, and omit the class name or put it on one line. Pass `isAdmin` or `showVariance` down and draw the timer only when the length chip would show. Capture at 1280 and 390. **Files:** `src/components/calendar/TimeGridView.tsx`, `PremiumCalendar.tsx` (lead).

**[Minor] N7. "Figure unavailable" set at h1 size will crowd "Amount Earned" on a phone, and one missing figure is said three ways.**
- **Evidence:** `TeacherPayroll.tsx:416`: `shrink-0 whitespace-nowrap text-hec-h1` (24 px). At 390 the row is about 290 px, the words are about 225 px, so the `min-w-0` label gets about 50 px and "Amount" no longer fits.
- **Three spellings of a missing figure:**
  - "Figure unavailable" for the totals;
  - "—" for Lost Income's amount, with "Figure unavailable" in its caption (`:432-439`);
  - lower-case "figure unavailable" on the home (`TeacherDashboard.tsx:300`).
- The CSV writes the words into the amount column (`:44`), which is honest; just say it in the header row too.
- **Fix:**
  - When the figure is null, render the words at `text-hec-body` with `text-hec-ink-soft`, not h1. Keep the h1 for numbers.
  - Use one constant from `lib/copy/payrollReports` everywhere, including Lost Income's amount cell.
  - Capture the page with `totalAmountActual` missing at 375 and 1280.
- **Files:** `src/pages/TeacherPayroll.tsx`, `src/pages/TeacherDashboard.tsx`.

**[Minor] N8. Dead code and stale words left by the Seal removal.**
- `saveAndSeal` no longer seals (`AttendanceDrawer.tsx:725`).
- `saveAllAttendance` still computes a "complete" boolean nobody reads (`:409-414`, with its four-line comment about the Seal).
- `onSuccess`'s comment says "the Seal and the row's 'Saved at' say it" (`:347-350`).
- The comment at `:722-724` and the test name at `register-draft.test.mjs:238` claim a toast confirms the save, though none fires while the sheet is open.

**Fix:** rename to `save`, return nothing, and correct both comments and the test name to what is true (the row's "Saved at" on the attendance page and home; N3's toast elsewhere). **File:** `AttendanceDrawer.tsx`, `register-draft.test.mjs`.

**[Minor] N9. Wrap and orphan defects at in-between widths on the home.**
- w-tch-home-1024.png: the hero's "Mark attendance" and "Open lesson report" wrap into two left-aligned buttons of different widths (y 472-568), and "Leaderboard" sits alone on its own line (y 639). The same orphan appears at 390 (tch-home-390.png, y 596).
- w-tch-home-1440.png: Needs you leaves "marked" alone on two lines (y 426, 478).

**Fix:**
- When the actions cannot share a line, make both full width (`flex-col` + `w-full` under a container query), not a ragged stack.
- Keep the four links on one wrapping line with `text-balance` or a 2 × 2 grid below the container's `sm`.
- Use `text-pretty` on the Needs you sentences.

**File:** `src/components/teacher/day/NowNext.tsx`, `TeacherDashboard.tsx`.

**[Minor] N10. The failed-read sheet draws two dividers with nothing between them.** tch-register-readfail-390.png: hairlines at y 330 and y 356 under the error card, then "Photos for the lesson report". A section with no content still draws its border. **Fix:** render the empty section's border only when it has content (or `divide-y` on the parent instead of per-section borders). **File:** `AttendanceDrawer.tsx`.

## 6. What is genuinely good and must not be lost

- **The register's data path is untouched by C3:** one mutation, "saved" only in `onSuccess`, and the proof and held refusals still said.
- **The Seal removal is clean in the test,** which now asserts no `showSeal(` call in the drawer.
- **The bell builds its route with `URLSearchParams`** and accepts only string ids. The grading page's own `cleanId` / `readPageContext` remain the gate.
- **A38 on the payroll page and CSV is done properly.** A null stays null through the view module, a real 0 stays 0, and suite cases cover both. Nothing on the payroll page animates.
- **The one-class calendar removed chrome rather than adding any,** and the fold opens with `aria-expanded` / `aria-controls`.
- **`0f46f44c`: names wrap only between words.** A word too wide for its box is cut with "…", and the full name stays in the title, the accessible name and the sheet. The class page block shows proper word breaks (tch-class-1280.png).
- **The home at 1440, 1920 and 200 % zoom keeps one reading order.** No horizontal scroll at 200 % (zoom200-tch-home-1280.png).

## 7. What I could not judge and why

- **Motion:** from code only.
- **The register sheet at 1280:** tch-register-1280.png shows the scrim and a sheet panel (x 608-1280) with **no content at all**: no title, no X, no icons. Nothing in the code explains it:
  - `SheetContent` renders the title unconditionally (`AttendanceDrawer.tsx:852-861`);
  - the page mounts the drawer directly, with no lazy or suspense boundary (`TeacherAttendance.tsx:127`);
  - the Sheet primitive has no opacity gate (`ui/sheet.tsx`).

  So I take it to be capture timing. **Recapture before any register score above 88 is credible. If it reproduces, it is a Blocker.**
- **The home's to-grade figure:** see N2. The query is correct for PostgREST by reading; I could not run it.
- **375 × 812 coarse register; the sheet's save states; the class page, Resources and Journal at 390; the bell's landing; payroll's unavailable state.** None were captured.
- **Dark mode** of everything but the home.

## 8. What would raise each score to its bar

- **Home (95, now 89):**
  - N1 (functional 5);
  - N4 and N9 (craft 5, responsive 5);
  - one time-range format and one "Figure unavailable" spelling (consistency 5);
  - a keyboard-walk capture (accessibility 5).

  That gives about 99. N2's recapture is needed before the functional 5 is believable.
- **Attendance page (95, now 89.4):**
  - the lighter draft row (R6 Minor 15) and N4 (craft 5);
  - the draft count checked against the server and R6 Minor 12 (functional 5);
  - a keyboard walk (navigation 5);
  - a 390 capture with the launcher clear (responsive 5).

  That gives about 98.
- **Register (95, now 88):**
  - R6 Minors 3 and 11, N10 and a real 1280 capture (craft 5);
  - N3, R6 Minor 12 and captures of the four save states (functional 5);
  - R6 Minor 2 and a keyboard walk (accessibility 5, navigation 5);
  - a 375 × 812 coarse capture (responsive 5).

  That gives about 100.
- **Grading (90, now 82):**
  - R6 Minors 5 and 13 plus a test for the bell's route (functional 5);
  - Minor 14 (motion 5);
  - Minor 6 (consistency 5);
  - the class read counted rather than paged (performance 5).

  That gives about 92. Hierarchy 5 needs the two tab strips merged on a phone.
- **Class page (90, now 83):**
  - N6 plus the List view by default for a teacher (hierarchy 5, craft 5);
  - R6 Minors 9 and 10 (functional 5);
  - R6 Minor 7 (navigation 5);
  - 390 captures (responsive).

  That gives about 95.
- **Navigation (90, now 80):**
  - `journal_collaboration` → `/teacher/journal?class=` (functional 5);
  - R6 Minor 7 and a "My classes" entry, so a class page lights it (hierarchy 5, discoverability 5);
  - N5 (craft 5).

  That gives about 93.
- **Payroll page (90, now 86):** N7 plus captures of the unavailable state at 375 and 1280 (craft 5, consistency 5, responsive 5). That gives about 92.
