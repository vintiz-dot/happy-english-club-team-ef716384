# R1-ADMIN-HOME - independent review of the administrator home ("The Executive Pulse") and the admin navigation

Reviewer: independent (did not build it). Branch reviewed: `aurelia/adm-home` (diff `5cf480a9..aurelia/adm-home -- src/`) plus the merged working tree (navigation thread changes to `navSections.ts`, `Layout.tsx`, `AdminTopBar.tsx`, and the enrolment-request link fix in `AdminAlerts.tsx:301`).
Screenshots: `scratchpad/aurelia/review/c1/admin-home-1280.png`, `admin-home-375.png`, `admin-home-dark-1280.png`, `admin-home-error-1280.png`; baseline `docs/project-aurelia/screenshots/before/admin-overview-1280.png`. Motion judged from code, not seen.

## 1. Verdicts

- Administrator home: **63/100 - NEEDS REFINEMENT**
- Admin global navigation (sidebar, top bar): **64/100 - NEEDS REFINEMENT**

## 2. Scoring

### Administrator home

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Calm and far better than the baseline's card grid, but the Today heading sits ~13 px lower than "Needs a decision" (`OverviewTab.tsx:94` `size="md"` vs default; 1280 shot y 264 vs 277), the figures leave an empty third cell (1280 shot, right of "Collected"), and one decision row puts its count in the title while the others use the figure column. |
| Information hierarchy and usability | 15 | 3 | 9 | Decisions are first and grouped (a real gain), but Reports > Checks problems are missing from "Needs a decision", the headline's "seven items" disagrees with the 18 things the rows count, and Today rows lead nowhere. |
| Animation and interaction (from code) | 15 | 3 | 9 | `CountTo` with id memory and `DataReveal` once are right and money is never animated; but the home enters through three stacked fades (Layout `motion.main` 240 ms, Admin tab cross-fade 240 ms, `Page` `hec-page-enter` 320 ms), still unresolved. |
| Functional completeness | 15 | 3 | 9 | Four states on every part and honest "Unavailable"/"Count unavailable"; but a lesson that ended unmarked still says "Upcoming", "Nothing billed yet" can be a failed read, and the danger-red overdue figure is a browser-side money rule. |
| Navigation and discoverability | 10 | 3 | 6 | Every link target exists (checked against `App.tsx` and `Admin.tsx`); but the admin does not land here after sign-in (`Dashboard.tsx:20` sends to `/schedule`), and the page is named Home / Admin / Dashboard in three places. |
| Responsive behaviour | 8 | 4 | 6.4 | 375 shot: decisions first, names wrap, chevrons replace verbs, no overflow, Points tools last. |
| Accessibility | 7 | 4 | 5.6 | h1 > h2 > h3 order holds, `aria-expanded`/`aria-controls` on the tools trigger, `role="alert"` errors, icon + word on Overdue/Upcoming/Done; Radix AlertDialog focuses the safe "Keep" button. |
| Performance (from code) | 5 | 3 | 3 | Home load reads every past invoice and every family (`AdminAlerts.tsx:53-61`), invokes `calculate-payroll` through `useFinanceSummary` only to show "Collected", and opens four realtime channels that refetch five queries on any student/session change. |
| Design consistency | 5 | 3 | 3 | Aurelia primitives used throughout; but "month(s)", raw `2026-11` in the reset tools, and a figure-in-title row break the pattern. |
| **Total** | | | **63** | Home needs 95 and no category under 4. |

### Admin global navigation

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Quiet and legible, but 36 entries + 7 uppercase headings make a 1,800 px column (1280 shot); "Overview" is a collapsible heading over one entry; the PWA "Install" control is an unstyled grey bar in the footer, worse in dark. |
| Information hierarchy and usability | 15 | 3 | 9 | Teaching has 10 entries while lesson-monitor tools are split across Teaching, Lessons & materials and System; Classes sits under People, and "Classes" vs "Enrolments" (`/classes`) are two pages a person cannot tell apart by name. |
| Animation and interaction (from code) | 15 | 3 | 9 | Gliding active marker and folding headings are fine; the main fade stacks with the page's own entrance (see home). |
| Functional completeness | 15 | 4 | 12 | Reachability 46/46, last-tab memory, Reports opens on Checks with its badge, palette links fixed. |
| Navigation and discoverability | 10 | 3 | 6 | Home is not visibly current in any screenshot (`navPathActive` needs `pathname === "/admin" && !search`); the sign-in landing is `/schedule`, not Home. |
| Responsive behaviour | 8 | 3 | 4.8 | Phone header shows "Dashboard"; the phone menu itself was not in the screenshots. |
| Accessibility | 7 | 4 | 5.6 | `aria-current="page"` on entries (`Layout.tsx:319,496`), sr-only name on Quick jump below lg. |
| Performance (from code) | 5 | 4 | 4 | `readLastTabs()` parses localStorage on every Layout render; negligible. |
| Design consistency | 5 | 2 | 2 | Mixed title case ("Exam Reports", "Student Work", "Smart Upload", "Language Support", "Stars Sync") beside sentence case ("Lesson reports", "Video homework", "Tuition by month"); ⌘K shown on Windows; a "Change Password" button duplicates the account menu and "Account & security". |
| **Total** | | | **64.4** | Needs 90 and no category under 4. |

