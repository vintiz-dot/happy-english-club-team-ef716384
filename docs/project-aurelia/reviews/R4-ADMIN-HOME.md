# R4-ADMIN-HOME - fourth independent review of the administrator home and the admin navigation

Reviewer: independent (built nothing here, wrote none of R1-R3).
Code reviewed: `git diff 21b3a7aa^1 21b3a7aa -- src` (the round-4 merge: `useHanoiDay.ts` new, `TodayAgenda.tsx`, `AdminAlerts.tsx`, `OverviewStats.tsx`, `OverviewTab.tsx`, `HomeDisclosure.tsx`, `WhenNear.tsx`, `navSections.ts`, `Layout.tsx`), the home's files as they stand at HEAD, and what they reach: `TeacherAttendance.tsx`, `useTodayLessons.ts`, `GlobalCalendar.tsx`, `breadcrumbs.ts`, `AdminTopBar.tsx`, `PWAInstallButton.tsx`, `UnderlineTabs.tsx`, `SectionTabs.tsx`, `useIdentity.ts`, `Admin.tsx`, `App.tsx`, `Dashboard.tsx`, `scripts/pgtest/navigation-reachability.test.mjs` (read, not run).
Screenshots (made-up data, reduced motion forced): `scratchpad/aurelia/review/r4/h-admin-1280.png`, `h-admin-375.png`, `admin-students-1280.png`, `admin-finance-1280.png`, `admin-level-defence-1280.png`, `admin-class-375.png`, `admin-schedule-375.png`. `review/w/h-admin-dark-1280.png` was looked at for dark mode and PREDATES round 4 (it still shows "Move or end enrolments"); `h-admin-error-1280.png` was not re-judged. Motion judged from code, not seen. Nothing was built, type-checked, tested or run; no database was queried.

Note on the shots: `h-admin-1280.png` is a 1280 x 1400 viewport capture, so the four counts, the phone form of "Collected" and the Points section are NOT in any round-4 shot.

## 1. Verdict

- Administrator home: **81/100 - NEEDS REFINEMENT** (R1 63, R2 75, R3 81). Needs 95 with no category under 4; Performance is 3.
- Admin navigation (sidebar, section tabs, top bar, breadcrumbs, palette): **81/100 - NEEDS REFINEMENT** (R1 64, R3 83). Needs 90; Navigation and discoverability is 3.

The home's round-4 fixes are real (midnight rollover, composed row names, Collected baseline, desktop deferral, header arithmetic), but the remaining points are the backend money read, and the one named link change lands the admin on a page that cannot serve them. The navigation lost two points against R3 because this review found defects R3 did not look at (detail pages named "Detail", active entry scrolled out of sight, a tab strip with no scroll cue), not because round 4 broke anything there.

## 2. Scoring

