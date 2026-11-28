# R2-ADMIN-HOME - second independent review of the administrator home

Reviewer: independent (did not build it, did not write R1). Scope: the administrator home only (the sidebar, top bar, breadcrumb and sign-in landing are the navigation round's and are not scored here).
Code reviewed: `git diff 238ead0f aurelia/adm-home-r2 -- src/` (7 commits, 15023eb7..7edf1f1f), merged into HEAD f879eb1a; the home's files are identical on the branch and HEAD (only `Layout.tsx` differs, from the navigation round). `git diff 238ead0f HEAD -- src/hooks/useFinanceSummary.ts`: only the documented `billsFailed?` field and the `error: invoicesError` destructure; no query, arithmetic or other field changed.
Screenshots: `scratchpad/aurelia/review/r2/admin-home-1280.png`, `admin-home-375.png`, `admin-home-dark-1280.png`, `admin-home-error-1280.png`; compared with `review/c1/` and `docs/project-aurelia/screenshots/before/admin-overview-1280.png`. Reduced motion was forced: motion judged from code, not seen. No database or network service was queried.

## 1. Verdict

- Administrator home: **75/100 - NEEDS REFINEMENT** (R1: 63/100). Needs 95 with no category under 4; two categories are at 3.

## 2. Scoring

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 3 | 12 | Headings and first captions now share a rule ("Needs a decision"/"Today" both y≈264, "MONEY"/"LESSONS" y≈307 in the 1280 shot) and the figures hole is gone, but the new five-across figures row is cramped: the students comparison wraps into three lines with its dash glyph stranded mid-height, "Open the schedule" breaks over two lines with its arrow detached at the column's right edge, and the five action links sit at four different heights (1280 shot y≈1208-1284); each overdue row is now four lines with the same disclaimer repeated. |
| Information hierarchy and usability | 15 | 4 | 12 | Reports > Checks is now in the list, the header counts items, Today says "Register not taken" and every Today row opens its class; still the public leaderboard sits mid-page, and the figure column shows 16 while the header says 18. |
| Animation and interaction (from code) | 15 | 4 | 12 | One entrance now: `Page enter={false}` (`OverviewTab.tsx:76`), Layout's `motion.main` fade removed by the navigation round (`Layout.tsx:571-575`), leaving the Admin tab cross-fade (`Admin.tsx:79-86`, honours motion level Off); `CountTo` with id memory, `DataReveal` once, money never animated, `NowLine` live only inside the lesson. |
| Functional completeness | 15 | 4 | 12 | `billsFailed` separates "not read" from "nothing billed" (`OverviewStats.tsx:161-176`); checks row has loading / some / note-only states; Today has before / live / after-unmarked / ended / held; overdue is still a browser money rule (now labelled "May be overdue" with its limit); a lesson with no times reads "Upcoming" all day. |
| Navigation and discoverability (home only) | 10 | 4 | 8 | Every Today row and the new checks row link to real routes (`App.tsx:194` `/admin/classes/:id`; `CHECKS_LINK` = the badge's own target `Layout.tsx:169`); "Register not taken" opens the class, not the register itself. |
| Responsive behaviour | 8 | 4 | 6.4 | 375 shot: decisions first, names wrap, chevrons replace verbs, counts 2 x 2 then Collected full width, no overflow; the overdue rows are long (five lines each) on a phone. |
| Accessibility | 7 | 4 | 5.6 | h1 > h2 > h3 holds (group and "Lessons" captions are h3), each Today link has a full `aria-label` including the state word (`TodayAgenda.tsx:241`), state badges are icon + word, `role="status"` for "Still reading some counts…", `role="alert"` errors. |
| Performance (from code) | 5 | 3 | 3 | Unchanged heavy reads remain (every past invoice and every family on each home load, `AdminAlerts.tsx:70-78`; `calculate-payroll` behind `useFinanceSummary` only for "Collected"; four realtime channels in `OverviewStats`); the checks queries are shared with Layout's cache, so no new request, but `useCheckProblems` now runs in three hook instances per render. |
| Design consistency | 5 | 4 | 4 | Month in words everywhere (reset tools, bills, toasts), "month(s)" gone, one figure-column pattern for every multi-item row; `OverviewStats` still derives its month from the device clock (`OverviewStats.tsx:110-111`) while the header and Today use Hanoi. |
| **Total** | | | **75** | |

## 3. R1 findings: status

Majors 8 (sign-in landing) and 9 (sidebar) and the navigation minors (one page three names, Home not current, ⌘K / Change Password, Install) belong to the navigation round and are not re-scored.

| R1 finding | Status | Evidence |
|---|---|---|
| Major 1: list omits Reports > Checks; all-clear beside a red badge | **Fixed** | `AdminAlerts.tsx:436-484` `checksRow` reads `useCheckProblems(true)` (`:506`), same hook and query keys as Layout (`Layout.tsx:91,173`); `count: checks.total`; link = the badge's target. All-clear (`:618`) now requires `!pending && !unavailable` and no rows, so it cannot coexist with a non-zero `checks.total`. Not seen rendered: the preview's checks are 0 in every shot (no Reports badge either). Residue: see Minor "badge and home disagree while loading". |
| Major 2: ended unmarked lesson says "Upcoming"; "0 of n marked" noise | **Fixed** | `TodayAgenda.tsx:133-191`: `phaseOf` from `nowFraction` (Hanoi), `after && unmarked` -> warn "Register not taken"; `marksLine` returns null with no marks (`:151`). 1280/375 shots: "0 of 1 marked" gone. R1's suggested deep link to the register was replaced by the class page (Minor below). |
| Major 3: header counts rows | **Fixed, small residue** | `useDecisions` sums `count` (`AdminAlerts.tsx:529-530`); 1280 shot "18 items" = 1+1+2+5+4+3+2. Residue: the two family rows carry no figure, so the visible figures add to 16 and "MONEY 9" to 7 (Minor below). |
| Major 4: group counts include unreadable rows | **Fixed** | `groupSum` returns null on any unknown row (`:595-602`); error shot: "MONEY", "ADMISSIONS", "FRONT DESK" have no number. |
| Major 5: "Nothing billed yet" can be a failed read | **Fixed** | `useFinanceSummary` adds `billsFailed` only; `OverviewStats.tsx:161-172` shows "Unavailable" + "…could not be read, so nothing is shown"; "Nothing billed yet" only after a successful empty read. Code only: no screenshot of either state. |
| Major 6: danger-red overdue is a browser money rule | **Partly** (by design) | Arithmetic untouched; tone warn, badge "May be overdue", "Estimated from the bills alone…" (`:393-414`); dark and light shots legible. Still a second money rule on the home; R1's "restore severity" not done: `severity` high vs medium now changes only sort order, every overdue row looks identical. Needs the backend read the status file describes. |
| Major 7: three stacked entrances | **Fixed** | `enter={false}` on OverviewTab/ActivityTab/AiActionsTab; Layout fade removed (navigation round, `Layout.tsx:571-575`). One fade remains (Admin tab cross-fade). Judged from code, not seen. |
| Minor: headings off baseline; figures hole | **Baseline fixed; hole fixed but replaced by a cramped row** | 1280 shot; see Major "figures row" below. |
| Minor: "Active students · Enrolled now" overstated | **Fixed (wording)** | Period "With a current or upcoming enrolment", comparison "As many as were enrolled in October" (`OverviewStats.tsx:96-105,197`). |
| Minor: "Lessons scheduled · From today on" unbounded | **Partly** | Relabelled "Every future lesson on the timetable" (true); still a figure that answers no question. |
| Minor: reset confirmation overstates, raw `2026-11` | **Fixed** | `PointsResetControl.tsx` "in November 2026 … Other months are not touched", economy-mode exception named; `LeaderboardResetControl.tsx` month in words, function name removed from help. |
| Minor: ungraded row pattern; "month(s)" | **Fixed** | "Ungraded submissions" + figure 3 + "Review" (1280 shot); `billedMonths` (`:57`). |
| Minor: greeting / today on the device clock | **Fixed for greeting and Today; not for the figures** | `nowBangkok()` (`OverviewTab.tsx:32`), `todayKey()` (`TodayAgenda.tsx:44`); `OverviewStats.tsx:110-111` and the alert/queue month keys still use `dayjs()` (device). |
| Minor: public leaderboard in the middle of the home | **Not fixed** | 1280 shot y≈1380-1760; deferred to the lead. |
| Performance (R1 table) | **Not fixed** | Reads unchanged; deferred to backend. |

## 4. Verified in code

**(a) The Checks row shows exactly the number the Reports badge shows, in every state: NO (loading), yes otherwise.**
- Some: badge `CheckBadge total={checks.total}` (`Layout.tsx:173,361`); home `figure: checks.total` (`AdminAlerts.tsx:463`). Same hook, same query keys, same `kept` set (localStorage + event). Yes, except over 99: the badge prints "99+" (`CheckBadge.tsx:30`), the home the exact number.
- Zero, all checks ran: badge renders nothing (`CheckBadge.tsx:9`); home has no row (`checksRow` returns null). Yes.
- A check that could not run (`total 0`, notes): badge nothing; home a muted note row with no number (`:469-481`), which also withholds the header total. Consistent (no number in either). Yes.
- Loading: `useCheckProblems` computes `total = report.problems.length` from whatever queries have answered (`useCheckProblems.ts:177-200`), so the badge can show a partial count (for example 3 from this month's gaps while attendance is still running); the home shows "Still checking…" with no number (`AdminAlerts.tsx:437-451`). The home is the honest one, but the two disagree for the length of the load. The fix belongs to the badge (lead's `Layout.tsx`: `total={checks.isLoading ? 0 : checks.total}`), not the home.

**(b) Header total is a true count of items and omitted when any count is unknown: YES.**
`total` is null when `alertsFailed || pending || unavailable` (`AdminAlerts.tsx:527-530`); `unavailable` covers queue rows, the "Review queues" row and the checks note row (all `count: null`, not pending). `OverviewTab.tsx:55-67` prints no decisions sentence while pending and "Some counts could not be read, so no total is given." when null. Counts: 1 per family/child row, queue counts, ungraded count, low-attendance count, `checks.total`. Verified against the 1280 shot (18). Caveat: it counts a "may be overdue" family as one item and adds Checks problems to queue counts without checking overlap between "Bills needing review" and the checks' bill problems (could not judge whether one bill can be in both).

**(c) Agenda states from the component's own data, on the Hanoi clock; "Register not taken" never for a lesson in progress or cancelled: YES.**
Inputs are only `startTime`, `endTime`, `status`, `attendance`, `marksUnavailable` (`TodayAgenda.tsx:133-191`). `nowFraction` reads `Asia/Ho_Chi_Minh` (`NowLine.tsx:17-40`); the day key is `todayKey()` = `dayjs().tz()` with default `Asia/Bangkok` (`date.ts:9,17`, same offset). `Cancelled` is checked first and the read excludes it (`.in("status", ["Scheduled","Held"])`, `:53`); `live` is checked before `after && unmarked`; a failed register read is never "not taken" (`unmarked` requires `!marksUnavailable`). Clock re-read each minute with cleanup (`:121-128`). Caveat: a lesson with no times (`phase === null`) falls through to "Upcoming" (`:166,190`), which is a claim about the clock the comment at `:132` says it does not make.

**(d) Overdue rows keep the old arithmetic; only wording and tone changed: YES.**
`AdminAlerts.tsx:70-156` against `238ead0f` lines 54-137: same select, same `.lt("month", currentMonth)`, same per-student charged/paid sums, same family netting, same `> 0` thresholds, same severity rule and sort, same links (`/students/:id`, `/families/:id`). Changed: title (name only), detail text, `count: 1`, warn icon and badge, verb "Check the bills".

**(e) No query, write or link target changed other than the named ones: YES.**
Queries in `useAdminAlerts`, `useAdminQueues`, `useTodayAgenda` (select, filters, order), `OverviewStats` and both reset tools (function names, bodies, `unlockHeaders()`) are unchanged. Additions are the named ones: `useCheckProblems(true)` (cache shared with Layout, no new request), `useFinanceSummary.billsFailed`, Today's `classId` (already selected as `class_id`) and its link `/admin/classes/:id` (route exists, `App.tsx:194`), the checks link (the badge's own target), the agenda date value via `todayKey()` (R1 named it). Queue link targets are byte-identical. `PointsCentre.tsx` and `home/PointsAdministration.tsx` are untouched in this round.

## 5. Findings (most severe first)

**[Major] The new figures row is cramped and ragged at 1280** - `admin-home-1280.png` y≈1110-1290 (same in dark and error shots): four count columns of ~110 px; "With a current or upcoming enrolment" wraps to two lines, "As many as were enrolled in October" to three with the "same" dash icon floating at mid-height beside it; "Open the / schedule" wraps with its arrow detached at the column edge; the links sit at y 1284, 1208, 1208, 1220-1236 and 1228. Cause: `OverviewStats.tsx:193` `lg:grid-cols-6` with long periods (`:197,217`) and the comparison's `inline-flex items-center` (`Stat.tsx:68-70`). - The home's figures are what an owner scans after the decisions; a ragged row reads as unfinished on the flagship page and is a regression from R1's 3-column row. - Fix: Collected on its own full-width row first (it is the only money figure), then the four counts in `lg:grid-cols-4` (each ~190 px); shorten periods ("Current or upcoming enrolment", "Future lessons on the timetable") and the comparison ("Same as October"); in `OverviewStats` give each Stat `className="h-full"` and push the action to the bottom (or pass a prop to `Stat` for `mt-auto` on the action) so links share one baseline; `whitespace-nowrap` on short action labels or shorten to "Schedule". Re-shoot at 1024 and 1280. - `src/components/admin/OverviewStats.tsx` (the `Stat` change, if needed, is the primitives owner's).

