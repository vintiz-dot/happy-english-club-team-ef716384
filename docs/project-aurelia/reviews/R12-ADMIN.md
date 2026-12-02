# R12-ADMIN: independent review of the administrator portal after corrective round C8

Reviewer: independent (built nothing here, wrote none of R1-R11).
Code: worktree `aurelia-cont` at HEAD `95c7d245`; candidate `20e68685` (deployed at 85532396.happy-class-mate.pages.dev, not opened: the captures and the code are the evidence). C8 read as `git log --first-parent 4677a6ca..20e68685`:
- the admin merge `b6a22604` (`aurelia/c8-adm`, 17 files: `gridLayout.ts` +126, `TimeGridView.tsx` +145/-, `PointsBreakdownChart.tsx` rewritten, new `lib/pointsBreakdown.ts`, StudentOverviewTab, FamilyDetail, OverviewTab, ReceptionTab, EnrollmentManager, EnrollmentRequestsManager, suite `schedule-grid-c8adm.test.mjs`, preview `screens/c8adm.ts`);
- the lead's `58633df9` (Thead sticks to its own scroll box inside one, below `--hec-sticky-top` only on the page; toasts at the top; UnderlineTabs watches every tab), `ed4e8d57` (EmptyState `icon`), `a2cfa2d5` (integration).

Builder's note `status/C8-ADM.md` checked against code and captures, not trusted (section 3).
Screenshots: `aurelia-cont-shots/r12/admin/*.png` (13 files, 08:52-09:04 on 2 Dec; made-up data, reduced motion forced; the 390 captures are a 390 px phone in a 520 x 864 frame), compared with `r11/admin` and `r10/admin`. Small text and edges read from crops enlarged with ffmpeg in my scratchpad. Nothing was built, type-checked, served, tested or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

Capture notes (details in section 4, Process):
- New and useful: the four states of "Points and rankings", both scroll-box tables with their heads pinned, the Schedule's first screen at 1024 x 768 and 1280 x 720, the phone after a page scroll.
- `schedule-scrolled-1024x768.png` does NOT show what an admin sees after a page scroll. Its box is about 547 px and shows 13:00-19:48; production's box at that size is 691 px (10:57-20:00). The preview's lift moved the box's `getBoundingClientRect().top`, and a re-fit after the lift took the first-screen branch (Process P-1).
- `home-today-1280.png` does not show Today. It shows the end of "Needs a decision", "The school's figures" and "Points".
- Not captured: the Ended table at 1280 (P7), the home at 1024 x 900 (H9) and at 1440 (the 7-5 split), any dark capture, the family page's top, the class page, Reception, approvals, Level Defence, access cards, the List view.

## 1. Verdict

