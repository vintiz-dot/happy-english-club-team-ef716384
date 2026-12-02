# R13-ADMIN: independent review of the administrator portal after corrective round C9

Reviewer: independent (built nothing here, wrote none of R1-R12).
Code: worktree `aurelia-cont` at HEAD `49a3cd82`; candidate `d8889138` (deployed at 2aff4651.happy-class-mate.pages.dev, not opened: the captures and the code are the evidence). C9 read as `git log --first-parent ac9a0740..d8889138`:
- the admin merge `ec232fab` (`aurelia/c9-adm`, 16 files: `TimeGridView.tsx` +270/-66, `gridLayout.ts` +41 (`belowWindowCue`, `CUE_PEEK`), `PointsBreakdownChart.tsx`, `lib/pointsBreakdown.ts` +68 (`statColumns`, `chartLastDay`, `chartPoints`, `dayTicks`), new `lib/schoolDateTime.ts`, `DataTab.tsx`, `EnrollmentRequestsManager.tsx`, `ClassLeaderboardShared.tsx` (`headingAs`), `StudentOverviewTab.tsx`, preview `screens/c8adm.ts` (`realScroll`) and new `screens/c9adm.ts`, suite `schedule-grid-c9adm.test.mjs` (85 checks));
- the lead's work in this area: `38d8958c` (the menu's reveal puts the current group's heading at the top), `a374c20b` + `0a9d5ada` (the app's Motion Off in CSS), `5880ebc6` (`PageHeader actionsPlacement="title"`), `bffc5361` (the kit's `TextLink` arrow is the `ArrowRight` icon), `74891fa2` (`aurelia-thead-sticky.test.mjs`), `f65b7386` (KNOWN_ISSUES B8: the tools tab over a phone's last 12 px).

Builder's note `status/C9-ADM.md` checked against code and captures, not trusted (section 3).
Screenshots: `aurelia-cont-shots/r13/admin/*.png` (25 files, 11:40-12:04 on 2 Dec; made-up data, reduced motion forced; the 390 captures are a 390 px phone in a 520 x 864 frame), compared with `r12/admin` and `r11/admin`. Small text and edges read from crops enlarged with ffmpeg in my scratchpad. Nothing was built, type-checked, served, tested or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

Capture notes (details in section 4, Process):
- New and useful: the Schedule's first screen at 1024 x 768, 1280 x 720, 1280 x 800, 1024 x 900 and on the phone; the after-scroll frames at 1280 x 720, 1280 x 800 and 1366 x 650 now show production's window-sized box under the bar; the home at 1440 (the 7-5 split) and 1024 x 900 (H9); Today at 1024 x 768; the Ended table at 1280 (P7); the points block at 390 filled and failed; Reception at 1280 and 390; two dark frames.
- `c9-home-today-1280.png` still does NOT show Today, for the third round. It is framed exactly as R12's `home-today-1280.png` (the last decision row at y 60-130, "The school's figures", "Points"); the only difference is the `TextLink` arrow, now an icon (P-2).
- `c9-schedule-scrolled-1024x768.png` is the one after-scroll frame whose box is NOT under the bar: the card's top is at y 81 (the bar ends at y 61) and the box runs past the window's bottom (P-6).
- Not captured: the home's Today at 1280 (the 7-5 split's narrowest width), requests, approvals, Level Defence and access cards at 390, the class page, the family page's top, the List and Day views.

## 1. Verdict