### Administrator home

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | Collected now reads as one block: amount y≈1343, line and "Open Finance" on one baseline y≈1378 (`h-admin-1280`); both columns start on one rule (headings y≈343, captions y≈395); but the "·" fix only moved the fault: "· billed for 1 month" now STARTS a line (1280 y≈568; 375 y≈484 and y≈635), and the header still ends on a two-word line "16 more." (1280 y≈269). |
| Information hierarchy and usability | 15 | 4 | 12 | Decisions first, groups and figures in true columns, "billed for N months" no longer dressed as lateness; but the overdue rows are still SORTED by account age (`AdminAlerts.tsx:135,160,278-279`), so the order still implies a priority the data does not mean. |
| Animation and interaction (from code) | 15 | 4 | 12 | Nothing new animates; one entrance (`Page enter={false}`), `CountTo` with id memory, money never animated, `DataReveal` once, disclosure instant under reduced motion; the new day/part-of-day state cannot replay anything (state set only when the string differs). Correct, not exceptional. |
| Functional completeness | 15 | 4 | 12 | Four states everywhere, midnight rollover fixed for the agenda, header and greeting; still the browser money rule, unbounded reads that a row cap could silently cut (Major 3), device-clock keys for figures, alerts and queues that do not roll over, and the register link lands on an empty teacher page (Major 1). |
| Navigation and discoverability (home only) | 10 | 4 | 8 | Every home link resolves to a route the admin may open; the agenda's actionable row now reaches the register sheet, but through a page the reachability test itself declares "not for" the admin (`navigation-reachability.test.mjs:101`). |
| Responsive behaviour | 8 | 5 | 8 | 375: decisions first, caveat under the caption, figures and chevrons in fixed columns, long titles wrap, nothing cut, no overflow (`h-admin-375`). Collected at 375 not shown this round (code: line, then link under it). |
| Accessibility | 7 | 4 | 5.6 | Every linked decision row now has one composed name (`rowName`, `AdminAlerts.tsx:364-372`, overdue via `overdueSpoken` `:465-476`), the visible verb at its end (label-in-name holds); h1 > h2 > h3, `role="status"`/`role="alert"` as promised; contrast of the faint caption and caveat could not be measured. |
| Performance (from code) | 5 | 3 | 3 | `WhenNear` now defers the figures on a desktop too (`rootMargin "0px 0px 200px 0px"`); still every past invoice and every family on each load (`AdminAlerts.tsx:79-87`) and `calculate-payroll` behind one figure; four independent minute timers for two day values (trivial). |
| Design consistency | 5 | 4 | 4 | Tokens only; overrides shrank (`COUNT_COLUMN`, `NOWRAP_LINK`) but remain arbitrary variants on `Stat`/`TextLink`, `HomeDisclosure` still sits beside fx `Disclosure`, and one-item rows now follow two rules (money: no figure; teaching: "1"). |
| **Total** | | | **80.6 = 81** | |

### Admin navigation