- Admin home: **91/100 - NEEDS REFINEMENT** (R11 90; bar 95)
- Directories and profiles (student, teacher, family): **88/100 - NEEDS REFINEMENT** (R11 80; bar 90)
- Class workspace, Schedule and session dialogs: **88/100 - NEEDS REFINEMENT** (R11 82; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **88/100 - NEEDS REFINEMENT** (R11 85; bar 90)
- Admin navigation: **92/100 - PASS** (R11 89; bar 90)

C8 fixed all three of R11's Majors, and two of them are seen:
- **N11 (seen).** Both scroll-box heads sit at their box's top over scrolled rows: the audit log (audit-log-head-1280, head y 77-120) and the family's "Add a child" (family-add-child-head-1280, head y 77-120).
- **P8 (seen).** "Points and rankings" is on the system in four states. Loading is a skeleton with no spinner. Empty reads "No points in December 2026". A failed read is an ErrorState with Try again, never a 0. Loaded shows Stats for every kind and the running total in a ChartFrame, with no recharts animation.
- **S15 (fixed in code, partly seen).** On short windows the box is now the window under the bar (schedule-first-1024x768, schedule-first-1280x720: the box runs past the window). On the phone after a scroll it holds 10.7 hours (schedule-390-scrolled, y 60-828). The desktop "after a scroll" capture is not faithful, so the 9 hours at 1024 x 768 are proven by code only.

No Blocker. One new Major, caused by S15's fix:
- **S18.** Once a page scroll brings the window-sized box under the bar (the scroll the fix needs), the key of numbered boxes is off-screen. The geometry guarantees it: the box leaves 16 px of the window, and the key is 25-50 px tall. At 1024 x 768, five of the nine visible lessons are bare "1" / "2" boxes; on the phone, three.

The builder's stated trade-off is acceptable in direction (Minor S17). A porthole of the right two hours (R11) became a full window of the week after one scroll. The cost:
- the first screen at 1024 x 768 and 1280 x 720 now shows two empty late-morning hours where R11 showed today's 17:30 lessons;
- nothing on that screen says the lessons are below.

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The only home capture (home-today-1280) misses its subject: it shows the last decision row ("Unread reception feedback 2 Review", y 60-130), "The school's figures" (y 180-600) and "Points" (y 640-900). Today is not in it. The 7-5 split shows only indirectly: the decision row spans x 288-810, 7/12 of the 928 px column. The 1440 case it was made for (a long class name over three lines) and H9 at 1024 are still unseen. Nothing seen is wrong: Collected's sentence, the four counts and their links are clean. |
| Information hierarchy | 15 | 5 | 15 | Unchanged: the one decision first, then the list, with Today beside it from 1280. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. H5's scroll is smooth only at motion "full" (`OverviewTab.tsx`). Money is never animated. |
| Functional completeness | 15 | 5 | 15 | Unchanged and complete. Collected says what it counts ("Recorded on December 2026's bills: 40% of the 6.000.000 ₫ billed"). |
| Navigation (home links) | 10 | 5 | 10 | "See students / teachers / classes / the schedule →" and "Open Finance →" (home-today-1280 y 367, 571). |
| Responsive | 8 | 5 | 8 | Unchanged. |
| Accessibility | 7 | 5 | 7 | The carried item is fixed in code. The h1 says the page's job to a screen reader ("Good morning" plus an sr-only ". The school today", `OverviewTab.tsx:184-190`). The eye still reads the greeting, with the date and the sentence. |
| Performance (code) | 5 | 4 | 4 | `calculate-payroll` still runs on every arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | Carried: the lead's emphasis is brass, "Needs a decision" on the profiles is warn. |
| **Total** | | | **91.0** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | P8 is fixed and seen: sentence case, Stats on the section's own rhythm, the chart in `ChartFrame` with token colours (points-1280 y 75-820), and the month picker on one line with a visible "Month" label at 1280 and 390 (points-1280 y 160-204; student-ended-390 y 511-555). Not a 5, because of residues (Minor P9): Penalty alone on a second row of Stats (points-1280 y 393-500, x 445-890 empty beside it); a categorical time axis; the month's last step drawn as a vertical line at the chart's edge, with the fill ending at 23 while Total says 31. Also the class name (h3), "Running total" (h4) and the board's "Leaderboard" (h2) are all one size (`text-hec-h2`). P7 is fixed in code but not captured. |
| Information hierarchy | 15 | 5 | 15 | Each class block reads: the class, the month, the figures, the running total, the board. |
| Animation and interaction (code) | 15 | 4 | 12 | P8's motion is right. `isAnimationActive={false}`; the chart enters once per page load through `DataReveal` with an id (full: clip and fade; calm: fade; off: at once), and a month change shows at once (`PointsBreakdownChart.tsx:175-202`, `fx/DataReveal.tsx:80-128`). The figures do not count. Nothing else on the profile moves. |
| Functional completeness | 15 | 5 | 15 | A failed read is said, never 0 (points-failed-1280 y 228-328: "The points could not be loaded / No total is shown for December 2026 until they load", Try again). Empty is worded (points-empty-1280 y 252-356). The family's "Add a child" head no longer covers rows (family-add-child-head-1280). FamilyDetail's phone rows go through RowItem's own `to` and `state` (`FamilyDetail.tsx:568-575`). Wart: one failure, two Try agains (Minor P9). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. Crumbs "Students > Nguyễn Hoàng Phương Thảo Nguyên" and "Families > Gia đình Trần Nguyễn Bảo Ngọc Châu", one current page. |
| Responsive | 8 | 4 | 6.4 | The month picker's wrap is fixed at 390. The Stats run two to a row there (student-ended-390 y 579-830). N7 is carried: the tools tab still starts 12 px inside the 423 px column edge (x 411-455, y 772-828). |
| Accessibility | 7 | 4 | 5.6 | The block is right in code: loading is `role="status"` "Loading points"; the Month label is a real `<label htmlFor>`; the chart's summary is spoken; the block's headings are h4 under the class's h3. But the board under it opens with an **h2** "Leaderboard" (`ClassLeaderboardShared.tsx:279`), nested inside the h3 class block of the h2 "Points and rankings". The heading outline breaks once per class (Minor P10). |
| Performance | 5 | 4 | 4 | Unchanged: each class block still reads every month's rows to list the month names (`PointsBreakdownChart.tsx:101-123`), and `listUsers` runs for one e-mail. |
| Design consistency | 5 | 4 | 4 | The block now uses `Stat`, `ChartFrame`, `chartTheme()`, `EmptyState` and `ErrorState`, and FamilyDetail's copied stretch is gone. Left: the board beside it is a card with a trophy icon and its own month picker, which does not follow the block's (points-1280 y 838-900 beside y 160-204). The phone Ended row says From / To; the desktop table says "x to y". |
| **Total** | | | **88.0** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The phone after a scroll is clean: the box sits under the header with the day row (y 60-136), 09:00-19:40 in one view, today's lessons whole (schedule-390-scrolled y 689-785), and no cue band. 1440 x 900 is unchanged from R11 (week2-1440: 14:53 at the top, the 15:00 boxes y 612-675, today's 17:30 y 771-867). Left: S16's band still runs under every day when one day has an earlier lesson (week2-1440 y 578-600, empty under six columns); the first screen at 1024 x 768 and 1280 x 720 ends on two empty hours of grid (S17). |
| Information hierarchy | 15 | 4 | 12 | Better after one scroll, worse on the first screen. At 1024 x 768, R11 showed this week's 17:30 lessons and the key at y 480-747 (r11 week2-1024x768). R12 shows 10:55-12:53 empty under the day row (schedule-first-1024x768 y 643-768; S17). After the scroll the week is there, but the key of numbered boxes is not (Major S18). |
| Animation and interaction (code) | 15 | 4 | 12 | Nothing animates. A window-sized box is set as a style before paint (`TimeGridView.tsx:726-760`); the cue's hover is a colour change. No jump on scroll: `fit` never runs on scroll. |
| Functional completeness | 15 | 5 | 15 | The box is no longer a porthole: `gridBoxHeight` sizes it to the window when the first screen cannot hold the day row and four hours (`gridLayout.ts:141-150`). The cue's press area is 44 px, reaching up into its own day's button with the count kept above it (`TimeGridView.tsx:1034-1058`). The opening rule is unchanged and swept from 380 to 900 px (`schedule-grid-c8adm.test.mjs`). |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | S15 seen on the phone (10.7 hours, was 2.1). The phone's first screen was not captured: by the same rule it shows the day row and the axis's first five empty hours. The phone's cue line still spans every column for a week longer than the view (not done, said in C8-ADM). |
| Accessibility | 7 | 5 | 7 | The cue meets 44 px; its ring is drawn round the pill (`group-focus-visible:outline`); a numbered box keeps its class in `aria-label` and `title` (`TimeGridView.tsx:354-356`). |
| Performance | 5 | 5 | 5 | `windowBoxHeight` is a bounded walk (2 px steps from the window height down to the four-hour floor). It runs only when the box is sized, and for the preview's week it stops at the first step. |
| Design consistency | 5 | 5 | 5 | Unchanged. |
| **Total** | | | **88.4 = 88** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The audit log is captured for the first time (audit-log-head-1280). Its head sits right, but each row's "View" is drawn 12 px below the row's other text (y 134 vs 122, 203 vs 191), and the timestamps are written the device's way, "12/2/2026, 7:27:34 AM" (Minor D1). Reception's strip is fixed in code ("On the screen 1 item", `ReceptionTab.tsx:266-271`) and not captured. |
| Information hierarchy | 15 | 5 | 15 | Unchanged. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | N11 is fixed and seen: the log's head is pinned at its 600 px box's top over rows scrolled 160 px (audit-log-head-1280 y 77-120). Approving a request, starting an enrolment and ending one now stamp Hanoi's day (`todayKey()`, `EnrollmentRequestsManager.tsx:166`, `EnrollmentManager.tsx:153, 224`), not UTC's yesterday before 07:00. The guarded path is unchanged. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged ("Home > Data"). |
| Responsive | 8 | 4 | 6.4 | Reception and requests at 390: third round uncaptured. |
| Accessibility | 7 | 4 | 5.6 | Unchanged. |
| Performance | 5 | 4 | 4 | Unchanged. |
| Design consistency | 5 | 4 | 4 | The count grammar is fixed (code). The date-time is now written three ways in this area: `toLocaleString()` in the log (`DataTab.tsx:671, 698`), `whenOf` in ForensicPaymentTrail (`:72`), and `toLocaleDateString("en-GB", ...)` in requests (`EnrollmentRequestsManager.tsx:27`). |
| **Total** | | | **88.0** | |