- Admin home: **91/100 - NEEDS REFINEMENT** (R12 91; bar 95)
- Directories and profiles (student, teacher, family): **89/100 - NEEDS REFINEMENT** (R12 88; bar 90)
- Class workspace, Schedule and session dialogs: **88/100 - NEEDS REFINEMENT** (R12 88; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **92/100 - PASS** (R12 88; bar 90)
- Admin navigation: **92/100 - PASS** (R12 92; bar 90)

C9 fixed R12's Major S18 on every desktop size, and it is seen:
- **S18 (seen at four desktop sizes).** The key of numbered boxes is the first part of the grid box's sticky header. After the page scroll it stays above the days, with both entries readable, at 1024 x 768 (c9-schedule-scrolled-1024x768, key y 109-133), 1280 x 720, 1280 x 800 and 1366 x 650 (key y 77). Every numbered box on those screens is explained on the same screen.
- **S17 (seen).** "↓ Today 17:30" (or "↓ 17:30" in a narrow column) on the first screen at 1024 x 768, 1280 x 720, 1280 x 800, 1024 x 900 and on the phone; gone in all four after-scroll frames. The page never scrolls on arrival; the press is the file's one `window.scrollTo`, smooth only at motion "full" without the OS's request.
- **D1 (seen):** the Data log writes "2 Dec 2026, 09:39:22" on Hanoi's clock, and "View" sits on the row's line.
- **P-1 (mostly):** the after-scroll capture now shows production's window-sized box at three of four sizes.
- **P10 (code):** the board's heading is an h4 on the profile.
- **The lead's `Thead` test:** asked for in three reviews, and now in the suite.

But one Major remains, the rest of S18:
- **S19 (phone).** On a phone the key is one line that scrolls sideways with no sign that it does. Only its first entry is on screen. At 390 the key reads "1 Starters Stars (Mon/Wed)" and stops. Wednesday's "2" and Friday's "2" in view are bare numbers, and the class name they stand for is cut off the line's edge (c9-schedule-390-scrolled, c9-schedule-390-first). The builder's note says the numbers are explained "wherever the days are"; on the phone that holds for entry 1 only.

The Schedule scores the same as R12 (88) because S19 still holds Information hierarchy at 4 and the cue band (S16) and the phone's key hold Visual and Responsive at 4. It is one small change from 91.

Two claims of the round are not borne out by its own captures:
- **The running total's last step is still an edge in the common case.** When the month's last points are today's (or the last day drawn), there is no run-on. The fill stops a level below the total, and the axis labels only "1 Dec" (c9-points-1280, c9-points-dark-1280, c9-points-390, c9-student-ended-1280). Minor P11.
- **1024 x 900 is not fitted to the first screen** as the note says. Its box is window-sized: the ↓ cue shows, and the box runs past the window (c9-week2-1024x900). This is acceptable with the cue, but it was claimed otherwise (section 3).

New Minors:
- **P12:** P7's unbroken dates squeezed the teacher's name to three lines, with the honorific alone.
- **H10:** Today's long name over three lines at 1280, by measure. Still uncaptured (P-2, third round).
- **S20:** the ↓ cue's name counts a cancelled lesson.
- **D2:** D1 is not applied to the same audit records on the teacher's profile.
- **D3:** the log's "View" has the same name in every row.

Process P-6: the 1024 x 768 after-scroll box is not under the bar. By the builder's own note, the capture tool shoots at the end of its time budget, not at ready. So a preview that failed its own check still produces a frame that looks like a result.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Now seen and clean: the 7-5 split at 1440 (c9-home-1440: "Needs a decision" and "Today" on one rule at y 551, "MONEY 12" and "LESSONS 3" at y 603; the long class name wraps once, x 1051-1340, y 646-672). H9 at 1024 x 900 (the opening sentence at a 25 px leading, y 244/269). Today at 1024 x 768 (c9-home-today-1024x768). Not a 5: the 7-5 split's first width, 1280, is still unseen for a third round (P-2), and by the captures' own measures the long name runs over three lines there (Minor H10). At 1440 the narrower decision column also wraps one-line details ("850.000 ₫ owed from bills before / December 2026, for the family", y 809-830, beside the empty 48 px figure column) that R11's 8-4 split kept on one line. |
| Information hierarchy | 15 | 5 | 15 | Unchanged: the one decision first, then the list, with Today beside it from 1280 and linked from the sentence below ("3 lessons today" underlined, c9-home-1024x900 y 244). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. H5's scroll is smooth only at motion "full" (`OverviewTab.tsx`); Off now also zeroes CSS transitions app-wide (`index.css`, `a374c20b`). Money is never animated. |
| Functional completeness | 15 | 5 | 15 | Unchanged and complete. Collected says what it counts ("Recorded on December 2026's bills: 40% of the 6.000.000 ₫ billed", c9-home-today-1280 y 367). |
| Navigation (home links) | 10 | 5 | 10 | The four "See ..." links and "Open Finance" now draw the kit's `ArrowRight` icon, the same arrow the rows use (c9-home-today-1280 y 367, 571). |
| Responsive | 8 | 5 | 8 | 1024 x 900 and 1024 x 768 seen: one column, Today after the decisions. |
| Accessibility | 7 | 5 | 7 | Unchanged (the h1's sr-only ". The school today"). |
| Performance (code) | 5 | 4 | 4 | Carried: `calculate-payroll` still runs on every arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | Carried: the lead's emphasis is brass, "Needs a decision" on the profiles is warn. |
| **Total** | | | **91.0** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Better: three and two figures at 1280 (c9-points-1280 y 228-500); "Running total" and "Leaderboard" a size under the class name (y 543, 870 vs 128); P7 seen ("15 Jun 2026 / to 15 Aug 2026", c9-student-ended-1280 y 202-224). Not a 5 (Minor P11, P12): the running total's last step is still a vertical edge at the chart's right side with the fill a level below the total, whenever the last points are the last day drawn (c9-points-1280: fill at 25, edge to 31 at x 867; the only tick "1 Dec"); the orphan figure is back at 390 (2 + 2 + 1, "Penalty −2" alone at y 548-645 of c9-points-390); and P7's unbroken dates took the Teacher column's width, so "Thầy / Hoàng / Minh Tuấn" now stands on three lines, the honorific alone on the first (c9-student-ended-1280 x 395-460; R11 had two lines). |
| Information hierarchy | 15 | 5 | 15 | Each class block reads: the class, the month, the figures, the running total, the board. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged: `isAnimationActive={false}`, one `DataReveal` per page load, a month change shown at once. Nothing else moves. |
| Functional completeness | 15 | 5 | 15 | One failure, one retry, seen at 1280 and 390 (c9-points-failed-1280 y 228-328; c9-points-failed-390 y 260-466): the ErrorState's Try again reads the month list too, and the months line is hidden beside it (`PointsBreakdownChart.tsx`, `onRetry`). A failed read is never 0. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. Crumbs "Students > Nguyễn Hoàng Phương Thảo Nguyên", one current page. |
| Responsive | 8 | 4 | 6.4 | The block at 390 is seen for the first time: the picker on one line with its label (y 192-236), two figures to a row, but the fifth alone (P11). N7 (now KNOWN_ISSUES B8) covers the chart's right end, where the total's last step is drawn (c9-points-390 x 411-455, y 772-828). N9: the child's name over two lines in the phone bar (y 8-47). |
| Accessibility | 7 | 5 | 7 | P10 fixed in code: the board's heading is an `h4` on the profile (`StudentOverviewTab.tsx:422`, `headingAs="h4"`), so the outline is Points and rankings (h2) > class (h3) > Running total / Leaderboard (h4). The Month label is a real `<label>`, the chart's summary is spoken. |
| Performance | 5 | 4 | 4 | Unchanged: each class block still reads every month's rows to list the month names. |
| Design consistency | 5 | 4 | 4 | Still two month pickers per class block, one above the other on a phone (c9-points-failed-390 y 192-236 and 586-628); the board's does not follow the block's. The teacher profile's audit log still writes dates the device's way while the Data log is now on Hanoi's clock (Minor D2). |
| **Total** | | | **89.4 = 89** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The desktop header is clean: the key over the days in one sticky block, one line from 1280 and two at 1024, with its rule above the days (c9-schedule-first-1280x720 y 485-610; dark: c9-schedule-first-dark-1024x768, nothing vanishes). The two cues share one pill form (y 613-633 at 1024). Left: S16's band still runs under every day when one day has a cue (c9-schedule-scrolled-1280x720 y 170-196, empty under six columns for Sat's "↑ 09:00"; c9-week2-1440 y 572-598). On the phone the key's line ends at its first entry with nothing to say there is more (S19). |
| Information hierarchy | 15 | 4 | 12 | Desktop: answered. The first screen says where today's lessons are ("↓ Today 17:30"), and after one scroll the week and the key share the screen. Phone: half the numbered boxes in view stay unexplained (Major S19). |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing in the grid animates. The one motion is the ↓ press: `window.scrollTo` with `behavior: "smooth"` only when `motion === "full"` and the OS does not ask for reduced motion, else at once (`TimeGridView.tsx:1047-1063`); focus then moves to the lesson with `preventScroll`. The cue only reads on scroll: one rAF-throttled listener with cleanup, a state set only on change (`TimeGridView.tsx:935-949`). Nothing fits the box or reopens the grid on a scroll. |
| Functional completeness | 15 | 5 | 15 | S18 and S17 work as specified at every desktop size captured; `belowWindowCue` is pure and swept. The opening rule is unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | The phone's first screen is seen (c9-schedule-390-first: the day row, "↓ Today 17:30" laid over the Wed column's 09:00 line, three empty morning hours) and its after-scroll frame holds 09:00-19:10 (y 186-825). But the key shows one entry of two (S19). |
| Accessibility | 7 | 5 | 7 | The ↓ cue is a 44 px button with a full name and the ring round the pill; on the phone the key's list is a labelled, focusable scroll region (`tabIndex={0}`, `FOCUS`). Small: the cue's name can call a cancelled lesson "today's first lesson" (Minor S20). |
| Performance | 5 | 5 | 5 | The scroll listener does one `getBoundingClientRect` per frame and re-renders only when the cue's state flips. `BelowCue`'s ResizeObserver is cleaned up. |
| Design consistency | 5 | 5 | 5 | The ↓ cue reuses the ↑ cue's button and pill (`CUE_BUTTON`, `CUE_PILL`). |
| **Total** | | | **88.4 = 88** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | D1 fixed and seen: "2 Dec 2026, 09:39:22" in every row and "View" on the row's line (c9-audit-log-1280 y 155 for both), the head pinned at the box's top. Reception seen for the first time at 1280 and 390 (c9-reception-1280, -390): one filled primary ("Open the requests"), outline buttons for the rest, one count grammar in the strip ("On the screen 1 item", "Feedback 2 unread", y 855). Nothing seen is wrong. |
| Information hierarchy | 15 | 5 | 15 | Reception opens on "Next at the desk": what waits for a person, each with the page where it is done. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | Unchanged. `dateText` and `dateTimeText` are pure, on Asia/Ho_Chi_Minh, with the portal's own month names (`schoolDateTime.ts`). |
| Navigation and discoverability | 10 | 5 | 10 | Crumbs "Home > Data", "Home > Reception TV". |
| Responsive | 8 | 4 | 6.4 | Reception at 390 is clean: every action under its row, full width, nothing cut (c9-reception-390 y 466-844). Requests, approvals, Level Defence and access cards at 390: fourth round uncaptured. |
| Accessibility | 7 | 4 | 5.6 | The log's "View" is the same name in every row, with nothing to say which entry it opens (`DataTab.tsx:684`; Minor D3). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Better: requests and the log share one date writer. Still other writers in the portal (D2). |
| **Total** | | | **92.0** | |