**[Major] Overdue rows: one verdict for every case, and the caveat repeated on every row** - `AdminAlerts.tsx:393-414`; 1280 shot: each overdue row is four lines, two of them the same sentence; 375 shot: five lines each. `severity` (`:126,149`) now changes only the sort. - With twenty families this group becomes a wall of identical disclaimers, and a family three months behind looks the same as one a week late: the decision the admin needs (whom to call first) is not visible. - Fix (presentation only, arithmetic untouched): put the caveat once, as a caption under the Money heading when any overdue row exists ("Balances estimated from the bills alone; credit carried between months is not counted."); keep "May be overdue" but add the billed-months fact as the figure-column text or a second badge for `months >= 2` ("2+ billed months", warn) so severity is visible again; keep the server read as the real fix (status file "Needs backend"). - `src/components/admin/AdminAlerts.tsx`.

**[Minor] Badge and home disagree while the checks load** - see 4(a). Fix in `Layout.tsx` (hide the badge while `checks.isLoading`), lead's file; and print "99+" on the home's figure only if the badge keeps it (or have both print the exact number).

**[Minor] The visible figures do not add up to the header or the group number** - 1280 shot: header 18, figures 2+5+4+3+2 = 16; "MONEY 9", figures 7. The per-family rows count 1 but show no figure. - R1's credibility point survives in a smaller form. - Fix: header in two parts built from the same model ("2 families may be overdue; 16 items wait in review queues"), or show "1" in the figure column of single-item rows in Money. - `OverviewTab.tsx`, `AdminAlerts.tsx`.