### 2.5 Admin navigation

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 5 | 20 | The fade at the menu's foot is in every desktop capture (week2-1440 "Voices" y 715-735; home-today-1280; points-*-1280). Crumbs: one current page. |
| Information hierarchy | 15 | 5 | 15 | Credited on code, as in R11. N9 is still keyed on the id's shape. |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. The toasts' move to the top is a position change only (`ui/sonner.tsx:20-26`). |
| Functional completeness | 15 | 5 | 15 | N11's scoping, as R11 asked. `Thead` asks once on mount whether a box between it and the page scrolls by itself. If one does, it sticks to that box's top; on the page, it sticks below `--hec-sticky-top` (`DataTable.tsx:58-97`). Seen in two boxes. The ledger is the student portal's and not captured. |
| Navigation and discoverability | 10 | 5 | 10 | Unchanged. |
| Responsive | 8 | 4 | 6.4 | N7 is not fixed: the 44 px tools tab covers the column's last 12 px at 390 (student-ended-390; schedule-390-scrolled, over the grid's right edge at y 772-828). |
| Accessibility | 7 | 4 | 5.6 | N12 is not fixed (`Layout.tsx:108-124, 425` unchanged): a keyboard-focused entry scrolls in under the faded band, and the fade is not re-checked after a group folds. |
| Performance | 5 | 4 | 4 | One `getComputedStyle` walk per `Thead` mount (49 uses): cheap. |
| Design consistency | 5 | 4 | 4 | Carried: the tab strip's edge shade is still passed by hand, not built into `UnderlineTabs`. |
| **Total** | | | **92.0** | |

