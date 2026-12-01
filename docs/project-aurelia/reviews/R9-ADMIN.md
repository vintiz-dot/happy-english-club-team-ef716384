# R9-ADMIN: independent review of the administrator portal after corrective round C5

Reviewer: independent (built nothing here, wrote none of R1-R8).
Code: worktree `aurelia-cont`, candidate `194632c6` (checkpoint 8), deployed main `16b17292`. While I worked the worktree moved on to `641466b6` (the lead's A40 fix); every file cited below is unchanged in its cited part between `194632c6` and `641466b6` except where said. C5 read as `git log --first-parent b1a6ee8e..194632c6`; the admin merge `4437949f` (`aurelia/c5-adm`, 17 files, TimeGridView +285/-178, new `calendar/lib/gridLayout.ts`), plus C5-FIN's `5e6c5b65` (`src/lib/paymentRefresh.ts`), the lead's tools-tab change `db3c9d8d` and the Hanoi month defaults `78283d16`. Builder's note `status/C5-ADM.md` checked against code and captures, not trusted.
Screenshots: `aurelia-cont-shots/r9/admin/*.png` (15 files; made-up data, reduced motion forced, one viewport tall; 390 captures are a 390 px phone inside a 520 x 864 frame), compared with `r8/admin` and `r7/admin`. Crops were enlarged with ffmpeg in my scratchpad to read small text. Nothing was built, type-checked, served, tested or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

Capture problems that limit this review (details in Process, section 4):
- `home-today-1024.png` is blank (one colour, 4.6 KB). The admin home is judged from code only.
- `own-rate-1280.png` and `class-fee-1280.png` show the whole shell pushed 365-469 px down under a blank band: the harness's `scrollIntoView` (`preview/visual-ux/screens/c5adm.ts:67`) with the capture tool, not the app (the shell scrolls the document, sidebar `sticky top-0 h-screen`, `Layout.tsx:306`). The lower part of each is still readable.
- `ended-1280.png` is meant to show the Ended table (`&to=ended`, P3) and shows the top of the profile instead.
- No 1024 x 768 capture exists, although C5-ADM's own table asks for it twice.

## 1. Verdict

- Admin home: **87/100 - NEEDS REFINEMENT** (R8 85; bar 95)
- Directories and profiles (student, teacher, family): **87/100 - NEEDS REFINEMENT** (R8 84; bar 90)
- Class workspace, Schedule and session dialogs: **78/100 - NEEDS REFINEMENT** (R8 80; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **85/100 - NEEDS REFINEMENT** (R8 85; bar 90)
- Admin navigation: **85/100 - NEEDS REFINEMENT** (R8 85; bar 90)

C5 fixed most of what R8 asked, and much of it can be seen. At 1024 the Schedule's controls are now three short rows, and today's 17:30 lessons are wholly on a 900 px screen (week2-1024 y 725-820; R8: y 838, cut at 900). Numbers start at the top of their box. A class keeps its number at every width. The day count breaks only between its parts. The tightest lane draws one glyph and nothing is clipped. The class page's view icons match the Schedule's. The profile shows the session rate in three columns. Requests are listed longest-waiting first, with the one filled Approve on the oldest request. C5-FIN closed H7: every single-payment path now refreshes the home's balances.

**One new Major (S9), on the Schedule at the main desktop width:**
- The grid cannot open where C5's new rule says. The time axis ends one hour after the last lesson, so with evening lessons the browser clamps the scroll.
- The view therefore opens cut across the weekend's 15:00-16:00 lessons. At 1280 their class name is hidden under the day row. At 1440 it is sliced in half. At 1024 they are 14 px slivers with no name, and Sunday's has no cue at all.
- The "↑ 2 earlier" / "↑ 15:00" pills sit on top of their time and teacher (week2-1280 and week2-1440).
- C5-ADM states the opposite: the 28 px gap is there "so the cue does not cover a box at the top", and the grid opens "AT the first lesson". Neither holds in any week-2 capture.

This brings the Schedule below its R8 score despite six fixed Minors. The other areas move up a little or hold; what keeps them under their bars is the carried shell and performance items and captures that again do not show what they were taken for.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nothing new could be seen: the only home capture is blank. R8's evidence (Today at 1280, the themed Install) stands. Dark mode never captured. |
| Information hierarchy | 15 | 5 | 15 | Unchanged: "Start here" with its record, amount, who owes it and one action comes first. |
| Animation and interaction (code) | 15 | 4 | 12 | H5's scroll is smooth only at motion level "full" without the OS request, instant at "calm"/"off" (`OverviewTab.tsx` `TodayCount`, `level !== "full" \|\| matchMedia(reduce)`); focus moves to the Today heading with `preventScroll`. Money still never animated. |
| Functional completeness | 15 | 4 | 12 | H6 fixed for the register sheet: save, teacher swap, pay check, cancel and move all invalidate `["today-agenda"]` (`AttendanceDrawer.tsx:360, 411, 1394, 1408`). H7 fixed by C5-FIN (`paymentRefresh.ts`, called in Batch, Family, QuickPay, Record payment x2, Recorded x2). Residue: the Schedule's drag move, Add a lesson and the pay guard do not refresh Today (Minor H8). |
| Navigation (home links) | 10 | 5 | 10 | Below 1280 the header's "3 lessons today" is now a button that brings Today into view and focuses its heading; from 1280 it is plain text where Today sits beside the decisions (`OverviewTab.tsx TodayCount`, `xl:hidden` / `hidden xl:inline`; `Section id="today" className="scroll-mt-20"`). Code only. |
| Responsive | 8 | 5 | 8 | Unchanged from R8 (`Split stackBelow="xl"`, container-query rows). |
| Accessibility | 7 | 4 | 5.6 | The new count is a real `<button>` with a 44 px press area by padding and the shared `FOCUS` ring. The h1 is still the greeting, not the page's job. |
| Performance (code) | 5 | 4 | 4 | `calculate-payroll` still runs on every arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | Carried: the lead's emphasis is brass, "Needs a decision" on the profiles is warn. |
| **Total** | | | **86.6 = 87** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | P4 fixed and seen: three columns at 1280; "Thầy Phạm Văn Sơn" and "Cô Trần Thu Hà" whole; label "Session rate" on one line (own-rate-1280 y 850-876; class-fee-1280 y 759-785). "Pattern / 1h 30m" says a length under a name that promises a pattern (Minor P5). The family page is still not captured. |
| Information hierarchy | 15 | 5 | 15 | This child's terms first: Session rate, Enrolled since, then Teacher, Curriculum, Ages, Pattern (`StudentOverviewTab.tsx:273-311`; class-fee-1280 y 759-890). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | P2 seen in two of three cases: "300.000 ₫ (class fee)" (class-fee-1280 y 785), "Free place (this child's own rate; class fee 300.000 ₫)" (free-place-390 y 428-453); the own rate's first line "250.000 ₫ (this child's" (own-rate-1280 y 876). P3 fixed by words: an ended row says "class fee now" (`SessionRate ended`, `:66-90, 441, 477`), R8's second option; not seen. |
| Navigation and discoverability | 10 | 4 | 8 | The family's phone child rows (`RowItem`) still go "Back to students" (carried). |
| Responsive | 8 | 5 | 8 | Nothing overflows at 390 (free-place-390). The tab strip is still cut at the edge with no cue ("Tuit", y 212), carried. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 3 | 3 | `listUsers` still called to find one e-mail (`StudentDetail.tsx:136`, `FamilyDetail.tsx:290`, `TeacherProfile.tsx:115`). |
| Design consistency | 5 | 4 | 4 | The Fact and the Ended table now word the rate the same way. `BackLink` still in `admin/profile`. |
| **Total** | | | **86.6 = 87** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Fixed and seen: S4, numbers at the top (week2-1280 Tue ② y 728-745 in a box from 724); S6, "2 lessons / (1 cancelled)" (week2-1024 x 445-525, y 577-606) and "17:30–19:00 · / 2 marked" (week2-1280 Mon y 769-785); S5, nothing clipped in the three-lane Saturday at 1024 (week3-1024 x 782-860, y 692-722). New Major S9: weekend boxes cut under the day row with the cue pill on their text (week2-1280, week2-1440). Carried and now noted: the start time is clipped in two-lane boxes at 1024 (Minor S10). |
| Information hierarchy | 15 | 4 | 12 | Today's lessons are on the first screen at 1024, 1280 and 1440 (y 725-820 in all three week-2 captures). But at 1024 every box in both weeks is still a number (Minor S3b), and at 1280 the first things under the day row are two headless weekend slivers. |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing animates. The key's arrival re-fits the box in the same commit (`TimeGridView.tsx:565-567`). The opening is an instant jump, once per period and size (`:569-590`). |
| Functional completeness | 15 | 4 | 12 | S8 (stable numbers), S5 (`tightGlyph`), the State list below 1280, R7-TEACHER N6 (no timer where the chip is hidden) and the class page's Next lessons refreshing after a save (class-next-saved-1280 y 594-622, "Lesson held") all work. The opening rule is inert whenever the scroll clamps (S9), and the cue's count was stale in two captures. |
| Navigation and discoverability | 10 | 5 | 10 | The "↑" cue's press, "Go to Sync lessons", the key. |
| Responsive | 8 | 4 | 6.4 | R8's S3 first screen is fixed at 1024 x 900: dates and the view switch on one row, filters on one row with "State", the drag hint on the count line, key on one or two lines (week2-1024 y 281-520). 1024 x 768 and the phone Schedule were not captured. The class page's tab strip still has no edge cue ("Lead", class-390 y 515). |
| Accessibility | 7 | 4 | 5.6 | Key entries say their number to a screen reader (`<span className="sr-only">{entry.n}: </span>`); the key's title is `aria-hidden` and the list is labelled; the day button's name holds the full count. |
| Performance | 5 | 4 | 4 | The box fit's layout effect still runs on every render (no deps, `:163-176`); small. |
| Design consistency | 5 | 4 | 4 | S7 fixed: List = `List`, Month = `Grid3X3` on both pages (class-390 x 334-423, y 600-645). |
| **Total** | | | **78.0** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One filled "Approve and enrol", now on the request waiting longest (26 Nov, requests-1280 y 446; 29 Nov outline y 515). Approvals, Level Defence and access cards are still not captured. |
| Information hierarchy | 15 | 5 | 15 | "2 requests waiting, the one waiting longest first." (requests-1280 y 341). Reception's desk queue first (reception-1280 y 413-770). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | A request with no date is listed last (`EnrollmentRequestsManager.tsx:214-215`). The reachability suite still has no `sub=users` case (`grep -c` 0). |
| Navigation and discoverability | 10 | 5 | 10 | Menu, crumb, title and tablist all say "Reception TV". |
| Responsive | 8 | 4 | 6.4 | Reception and requests at 390 were not captured again. |
| Accessibility | 7 | 4 | 5.6 | R3 fixed: the tablist is "Reception TV" (`ReceptionTab.tsx` `label="Reception TV"`); the count reads "2 unread", not a bare 2 (`UnderlineTabs.tsx:117` `countSuffix`). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | One strip now holds two count grammars, "On the screen 1" and "Feedback 2 unread" (reception-1280 y 855). `whenOf` is still page-local (`ForensicPaymentTrail.tsx:72`). |
| **Total** | | | **85.0** | |

### 2.5 Admin navigation

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | N6 not fixed: the "Reception TV" highlight still runs under the footer's top border (reception-1280 y 691-736, border y 728). |
| Information hierarchy | 15 | 4 | 12 | On a phone the top bar still repeats the record's name just above the h1: three lines over four on the class page (class-390 y 8-70, then 175-310), two lines over the profile (free-place-390 y 8-47). |
| Animation and interaction (code) | 15 | 4 | 12 | The tools tab slides by transform only, 140 ms, `motion-reduce:transition-none` (`ClassroomToolsLauncher.tsx:389`). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | The current entry is brought into view (reception-1280). |
| Responsive | 8 | 4 | 6.4 | The tools tab is now 44 px wide (`db3c9d8d`, for R8's N2). At 390 it runs x 411-455 over a content column that ends at x 423, so it covers 12 px of the column; its dodge rule skips controls but not text (Minor N7). |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, named crumbs. |
| Performance | 5 | 4 | 4 | The tools tab now measures on change instead of every 1.5 s (`db3c9d8d`). |
| Design consistency | 5 | 4 | 4 | Unchanged. |
| **Total** | | | **85.0** | |

## 3. R8 findings: state now

| R8 finding | State | Evidence |
|---|---|---|
| **Major S3** Schedule at 1024: lessons at the bottom edge, every box a number | **Partly fixed** (first screen fixed; names not; residue Minor S3b) | Controls: week2-1024 y 281-326 (dates + switch), 342-386 (Class, Teacher, State), 420 (count + "Drag a lesson to move it"); key y 480-520; day row y 545-606; today's lessons y 725-820, wholly on the 900 px screen. But every box at 1024 is still a number in both weeks: week2-1024 Mon ①, Tue ② ③, Wed ①, Thu ② ③ (R8 listed the same six); week3-1024 the same plus Saturday. The Wednesday box has no state icon at all, so the float of C5's (b) is not what stands in the way. At 78 px the box leaves about 62 px inside (rail 3, border 1, `pl-2` 8, `pr-1` 4), and "(Mon/Wed)" needs about 64. The claimed 1024 x 768 positions are unverified (no capture). |
| Minor S4 number in the middle of a box | **Fixed** | `flex flex-col justify-start` (`TimeGridView.tsx:276`); week2-1280 Tue ② at y 728-745 in a box from 724 to 820. |
| Minor S5 tightest step clips | **Fixed** | `tightGlyph` (`gridLayout.ts:82-86`), `px-0.5 tracking-tighter` marker; week3-1024 Saturday ③ / ① / ② with ⊘ under ②, nothing cut (x 782-860, y 692-722). A two-digit number was not in any capture. |
| Minor S6 day row breaks in its bracket; "· 2 marked" | **Fixed** | `dayCountParts` inline-blocks (`lessonCount.ts:47-50`, `TimeGridView.tsx:740-749`); week2-1024 Tue "2 lessons / (1 cancelled)"; week2-1280 Mon "17:30–19:00 · / 2 marked". |
| Minor S7 ⊞ means List on the class page, Month on the Schedule | **Fixed** | `ClassCalendarEnhanced.tsx:10, 340, 352`; class-390 x 334-423, y 600-645. |
| Minor S8 a key number changes with width | **Fixed** | `classNumbers` (`gridLayout.ts:66-73`); Starters Stars is ① in week3-1024 and week3-1440; Movers Sparks is ② in week2 at 1024, 1280 and 1440. |
| Minor H5 home below 1280: no way down to Today | **Fixed in code, not seen** | `OverviewTab.tsx` `TodayCount`; the capture is blank. |
| Minor H6 "Register not taken" after the save | **Fixed for the register sheet** (residue Minor H8) | `AttendanceDrawer.tsx:360, 411, 1394, 1408`. |
| Minor H7 single payments leave balances stale | **Fixed** (C5-FIN) | `src/lib/paymentRefresh.ts`; `BatchPaymentDialog.tsx:163`, `FamilyPaymentModal.tsx:265`, `QuickPayPanel.tsx:239`, `RecordPaymentDialog.tsx:154, 182`, `RecordedPaymentManager.tsx:288, 367`. |
| Minor P3 ended row's "class fee" is today's | **Fixed by words, not seen** | "class fee now" (`StudentOverviewTab.tsx:66, 441, 477`); `ended-1280.png` shows the page top, not the table. |
| Minor P4 four narrow columns | **Fixed** | `xl:grid-cols-3` (`:273`); own-rate-1280 and class-fee-1280. |
| Minor R2 filled Approve on the newest request | **Fixed** | `EnrollmentRequestsManager.tsx:214-215`; requests-1280 y 446 (26 Nov). |
| Minor R3 tablist name vs title | **Fixed in code** | `ReceptionTab.tsx` `label="Reception TV"`; `scripts/finance-reception-navigation.test.mjs` updated. C5-ADM says it did not run that test. |
| Minor N6 current menu entry under the footer | **Not fixed** | reception-1280 y 691-736 against the footer border at y 728. |
| Minor `StatusBadge` 18-character rule | **Not fixed** | `aurelia/StatusBadge.tsx:39`. |
| Process: captures that miss their subject | **Not fixed** | See section 4, Process. |
| Carried: phone top bar repeats the record name | **Not fixed** | class-390 y 8-70; free-place-390 y 8-47. |
| Carried: `UnderlineTabs` edge cue; `RowItem` history state; reachability `sub=users`; `listUsers`; payroll on every home arrival; `hec.directory.*` kept after sign-out; `whenOf` page-local | **Not fixed** | class-390 "Lead" y 515; free-place-390 "Tuit" y 212; `grep -c sub=users` 0; the three `listUsers` sites above; `useFinanceSummary.ts:63`; `returnPath.ts:101` (no other reference); `ForensicPaymentTrail.tsx:72`. A `src/lib/date.ts` does exist (R8 said none). |

C5-ADM's claims against the evidence:
- **Not borne out:**
  - "The grid opens AT the first lesson, 8 px under the day row". In the week-2 captures it opens at about 15:47 (1024), 15:25 (1280) and 15:10 (1440), not near 17:22.
  - "the gap is 28 px so the cue does not cover a box at the top". Covered in week2-1280 and week2-1440.
  - "Fewer numbers". Six of six boxes at 1024, as in R8.
- **Unverifiable:**
  - The 1024 x 768 figures.
  - The home.
  - P3.
- **Hold:**
  - S4-S8.
  - P2 and P4.
  - R2.
  - N1's "Lesson held".

## 4. New findings, most severe first

No Blocker.

**[Major S9] The Schedule opens cut across earlier lessons, and its "↑ earlier" pill is drawn over their text** - week2-1280, week2-1440 and week2-1024 (all 900 px tall):

What the captures show:
- **1280.** Saturday's and Sunday's 15:00-16:00 "Kindy Sunbeams" boxes start under the day row. Their class name is hidden, and "Thầy Phạm Văn" is cut through its middle. "↑ 2 earlier" sits on top of "Sơn" on Saturday, "↑ 15:00" on top of "Sơn" on Sunday (x 965-1200, y 590-627).
- **1440.** "Kindy Sunbeams" is sliced in half by the day row's edge, and the pills cover "15:00" (x 1080-1360, y 572-627).
- **1024.** Both are 14 px slivers with no name or time (x 782-944, y 614-628). Saturday's sliver has "↑ 09:00" over it; Sunday's has no cue, although its only lesson is up there. In R8's capture at 1280 the same data opened about an hour later, and the pills sat on empty grid.

The causes, in code:
- **The opening.** `openingScrollTop` (`gridLayout.ts:44-59`) works out the opening without knowing how far the box can scroll. The axis ends one hour after the latest lesson (`deriveTimeWindow`, `calendarStatus.ts:284`: 20:00 for week-2). A box of about 370 px (1280 x 900) shows about 4.6 hours, so the scroll cannot go below about 15:24. The browser clamps the opening there, inside the 15:00-16:00 lessons. The "pull up" and `OPEN_GAP_CUE` rules only reason about the unclamped opening, so they never run in the school's normal case: weekday lessons at 17:30-19:30, today's first lesson within three hours of the last lesson's end. week3 opens clean only because its axis runs to 21:00. The day view clamps too (day3-1280 opens at about 16:58, "17:00" cut under the day row, y 576).
- **The cue.** The pill sits over the top of its column, so it covers any box that is partly in view whenever its day also has a lesson wholly above. In week2-1280 the pills also count the 15:00 lesson as "earlier" ("2 earlier", "↑ 15:00") although it is partly on screen. That set was read at another scroll position than the one painted, because the box's size is fitted again later in a `requestAnimationFrame` (`TimeGridView.tsx:546-551`). I cannot tell from code whether this outlives the headless capture. The clamp does not depend on it.
- **The suite.** `schedule-grid-c5adm.test.mjs` tests `openingScrollTop` in isolation (lines 44-57), so the clamp is outside every case.

Why it matters:
- This is the Schedule's first screen at 1280 and 1440, the admin's main widths.
- A lesson shows with no name, or a name cut in half, which `docs/DESIGN_SYSTEM.md` s.13 and the C4/C5 rule ("a name whole or not at all") exclude.
- A control sits on top of a lesson's time and teacher.
- At 1024 a lesson is a bare strip; on Sunday nothing says when it was.
- Weekend afternoon classes and weekday evening classes are this school's pattern, so live data will hit this every week.

Fix (`TimeGridView.tsx`, `gridLayout.ts`):
- (a) Make the opening reachable. Pad the body so `bodyHeight >= openingTop + viewHeight` (a spacer after the last hour, or `endMin` raised for this purpose). Or pass the scroll range into `openingScrollTop` and, when the target is out of reach, choose the nearest top that cuts no box. That is the end of the last box above, or the start of the box that would be cut, whichever keeps today's first lesson whole on screen.
- (b) Never draw the pill over a box. Hide it while a box of its day is under it, or put it in the day row's own band.
- (c) Read the "above" set again after every fit (call `read` from `fit`, or observe the scroll box's size).
- (d) Add suite cases with the clamp: box 370 px, axis 08:00-20:00, first lesson 17:30, a 15:00-16:00 lesson. Assert that no box crosses the top edge and that no pill overlaps a box.
- (e) Capture week-2 at 1280 x 900 and 1440 x 900 again.

**[Minor S3b] At 1024 every lesson in the week is still a number** - week2-1024 and week3-1024: all boxes are numbered, as in R8. C5's float frees the first line from the state icons, but the Wednesday box has no icon and is still a number. The widest word decides: "(Mon/Wed)" needs about 64 px, and the one-lane box gives the name about 62 (`TimeGridView.tsx:275-277`: `py-1 pl-2 pr-1` plus the 3 px rail). With live names the reach varies. A name like the AGENTS.md example "Sunflowers (Tue/Thu evening)" has a 66 px first word; "Mars", "Venus" or "SKY 1" fit. - Why: a week of numbers makes the admin read the key for every lesson. - Fix: before going to a number, try one compact step for the name alone (the short steps' padding `pl-1.5 pr-0.5`, about 5 px more, or `text-[0.6875rem]`). Capture week-2 at 1024 again.

**[Minor S10] In a two-lane box at 1024 the start time is clipped at the box's edge** - week2-1024: Thursday ② "17:3" with the last "0" cut (x 614-649, y 745). Tuesday ② and the struck-through ③ touch the border (x 446-524, y 745). The same in R8's c4adm-week-2-1024, unreported. The fit's overflow test allows a pixel and measures the padding box (`TimeGridView.tsx:173`, `el.scrollWidth > el.clientWidth + 1`), so a time that runs into the 2 px right padding and past the border is not caught. The box is `overflow-hidden`. - Why: a time misread by a digit, on a screen whose rule is "what it shows has been measured to fit". - Fix: at step 3, compare the time span's right edge with the box's content edge (`getBoundingClientRect`), with no tolerance, and step to 4 when it does not fit. Add a case for a 37 px lane.

**[Minor H8] The Schedule's drag move, Add a lesson and the pay guard leave the home's Today stale** - Only `AttendanceDrawer` invalidates `["today-agenda"]`. A drag move refreshes the calendar alone (`GlobalCalendar.tsx:551`, `void refetch()`), and so does the pay guard (`:570`). Add a lesson invalidates `calendar-sessions` only (`Schedule.tsx:147`). The home keeps its agenda for two minutes (`TodayAgenda.tsx:121`). A lesson moved off today, or added for today, therefore shows wrongly on Today until then. - Fix: give `useTodayAgenda` `refetchOnMount: "always"` (R8's other option), which covers every path at once. Or invalidate `["today-agenda"]` in those three success paths.

**[Minor P5] "Pattern" shows only a lesson length** - class-fee-1280 y 837-863 and free-place-390 y 817-845: "Pattern / 1h 30m". `describePattern` returns the lengths only (`src/lib/classSchedule.ts:318-322`), while the class page writes the real pattern ("Mon 17:30-19:00, Wed 18:00-18:30", class-390 y 335). - Why: the label promises the weekly days and times; the admin gets a duration. Pre-existing, not C5's. - Fix: label it "Lesson length". Or show the class page's own schedule line under "Pattern" (the formatter the class header uses).

**[Minor N7] At 390 the 44 px tools tab covers 12 px of the content column** - free-place-390: the tab runs x 411-455, the content column ends at x 423 (in R8 the tab was x 423-455). Its comment says the extra width is "the page's own gutter" (`ClassroomToolsLauncher.tsx:152-153`), but the phone gutter is 32 px, not 44. `clearAt` moves it off controls only (`:202-215`), so right-aligned text under it, such as an amount in a phone row, is covered. Nothing is covered in this capture. - Fix: peek to the gutter's width (32 px) at rest below `sm` and come out to 44 on hover or focus. Or treat text under it as blocked, as it already treats controls.

**[Process] Captures that do not show what they were taken for, again** -
- The home (`home-today-1024`) is blank.
- The Ended table (`ended-1280`) is not in view.
- Two profile captures have the shell shifted down by a harness `scrollIntoView`.
- No capture at 1024 x 768, the size C5-ADM's numbers were worked out for.
- Still never captured: the family page, more than one owing name, approvals, Level Defence, access cards, the Schedule at 390 (with the key above the phone's grid), the day view at 1024, any dark mode, 768 and 200 %, the "Go to Sync lessons" hidden state. day3-1280 shows both "Go to Sync lessons" (y 210-254) and the tool's own button (y 868-900); the hide rule is an `IntersectionObserver` (`Schedule.tsx:38-52`), so this may be capture timing. I do not count it.
- To capture below the fold without the shift, take a `fullPage` capture and crop it, or scroll with `window.scrollTo` and capture with `captureBeyondViewport: false`.

**[Code quality, small]**
- `schedule-grid-c5adm.test.mjs:82-86` asserts exact class strings and source text (`/"absolute flex flex-col items-stretch justify-start overflow-hidden/`). It fails on a harmless reorder and proves nothing about layout.
- The behaviour that broke (the clamp) has no case.
- Keep the pure cases. Replace the class-string checks with a DOM test or drop them.

## 5. Genuinely good: keep

- The 1024 header work: dates and the view switch on one row, the four state chips folded into one "State" list with each state's dot, "No register waiting" only from 1280, the drag hint shortened. It took today's lessons from the window's bottom edge to y 725 without hiding anything that matters.
- One number per class for the whole period, in first-lesson order, with the key listing only what is shown as a number.
- The tightest step drawing one glyph by urgency (cancelled, wrong length, state), the rest in the accessible name.
- The day count in two whole parts, and the dot that ends the part before "2 marked".
- The home's count that becomes a way down to Today only where Today is below, with focus moved and no history entry.
- One helper for "after any payment" (`paymentRefresh.ts`), called from every single-payment path.
- The rate worded per enrolment ("own rate", "Free place", "class fee", "class fee now"), nothing priced in the browser.
- Requests in waiting order, said in the count line.

## 6. Could not judge

- Motion: reduced motion was forced in every capture; all motion is judged from code.
- The admin home in any form (blank capture), H5's scroll and focus, dark mode, 768 and 200 %, screen-reader output.
- The Schedule at 1024 x 768, the Schedule and key at 390, the day view at 1024 (C5-ADM says its label still wraps to two rows there).
- P3 on screen. The family page, approvals, Level Defence, access cards.
- Whether the cue's stale count in week2-1280 / -1440 also happens outside headless capture (S9's cue part); the clamp itself is certain from code and numbers.
- The voice points pill added to the top bar after the candidate (`Layout.tsx`, `VoiceStatusPill`, another session's work): not captured; on a phone it joins a top bar that already wraps a long name to three lines.

## 7. What would raise each score to its bar

- **Home (95):** a capture that shows Today at 1024 (after the "3 lessons today" press) and at 1440. H8 (`refetchOnMount: "always"`). An h1 that names the page's job. A payroll-free "Collected". Dark mode captured. Visual and Functional need 5, which needs those captures.
- **Directories and profiles (90):** P5. `RowItem` state. A one-user lookup instead of `listUsers` (Performance is the one category under 4). Captures of the family page at 390 and 1280 and of the Ended table.
- **Class and Schedule (90):** S9 first; it is what holds Visual at 3. Then S3b and S10, the tab-strip edge cue, and captures at 1024 x 768, 1280 x 900 (week-2 again) and 390.
- **Reception and tools (90):** the reachability `sub=users` case, a shared date helper for `whenOf`, one count grammar in the Reception strip, and captures of approvals, Level Defence, access cards and Reception at 390.
- **Navigation (90):** N6 (re-measure on a `ResizeObserver`, or scroll the entry to the middle), N7, a phone top bar that does not repeat the h1, the tab-strip edge cue, and the Install control in dark mode.