**[Minor] "Register not taken" opens the class, not the register** - `TodayAgenda.tsx:244`. - The one actionable state on the agenda needs an extra hop. - Fix: when the state is "Register not taken", link to the attendance deep link R1 named (`/teacher/attendance?session=<id>`, if it accepts an admin) or the class page with the session drawer open; keep the class page for other states. - `TodayAgenda.tsx`.

**[Minor] A lesson without times says "Upcoming" all day** - `TodayAgenda.tsx:159-167,190`. Fix: `phase === null` -> neutral "Time not set" (or the status word only). - `TodayAgenda.tsx`.

**[Minor] Figures and queue month on the device clock** - `OverviewStats.tsx:110-111`, `AdminAlerts.tsx:64,282`. Near midnight on the 1st, or for an admin abroad, "Collected" and "Bills needing review" name a different month from the header. Fix: `nowBangkok()` for the labels now; the keys when the lead names it. - `OverviewStats.tsx`, `AdminAlerts.tsx`.

**[Minor] Points and leaderboards still occupies the home's middle** - 1280 shot y≈1380-1760. Unchanged from R1; needs the lead to give it a home on the Leaderboard page and leave one link here. - `OverviewTab.tsx`.

**[Minor] "Lessons scheduled" still answers no question** - `OverviewStats.tsx:215-219`. Bound to "This week" (named fix) or drop it; that would also free a column for the figures row.