## 3. R11 findings: state now

| R11 finding | State | Evidence |
|---|---|---|
| **Major S15** the week grid a 240 px porthole on short windows and phones | **Fixed in code; partly seen** | `gridBoxHeight` / `windowBoxHeight` (`gridLayout.ts:141-191`), used by `fit` (`TimeGridView.tsx:726-760`). Seen: the box sized to the window at 1024 x 768 and 1280 x 720 (schedule-first-*: it runs past the window), and 10.7 hours on the phone after a scroll (schedule-390-scrolled y 60-828). Not seen: the desktop box after a real scroll (Process P-1), and 1280 x 800 / 1366 x 650. Not done: the phone's cue line per column in view. Costs: Major S18, Minor S17. |
| **Major N11** sticky heads pushed 61 px down inside their own scroll boxes | **Fixed, seen** (lead, `58633df9`) | audit-log-head-1280 and family-add-child-head-1280: head y 77-120 at the box's top, rows scrolled under it. `insideScrollBox` (`DataTable.tsx:58-66`). Still no test, though R10 and R11 both asked for one (section 4, code quality). |
| **Major P8** "Points and rankings" a legacy block; a failed read shown as 0 | **Fixed, seen** (residue Minor P9) | Four states in points-1280 / -loading / -failed / -empty. `PointsBreakdownChart.tsx:135-208`; `lib/pointsBreakdown.ts`. |
| Minor P7 an Ended date broken over two lines at 1280 | **Fixed in code, not seen** | `StudentOverviewTab.tsx:457-464` (each date `whitespace-nowrap`, the break before "to"). No r12 capture of the table at 1280: `c7adm-student-ended` is listed in C8-ADM's table but not in `r12/admin`. |
| Minor S16 the cue a 28 px target; its line an empty band under the other days | **Partly fixed** | Target: 44 px from the line's bottom up, the count above it (`TimeGridView.tsx:1034-1058`); invisible by nature, judged from code. Band: unchanged (week2-1440 y 578-600, empty under Mon-Fri and Sun). |
| Minor N12 the menu's fade hides a focused entry, and goes stale after a fold | **Not fixed** | `Layout.tsx:108-124, 425`, unchanged in C8. |
| Minor N7 tools tab over the column at 390 | **Not fixed** | student-ended-390 x 411-423, y 772-828. |
| Minor N9 phone top bar keyed on the id's shape | **Not fixed** | `Layout.tsx:211-214`. student-ended-390 still shows the child's name over two lines in the bar (y 8-47; the preview's ids are not UUID-shaped). |
| Carried: edge shade not in `UnderlineTabs` | **Not fixed** | |
| Carried: FamilyDetail's copied stretch | **Fixed in code** | `FamilyDetail.tsx:568-575`; `ROW_LINK_STRETCH` and `ROW_HOVER` deleted. |
| Carried: the h1 "Good morning" | **Fixed in code** | `OverviewTab.tsx:184-190` (screen-reader only). |
| Carried: Reception's two count grammars | **Fixed in code, not seen** | `ReceptionTab.tsx:266-271`. |
| Home: Today's long name over three lines at 1440 | **Fixed in code, not seen** | `ratio="7-5"` (`OverviewTab.tsx:210`). home-today-1280 does not show Today. |
| Minor H9 leading of the opening sentence below 1280 | **Not seen** (third round) | |
| Carried: payroll on every home arrival; `whenOf`; `formatVND` strings in RowItem `numeric` | **Not fixed** | `useFinanceSummary.ts:63`; `ForensicPaymentTrail.tsx:72`; the finance files R11 named. |
| Code quality: the opening's stale "cue's band" clause | **Fixed** | `TimeGridView.tsx:611-614`. |
| Code quality: suites assert source text | **Not fixed, grown** | `schedule-grid-c8adm.test.mjs:248-254` (regexes over `TimeGridView.tsx`), `:337-338` (over the preview file). |
| Process: captures that miss their subject | **Partly fixed** | New captures of the points states and both scroll boxes are on target. But home-today-1280 misses Today, and schedule-scrolled-1024x768 is not what production shows (P-1). |

C8-ADM's claims against the evidence:
- **Borne out:**
  - P8's four states, worded as claimed, no spinner, no 0.
  - The month picker on one line, with a "Month" label.
  - The box sized to the window at 1024 x 768 and 1280 x 720.
  - 1440 x 900 unchanged.
  - About eleven hours on the phone after a scroll (10.7 seen).
  - No cue line on the phone for this week.
  - The heads pinned at their boxes' tops (the lead's).
  - Enrolment days on Hanoi's day (code).