### 2.5 Admin navigation

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The lead's reveal now puts the current entry's group heading at the menu's top when both fit (`Layout.tsx:135-142`): "CLASSES & LESSONS" whole under the brand block in every Schedule frame (y 99), Schedule at y 239. The fade at the menu's foot is in every desktop capture. |
| Information hierarchy | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged; Off now stills the shell's colour transitions too (`index.css`, `a374c20b`). |
| Functional completeness | 15 | 5 | 15 | The `Thead` scroll-box rule is tested at last (`aurelia-thead-sticky.test.mjs`, the lead's): it renders the real component in jsdom inside a box that scrolls and on the page. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | N7 is now a recorded trade-off (KNOWN_ISSUES B8, open), not a fix. Seen again over the points chart's right end at 390. |
| Accessibility | 7 | 4 | 5.6 | N12 is not fixed, and the new branch can make it worse. The reveal treats an entry under the faded band as visible (`Layout.tsx:134`). The heading-first branch fits the entry against the menu's full height (`box.bottom - group.top + 8 <= navBox.height`, `:139`), not the height above the fade. So it can scroll the group heading to the top and leave the current entry under the fade. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Carried: the tab strip's edge shade is still passed by hand, not built into `UnderlineTabs`. |
| **Total** | | | **92.0** | |

## 3. R12 findings: state now

| R12 finding | State | Evidence |
|---|---|---|
| **Major S18** the key of numbered boxes off-screen once the window-sized box is in view | **Fixed on desktop, seen; partly on the phone** | The key is the first child of the box's sticky header (`TimeGridView.tsx`, `data-grid-header`, `data-grid-key`), its height counted in `dayRow`. Seen above the days after the scroll at 1024 x 768 (both entries, y 109-133), 1280 x 720, 1280 x 800, 1366 x 650 (y 77), and on the first screens at 1024 x 900 and 1440 x 900. Phone: the key is on screen but shows its first entry only (Major S19). |
| **Minor S17** an empty first screen with nothing saying the lessons are below | **Fixed, seen** | "↓ 17:30" at 1024 x 768 (x 538-597, y 613-633) and 1024 x 900; "↓ Today 17:30" at 1280 x 720 (x 610-707, y 590-610), 1280 x 800 and 390 (x 169-266, y 647-667); absent in all four after-scroll frames. `belowWindowCue` (`gridLayout.ts`), never for a first-screen box. Residue: Minor S20 (its name). |
| **Minor P9** orphan Stat, category axis, edge step, two retries, one heading size | **Partly fixed** | Orphan: fixed at 1280 (3 + 2, seen), back at 390 (2 + 2 + 1, seen). Axis: numeric day axis (`PointsBreakdownChart.tsx`, `XAxis type="number"`), fixed in code. Edge step: **not fixed** when the last points are on the last day drawn, which includes "points given today" (`chartPoints` adds a run-on point only if `lastDay > last.d`); seen in c9-points-1280, -dark-1280, -390 and c9-student-ended-1280. Two retries: fixed, seen at 1280 and 390. Heading size: fixed, seen ("Running total" y 543). Residue: Minor P11. |
| **Minor P10** the board's h2 inside the class's h3 | **Fixed in code; seen as a smaller heading** | `ClassLeaderboardShared.tsx` `headingAs`, `StudentOverviewTab.tsx:422` passes `"h4"`. The optional half (the board's month following the block's) not done: two pickers per class (c9-points-failed-390). |
| **Minor D1** the log's device-way times; "View" 12 px low | **Fixed in the Data log, seen; not elsewhere** | c9-audit-log-1280: "2 Dec 2026, 09:39:22", "View" at y 155 with its row. `schoolDateTime.ts`. The same `audit_log` rows on the teacher's profile still use `toLocaleString()` (Minor D2). |
| **Process P-1** the after-scroll capture not what production shows | **Fixed for three sizes of four** | `realScroll` lifts by the real scroll's distance and makes `window.scrollY` answer it (`screens/c8adm.ts`). 1280 x 720, 1280 x 800 and 1366 x 650 show the box under the bar at production's height (key y 77, the card's foot y 716 at 720). 1024 x 768 does not: the card's top at y 81, the box past the window (P-6). |
| **Process P-2** the home's Today not in the 1280 capture | **Not fixed (third round)** | c9-home-today-1280 is framed exactly as r12 home-today-1280: "Unread reception feedback" at y 60-130, then "The school's figures" and "Points"; the right-hand column beside the last decision row is empty. The new `c9adm-home-today` screen's suite checks (section 7, regexes over the preview's source) pass all the same. |
| **Process P-3** listed states missing | **Mostly done** | Captured: Ended at 1280, home at 1440 and 1024 x 900, Schedule at 1280 x 800, after-scroll at 1280 x 720 / 800 and 1366 x 650, points and failed at 390, Reception at 1280 and 390, two dark frames. Still missing: the 1280 Today. |
| **Process P-4** fixtures disagree; points dated after today | **Partly** | The c8adm points are no longer after today. The `c7adm-student-ended` fixture's points still are: on 2 Dec its chart's dots sit at about 89% and 100% of the axis (x 810 and 867 of 332-867), so the chart is drawn into days to come (made-up data's fault, not the page's). The empty-state contradiction was not re-captured. |
| **Process P-5** the audit log's capture lifted past the page's end | **Not fixed (artefact)** | c9-audit-log-1280: the menu starts at "Payroll", ends at y 773, blank below; the page blank under the table from y 680. |
| Minor S16 the cue line an empty band under every day | **Not fixed (the band)** | c9-schedule-scrolled-1280x720 y 170-196; c9-week2-1440 y 572-598. Said "unchanged" in C9-ADM. |
| Minor N7 tools tab over the column at 390 | **Not fixed; recorded** | KNOWN_ISSUES B8 (`f65b7386`), "Open: decide". Seen over the points chart's right end (c9-points-390 x 411-455, y 772-828). |
| Minor N9 phone top bar keyed on the id's shape | **Not fixed** | c9-points-390: the child's name on two lines in the bar (y 8-47). |
| Minor N12 the menu's fade hides a focused entry | **Not fixed; at risk of worse** | `Layout.tsx:134, 139`; the fade is the last 2.5 rem (`:437`). The new heading-first branch fits against the full menu height. |
| Code quality: no test for `Thead`'s scroll-box branch | **Fixed** (lead) | `scripts/pgtest/aurelia-thead-sticky.test.mjs` renders the real `Table` / `Thead` in jsdom. |
| Code quality: `CUE_TARGET_OVERLAP` hard-codes 44 | **Not fixed** | `gridLayout.ts:40`. |
| Code quality: suites assert source text | **Not fixed, grown** | `schedule-grid-c9adm.test.mjs:169, 229, 308, 319, 362-377`; section 6 re-tests `insideScrollBox` by cutting its source out with a regex and running it through `new Function` (`:335-357`), which duplicates the lead's real test. |
| Carried: edge shade in `UnderlineTabs`; payroll on every home arrival; `whenOf`; `formatVND` strings in RowItem `numeric` | **Not fixed** | `useFinanceSummary.ts:63`; `ForensicPaymentTrail.tsx:72` (lead-only line 3 in C9-ADM, not done). |

C9-ADM's claims against the evidence:
- **Borne out:**
  - The key in the box's header at every desktop size, both entries readable after the scroll.
  - Hours after the scroll: 1280 x 720 7.7 h (12:00-19:45 seen), 1280 x 800 9 h (11:00-19:50), 1366 x 650 6.6 h (13:00-19:40), phone 10.2 h (09:00-19:10). At 1024 x 768 the 8.1 h is seen too (11:40-19:40), but its box is not under the bar.
  - The ↓ cue on the first screens, "↓ 17:30" in a narrow column, gone after the scroll, never on arrival.
  - Three and two figures at 1280; one retry; "Running total" a size down.
  - D1 in the Data log and in requests (code); P7; the c8adm points never after today.
- **Not borne out by any capture:**
  - "the fill ends at the total": not when the last points are the last day drawn, which is the capture's own case (c9-points-1280).
  - "The 900 px windows still fit the first screen": 1024 x 900 is window-sized (the ↓ cue is drawn only for a window box, and it is there; the box runs past the window, c9-week2-1024x900).
  - "the box under the bar at production's height (691 px at 1024 x 768)": its top is 20 px under the bar and its foot below the window (P-6).
  - "c9adm-home-today: Today on the first screen at every width": not at 1280 (P-2).
  - The status table places the cue "in Tuesday's column" and names "Movers Sparks"; the captures' today is Wednesday, and the suite models a Tuesday (`schedule-grid-c9adm.test.mjs:51`). This is harmless, but the suite's model is not the captured week.
- **Understated:**
  - "Phone: one line under its title that scrolls sideways": it does not say that this hides every entry after the first, with no sign there is more (S19).
  - The 7-5 split is not re-checked at 1280, its narrowest width (H10).

## 4. New findings, most severe first

No Blocker.

**[Major S19] On a phone the key of numbered boxes shows its first entry only; the rest are off the line's edge with no sign they exist**

Evidence:
- c9-schedule-390-scrolled (crop y 60-100): the key reads "Numbered boxes: 1 | Starters Stars (Mon/Wed)" and ends at x ~400 of a box ending at x 414. Entry 2, "Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)", is not on screen.
- The same frame has two "2" boxes in view as bare numbers: Wednesday's cancelled lesson (x 222-272, y 721-817) and the next column's 18:00 (x 390-413, y 755-785). Only Wednesday's "1" is explained. c9-schedule-390-first is the same (key y 541-562).
- Code (`TimeGridView.tsx`, the `data-grid-key` block): on a phone the list is `flex-nowrap overflow-x-auto`, each entry `shrink-0` and `whitespace-nowrap`, the line held at the box's width (`--grid-box-w`). Nothing marks the overflow: no fade, no count, and overlay scrollbars on phones draw nothing.
- With real data it is worse. The numbers are used where lessons share a slot, and several classes run side by side at 17:30. The phone's line shows one class and hides the rest.

Why it matters:
- S18 was a Major because the key is the other half of "names never truncated": a box may show "2" only because the key names its class. On the phone the key now cuts the names off at its edge.
- The admin's only ways to learn a "2" are to guess that the key scrolls sideways, or to open each lesson.
- The builder's note says the numbers are explained "wherever the days are". That holds on a phone for entry 1 only.

Fix (`TimeGridView.tsx`, the key block; `gridLayout.ts` only if the floor needs it):
- On a phone, wrap the entries as on desktop (`flex-wrap`, names `whitespace-normal break-words`), still held at the box's width (`sticky left-0`, `--grid-box-w`). The header's height is already counted in `dayRow`, so the opening and the floor follow. Two entries cost one caption line, about 0.3 of the phone's 10.2 hours.
- If a long week makes that more than three lines, list only the numbers drawn in the day columns now in view. The grid knows its horizontal scroll and `colMinWidth`, so recompute on the box's `scroll` (sideways only).
- Do not use a sideways scroll as the only way to see a class name.
- Add the phone case to `schedule-grid-c9adm.test.mjs` section 1: with two numbered classes at 390, every number drawn in the view has its entry on screen. Capture c8adm-schedule-phone-scrolled with both entries readable.

**[Minor P11] The running total's last step is still an edge when the last points are on the last day drawn; one tick; the orphan figure returns on the phone**

Evidence:
- c9-points-1280 (crop x 290-890, y 590-820): the line runs flat at 25 from "1 Dec" (x 332) to the chart's right edge (x 867), then rises as a vertical edge to a dot at 31. The grey fill stops at 25 while Total says 31. The x axis has one label, "1 Dec". The same is in c9-points-dark-1280, in c9-points-390 (y 750-790) and in c9-student-ended-1280 (fill at 10, edge to 17 at x 867).
- Code (`lib/pointsBreakdown.ts`, `chartPoints`): the run-on point is added only `if (lastDay > last.d)`. For this month `lastDay` is today (`chartLastDay`), so when points were given today, nothing runs on. That is a common case in term time, when every lesson can give points. A past month whose last points fell on its last day draws the same edge.
- The domain is `[1, Math.max(2, lastDay)]` with ticks from `dayTicks(lastDay)`. On the 2nd that is one day across the chart's full 535 px, labelled only at its start.
- c9-points-390 y 548-645: "Penalty −2" alone on a third row, the right half empty. `statColumns` sets the columns from `sm` up; below `sm` the StatRow is two to a row, so five figures are 2 + 2 + 1.

Why it matters:
- R12 P9's point stands: the eye reads the fill ("about 25"), and the figure above says 31. The chart understates the total on exactly the day points are added.
- On the first days of a month the chart looks like a cliff, not a month.

Fix (`lib/pointsBreakdown.ts`, `PointsBreakdownChart.tsx`):
- Treat a day as an interval. Draw the axis to the END of the last day drawn: domain `[1, lastDay + 1]`, and in `chartPoints` always push a closing point `{ d: lastDay + 1, total: last.total, entry: false }`. The last day's step then has a day's width and is filled at the total.
- Better for this month: draw the axis to the month's end + 1 (the month's shape), with the line and fill stopping at today + 1 and a quiet "today" tick. That says "month so far" and needs no special case for the 1st and 2nd.
- `dayTicks`: always label the last day drawn (the `>= 3` rule drops it).
- Below `sm`: `StatRow` is two to a row (`Stat.tsx:119`, `phoneColumns` 1 or 2). When the count is odd, let Total span both phone columns (a `max-sm:[&>*:first-child]:col-span-2` class from `PointsBreakdownChart`, or a `leadSpans` prop on `StatRow`). Five figures are then 1 + 2 + 2, none alone.
- Add the cases to the suite that loads `pointsBreakdown.ts`: "points given today: the last level has a day's width"; "five figures at 390: no figure alone".

**[Minor P12] P7's unbroken dates took the Teacher column's width: "Thầy / Hoàng / Minh Tuấn" on three lines**

Evidence:
- c9-student-ended-1280 (crop y 180-270): Class "Summer / Camp / 2026" (x 305-357) and Teacher "Thầy / Hoàng / Minh Tuấn" (x 395-460) on three lines each, beside "15 Jun 2026 / to 15 Aug 2026" (x 494-589).
- r11 student-ended-1280 had the teacher on two lines ("Thầy Hoàng / Minh Tuấn"). The Session rate cell holds a two-line note ("this child's own rate; / class fee now 300.000 ₫", x 637-772) and takes the most width.

Why it matters:
- The teacher's honorific stands alone on a line, apart from the name. The two text columns are the narrowest in a table whose widest column is a note.
- Names wrap (never cut), as required, but this is the "orphaned single word" the brief names.

Fix (`StudentOverviewTab.tsx`, the Ended table `:456-467`):
- Keep the rate's note narrow: `className="whitespace-normal"` on the `TdNum` plus a `max-w-[11rem]` wrapper around `SessionRate`'s stacked note. It wraps to three short lines and frees about 60 px.
- Keep the honorific with the next word: replace the first space of `default_teacher.full_name` with a no-break space (U+00A0), or give the Teacher column `min-w-[8.5rem]`.
- Capture c7adm-student-ended at 1280 again.

**[Minor H10] At 1280, the 7-5 split's first width, Today's long class name runs over three lines: the case C8 fixed at 1440, unseen at 1280 for three rounds**

Evidence (from the captures' measures; the 1280 Today itself is not captured, P-2):
- c9-home-today-1280: the decision column spans x 288-810, so Today's column is about x 850-1216 (367 px).
- c9-home-1440: Today's time column takes about 100 px and the chevron about 25 px. The name column is x 1051-1350 (about 300 px), and the long name fills two lines of about 275 and 260 px (y 646-672).
- At 1280 the name column is therefore about 240 px for about 540 px of name: three lines, the R11 finding the 7-5 split was made for.

Why it matters:
- 1280 is the most common laptop width, and Today is the column the home's sentence links to.

Fix (`admin/TodayAgenda.tsx:221-222`):
- The row already stacks the time over the name below a 20 rem container (`[@container(min-width:20rem)]:grid-cols-[5.5rem_minmax(0,1fr)_1rem]`). At 1280 Today's container is about 367 px, just over that, so the 5.5 rem time column stays beside a name column of about 240 px.
- Raise the threshold to about 26 rem (416 px). At 1280 the time then sits above the name as before on a phone, and the name gets about 340 px: two lines. 1440 (425 px) keeps the side-by-side row.
- Then capture Today at 1280 (P-2) and judge it there.

**[Minor S20] The ↓ cue's name can call a cancelled lesson "today's first lesson", and says "lesson" for two**

Evidence:
- `belowAnchor` collects every event at the opening's minute on its day (`TimeGridView.tsx:1039-1046`). `openingMinutes` counts cancelled lessons (`calendarStatus.ts:302-322`).
- In the captured week, Wednesday 17:30 holds Starters Stars and a cancelled lesson (struck-through "17:30", c9-schedule-scrolled-1280x720 x 664-718, y 548-642).
- The button's name is then "Show today's first lesson, below the window: 17:30, Starters Stars (Mon/Wed) and Tiếng Anh Giao Tiếp ... (phòng 2)". The cancelled lesson is named as a lesson, and two lessons are called one.
- On a day whose only early lesson is cancelled, the cue points to a cancelled lesson as today's first.

Why it matters:
- A screen-reader user hears a cancelled class as one that runs.
- The visible pill ("↓ Today 17:30") cannot say which lesson it means; its name must be the true one.

Fix (`TimeGridView.tsx`, `belowAnchor` and the label):
- Prefer the lessons that are not cancelled (`statusTreatment` / the status the boxes use). Fall back to cancelled ones only when nothing else is there, and then say "(cancelled)" after each.
- Write "today's first lessons" when there are two or more.
- The grid's opening may keep its rule; only the cue's choice and name change.

**[Minor D2] D1 was fixed in the Data log only: the same audit records on the teacher's profile, and other admin screens, still write dates the device's way**

Evidence:
- `admin/teacher/TeacherProfileAudit.tsx:93` (the table cell) and `:112` (the phone row's title): `new Date(log.occurred_at).toLocaleString()`. These are the same `audit_log` rows the Data log now writes as "2 Dec 2026, 09:39:22".
- Elsewhere in the admin portal (not finance's files):
  - `admin/assignments/AssignmentByStudentView.tsx:51` (`toLocaleDateString()`);
  - `admin/tabs/AuditClipsTab.tsx:488` (`toLocaleDateString("en-GB")`, "02/12/2026");
  - `admin/DemoAccessManager.tsx:131` (`toLocaleString()`).
- `ReceptionTab.tsx:112`, `profile/profileKit.tsx:190` and `AttendanceRepairTool.tsx:31` keep their own en-GB formatters, in the device's zone.

Why it matters:
- The reason given for D1 holds here too. On a Vietnamese machine "12/2/2026" in a forensic record reads as 12 February, and a browser outside UTC+7 shows another day near midnight.
- C9 added the one writer (`schoolDateTime.ts`) and moved two of the callers to it.

Fix:
- Use `dateTimeText(log.occurred_at, { seconds: true })` in `TeacherProfileAudit.tsx:93, 112`, and `dateText` in the other three.
- Have the three local en-GB helpers return `dateText(...)`.
- Extend the "school month stamps" scan (`school-month-stamps` suite) to fail on `toLocaleString()` / `toLocaleDateString(` applied to a timestamp under `src/components/admin`, finance's files excepted until finance moves.

**[Minor D3] The audit log's "View" has the same name in every row**

Evidence:
- `DataTab.tsx:684`: `<summary ...>View</summary>` in each row, with no row context. c9-audit-log-1280 shows ten "View"s in a column (x 1081-1109).

Why it matters:
- A screen-reader user moving by controls hears "View, View, View…" with no way to tell which change each one opens. In the forensic log, each one opens a different record.

Fix:
- Add the row to the name: `<summary aria-label={`View the change: ${log.action} ${log.entity}, ${dateTimeText(log.occurred_at, { seconds: true })}`}>View</summary>`, or a visually hidden span after "View" with the same words.
- Do the same in the phone row's `details`.

**[Process]**

- **P-2 (third round). `c9-home-today-1280.png` still does not show Today.**
  - It is framed like r12's: the last decision row at the top, then the figures and Points.
  - The new screen's own checks are regexes over its source (`schedule-grid-c9adm.test.mjs:362-377`), and they pass.
  - Either the shot did not run `c9adm-home-today`, or its lift ended past the pair. The capture cannot tell which, because the tool shoots at the end of its time budget whatever the page says.
  - Fix:
    - Make a failed preview visible in the frame itself. When a screen sets `data-preview-error`, or has not set `data-preview-ready` by its deadline, draw a red full-width banner with the reason at the top of the page.
    - Write the lift into the page's title (`document.title = "lift 412"`) so the shot log records it.
    - Then capture Today at 1280.
- **P-6. `c9-schedule-scrolled-1024x768.png`: the box is not under the bar.**
  - The card's top is at y 81, 20 px under the bar's foot (y 61), and the grid runs past the window's bottom with no card foot (crops at y 66-116 and 740-768). The other three after-scroll frames put the box under the bar (key at y 77).
  - `scrollLikeTo` caps the lift at the page's end, and `unfaithful` skips its position check when capped (`screens/c8adm.ts`, `distance < maxScroll`). Yet the Schedule has Sync lessons below the calendar, so the page should not end there.
  - So either the page's end does stop a real scroll at 1024 x 768 (then production cannot bring the window-sized box wholly into view at that size, and the box's last ~20 px are unreachable), or the check failed and the tool shot anyway.
  - Fix:
    - The visible error banner above.
    - Log `distance`, `maxScroll` and the box's top in the title.
    - If the cap is real in production, the window box is taller than any scroll can show. Give `gridBoxHeight` the page's room below the box's top (`document.documentElement.scrollHeight - docTop`) and size the box to `min(innerHeight - stickyTop - BOX_GAP, that room - BOX_GAP)`, with a case in the suite.
    - If the cap is not real, the frame is a failed preview that was shot anyway, and it needs re-shooting.
- **P-7.** The status table's model is a Tuesday ("in Tuesday's column", "Movers Sparks"; suite line 51). The captured week's today is Wednesday. When a fixture's "today" follows the real date, the suite's modelled numbers are not the captured ones. Pin the preview's today for the Schedule screens (the helpers already have `hanoiToday`), or model the captured day.

**[Code quality, small]**
- `PointsBreakdownChart.tsx` sizes the frame's title with a descendant selector, `className="[&_h4]:text-hec-h3"`, reaching into `ChartFrame`'s markup. C9-ADM's lead-only line 2 (a `titleSize` prop) was not done.
- `schoolDateTime.ts` is a second date module beside `src/lib/date.ts`, which was chosen so as not to edit a shared file (fair). Record it in `docs/DESIGN_SYSTEM.md` as the one writer of a moment for admin screens, so the next screen does not add a fourth formatter.
- `schedule-grid-c9adm.test.mjs` section 6 re-implements the lead's `Thead` test by cutting `insideScrollBox`'s source out with a regex and evaluating it (`new Function`). Now that `aurelia-thead-sticky.test.mjs` renders the real component, drop section 6.
- Section 7's checks are regexes over the preview's source. They passed while the capture they stand for (P-2) failed.

**[Minor] Carried, unchanged:** S16's band, N7 (now B8), N9, N12, the edge shade in `UnderlineTabs`, payroll on every home arrival, `whenOf`, the `formatVND` strings in RowItem `numeric` fields, `CUE_TARGET_OVERLAP`'s hard-coded 44.

## 5. Genuinely good: keep

- **The key and the day row as one sticky header inside the box**, its height counted in `dayRow`, so the floor, `windowBoxHeight` and the opening all hold with the key in view. Seen at four desktop sizes after the scroll and on both 900 px first screens.
- **`belowWindowCue`:** pure, one inequality, never for a first-screen box. The cue takes no room: it is in the cue line when one is drawn, else laid over its own column, where by construction none of that day's lessons are. So showing it never moves the grid and never brings back the phone's cue band.
- **The ↓ press:** the page's only `window.scrollTo`, smooth only at motion "full" without the OS's request. It brings the lesson back into the box's view by the opening's own rule if the person moved the grid, then focuses the lesson. Nothing scrolls on arrival.
- **The scroll listener** only reads, is rAF-throttled, cleans up, and sets state only on a change.
- **`realScroll`** in the preview: it makes `window.scrollY` answer the lift, so the grid measures what it measures after a real scroll, and it checks the box's mode and height before calling itself ready. Right in method. It needs its failures to show in the frame (P-2, P-6).
- **`schoolDateTime.ts`:** pure, Hanoi's clock, the portal's own month names, seconds only where they order entries.
- **One failure, one retry**, and the months line hidden beside it.
- **`headingAs`** with the teacher pages' default unchanged.
- **The lead's `aurelia-thead-sticky.test.mjs`**, which renders the real component, the test three reviews asked for.
- **The menu's reveal** keeps a group's heading whole at the top.

## 6. Could not judge

- Motion: reduced motion was forced in every capture; all motion is judged from code (the ↓ press's smooth scroll and focus, H5, the chart's `DataReveal`, Off in CSS).
- Today at 1280 (P-2), so H10 is derived from the 1440 and 1280 measures, not seen.
- Whether the 1024 x 768 after-scroll frame is production's (the page's end) or a failed preview shot anyway (P-6).
- The phone board in the failed points state: the board card at 390 is blank from y 630 to the frame's foot, under its controls (c9-points-failed-390). At 1280 the same fixture draws the podium. It may be the podium's own layout on a phone, or a read still pending at the shot. The board is the class board (`src/components/leaderboard/AGENTS.md`), not judged here.
- Requests, approvals, Level Defence and access cards at 390; the class page; the family page's top; the Day and List views; the session dialogs.
- The register drawer's C9 changes (`admin/class/AttendanceDrawer.tsx`, +106): skimmed only, left to the teacher review.
- The money screens in `src/components/admin` that C9 changed (`BatchFamilyPaymentModal`, `SmartFamilyPaymentModal`, `PendingFamilyPayments`): finance's reviewer has them.
- Screen-reader output, 768 px, 200 %.

## 7. What would raise each score to its bar

- **Home (95; at 91):**
  - H10 (raise TodayAgenda's container threshold), then a real capture of Today at 1280 (P-2) with nothing wrong in it (Visual to 5, +4).
  - Then a payroll-free "Collected" (Performance) and one emphasis colour (Consistency), +2.
- **Directories and profiles (90; at 89):**
  - P11 (the last step a day wide, a last tick, no figure alone at 390) and P12 (the teacher's name): Visual to 5, +4, 93.4, a pass.
  - Then D2 (Consistency) and a decision on N7 / B8 (Responsive).
- **Class and Schedule (90; at 88):**
  - Major S19 (the phone key whole; Information hierarchy to 5, +3, passes at 91.4).
  - Then S16's band (draw the cue line only under columns that hold a cue, or let the other days' buttons take its height) for Visual, and P-6 resolved.
- **Reception and tools (passes at 92):**
  - Keep it with D3 (the log's "View" names) and captures of requests, approvals, Level Defence and access cards at 390.
- **Navigation (passes at 92):**
  - Keep it with N12. Fit the reveal against the height above the 2.5 rem fade (`navBox.bottom - 40`) in both branches, and re-check the fade on `closedGroups`.
  - Also N9 (mark the record crumb in `breadcrumbs.ts`), a decision on B8 (N7), and the edge shade in `UnderlineTabs`.

