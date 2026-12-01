# R7-ADMIN: independent review of the administrator portal after corrective round C3

Reviewer: independent (built nothing here, wrote none of R1-R6).
Code: worktree `aurelia-cont` at HEAD `fefafc49` (main, deployed). C3 read as `git log --first-parent 800907af..e332df72` and the `aurelia/c3-adm` merge `076a5cfa` (`git diff 076a5cfa^1 076a5cfa`, 22 files), plus every admin-visible file changed since R6 (`git diff --stat 800907af fefafc49` over `src/components/admin`, `calendar`, `schedule`, `student`, `aurelia`, `src/pages`, `src/lib`), and the two lead fixes after C3: `e8139a2c` (Reception's Feedback tab count) and `0f46f44c` (Schedule week names). The lead's uncommitted `src/pages/Index.tsx` and new `src/pages/legacyHubs.tsx` are not at HEAD and were not reviewed. Builder's note `status/C3-ADM.md` was checked against code and screenshots, not trusted.
Screenshots: `aurelia-cont-shots/r7/admin/*.png` beside `r6/admin/*.png` (made-up data, reduced motion forced, one viewport tall; 390 px = phone frame), plus `c3-*.png`, `w-adm-home-{768,1024,1440,1920}.png` and `zoom200-adm-home-1280.png`. Byte-identical to R6 (md5): `adm-class-enrolments-1280`, `adm-classes-1280`, `adm-data-import-1280`, `adm-level-defence-1280`, `adm-student-390`, `adm-students-filtered-1280`, `adm-students-filtered-390`, `adm-teacher-1280`. Nothing was built, type-checked, served, tested or queried. **Motion is judged from code, not seen.** Bars: admin home 95; the other four 90; no category under 4.

## 1. Verdict

- Admin home: **83/100 - NEEDS REFINEMENT** (R6 85; bar 95)
- Directories and profiles (student, teacher, family): **84/100 - NEEDS REFINEMENT** (R6 79; bar 90)
- Class workspace, Schedule and session dialogs: **78/100 - NEEDS REFINEMENT** (R6 77; bar 90)
- Reception, enrolment requests, approvals, Level Defence, data tools: **83/100 - NEEDS REFINEMENT** (R6 77; bar 90)
- Admin navigation: **83/100 - NEEDS REFINEMENT** (R6 83; nothing in the admin shell changed)

C3 fixed every Major R6 raised, and the fixes hold in the screenshots: "In class now" agrees with the header, the family balance is the first decision on a phone, the Schedule opens on today's lessons at 390 and at 1280 x 900, "Review the messages" brings the panel into view and focuses it, and the Voices sections are no longer hidden until scrolled. The home's lower score is not a regression: this round captured 768, 1024, 1440, 1920 and 200 % zoom for the first time, and at 1024 the Today column breaks a class name in the middle of a word. Three new Majors stop every interface short of its bar: (1) the lead's `0f46f44c` "fix" for the Schedule names truncates class names ("Start…", "(Mo…"), which `docs/DESIGN_SYSTEM.md` s.13 forbids in so many words, and a long name grows its box to about four hours for a 30-minute lesson; (2) the home's Today column at 1024; (3) the student Overview's "Session rate" is the class fee, not the child's own rate, which the owner's billing rules say IS the price. The builder's claim that the class page's phone controls are three rows is not borne out (still four).

## 2. Scoring

### 2.1 Admin home

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The definition line now has even leading ("credit. How this is worked out" on line 2, adm-home-1280 y 626-646; adm-home-390 y 686-706). But once a lesson's register is late, its "Register not taken" pill wraps to two lines inside a rounded-full pill at 1280 (adm-home-1280 x 1040-1188, y 716-764; same in dark, adm-home-dark-1280). The Install row is still the browser's grey bar (y 808 on every width). |
| Information hierarchy | 15 | 5 | 15 | Start here, its record, amount, period, who owes it and one action come first at every width captured (390, 768, 1024, 1280, 1440, 1920, 200 %). One "As read at" for the balances (adm-home-1280 y 665). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged and correct: Welcome once a Hanoi day, the lead's rule draws once (`useFirstArrival`), the definition through the kit's `Disclosure`, money never animated. The inline button keeps its 44 px target by padding and an equal negative margin (`AdminAlerts.tsx` `BalancesDefinition`). |
| Functional completeness | 15 | 4 | 12 | One `ReadAt` and one live region per read (`LeadException.tsx`, `announce` switch on `ReadAt`). Still: a recorded payment does not invalidate `["admin-balances-to-check"]` / `["admin-alerts-queues"]` (`SmartFamilyPaymentModal.tsx:370-373`, `BatchFamilyPaymentModal.tsx:434-437`, `RecordedPaymentManager.tsx:283-285`). |
| Navigation (home links) | 10 | 4 | 8 | The way back now stacks (Home -> family -> child -> family says "Back to Home": `class/returnPath.ts` `then`, `backState`). The floating tools button sits on the second row's action at 768 ("Open the family ›", w-adm-home-768 x 688-744, y 820-876) and on the primary button at 200 % (zoom200 x 1136-1184, y 841-868). |
| Responsive | 8 | 4 | 6.4 | 390, 768, 1440, 1920 and 200 % are clean. At 1024 the Today column is about 190 px: "Starters Stars (Mon/W" / "ed)" breaks mid-word, the teacher's name takes two lines and the badge becomes a three-line circle against the tools button (w-adm-home-1024 x 868-960, y 660-882) (Major H4). R6 rated 5 from 390 and 1280 only. |
| Accessibility | 7 | 4 | 5.6 | Two live regions are now one. The h1 is still the greeting, not the page's job. |
| Performance (code) | 5 | 4 | 4 | `calculate-payroll` still runs on every arrival (`useFinanceSummary.ts:63`). |
| Design consistency | 5 | 4 | 4 | The lead's emphasis is brass while the profiles' "Needs a decision" is warn (carried). |
| **Total** | | | **83.0** | |

### 2.2 Directories and profiles

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The Overview's class block reads well (adm-student-1280 y 814-900: class, Teacher, Enrolled since, Leaves on, Session rate). But the family page says the same sentence twice on one desktop screen (c3-family-balance-1280 y 632 and y 847); a wrapped decision link leaves its arrow at the far right of the row (c3-family-balance-390 x 417, y 461); and "Owing:" splits a child's name over lines ("…Bảo Ngọc Châu" / "Anh.", adm-family-1280 y 632-657; "Trần" / "Nguyễn Bảo An", adm-family-390 y 454-480). |
| Information hierarchy | 15 | 5 | 15 | N1 and F1 are fixed: the Overview's first section agrees with the header (adm-student-1280 y 761-900), and on a phone the family's first decision is the balance, before the contact facts (c3-family-balance-390 y 345-470; adm-family-390 y 380-548). |
| Animation and interaction (code) | 15 | 4 | 12 | "See each child's bills" scrolls the Balance section into view, instant under Calm, Off and the OS request, and focuses it (`FamilyDetail.tsx` `onDecision`, `kind: "balance"`). `ProfileArrival` still uses the legacy `dur.reveal`. |
| Functional completeness | 15 | 4 | 12 | "In class now" from `currentClassesOf` with "Leaves on", "Starting later" and "Ended" each said once (`StudentOverviewTab.tsx:113-286`). One balance read feeds the decision and the section. But "Session rate" is the class fee, not the enrolment's own rate (Major P2). |
| Navigation and discoverability | 10 | 4 | 8 | The way back stacks three levels. `Classes.tsx:51` still hands the class page no state back (C3 "Needs the lead" 4); the family's phone child rows (`RowItem`) still go "Back to students". |
| Responsive | 8 | 5 | 8 | The family balance and its action are on a phone's first screen; nothing overflows at 390 (adm-family-390, c3-family-balance-390, adm-student-390). |
| Accessibility | 7 | 4 | 5.6 | The Balance section takes focus (`tabIndex=-1`, named by its heading). The access-card search is `autoFocus` (see Minor). |
| Performance | 5 | 3 | 3 | Still `manage-admin-users listUsers` for one e-mail on all three profiles (`StudentDetail.tsx:133`, `FamilyDetail.tsx:294`, `TeacherProfile.tsx:114`). |
| Design consistency | 5 | 4 | 4 | One header and one BackLink; `BackLink` still lives in `admin/profile/ProfileHeader.tsx`, not `aurelia/`. |
| **Total** | | | **83.6 = 84** | |

### 2.3 Class workspace, Schedule and session dialogs

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | The first thing on the Schedule's grid at 1280 is "Start… / Stars / (Mo…" and a column of single struck-through words that runs out of the box (adm-schedule-week-1280 x 360-475, y 628-884; Wed x 603-718, y 628-884; adm-schedule-week-390 x 165-272, y 668-828). Two "Sync lessons for a month" buttons on one screen (c3-schedule-filtered-1280 y 232 / 748). |
| Information hierarchy | 15 | 4 | 12 | S1 fixed: today's 17:30 lessons right under the day row at 1280 x 900 (y 628) and on a phone's first screen (390 y 668-765). Nothing says lessons are scrolled away above (Sat 5 and Sun 6 say "2 lessons" / "1 lesson" with no box in view; their 15:00 lessons are above 17:00). |
| Animation and interaction (code) | 15 | 4 | 12 | The grid box is sized by a style before first paint, never animated; the Filters panel uses `Disclosure`; "Sync ↓" scrolls instant under Calm, Off and the OS request. |
| Functional completeness | 15 | 4 | 12 | Opens at today's first lesson, else the next day's (`calendarStatus.ts` `openingMinutes`). Worded day counts. But a long name grows its box far past the lesson's end: Wednesday's 18:00-18:30 lesson is drawn from 18:00 to beyond 21:30 (Major S2). |
| Navigation and discoverability | 10 | 5 | 10 | Back, the stacked way back and the Enrolment changes link with this page's way back. |
| Responsive | 8 | 4 | 6.4 | Phone filters folded behind one "Filters" button (adm-schedule-week-390 y 316-360). The class page on a phone is still four control rows: month, arrows, the List/Month switch alone at the right, Add (adm-class-390 y 573, 622, 679, 736), not the three C3-ADM.md claims. The class tab strip is still cut ("Lead", y 515) with no edge cue. |
| Accessibility | 7 | 4 | 5.6 | "Monday 30 November, today: 2 lessons. Open the day" (`TimeGridView.tsx` day button). Two buttons both named "Sync lessons for a month" do different things (scroll vs open). Truncated names are whole only in `title`/`aria-label`, which a touch user never sees. |
| Performance | 5 | 4 | 4 | The fit re-runs per animation frame while the Filters `Disclosure` animates (a `ResizeObserver` on `data-calendar-root`), writing one style each time; cheap. |
| Design consistency | 5 | 4 | 4 | The Schedule counts a cancelled lesson as a lesson ("Mon 30, 2 lessons", "9 lessons") where the class page says "(not counting 2 cancelled or holiday)". Two chips one beside the other, "1 register not marked" and "● Register not marked" (adm-schedule-week-1280 y 364). |
| **Total** | | | **78.0** | |

### 2.4 Reception, enrolment requests, approvals, Level Defence, data tools

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Desk rows, one filled button in the desk list (adm-reception-1280 y 516). Approvals' intro still sits 12 px over its first h2 (adm-approvals-1280 y 434 / 469, carried). Enrolment requests puts a filled "Approve and enrol" on every row (adm-requests-1280 y 446, 515). |
| Information hierarchy | 15 | 5 | 15 | Desk queue first; one count per idea: "1 to approve for the screen (the sender agreed to show it); 2 unread in all." and the tab "Feedback 2 unread" (adm-reception-1280 y 599, 855). Waiting before decided on requests and approvals. |
| Animation and interaction (code) | 15 | 4 | 12 | N4 fixed: the press opens Feedback, scrolls the strip to the top (instant under Calm/Off/OS) and focuses the panel; switching tabs by hand never scrolls (`ReceptionTab.tsx:150-173`, `FeedbackPanel` `id`/`tabIndex`). Not captured after the press. |
| Functional completeness | 15 | 4 | 12 | The TV chip re-reads `last_seen_at` every 60 s in front (`ScreenStatus`). The access-card link lands on Data > Sign-in accounts with "Student access and recovery" first (c3-access-cards-1280 y 352, 409). The reachability suite still lacks that link (`grep sub=users scripts/pgtest/navigation-reachability.test.mjs`: none). |
| Navigation and discoverability | 10 | 4 | 8 | Crumb and menu say "Reception TV", the page says "Reception display" (adm-reception-1280 y 30 / 190); approvals still under Automation. |
| Responsive | 8 | 4 | 6.4 | adm-reception-390 stacks cleanly, but the tools button covers "or" in "to issue or print one" (x 383-439, y 772-828), and "Manage" at 1280 (adm-level-defence-1280 x 1128-1215, y 820-864, carried). |
| Accessibility | 7 | 4 | 5.6 | The Feedback panel is focused by its heading. The access-card search is `autoFocus` on arrival (`StudentAccessManager.tsx:217`; c3-access-cards-1280 y 495-541 shows the ring on load). |
| Performance | 5 | 4 | 4 | One extra one-column read a minute while Reception is in front. |
| Design consistency | 5 | 4 | 4 | `whenOf` is still page-local (`ReceptionTab.tsx`), no `src/lib/date.ts` helper. |
| **Total** | | | **83.0** | |

### 2.5 Admin navigation

No admin-shell file changed since R6 (`navSections.ts` added a teacher entry, `breadcrumbs.ts` teacher routes; `PWAInstallButton.tsx`, `Layout`, `DataTable`, `Section` unchanged). Scores carried, with the new widths confirming them:

| Category | Wt | Rating | Pts | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Install row still the browser's grey bar (y 808 at every width; glows in adm-home-dark-1280). |
| Information hierarchy | 15 | 4 | 12 | Grouping holds. On a phone the top bar repeats a long record name over two or three lines right above the same name as h1 (adm-class-390 y 8-70 then y 175-310; adm-family-390 y 18-47). |
| Animation and interaction (code) | 15 | 4 | 12 | Unchanged. |
| Functional completeness | 15 | 5 | 15 | `/admin?tab=data&sub=users` lights "Data" (c3-access-cards-1280: crumb "Data"). |
| Navigation and discoverability | 10 | 4 | 8 | The current entry is never scrolled into view ("Voices" cut at y 727 on every width). |
| Responsive | 8 | 4 | 6.4 | Two-line top bar on class Enrolments (byte-identical shot). The floating tools button over content at 390, 768, 1024, 1280 and 200 % (above). |
| Accessibility | 7 | 4 | 5.6 | `aria-current`, named crumbs. |
| Performance | 5 | 4 | 4 | Negligible. |
| Design consistency | 5 | 4 | 4 | Menu labels vs page titles. |
| **Total** | | | **83.0** | |

## 3. R6 findings: state now

| R6 finding | State | Evidence |
|---|---|---|
| Major N1 "In class now" empty for a child in a class | **Fixed** | `StudentOverviewTab.tsx:113-286` builds from `currentClassesOf` / `upcomingClassesOf`; adm-student-1280 y 761-900 shows Movers Sparks with "Leaves on 5 Dec 2026". |
| Major F1 family balance not first on a phone | **Fixed** (residue Minor) | `familyBalanceDecision` first in `ProfileHeader decisions` (`profileDecisions.ts:310-352`, `FamilyDetail.tsx` decisions); c3-family-balance-390 y 345-470, adm-family-390 y 380-548. Residue: the amount said twice on desktop, the period description is gone. |
| Major S1 Schedule first screen | **Fixed** (residue Minor) | Grid box sized to the room left (`TimeGridView.tsx` fit effect, `MIN_BOX`); adm-schedule-week-1280 today's boxes at y 628; adm-schedule-week-390 at y 668. Filters folded on a phone. No cue for lessons scrolled above. |
| Major N4 "Review the messages" invisible | **Fixed in code** | `ReceptionTab.tsx:150-173`; not captured after the press. |
| Major N5 Voices behind `DataReveal` | **Fixed** (C3-LI, `baf48702`) | `grep DataReveal src/components/admin/voice`: none. |
| Minor definition line's leading | **Fixed** | `-my-[0.875rem] py-[0.875rem]` on the inline button; adm-home-1280 y 626-646. |
| Minor two "As read at" and live regions | **Fixed** | `LeadException.tsx` (`listShowsBalances`), `ReadAt announce`; adm-home-1280 one time (y 665). |
| Minor payments do not invalidate balances | **Not fixed** | Payment success handlers (paths in 2.1). |
| Minor the way back does not stack | **Fixed, one gap** | `ReturnTo.then`, `backState`, depth 3; `Classes.tsx:51` BackLink passes no state. |
| Minor directory memory outlives sign-out | **Not fixed** | `hec.directory.*` keys cleared nowhere (`returnPath.ts:101`). |
| Minor "· 2 marked" cut | **Fixed in code, not seen** | Meta line wraps between nowrap parts (`TimeGridView.tsx:219-251`); the past week's only visible lesson is cancelled in this capture (adm-schedule-past-1280 x 965-1080). |
| Minor unlabelled day counts | **Fixed** | "2 lessons", "No lessons" (adm-schedule-week-1280 y 555). |
| Minor Sync under the calendar | **Fixed from 1024, new duplicate** | Header "Sync lessons for a month ↓" (`Schedule.tsx:83-90`); see Minor on two buttons. |
| Minor class page on a phone | **Partly** | Figure on one line with the parenthesis under it, `pb-24`, tools button clear (adm-class-390 y 793-815); still four control rows (y 573-758). |
| Minor TV chip never ages | **Fixed** | 60 s `refetchInterval` on `last_seen_at` (`ScreenStatus`). |
| Minor two feedback counts | **Fixed** | adm-reception-1280 y 599 / 855 (`countSuffix`, `e8139a2c`). |
| Minor reachability suite lacks the access-card link | **Not fixed** | grep: none. |
| Minor carried (payroll on arrival, tab-strip edge cue, approvals `pt-4`, `Section` squeeze, `RowItem` state, `listUsers`, shell items, date helper) | **Not fixed** | Files unchanged since `800907af` (`git diff --stat`). |
| Process: missing captures | **Fixed** | c3-family-balance-390/1280, c3-access-cards-1280, widths and zoom captured. |
| Final-entry defect: names broken letter by letter (`0f46f44c`) | **Replaced by a rule breach** | See Major S2. |

## 4. New findings, most severe first

No Blocker.

**[Major S2] Schedule week: class names are truncated, and a long name stretches its lesson box hours past the lesson's end** - `src/components/calendar/TimeGridView.tsx:89-117` and `:193-210` (`0f46f44c`). When one word of the name is wider than the box, the name is drawn one word per line with `block truncate` on each word, so "Starters Stars (Mon/Wed)" reads "Start… / Stars / (Mo…" (adm-schedule-week-1280 Mon x 360-417 y 640-690 and Wed x 603-658; adm-schedule-week-390 x 165-218 y 680-726). `docs/DESIGN_SYSTEM.md` s.13: "a class name [is] never cut: no `truncate` … no fixed width with `overflow-hidden`"; DESIGN_CONTRACT rule 5 repeats it. Then the Round-3 "grow to the name" rule (`grown`: `minHeight` instead of `height`, `z-10`) makes a 13-word name 13 lines tall: Wednesday's "Tiếng Anh Giao Tiếp Thiếu Niên Nâng Cao (tối thứ Hai và thứ Tư, phòng 2)", an 18:00-18:30 lesson (the class header says so, adm-class-1280 y 312), is drawn from y 660 (18:00) to past y 884 (21:30) at 64 px an hour; Monday's cancelled one from 17:30 to past 21:30. - Why: this is the first thing on the Schedule's grid at 1280, the admin's tool for finding a lesson. A cut name forces a press to learn which class it is (the full name is only in `title`/`aria-label`, which touch never shows), and in a time grid a box's length is its duration: an admin reads a 30-minute lesson as three and a half hours, and the grown box (drawn above its neighbours) hides any later lesson in that lane. - Fix: (a) give each lane a minimum width and let the week grid scroll sideways when a day's lanes need more room, as the phone already does (`minWidth: days.length * colMinWidth` at `TimeGridView.tsx` grid root): for example lanes of at least `7.5rem`, so a column with two lanes is at least 15rem and names wrap between words only (`NAME` classes, no `truncate`, no `overflow-hidden` on the name). (b) Cap growth: a box may grow at most to the end of its next slot; when the name still does not fit, show a short label instead of the name (start time and the state icon, the class colour rail), never a cut name, with the day view one press away ("Open the day" already exists). (c) Remove the per-word `truncate` spans. (d) Capture adm-schedule-week-1280 and -390 again and check Monday and Wednesday. - File: `calendar/TimeGridView.tsx` (Schedule owner).

**[Major H4] Home at 1024: the Today column breaks a class name mid-word and squeezes its badge into a circle** - `aurelia/Split.tsx:28-35` puts Today in 4 of 12 columns from `lg` (1024), about 190 px; `TodayAgenda.tsx:214-218` then spends `5.5rem` on the time and `1rem` on the chevron, leaving about 60 px for the class name, so `NAME`'s `break-words` safety net breaks "(Mon/Wed)" into "(Mon/W" / "ed)", the teacher's name takes two lines and "Register not taken" becomes a three-line circle beside the tools button (w-adm-home-1024 x 868-960, y 660-882). At 1280 the same badge still wraps inside its pill (adm-home-1280 x 1040-1188, y 716-764) because `StatusBadge` (`aurelia/StatusBadge.tsx:37-46`) does not keep its words together. - Why: the home is the flagship (bar 95) and 1024 is a common laptop and tablet-landscape width; a broken class name in the "Today" list is exactly what s.13 exists to prevent, and a badge that reads "Register / not / taken" is the one call to action in that row. - Fix: (a) on the home, stack the aside below the decisions until `xl` (pass a breakpoint to `Split`, e.g. a `stackBelow="xl"` prop, or `ratio="7-5"` from `lg` and 8-4 from `xl`), or let the agenda row put the time above the name when its own width is under about 260 px (a container query on the list: `@container` + `@[16rem]:grid-cols-[5.5rem_minmax(0,1fr)_1rem]`, one column below). (b) Give `StatusBadge` `whitespace-nowrap` on its label (it is a short label, never a name) so a narrow row wraps the badge to its own line instead of wrapping its words. (c) Capture the home at 1024 and 1280 after a lesson's end (register not taken). - Files: `admin/tabs/OverviewTab.tsx`, `aurelia/Split.tsx`, `admin/TodayAgenda.tsx`, `aurelia/StatusBadge.tsx`.

**[Major P2] The student Overview's "Session rate" is the class fee, not what the child pays** - `StudentDetail.tsx:111-118` reads each enrolment without `rate_override_vnd`, and `StudentOverviewTab.tsx:214` shows `classOf(row).session_rate_vnd` as "Session rate" (also the "Ended" table, `:339, :386`). C3 rebuilt this block and kept the class fee. The owner's rules (AGENTS.md, "Tuition pricing"): "the enrollment's custom rate IS the price, higher or lower than the class fee (0 = a free place)". The rate editor exists (`EnrollmentRateEditor.tsx`), so the profile and the Enrolments tab can disagree on the same child. - Why: this is a money figure on the child's record, the first tab every profile opens on; an admin answering a parent quotes 300.000 ₫ for a child billed 250.000 ₫, or for a free place. The brief counts a money figure the data does not support under Truth. - Fix: add `rate_override_vnd` to the enrolment select (a column, not a new query), and show the enrolment's rate when it is set: "Session rate 250.000 ₫ (own rate; class fee 300.000 ₫)", "Free place" for 0, the class fee only when no override is set, labelled "Session rate (class fee)". Same in the "Ended" table and its phone rows. - Files: `pages/StudentDetail.tsx`, `student/StudentOverviewTab.tsx` (ADM-PROFILES owner).

**[Minor] Two "Sync lessons for a month" buttons on one screen** - On an empty or filtered week both the header's "Sync lessons for a month ↓" and the tool's own button show (c3-schedule-filtered-1280 y 232 / 748; adm-schedule-empty-1280 y 232 / 770): same words, same weight, different actions, and the same accessible name. - Fix: show the header button only while the tool is below the screen (an `IntersectionObserver` on `#schedule-sync`), or name it "Go to Sync lessons" with the arrow; never two controls with one name. - `pages/Schedule.tsx`.

**[Minor] No cue for lessons scrolled away above the opening** - The week now opens at 17:00; Saturday and Sunday say "2 lessons" and "1 lesson" with nothing in view (their 15:00 lessons are above; adm-schedule-week-1280 x 962-1203). - Fix: in a column whose lessons start above the scroll position, a quiet "↑ 15:00 Kindy Sunbeams" (or "↑ 1 earlier") line under the day row that scrolls to it. - `calendar/TimeGridView.tsx`.

**[Minor] Two register chips side by side** - "1 register not marked" (the quick filter) and "● Register not marked" (a state filter) sit next to each other (adm-schedule-week-1280 y 364; adm-schedule-past-1280 y 364). Two controls for one idea. - Fix: leave the state out of the state chips when the register chip is shown, or name the state chip by the state's own word. - `calendar/CalendarFilters.tsx`.

**[Minor] The Schedule counts cancelled lessons as lessons** - "Mon 30, 2 lessons" and "9 lessons" include the cancelled one; the class page says "Lessons this month 2 (not counting 2 cancelled or holiday)". - Fix: "2 lessons (1 cancelled)" in the day row and "9 lessons, 2 cancelled" in the count line, the class page's rule. - `TimeGridView.tsx`, `PremiumCalendar.tsx`.

**[Minor] The class page on a phone is still four control rows** - The List/Month switch does not fit beside the arrows at 390 (about 181 + 8 + 170 px in 326 px), so it wraps alone to the right (adm-class-390 y 657-701). C3-ADM.md says three rows. - Fix: icon-only view buttons below `sm` (with `aria-label` and `aria-pressed`, 44 px each), or "Today" as an icon button, so arrows and switch share one row; check at 375. - `admin/class/ClassCalendarEnhanced.tsx`.

**[Minor] The family page says its balance twice on a desktop** - The first decision and the Balance section carry the same sentence 215 px apart (c3-family-balance-1280 y 632 and y 847; adm-family-1280). - Fix: when the decision line shows the balance, the section keeps only the per-child bill links, the definition and "As read at" (R6's fix said so). - `pages/FamilyDetail.tsx`.

**[Minor] A wrapped decision link leaves its arrow at the row's far edge** - `DECISION_LINK` is `inline-flex` with the label and the arrow as two flex children (`ProfileHeader.tsx:178-181, 213-216`): "Open Nguyễn Hoàng Phương Thảo Nguyên's / bills" with "→" alone at x 417 (c3-family-balance-390 y 449-472). The next decision then starts 32 px below it while its own link sits 42 px below its text. - Fix: put the arrow inside the label's text run (`<span>{label}&nbsp;→</span>`), as `TextLink arrow` does, and keep one gap between items. - `admin/profile/ProfileHeader.tsx`.

**[Minor] "Owing:" lists split children's names over lines** - "Trần / Nguyễn Bảo An" (adm-family-390 y 454-480), "…Châu / Anh." (adm-family-1280 y 632-657), "Nguyễn Hoàng / Phương Thảo Nguyên" (adm-home-390 y 449-474). - Fix: each name in its own `whitespace-nowrap` span (wrapping between names, `break-words` kept only for a name wider than the line), and `text-balance` on the sentence. - `lib/adminBalances.ts` (`owingWords`), `profileDecisions.ts`, `FamilyDetail.tsx`.

**[Minor] The access-card search takes focus on arrival** - `StudentAccessManager.tsx:217` `autoFocus`; the new deep link lands on it (c3-access-cards-1280 y 495-541 shows the ring). On a phone it opens the keyboard over the page; a screen reader starts mid-page. - Fix: drop `autoFocus`; if the desk wants it, focus the field only when arriving from the Reception link (a history-state flag). - `components/access/StudentAccessManager.tsx`.

**[Minor] The phone top bar repeats a long record name** - Three lines in the bar, then the same name as a four-line h1 (adm-class-390 y 8-70, y 175-310; adm-family-390 y 18-47). - Fix: on record pages the phone bar shows the section ("Classes", "Families") and leaves the name to the h1, or clamps nothing and drops the bar title once the h1 is in view. - shell (lead).

**[Minor, carried] Not changed** - Payment invalidation of the balances; sign-out keeps `hec.directory.*`; `Classes.tsx` BackLink state; `RowItem` history state; reachability `sub=users` case; `UnderlineTabs` edge cue (class tabs at 390); approvals `pt-4`; `Section` heading squeeze at 375; `listUsers` on three profiles; `calculate-payroll` on every home arrival; no `src/lib/date.ts` helper; shell (Install row, current entry not scrolled into view, crumbs, two-line top bar on class Enrolments, the floating tools button over content at every width); menu labels vs page titles; one filled button per row on Enrolment requests.

**[Process] Builder claims not borne out** - C3-ADM.md "Minor class page on a phone … three rows" and preview step 8 ("‹ Today › with List/Month at the right of the same row") are contradicted by adm-class-390. The commit `0f46f44c` presents name truncation as the fix for a final-entry defect; the house rule forbids it. No capture shows the Feedback panel after "Review the messages", the "See each child's bills" scroll, or `c3-student-leaving` / `c3-student-later`.

## 5. Genuinely good: keep

- The grid box sized to the room left on the first screen, measured before paint, never animated, and re-fitted from a `ResizeObserver` on the calendar root: S1 is fixed without moving the opening logic or fighting the person's scrolling.
- `openingMinutes` falling back to the next day with a lesson, and the phone opening at that day's column.
- "In class now" rebuilt on the header's own rule, with "Starting later" and "Ended" each said once, and the extra class facts degrading to the profile's rows when their read fails.
- The family balance as a decision built from the same single read as the section, never priced in the browser, absent while loading or failed (the section says those states).
- The stacked way back (`then`, depth 3, read defensively) and N4's reveal that moves focus to a named panel only on the press.
- Every scroll C3 added is instant under Calm, Off and the OS request.

## 6. Could not judge

- Motion: reduced motion forced in every shot; all motion judged from code.
- The Feedback panel after the press, the Balance scroll, `c3-student-leaving` / `-later`, `c3-family-two-owing` after pressing, the Schedule's "Sync ↓" press: not captured.
- "· 2 marked" in a narrow box (the past week's visible lesson is cancelled in this capture).
- The teacher class page (`TeacherClassDetail.tsx`, changed by C3-ADM): teacher portal, outside this review.
- How many live enrolments carry a custom rate (Major P2's reach); dark mode beyond the home; 1024/768 of any page but the home; dialogs and the session sheet; screen-reader output.

## 7. What would raise each score to its bar

- Home (95): H4 (Today at 1024 and the badge's wrap), payment invalidation, the Install row drawn by the app, a payroll-free Collected, the tools button kept off row actions at 768 and the primary button at 200 %. Then Visual, Responsive and Functional at 5 with a capture at 1024 and 1280 after a lesson ends.
- Directories and profiles (90): P2, the doubled balance sentence, the detached arrow, whole names in "Owing:", `RowItem` and `Classes.tsx` state, a one-user lookup instead of `listUsers`.
- Class and Schedule (90): S2 (no truncation, no runaway boxes), the duplicate Sync button, the earlier-lessons cue, one count rule for cancelled lessons, the class page's phone row, the tab-strip edge cue.
- Reception and tools (90): menu label = page title, approvals spacing, the tools button off "Manage" and the desk text, no `autoFocus` on the access-card search, the reachability case, a shared date helper, captures of the Feedback press at 390.
- Navigation (90): the shell items carried since R4, which no round has taken.
