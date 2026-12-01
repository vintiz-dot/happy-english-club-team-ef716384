# R8-ADMIN: independent review of the administrator portal after corrective round C4

Reviewer: independent (built nothing here, wrote none of R1-R7).
Code: worktree `aurelia-cont` at HEAD `7fa2d612` (main; deployed abdbffd0; code `b1a6ee8e`). C4 read as `git log --first-parent 60ace62e..b1a6ee8e`; the admin merge `c2e03d83` (`aurelia/c4-adm`, `git diff c2e03d83^1 c2e03d83`, 25 files, TimeGridView +523/-254); the lead's `4d6966a4` and `356659b1` (menu scroll, themed Install, shell) and `e2a7d72f` (post-merge fixes: AttendanceDrawer toast, tools tab, Tuition); the payment invalidation from C4-FIN (`PendingFamilyPayments.tsx invalidateAfterFamilyPayment`). Builder's note `status/C4-ADM.md` checked against code and screenshots, not trusted.
Screenshots: `aurelia-cont-shots/r8/admin/*.png` (15 files; made-up data, reduced motion forced, one viewport tall), compared with `r7/admin` and `r6/admin`. `c1-schedule-week-1280` and `c4adm-week-2-1280` are byte-identical (md5 b379516e…). Crops were enlarged with ffmpeg into my scratchpad to read small text. Nothing was built, type-checked, served, tested or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

## 1. Verdict