| Category | Weight | Rating | Points | Evidence |
|---|---|---|---|---|
| Visual craftsmanship | 20 | 4 | 16 | "Enrolment changes" fits on one line in every 1280 shot (y≈487); seven quiet headings; but the footer now disagrees with itself more than before: "Install" is still a browser-drawn grey bar, centred (`admin-students-1280` y≈1109, `admin-finance-1280` y≈1409), directly above a left-aligned ghost "Sign out". |
| Information hierarchy and usability | 15 | 4 | 12 | Grouping and naming hold (36 entries, Home alone and lit, monitor tools together); 36 entries is still a long column and the current entry can sit below the fold (Finance). |
| Animation and interaction (from code) | 15 | 4 | 12 | One arrival; gliding marker; Admin tab cross-fade 140 ms out / 240 ms in with `AnimatePresence mode="wait"` (`Admin.tsx:78-86`), legacy `dur` values rather than the contract's `tab`/`page` tokens, and the new tab mounts only after the exit. |
| Functional completeness | 15 | 5 | 15 | Every entry opens a route that admits the admin and every `?tab=` is handled (4(d)); the reachability test covers entries and palette shortcuts. |
| Navigation and discoverability | 10 | 3 | 6 | The admin still lands on `/schedule` after sign-in (`Dashboard.tsx:20`); the four detail pages an admin uses most are called "Detail" in the phone header, the breadcrumb leaf and the browser tab (Major 2; `admin-class-375` shows the fixture's id "Cls A1" where production shows "Detail"); the active entry is not scrolled into view (`admin-finance-1280`: no lit entry visible). |
| Responsive behaviour | 8 | 4 | 6.4 | 375 header: 44 px menu button, title, bell, account; but the class workspace's tab strip is cut mid-word ("Le", `admin-class-375` y≈340) with no fade, so Leaderboard and Settings are hidden on a phone; the phone menu sheet is in no shot. |
| Accessibility | 7 | 4 | 5.6 | `aria-current="page"` (`Layout.tsx:339,519`), `aria-keyshortcuts`, Ctrl K off Apple; a screen reader hears "Detail" as the page name on detail pages; the dark Install bar (pre-round shot) is low contrast. |
| Performance (from code) | 5 | 4 | 4 | Negligible: the shell's `useCheckProblems` shares the home's cache. |
| Design consistency | 5 | 4 | 4 | Sentence case and one shortcut label rule; but two tab strips behave differently (`SectionTabs` fades a clipped edge, `UnderlineTabs` does not), and breadcrumb depth depends on how a page is routed ("Students" alone vs "Home > Finance" for two entries of the same menu). |
| **Total** | | | **81** | |

## 3. R3 findings: status

| R3 finding | Status | Evidence |
|---|---|---|
| Major: overdue priced in the browser from every past invoice | **Not fixed** (backend; unchanged by design) | `AdminAlerts.tsx:79-170` byte-for-byte the same arithmetic; caveat once beside MONEY (1280 y≈395). |
| Minor: Today does not roll over at Hanoi midnight | **Fixed** | `home/useHanoiDay.ts`; `useTodayAgenda` keys on `useHanoiDayKey()` (`TodayAgenda.tsx:49-51`); greeting and date from the same hooks (`OverviewTab.tsx:42-48`). See 4(a). Residue: the figures, alerts and queues still key on the device clock and do not roll over (Minor below). |
| Minor: severity cue measures account age | **Partly** | Emphasis gone: "billed for N months" plain secondary text (`AdminAlerts.tsx:441-455`; 1280 y≈468). The sort still puts `months >= 2` first (`:135,160,278-279`), so order still reads as priority. |
| Minor: "Register not taken" opens the class | **Fixed as asked, lands badly** | `TodayAgenda.tsx:180-182,276-278` link to `/teacher/attendance?session=<id>`, name ends "Open the register". The destination cannot serve an admin: new Major 1. |
| Minor: Collected link off the baseline, hole under the amount | **Fixed at 1280** | Amount y≈1343, line and link y≈1378 on one baseline (`OverviewStats.tsx:236-249`, `sm:items-baseline`, `sm:-my-3`). Phone not in a shot. |
| Minor: header orphan "more." | **Partly** | `keepLastWordsTogether` (`OverviewTab.tsx:104-107`): the two last words now wrap together, giving a two-word last line "16 more." (1280 y≈269). The measure, not the last word, is the problem. |
| Minor: family overdue line breaks after a lone "·" | **Not fixed in effect** | The separator now leads the wrapped part, so a line starts with "·" (1280 y≈568; 375 y≈484 and y≈635). |
| Minor: Points "Open" centred | **Fixed in code, not seen** | `HomeDisclosure.tsx:44` `items-baseline`; Points is in no round-4 shot. |
| Minor: `WhenNear` defers nothing on desktop | **Fixed** | `WhenNear.tsx:19,36`: 200 px below the fold; at 1280 x 800 the figures (top y≈1190) wait for a scroll. |
| Minor: decision rows have no composed name | **Fixed** | `rowName()` on every linked row (`AdminAlerts.tsx:364-372,837`). |
| Minor: header "more" includes rows with no figure | **Fixed, with a side effect** | `figure: a.count` for every teaching row (`:505`); a single child's low-attendance row now shows "1" while a single family's balance shows nothing (Minor below). |
| Minor: primitive overrides | **Partly** | `COUNT_COLUMN` smaller (`OverviewStats.tsx:132`), `NOWRAP_LINK` shared; still arbitrary variants; `HomeDisclosure` stays. Needs the primitives' `actionAlign` / `nowrap` / `lazy` props (lead). |
| Major (nav): admin lands on `/schedule` after sign-in | **Not fixed** (owner) | `src/pages/Dashboard.tsx:20`. |
| Minor (nav): sidebar footer | **Partly** | "Sign out" now `text-hec-small`, regular, `px-3` (`Layout.tsx:430-434`); the native `<install>` branch ignores the class (`PWAInstallButton.tsx:78-89`): still a grey bar in every round-4 1280 shot. |
| Minor (nav): "Move or end enrolments" wraps | **Fixed** | `navSections.ts:135` "Enrolment changes", old words kept in keywords; one line at y≈487 in all 1280 shots. |
| Carried from R2: device month keys; "Lessons ahead" unbounded | **Not fixed** (lead) | `OverviewStats.tsx:34,165`; `AdminAlerts.tsx:73,296`; `OverviewStats.tsx:56-60`. |

## 4. Verified in code

**(a) Does the agenda change day at Hanoi midnight without a reload? YES.** `useHanoiValue` (`useHanoiDay.ts:27-43`) reads `nowBangkok().format("YYYY-MM-DD")` every 60 s and on `visibilitychange`, and calls `setValue` with the string; an equal string is a React bail-out, so readers re-render only when the day changes. `useTodayAgenda` puts that key in `queryKey: ["today-agenda", today]` and uses it as the `.eq("date", today)` filter (`TodayAgenda.tsx:49-57`): a new key is a new read, with the same value `todayKey()` gave (`date.ts:17-19` = `dayjs().tz()`, default zone Asia/Bangkok). `PulseSentence` calls the same hook, so "N lessons today" follows; the greeting's date is `dayjs(dayKey)` and its word `useHanoiPartOfDay`. Timers and the listener are removed on unmount. Limits: up to 59 s late; each of the four hook instances runs its own timer, so for under a minute the header and the list may name different days; the day's other figures ("Lessons ahead from today on", the alerts' month, the queues' month) are keyed on the device clock, are not in a day-keyed query, and `refetchOnWindowFocus` is off, so after midnight they stay on yesterday until a realtime event or a 5-minute stale refetch on remount.

**(b) Is every figure traceable to a read, and is a failed read shown as a failure, never 0? YES for failures; with one truth risk for completeness.**
- Collected: `useFinanceSummary` (`OverviewStats.tsx:169`); loading "Loading…", error or `billsFailed` "Unavailable" with a sentence, an empty month "Nothing billed yet"; money via `Money`, not animated (`:204-223`).
- Students / Teachers / Classes / Lessons ahead: one query, each count `null` on its own error -> "Unavailable" (`:63-81,87-95`); a whole failure -> `ErrorState` with Retry (`:186-195`).
- Decision rows: alerts failed -> `ErrorState` "This is not an all-clear" and no total (`AdminAlerts.tsx:796-803`); a queue failed -> muted "Count unavailable" row (`:385-395`), all queues failed -> one muted row (`:645-656`); checks mirror the menu badge; group sums and header total null whenever any count is unknown (`:662-665,767-774`).
- Today: error -> `ErrorState` "This is not an empty day" (`TodayAgenda.tsx:225-234`); marks or enrolments failed -> "Marks unavailable", and no row is then called "Register not taken" (`:116,154,171,181`).
- The risk: three reads are unbounded and rely on PostgREST returning every row: every past invoice (`AdminAlerts.tsx:80-83`), the month's Present marks for every held lesson (`:214-218`), and enrolments for the Students count (`OverviewStats.tsx:45-53`). PostgREST's default cap is 1000 rows (`supabase/config.toml` sets no `max_rows`; the hosted setting could not be checked). Past that, the read SUCCEEDS with a cut list: balances computed from part of a family's history, children reported for "low attendance" because their marks were cut, a short Students count, all shown as read. Major 3.

**(c) "May be overdue": is the wording honest about the browser-side calculation? PARTLY.** Honest: the warn badge says "May be overdue", never a verdict; the caveat "Balances estimated from the bills alone; carried credit is not counted." is said once (`AdminAlerts.tsx:438`, 1280 y≈395); the amount says "unpaid on the bills" and "net for the family". Not honest enough: (1) it never says the estimate is made by this screen, so the admin who follows "Check the bills" to the family page may see a different balance with nothing to reconcile the two; (2) the stated reason looks wrong: the sum nets EVERY recorded payment against EVERY charge across all past months (`:105-106,123,127`), so credit from an overpayment IS counted; what the estimate actually misses is the current month, anything carried that is not a recorded payment, and any rows past the read cap; (3) the list order still ranks by "2+ billed months", i.e. account age. I could not confirm the carry rules against live bills, so (2) is stated with that reservation.

**(d) Does every menu entry open a page its role may open? YES for the menu; the home now links outside it.** `ADMIN_GROUPS` (`navSections.ts:124-177`): 36 entries. Path entries checked against `App.tsx`: `/students`, `/families`, `/teachers`, `/classes`, `/admin`, `/admin/enrollment-requests`, `/admin/student-work` are admin-only routes; `/teacher/class-reports`, `/teacher/recorder`, `/teacher/speakers`, `/teacher/videos`, `/teacher/smart-upload`, `/teacher/vocabulary-audit`, `/teacher/books`, `/teacher/resources`, `/teacher/language-support` allow `["teacher","admin"]`; `/schedule` and `/tuition` are unguarded and not in the admin's `NOT_FOR`. All 18 `?tab=` values are cases in `Admin.tsx:35-69`. The test (`navigation-reachability.test.mjs:152-165`) asserts every entry's route exists and admits the role, `:168-174` the same for palette shortcuts, `:177-182` the owner's named entries. It does NOT read in-page links, and its own `NOT_FOR.admin` says `"/teacher/attendance": "admin uses Schedule"` (`:101`): the home's new register link sends the admin to exactly that route (Major 1).

**(e) Is anything on the home a link to a page that does not exist? NO.** Targets: `/admin/tuition-review?month=`, `/admin?tab=finance&sub=audit`, `/admin/enrollment-requests`, `/admin?tab=reception`, `/admin?tab=reports&view=checks`, `/students/:id`, `/families/:id`, `/students`, `/admin?tab=assignments`, `/admin/classes/:id`, `/teacher/attendance?session=`, `/schedule`, `/admin?tab=finance`, `/teachers`, `/admin?tab=classes`: every one is a route in `App.tsx` (`breadcrumbs.ts:16-27` mirrors them) and every `tab`/`sub`/`view` is one the page knows (`breadcrumbs.ts` `TAB_LABELS_BY_PAGE`, `SUB_LABELS`). Points has no links of its own. Existing, yes; the right page, not always (Major 1; "Check the bills" opens the profile, not the bills, because StudentDetail tabs are not URL-driven).

## 5. Findings (most severe first)

No blockers.

**[Major 1] The "Register not taken" link lands the admin on a teacher page that says there are no lessons today** - `TodayAgenda.tsx:276-278` -> `/teacher/attendance?session=<id>`. That page lists the SIGNED-IN teacher's lessons: `useTodayLessons` returns `[]` when the user has no teacher or TA row (`useTodayLessons.ts:84-86`), so the page shows "No lessons today. There is no register to mark today." (`TeacherAttendance.tsx:108-113`), and its calendar, `role="teacher"`, also returns nothing for an admin (`GlobalCalendar.tsx:161-177`). The register sheet does open (the calendar's deep-link read fetches the session by id, `GlobalCalendar.tsx:222-242`), but it opens over a page that contradicts the home ("2 lessons today"), no menu entry is lit, the breadcrumb offers "Teacher", and closing the sheet leaves the admin on an empty teacher page. The project's own reachability test declares this route not for the admin (`navigation-reachability.test.mjs:101`). - Why it matters: the one actionable state on Today should end in "register taken", not in a page that tells the admin there is nothing to mark. - Fix (lead's choice, it is a link/route decision): (a) open the register in place on the home: the row becomes a button that mounts `AttendanceDrawer` with the session (as `TeacherAttendance` does, `:134-144`), invalidating `["today-agenda"]` on close; or (b) give `/admin/classes/:id` a `?session=` that opens that lesson's register from its calendar, and link there; then keep `NOT_FOR.admin["/teacher/attendance"]` true. Until one of these, revert the row to the class workspace. - `TodayAgenda.tsx` (+ `ClassDetail` calendar for (b)).

