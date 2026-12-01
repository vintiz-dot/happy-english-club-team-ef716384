# R11-ADMIN: independent review of the administrator portal after corrective round C7

Reviewer: independent (built nothing here, wrote none of R1-R10).
Code: worktree `aurelia-cont` at HEAD `6108df03`; candidate `4677a6ca` (deployed at ccd98aa1.happy-class-mate.pages.dev, not opened: the captures and the code are the evidence). C7 read as `git log --first-parent ecd01f44..4677a6ca`:
- the admin merge `8e47ca9f` (`aurelia/c7-adm`, 19 files: TimeGridView +162/-, gridLayout +111/-, `classSlotsLine.ts`, StudentOverviewTab, DataTab, OverviewTab, AgendaView, ClassCalendarEnhanced, new suite `schedule-grid-c7adm.test.mjs`, preview `screens/c7adm.ts`);
- the lead's `18605fb7` (`--hec-sticky-top` measured in `Layout.tsx`, used by `Thead` and the agenda's day headings; RowItem's numeric values wrap; the sidebar's foot fade; the crumb rule; the Toaster offset) and `4ba8817d` (RowItem `state`, the one-current-crumb test, suite registration).

Builder's note `status/C7-ADM.md` checked against code and captures, not trusted (section 3).
Screenshots: `aurelia-cont-shots/r11/admin/*.png` (12 files, 04:47-04:54 on 2 Dec; made-up data, reduced motion forced; the 390 captures are a 390 px phone in a 520 x 864 frame) and `r11/shell/admin-table-1280.png`, compared with `r10/admin` and `r9/admin`. Small text read from crops enlarged with ffmpeg, and two colours sampled from the PNGs, in my scratchpad. Nothing was built, type-checked, served, tested or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