- **Not borne out by any capture:**
  - "1024 x 768: 9 h once scrolled". The only capture shows 6.7 hours, and it is an artefact (P-1). The code gives 691 px and about 9 hours: right by code, unseen.
  - 1280 x 800 and 1366 x 650.
  - P7 at 1280.
  - The 7-5 split at 1440 and H9 at 1024.
  - Reception's strip.
- **Understated:**
  - The trade-off note says today's lessons "come into view with the first page scroll". It does not say the first screen now shows empty late-morning hours where R11 showed those lessons (S17).
  - It does not say the key of numbered boxes leaves the screen with that same scroll (S18). The window-sized box makes the key off-screen whenever the whole box is on screen.
- **Partly claimed:** S16 lists the target only; the band R11 named with it is unchanged.

## 4. New findings, most severe first

No Blocker.

**[Major S18] With the box sized to the window, the key of numbered boxes is off-screen whenever the whole box is on screen**

Evidence:
- The key ("Numbered boxes: 1 Starters Stars (Mon/Wed) / 2 Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao ...") is drawn ABOVE the grid's scroll box, outside it (`TimeGridView.tsx:925-945`, then the box at `:946-952`).
- In window mode the box is `innerHeight - stickyTop - 16` (`gridLayout.ts:149`). That leaves 16 px of the window for anything above the box. The key is about 25 px (one line, 1280) to 50 px (two lines, 1024 and the phone) plus its 16 px of margin and padding.
- So once the page is scrolled far enough to see the box whole, which is what S15's fix asks the admin to do, the key is always above the window.
- schedule-scrolled-1024x768:
  - only the key's second line shows (y 67), and only because this capture's box sits 23 px lower than intended (P-1);
  - Mon "1" and "2" (x 362-440, y 484-578), Wed "1" and "2" (x 528-608) and Fri "2" (x 697-775, y 516-546) are bare numbers;
  - that is five of the nine lessons in view.
- schedule-390-scrolled: no key at all; Wed "1" and "2" (x 165-273, y 689-785) and Fri's "2" (x 390-413) are bare numbers.
- R11's first screens kept the key right above the porthole (r11 week2-1024x768 y 480-530; r11 schedule-390 y 366-445).

Why it matters:
- The class is the first thing a lesson box says. The numbering exists to honour "names never truncated", with the key as the other half of the bargain.
- After the scroll the redesign now requires, half the week reads as "1" and "2". A mouse user can hover for the `title`. On a phone or a touch laptop the only ways to learn the class are to scroll back up or to open each lesson.
- It is a regression of this round, invisible in the builder's own capture because of P-1.

Fix (`TimeGridView.tsx`):
- Move the key inside the scroll box, as the first child of the sticky header block. The day row is `sticky top-0 z-40` (`:960`), so wrap the key and the day row in one sticky container. The key then stays with the day names at every scroll.
- Count its height in `dayRow`, which `fit` measures from `dayRowRef` (`:734-736`), so the four-hour floor and the opening stay right.
- To keep it small: one line, the entries scrolling sideways on a phone, `text-hec-caption`.
- Alternatively, keep the key where it is and reserve its height in `gridBoxHeight`'s window branch (`viewport - stickyTop - keyHeight - BOX_GAP`). That costs one line of grid instead of the key.
- Capture: c8adm-schedule-week-scrolled at 1024 x 768 after a real page scroll (P-1), with every numbered box's class readable on the same screen.

