# R3-ADMIN-HOME - third independent review of the administrator home and the admin navigation

Reviewer: independent (built nothing here, wrote neither R1 nor R2).
Code reviewed: `git diff 24c2b5ba aurelia/adm-home-r3 -- src/` (4 commits, 29fc18cd..ea6b71c8; `aurelia/adm-home-r3` is an ancestor of HEAD and the home's files are identical on the branch and HEAD), plus `5cf480a9..HEAD` for the overdue arithmetic, `src/lib/navSections.ts` against `b38d1a50` (the menu R1 reviewed), `Layout.tsx`, `CheckBadge.tsx`, `useCheckProblems.ts`, `App.tsx`, `Admin.tsx`, `scripts/pgtest/navigation-reachability.test.mjs`.
Screenshots: `scratchpad/aurelia/review/w/h-admin-1280.png`, `h-admin-375.png`, `h-admin-dark-1280.png`, `h-admin-error-1280.png`; compared with `review/r2/admin-home-*.png` and `docs/project-aurelia/screenshots/before/admin-overview-1280.png`. Reduced motion was forced: motion judged from code, not seen. No database or network service was queried; nothing was built, type-checked or run.

## 1. Verdict

- Administrator home: **81/100 - NEEDS REFINEMENT** (R1 63, R2 75). Needs 95 with no category under 4; Performance is at 3.
- Admin global navigation (sidebar and top bar): **83/100 - NEEDS REFINEMENT** (R1 64). Needs 90; no category under 4.

## 2. Scoring

### Administrator home

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | The R2 ragged figures row is gone: Collected is its own band, the four counts share one baseline for their links (1280 shot y≈1612), decision rows stand on one grid with figures and verbs in true columns, both columns start on one rule (headings y≈343, captions y≈395, first rows y≈440). Left: the header orphans "more." (y≈269), "Open Finance" sits ~11 px above the line it is meant to share (y≈1389 vs 1400) with a ~35 px hole under the amount, the family overdue row breaks after a dangling "·" (y≈546-568), Points rows centre their "Open" while every other row sits on the title's baseline. |
| Information hierarchy and usability | 15 | 4 | 12 | Decisions first and complete (Checks included), header in two true parts, leaderboard moved to a closed bottom section; still "Register not taken" opens the class, and the only severity cue on overdue rows (ink "N billed months") measures account age, not lateness. |
| Animation and interaction (from code) | 15 | 4 | 12 | One entrance (`Page enter={false}`, `OverviewTab.tsx:96`), `CountTo` with id memory, `DataReveal` once, money never animated, fx `Disclosure` (reduced motion = instant), chevron rotation `motion-reduce:transition-none` (`HomeDisclosure.tsx:60`), token durations for hover; correct, nothing exceptional. |
| Functional completeness | 15 | 4 | 12 | Every part has loading / empty / failed / ready; the checks row now tracks the badge in every state; "Time not set" makes no clock claim. Left: overdue is still a browser money rule (backend), and round 3 introduced a day-rollover regression in Today (Minor below). |
| Navigation and discoverability (home only) | 10 | 4 | 8 | Every link resolves (checked in `App.tsx` / `Admin.tsx`); the one actionable agenda state still lands one hop from the register. |
| Responsive behaviour | 8 | 5 | 8 | 375 shot: decisions first, badges drop to their own line, figure and chevron columns hold, Collected stacks with its link under it, counts 2 x 2, Points rows chevron-only at 44 px, no overflow, nothing cut. |
| Accessibility | 7 | 4 | 5.6 | h1 > h2 > h3 holds (group captions and disclosure titles are h3), `aria-expanded`/`aria-controls`, Today rows have full `aria-label`s, `role="status"`/`role="alert"` where promised; decision rows have no composed name (the link reads "Bills needing review November 2026 bills 2 Review"). |
| Performance (from code) | 5 | 3 | 3 | Real gains (Points mount on open, one `useDecisions`, clock isolated), but the home still downloads every past invoice and every family (`AdminAlerts.tsx:79-87`), still runs `calculate-payroll` for "Collected", and `WhenNear`'s one-screen margin mounts the figures at load on any desktop viewport taller than ~600 px, so their reads are deferred only on phones. |
| Design consistency | 5 | 4 | 4 | One caption class for both columns, month words derived from the read's own key, tokens only; but `Stat` is bent with `[&>*:last-child]:mt-auto [&_a>span]:whitespace-nowrap` (`OverviewStats.tsx:127`) and `HomeDisclosure` re-implements a lazy disclosure beside the fx primitive. |
| **Total** | | | **80.6 = 81** | |

### Admin global navigation

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Seven quiet headings, none over eight entries, Home alone at the top and visibly current (1280 shot y≈103); still the "Install" control is a browser-drawn grey bar (y≈1909, worse in dark), "Sign out"/"Install" are a size larger than the entries, and "Move or end enrolments" wraps (y≈476-498). |
| Information hierarchy and usability | 15 | 4 | 12 | The lesson-monitor tools are together under Classes & lessons, "Classes" and "Move or end enrolments" are told apart by name, Money/Front desk short; 36 entries is still a long column (System falls below the fold at 1280). |
| Animation and interaction (from code) | 15 | 4 | 12 | Layout's `motion.main` fade removed, one arrival; gliding marker and folding headings unchanged. |
| Functional completeness | 15 | 5 | 15 | 36 entries, same 36 destinations as R1's menu (set-compared below), every route and tab real, reachability test-backed, palette deep links, Reports opens on Checks when it has problems. |
| Navigation and discoverability | 10 | 4 | 8 | Home lit on `/admin` with any non-`tab` query and on `?tab=overview`; one name ("Home") in header, breadcrumb and title; but an admin still lands on `/schedule` after sign-in (`Dashboard.tsx:20`). |
| Responsive behaviour | 8 | 4 | 6.4 | 375 header: 44 px menu button, "Home", bell, account; the phone menu sheet itself is not in any screenshot (judged from status and code only). |
| Accessibility | 7 | 4 | 5.6 | `aria-current="page"` (`Layout.tsx:339,519`), `aria-keyshortcuts`, Ctrl K off Apple; the dark Install bar's white-on-grey text is low contrast. |
| Performance (from code) | 5 | 4 | 4 | Negligible cost; one more `useCheckProblems` instance than strictly needed (Layout + home), cache-shared. |
| Design consistency | 5 | 4 | 4 | Sentence case throughout, Change password moved into the account menu, one shortcut label rule; footer controls off the entry type size. |
| **Total** | | | **83** | |

## 3. Earlier findings: status

### R2 findings (home)

| R2 finding | Status | Evidence |
|---|---|---|
| Major: figures row cramped and ragged | **Fixed** | `OverviewStats.tsx:224-268`: Collected band, then `StatRow columns={4}`; shortened periods; comparison one `whitespace-nowrap` phrase; links bottom-aligned (`COUNT_COLUMN`). 1280: four links at y≈1612; 375: 2 x 2, links aligned per row. Residue: "Open Finance" off the hint's baseline (Minor below). |
| Major: overdue rows one verdict, caveat on every row | **Partly** | Caveat once beside "MONEY" (`AdminAlerts.tsx:781-789`; 1280 y≈395, 375 under the caption); rows two lines (three for a family). Severity: `several` puts "N billed months" in ink at 2+ (`:421-429`), but that number is every past month with any bill, so in live data almost every family with history is "severe" (Minor below). Arithmetic still the browser's (backend). |
| Minor: badge and home disagree while loading | **Fixed** | Verified in 4(a). |
| Minor: visible figures do not add up | **Fixed, small residue** | Header "18 items ...: 2 balances to check and 16 more." (`OverviewTab.tsx:71-82`); 1280 figures 2+5+4+3+2 = 16. Residue: individual low-attendance rows (`count: 1`, no figure, `AdminAlerts.tsx:249-261`) are inside "more" without a figure; "MONEY 9" still mixes balances with queue counts (named by the caveat). |
| Minor: "Register not taken" opens the class | **Not fixed** (refused by builder as a link change; lead's) | `TodayAgenda.tsx:270` `to={/admin/classes/${s.classId}}` for every state. `/teacher/attendance` allows admin (`App.tsx`) per the status file. |
| Minor: lesson without times says Upcoming | **Fixed** | `phaseOf` returns null without both times (`:134-140`); `stateWords`/`StateBadge` claim only Held/Cancelled (`:166,177`); "Time not set" / "From 15:00" (`:263-280`); state line omitted when empty (`:267,285`). Not rendered (no fixture). |
| Minor: figures and queue month on device clock | **Partly** | Labels now derive from the read's own key (`OverviewStats.tsx:157-160`; queues `queues.month`), so a label always names the month shown; the keys are still `dayjs()` (device), lead's call. |
| Minor: leaderboard in the middle | **Fixed** | `home/PointsSection.tsx`: closed "Points" section last; 1280 y≈1728-1935. |
| Minor: "Lessons scheduled" answers no question | **Partly** | "Lessons ahead / Scheduled from today on": true, still unbounded (week bound is a filter change, lead's). |
| R2 Performance 3 | **Partly** | See 4(b), 4(c); the invoice history read is unchanged. |

R1 home findings left open by R2: Major 6 (browser money rule) **partly, by design, backend**; "Lessons scheduled" **partly** (above); performance **partly** (above). All other R1 home findings stay fixed (re-checked in the shots: one figure-column pattern, month words, Hanoi greeting, entrances).

### R1 navigation findings

| R1 finding | Status | Evidence |
|---|---|---|
| Major 9: sidebar naming and grouping | **Fixed** | `navSections.ts:122-175`: Home (no heading), People 4, Classes & lessons 8, Learning 8, Materials 3, Money 4, Front desk 2, System 6 = 36; monitor tools together; sentence case; matches R1's proposal almost exactly. |
| Major 8: admin lands on `/schedule` after sign-in | **Not fixed** (owner decision) | `src/pages/Dashboard.tsx:20` `navigate("/schedule")`. |
| Minor: one page, three names | **Fixed** | 1280 breadcrumb "Home"; 375 header "Home" (was "Dashboard"). |
| Minor: Home not current | **Fixed** | Home has `alsoOn ["/admin?tab=overview"]` and `currentWithout "tab"` (`navSections.ts:123`, `memberActive :241-247`); every 1280 shot shows Home filled. |
| Minor: ⌘K on Windows, duplicate Change Password | **Fixed** | Top bar "Ctrl K" in every 1280 shot; no Change Password button in the Ivory top bar. |
| Minor: Install unstyled, low contrast in dark | **Not fixed** | 1280 y≈1909 grey bar, dark shot white text on mid grey; the native `<install>` branch of `PWAInstallButton.tsx` is browser-drawn (navigation status "Needs the lead"). |
| Stacked main fade (shared with home Major 7) | **Fixed** | Layout's `motion.main` fade removed. |
| Mixed title / sentence case | **Fixed** | All 36 labels sentence case. |

## 4. Verified in code

**(a) Checks row and Reports badge show the same thing in every state of the hook: YES.**
Both read `useCheckProblems` (Layout `:91`, home `AdminAlerts.tsx:588`), same query keys, shared cache, same `useKept` set. Badge: `CheckBadge total={checks.total}` (`Layout.tsx:173,361`), nothing at 0, "99+" above 99 (`CheckBadge.tsx:9,30`), shown also while loading. Home (`AdminAlerts.tsx:497-560`): loading and total > 0 -> the same figure via `badgeFigure` ("99+" above 99) marked "Found so far", count withheld from group and header; loading and 0 -> no number; done and > 0 -> `badgeFigure(total)`; done, 0, notes -> a note with no number; done, 0 -> no row. Errors: each failed query gives no problems and a note in both. Layout's `enabled: role === "admin"` vs the home's `true` cannot split them: a disabled observer reads the same cache. One nuance kept honest: above 99 the row prints "99+" while the header adds the true count.

**(b) Collapsed Points mount nothing; figures mount near the viewport: YES, with one limit.**
`HomeDisclosure.tsx:27-33,68`: children are `null` until the first open (`mounted`), so PointsCentre's board / audit / terms queries and PointsResetControl's class and child lists do not run; the fx `Disclosure` renders an empty, `inert` panel. `WhenNear.tsx` mounts OverviewStats when within one viewport height (`rootMargin "100% 0px 100% 0px"`).
- Hidden from keyboard or screen reader? No in practice: the skeleton has no focusable element, but tabbing to "Open the schedule" (the last focusable before it, DOM order main then aside) scrolls the page to within a screen of the figures, so they mount before the next Tab. The placeholder is `role="status"` with "Loading the school's figures", so a screen reader that reaches it hears a loading state, not an empty one. Only a reader whose virtual cursor does not scroll the page could stay on the placeholder; not a realistic blocker.
- Layout jump? Yes, but off-screen: the skeleton is about 100 px shorter than the band plus a counts row with a comparison line (skeleton `OverviewStats.tsx:130-150` vs Stat label + figure + line + link). Because it mounts a screen ahead, the growth is below the viewport; a jump straight to the bottom (End, find-in-page to "Points") relies on the browser's scroll anchoring.
- Limit: at 1280 the figures start at y≈1190, inside 2 x the height of any desktop viewport over ~600 px, so they mount at load on desktop; the deferral only works on phones.

**(c) The clock tick re-renders only the agenda: YES, and that introduced a regression.** `useMinuteClock` lives in `AgendaList` (`TodayAgenda.tsx:248-249`); `TodayAgenda` and `PulseSentence` do not subscribe to it; `NowLine` keeps its own tick. Consequence: `useTodayAgenda` computes `todayKey()` only when `TodayAgenda` renders, which no longer happens each minute (R2 had the clock in `TodayAgenda`, base `24c2b5ba:TodayAgenda.tsx:199-200`), and `refetchOnWindowFocus` is off (`App.tsx:116`). A home left open across Hanoi midnight keeps yesterday's lessons, and `nowFraction` (time of day only) then calls yesterday's evening lesson "Upcoming". Minor below.

**(d) Overdue arithmetic and query byte-identical to 5cf480a9; only wording and layout changed: YES.** `git diff 5cf480a9 HEAD -- AdminAlerts.tsx` touches no line with the select, `.lt("month", currentMonth)`, the charged/paid sums, family netting, `> 0` / `<= 0` thresholds, severity rule or sort. Changes: titles, details, `count`, `amount`/`months`/`owing` carried from values already computed (`netDebt`, `group.netBalance`, `months.size`, `owingStudents`), presentation (`overdueDetail`, warn badge, caveat). Money is printed with `Money` instead of `formatVND` in the row (formatting only).

**(e) No query, write or link target changed in round 3: YES.** The round-3 diff's only target lines are `CHECKS_LINK` (unchanged constant), "Open Finance" `/admin?tab=finance` (was the Stat action with the same target), "Open the schedule" `/schedule` (class added). Counts' targets unchanged (`/students`, `/teachers`, `/admin?tab=classes`, `/schedule`; the last relabelled "See the schedule"). Agenda rows: `/admin/classes/${s.classId}` for every state, identical to `24c2b5ba:TodayAgenda.tsx:244`; the register deep link was not added. No `.from`/`.select`/filter/`invoke`/channel line changed; PointsCentre and both reset tools are unchanged files, only mounted later.

**(f) Header total is still a true count: YES.** `useDecisions` (`AdminAlerts.tsx:620-623`): `total` = sum of row counts, null when alerts failed, anything pending (checks "so far" included) or any count unavailable; `balances` = overdue rows (1 each). `PulseSentence` prints "N items ...: b balances to check and N-b more" only when `total` is known. 1280 check: 1+1+2+5+4+3+2 = 18. Caveat carried from R2: whether one bill can be both in "Bills needing review" and a Checks problem could not be judged without live data.

**(g) Every menu entry leads to a real route the admin may open, the active entry is marked, nothing lost: YES.** Set comparison of `ADMIN_GROUPS` paths at `b38d1a50` and HEAD: the same 36 destinations. Every path entry has a route allowing admin (`App.tsx:186-248`), every `?tab=` value is handled in `Admin.tsx` (18 tabs checked). `aria-current="page"` on the active entry (`Layout.tsx:339,519`); Home lit by `currentWithout`. The reachability test's admin list (`navigation-reachability.test.mjs:177-186`) is satisfied by the entries (Enrolments, Tuition by month, Resources, Vocabulary audit, Who's speaking, Video homework, Enrolment requests, Account & security, Home named Home); `/teacher/leaderboards` is contextual for admin there, as before.

## 5. Findings (most severe first)

No blockers.

**[Major] The home still prices overdue balances in the browser from every past invoice** - `AdminAlerts.tsx:79-170`. - Second money rule beside the pricing module, ignoring `carry_*`, and the heaviest read on the page; it is why the rows must say "may be" and carry a caveat, and why Performance stays at 3. - Fix: the server read in the status file ("Needs backend (round 3)": `admin_balances_to_check()`, payable from `carry.payable` and `recorded_payment`, months unpaid, oldest unpaid month); then drop "may be", the caveat and the ink months, and show "Unpaid since <month>". - backend + `AdminAlerts.tsx`.

**[Minor] Today does not roll over at Hanoi midnight (round-3 regression)** - 4(c); `TodayAgenda.tsx:43-46,248-249`. - On a front-desk PC left on the home overnight, yesterday's lessons stay and the evening one reads "Upcoming"; the header still says "2 lessons today". The greeting has the same staleness (`OverviewTab.tsx:34-41`, `useMemo([])`). - Fix: in `AgendaList`'s tick, compare `todayKey()` with the key the data was read for and call `queryClient.invalidateQueries({ queryKey: ["today-agenda"] })` (or hold a day-only state in `TodayAgenda` updated by that tick, so it re-renders once a day); recompute the greeting from the same tick. - `TodayAgenda.tsx`, `OverviewTab.tsx`.

**[Minor] The overdue severity cue measures account age** - `AdminAlerts.tsx:421-429`: ink and medium weight at `months >= 2`, where `months` = past months with any bill. Every family enrolled for two months or more gets the emphasis, whatever it owes and however recently. - It answers "whom to call first" with a number that does not mean that. - Fix until the backend read: drop the emphasis (keep the words plain), or emphasise by amount; with the backend read, emphasise months unpaid. - `AdminAlerts.tsx`.

**[Minor] "Register not taken" still opens the class** - `TodayAgenda.tsx:270`. Fix: the one line in the status file (`/teacher/attendance?session=<id>` for that state, "Open the register" in the label); the lead must name it. - `TodayAgenda.tsx`.

**[Minor] Collected band: link off the line's baseline, hole under the amount** - 1280 shot y≈1343 (amount), 1389 ("Open Finance"), 1400 (line); same in dark and error shots. Cause: `sm:items-end` aligns cell bottoms, and the 44 px `TextLink` box is taller than the text line; the `Stat` with no period still reserves its gap. - Fix: put the line and the link in one flex row `items-baseline justify-between` under the Stat, and give that Stat no bottom gap; re-shoot at 1024 / 1280. - `OverviewStats.tsx:227-235`.

**[Minor] Small typesetting faults** - header orphan "more." (1280 y≈269: cap the description at a measure that fits, or `text-wrap: balance` on the description); family overdue line breaks after a lone "·" (y≈546: put the separator inside the `whitespace-nowrap` span with "1 billed month"); Points rows centre "Open ⌄" vertically (y≈1812) while decision and agenda rows sit on the title baseline (`HomeDisclosure.tsx:43` `items-center` -> `items-baseline`). - `OverviewTab.tsx` / `PageHeader` usage, `AdminAlerts.tsx:424-429`, `HomeDisclosure.tsx`.

**[Minor] `WhenNear` defers nothing on desktop** - 4(b). With a one-screen margin the figures (y≈1190) mount at load on any desktop viewport; `calculate-payroll` and four realtime channels start on every visit. - Fix: margin `"0px 0px 200px 0px"` (the skeleton is shaped, so a later mount does not jump in view), or accept and say so in the status. - `WhenNear.tsx`.

**[Minor] Decision rows have no composed accessible name** - `AdminAlerts.tsx:794-797`: the link's name is its text run together ("Open audit items Finance > Audit 5 Review"), unlike Today's rows. - Fix: `aria-label` built like Today's (`"Open audit items: 5. Finance > Audit. Review"`; overdue: name, "may be overdue", amount, months, verb). - `AdminAlerts.tsx`.

**[Minor] Header "more" includes rows that show no figure** - individual low-attendance rows (`count: 1`, no figure) when three or fewer. Fix: give single-item Teaching rows the figure 1, or name them apart like the balances. - `AdminAlerts.tsx`, `OverviewTab.tsx`.

**[Minor] Primitive overrides** - `OverviewStats.tsx:127` arbitrary-variant overrides on `Stat`; `HomeDisclosure` duplicates `Disclosure` with lazy mount. Fix: the `actionAlign` / `TextLink nowrap` / `Disclosure lazy` props the status file proposes (primitives owner). 

Navigation:

**[Major] Admin does not land on Home after sign-in** - `src/pages/Dashboard.tsx:20`. Owner decision, still open since R1; the home's whole purpose is the first screen. Fix: `navigate("/admin")` for admin once the owner agrees.

**[Minor] Sidebar footer** - "Install" browser-drawn grey bar (1280 y≈1909; dark shot, low contrast), "Install" and "Sign out" a size larger than entries. Fix: render the native branch inside a styled wrapper or hide it in favour of the ghost button; `text-hec-small` for both footer rows. - `PWAInstallButton.tsx`, `Layout.tsx:429`.

**[Minor] "Move or end enrolments" wraps in the 224 px sidebar** (y≈476-498) - the only two-line entry. Fix: "Move enrolments" with the "end" in keywords, or "Enrolment changes". - `navSections.ts:133`.

## 6. Fresh look

Read cold, this is now a calm, credible operator's first screen. The question "what needs a decision" is answered above the fold with a list whose numbers add up, whose failures say so, whose rows go somewhere, beside a Today column whose states mean something. The figures band is finally composed (one money figure, four counts, links on a line), the leaderboard no longer interrupts, the error state is exemplary (no zeros, no all-clear, no group numbers over unreadable rows), dark mode loses nothing (warn badges and brass figures legible in `h-admin-dark-1280.png`), and the phone form is the best of the three rounds. What stops it at "excellent, not exceptional": a handful of typesetting slips a premium flagship should not have, the overdue group still built on a browser estimate it must apologise for, and a regression from the performance work (the agenda no longer follows the day).

Which categories cannot reach 4 without backend: **Performance** (3). The invoice-history read is the bulk of the home's cost; with `calculate-payroll` still behind "Collected", only the server read moves it. It costs about 4 points now: Performance 3 -> 4 (+1) and Functional completeness 4 -> 5 (+3, once the overdue rows are the server's and the midnight rollover is fixed). **With the backend item fixed: about 85/100.** Reaching 95 then needs 5s in craft, hierarchy (severity from real months unpaid, register deep link) and accessibility, which are front-end work.

## 7. Genuinely good: keep

- `DecisionsProvider` / `useDecisions` as the one model for list, groups and header; totals only when everything is known.
- The checks row's mirror of the badge, state by state, "99+" included.
- `ROW_GRID`: icon | words | figure | action as true columns across groups, and Today on the same rhythm with `GROUP_CAPTION` shared.
- Mount-on-open for Points; `WhenNear`'s shaped placeholder with a status label.
- "Time not set" making no clock claim; the caveat said once.
- The navigation regrouping (same 36 destinations, monitor tools together, Home current, one name).

## 8. Could not judge

- The checks row in loading / 99+ / notes states, "Register not taken", "In progress", "Time not set", `billsFailed`: no fixture rendered them; code only.
- Motion: reduced motion forced; code only.
- Widths 640-1279 px (no 1024 or 1440 shot this round): by the code, at 1024 the count columns are ~160 px and the context may wrap to two lines; links stay aligned.
- The admin phone menu sheet; scroll-anchoring behaviour in Safari for the figures mount.
- Overlap between "Bills needing review" and Checks bill problems in the header total (needs live data).