## 6. Fresh look: is this the first screen of a premium school operating system?

Closer than R1, not yet. The top half now does the job: a dated greeting, one true sentence, a decision list that is complete (Checks included), honest about what it could not read, and a Today column whose states mean something and whose rows go somewhere. The error shot is exemplary: no zeros, no all-clear, no numbers beside unreadable groups. What keeps it from premium is the lower half: the figures row is visibly squeezed, the overdue rows trade one problem (false red) for another (wordy sameness), and a public leaderboard still sits between the figures and the tools. No new truth or money problem was introduced: the corrective round changed presentation only, as instructed.

## 7. Genuinely good: keep

- `useDecisions` as the one model for list, groups and header (`AdminAlerts.tsx:503-545`); a total only when everything is known.
- The checks row reusing the badge's hook, with "a check that cannot run is a note, not a number".
- `billsFailed` as an additive, documented field; the hint no longer hedges.
- Today's state machine (`phaseOf` / `stateWords`), the full `aria-label` per row, and the "Lessons n" caption aligned with "Money".
- One entrance; money never animated; month names in words in the destructive tools with accurate consequences.

## 8. Could not judge

- The checks row in any state, `billsFailed`, "Register not taken", "Ended", "In progress" and loading: the preview data did not produce them (no screenshot); judged from code only.
- Motion: reduced motion forced; judged from code.
- Whether "Bills needing review" and the checks' bill problems can count the same bill twice in the header total (needs live data, not queried by rule).
- Whether `/teacher/attendance?session=` accepts an admin (not traced).
- 640-1023 px widths (no screenshot); by the code the four counts sit at ~150 px each there, likely similar wrapping.