**[Minor S17] On a 768 px laptop and at 1280 x 720 the first screen now shows two empty late-morning hours of grid, and nothing says today's lessons are below**

Evidence:
- schedule-first-1024x768: day row y 531-643, then "11:00" (y 657) and "12:00" (y 721), empty, to the window's edge. The box opens at about 10:55 for its whole 691 px, as C8-ADM says.
- schedule-first-1280x720: hours from y 618, "12:00" (y 655), "13:00" (y 717), empty.
- R11's capture at the same size and data showed today's 17:30 lessons and the key on the first screen (r11 week2-1024x768 y 651-747).

Why it matters:
- The trade-off is acceptable in direction: after one scroll the admin gets the week, not two hours.
- But the first screen's slice of grid is now dead space that reads as "nothing this morning". The day counts and the "1 register not marked" chip above it are the first screen's only answer.

Fix (`TimeGridView.tsx`, the cue line already exists for "earlier"):
- In window mode, while the box's bottom is below the window and today's first lesson lies below the window's edge, show a "↓ Today 17:30" pill in today's cue line, the same button pattern as "↑ 09:00".
- Pressing it scrolls the page so the box sits under the bar: `window.scrollTo({ top: docTop - stickyTop, behavior: motion level "full" && !reduced ? "smooth" : "auto" })`.
- Never scroll the page on arrival.
- Add a pure `belowWindowCue(firstScreenRoom, openingTop, todayFirstY)` in `gridLayout.ts` and a case in the c8adm suite.

**[Minor P9] Residue of the new points block: an orphan Stat, a categorical time axis whose last step is an edge, two retries for one failure**

Evidence:
- **Orphan.** `columns = Math.min(4, Math.max(2, kinds.length + 1))` (`PointsBreakdownChart.tsx:160`). With four kinds plus Total, the fifth Stat sits alone: points-1280, "Penalty −2" at y 393-500 with x 445-890 empty beside it.
- **Time axis.** `XAxis dataKey="label"` is categorical (`:186`). Days with points are equally spaced, whatever the gap: 1, 4, 8, 12 and 15 Dec at x 332, 467, 601, 736, 871. A month with points on 1, 2, 3 and 28 Dec would draw the 3rd-to-28th gap like one day.
- **Edge step.** `type="stepAfter"` ends at the last point (`:193-202`). The month's last change is a vertical line at the right edge, and the fill ends at the level before it. The crop of points-1280 (x 570-900, y 590-830) shows the rise from 23 to 31 at 15 Dec as an edge line, with the grey fill at 23. The eye reads "about 23" while Total says 31.
- **Two retries.** points-failed-1280 has "Other months could not be listed. Try again" (x 531-805, y 182) and the ErrorState's "Try again" (x 749-866, y 253-297) for one failed table. The big one refetches only the month's rows (`:145`), so the month list's message stays.
- **One heading size.** The class name (h3, `StudentOverviewTab.tsx:414`) and "Running total" (h4, `ChartFrame.tsx:91`) are both `text-hec-h2`.

Why it matters:
- "No comparison or trend the data does not support": a running total drawn on a category axis misstates the pace across the month.
- The edge step and the orphan are what a careful eye notices first in an otherwise good block.

Fix (`PointsBreakdownChart.tsx`, `lib/pointsBreakdown.ts`):
- A numeric day axis: `XAxis type="number" dataKey="d" domain={[1, lastDay]}`, where `lastDay` is today for this month and the month's last day otherwise. Ticks every 7 days, formatted with `dayLabel`.
- Have `runningTotalByDay` add a closing point at `lastDay`, so the last level runs on and is filled.
- Stats: `columns = kinds.length + 1 === 5 ? 3 : ...`, giving a 3 + 2 grid. Or give Total its own line above the kinds.
- The ErrorState's `onRetry` refetches both queries (`refetch(); refetchMonths();`), and the months line is hidden while the main ErrorState shows.
- Pass a smaller title size to `ChartFrame` inside a class block (a `size="sm"` prop drawing `text-hec-h3`), or drop "Running total" to a caption-style label.
- Add the cases to the suite that loads `pointsBreakdown.ts`.

**[Minor P10] The class board's "Leaderboard" is an h2 inside the h3 class block, so the profile's heading outline breaks once per class**

Evidence:
- `ClassLeaderboardShared.tsx:279`: `<h2 ...>Leaderboard</h2>`, rendered inside `StudentOverviewTab.tsx:412-422` under the class's h3, inside the Section's h2 "Points and rankings".
- points-1280 y 862-888: a card with a trophy icon, the h2 drawn at the same `text-hec-h2` as the class name. The board's own month picker (y 855-899) is independent of the block's (y 160-204).

