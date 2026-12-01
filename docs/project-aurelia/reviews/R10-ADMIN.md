# R10-ADMIN: independent review of the administrator portal after corrective round C6

Reviewer: independent (built nothing here, wrote none of R1-R9).
Code: worktree `aurelia-cont` at HEAD `208b345d`; candidate `ecd01f44` (deployed at 3fd63c03.happy-class-mate.pages.dev, not opened: the captures and the code are the evidence). C6 read as `git log --first-parent 194632c6..ecd01f44`: the admin merge `fc5663c5` (`aurelia/c6-adm`, 20 files; TimeGridView +294, gridLayout +185, new `classSlotsLine.ts`, `linkedAccountEmail.ts`, suite `schedule-grid-c6adm.test.mjs`), the lead's `6a6a5ab0` (phone top bar `phoneTitle`) and `e6aa6000` (staff `<main>` `overflow-x-clip`, sidebar reveal for R9 N6, public pages on sign-out). Builder's note `status/C6-ADM.md` checked against code and captures, not trusted.
Screenshots: `aurelia-cont-shots/r10/admin/*.png` (12 files, taken 02:11-02:46 on 2 Dec, after the candidate; made-up data, reduced motion forced, 900 px tall; the 390 captures are a 390 px phone in a 520 x 864 frame), compared with `r9/admin` and `r8/admin`. Small text read from crops enlarged with ffmpeg in my scratchpad. Nothing was built, type-checked, served, tested or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

Capture problems that limit this review (details in section 4, Process):
- `home-today-1024.png` shows the top of the home, not Today. Better than R9's blank image, but Today and H5's scroll are again unseen.
- `student-ended-1280.png` shows the profile's top, not the Ended table (third round running).
- `student-weekly-1280.png` has the whole shell pushed 521 px down under a blank band, as R9's two profile captures did. The lower part is readable.
- No 1024 x 768, 1280 x 800 or Schedule-at-390 capture, although C6-ADM's own table asks for the first two.
- The Ended table at 390 is in view only by luck, at the bottom of `student-weekly-390.png`. That is where the one Major of this review was found.

## 1. Verdict