## 3. Findings (most severe first)

**[Major] The decision list omits the school's own problem list, and can declare an all-clear while Reports shows a red count** - `AdminAlerts.tsx:408-418` (all-clear = alerts + four queues only); `Layout.tsx:91,161` (`useCheckProblems` feeds the Reports badge); AGENTS.md "Every month's bills exist..." (missing/wrong bills, changes waiting to be repriced, lessons only a person can decide, held closed-month bills). - These are the most money-critical decisions the admin has, and the home that promises "what needs a decision" neither lists nor counts them; "Nothing needs a decision" next to a red "Reports 6" is a contradiction. - Fix: read `useCheckProblems(true)` (same hook, same cache as the badge) in `AdminAlerts`; add one Money row "Problems in Reports > Checks" with `checks.total` as the figure, linking `/admin?tab=reports&view=checks`; include it in `decisionCount` and in the all-clear condition; when the hook errors, a "Count unavailable" row. - `src/components/admin/AdminAlerts.tsx`.

**[Major] A lesson that has ended without a register still says "Upcoming"** - `TodayAgenda.tsx:174-183`: the badge reads `status === "Scheduled"` only; `live` only covers the time inside the lesson. At 19:30 a 15:00-16:00 lesson nobody marked shows "Upcoming · 0 of 5 marked". - That is exactly the item that needs a decision today, presented as not yet due. - Fix: when `nowFraction(...) >= 1` and status is `Scheduled`, show `StatusBadge tone="warn"` "Register not taken" (icon + word) and link the row to `/teacher/attendance?session=<id>` (the existing deep link); hide "0 of n marked" for lessons that have not started (noise in all three 1280/375 shots). - `src/components/admin/TodayAgenda.tsx`.

**[Major] Header "seven items need a decision" counts rows, not items** - `AdminAlerts.tsx:310-318`; 1280 shot: the rows hold 2 overdue + 2 bills + 5 audit items + 4 requests + 3 submissions + 2 feedback = 18. Group headings ("MONEY 4") count rows too. - A reader adds up the visible figures and the sentence looks wrong; on a "can I trust this" page that costs credibility. - Fix: word it as what it counts: "Seven things need a decision" is still ambiguous; use "Decisions waiting in 7 places" or, better, "2 overdue balances and 16 items in review queues", built from the same data. Drop the per-group number or make it the sum of the group's figures. - `src/components/admin/tabs/OverviewTab.tsx`, `AdminAlerts.tsx`.

**[Major] Group counts include rows that could not be read** - error shot (`admin-home-error-1280.png`, "MONEY 2", "ADMISSIONS 1", "FRONT DESK 1" above rows that say "Count unavailable"); `AdminAlerts.tsx:486` (`g.items.length` includes `queueUnavailable`). - In the failed state a number appears beside each group, which reads as "2 things in Money". The brief: a failed read must never look like a figure. - Fix: count only rows with a known open count; for a group with only unavailable rows show no number (or "unavailable"). - `src/components/admin/AdminAlerts.tsx`.