Why it matters:
- A screen-reader user moving by headings meets "Leaderboard" as a sibling of "Points and rankings", and the next class's h3 lands under it.
- For the eye, a third heading at the same size in one class block, plus a second month picker that does not follow the first.

Fix:
- Give `ClassLeaderboardShared` a `headingAs` prop (default "h2", so the teacher pages are unchanged) and pass "h4" from `StudentOverviewTab.tsx:421`.
- Optionally, pass the block's `selectedMonth` to the board as its initial period.
- Read `src/components/leaderboard/AGENTS.md` first: it is the class board.

**[Minor D1] The audit log writes times the device's way, and its "View" sits 12 px below the row**

Evidence:
- audit-log-head-1280: "12/2/2026, 7:27:34 AM" (x 305-445, y 122 and every row). The cell is `new Date(log.occurred_at).toLocaleString()` (`DataTab.tsx:671`, and the phone row at `:698`). It follows the browser's locale and zone: month first and 12-hour here, day first on a vi-VN machine.
- The rest of the portal writes "2 Dec 2026" and 24-hour times ("17:30–19:00").
- "View" is at y 134 / 203 against the row's text at y 122 / 191. The `summary` is `flex min-h-hec-target items-center` (`:677`), so its word sits in the middle of 44 px while the other cells are top-aligned.

Why it matters:
- The audit log is the forensic record. "12/2" read by a Vietnamese admin is 12 February.
- A shifted "View" makes the rows look misregistered.

Fix:
- One shared helper in `src/lib/date.ts`, `dateTimeText(iso)` → "2 Dec 2026, 07:27" in Asia/Ho_Chi_Minh. Use it in both DataTab cells, in `ForensicPaymentTrail.tsx:72` (`whenOf`) and for `EnrollmentRequestsManager.tsx:27`'s `dateOf`.
- `summary`: `items-start` with `-mt-3 pt-3` (target kept, word on the row's line), or `align-top` on the Td with the summary `items-start`.

**[Process]**

- **P-1. `schedule-scrolled-1024x768.png` is not what an admin sees after a scroll.**
  - Evidence:
    - Its box is about 547 px (divider y 84 to the grid's end y 631) and shows 13:00 (y 196) to about 19:48.
    - The first-screen capture of the same week and size opens at about 10:55, in a box that runs past the window.
    - By the code, a real scroll changes nothing: `fit` does not run on scroll, and `docTop = rect.top + window.scrollY` stays 531. So production keeps the 691 px window box (10:57-20:00).
    - The 547 px box matches the first-screen branch: `round(0.7 × 768) = 538` (`gridLayout.ts:146`), plus the border.
  - Cause: the preview lifts `#root` (`c8adm.ts:154-160`). That moves the box's `getBoundingClientRect().top` while `window.scrollY` stays 0. Any re-fit after the lift (the calendar's ResizeObserver, `keySig`, `lessonsSig`) then sees a box about 84 px from the top with 668 px of room, and takes the first-screen branch.
  - Fix: for `c8adm-schedule-week-scrolled`, scroll the WINDOW (`window.scrollTo(0, docTop - stickyTop)`). Here the window's scroll is the subject, so the lift is the wrong tool. Before setting `data-preview-ready`, assert `data-box-mode="window"` and `offsetHeight === innerHeight - stickyTop - 16` (or windowBoxHeight's value).
- **P-2.** `home-today-1280.png` does not show Today. Lift to the Split's top (the `asideLabel="Today"` region), not past it.
- **P-3. Not in `r12/admin` though listed in C8-ADM's table:**
  - `c7adm-student-ended` at 1280 (P7);
  - `c7adm-home` at 1440 and 1024 x 900 (the 7-5 split, H9);
  - `c8adm-schedule-week` at 1280 x 800;
  - `c8adm-schedule-week-scrolled` at 1280 x 720, 1280 x 800 and 1366 x 650;
  - `c8adm-points` and `-failed` at 390;
  - `admin-reception`.
  - No dark capture at all this round.
- **P-4. The fixtures disagree.**
  - points-empty-1280 reads "No points in December 2026 / No points were given in this class that month." directly above a Month board giving the same child 68 points (y 495-720). The board's fixture is independent of `point_transactions`.
  - In production both read `point_transactions` for the class: the board by `date` (`20261117140000_leaderboard_recheck_fixes.sql:44-51`), the block by `month`. Every writer sets `month` from `date` (for example `20261130090000:35-37`), so they agree. This is the made-up data's fault, not the page's, but the capture looks like a contradiction.
  - The points rows are also dated up to the 15th whatever today is, so the chart draws days still to come.