**[Major 2] The detail pages are named "Detail" in the phone header, the breadcrumb and the browser tab** - `breadcrumbs.ts` `prettifySegment` turns a UUID segment into "Detail"; `pageTitle` falls back to the last crumb when the page passes no title (`breadcrumbs.ts:170-181`), and `AdminTopBar.tsx:133` prints `pageTitle` as the leaf. `ClassDetail.tsx:160`, `StudentDetail.tsx:159`, `FamilyDetail.tsx:193` and `TeacherProfile.tsx` render `<Layout>` with no title. `admin-class-375.png` y≈28 shows the header "Cls A1" (the fixture's id `cls-a1` prettified) above the h1 "Starters Stars (Mon/Wed)"; with production UUIDs it reads "Detail", and the desktop trail reads "Home > Classes > Detail". - Why it matters: these are the pages an admin opens most; with three students open in tabs, every tab says "Detail", and a screen reader announces "Detail" as the page. It breaks round 2's own rule "one name per page". - Fix: each detail page passes its subject's name to `Layout` (`title={classData.name}`, the child's full name, the family name, the teacher's name), which `pageTitle` already honours; loading and error states pass a neutral "Class" / "Student". Files belong to other packages: the lead names it. Add a `breadcrumbs.test.mjs` case that a detail page with a title shows it as the leaf.

**[Major 3] Unbounded reads behind the money and attendance rows can be silently cut by the row cap** - `AdminAlerts.tsx:80-83` (every past invoice, no limit, no order), `:214-218` (every Present mark for the month's held lessons), `OverviewStats.tsx:45-53` (enrolments for the Students count). With PostgREST's default 1000-row cap (no `max_rows` in `supabase/config.toml`; the hosted value could not be checked), a long-running school passes 1000 past bills within a year, and a busy month passes 1000 Present marks. The read then succeeds with a partial, unordered list: a family's balance computed from some of its months, children flagged "low attendance" because their marks fell outside the cut, all shown as if read. - Why it matters: rule 3 of the contract and the brief's truth test: a figure that looks read must be read. On a money row, a false "may be overdue" leads to a wrong phone call to a family. - Fix: the server read already specified in the status file ("Needs backend", `admin_balances_to_check()`); for attendance, a server count per child (or `count` per student with `head: true`); until then, at minimum treat `data.length` reaching the cap as a failed read and say "Not every bill could be read" rather than show rows. Lead/backend.

**[Major, carried] Overdue still priced in the browser** - see R3; unchanged. It is what holds Performance at 3 and Functional completeness at 4.

**[Major, carried] Admin does not land on Home after sign-in** - `Dashboard.tsx:20` `navigate("/schedule")`; owner decision, open since R1.

**[Minor] The "·" fix moved the fault to the start of the line** - `AdminAlerts.tsx:449-455`: the space before the nowrap span lets the line break before "·", so "· billed for 1 month" starts a line (1280 y≈568; 375 y≈484, y≈635). - Fix: make "billed for N months" its own `block` line with no separator (it is already a second fact, and the phone wraps it anyway), or join the separator to the word BEFORE it with a non-breaking space so it ends the first line only when nothing else fits. - `AdminAlerts.tsx`.

**[Minor] Header sentence still ends on a short line** - 1280 y≈244-269: "…2 balances to check and / 16 more." The non-breaking space prevents one word alone, not a ragged two-word line. - Fix: `[text-wrap:balance]` (or `text-pretty`) on the description, and/or a `max-w-[46ch]` measure; drop `keepLastWordsTogether` once balance is on. - `OverviewTab.tsx`.

**[Minor] The caveat names a cause that may not be the real one** - 4(c). - Fix: until the server read, "Worked out on this page from past bills and payments only; the family's page may show a different balance." Then drop it with the backend read. - `AdminAlerts.tsx:438`.

**[Minor] Overdue rows are still ordered by account age** - `AdminAlerts.tsx:135,160` (`months >= 2` -> "high") and `:278-279` (sort by that). The emphasis is gone but the order still says "these first". - Fix: within the Money group, order overdue rows by `amount` descending (a presentation sort over values already computed), and say so nowhere; with the backend read, by months unpaid. Lead to name it, as the builder treats the sort as a rule. - `AdminAlerts.tsx`.

**[Minor] Two rules for a one-item row** - a single child's low-attendance row now shows the figure "1" (`AdminAlerts.tsx:505`) while a single family's balance shows none. - Fix: one rule: figures only for queues and grouped rows, and the header names single-item rows apart ("2 balances and 1 child to check"), or "1" on both. Not rendered by the fixture: code only. - `AdminAlerts.tsx`, `OverviewTab.tsx`.

**[Minor] Figures, alerts and queues do not roll over** - device-clock keys (`OverviewStats.tsx:34,165`; `AdminAlerts.tsx:73,296`) outside any day-keyed query: after midnight "Lessons ahead from today on" still counts yesterday's lessons; on the 1st, "Bills needing review" stays on last month. - Fix: key those queries on `useHanoiDayKey()` / a `useHanoiMonthKey()` (and use `monthKey()`), which is also the device-vs-Hanoi fix the lead must name. - lead.

**[Minor] The current menu entry can be out of sight** - `admin-finance-1280.png`: Finance (under Money) is below the sidebar's fold, so no entry is lit on screen; `Layout.tsx` never scrolls the `aria-current` entry into view. - Fix: on route change, `scrollIntoView({ block: "nearest" })` on the current entry inside the sidebar's scroll area (behaviour "auto" under reduced motion / motion off). - `Layout.tsx`.

**[Minor] Class workspace tabs clipped on a phone with no cue** - `admin-class-375.png` y≈340: "Calendar, Enrolments, Homework, Le…"; Leaderboard and Settings are hidden. `UnderlineTabs.tsx:65` scrolls with the scrollbar hidden and no edge fade, while `SectionTabs.tsx:79-81` fades a clipped edge. - Fix: give `UnderlineTabs` the same `more.left/right` fade and scroll the selected tab into view (primitives owner). - `UnderlineTabs.tsx`.

**[Minor] Sidebar footer still mismatched** - the native `<install>` branch renders `<install style="height:100%">` inside an `inline-block` div whose height is only a minimum, so the browser draws its own ~18 px grey bar, centred (`PWAInstallButton.tsx:78-89`; every round-4 1280 shot). - Fix: in the Ivory sidebar render the ghost `Button` branch (calling the native element's activation is not needed for the custom button path), or wrap `<install>` in `flex h-hec-target w-full items-center` and give the element an explicit height. - `PWAInstallButton.tsx` (auth package) via the lead.

**[Minor] Breadcrumb depth depends on routing, not on the menu** - `admin-students-1280` shows "Students" alone; `admin-finance-1280` and `admin-level-defence-1280` show "Home > Finance", "Home > Level defence": three entries of one menu, two trail shapes. - Fix: one rule: a top-level menu page shows its name alone (drop "Home >" for `/admin?tab=x`) or every one carries "Home >". - `breadcrumbs.ts`.

**[Minor] Account initials take punctuation and honorifics** - `initialsOf` (`useIdentity.ts:46-51`) gives "C(" for the fixture's "Cô Nguyễn Thị Lan (admin)" (`admin-students-1280` y≈1061); with real staff names it gives "C" or "T" (Cô / Thầy) for every teacher. Fixture-made in the shot, real in the code. - Fix: drop non-letters and a leading Vietnamese honorific (Cô, Thầy, Anh, Chị) before taking initials. - `useIdentity.ts`.

**[Minor] Admin tab change waits for the exit** - `Admin.tsx:78-86`: `AnimatePresence mode="wait"`, 140 ms out then 240 ms in, legacy `dur` values; a tab change mounts its content only after the exit. - Fix: `mode="popLayout"` or no exit, `motionDur.tab` / `page` tokens. - `Admin.tsx`.

## 6. Genuinely good: keep

- `useHanoiDay`: day and part of day as state that changes only when the string does, with cleanup and a visibility re-check. It is the right pattern for every other day-scoped read on the home.
- `rowName` / `overdueSpoken`: one sentence per row, visible verb included, separators spoken as commas.
- The Collected band as now composed (amount, then line and link on one baseline), and `WhenNear` at 200 px.
- `DecisionsProvider` / `useDecisions`: one model for list, groups and header, totals only when everything is known; the checks row's mirror of the menu badge.
- The failure states: no zeros, no all-clear, "This is not an empty day".
- The navigation regrouping, the "Enrolment changes" rename with the old words kept as palette keywords, Home lit by `currentWithout`.

## 7. Could not judge

- The four counts, the Points section and the phone form of Collected: not in any round-4 shot (viewport captures).
- Dark mode after round 4: only a pre-round-4 dark shot exists; the error state was not re-shot.
- The checks row in loading / 99+ / notes states, "Register not taken", "In progress", "Time not set", single-child low-attendance rows: no fixture renders them.
- Whether the live data exceeds the 1000-row cap, and the hosted `max_rows` setting (Major 3 is a risk stated from code).
- Whether the caveat's "carried credit is not counted" is wrong for some bills (needs live carry balances).
- The admin phone menu sheet; widths 640-1279 px and 1440 px; motion (reduced motion forced); screen-reader output (names read from code only).

## 8. What would it take to reach the bar

Home (95, every category 4+):
- **Performance 3 -> 4/5**: the server read for balances (and server counts for low attendance); `calculate-payroll` off the home's path (a stored month figure).
- **Functional completeness 4 -> 5**: the server read (drop "may be", the caveat and the browser sum), Major 1 resolved (register in place), Hanoi day/month keys for every home query, the row-cap failure path.
- **Information hierarchy 4 -> 5**: overdue ordered by amount (then months unpaid), "Unpaid since <month>" from the server, "Check the bills" opening the bills tab (StudentDetail `?tab=`).
- **Visual craftsmanship 4 -> 5**: the leading "·", the header measure, and a full-page shot at 375 / 1024 / 1280 / 1440 in light and dark showing counts and Points clean.
- **Accessibility 4 -> 5**: measured contrast for `text-hec-caption text-hec-ink-faint` (caveat, captions) in both themes, and a screen-reader pass.
- **Design consistency 4 -> 5**: `Stat actionAlign`, `TextLink nowrap`, `Disclosure lazy` in the primitives, so the home's overrides and `HomeDisclosure` go; one rule for one-item rows.
- With the backend item and Major 1 alone: about 86. The rest is front-end craft.

Navigation (90, every category 4+):
- **Navigation and discoverability 3 -> 4**: detail pages named (Major 2) and the current entry scrolled into view; **-> 5** with the admin landing on Home after sign-in (owner).
- **Responsive 4 -> 5**: `UnderlineTabs` edge fade and selected-tab scroll; a shot of the phone menu sheet.
- **Visual craftsmanship 4 -> 5**: the Install row drawn by the app, matching Sign out.
- **Design consistency 4 -> 5**: one tab-strip behaviour, one breadcrumb rule.
- **Animation 4 -> 5**: Admin's tab change on contract tokens without `mode="wait"`.
- With Major 2, the scroll-into-view, the tab fade and the Install row: about 88-89; the sign-in landing takes it over 90.