Capture notes (details in section 4, Process):
- Much better than R10. The C7 preview LIFTS the page instead of scrolling the window, and every lifted capture shows its subject on the first screen: Today at 1024 x 768, the Ended table at 1280 and 390, the class block at 1280 with no shifted shell.
- First captures ever of: the home at 1440 (light and dark), the Schedule at 1024 x 768, 1280 x 800 and 390, the day view at 1024 x 768, and the profile's lower half ("Points and rankings").
- Still missing: the week at 1024 x 900 (S12's own case), the home's opening sentence below 1280 (H9), the family page, the class page, Reception, approvals, Level Defence, access cards.
- `r11/shell/admin-table-1280.png` is byte-identical to `student-ended-1280.png` (md5 `00a61f32...`). It shows an unscrolled table, so the lead's sticky head (N8) is not seen anywhere.

## 1. Verdict

- Admin home: **90/100 - NEEDS REFINEMENT** (R10 87; bar 95)
- Directories and profiles (student, teacher, family): **80/100 - NEEDS REFINEMENT** (R10 83; bar 90)
- Class workspace, Schedule and session dialogs: **82/100 - NEEDS REFINEMENT** (R10 82; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **85/100 - NEEDS REFINEMENT** (R10 88; bar 90)
- Admin navigation: **89/100 - NEEDS REFINEMENT** (R10 88; bar 90)

C7 fixed R10's Major. On a phone the Ended row now reads "From 15 Jun 2026 / To 15 Aug 2026", then "Session rate 280.000 ₫ / this child's own rate; class fee now 300.000 ₫", nothing overprinted (student-ended-390 y 145-365). It also fixed most of R10's Minors, and five of them are seen:
- S11: the day view's "17:00" is whole under the day row.
- S13: the cue is in the day row, over no lesson.
- S14: "Thầy Phạm / Văn Sơn".
- N10: the menu's foot fades, light and dark.
- The en dash everywhere.

The capture method finally works.

Three new Majors hold every area under its bar:
- **S15 (Schedule).** The new 1024 x 768, 1280 x 800 and 390 captures show what the grid's "fit the room left on the first screen" rule does on short windows and phones. The week is a 240 px box with about two hours of lessons in it, and it stays that size after the page is scrolled.
- **N11 (shell, regression in this round).** The lead's `--hec-sticky-top` is right for tables that stick to the window. It is wrong for a table inside its own scroll box. There it pushes the head about 61 px down over the first rows at rest: the Data tab's audit log, the family page's "Add a child" list, and a student dialog.
- **P8 (profiles).** The first captures of the profile's lower half show "Points and rankings" as a legacy block: a spinner, Title Case, shadcn cards, its own chart palette, recharts' default 1.5 s draw-in. It also turns a failed read into "Total Points 0 / 0 transactions".

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seen for the first time at 1440, light and dark (home-1440, home-dark-1440): date line, h1, the two-line opening sentence (balanced at 46ch), "Start here" with the one filled action (y 330-490), "Needs a decision" beside "Today" (y 540-900). Dark loses nothing: the primary turns cream, the badges keep their words. Today at 1024 x 768 is clean (home-today-1024x768 y 105-565). Not a 5 yet: H9's fix is not seen (no capture of the sentence below 1280), and at 1440 Today's column (x 1045-1376) breaks the long class name over three lines and stacks its two chips (y 645-800). |
| Information hierarchy | 15 | 5 | 15 | The one decision first, then the list, with Today beside it from 1280. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. H5's scroll is smooth only at motion "full" without the OS request (`OverviewTab.tsx:79-100`). Money is never animated. |
| Functional completeness | 15 | 5 | 15 | H8b is fixed: the class page's Add a lesson now invalidates `["today-agenda"]` (`ClassCalendarEnhanced.tsx:604-608`). Every path that adds or moves a lesson now refreshes Today. The Today rows say what the data says: "Held" only for a Held row, then "Register not taken" (`TodayAgenda.tsx:169-206`; home-today-1024x768 y 262-292 and 374-403). |
| Navigation (home links) | 10 | 5 | 10 | "Open the schedule →" under Today (home-today-1024x768 y 558). The count's press is still not seen. |
| Responsive | 8 | 5 | 8 | 1024 x 768: Today's rows keep the long class name on one line, and the chips sit side by side. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. The h1 is still "Good morning", not the page's job. |
| Performance (code) | 5 | 4 | 4 | `calculate-payroll` still runs on every arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | Carried: the lead's emphasis is brass, "Needs a decision" on the profiles is warn. |
| **Total** | | | **89.6 = 90** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | The top is good: "Weekly lessons / Tue 17:30–19:00, / Thu 17:30–19:00" wraps between slots (student-weekly-1280 x 711-830, y 245-312). The first captures of the lower half are not. The Ended table at 1280 breaks a date over two lines ("15 Jun / 2026 to 15 / Aug 2026", student-ended-1280 x 513-578, y 195-252; Minor P7). "Points and rankings" is a legacy block (Major P8): an icon in front of a Title Case h3 "Points Breakdown (This Class)", three shadcn cards inside the section, "Points Over Time" as a card title (student-ended-1280 y 440-900). At 390 the month picker's value wraps inside its box ("December / 2026", student-ended-390 x 289-422, y 508-576). |
| Information hierarchy | 15 | 5 | 15 | This child's terms first, then the class's (student-weekly-1280 y 150-340). The Ended section follows, then points. |
| Animation and interaction (code) | 15 | 4 | 12 | The profile's own parts are unchanged and fine. The points chart is recharts with its default animation: a 1.5 s draw-in on every mount and every month change. It ignores reduced motion and Calm / Off (`PointsBreakdownChart.tsx:205-212`, no `isAnimationActive`). It is usually below the fold, so it is held at 4, not lower. |
| Functional completeness | 15 | 4 | 12 | P6 is fixed and seen (student-ended-390 y 145-365). New: the points block reads `point_transactions` with no error branch, so a failed read shows "Total Points 0 / 0 transactions" (`PointsBreakdownChart.tsx:21-39, 90, 155-157`; Major P8). The family page's "Add a child" table now has its head pushed over its first rows (Major N11, counted under 2.5). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. The crumb rule holds: "Students" is a link and only the child's name is the current page (student-ended-1280 y 22-40). |
| Responsive | 8 | 4 | 6.4 | P6 is fixed. Left: the month picker's value wraps at 390 (above); the tools tab still covers the column's last 11 px (student-ended-390: tab x 411-455 over the "Homework" card ending at x 422, y 772-828; N7). |
| Accessibility | 7 | 4 | 5.6 | Unchanged. The points block's loading state is a spinner with no text (`PointsBreakdownChart.tsx:115-123`). |
| Performance | 5 | 4 | 4 | Unchanged: `listUsers` is cached for a minute, but it is still the whole account list for one e-mail. Each class's points block runs two queries, one of them all months of transactions just to list the month names (`:42-60`). |
| Design consistency | 5 | 3 | 3 | The points block has its own palette (`--primary`, `--chart-1..4`, `text-primary`), against "Charts have no palette of their own" (`DESIGN_CONTRACT.md:12`). It does not use `ChartFrame` and is not sentence case. RowItem now takes `state`, but FamilyDetail still copies its stretch classes (`FamilyDetail.tsx:83-85, 581-583`). The phone row says From / To; the desktop table says "Dates: x to y". |
| **Total** | | | **80.0** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | S11, S13 and S14 are fixed and seen. Hour labels sit just under their lines ("17:00" whole under the day row: day-1024x768 x 318-350, y 593-607). The cue is in the day row ("↑ 09:00": week2-1440 x 1117-1177, y 578-598; "↑ 2 earlier" and "↑ 15:00": week2-1024x768 y 619-637). Teacher names are balanced ("Thầy Phạm / Văn Sơn": week2-dark-1280 x 965-1200, y 633-683). The cost: the cue line is an empty 28 px band under the other six days whenever one day has an earlier lesson (week2-1440 y 572-600). |
| Information hierarchy | 15 | 4 | 12 | Every captured size opens on today's lessons whole: 1024 x 768 and 1280 x 800 at about 17:22 (the boxes 8 px under the day row: week2-1024x768 y 651, week2-1280x800 y 627); 1440 x 900 and 1280 x 900 at about 14:53, with the 15:00 lessons whole as well (week2-1440 y 612-675; week2-dark-1280 y 628-690). But at 1024 x 768 the hours get 128 px of the first screen, under about 640 px of header, controls and key (Major S15). At 1280 x 900 today's lessons still end on the window's bottom edge (week2-dark-1280 y 788-883). |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing animates. The opening and the cue's press are instant jumps. The pill's hover is a colour change at `duration-hec-hover`. The cue line comes and goes before the paint (`TimeGridView.tsx:771-775`), so nothing flickers. |
| Functional completeness | 15 | 4 | 12 | The cue's press area now covers nothing (S13 fixed): the whole 28 px line under a day is the button (`TimeGridView.tsx:966-988`). But 28 px is under the contract's 44 px (`DESIGN_CONTRACT.md:109`; Minor S16). The opening is unit-tested (`schedule-grid-c7adm.test.mjs`). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged: the cue's press, the key, "Go to Sync lessons". |
| Responsive | 8 | 3 | 4.8 | Major S15. At 390 the week is a 248 px box (schedule-390 y 454-702): a 111 px day row, then 137 px of hours (about two hours) for two of seven columns. The cue band under Wed and Thu is empty (y 530-565), because its cues belong to Sat and Sun, off-screen to the right. At 1024 x 768 the box is 240 px. In both cases it stays that size once the page is scrolled. |
| Accessibility | 7 | 4 | 5.6 | The cue's accessible name says which lesson it brings. Its target is 28 px tall (S16). |
| Performance | 5 | 5 | 5 | R10's item is fixed: one `document.fonts` listener for the grid, carried into each box's fit signature (`TimeGridView.tsx:523-532, 201-202`). `measureCueRoom` is arithmetic on two numbers. |
| Design consistency | 5 | 5 | 5 | One dash for every time range, the en dash: the profile, the class header, the class page's list, both lesson sheets, the weekly slots (`classSlotsLine.ts:20, 41`; student-weekly-1280 "Tue 17:30–19:00"). The slots come as parts, not a string split again. |
| **Total** | | | **82.4 = 82** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Nothing captured, for the second round running. R9's evidence stands. |
| Information hierarchy | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 4 | 12 | Regression (Major N11). The Data tab's audit log table sits in its own `max-h-[600px] overflow-auto` box (`DataTab.tsx:656-658`). Its sticky head now takes `top: var(--hec-sticky-top)` (about 61 px), so at rest it is drawn about 61 px down, over the newest entries. The phone row's "When" no longer risks spilling (`DataTab.tsx:696-698`). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | Reception and requests at 390 are still not captured. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | Carried: two count grammars in Reception's strip, and `whenOf` is page-local (`ForensicPaymentTrail.tsx:72`). |
| **Total** | | | **85.0** | |

### 2.5 Admin navigation

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | N10 is fixed and seen. A soft fade at the menu's foot says more is below: "Voices" at 1440 light and dark (home-1440 / home-dark-1440 x 20-95, y 715-735), "Lesson reports" at 1024 x 768 (home-today-1024x768 y 575-592). N6 is seen: on the Schedule at 1024 x 768 the menu has scrolled itself so "Schedule" sits mid-menu (week2-1024x768 y 266-308). Crumbs: one current page. |
| Information hierarchy | 15 | 5 | 15 | Credited on the code as in R10. N9 is not fixed (the id-shape test, `Layout.tsx:212`). |
| Animation and interaction (code) | 15 | 4 | 12 | The fade is a class toggled with no transition. The reveal is unchanged. |
| Functional completeness | 15 | 4 | 12 | `--hec-sticky-top` (`Layout.tsx:157-176`) fixes N8 for what sticks to the window (`Thead`, `AgendaView.tsx:234`). But it applies the same offset to a head whose scroll container is a box, which it breaks (Major N11). No capture shows a pinned head (the "shell" table capture is the Ended capture again). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | N7 is not fixed: the 44 px tools tab still covers the column's last 11 px at 390 (student-ended-390 x 411-422, y 772-828). |
| Accessibility | 7 | 4 | 5.6 | `aria-current` only on the last crumb now. New Minor N12: a keyboard-focused menu entry scrolls in to the menu's bottom edge, which is the faded band (no scroll padding, `Layout.tsx:420-426`). |
| Performance | 5 | 4 | 4 | Two more observers: the sticky-top one lives for the page; the fade check is cheap. |
| Design consistency | 5 | 4 | 4 | Carried: the tab-strip edge shade is still passed by hand to three strips, not built into `UnderlineTabs` (`profileKit.tsx:166-167`). Its dark shade is still ink-based, a light haze on a dark strip. |
| **Total** | | | **89.0** | |

## 3. R10 findings: state now

| R10 finding | State | Evidence |
|---|---|---|
| **Major P6** Ended dates printed over the session rate on a phone | **Fixed, seen** | From / To fields, and Session rate no longer `numeric` (`StudentOverviewTab.tsx:489-501`); RowItem's numeric values wrap at spaces (`DataTable.tsx:273-279`, lead). student-ended-390: "From 15 Jun 2026" and "To 15 Aug 2026" in their halves (x 114-346, y 222-256); "280.000 ₫ / this child's own rate; / class fee now 300.000 ₫" whole (y 274-350). |
| Minor N8 sticky heads pinned behind the top bar | **Fixed for the window, in code; regressed in scroll boxes** | `Layout.tsx:157-176` measures `[data-hec-sticky-top]` (`AdminTopBar.tsx:121-122`, the phone header and the student/family block); `DataTable.tsx:65`; `AgendaView.tsx:234`. Not seen. Its side effect is Major N11. |
| Minor S11 the day view's first hour label half under the day row | **Fixed, seen** | `hourLabelTop` (`gridLayout.ts`), `labelCut` preference in `openingPlan`. day-1024x768: "17:00" whole (y 593-607). Labels sit under their lines in every week capture. |
| Minor S12 two empty evening hours at 1024 x 900 | **Fixed in code, not seen** | The cue band is gone from `openingPlan` (no `cueOverBox`). The 1024 x 900 week was not captured. At 1024 x 768 the box runs below the window, so its axis end cannot be seen. |
| Minor S13 the cue's 44 px press area over a lesson | **Fixed, seen** | The cue is a button filling a 28 px line in the day row (`TimeGridView.tsx:966-988`). Pills on the day row in week2-1024x768, -1280x800, -1440 and the dark capture. Residue: a 28 px target (Minor S16). |
| Minor S14 one syllable alone in a teacher's name | **Fixed, seen** | `text-balance` on the name and teacher lines (`TimeGridView.tsx:392, 449`). week2-dark-1280: "Thầy Phạm / Văn Sơn". |
| Minor H9 uneven leading in the opening sentence below 1280 | **Fixed in code, not seen** | `-my-2.5 inline-block py-2.5` (`OverviewTab.tsx:105`): the negative margin cancels the padding in the line box. No capture of the sentence below 1280 (home-today-1024x768 is lifted past it). |
| Minor H8b class page's Add a lesson leaves Today stale | **Fixed** | `ClassCalendarEnhanced.tsx:604-608`. |
| Minor N9 phone top bar fix keyed on the id's shape | **Not fixed** | `Layout.tsx:211-214` unchanged. student-ended-390's bar shows the child's name over two lines (y 8-47). |
| Minor N10 the menu's edge cuts the last entry with no cue | **Fixed, seen** (residue Minor N12) | `Layout.tsx:111-122, 420-426`. The fade is seen in every desktop capture, light and dark. |
| Minor N7 tools tab over 12 px of the column at 390 | **Not fixed** | student-ended-390 x 411-422, y 772-828. |
| Minor C-consistency (edge shade, copied stretch, dashes) | **Partly fixed** | Dashes: fixed. Stretch: the primitive now takes `state` (`DataTable.tsx:215-237`), but FamilyDetail still copies (`FamilyDetail.tsx:83-85, 583`). Edge shade: unchanged (`profileKit.tsx:166-167`). |
| Process: captures that miss their subject | **Mostly fixed** | The lift (`preview/visual-ux/screens/c7adm.ts:96-130`) and `data-preview-ready` work: every lifted capture shows its subject, and student-weekly-1280 has no shifted shell. Still missing: see section 4, Process. |
| Code quality: `weekly.split`, one fonts listener, the GlobalCalendar comment | **Fixed** | `slotParts` (`classSlotsLine.ts:34-41`); `fontTick` (`TimeGridView.tsx:523-532`); the comment now says it duplicates (`GlobalCalendar.tsx:168-171`). |
| Code quality: suites assert source text | **Not fixed** | `schedule-grid-c7adm.test.mjs:156-197` (class-string and `onSuccess` regexes). The lead's crumb test counts `<BreadcrumbPage` occurrences in the source (`breadcrumbs.test.mjs:89-93`). |
| Carried: payroll on every home arrival; `hec.directory.*` after sign-out; `whenOf` page-local; `StatusBadge` 18-character rule; `listUsers` | **Not fixed** | `useFinanceSummary.ts:63`; `ForensicPaymentTrail.tsx:72`; `StatusBadge.tsx:39`; `linkedAccountEmail.ts`. |

C7-ADM's claims against the evidence:
- **Borne out:**
  - P6 at 390.
  - DataTab's "When".
  - 1024 x 768 and 1280 x 800 open with today's 17:30 lessons 8 px under the day row (week2-1024x768 y 651; week2-1280x800 y 627).
  - 1280 x 900 and 1440 x 900 open at about 14:53 with the 15:00 lessons whole and today's whole below.
  - The cue in the day row, labels under their lines, balanced names, one fonts listener, `slotParts`, the en dash.
  - The capture lift.
- **Not borne out by any capture:**
  - "1024 x 900 at 16:02 ... no hours added" (not captured).
  - H9 (not captured).
  - The day view at 1280 x 900 (only 1024 x 768 was captured).
- **Understated:**
  - "Trade-off to note: the cue's target is ... 28 px" is honest. But it breaks a contract rule (`DESIGN_CONTRACT.md:109`) that the note does not name.
  - "No other sticky top-0 in my calendar files" is true. The lead's matching change to `Thead` was not checked against heads inside scroll boxes (N11).
- **Not claimed but worth saying:** C7 did not touch the grid's box size. The new 1024 x 768 and 390 captures show its cost (S15).

## 4. New findings, most severe first

No Blocker.

**[Major S15] On short windows and on a phone the week grid is a 240 px porthole, and it stays one after the page is scrolled**

Evidence:
- week2-1024x768. The grid box starts at the day row (y 531) and is 240 px tall, ending just past the window (about y 771).
  - The day row takes 112 px (y 531-643, its cue line y 615-643).
  - The hours get 128 px (y 643-771): labels "18:00" (y 692) and "19:00" (y 756) only.
  - The week runs 09:00 (Sat) to 19:00, so the admin sees about two hours of ten.
  - Everything above the grid takes 530 px of a 768 px window: title, intro, Sync button, date navigation, view switch, chips, counts and the key.
- week2-1280x800: hours y 619-785, 166 px (about 2.6 h).
- schedule-390. The box is y 454-702, 248 px:
  - a 111 px day row, whose bottom 35 px is an empty cue band, because the cues belong to Sat and Sun, scrolled off to the right;
  - 137 px of hours (about two hours);
  - two of seven columns, Fri cut at x 387-413.
  - Below the grid the phone has room to spare. The capture is lifted, but the box height is the one production gets (see the cause).
- Cause, in code:
  - `fit` sizes the box to the room left on the first screen below its top, `room = innerHeight - docTop - 16`, never under `MIN_BOX = 240` (`TimeGridView.tsx:56`, `:691-695`).
  - It runs only on mount, on a width change, on a height change over 120 px, or when the calendar resizes (`:682-723`). It never runs on a scroll, by design (docTop is measured "so a scrolled page measures the same").
  - So whenever the grid's day row starts more than about 510 px down the first screen, the box is 240 px for the whole visit. That covers every 768 px laptop window (1366 x 768 browsers have about 650 px of viewport) and every phone.
  - C7's cue line takes another 28 px of that 240 px whenever any day has an earlier lesson.
- C3 designed the box for the first screen at 900 px tall. This round's captures are the first at 768 and 390.

Why it matters:
- The admin's question on the Schedule is "what is on this week". On the most common laptop height in the school's market, and on a phone, the answer comes through a two-hour slot that scrolls both ways inside a page that also scrolls.
- On a phone the admin cannot tell why the band under Wed and Thu is empty.

Fix (`TimeGridView.tsx`):
- When the room left on the first screen is less than the day row plus about four hours (`dayRow + 4 * 60 * PX_PER_MIN`), stop fitting the first screen. Size the box to the window instead: `innerHeight - var(--hec-sticky-top) - 16` (read the variable with `getComputedStyle`), so one page scroll brings a grid that fills the window.
- On a phone (`isMobile`), make the cue line follow the columns in view: draw it only while a day in view has a lesson above. Or put each day's cue in its own column only.
- Capture `c7adm-schedule-week-2` at 1366 x 650 and at 390 after a page scroll, and assert in the suite that `fit` never returns less than `innerHeight - stickyTop - 16` when the room left is under that four-hour floor.

**[Major N11] `--hec-sticky-top` pushes a sticky table head that lives in its own scroll box about 61 px down over its first rows (regression from `18605fb7`)**

Evidence (code; no capture shows these tables):
- `Thead` is `sticky top-[var(--hec-sticky-top,0px)]` by default (`DataTable.tsx:65`). The variable is the shell bar's height, about 61 px on the admin desktop (`Layout.tsx:157-176`).
- A sticky box sticks within its nearest scroll container. When that container is a box, not the window, its "top" is measured from the box's top edge.
- At scroll 0 the head's own place (0) is above that line (61 px). So CSS shifts it down by 61 px, as far as its table allows, and draws it over the first rows. Once the box scrolls, it stays 61 px under the box's top, with rows showing above it.
- Admin tables with a sticky head inside their own scroll box:
  - The Data tab's audit log: `DataTab.tsx:656-658` (`max-h-[600px] overflow-auto`, `<Thead>`).
  - The family page's "Add a child" table: `FamilyMembersManager.tsx:178-180` (`max-h-[28rem] overflow-y-auto`, `<Thead>`), rendered on the family page (`FamilyDetail.tsx:613`).
- Outside the admin, the student's "Transaction history" dialog: `StudentLedger.tsx:86, 102` (`ScrollArea max-h-[60vh]`). On the student shell the measured block is the header plus the menu row, so it is pushed further still.
- The Table wrapper's `overflow: clip` is not a scroll container, so it does not shield the head (`DataTable.tsx:30-38`).
- Before this change these heads stuck correctly to their box's top (`top-0`).

Why it matters:
- On the family page the head covers the first one or two children who can be added, and their "Add" buttons under it: the head is `z-10` and takes the press.
- On the Data tab it covers the newest audit entries, the ones the admin opened the log to read.
- It is invisible in every capture, so the lead's own screens will not catch it.

Fix:
- Scope the variable to the window's scroll context. Any element that is its own scroll box and holds a `Table` resets it: `[--hec-sticky-top:0px]` on `DataTab.tsx:656`, `FamilyMembersManager.tsx:178` and the `ScrollArea` viewport in `StudentLedger.tsx:86`.
- Better, once for all: set `--hec-sticky-top: 0px` in `ui/dialog`'s and `ui/sheet`'s content, in `ui/scroll-area`'s viewport, and in a small `ScrollBox` class that scrolling wrappers use. Or give `Thead` a `stickTo="box"` prop that uses `top-0`.
- Add a DOM case (jsdom cannot do sticky, so assert the class): every `<Thead>` whose nearest `overflow-(y-)?auto|scroll` ancestor is not the page carries `sticky={false}` or sits under a `[--hec-sticky-top:0px]` scope.

**[Major P8] "Points and rankings" on the student profile is a legacy block, and it shows a failed read as 0 points**

Evidence:
- student-ended-1280 y 347-900 and student-ended-390 y 420-844. Under the section heading come:
  - a TrendingUp icon in `text-primary` before a Title Case h3, "Points Breakdown (This Class)" (x 289-557, y 440-462);
  - three shadcn `Card`s, "Total Points 17 / 2 transactions", "Homework 10", "Participation 7" (y 489-644): cards inside a section;
  - a fourth card, "Points Over Time", with a recharts area in a grey gradient (y 661-900);
  - at 390, a `w-[180px]` month picker whose value wraps inside the box ("December / 2026", x 289-422, y 508-576), and the heading over two lines beside it.
- Code, `PointsBreakdownChart.tsx`:
  - `:21-39`: the query has no `isError` branch.
  - `:90`: `totalPoints = transactions?.reduce(...) || 0`. A failed read shows "0" and "0 transactions" (`:152, :155-157`).
  - `:115-123`: the loading state is a centred spinner, not shaped like the content.
  - `:92-112, 185-212`: the colours are `--primary` and `--chart-1..4`, not `--hec-chart-*`. There is no `ChartFrame`, and the `Area` keeps recharts' default 1.5 s animation, which replays on every month change and ignores reduced motion and Calm / Off.
  - `:161`: only the first two point types get a card.
- The inventory recorded this in A2 (`inventory/A2-admin.md:148`: "recharts PointsBreakdownChart", `"error": false`). No round has taken it on. It appears on every profile of a child in a class (`StudentOverviewTab.tsx:399-423`), once per class.

Why it matters:
- Truth: the brief's own list names "a failed read that looks like 0". An admin checking how a child is doing sees "Total Points 0" when the database did not answer.
- Craft and consistency: it is the one part of the profile not on the system, and it is what fills the lower half of the page.
- Motion: an animated chart with no reduced-motion handling breaks `MOTION_SYSTEM.md` (`data` 560 ms, reveal once in view, not under Off).

Fix (`src/components/student/PointsBreakdownChart.tsx`; an admin file in practice, also used by no other page):
- An `ErrorState` with Try again on `isError`, never a 0.
- `SkeletonRows` / stat skeletons for loading.
- `Stat` tiles in place of the `Card`s, and the chart inside `ChartFrame` with `chartTheme()` colours and `isAnimationActive` driven by the motion level (or the `data` reveal).
- Sentence case: "Points this month", with the class name from the h3 above, not "(This Class)".
- The month picker `w-auto min-w-[10rem]` and `whitespace-nowrap` on its value.
- Capture the block at 390 and 1280 in its loaded, empty and failed states.

**[Minor P7] The Ended table at 1280 breaks a date over two lines**

Evidence: student-ended-1280 x 513-578, y 195-252: "15 Jun / 2026 to 15 / Aug 2026". The cell is one string with plain spaces (`StudentOverviewTab.tsx:455-458`), in a column squeezed by the session rate's no-wrap note. student-weekly-1280 has room and reads "15 Jun 2026 to / 15 Aug 2026" (y 552-582): the break depends on the other columns.
Why it matters: a date split in two is read wrong at a glance ("2026 to 15"). It is the table the last three rounds asked to see.
Fix: wrap each date in `whitespace-nowrap`, so the range breaks only at "to". Or, better for consistency, use two columns, From and To, as the phone row and the Enrolments tab do.

**[Minor S16] The "↑ earlier" cue is a 28 px target, and its line is an empty band under the other days**

Evidence:
- `CUE_LINE = 28` (`gridLayout.ts:30`), and the line's button is that height (`TimeGridView.tsx:967`).
- `DESIGN_CONTRACT.md:109`: "Every pressable thing is 44 px". The builder named the trade-off (C7-ADM, "Trade-off to note") but not the rule.
- The line spans every column. week2-1440 shows six empty 28 px bands beside Sat's pill (y 572-600); at 390 the visible columns show only the empty band (schedule-390 y 530-565).

Why it matters: on a phone (390, 112 px columns) a 28 px strip is a small target for the thumb. On every size, 28 px of each first screen is spent on a band that is empty in most columns.

Fix:
- Give the pill's own button `min-h-hec-target` with a negative margin into the day button's padding, so the band stays 28 px and the target is 44 px. The day button above already has `py-1.5` and a 44 px minimum to overlap.
- Or draw the line only under the columns that have a cue, and let the others' day buttons take the height.

**[Minor N12] The menu's fade hides a keyboard-focused entry, and it goes stale after a group is folded**

Evidence:
- `Layout.tsx:420-426`: the mask fades the nav's last 2.5 rem while `navMoreBelow`. Tabbing down the menu scrolls each focused entry in with "nearest" alignment, that is to the bottom edge, inside the faded band. The nav has no `scroll-padding-bottom`, so the entry and its focus ring are drawn at about 0-50% opacity.
- `navMoreBelow` is checked on scroll and on resize of the nav and its FIRST group only (`:112-122`). Folding or unfolding a later group (`toggleGroup`, `:186-191`) changes what is below without either, so the fade stays when nothing is below, or is missing when something is.

Why it matters: focus must stay visible (DESIGN_CONTRACT rule 5). A fade that lies about "more below" undoes N10's purpose.

Fix: add `scroll-pb-12` (scroll-padding-bottom 3 rem) to the nav. Re-run the check after `closedGroups` changes (add it to the effect's dependencies, or observe every group).

**[Minor] Carried, unchanged:**
- N7: the tools tab covers the column's last 11 px at 390 (student-ended-390).
- N9: the phone top bar keyed on the id's shape (`Layout.tsx:212`).
- The edge shade is not in `UnderlineTabs`.
- FamilyDetail's copied stretch, now that RowItem takes `state` (a two-line change: `to=... state={familyReturn}`, drop `ROW_LINK_STRETCH` and `ROW_HOVER`).
- The h1 "Good morning".
- Payroll on every home arrival.
- `whenOf`.
- Reception's count grammar.

**[Process]**
- Captures listed in C7-ADM's own table but missing from `r11`:
  - `c7adm-home` at 1024 x 900 (H9);
  - `c7adm-schedule-week-2` at 1024 x 900 and 1280 x 900 light (S12's case);
  - `c6adm-schedule-day` at 1280 x 900.
- `shell/admin-table-1280.png` is the Ended capture again, byte for byte, so the lead's N8 is unseen.
- Still never captured: the family page, the class page, Reception, approvals, Level Defence, access cards, the List view.
- Fix: a lifted capture of a long table scrolled inside the page (for the head under the bar), and one of the Data tab's audit log and of the family's "Add a child" (for N11).

**[Code quality, small]**
- The opening's comment block still says it "leaves the cue's band free over any day that shows the cue" (`TimeGridView.tsx:592-597`). Four lines later C7's note says the opposite (`:602-604`). Delete the stale clause.
- RowItem's `numeric` now wraps at any space (`DataTable.tsx:273-279`). That includes the space before "₫" in the 14 fields that pass a `formatVND(...)` string rather than `<Money>` (for example `TuitionStudentTable.tsx:219-220`, `RecordedPaymentManager.tsx:618-619`, `ExecutiveReport.tsx:348-350`). In a narrow half-row an amount can lose its sign to the next line. Pass `<Money amount={...} />` in those fields (Money is nowrap) so the primitive's promise ("the digits of one figure stay together") covers the currency too.
- Source-text assertions continue (`schedule-grid-c7adm.test.mjs:156-197`; `breadcrumbs.test.mjs:89-93` counts `<BreadcrumbPage` in the file). The pure `openingPlan` / `cueLineNeeded` cases are the valuable part; keep those.
- No test was added for the sticky offset, though R10 asked for one. It is the test that would have caught N11.

## 5. Genuinely good: keep

- The capture lift (`c7adm.ts`): it moves `#root`, not the window, waits for the part to stop moving, and sets `data-preview-ready`. The captures now show what they were taken for, and the whole review rests on them.
- The cue in the day row. It removes a whole class of problems (S12, S13, the band rule in `openingPlan`, `boxUnderCue`) instead of patching them. `cueLineNeeded` is measured without the line, so it cannot flip.
- Hour labels under their lines, with `labelCut` as a preference that never costs a box or the first lesson.
- One `fontTick` for the grid.
- `slotParts`, and the en dash everywhere in the portal.
- P6's fix in two layers: the row's own From / To, and the primitive's guard.
- The menu fade as a mask with no measuring loop.
- The crumb rule: a level with no page of its own is quiet text, not a second current page.
- `--hec-sticky-top` measured from whatever header is displayed, with an observer. It is the right mechanism; it needs scoping (N11), not removal.

## 6. Could not judge

- Motion: reduced motion was forced in every capture; all motion is judged from code.
- The home's opening sentence below 1280 (H9), and H5's press.
- The week at 1024 x 900 and 1280 x 900 light, the day view at 1280 x 900, the List view and its sticky headings.
- A sticky table head pinned under the bar, and N11 in a real browser (derived from the CSS sticky rules and the classes, not seen).
- The family page, the class page, Reception, approvals, Level Defence, access cards.
- The Toaster's new offsets.
- The edge shade in dark mode.
- Screen-reader output, 768 and 200 %.
- Whether the Schedule's box re-fits when an admin rotates a tablet. A height change over 120 px should re-fit it, per `:689`.

## 7. What would raise each score to its bar

- **Home (95; at 90):**
  - Visual to 5: capture H9 at 1024. Give Today's column at 1440 room for a long class name, for example a 7-5 split instead of the current proportion, so names wrap once and the two chips sit side by side.
  - An h1 that names the page's job (A11y to 5).
  - A payroll-free "Collected" (Performance).
- **Directories and profiles (90; at 80):**
  - P8 first. It holds Visual and Consistency at 3 and Functional at 4.
  - Then P7.
  - FamilyDetail on RowItem's `state`.
  - N11 for the "Add a child" table.
  - N7.
  - Captures of the family page at 390 and 1280, and of the points block's failed state.
- **Class and Schedule (90; at 82):**
  - S15 (Responsive to 4 or 5, Information hierarchy to 5 once 1280 x 900 also stops ending on the window's edge).
  - S16.
  - Captures at 1366 x 650, 1024 x 900 and 390 after a page scroll, and of the List view.
- **Reception and tools (90; at 85):**
  - N11 on the audit log (Functional back to 5).
  - Captures of approvals, Level Defence, access cards and Reception at 390.
  - One count grammar.
  - A shared date helper for `whenOf`.
- **Navigation (90; at 89):**
  - N11's scoping (Functional to 5).
  - N12.
  - N9 (mark the record crumb in `breadcrumbs.ts`).
  - N7.
  - The edge shade in `UnderlineTabs`.