- **P-5.** The two N11 captures lift the page past its end. The sticky menu is pushed up by its own containing block (audit-log-head-1280: "Tuition by month" cut at the top, the menu ending at y 773, blank below). This is an artefact, not a defect; lift less, or pad the document while lifted.

**[Code quality, small]**
- No test covers `Thead`'s scroll-box branch (`insideScrollBox`, `DataTable.tsx:58-66`), the third round this has been asked for. A DOM case is enough: a Table inside `overflow-auto` gets `top-0`, on the page it gets the variable.
- `CUE_TARGET_OVERLAP = 44 - CUE_LINE` (`gridLayout.ts:37`) and `hoursInView` (`:197`) are exported for the suite only. The first hard-codes 44, while the button uses `min-h-hec-target` (56 on the young scale). Derive it from the token, or drop the export and let the suite read the class.
- Source-text assertions grew (`schedule-grid-c8adm.test.mjs:248-254, 337-338`). The pure `gridBoxHeight` / `windowBoxHeight` sweeps are the valuable part; keep those.

**[Minor] Carried, unchanged:** N7, N9, N12, the edge shade in `UnderlineTabs`, payroll on every home arrival, `whenOf`, the `formatVND` strings in RowItem `numeric` fields.

## 5. Genuinely good: keep

- `gridBoxHeight` as a pure two-branch rule: the floor is the day row plus four hours, a 24 px band stops the mode flipping, and the day row is measured without the cue line. The 360-1400 px sweep in the suite is the right test.
- `windowBoxHeight`: it trims a few pixels rather than add empty hours, and it does not touch `openingPlan`.
- The phone after a scroll: one view of the whole day, today's lessons whole, no cue band (schedule-390-scrolled).
- P8 as built:
  - a failed read that names what is missing ("No total is shown for December 2026 until they load");
  - every kind of point, not the first two;
  - a step chart by day with a spoken summary;
  - no recharts animation, one `DataReveal` per page load;
  - the reads, query keys and invalidations left exactly as they were.
- `lib/pointsBreakdown.ts`: pure, with the minus sign and "1 entry / 2 entries".
- The lead's `Thead` fix scopes the variable, it does not remove it. Seen in both boxes.
- The cue's 44 px area reaching up, not down, with the count lifted above it.
- `todayKey()` for every enrolment date stamp, with the stamp scan widened to enrolment files.
- FamilyDetail back on RowItem's own `to` and `state`.

## 6. Could not judge

- Motion: reduced motion was forced in every capture; all motion is judged from code.
- The desktop Schedule after a real page scroll at any size (P-1). The 9 hours at 1024 x 768 are from the code.
- The phone Schedule's first screen.
- 1280 x 800, 1366 x 650, the day view, the List view.
- Today at 1440 with the 7-5 split; H9; H5's press.
- Any dark mode this round: the points block's chart tokens, the ErrorState, the pinned heads.
- The toasts at the top, seen nowhere in the admin captures. They could cover a pinned head's right columns for their few seconds.
- The Ended table at 1280 (P7), the family page's top, the class page, Reception, approvals, Level Defence, access cards.
- The register drawer's C8-TCH changes in the class workspace (`AttendanceDrawer.tsx`, 177 lines): skimmed only, left to the teacher review.
- Screen-reader output, 768 px, 200 %.

## 7. What would raise each score to its bar

- **Home (95; at 91):**
  - Visual to 5 (+4): a capture of Today at 1440 with the 7-5 split and of H9 at 1024 x 900 (P-2, P-3), with nothing wrong in them.
  - Then a payroll-free "Collected" (Performance) and one emphasis colour (Consistency).
- **Directories and profiles (90; at 88):**
  - P9 (Visual to 5, +4).
  - P10 (Accessibility to 5, +1.4).
  - N7.
  - Captures of P7 at 1280, the points block at 390 failed and filled, and the family page's top.
- **Class and Schedule (90; at 88):**
  - Major S18 (Information hierarchy to 5, +3).
  - S17.
  - S16's band (draw the cue line only under columns that have a cue, or let the other days' buttons take the height).
  - A faithful after-scroll capture at 1024 x 768, 1280 x 800 and 1366 x 650 (P-1), and the phone's first screen.
- **Reception and tools (90; at 88):**
  - D1 (Visual to 5, +4).
  - Captures of Reception, requests, approvals, Level Defence and access cards at 390 (Responsive).
- **Navigation (passes at 92):**
  - Keep it there with N12 (`scroll-pb-12`, and re-check the fade on `closedGroups`), N9 (mark the record crumb in `breadcrumbs.ts`), N7, and the edge shade in `UnderlineTabs`.