- Admin home: **87/100 - NEEDS REFINEMENT** (R9 87; bar 95)
- Directories and profiles (student, teacher, family): **83/100 - NEEDS REFINEMENT** (R9 87; bar 90)
- Class workspace, Schedule and session dialogs: **82/100 - NEEDS REFINEMENT** (R9 78; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **88/100 - NEEDS REFINEMENT** (R9 85; bar 90)
- Admin navigation: **88/100 - NEEDS REFINEMENT** (R9 85; bar 90)

C6 fixed R9's Major. The Schedule now opens clean in all five week captures (1024, 1280 and 1440 for week 2; 1024 and 1440 for week 3):
- no box is cut under the day row;
- no "↑ earlier" pill sits on a box;
- today's 17:30 lessons are whole.

The fix is a pure, well-tested rule (`openingPlan`) that knows how far the box can scroll. Two R9 Minors are fixed too:
- At 1024 a one-lane box shows its class name.
- A time that does not fit is no longer clipped to "17:3".

The profile's "Pattern" now gives the real weekly lessons. The record pages' tab strips carry an edge shade at 390. The home is refreshed after a drag, Add a lesson, a sync and a teacher transfer.

**One new Major, on the profiles: on a phone the Ended list draws a child's dates over the session rate.** "15 Aug 2026" is printed over "280.000 ₫" and neither can be read (student-weekly-390). It predates C6. It is the first time a capture showed that table on a phone, and it breaks the house rule that a money figure is never obscured. It drops the profiles from 87 to 83.

The Schedule rises 4 points, but it is still 8 under its bar:
- small blemishes: a half-hidden hour label in the day view; two empty evening hours drawn at 1024 x 900; teacher names leaving one syllable alone;
- the cue's invisible 44 px press area over the top of a lesson;
- sizes never captured.

The lead's switch of the staff `<main>` to `overflow-x-clip` has a side effect nobody accounted for. Sticky elements now pin to the window's top, behind the 61 px top bar:
- 49 table heads;
- the List view's date headings.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | First home capture since R8 (home-today-1024): greeting, the one sentence, "Start here" with the record, amount, who owes and one filled action (y 351-535), then "Needs a decision / MONEY 12" rows (y 585-900). Blemish: the opening sentence's lines are 35 px apart after the line holding "3 lessons today" and 26 px elsewhere (y 254 / 289; Minor H9). Today, 1440 and dark mode never captured. |
| Information hierarchy | 15 | 5 | 15 | Unchanged and seen: the one decision to start with comes before everything (y 351-535). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged: H5's scroll smooth only at motion "full" without the OS request (`OverviewTab.tsx:87-90`); money never animated. |
| Functional completeness | 15 | 4 | 12 | H8 fixed for the Schedule's drag and pay check (`GlobalCalendar.tsx:171`, `:555`, `:577`), Add a lesson and the month's sync (`Schedule.tsx:139, 155`) and a teacher transfer (`TeacherScheduleTransfer.tsx:172`). Residue: the class page's Add a lesson still refetches only its own calendar (`ClassCalendarEnhanced.tsx:603-606`; Minor H8b). |
| Navigation (home links) | 10 | 5 | 10 | "3 lessons today" is an underlined brass control at 1024 (home-today-1024 y 245-265), plain text from 1280 (`OverviewTab.tsx:103, 109`). Its press still not seen. |
| Responsive | 8 | 5 | 8 | 1024 seen: nothing overflows; the action sits to the right of its record (x 788-960). |
| Accessibility | 7 | 4 | 5.6 | The count is a real button with the shared focus ring. The h1 is still "Good morning", not the page's job. |
| Performance (code) | 5 | 4 | 4 | `calculate-payroll` still runs on every arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | Carried: the lead's emphasis is brass, "Needs a decision" on the profiles is warn. |
| **Total** | | | **86.6 = 87** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | P5 seen: "Weekly lessons / Tue 17:30-19:00, / Thu 17:30-19:00", wrapping between slots, never inside one (student-weekly-1280 x 711-890, y 837-890; `StudentOverviewTab.tsx:319-326`). The profile header at 1280 is clean (student-ended-1280 y 150-500). The family page is still not captured. |
| Information hierarchy | 15 | 5 | 15 | This child's terms first (Session rate, Enrolled since), then the class's (student-ended-1280 y 755-900). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. The edge shade is backgrounds only, nothing animates (`profileKit.tsx` `TAB_STRIP_EDGE_CUE`). |
| Functional completeness | 15 | 4 | 12 | New Major P6: on a phone the Ended row's dates are printed over its session rate, so the money cannot be read (student-weekly-390 x 114-330, y 683-698). P3's "class fee now" is seen under the amount (y 711). A row title in the family's phone list now carries the way back (`FamilyDetail.tsx:578-586`); not seen. |
| Navigation and discoverability | 10 | 5 | 10 | R9's one gap (family phone rows going "Back to students") is closed in code. |
| Responsive | 8 | 3 | 4.8 | P6 is a phone layout failure in the primitive's two-column field grid. On the other side, the tab strips now shade the end that has more ("Tuit", "Lead": student-tabs-390 x 410-423, y 812-845; class-tabs-390 x 410-423, y 497-537). The header and facts at 390 are clean (student-tabs-390). |
| Accessibility | 7 | 4 | 5.6 | Unchanged. The family phone row's link keeps RowItem's focus ring round the row (copied classes). |
| Performance | 5 | 4 | 4 | `listUsers` is now held for a minute and shared by the three profiles (`linkedAccountEmail.ts:21-58`). It is still the whole account list for one e-mail ("needs backend"). |
| Design consistency | 5 | 4 | 4 | `ROW_LINK_STRETCH` in `FamilyDetail.tsx` is RowItem's own stretch class string copied (`DataTable.tsx:228-229`). The edge shade is on three strips only. Times are written "17:30-19:00" here and "17:30–19:00" on the Schedule. |
| **Total** | | | **83.4 = 83** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | S9 fixed and seen. week2-1280: the weekend's 15:00-16:00 boxes whole (y 620-683), "↑ 09:00" on empty grid above them (y 595-615), today's 17:30-19:00 whole (y 779-875). week2-1440 the same (boxes y 604-666, pill y 580-598). week2-1024 and both week-3 captures are clean. What is left is small: the day view's first hour label half under the day row (Minor S11); two empty evening hours drawn at 1024 x 900 (Minor S12); "Thầy Phạm Văn / Sơn" leaves one syllable alone (Minor S14). |
| Information hierarchy | 15 | 4 | 12 | At 1024 one-lane boxes show the name ("Movers Sparks (Tue/Thu) / Cô Trần Thu Hà", week2-1024 x 445-523 and 614-691, y 625-719). Two-lane boxes are a number and a glyph, with no time at all (Mon, Wed). At 1280 x 900 today's lessons sit on the window's bottom edge, under 2.5 hours of empty weekday grid opened for the weekend's sake (week2-1280 y 591-779). |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing animates. The opening is an instant jump. It follows the box's later fits until a wheel, touch, press, key or focus inside the grid (`TimeGridView.tsx:740-753`), then stays put. The cue's press uses the same rule. |
| Functional completeness | 15 | 4 | 12 | S9, S3b and S10 work, and the opening is unit-tested across every view height (`schedule-grid-c6adm.test.mjs:132-144`). Still open: the cue's 44 px press area lies over the top 14-16 px of the lesson under it (Minor S13); the List view's sticky date headings pin behind the top bar (Minor N8). |
| Navigation and discoverability | 10 | 5 | 10 | The cue's press, the key, "Go to Sync lessons". |
| Responsive | 8 | 4 | 6.4 | 1024 x 900 is clean in both weeks. Not captured: 1024 x 768, 1280 x 800, the Schedule at 390. The class page's tab strip now has its edge shade (class-tabs-390). |
| Accessibility | 7 | 4 | 5.6 | A box's number and state stay in its accessible name, and the cue says which lesson it brings. The cue's press area covers part of a box: pointer users only. |
| Performance | 5 | 4 | 4 | A box measures only when its signature, step or width changes (`measuredFor`, `TimeGridView.tsx:211-216`), R9's item. Each box adds its own `document.fonts` listener (`:253`): one at grid level would do. |
| Design consistency | 5 | 4 | 4 | The class header's slot line and the profile now share one formatter (`classSlotsLine.ts`). But that line writes "17:30-19:00" with a hyphen, while the boxes write "17:30–19:00" with an en dash (week2-1440 y 808; day-1280 y 664). |
| **Total** | | | **82.0** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nothing captured this round. R9's evidence stands (one filled Approve on the oldest request). |
| Information hierarchy | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | R9's gap closed: `navigation-reachability.test.mjs:184-195` checks Reception's "Open access cards" (`/admin?tab=data&sub=users`) opens a route the admin may open and that Data reads `sub=users`. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | Reception and requests at 390 still not captured. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Carried: two count grammars in Reception's strip, and `whenOf` page-local (`ForensicPaymentTrail.tsx:72`). |
| **Total** | | | **88.0** | |

### 2.5 Admin navigation

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | N6 fixed in code by the lead (`Layout.tsx:106-136`), not seen: no Reception capture. In every desktop capture the last visible entry, "Voices", is cut through by the footer's border, with no cue that the menu scrolls (week2-1280 x 20-95, y 718-735; Minor N10). |
| Information hierarchy | 15 | 5 | 15 | The phone top bar should now name the level above a record ("Students", "Classes"; `Layout.tsx:165-174`, used at `:577`). It works only for ids of 16 or more characters with a digit (production UUIDs). The preview's ids are shorter, so all three 390 captures still repeat the name (Minor N9). Credited on the code. |
| Animation and interaction (code) | 15 | 4 | 12 | The sidebar reveal is an instant scroll of the menu only. It follows the menu's size for 1.5 s and stops at the first wheel, touch, press or key (`Layout.tsx:124-135`), with cleanup. |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | The current entry is brought to the middle of the menu, not its edge. |
| Responsive | 8 | 4 | 6.4 | N7 not fixed: at 390 the 44 px tools tab still covers the content column's last 12 px (student-tabs-390 x 411-455 against a column ending at x 423, y 700-756). Nothing is covered in these captures. |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, named crumbs, labelled menu button. |
| Performance | 5 | 4 | 4 | The ResizeObserver lives 1.5 s per page change. |
| Design consistency | 5 | 4 | 4 | The edge shade is passed by hand to three strips: Reception TV, Data and Finance strips have none (`profileKit.tsx`; `UnderlineTabs` unchanged). |
| **Total** | | | **88.0** | |

## 3. R9 findings: state now

| R9 finding | State | Evidence |
|---|---|---|
| **Major S9** the Schedule opens cut across earlier lessons, pill on their text | **Fixed** | `openingPlan` (`gridLayout.ts:100-159`) takes the box's height. It picks the lowest reachable top that cuts no box and keeps the cue's band free. Only when none exists does it run the axis on by whole hours. `boxUnderCue` hides a pill over a box (`TimeGridView.tsx:885`). The "above" set is read again after every fit (`reopenGrid`). Seen: week2-1280 opens at about 14:34 (grid top y 591, 15:00 at y 619), the 15:00 boxes whole, the pill on empty grid; week2-1440 the same; week2-1024 opens at 17:22 with today's lessons whole (y 623-719) and "↑ 2 earlier" / "↑ 15:00" on empty grid (y 620-638); week3-1024 and week3-1440 clean. The suite has R9's clamp case (d) and a sweep of view heights 60-800 for three openings (`schedule-grid-c6adm.test.mjs:66-144`). Residue: S11, S12, S13 below. |
| Minor S3b every box at 1024 a number | **Fixed** | The `compact` step plus a Range-based width (`TimeGridView.tsx:70-81`, `BOX_PADDING`). week2-1024 and week3-1024: Tue and Thu one-lane boxes show "Movers Sparks (Tue/Thu)" and the teacher. Two-lane boxes stay numbers, as they must. |
| Minor S10 start time clipped in a two-lane box ("17:3") | **Fixed** | `rowFits` against the content edge, no tolerance (`gridLayout.ts:186-188`, `TimeGridView.tsx:224-230`). week2-1024: Mon "① ✓", "② ⚠", Wed "①", "② ⊘" (x 360-605, y 625-640). No time is drawn where it does not fit. |
| Minor H8 drag move, Add a lesson, pay guard leave Today stale | **Mostly fixed** (residue Minor H8b) | `GlobalCalendar.tsx:167-172, 555, 577`; `Schedule.tsx:139, 155`; `TeacherScheduleTransfer.tsx:172`. The drag and pay paths were in fact already covered: `GuardDialog` runs `useGuardedChange`, which invalidates every key matching `agenda` (`useGuardedChange.ts:81, 274`; `sessionGuard.ts:964`). The new calls there are harmless duplicates. Not covered: the class page's Add a lesson (`ClassCalendarEnhanced.tsx:603-606`). |
| Minor P5 "Pattern" shows only a length | **Fixed** | `classSlotsLine.ts` shared with the class header; "Lesson length" when there are no slots. student-weekly-1280 y 837-890; student-weekly-390 y 414-442 on one line. |
| Minor N7 tools tab covers 12 px of the column at 390 | **Not fixed** (not C6-ADM's file) | student-tabs-390, student-weekly-390, class-tabs-390: tab x 411-455, column to x 423. |
| Process: captures that miss their subject | **Not fixed** | Section 4, Process. |
| Code quality: suite asserts class strings and source text | **Partly fixed** | The C5 class strings became class-set checks. The new suite adds more source-text regexes (`schedule-grid-c6adm.test.mjs:215, 228, 273, 286, 288`, for example `/<RowItem[\s\S]{0,500}title=\{\s*<Link to=.../`). |
| Minor P3 ended row's "class fee" (fixed by words, not seen) | **Seen, at 390** | "class fee now" under the amount (student-weekly-390 y 711). The amount itself is overprinted (Major P6). The 1280 table is still not captured. |
| Minor H5 home below 1280 (fixed in code, not seen) | **Still not seen** | home-today-1024 shows the home's top, not Today. |
| Minor N6 current menu entry under the footer | **Fixed in code (lead), not seen** | `Layout.tsx:106-136`: re-measured for 1.5 s on the menu's and its first group's size, brought to the middle. No Reception capture. |
| Carried: phone top bar repeats the record's name | **Fixed in code (lead), not seen** | `Layout.tsx:165-174, 577`. The preview's ids (`stu-nguyen`, `cls-c1-long`) fail its id test, so student-tabs-390 (y 8-47) and class-tabs-390 (y 8-70, three lines) still repeat the name. Minor N9. |
| Carried: `UnderlineTabs` edge cue | **Fixed for the student, teacher and class strips** | student-tabs-390, class-tabs-390 (shade x 410-423). Not in the primitive. |
| Carried: family phone rows go "Back to students" | **Fixed in code, not seen** | `FamilyDetail.tsx:578-586`. The stretch classes are copied from `RowItem`. |
| Carried: reachability `sub=users` | **Fixed** | `navigation-reachability.test.mjs:184-195`. |
| Carried: `listUsers` to find one e-mail | **Partly fixed** | Cached 60 s, shared (`linkedAccountEmail.ts`). Still the full list. |
| Carried: payroll on every home arrival; `hec.directory.*` after sign-out; `whenOf` page-local; `StatusBadge` 18-character rule | **Not fixed** | `useFinanceSummary.ts:63`; `returnPath.ts:101` (`useAuth.tsx` clears nothing on sign-out); `ForensicPaymentTrail.tsx:72`; `StatusBadge.tsx:39`. |

C6-ADM's claims against the evidence:
- **Borne out:**
  - 1280 x 900 and 1440 x 900 open at 14:34 with the weekend's boxes whole.
  - 1024 x 900 opens at 17:23 with the axis run on to 22:00 (week2-1024: the 21:00 label at y 847 and the box goes on).
  - S3b (names in one-lane boxes at 1024).
  - S10.
  - P5.
  - The tab strips' shade.
  - The reachability case.
- **Not borne out:** "The harness scrolls the WINDOW ... Capture a scrolled screen with captureBeyondViewport: false". student-weekly-1280 again has the shell shifted 521 px. home-today-1024 and student-ended-1280 show the page top instead of Today and the Ended table.
- **Unverifiable:**
  - 1024 x 768 (17:12) and 1280 x 800 (16:58).
  - The day view at 1024 x 768.
  - H8 at run time.
  - The family phone rows.
  - The Ended table at 1280.
- **Overstated:** "a 1024 week shows class names". Only one-lane boxes do. A two-lane box at 1024 is a number and a glyph, with no time.

## 4. New findings, most severe first

No Blocker.

**[Major P6] On a phone the Ended list prints a child's dates over the session rate**

Evidence:
- student-weekly-390, the "Summer Camp 2026" card (x 98-422, y 588-733). "Dates: 15 Jun 2026 to 15 Aug 2026" runs out of its column, x 114 to about 300. It is drawn over "Session rate: 280.000 ₫", which starts at x 268 (y 683-698). The crop reads "15 Aug 20~~28~~0.000 ₫". "class fee now" under it is clear.
- Cause: the Dates field is passed as `numeric: true` (`StudentOverviewTab.tsx:488-491`). RowItem makes a numeric value `whitespace-nowrap tabular-nums` inside `grid grid-cols-2` cells that are `min-w-0` and do not clip (`DataTable.tsx:262-275`).
- At 390 a cell is about 155 px and the range about 180 px, so it spills into the next cell. Any ended or dated enrolment does this.
- The student's own Enrolments tab avoids it by splitting the range into "From" and "To" (`StudentEnrollmentsTab.tsx:213-214`).
- Pre-existing, not C6's. It is the first time this table was captured on a phone.

Why it matters:
- The admin cannot read what a child paid per lesson in a past class on a phone.
- A money figure overprinted is a truth failure under the house rules ("a money figure ... truncated, recoloured or reformatted"; names and amounts never cut).
- RowItem's `numeric` promises "never wrapped" without guarding against overflow, so the same can happen in other rows with a long figure. `DataTab.tsx:696` passes `toLocaleString()` as a numeric "When".

Fix:
- (a) In `StudentOverviewTab.tsx`, give the phone row "From" and "To" fields, as the Enrolments tab does, or drop `numeric` from Dates so it wraps at its spaces.
- (b) In `DataTable.tsx` RowItem, make `numeric` mean `tabular-nums` and allow a wrap between words. `Money` already keeps an amount whole. That way no field can spill into its neighbour. Or let a numeric field that does not fit take the whole row (`col-span-2`).
- (c) Capture `c6adm-student-ended` at 390 and at 1280 with the table in view.

**[Minor N8] Sticky table heads and the List view's date headings now pin behind the top bar**

Evidence (code; no capture shows a long table or the List view):
- `Layout.tsx:675` makes the staff `<main>` `overflow-x-clip`, so sticky elements inside pages now pin to the window.
- `Thead` is `sticky top-0 z-10` by default (`DataTable.tsx:64`). There are 49 `<Thead>` uses; only `TuitionStudentTable.tsx:125-127` opts out, with the comment "the header slid under it".
- The List view's date heading is `sticky top-0 z-10` (`AgendaView.tsx:231`).
- The desktop top bar is `sticky top-0 z-40` and about 61 px tall (`AdminTopBar.tsx:124`; every desktop capture, y 0-60). The phone header is `sticky top-0 z-50`, 61-80 px (`Layout.tsx:549`).
- So a pinned head sits under the bar. On the Students, Families, Teachers, Payroll and requests tables it is hidden. The Agenda heading is 64 px tall (`h-12` + `py-2`), so its bottom 3 px show under the bar as a surface-coloured strip over the scrolling rows.
- Split's aside is fine (`lg:top-24`, below the bar), and no admin page uses `stickyAside`.
- The Schedule's own day row is sticky inside the grid's scroll box (`TimeGridView.tsx:862`) and unaffected.

Why it matters:
- `DESIGN_SYSTEM.md` (DataTable) and `DESIGN_CONTRACT.md:82` promise a sticky head. The head is meant to stay readable over long admin tables; now it disappears exactly as if it were not sticky.
- On the List view it leaves a sliver under the bar.
- The lead's change was right for the bars it named; this side effect was not checked.

Fix:
- Expose the shell bar's height as a CSS variable (Layout sets `--hec-shell-top` from the bar it renders: about 61 px on desktop, the measured phone header below `md`).
- Set `top-[var(--hec-shell-top)]` on `Thead` and on the Agenda heading.
- Add a test that renders a table under the shell and checks the head's pinned top is the bar's bottom.

**[Minor S11] The day view opens with its first hour label half under the day row**

Evidence: day-1280: "16:00" is cut through by the day row's bottom edge (x 300-350, y 532-545; crop). The day's axis fits the box, so the plan is `top: 0` (`gridLayout.ts:150-156`), and the 16:00 line is the body's top edge. Hour labels are centred on their lines, so the first one is half under the sticky day row whenever an opening lands on an hour line. R9's day view had "17:00" cut for the clamp. This is the remaining case.

Why it matters: it is the first thing under the day row, a cut label on a screen whose rule is "what it shows is whole".

Fix: give the time body a top padding of half a label (about 8 px; `startMin` drawn 8 px lower), or draw the first line's label below its line. Then check day-1280 and week views opening exactly on an hour.

**[Minor S12] At 1024 x 900 the week opens with two invented empty evening hours, and the weekend's lessons that would fit sit hidden**

Evidence: week2-1024: the axis runs to 22:00 for a week whose last lesson ends at 19:00. The lower 40% of the grid is empty hours (y 720-880, labels 20:00 and 21:00). Saturday's and Sunday's 15:00-16:00 lessons are above, behind cues.

Cause, in code:
- A 14:52 opening would show the 15:00 boxes and today's 17:30-19:00 lessons whole (the view is 270 px, about 4.2 h).
- It is refused only because Saturday's 09:00 cue band (28 px) would then lie over the 15:00 box (`cueOverBox` in `clean`, `gridLayout.ts:127-132`).
- So the plan extends the axis instead (`:153-158`). The suite asserts this as intended (`schedule-grid-c6adm.test.mjs:127-129`).

Why it matters:
- The first screen spends 160 px on hours with nothing in them and on no real day.
- The lessons that fit are hidden.
- 1024 is a common laptop and tablet width.

Fix: move the "↑ earlier" cue into the day row's own band (a small line under the count) instead of over the grid. R9 (b) offered this. The band then never competes with a box, the opening at 14:52 is clean, and no axis run-on is needed. It also removes S13. If the cue stays where it is, prefer the reachable opening that cuts no box, with that day's cue hidden (the day count still says "2 lessons"), over adding empty hours.

**[Minor S13] The cue's invisible 44 px press area lies over the top of the lesson below it**

Evidence:
- The cue button is `absolute top-full z-10 min-h-hec-target` inside the day row, which is `sticky z-40` (`TimeGridView.tsx:930-940`, `:862`). Its press area reaches 44 px into the column and paints above the grid's boxes.
- At the opening the pill keeps a 28 px band free, so a box can start 28 px under the day row.
- week2-1280 Saturday: pill y 595-615, press area to about y 634, "Kindy Sunbeams" box from y 620, name line y 625-640.
- week2-1440: press area to about y 619, box from y 604.

Why it matters:
- A press on the middle of the lesson's name scrolls the grid to 09:00 instead of opening the lesson, and hovering there shows no lesson hover.
- It is invisible, so the admin cannot tell why.

Fix: S12's move of the cue into the day row removes it. Otherwise:
- keep the 44 px target in width (`min-w-hec-target`) and height only while no box of its day starts within 44 px, else end the press area at the band;
- add a DOM case asserting the cue's rect and every box's rect do not intersect at the opening.

**[Minor S14] A teacher's name in a lesson box leaves one syllable alone on its last line**

Evidence: week2-1280: "Thầy Phạm Văn / Sơn" in both weekend boxes (x 970-1200, y 640-672). The teacher line has no `text-balance` (`TimeGridView.tsx:442`), and nor does the class name.

Why it matters: `docs/DESIGN_SYSTEM.md:384-394`, the house recipe for a name, uses `text-balance` precisely to avoid "one syllable alone on the last line".

Fix: add `text-balance` to the class-name and teacher lines of the box. The fitting measures after it, so nothing else changes.

**[Minor H9] The home's opening sentence has uneven line spacing below 1280**

Evidence: home-today-1024: the line holding "3 lessons today" is followed by a 35 px step (y 254 to 289), where the page's body text steps 26 px (y 450 / 476).
- `OverviewTab.tsx:103`: the button is `inline` with `py-2.5`.
- A `<button>` is laid out as an inline-block, so its padding grows the line box.

Why it matters: it is the first sentence of the admin's home, and the bar for this page is 95.

Fix: `py-2.5 -my-2.5` keeps the 44 px press area and cancels its effect on the line, or make the press area an `after:` pseudo-element (`relative after:absolute after:-inset-y-3`).

**[Minor H8b] A lesson added from the class page does not reach the home's Today**

Evidence: `ClassCalendarEnhanced.tsx:603-606` (`refetch()` only). Today keeps its read for two minutes (`TodayAgenda.tsx:121`).

Why it matters: a lesson added for today from the class page is missing from Today for up to two minutes.

Fix: invalidate `["today-agenda"]` there. Or, once for every path, give `useTodayAgenda` `refetchOnMount: "always"`.

**[Minor N9] The phone top bar's fix depends on the shape of an id, so it cannot be seen in the preview**

Evidence:
- `Layout.tsx:171-174` treats a page as a record only when the last part of the address matches `/^(?=.*\d)[A-Za-z0-9_-]{16,}$/` and the crumbs count equals the address's parts.
- Production UUIDs pass. The preview's `stu-nguyen` and `cls-c1-long` do not (`adminWorld.ts:11`, `c1classes.ts:30`).
- So all three 390 captures still show the name twice: two lines over the profile (student-tabs-390 y 8-47) and three over the class page (class-tabs-390 y 8-70).

Why it matters:
- A shell rule keyed on how an id looks is fragile. A short slug, or a route with a tab crumb, silently gets the old behaviour.
- The fix is unverifiable by the project's own captures.

Fix: let the route table say what a record is (breadcrumbs.ts already knows which crumb stands for the record: mark it there, for example `record: true`, and use that). Capture at 390 again.

**[Minor N10] The menu's scroll edge cuts the last entry in half with no cue**

Evidence: every desktop capture (for example week2-1280 x 20-95, y 718-735, crop): "Voices" and its icon are sliced by the footer's top border. The menu scrolls (`Layout.tsx:380`, `overflow-y-auto`), but nothing says so.

Why it matters: C6 added an edge shade to the tab strips for the same reason. In the menu the cut is on every page at 900 px tall.

Fix: the same treatment vertically. Use a page-coloured fade at the menu's bottom when more entries are below (backgrounds only, like `TAB_STRIP_EDGE_CUE`), or pad the menu's end so the last visible row is whole when at rest.

**[Minor C-consistency] One strip done three ways, one stretch copied, two dash forms** -
- **The edge shade.** It sits in `admin/profile/profileKit.tsx` and is passed to three strips. Reception TV, Data, Finance and the other `UnderlineTabs` strips have none. In dark mode its shade is `hsl(var(--hec-ink)/0.2)`, which is a light haze on a dark strip: a glow by construction. Not captured.
- **The stretched link.** `FamilyDetail.tsx` copies RowItem's stretch classes as `ROW_LINK_STRETCH` (`DataTable.tsx:228-229`).
- **Time ranges.** They are written "17:30-19:00" (`classSlotsLine.ts:35`; profile, class header) and "17:30–19:00" (the Schedule's boxes).
- Why it matters: drift between copies, and the same thing done two ways across one portal.
- Fix:
  - move the shade into `UnderlineTabs`, with a dark-mode shade of `--hec-paper`-relative darkness;
  - give `RowItem` a `state` prop for `to`;
  - pick the en dash for every time range.

**[Process] Captures that do not show what they were taken for, again**
- `home-today-1024` shows the home's top. `todaySection` waits for the decisions to settle and then scrolls the window (`c6adm.ts:34-58, 75-80`), but the capture was taken before or without it.
- `student-ended-1280` shows the profile's top: the third round in which the Ended table at 1280 is missing.
- `student-weekly-1280` has the shell shifted 521 px. That is the capture tool's `captureBeyondViewport` with a scrolled window, as in R9. C6-ADM's own note says to capture with it off.
- Missing: 1024 x 768 and 1280 x 800 (C6-ADM's numbers are for them), the Schedule at 390, the day view at 1024, dark mode, the family page, Reception, approvals, Level Defence, access cards.
- The day view again shows "Go to Sync lessons" and the tool's own button on one screen (day-1280 y 210-254 and y 831-875). The hide rule is an `IntersectionObserver` (`Schedule.tsx:37-52, 112`). Seen twice now; probably capture timing, not counted.
- Fix:
  - have the harness wait for the scroll it asks for (a `data-preview-scrolled` flag the capture waits on) and capture with `captureBeyondViewport: false`;
  - give the preview a phone Schedule screen and a dark variant.

**[Code quality, small]**
- `weekly.split(", ")` takes apart a string `describeSlots` has just joined (`StudentOverviewTab.tsx:321`). Return the parts.
- Each `EventBlock` registers its own `document.fonts` `loadingdone` listener (`TimeGridView.tsx:253`). One grid-level listener bumping a shared tick would do.
- `GlobalCalendar.tsx:555, 577` add a `today-agenda` invalidation the guarded change already makes (`useGuardedChange.ts:81, 274`). Harmless; the comment claims more than it adds.
- The c6adm suite's source-text regexes (section 3) break on a harmless reorder and prove nothing about layout. Keep the pure `openingPlan` cases, which are good.

## 5. Genuinely good: keep

- `openingPlan`. It reasons about what the box can actually show, prefers a higher reachable opening that shows earlier lessons whole over a clamped one, and its suite sweeps every view height from 60 to 800 px for three openings. This is the right shape for a layout rule: pure, explained, tested against the case that broke.
- The opening follows the box's later fits only until the person touches the grid, then never moves it again in that period.
- The name's last try before the key (`compact`), measured on the text's own rectangles, and `rowFits` with no tolerance. At 1024 a one-lane box now says what it is.
- One slot formatter for the class header and the profile, sorted Monday first and by time, with "Lesson length" when a class has no weekly slots.
- The tab strips' edge shade as backgrounds only: nothing measures, nothing animates, a strip that fits shows nothing.
- The menu reveal that stops at the person's first touch.
- `linkedAccountEmail`: no retry, a re-read on a miss only for an older list, and keyed under Sign-in accounts so every change there marks it stale.

## 6. Could not judge

- Motion: reduced motion was forced in every capture; all motion is judged from code.
- The admin home's Today, H5's press, and the home at 1440 and in dark mode.
- The Schedule at 1024 x 768, 1280 x 800 and 390, and the day view at 1024. Whether the opening re-runs as claimed when the key arrives late, outside headless capture.
- The Ended table at 1280. The family page. Reception, approvals, Level Defence and access cards (nothing captured this round).
- N6 and the phone top bar on real ids. The edge shade in dark mode (from code it is a light haze).
- Whether the "Go to Sync lessons" shortcut hides in a real browser in the day view.
- Screen-reader output, 768 and 200 %.

## 7. What would raise each score to its bar

- **Home (95):**
  - H9 (the opening sentence's leading) and H8b, or `refetchOnMount: "always"`.
  - A capture of Today at 1024 after the press, and the home at 1440 and in dark mode.
  - An h1 that names the page's job.
  - A payroll-free "Collected".
  - Visual and Functional need 5, which needs those captures.
- **Directories and profiles (90):**
  - P6 first: it holds Responsive at 3 and Functional at 4.
  - Then a RowItem `state` prop instead of the copied stretch.
  - A one-account lookup for the e-mail.
  - Captures of the Ended table at 1280 and the family page at 390 and 1280.
- **Class and Schedule (90):**
  - S12 and S13 together, by moving the cue into the day row.
  - S11, S14 and N8's List-view heading.
  - One dash form.
  - Captures at 1024 x 768, 1280 x 800 and 390, and the day view at 1024.
  - Information hierarchy needs today's lessons off the window's bottom edge at 1280 x 900.
- **Reception and tools (90):**
  - Captures of approvals, Level Defence, access cards and Reception at 390.
  - One count grammar in Reception's strip.
  - A shared date helper for `whenOf`.
  - N8 for the requests table's head.
- **Navigation (90):**
  - N8 (heads pinned under the bar).
  - N9 (mark the record crumb instead of testing the id's shape, then capture at 390).
  - N10 (the menu's edge).
  - N7.
  - The edge shade in `UnderlineTabs`.
  - A Reception capture showing N6 holds.