**[Major] "Nothing billed yet" can be a failed read** - `OverviewStats.tsx:149,158-160`; `useFinanceSummary` swallows the invoices error (builder's status, section 5). The hint admits "or they could not be read". - A failure shown as a calm empty value violates contract rule 3; for Money it is the worst place. - Fix: make `useFinanceSummary` throw (or return `invoicesError`) when the invoices read fails, then show "Unavailable" + retry here; "Nothing billed yet" only after a successful empty read, and drop the "or they could not be read" clause. Needs the hook's owner (lead). - `src/hooks/useFinanceSummary.ts`, `src/components/admin/OverviewStats.tsx`.

**[Major] The only danger-red money figure on the home is a second, browser-side money rule** - `AdminAlerts.tsx:51-137`: sums `total_amount - recorded_payment` over every past invoice, ignores `carry_*` balances and the `paidLabel` rule (AGENTS.md "Bill status labels", "Money: report recorded_payment and the carry balances"). Unchanged by the builder, but now promoted to the top of the page with the page's only "Overdue" danger badge. - A family credited or adjusted through carry balances can show as overdue; staff may chase a family that owes nothing. - Fix (backend): a server read (rpc or view) of per-family payable from the carry balances; until then, label the row's figure "estimated from bills" and link to the family's Tuition tab. Also restore the lost severity: 2+ months should read differently from 1 month (e.g. "Overdue 3 months"). - `src/components/admin/AdminAlerts.tsx` + a backend task.

**[Major] Three stacked entrance animations on the home** - `Layout.tsx:545-548` (main fades 240 ms), `pages/Admin.tsx:78-86` (tab cross-fade 240 ms), `aurelia/Page.tsx:48` (`hec-page-enter` 320 ms + 8 px rise). Builder flagged it (status section 4), still open. - Contract: one `PageEnter` per page; admin motion "precise and subtle". Stacked opacities make the page feel slow. - Fix: pass `enter={false}` to `Page` in `OverviewTab`, `ActivityTab`, `AiActionsTab` (Admin.tsx already fades tabs), or drop the Admin tab fade for Page-based tabs. Motion judged from code, not seen. - `src/components/admin/tabs/OverviewTab.tsx` (and the two tabs) or `src/pages/Admin.tsx` (lead).

**[Major] The admin does not land on this page after sign-in** - `src/pages/Dashboard.tsx:20` `navigate("/schedule")`; NAVIGATION_STATUS item 7. - The work to answer "what needs a decision today" is wasted if the first screen after sign-in is the Schedule. - Fix: owner decision; recommend `/admin`. One line in `Dashboard.tsx`. - lead / owner.

**[Major] Sidebar naming and grouping** - `navSections.ts:109-162`; 1280 shot sidebar. 36 entries; Teaching holds 10; lesson-monitor tools are scattered (Record & transcripts, Who's speaking in "Lessons & materials"; Voices, Audit clips in "System"; Lesson reports in "Teaching"); "Classes" (`/admin?tab=classes`) and "Enrolments" (`/classes`) under People; case mixed. - An admin hunting for a lesson's recording or a child's class move must know the history of the app. - Fix (concrete): Overview -> drop the heading, put Home above the groups. People: Students, Families, Teachers, Enrolment requests. Classes & lessons: Classes, Enrolments ("Move or end an enrolment"), Schedule, Lesson reports, Record & transcripts, Who's speaking, Voices, Audit clips. Learning: Assignments, Video homework, Student work, Smart upload, Vocabulary audit, Journal, Exam reports, Level defence. Materials: Flipbooks, Resources, Language support. Money and Front desk unchanged. System: Automation, Activity, AI actions, Data, Stars sync, Account & security. Sentence case throughout. Update `nav-sections.test.mjs` counts. - `src/lib/navSections.ts` (navigation owner).

**[Minor] One page, three names** - sidebar "Home" (`navSections.ts:110`), desktop breadcrumb "Admin" (`breadcrumbs.ts:44`), phone header "Dashboard" (`Layout.tsx:466`, 375 shot top). - Fix: map `/admin` with no tab to "Home" in `breadcrumbs.ts` and pass `title="Home"` from `Admin.tsx` for the overview. - `src/lib/breadcrumbs.ts`, `src/pages/Admin.tsx`.

**[Minor] Home is not shown as current** - all three 1280 shots: "Home" has no active marker; `navPathActive` (`navSections.ts:182`) requires an empty query, so `/admin?tab=overview` or any extra parameter lights nothing. May be the preview's URL (could not confirm). - Fix: give Home `alsoOn: ["/admin?tab=overview"]` and treat `/admin` with no `tab` as Home whatever other parameters exist. - `src/lib/navSections.ts`.

**[Minor] Today and decision headings do not share a baseline; figures leave a hole** - 1280 shot (Today heading lower; empty cell right of "Collected"). - Fix: same `Section` size for both columns; put "Collected" first and full width on its own row (it is the only money figure and should be the largest), then the four counts in a row of four from `lg`. - `OverviewTab.tsx`, `OverviewStats.tsx`.

**[Minor] "Active students · Enrolled now" counts future enrolments and compares unlike periods** - `OverviewStats.tsx:43-51`: no `start_date <= today`, and "now" is compared with "any day of last month" (AGENTS "Who is in a month's lists" uses the month roster). Query unchanged, but the new label "Enrolled now" and "Same as last month" assert more than the read supports. - Fix: label "With a current or upcoming enrolment" or (named fix) add `.lte("start_date", today)`; word the comparison "vs. enrolled during October". - `OverviewStats.tsx`.

**[Minor] "Lessons scheduled · From today on" has no end** - `OverviewStats.tsx:54-58`: every future Scheduled session; a number that only grows with the timetable. - Fix: "This week" (date < today + 7) as a named fix, or drop the figure. - `OverviewStats.tsx`.

**[Minor] Reset confirmation overstates and uses raw month keys** - `PointsResetControl.tsx:220-231`: "Every point transaction of X is deleted" (the function deletes only `targetMonth`'s and skips economy classes, `reset-points/index.ts:134-150`); title and button say `2026-11`. - Fix: "Every point transaction of X in November 2026 is deleted (economy classes are not touched)"; format the month with `dayjs(...).format("MMMM YYYY")`. - `PointsResetControl.tsx`, also `LeaderboardResetControl.tsx:99`.

**[Minor] Decision row pattern broken for ungraded work; copy "month(s)"** - 1280 shot ("3 ungraded submissions" with no figure column); `AdminAlerts.tsx:111,127,153`. - Fix: label "Ungraded submissions" with figure 3 and verb "Review"; "1 month" / "3 months". The strings are presentation, the arithmetic stays. - `AdminAlerts.tsx`.

**[Minor] Greeting and "today" use the device clock, Today's live state uses Hanoi** - `OverviewTab.tsx:25`, `TodayAgenda.tsx:33` (`dayjs()` without `.tz()`), `NowLine.tsx:39` (`hanoiSeconds`). - An admin abroad sees yesterday's lessons with a Hanoi live marker. - Fix: `hanoiNow()`/`todayKey()` from `src/lib/date.ts` for the greeting word and the agenda key (query key change only, same query). - `OverviewTab.tsx`, `TodayAgenda.tsx`.

**[Minor] Top bar: ⌘K on Windows, duplicate Change Password** - all 1280 shots; `AdminTopBar.tsx:182`, `Layout.tsx:539`. - Fix: show "Ctrl K" off Apple platforms; move Change Password into the account menu (it already holds Account & security). - `AdminTopBar.tsx`, `Layout.tsx`.

**[Minor] Sidebar "Install" control unstyled, low contrast in dark** - dark shot, sidebar footer (white text on light grey bar). - Fix: style the `PWAInstallButton` like the Sign out row (ghost, ink text, 44 px). - `src/components/PWAInstallButton.tsx`.

**[Minor] The public leaderboard occupies the home's middle** - 1280 shot, "Points and leaderboards". It answers no decision and pushes Points administration further down. - Fix: move PointsCentre and PointsAdministration to the Leaderboard page (`/teacher/leaderboards`, where Save standings already lives) and leave a single "Points and leaderboards ->" link on the home. - `OverviewTab.tsx`.

## 4. Good, keep it

- Decisions first, grouped, with the action verb and the figure exactly as before; overdue is the only danger tone with icon + word (1280 shot, `AdminAlerts.tsx:426-433`).
- Honest failure: the error shot shows no zero, no all-clear, the header says "this is not an all-clear", queues that loaded stay listed, failed ones say "Count unavailable"; `OverviewStats` shows "Unavailable" instead of `|| 0`; `TodayAgenda` throws instead of "No classes today 🎉".
- No query, rpc, edge-function call or money arithmetic moved (checked in the diff: same selects, filters and bodies; `reset-points` and `reset-monthly-leaderboard` called with the same body and `unlockHeaders()`); every alert link target exists (`/admin/tuition-review`, `/admin/enrollment-requests`, `/admin?tab=finance&sub=audit` read by `FinanceTab.tsx:26`, `/admin?tab=reception`, `/admin?tab=assignments`, `/students/:id`, `/families/:id`).
- Destructive tools: collapsed at the bottom behind a 44 px `aria-expanded` trigger, reachable, named confirm with "Keep the points" focused (Radix), "This cannot be undone" and consequences; `window.confirm` gone from Terms.
- Money as `Money`, never animated; counts with `CountTo` from the last shown value; `DataReveal` once per load.
- Phone: decision list first and readable at 375, names wrap, no overflow. Dark mode holds (all text and badges legible; only the Install bar fails).

## 5. Could not judge

- Motion: reduced motion was forced in every shot; all motion judgments are from code.
- Whether "Home" not being lit is the preview's URL or a real bug.
- Phone navigation menu, the tooltip/collapsed sidebar, and the Points tools opened (no screenshots).
- The loading states and the "Nothing needs a decision" empty state (no screenshots); judged from code only.
- Activity and AI actions tabs were skimmed for query changes only (none found besides presentation); not scored.
- Whether the overdue figures match the carry balances on real data (no live data access by rule).