- Admin home: **85/100 - NEEDS REFINEMENT** (R7 83; bar 95)
- Directories and profiles (student, teacher, family): **84/100 - NEEDS REFINEMENT** (R7 84; bar 90)
- Class workspace, Schedule and session dialogs: **80/100 - NEEDS REFINEMENT** (R7 78; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **85/100 - NEEDS REFINEMENT** (R7 83; bar 90)
- Admin navigation: **85/100 - NEEDS REFINEMENT** (R7 83; bar 90)

C4 fixed all three R7 Majors in code, and two of them can be seen. S2: no class name is cut anywhere on the week grid, and every box ends where its lesson ends (Thursday's 18:00-18:30 lesson is 32 px tall, c4adm-week-2-1280 y 756-788); a box that cannot hold its name shows a number, and a key above the grid gives the full name. H4: at 1280 Today puts the time on its own line, then the whole class name wrapping between words, then "Held" and "Register not taken" each on one line (c4adm-home-register-1280 x 939-1216, y 630-790). P2: the profile now reads `rate_override_vnd` and says "own rate", "Free place" or "class fee", but **none of the three P2 captures reaches the session rate** (all stop above it), so P2 is judged from code only. The lead's shell work holds: the Install control is themed, the menu scrolls to the current entry, and the tools button is an edge tab that stays off the content.

One new Major keeps the Schedule well short of its bar. **S3:** at 1024 the new key, plus controls that wrap, push today's lessons to the bottom edge of the window: the boxes start at y 838 of 900, and every box in the week is a number. This is R6's Major S1 again, at a width R6 and R7 never captured. The home and the other areas are held back by Minors, by carried items, and by captures that do not show what they were taken for.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Today at 1280 now reads cleanly: time on its own line, the long Vietnamese name wrapping between words, two badges on one line (c4adm-home-register-1280 x 939-1216, y 630-790). The Install control is drawn in the theme (y 800-843 at 1024 and 1280). Nothing at the level of a 5: dark mode was not captured this round. |
| Information hierarchy | 15 | 5 | 15 | "Start here", its record, the amount, who owes it and one action come first at 1024 and 1280 (c1-admin-home-1024 y 330-515). Below 1280, Today now comes after every decision (see Minor H5). |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing moved in C4. Money is never animated; the Welcome plays once a day; the lead's rule draws once. |
| Functional completeness | 15 | 4 | 12 | Both family payment dialogs now invalidate `admin-balances-to-check` (`PendingFamilyPayments.tsx:53-57`, called at `SmartFamilyPaymentModal.tsx:456` and `BatchFamilyPaymentModal.tsx:586, 650`). But "Register not taken" can still show after the register is saved: `["today-agenda"]` is invalidated nowhere (Minor H6). |
| Navigation (home links) | 10 | 4 | 8 | The tools button is now an edge tab, outside the content at 1024 (x 992-1024) and 1280 (x 1248-1280). Below 1280, "3 lessons today" gives no way down to the lessons, which are now below the decisions. |
| Responsive | 8 | 5 | 8 | H4 is fixed: side by side only from 1280 (`Split stackBelow="xl"`). The 1024 first screen is clean (c1-admin-home-1024, c4adm-home-register-1024). The narrow Today column uses the time-above layout (`TodayAgenda.tsx` container query). |
| Accessibility | 7 | 4 | 5.6 | Unchanged. The h1 is still the greeting, not the page's job. |
| Performance (code) | 5 | 4 | 4 | `calculate-payroll` still runs on every arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | Carried from R7: the lead's emphasis is brass, while "Needs a decision" on the profiles is warn. |
| **Total** | | | **84.6 = 85** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Fixed in code but not captured: the balance said once (`FamilyDetail.tsx:128-151`), the arrow in the label's own run (`ProfileHeader.tsx DecisionLinkWords`), each name whole (`OwingNames.tsx`). New at 1280: the class facts are four columns of about 127 px, so "Thầy Phạm Văn / Sơn", "Level / 1" and "Session rate (class / fee)" break badly (c4adm-own-rate-1280 y 876-900; c4adm-class-fee-1280 y 785-836, 888). |
| Information hierarchy | 15 | 5 | 15 | Unchanged and right: the decisions first, the balance as the family's first decision. |
| Animation and interaction (code) | 15 | 4 | 12 | Decision links keep 44 px with padding and an equal negative margin (`-my-3`). `ProfileArrival` still uses `dur.reveal`, with the builder's stated reason. |
| Functional completeness | 15 | 4 | 12 | P2 is fixed in code: one rate per enrolment, own rate, "Free place" for 0, "(class fee)" otherwise, also in the Ended table and its phone rows (`StudentOverviewTab.tsx:30-101, 286-296, 431-472`). But an Ended row's "class fee" is today's fee, not the one charged then (Minor P3). |
| Navigation and discoverability | 10 | 4 | 8 | `Classes.tsx` now passes `backState` to the class page. The family's phone child rows (`RowItem`) still go "Back to students". |
| Responsive | 8 | 5 | 8 | Nothing overflows at 390 (c4adm-free-place-390). |
| Accessibility | 7 | 4 | 5.6 | The decision actions are real `Link` and `button` elements; the arrow is `aria-hidden`. |
| Performance | 5 | 3 | 3 | `listUsers` is still called to find one e-mail on all three profiles (`StudentDetail.tsx:136`, `FamilyDetail.tsx:290`, `TeacherProfile.tsx:114`). |
| Design consistency | 5 | 4 | 4 | `BackLink` still lives in `admin/profile`, not in `aurelia/`. |
| **Total** | | | **83.6 = 84** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | S2's rule breach is gone: no "Start…" and no runaway boxes at 1024, 1280 or 1440. Left over: a numbered box puts its number in the vertical middle of a tall box (c4adm-week-2-1280 Tue ① y 763 in a 724-820 box; c4adm-week-3-1280 Sat ③ y 812 in 764-860); "2 lessons (1 / cancelled)" breaks inside the bracket; "· 2 marked" starts its own line. |
| Information hierarchy | 15 | 4 | 12 | At 1280 today's lessons are on the first screen (y 724-820), about 100 px lower than in R7 because of the key. At 1024 they are not (Major S3). |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing animates: boxes are fitted before paint (`TimeGridView.tsx:143-156`), the "↑ earlier" press jumps and moves focus (`:584-592`), and the key appears without motion. The grid box's height is re-fitted one frame later in a `rAF` (`:506-509`), a one-frame jump when the key appears. |
| Functional completeness | 15 | 4 | 12 | Cue for earlier lessons (c4adm-week-2-1280 y 662), counts that name cancelled lessons, one register control, Sync renamed. At the tightest step nothing makes sure the number and the state icons fit (Minor S5). |
| Navigation and discoverability | 10 | 5 | 10 | "↑ 2 earlier" / "↑ 15:00" open the hidden lessons; "Go to Sync lessons" has its own name. |
| Responsive | 8 | 3 | 4.8 | The class page at 390 is now three rows (c1-class-390 y 556-701). But at 1024 the Schedule's first screen shows controls and the top 60 px of the lessons, all as numbers (c4adm-week-2-1024). The tab strip still has no edge cue ("Lead", c1-class-390 y 515). |
| Accessibility | 7 | 4 | 5.6 | Numbered boxes are named starting with what they show ("1, 17:30, Starters Stars…", `:190-203`); the key is a labelled list; the phone's view icons keep their words as `sr-only` text and in `title`. |
| Performance | 5 | 4 | 4 | Each box's fitting layout effect has no deps, so it runs on every grid render (every minute, every change in what is scrolled above); it reads layout once per frame, so the cost is small. |
| Design consistency | 5 | 4 | 4 | The counts now name cancelled lessons as the class page does. But ⊞ means List on the class page and Month on the Schedule (Minor S7). |
| **Total** | | | **80.4 = 80** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | One filled "Approve and enrol" (admin-requests-1280 y 446), but on the newest request, not the one waiting longest (Minor R2). Approvals get 24 px under their intro (`AutomationTab.tsx Group pb-3`; not captured). |
| Information hierarchy | 15 | 5 | 15 | Desk queue first, one count per idea (c1ops-reception-1280 y 413-760). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged; the access-card search no longer takes focus on load, only after "another child" (`StudentAccessManager.tsx:198-212`). |
| Functional completeness | 15 | 4 | 12 | The reachability suite still has no case for `sub=users` (`grep -c sub=users scripts/pgtest/navigation-reachability.test.mjs`: 0). |
| Navigation and discoverability | 10 | 5 | 10 | Menu, crumb and title all say "Reception TV" (c1ops-reception-1280 y 30, 190, 713). |
| Responsive | 8 | 4 | 6.4 | The tools button is now an edge tab: Reception at 1280 is clear (tab x 1248-1280, content ends x 1216). Reception at 390 (R7: it covered "or") and Level Defence's "Manage" were not captured again. |
| Accessibility | 7 | 4 | 5.6 | No `autoFocus` on the search. The tablist is still named "Reception display" under an h1 "Reception TV" (Minor R3). |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | `whenOf` is still page-local; there is no `src/lib/date.ts`. |
| **Total** | | | **85.0** | |

### 2.5 Admin navigation

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The Install row takes the theme (`PWAInstallButton.tsx INSTALL_THEME`; every R8 capture y 800-843). The current entry is scrolled to, but lands about 8 px under the footer (Minor N6). |
| Information hierarchy | 15 | 4 | 12 | On a phone the top bar still repeats a long record name just above the same name as h1 (c1-class-390 y 8-70 then 175-310; c4adm-free-place-390 y 8-47 then 250-320). |
| Animation and interaction (code) | 15 | 4 | 12 | The menu scroll is an instant jump of the menu only (`Layout.tsx:99-111`). |
| Functional completeness | 15 | 5 | 15 | Unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | The current entry is now brought into view (c1ops-reception-1280: "Reception TV", far down the menu, at y 713). |
| Responsive | 8 | 4 | 6.4 | The tools tab stays off the content at 390, 1024, 1280 and 1440; 768 and 200 % were not captured again. The phone top bar is still two or three lines. |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, named crumbs. |
| Performance | 5 | 4 | 4 | One measurement per route change. |
| Design consistency | 5 | 4 | 4 | Reception's menu label now matches its page title; the rest was not checked this round. |
| **Total** | | | **85.0** | |

## 3. R7 findings: state now

| R7 finding | State | Evidence |
|---|---|---|
| Major S2: Schedule names cut, long names stretch boxes | **Fixed** (residue: new Major S3, Minors S4-S6) | No `truncate` and no per-word spans (`TimeGridView.tsx:283-297`, `break-normal [hyphens:none]`); the box is exactly as tall as its lesson (`:238-244`, `height`, no `minHeight`); c4adm-week-2-1024/-1280, c1-schedule-week-1440 and c4adm-week-3-1280 show no "…"; Thursday's 18:00-18:30 box is y 756-788 (32 px). R7's suggestion (a), a minimum lane width with sideways scroll, was not taken; numbers and a key were used instead (`:51-66, 405-433, 599-618`). |
| Major H4: home at 1024 | **Fixed** (1280 seen; 1024 judged from code) | `Split stackBelow="xl"` (`OverviewTab.tsx`, `Split.tsx`); container-query rows (`TodayAgenda.tsx ROW_LINK/ROW_TIME/ROW_BODY`); `StatusBadge` keeps a label of 18 characters or fewer on one line. c4adm-home-register-1280 x 939-1216, y 630-790. Neither 1024 capture reaches Today (it is now below the decisions). |
| Major P2: Overview "Session rate" was the class fee | **Fixed in code, not seen** | `StudentDetail.tsx:120` reads `rate_override_vnd`; `StudentOverviewTab.tsx` `ownRateOf`/`SessionRate`. All three captures (c4adm-own-rate-1280, c4adm-class-fee-1280, c4adm-free-place-390) stop above the rate; only the label's first words show (class-fee y 888). Residue: Minor P3. |
| Minor: two "Sync lessons for a month" | **Fixed in code** | "Go to Sync lessons", hidden while the tool is on the screen (`Schedule.tsx:38-52, 104-118`); the hidden state was not captured. |
| Minor: no cue for lessons above | **Fixed** | "↑ 2 earlier" / "↑ 15:00" (c4adm-week-2-1280 y 662; c1-schedule-week-1440 y 646); `TimeGridView.tsx:541-592, 677-698`. |
| Minor: two register chips | **Fixed** | No "Register not marked" state chip beside the register chip (c4adm-week-2-1280 y 364; `CalendarFilters.tsx stateChipsShown`). |
| Minor: cancelled lessons counted silently | **Fixed** (residue Minor S6) | "9 lessons, 1 cancelled", "2 lessons (1 cancelled)" (`lessonCount.ts`; c4adm-week-2-1280 y 420, 615). |
| Minor: class page at 390 four rows | **Fixed** (residue Minor S7) | Month; ‹ Today › with two icon buttons; Add (c1-class-390 y 556-701). |
| Minor: family balance said twice | **Fixed in code, not seen** | `FamilyDetail.tsx` Balance section keeps the links, the definition and "As read at"; the decision line says the figure. |
| Minor: arrow left alone at the row's edge | **Fixed in code, not seen** | `ProfileHeader.tsx DecisionLinkWords`; `FamilyDetail.tsx` bills links. |
| Minor: names split after "Owing:" | **Fixed in code** | `OwingNames.tsx` (inline-block per name); only a single name is captured (c1-admin-home-1024 y 482). |
| Minor: access-card search `autoFocus` | **Fixed in code** | `StudentAccessManager.tsx:198-212, 229`. |
| Minor: phone top bar repeats the record name | **Not fixed** | c1-class-390 y 8-70; c4adm-free-place-390 y 8-47. |
| Carried: payments do not refresh the home's balances | **Partly** | The two family dialogs now do. `RecordedPaymentManager.tsx:283-285, 360-362` (cited in R7), `RecordPaymentDialog.tsx:150-151, 176-177`, `QuickPayPanel.tsx:235-236` and `BatchPaymentDialog.tsx:160` still do not (Minor H7). |
| Carried: `Classes.tsx` way back | **Fixed** | `backState(cameFrom)` (`Classes.tsx:51-53`). |
| Carried: one filled button per row on requests | **Fixed** (residue Minor R2) | admin-requests-1280 y 446 filled, y 515 outline. |
| Carried: approvals `pt-4` | **Fixed in code** | `AutomationTab.tsx Group` `pb-3`; not captured. |
| Carried: menu label vs page title (Reception) | **Fixed** | c1ops-reception-1280 y 30 / 190 / 713. |
| Carried: Install row as the browser's grey bar | **Fixed** (light; dark not captured) | `PWAInstallButton.tsx INSTALL_THEME`; every R8 capture. |
| Carried: current menu entry never scrolled into view | **Fixed** (residue Minor N6) | `Layout.tsx:99-111`; c1ops-reception-1280. |
| Carried: floating tools button over content | **Fixed where captured** | Now a tab at the right edge (x 992-1024 at 1024, x 1248-1280 at 1280, x 423-455 at 390), off the content. 768 and 200 % were not captured again. |
| Carried: sign-out keeps `hec.directory.*`; `RowItem` history state; reachability `sub=users`; `UnderlineTabs` edge cue; `Section` squeeze at 375; `listUsers`; payroll on every home arrival; no `src/lib/date.ts` | **Not fixed** | `returnPath.ts:101` (cleared nowhere); `grep -c sub=users` 0; `listUsers` three call sites; `useFinanceSummary.ts:63`; c1-class-390 "Lead" (y 515), c4adm-free-place-390 "Tuit" (y 829). |
| Process: builder claims not borne out (R7) | **Better** | C4-ADM.md's three rows on the class page, the title, one filled button and boxes as long as their lessons all hold. Its claim that step 4 "holds in the 25 px lane at 1024" holds for one icon only (Minor S5). |

## 4. New findings, most severe first

No Blocker.

**[Major S3] Schedule at 1024: the key and wrapping controls push today's lessons to the bottom edge of the window, and every lesson in the week shows as a number** - c4adm-week-2-1024 (1024 x 900):
- **What is on the first screen.** The grid's card starts at y 600, the key fills y 620-680, the day row y 700-800 ("2 lessons (1 / cancelled)" takes three lines), and "17:00" is half hidden under the day row (y 805). Today's lessons start at y 838 and are cut by the window's edge at y 900. All six boxes in view are numbers (Mon ①, Tue ② ③, Wed ①, Thu ② ③), so no class name appears on the grid; only the key says which class each number is.
- **The causes, in code.** The key sits above the scroll box (`TimeGridView.tsx:599-618`, about 85 px at 1024 because the names take two lines). It adds to controls that already stack at 1024: the view switch on its own row (y 334-382), the state chips on a second row (y 448-492), and the drag hint on a line of its own (y 566). The fit then falls back to `MIN_BOX` = 288 px (`:41`, `:492`), and the box runs past the window. A one-lane box shows a number too, because the name shares its row with the state icon (`:283-297`): in a 78 px box the name gets about 46 px, and "Starters" needs about 52.
- **Why it matters.** This is R6's Major S1 (today's 17:30 lessons at y 882 of 900) at a width R6 and R7 did not capture, now made worse by the key. 1024 is a common laptop and tablet-landscape width, and at 1024 x 768 no lesson is on the first screen at all. A week where every box is a number makes the admin look up the key for every lesson, which comes close to the "initials standing in for a name" that `docs/DESIGN_SYSTEM.md` s.13 rules out. The made-up names are longer than most real ones, so fewer boxes would be numbered with live data. The first-screen problem does not depend on the names.
- **Fix.**
  - (a) Below `xl`, put the view switch on the date row: the dates and the switch fit in 672 px. Put the state chips on the Class/Teacher row. Join the drag hint to the count line, or show it only from `xl`. (`PremiumCalendar.tsx`)
  - (b) Free the name from the icon: put the state icon on the times line, or in the box's top-right corner over the padding, so the name gets the box's full width. Then a one-lane "Starters Stars (Mon/Wed)" fits at 1024. (`TimeGridView.tsx:283-297`)
  - (c) Keep the key to one line where it can be: let the names run on one line that wraps between entries, as it already does at 1280.
  - (d) Capture week-2 and week-3 at 1024 x 768 and 1024 x 900, plus the week at 390 (the key sits above the phone's grid too). Check that today's first lesson is wholly on the first screen.
- **Files:** `calendar/TimeGridView.tsx`, `calendar/PremiumCalendar.tsx`, `calendar/CalendarFilters.tsx`.

**[Minor S4] A numbered box puts its number in the middle of the box, not at its top** - A `<button>` centres its content vertically. Boxes that show a name fill their height, so this never showed before. A box that shows only a number does not fill it: Tuesday's 17:30-19:00 ① sits at y 763-781 in a box from y 724 to 820 (c4adm-week-2-1280). Saturday's 18:00-19:30 ③ sits at y 812 in y 764-860 (c4adm-week-3-1280). In a time grid the top of a box is the start, so a number in the middle reads like an 18:15 start, and it sits at a different height from its neighbours. - Fix: top-align the button's content (`flex flex-col justify-start` on the button, or the short content in a `h-full` wrapper). - `TimeGridView.tsx:224-280`.

**[Minor S5] At the tightest step nothing makes sure the number and the state icons fit; what does not fit is clipped** - At step 4 the fitting stops (`TimeGridView.tsx:145` returns at `fit === 4`), and the box is `overflow-hidden` (`:248`). Take a lesson in a three-lane slot at 1024: the lane is about 24 px wide, leaving about 17 px inside. The number (16 px), the ⊘ (12 px) and the timer (12 px) then wrap into three rows, 42 px in a 30 px box, so the wrong-length timer is cut off. Week-3's Saturday ① is that lesson: cancelled and the wrong length (c4adm-week-3-1280 shows both icons in its 37 px lane). A two-digit number (about 21 px) is clipped at its right edge, and "12" can read as "1". The comment "The state icons are shown at every step" (`:75`) is therefore not true. Not captured: week-3 was not taken at 1024. - Why: the timer is how "1 wrong length" is found on the grid, and a cut number sends the admin to the wrong class in the key. - Fix: at step 4, draw one state glyph by priority (cancelled, then wrong length, then register) and leave the rest to the box's accessible name. Let a two-digit number use the rail's 3 px and a tighter font (`tracking-tighter`), or shrink it. Add a test case for a 24 px lane with two icons and the number "12".

**[Minor S6] The day row breaks inside its bracket, and a time line starts with a dot** - The day row breaks as "2 lessons (1" / "cancelled)" (c4adm-week-2-1280 Tue y 615-632; c4adm-week-2-1024 y 772-789), and as "5 lessons (1" / "cancelled)" (c4adm-week-3-1280 Sat y 667-684). Separately, "· 2 marked" starts its own line under "17:30–19:00" (c4adm-week-2-1280 Mon y 788; c1-schedule-week-1440 y 788). - Fix: `dayCountWords` returns the count and the bracket as two parts, and the bracket is `whitespace-nowrap`, so it moves to the next line whole (`TimeGridView.tsx:675`, `lessonCount.ts`). Write "2 marked" as its own part with no leading dot, or keep the dot at the end of the time span (`TimeGridView.tsx:314-331`).

**[Minor S7] On a phone, ⊞ alone means "List" on the class page and "Month" on the Schedule** - C4 made the class page's view buttons icon-only below `sm`. Its List button is `LayoutGrid` (⊞) and its Month button is `CalendarDays` (`ClassCalendarEnhanced.tsx:331-352`; c1-class-390 x 334-423, y 600-645). The Schedule's Month is `Grid3X3` and its List is `List` (`PremiumCalendar.tsx:155-159`). With the words gone, the icon is the whole meaning, and it means the opposite on the next page. - Fix: use the Schedule's icons (List = `List`, Month = `Grid3X3`), or keep the words and shorten them ("List" / "Month" each fit in 60 px at 375).

**[Minor S8] A key number changes with the window's width** - At 1024, Starters Stars is ① and Movers Sparks ② (c4adm-week-2-1024 y 646). At 1280, Movers Sparks is ① (c4adm-week-2-1280 y 513). In week-3 at 1280, Starters Stars is ③ on Saturday while Monday shows its name. Numbers are given only to boxes that are short at this width (`TimeGridView.tsx:418-433`), so "1" is a different class on a different screen. - Fix: number classes in one stable order for the period (by first lesson time across the week, or by name), whether or not their box is short, and list in the key only those shown as numbers.

**[Minor H5] Home below 1280: Today now comes after every decision** - `stackBelow="xl"` (`OverviewTab.tsx`) sends Today below the whole "Needs a decision" list at 1024-1279. Neither 1024 capture reaches it, and the intro's "3 lessons today" offers no way down (c4adm-home-register-1024 y 244). The container query added in the same change already handles a narrow column: at 1024 the side column would be about 208 px, under 20rem, so it would get the time-above layout that reads well at 1280. - Fix: keep the columns side by side from `lg` and rely on the container query. Or keep the stack and make "3 lessons today" a link to `#today` that moves focus to the Today heading.

**[Minor H6] The home says "Register not taken" after the register is saved** - `useTodayAgenda` keeps `["today-agenda", today]` for two minutes (`TodayAgenda.tsx:51`, `staleTime: 2 * 60 * 1000`), and nothing invalidates it (`grep today-agenda src`: one hit). `AttendanceDrawer.tsx:352-358` invalidates `calendar-sessions` and the teacher's day keys, not the home's. The home's own path is "Register not taken" → `/schedule?session=` → save → back. On return the home shows the cached answer without asking again, so the register still reads "not taken". - Why: the one call to action on that row stays up after it was done. The admin may take the register twice, or think the save failed. - Fix: invalidate `["today-agenda"]` in the register save's `onSuccess`, or give `useTodayAgenda` the balances' `FRESH_ON_RETURN` (`refetchOnMount: "always"`).

**[Minor H7] Single payments still leave the balances stale** - Not every payment path refreshes the balances; see the table in section 3 for the files. The family page reads the balances with a 30 s stale time (`AdminAlerts.tsx:102-114`, `everyMount: false`). So after a single child's payment, its "Needs a decision" balance can show the old figure for up to half a minute, with no "Checking again". - Fix: one helper, e.g. `invalidateAfterPayment(queryClient)` covering `admin-balances-to-check`, `admin-alerts-queues` and the tuition keys, called from every payment success path.

**[Minor P3] An ended enrolment's "class fee" is today's fee** - `SessionRate` takes `classOf(enrollment)?.session_rate_vnd` for every row, Ended included (`StudentOverviewTab.tsx` `SessionRate` callers). `classes.session_rate_vnd` is "the fee now, a mirror" (`supabase/functions/_lib/class-fee.ts:12`), while lessons are priced at the fee in force on their date (`class_fee_history`, shown on `ClassFeeHistory.tsx`). After a fee change, an enrolment that ended earlier shows the new fee labelled "class fee". - Why: a money figure the data does not support, on the record the admin quotes to parents. - Fix: for an Ended row, show the fee in force on the enrolment's last day (`class_fee_on`, or the history rows `ClassFeeHistory` already reads), or label it "class fee now". In-class rows are right as they are.

**[Minor P4] The profile's class facts are too narrow at 1280** - Four columns of about 127 px (`StudentOverviewTab.tsx:265`, `xl:grid-cols-4`) break "Thầy Phạm Văn / Sơn" (c4adm-own-rate-1280 y 876-900), "Oxford Discover / 2nd edition, Level / 1" and the new label "Session rate (class / fee)" (c4adm-class-fee-1280 y 785-836, 888). An own rate's value ("250.000 ₫ (this child's own rate; class fee 300.000 ₫)") will wrap to four lines there. - Fix: `xl:grid-cols-3`. Shorten the label to "Session rate" and put "class fee" in the value's quiet note, as the Ended table does.

**[Minor R2] The one filled "Approve and enrol" goes to the newest request** - The list is newest first (`EnrollmentRequestsManager.tsx:210-215`). The 29 Nov request gets the filled button, while the 26 Nov one has waited longer (admin-requests-1280 y 446 / 515). A single primary on one row reads as "approve this one". - Fix: list the longest-waiting first and give it the primary, or make every row's buttons the same weight, since no one row is the page's single step.

**[Minor R3] The tablist name and the page title differ** - The h1 is now "Reception TV", but the tablist keeps the accessible name "Reception display" so that a test still passes (C4-ADM.md; `ReceptionTab.tsx`). A screen-reader user hears two names for one page. - Fix: rename the tablist "Reception TV" and update `scripts/finance-reception-navigation.test.mjs`.

**[Minor N6] The menu scrolls to the current entry but leaves it partly under the footer** - In c1ops-reception-1280 the "Reception TV" highlight runs y 691-736, and the footer's top border is at y 728. The effect measures once per route (`Layout.tsx:99-111`). The footer grows afterwards when the signed-in name arrives and wraps to two lines ("Cô Nguyễn Thị Lan / (admin)"). - Fix: also re-run on a `ResizeObserver` of the nav, and give menu entries a `scroll-margin` so the measure includes the 8 px. Or scroll the entry to the middle of the menu.

**[Minor, code] `StatusBadge` keeps a label whole only up to 18 characters** - `SHORT_LABEL = 18` (`aurelia/StatusBadge.tsx`). "Register not taken" is exactly 18, so the next state word one letter longer is R7's three-line pill again, and the rule is invisible to whoever writes it. - Fix: keep every plain-text label on one line by default, with a `wrap` opt-in for the long sentences the builder listed, or wrap only labels of more than one clause.

**[Process] Captures that do not show what they were taken for** -
- The three P2 captures stop above the session rate.
- Both 1024 home captures stop above Today.
- c4adm-day-3-1280 opens at 09:00, so the three overlapping lessons (18:00) are not in view, though the key above names one.
- Week-3 was not taken at 1024 or 1440.
- `c1-schedule-week-1280` is the same file as `c4adm-week-2-1280`.
- Not captured: the family page, more than one owing name, approvals, Level Defence, access cards, the Schedule at 390, any dark mode, and the "Go to Sync lessons" hidden state.

To capture below the fold, take a full-page capture or scroll to the element first (for example the Overview's "Session rate" Fact, or `aside[aria-label=Today]`).

## 5. Genuinely good: keep

- A box as tall as its lesson, a name whole or not at all, fitted step by step before the first paint, and restarted from a signature so a stale step never applies. The accessible name starts with what the box shows ("1, 17:30, …").
- The "↑ 15:00" / "↑ 2 earlier" cue: it re-renders only when the set of lessons above changes, jumps instantly at every motion level, and moves focus to the lesson.
- The home's Today rows laid out by the list's own width (a container query), not the window's.
- The rate rule worded as the owner writes it ("own rate", "Free place", "class fee"), with nothing priced in the browser. The new column joins the existing read rather than adding a query.
- The menu that keeps the current entry in view, and the tools button moved to the edge.
- "Go to Sync lessons", hidden while the tool is on screen but keeping its room, so nothing moves.

## 6. Could not judge

- Motion: reduced motion was forced in every shot; all motion is judged from code.
- The session rate on screen (P2), Today at 1024, three overlapping lessons in the day view, week-3 at 1024 and 1440, the Schedule at 390 with the key, the family page, approvals, Level Defence, access cards, the Feedback press, dark mode, 768 and 200 %, screen-reader output.
- Whether Tailwind emits `[@container(min-width:20rem)]:` and `[container-type:inline-size]` (C4-ADM "Needs the lead" 2). The 1280 capture shows the narrow layout, which is also the fallback, so it proves nothing either way. A capture at 1440 or of the stacked 1024 list would settle it.
- How many live classes would be numbered at 1024 with real names, and how many live enrolments have an Ended row priced before a fee change (Minor P3's reach).

## 7. What would raise each score to its bar

- **Home (95):** H6 (the register badge refreshed after a save), H5 (Today beside the decisions from `lg`, or a link to it), H7 (every payment path), a payroll-free "Collected", an h1 that names the page's job, and dark mode captured. Visual and Functional need to reach 5, which needs a capture of Today at 1024 and 1440 after a lesson ends.
- **Directories and profiles (90):** P3 (the fee charged then on Ended rows), P4 (three columns, and the own-rate value seen in a capture), `RowItem` state, one-user lookup instead of `listUsers`, and captures of the family page at 390 and 1280.
- **Class and Schedule (90):** S3 (1024's first screen, names in one-lane boxes), S4 (numbers at the top of the box), S5 (nothing clipped at step 4), S6, S7, S8, the tab-strip edge cue, and captures at 1024 x 768, 1024 x 900 and 390.
- **Reception and tools (90):** R2, R3, the reachability case, a shared date helper, and captures of approvals, Level Defence and Reception at 390.
- **Navigation (90):** N6, a phone top bar that does not repeat the h1, the shell items carried since R4, and the Install control seen in dark mode.
