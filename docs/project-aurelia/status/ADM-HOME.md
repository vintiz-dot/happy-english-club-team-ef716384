Where I am / next step: round 5 (HOMES-R5, R4-ADMIN-HOME corrections) committed on `aurelia/homes-r5` from `d6a3f30e`, see "Round 5" at the end; waiting for the lead's type-check and render. Written, not run.

# ADM-HOME status (package P2 - Home, "The Executive Pulse")

Branch `aurelia/adm-home`, base `5cf480a9`. Nothing was type-checked, built, tested or rendered on this machine.

All owned paths were confirmed with Glob and exist under the names in the prompt. New file: `src/components/admin/home/PointsAdministration.tsx`.

## 1. Screens, tabs and dialogs

| Screen / part | What was wrong | What changed | Loading | Empty | Failed | Ready | Phone form | Left |
|---|---|---|---|---|---|---|---|---|
| Admin home (`tabs/OverviewTab.tsx`) | "Command Center" banner card, Ctrl+K hint in the subtitle, card grid, everything at equal volume, destructive tools on the home | `Page` (workspace) + `PageHeader`: date eyebrow, serif greeting, ONE sentence from figures the page already holds (lessons today, items needing a decision; says when either could not be read). `Split` (8-4, main first on a phone): Needs a decision, then Today beside it. Then the figures, then Points and leaderboards, then Points administration at the bottom, closed | per part | per part | per part | yes | yes (Split stacks, decisions first) | eye check at 375 / 1280 |
| Needs a decision (`AdminAlerts.tsx`) | every row amber, one flat list, emoji all-clear | grouped Money / Admissions / Teaching / Front desk, each group headed with its row count. Row: icon, what it is, the figure exactly as before, where to act ("Open the family", "Review"; the verb is text from `sm`, a chevron on a phone). Overdue = danger icon + "Overdue" badge (the only danger tone); queues neutral with a brass count; low attendance and ungraded work neutral. Same queries, same arithmetic, same link targets | `SkeletonRows` | `EmptyState` "Nothing needs a decision" (only when the alerts AND every queue were read) | `ErrorState` "This is not an all-clear" + retry; queues that did load are still listed under it; a queue that failed reads "Count unavailable" | yes | yes | - |
| Today (`TodayAgenda.tsx`) | error ignored (a failed read looked like "No classes today 🎉"); register failure showed 0/n | time-ordered `ol`, time, class, teacher (full name, wraps), Done / Upcoming badge, "In progress" with `LiveDot` and a `NowLine` under the row while the Hanoi clock is inside the lesson (re-read once a minute), marks as given ("3 of 5 marked · 3 present, 1 absent") | `SkeletonRows` | `EmptyState` "No lessons today" + link to the schedule | `ErrorState` + retry; "Marks unavailable" when only the register read failed | yes | yes | rows are not links (see 5) |
| The school's figures (`OverviewStats.tsx`) | five identical cards; every failed count showed 0; revenue printed "0.0M" and "0% collected of 0.0M billed" while loading or failed; trend colour green/red | one `StatRow` (3 columns from `sm`, revenue full width on a phone), each `Stat` with label, value, period in words and a link to its list (Students, Teachers, Classes, Schedule, Finance). Counts move with `CountTo` from the value shown last (id memory; first visit shows the figure). Students keeps its existing month-on-month % as words with an ink arrow. Revenue = `Money` of `totalCollected`, never animated; hint "N% collected of <Money totalTuition> billed". `DataReveal` once on the row | shaped skeleton | revenue: "Nothing billed yet" when both totals are 0 | whole query failed: `ErrorState` + retry; one count failed: that figure says "Unavailable"; revenue failed: "Unavailable" | yes | yes | - |
| Points and leaderboards (`PointsCentre.tsx`) | text "Loading…"; errors as grey text; Terms showed "No terms yet." while loading; `window.confirm` to remove a term | `UnderlineTabs`; centre board, audit and terms each with skeleton / `EmptyState` / `ErrorState` (+ retry; the not-pasted migration keeps its own sentence); names wrap; removing a term uses `ConfirmDestructiveDialog` ("Keep the term" / "Remove the term"), same delete | yes | yes | yes | yes | yes (lists) | sub-tab not in the URL (see 5) |
| Points administration (`home/PointsAdministration.tsx`, new) | the two tools sat on the home's main flow, Reset in a red fill | bottom section, closed by default with the fx `Disclosure`; trigger is a 44 px button with `aria-expanded` / `aria-controls` | n/a | n/a | n/a | yes | yes | - |
| Save standings (`LeaderboardResetControl.tsx`, also on Teachers > Leaderboard) | Card in a card on the home; "Cancel" / "Confirm Reset"; duplicate `id="target-month"`; emoji tip | own heading, no card; `useId` ids; confirm "Keep the saved standings" / "Save the standings"; same function call and body | busy label | n/a | toast (unchanged) | yes | yes | - |
| Reset points (`PointsResetControl.tsx`) | red fill button on the home; "Cancel" / "Confirm Reset"; class / child lists that failed looked empty | destructive-quiet trigger opens `ConfirmDestructiveDialog` (question title naming who and the month, "This cannot be undone", consequences panel, "Keep the points" / "Reset the points", "Resetting the points…"); same call, body and unlock header; a failed class or child list says so with a retry | busy label, "Loading the classes…" placeholder | n/a | yes (lists) | yes | yes | - |
| Activity (`tabs/ActivityTab.tsx`) | Card header, error shown above "Nothing matches those filters" (a failed read read as empty), 8-char id only, search hit the server on every keystroke | `Page` (wide) + `PageHeader`; `FilterBar` (search waits 300 ms; Who / Record type / Kind of change as labelled selects; live "N entries"; Reset); table from `sm` with an expandable "Show the changes" row; `RowList` below `sm`; the record's own name (full_name / name / title from the diff) beside the type and short id; diff stacks Before / After on a phone | `SkeletonRows` | `EmptyState` none / filtered (+ "Clear the filters") | `ErrorState` + retry | yes | yes | date filter (needs backend) |
| AI actions (`tabs/AiActionsTab.tsx`) | every error blamed on the migration; Card; no filtering | `Page` + `PageHeader`; `FilterBar` over the rows already loaded (search; State: waiting / checked / undone); table from `sm`, `RowList` below; state as `StatusBadge` (icon + word); "Undo all of it" (one click, as the owner's rule says) with the refusal reasons kept | `SkeletonRows` | `EmptyState` none / filtered | `ErrorState` + retry, mentions the migration only as a possibility | yes | yes | - |
| AI action banner (`AiActionBanner.tsx`, mounted by Layout) | arrows as text bullets | labelled `section`, nudges as a list; logic unchanged | n/a | renders nothing | renders nothing (unchanged, by design) | yes | yes | - |

## 2. Defect fixes

- `TodayAgenda.tsx` (queryFn, `sessionsError`): before, a failed sessions read became `[]` and the agenda said "No classes today"; after, it throws and the agenda shows `ErrorState` with retry, and the header says the lessons could not be read. A failed attendance or enrolment read now marks the rows "Marks unavailable" instead of showing `0/n`.
- `OverviewStats.tsx` (queryFn): before, each failed count rendered `|| 0`; after, that figure is `null` and reads "Unavailable". The month-on-month comparison is shown only when both months were read and last month had children (before, 0 / hidden by colour logic).
- `OverviewStats.tsx` (revenue): before, "0.0M" and "0% collected of 0.0M billed" while loading, failed or empty; after, "Loading…", "Unavailable" (+ "November's bills could not be read.") or "Nothing billed yet" (+ "No bills saved for November, or they could not be read."), else the figures as `Money`.
- `PointsCentre.tsx` Terms: before, "No terms yet." during loading; after, a skeleton.
- `ActivityTab.tsx`: before, a failed read showed the error AND "Nothing matches those filters"; after, only `ErrorState`.
- `AiActionsTab.tsx`: before, any error said the migration was missing; after, "could not be loaded", the migration named only as a possibility.
- `PointsResetControl.tsx`: failed class / child list now says so instead of an empty select.

## 3. Strings added (staff-only screens; English only, as these screens are)

Header sentence pieces ("Two lessons today, and seven items need a decision."; "today's lessons could not be read"; "the alerts could not be checked, so this is not an all-clear"; "though some review queues could not be read"), section titles ("Needs a decision", "Today", "The school's figures", "Points administration"), group names (Money, Admissions, Teaching, Front desk), row verbs, stat labels and periods, empty / error titles listed in the table above, dialog labels ("Keep the saved standings" / "Save the standings", "Keep the points" / "Reset the points", "Keep the term" / "Remove the term"). No student or family strings, so nothing added to `src/lib/copy/`.

## 4. Needs the lead (files I do not own)

- `src/pages/Admin.tsx`: it still cross-fades the tab (140 / 240 ms) and the new `Page` adds its own `hec-page-enter`. Pick one: either `enter={false}` on these three Pages (I can do that) or drop the wrapper's fade for tabs that use `Page`.
- The "Pending enrolment requests" row still links `/admin?tab=students`, which `Admin.tsx` does not handle (falls back to Overview; `EnrollmentRequestsManager` is unmounted). Kept as the prompt said; the navigation thread should add the target.
- Agenda rows open nothing (as today). Suggest linking each to `/admin/classes/:class_id` (the id is already in the query); I did not, because the prompt said "opens what it opens today".
- PointsCentre sub-tab is React state only; URL sync would add a query-string contract (navigation thread).
- Preview fixtures to see every state: alerts with one overdue family (danger), one queue `null` (unavailable) and `alerts` throwing (ErrorState); `today-agenda` with one session whose times include now (LiveDot + NowLine) and an attendance error; `finance-summary` with both totals 0, and one throwing; `admin-activity` throwing and returning 0 logs with a filter set; `ai_actions_list` throwing.

## 5. Needs backend / lead (not built)

- `AdminAlerts.tsx` still reads EVERY past invoice and every family on each home load and works out overdue balances in the browser (a second money rule beside the pricing module, ignoring the carry balances). Not changed, as instructed. It should come from a server read that uses `recorded_payment` and the `carry_*` balances.
- `useFinanceSummary` (read-only hook) swallows a failed invoices read into empty data, so the home cannot tell "no bills" from "bills not read"; the revenue hint says both. The hook should surface the invoices error.
- Activity: a date-range filter needs `admin-activity-logs` to accept dates.
- Activity search still searches action and id only; a search by record name needs the function to search the diff.

## 6. Files deleted

None.

## Round 2 (corrective, after R1-ADMIN-HOME, 63/100)

Branch `aurelia/adm-home-r2`, base `238ead0f`. Nothing type-checked, built, tested or rendered on this machine. Written, not run.

### Majors

| # | Finding | What I did | Result |
|---|---|---|---|
| 1 | Decision list omits Reports > Checks; all-clear beside a red "Reports 6" | `AdminAlerts.tsx` `checksRow`: a Money row "Problems in Reports > Checks" fed by `useCheckProblems(true)`, the hook Layout's Reports badge reads (`Layout.tsx:91,161`), figure = `checks.total` (the badge's number, by construction), link `/admin?tab=reports&view=checks` (Layout.tsx:157's target). Hook semantics kept: `isLoading` = a muted "Still checking..." row with no number (header gives no total yet); `total > 0` = the figure; `total 0` with `notes` = a muted note row "Some checks could not give an answer, so this is not an all-clear" with NO number (a check that cannot run is a note); `total 0`, no notes = no row. The all-clear needs every row known and none present, so it can no longer show beside a red badge. Nothing re-counted. | fixed |
| 2 | Ended, unmarked lesson says "Upcoming"; "0 of n marked" before a lesson starts | `TodayAgenda.tsx` `phaseOf` / `stateWords` / `StateBadge` from `nowFraction` (the Hanoi clock the file already used): before start "Upcoming"; inside "In progress" (LiveDot + NowLine, as before); after the end with no marks "Register not taken" (warn, icon + word; "Held" beside it when the status says Held); with marks "n of m marked · p present, a absent"; Held as the status says; "Ended" for a Scheduled lesson past its end that has marks; "Cancelled" if such a row ever comes (the read only asks for Scheduled and Held, so today it never does). The marks line appears only when marks exist, so "0 of n" is gone everywhere. Each row is a `Link` to `/admin/classes/<class id>` (route exists, `App.tsx:192`; `class_id` was already read, now carried as `classId`) with its own `aria-label` (class, times, teacher, state, marks, "Open the class"). Agenda day key is `todayKey()` (Hanoi) instead of the device's day: same select and filters, the date VALUE only differs on a device outside UTC+7. | fixed |
| 3 | Header "seven items" counts rows | `useDecisions()` in `AdminAlerts.tsx` is the one model for list and header: each row carries `count` (1 for a family/student row, the queue's count, the ungraded count, the low-attendance count, `checks.total`); `total` = their sum, or null when the alerts failed, anything is still being read, or any count is unavailable. `OverviewTab.tsx` header, digits: "2 lessons today. 18 items are waiting for a decision." / "1 item is waiting..." / "Nothing is waiting for a decision." / "Some counts could not be read, so no total is given." / "The alerts could not be checked, so this is not an all-clear." / "Today's lessons could not be read." | fixed |
| 4 | Group numbers include unreadable rows | Group heading = sum of its rows' counts (`groupSum`); no number at all when any row in the group is unknown. | fixed |
| 5 | "Nothing billed yet" can be a failed read | Named additive edit in `src/hooks/useFinanceSummary.ts` (diff below): `billsFailed?: boolean` in the result; no query, arithmetic or fallback changed, every existing field identical. `OverviewStats.tsx`: `billsFailed` → "Collected: Unavailable" with "November 2026's bills could not be read, so nothing is shown."; "Nothing billed yet" only after a successful read, its hint no longer says "or they could not be read". | fixed |
| 6 | Danger-red overdue is a browser money rule ignoring carry balances | Arithmetic and query untouched. Wording only: the title is the family's / child's name, the badge is `warn` "May be overdue" (was `danger` "Overdue"), the icon warn; detail "Bills show 600.000 ₫ unpaid over 1 billed month." (family: names, "net for the family"), then a second line "Estimated from the bills alone; credit carried between months is not counted."; verb "Check the bills" (same link: `/families/:id`, `/students/:id`). The month count the row already had is now text ("3 billed months"; note it is the number of past months with any bill, which is all the code knows, so it is not called "months overdue"). See Needs backend. | partly (by design: the figure stays the browser's until a server answer exists) |
| 7 | Three stacked entrances | `Admin.tsx:78-86` cross-fades every tab (read, not edited), so `enter={false}` on `Page` in `OverviewTab`, `ActivityTab`, `AiActionsTab`. Layout's own `motion.main` fade remains (lead's file). | fixed in my files; one fade left in Layout |
| 8 | Admin does not land on the home | not my file | Needs the lead |
| 9 | Sidebar naming and grouping | not my file | Needs the lead |

### Minors in my files

- Today and decision headings off by ~13 px: the cause was not only `size="md"` but the 44 px `TextLink` "Schedule" in the Today heading row (`items-end` pushed the heading down). Today is now `size` lg with no heading action; the schedule link moved under the list ("Open the schedule"). Today's list starts with a caption "Lessons n" in the exact style of the decision groups, so "Money" and "Lessons" start on one rule. fixed (eye check).
- Figures hole: one `StatRow` of five from lg, as a 6-column grid (`lg:grid-cols-6`, each count 1 column, Collected 2 because a VND figure needs the width); below lg four counts in a row (2 x 2 on a phone) and Collected full width under them, so no empty cell at any width. Collected keeps the same figure size as the others (not louder than the decision list), period "Recorded on November 2026's bills", hint "40% of the 6.000.000 ₫ billed". Uses `className` overrides on `StatRow` (merged by `cn`/tailwind-merge). fixed (eye check at 640, 1024, 1280).
- Ungraded row with its count in the title: now "Ungraded submissions", figure 3, verb "Review"; "Students with low attendance" likewise. Figure column right-aligned at a fixed min width. fixed.
- "month(s)": gone ("1 billed month" / "3 billed months"). fixed.
- "Active students · Enrolled now" overstated: period "With a current or upcoming enrolment", comparison "Up 5% on those enrolled in October" / "As many as were enrolled in October". Query unchanged. fixed (wording).
- "Lessons scheduled · From today on" has no end: relabelled "Every future lesson on the timetable". Not bounded to a week: that is a filter change the lead did not name. partly.
- Teachers / classes "now": "Marked active" (the reads are `is_active = true`). fixed.
- Reset confirmation overstates, raw `2026-11`: "Every point transaction of X in November 2026 is deleted. Other months are not touched."; scope "all" reads "all students in all classes except those in economy mode" (reset-points skips them, `index.ts:124-150`); month in words in the button, title, toast. Save standings: month in words everywhere, and the help no longer names the function `reset-monthly-leaderboard`. fixed.
- Greeting and date on the device clock: `nowBangkok()` (Asia/Bangkok = Hanoi's UTC+7). fixed.
- Bills needing review detail: "November 2026 bills". fixed.
- Public leaderboard in the middle of the home: not moved. The destination (`/teacher/leaderboards`) is not my file; moving the boards off the home without their new home would remove a working tool. Needs the lead.
- Performance (every past invoice, calculate-payroll for "Collected", four realtime channels): reads not changed (not named). Needs backend / the lead.

### `useFinanceSummary.ts` diff (the named additive edit)

```diff
@@ export interface FinanceSummaryData {
   netProjected: number;
+  /**
+   * The month's bills could not be read. Every figure above then falls back
+   * exactly as before (the bills count as none), so a caller that shows them
+   * must read this first: "nothing billed" and "bills not read" look the same.
+   */
+  billsFailed?: boolean;
 }
@@
-      const { data: invoices } = await supabase
+      const { data: invoices, error: invoicesError } = await supabase
         .from("invoices")
@@
         payrollVariance,
+        billsFailed: !!invoicesError,
       };
```

### Needs the lead (round 2)

- `src/pages/Dashboard.tsx:20`: send an admin to `/admin` after sign-in (owner decision; finding 8).
- `src/lib/navSections.ts`: regrouping and sentence case (finding 9), Home `alsoOn` / lit on `/admin` whatever the other params; `src/lib/breadcrumbs.ts` + `Admin.tsx` title "Home" (one page, three names).
- `src/components/Layout.tsx`: the `motion.main` fade still stacks on the Admin tab cross-fade; drop one. Change Password into the account menu; `AdminTopBar.tsx` "Ctrl K" off Apple; `PWAInstallButton.tsx` styling.
- Move PointsCentre / PointsAdministration to the Leaderboard page and leave one link on the home (reviewer's minor), if the lead agrees.
- Lessons scheduled bounded to a week (`.lt("date", today + 7)`) if the lead names it.
- Preview fixtures for the new states: `useCheckProblems` loading, `total > 0`, notes only; `finance-summary` with `billsFailed: true`; `today-agenda` with one lesson past its end and no marks (Register not taken), one past its end with marks, one in progress, one later today.

### Needs backend (round 2)

- Overdue: a server read (rpc or view) returning, per family (and per child with no family): payable now from `recorded_payment` and the trigger-kept `carry_*` balances (AGENTS "Bill status labels", `carry.payable`), the number of months with an unpaid balance (not months with any bill), the oldest such month, and the link to the bill. Then the row can say "Overdue, 3 months" in its own tone again. Until then the home says "may be overdue".
- "Collected" should not need `calculate-payroll`: a light month-bills summary read would do.

### Files deleted

None.

## Round 3 (craft, after R2-ADMIN-HOME, 75/100)

Branch `aurelia/adm-home-r3`, base `24c2b5ba`. Nothing type-checked, built, tested or rendered on this machine. Written, not run. No query, filter, write, money arithmetic or link target changed.

### The lead's items

| # | Item | What I did | Result |
|---|---|---|---|
| 1 | Figures | `OverviewStats.tsx`: "Collected" is its own full-width band first (label, `Money` figure; ONE line beneath: "Recorded on November 2026's bills: 40% of the 6.000.000 ₫ billed."; "Open Finance →" at the band's right on that line's baseline, `sm:items-end`). Then the four counts in one `StatRow` of four equal columns (`sm:grid-cols-4`, 2 x 2 below sm). Labels shortened: Students / Teachers / Classes / Lessons ahead; context "Enrolled now or upcoming", "Marked active", "Marked active", "Scheduled from today on". Comparison is a whole phrase that never wraps ("Up 5% on October", "Down 3% on October", "Same as October", max 21 characters so it fits half a 375 px phone), omitted when the data has none. Each Stat gets `h-full [&>*:last-child]:mt-auto` so the four links sit on one baseline at the column's foot; link words `whitespace-nowrap` with their arrow. Widths: at 1280 with the sidebar open the content is ~930-990 px, so a column is ~215-230 px; the longest context (24 characters) fits one line. At 1024 (~720 px) a column is ~160 px: context may take two lines, links still share a baseline. Skeleton reshaped to band + four. | done |
| 2 | Overdue rows | Caveat ONCE, on the Money heading's line, right-aligned ("Balances estimated from the bills alone; carried credit is not counted."), only when an overdue row exists. Each row: full name (wraps, never cut), "May be overdue" badge, "600.000 ₫ unpaid on the bills · 3 billed months" with the month count in ink and medium weight from 2 months, and for a family the owing children on a second quiet line. Values carried on the Alert as `amount` / `months` / `owing`: the SAME numbers the sum already produced (netDebt, group.netBalance, months.size, owingStudents); query, sums, thresholds, sort and links untouched. Header now names the balances apart ("18 items are waiting for a decision: 2 balances to check and 16 more."), so the visible figures add up to "the rest" (R2 minor). | done |
| 3 | Leaderboard off the middle | New `home/PointsSection.tsx`: one Section "Points" at the bottom with two closed rows (`home/HomeDisclosure.tsx`, fx `Disclosure`): "Points and leaderboards" (PointsCentre, unchanged) and "Points administration" (the two tools, unchanged). Closed, each is one 44 px+ row: name, one line of what is inside, "Open" + chevron. `PointsAdministration.tsx` now renders through HomeDisclosure. | done |
| 4 | Performance | (a) `HomeDisclosure` mounts its content only on first open (then keeps it for the closing animation): PointsCentre's board / audit / terms queries and PointsResetControl's class and child lists do not run until opened. (b) `home/WhenNear.tsx` (IntersectionObserver, one screen-height ahead) mounts OverviewStats only when scrolled near: its count query, `useFinanceSummary` (calculate-payroll) and the four realtime channels start then. Placeholder = the figures skeleton. (c) `OverviewTab` holds no state and no subscribing hook: the header sentence is its own `PulseSentence`; `DecisionsProvider` (in AdminAlerts) runs `useDecisions` once for the header and the list (was twice, so `useCheckProblems` drops from three instances to two: Layout + home); a count arriving re-renders only the two readers. (d) The agenda's minute clock lives in `AgendaList` (the rows only); NowLine keeps its own 30 s tick inside a live row; nothing on a clock re-renders the home. (e) `useMemo` for the decision rows (on plain values) and the groups. | done; the invoice read: Needs backend |
| 5 | Lesson without times | `phaseOf` null -> no clock claim: the time column says "Time not set" (or "From 15:00" if only a start exists), no Upcoming / Ended badge, only Held or Cancelled when the database says so; the state line is left out when there is nothing to say. | done |
| 6 | Checks row vs badge | The badge is `CheckBadge total={checks.total}` (`Layout.tsx:173,361`), shown whenever total > 0, including while checks are still loading (partial count), "99+" above 99. The row now mirrors it in every state: loading with total > 0 -> the same figure with "Found so far; the other checks are still running, so this number may rise." (count withheld from the group and header totals while pending); loading with 0 -> "Still checking…", no number (badge: nothing); done -> the number, printed "99+" above 99 like the badge; notes only -> a note, no number (badge: nothing). They cannot show different numbers now. | done |
| 7 | R2 minors | see below | |

### R2 minors

- Badge and home disagree while loading: fixed on the home side (item 6). The lead may still prefer the badge to wait (`Layout.tsx`: `badge: section.id === "/admin?tab=reports" && !checks.isLoading ? checks.total : 0`); not needed for agreement.
- Visible figures do not add up: fixed (item 2, header in two parts). A group heading still sums the balances with the queues ("MONEY 9" over 2 balances + 7 in figures); the caveat beside it names the balances.
- "Register not taken" opens the class, not the register: NOT done. `/teacher/attendance?session=<id>` accepts an admin (`App.tsx:204` allows admin; `TeacherAttendance.tsx:30-31` reads `session` and opens that lesson's register), but it is a link target change, which this round's limits forbid. One line for the lead if named, in `TodayAgenda.tsx` `AgendaList`: `to={phase === "after" && !s.marksUnavailable && marksTaken(s) === 0 && s.status !== "Cancelled" ? \`/teacher/attendance?session=${s.id}\` : \`/admin/classes/${s.classId}\`}` (and "Open the register" in the aria-label).
- Lesson without times says Upcoming: fixed (item 5).
- Figures and queue month on the device clock: labels now made FROM the month key the data was read with (`OverviewStats`: `dayjs(\`${currentMonth}-01\`)`; queues already used `queues.month`), so a label always names the month shown. The keys themselves are still `dayjs()` (device): switching them to `monthKey()` (Hanoi) changes a filter value; Needs the lead to name it (`OverviewStats.tsx` `currentMonth`, `AdminAlerts.tsx` `useAdminAlerts` `now` and `useAdminQueues` `month`).
- Leaderboard in the middle: fixed (item 3).
- "Lessons scheduled" answers no question: relabelled "Lessons ahead / Scheduled from today on" (true to the read); bounding it to a week is a filter change (`.lt("date", today + 7)`), Needs the lead.

### Craft pass

- One row grid for every decision row in every group (`ROW_GRID`): icon 20 px | words (wrap) | figure in a fixed 3 rem right-aligned tabular column (2.75 rem on a phone) | action in a fixed 8.5 rem right-aligned column from sm (a chevron alone on a phone). Empty cells kept, so figures and verbs stand in columns down the whole list. Cells on the title's first baseline. Hover (`sunken/60`), pressed (`sunken`) and the FOCUS ring on every linked row; muted rows are not links.
- Today rows on the same rhythm (py-3, first baseline, time in a fixed 5.5 rem tabular column, chevron column), so the first lesson sits level with the first decision; "MONEY" and "LESSONS" share one caption class (`GROUP_CAPTION`, exported from AdminAlerts, semibold: quiet but distinct from rows).
- Lists close with a hairline under the last row in both columns (`border-y`).
- Section rhythm left to `Page` (space-y-12 at lg) and `Section` (hairline + heading); every section heading is the lg serif.
- Tints used: `hec-sunken` (hover), `hec-warn` (overdue icon/badge), `hec-brass` (figures, verbs), ink shades: all tokens with dark values; nothing raw.

### Needs the lead (round 3)

- `src/components/aurelia/Stat.tsx`: an `actionAlign="bottom"` (or `fill`) prop would replace my `[&>*:last-child]:mt-auto` override; and `TextLink` could take `nowrap` instead of `[&>span]:whitespace-nowrap`.
- `src/components/fx/Disclosure.tsx` keeps content mounted while closed by design; a `lazy` prop would make `HomeDisclosure`'s mount-on-open reusable.
- The register deep link, the Hanoi month keys, the week bound: above.
- Preview fixtures: one overdue family with 3 billed months and two owing children; one lesson with `start_time` null; `useCheckProblems` loading with total 3; checks total 120 (99+).

### Needs backend (round 3)

The overdue rows still read EVERY past invoice (`invoices` where `month < current`, with the student join) and EVERY family on each home load, and net them in the browser. The server answer that would replace it, an rpc such as `admin_balances_to_check()` (admin only, STABLE):
- inputs: none (or `p_as_of date`, default today in Hanoi);
- outputs, one row per family (and per child with no family) whose balance is above 0: `family_id` or `student_id`, display name, owing children's names, `payable_vnd` from the trigger-kept `carry_*` balances and `recorded_payment` (the `carry.payable` rule in `_lib/invoice-status.ts`), `months_unpaid` (months with an unpaid balance, not months with any bill), `oldest_unpaid_month`, the link target. With it the row can drop "may be" and the caveat, and the home stops downloading the whole invoice history.

### Files deleted

None. New: `src/components/admin/home/HomeDisclosure.tsx`, `PointsSection.tsx`, `WhenNear.tsx`.

## Round 4 (corrective, after R3-ADMIN-HOME, home 81 / navigation 83)

Branch `aurelia/adm-home-r4`, base `77102643`. Nothing type-checked, built, tested or rendered on this machine. Written, not run. No query, filter, write or money arithmetic changed; the one link change is the one named (item 2).

| # | Item | What I did | Result |
|---|---|---|---|
| 1 | Regression: Today did not roll over at Hanoi midnight | New `home/useHanoiDay.ts`: `useHanoiDayKey()` / `useHanoiPartOfDay()` read the Hanoi clock once a minute and when the tab becomes visible, but set state ONLY when the string differs (React bails out on an equal string), so a reader re-renders at Hanoi midnight (the part of day also at 12:00 and 18:00), never each minute. Timers and the listener are removed on unmount. `useTodayAgenda` keys its read with `useHanoiDayKey()` (the value `todayKey()` gave, so the same filter), so the new day's lessons are read at midnight; the header's date (`dayjs(dayKey)`) and greeting word use the same hooks. | done |
| 2 | "Register not taken" opened the class | NAMED LINK CHANGE: `TodayAgenda.tsx` `registerNotTaken()` (ended by the Hanoi clock, not cancelled, register read and holding no marks: the badge's own rule) links to `/teacher/attendance?session=<session id>`; the row's name ends "Open the register". Every other row opens `/admin/classes/<class id>` as before. | done |
| 3 | "N billed months" read as lateness | `AdminAlerts.tsx` `overdueDetail`: "billed for N months" as plain secondary text, no ink, no weight, at any number. Severity and sort (which use the same month count) untouched: they are rules, not presentation. | done |
| 4 | Decision rows had no composed name | `rowName()`: each linked row's `aria-label` is one sentence, "<label>, <count>, <detail>, <action>" (e.g. "Bills needing review, 2, November 2026 bills, Review"; overdue: "<name>, may be overdue, 2.160.000 ₫ unpaid on the bills, net for the family, billed for 1 month, <owing children>, Check the bills"). The figure column is unchanged on screen. Unlinked (muted) rows stay plain text. | done |
| 5 | Craft | (a) Collected: the Stat has no period, so no gap under the amount; the line and "Open Finance" are one flex row `sm:items-baseline sm:justify-between`, the link pulled in by `sm:-my-3` so its 44 px target does not push the line down (phone: link under the line). (b) Header: the sentence's last two words are joined by a non-breaking space, so "more." never stands alone. (c) Family overdue line: the "·" sits inside the nowrap span with "billed for N months", so no line ends on it. (d) Points rows: `HomeDisclosure` grid `items-baseline`, "Open" on the title's baseline. (e) Sidebar: "Move or end enrolments" -> "Enrolment changes" (17 characters, distinct from "Classes"; "move or end enrolments" kept in its keywords for the palette). (f) Sidebar footer: "Install" and "Sign out" take the entries' `text-hec-small`, regular weight, `px-3`, `gap-3` (`Layout.tsx` footer rows only). | done; (e)/(f) eye check |
| 6 | `WhenNear` deferred nothing on desktop | `rootMargin` "0px 0px 200px 0px": the figures mount when their top comes within 200 px of the screen's bottom edge, so at 1280 (figures at y≈1190) they defer on desktop too; a screen tall enough to show them mounts them at load. If the page scrolls in a nested container rather than the window, the margin does not widen that container's clip and they mount as they enter view; the placeholder is the figures' own skeleton either way. | done |
| 7 | Primitive overrides | `COUNT_COLUMN` is now `h-full [&>:last-child]:mt-auto [&_a>span]:whitespace-nowrap` (`pt-2` gone); standalone links share one `NOWRAP_LINK`. `HomeDisclosure` stays (its mount-on-open is the Points deferral). | done |
| 8 | Other R3 minors in my files | Header "more" counted rows with no figure: every Teaching row now shows its figure, including a single child's low-attendance row (1), so "N more" equals the visible figures. "MONEY 9" still mixes balances with queue figures; the caveat beside it names the balances (R3 accepted). The browser overdue rule, `calculate-payroll` behind Collected, the device month keys and the unbounded "Lessons ahead" are backend / the lead's, unchanged. | done / rest not mine |

### Test expectations

None changed. No test asserts "Move or end enrolments" (grepped `scripts/pgtest/nav-sections.test.mjs` and `navigation-reachability.test.mjs`); the path `/classes` is unchanged.

### Needs the lead (round 4)

Props the primitives should gain, so the home's overrides can go:
- `Stat`: `actionAlign?: "bottom"` (action pushed to the foot of a stretched cell: links on one baseline across a StatRow).
- `TextLink`: `nowrap?: boolean` (words never wrap away from the arrow).
- fx `Disclosure`: `lazy?: boolean` (children mounted on first open, kept after), so `HomeDisclosure` becomes the fx primitive plus a row.

Still open from earlier rounds: admin lands on `/schedule` after sign-in (`Dashboard.tsx:20`, owner); the native `<install>` branch of `PWAInstallButton.tsx` is browser-drawn (only its wrapper's class reaches it); Hanoi month keys; week bound on "Lessons ahead".

### Look at by eye

1280 and 1024: "Open Finance" on the line's baseline, line right under the amount; no lone last word in the header; Points "Open" level with the title; "Enrolment changes" on one line; "Install" / "Sign out" the entries' size. 375: Collected line then its link; the family row's "· billed for 1 month" wrapping as one piece. Screen reader: one sentence per decision row. A lesson ended with no marks opens the register sheet.

### Files deleted

None. New: `src/components/admin/home/useHanoiDay.ts`.

## Round 5 (HOMES-R5, corrective, branch `aurelia/homes-r5` from `d6a3f30e`; R4-ADMIN-HOME) - written, not run

| Finding | State | Where |
|---|---|---|
| A1: "May be overdue" caveat names the wrong cause | **Done.** From the code: for each child, every bill of a month before this one, `total_amount` minus `recorded_payment`, summed, then netted across the family's children (so an overpayment IS counted against a debt; "carried credit is not counted" was wrong). Left out: this month's bill, and money never recorded on a bill (e.g. an old settlement kept only in the ledger). New caveat, one sentence: "Estimated by this page from past months' bills minus the payments recorded on them, netted within each family; this month's bill and any money never recorded on a bill are left out, so the family's page may show a different balance." | `AdminAlerts.tsx` `OVERDUE_CAVEAT` and its comment |
| A2: figures, alerts and queues on the device clock | **Done.** `useDecisions` reads `useHanoiDayKey()` and passes the day to `useAdminAlerts(day)` (key `["admin-alerts", day]`; current month = `day.slice(0,7)`, month start `<month>-01`, held lessons `<= day`) and its month to `useAdminQueues(month)` (key `["admin-alerts-queues", month]`). `OverviewStats` reads the same hook: Collected's month, the open-enrolment and "Lessons ahead" day, last month's window, key `["overview-stats-real", day]` (the realtime invalidation of `["overview-stats-real"]` still matches by prefix). The only remaining device time is the INSTANT for "submitted more than 3 days ago" (a timestamp) and the agenda's in-progress clock. | `AdminAlerts.tsx`, `OverviewStats.tsx` |
| A3: three unbounded reads | **Done.** `readAllPages` (`components/admin/home/readAllPages.ts`): pages of 1000 with `.range()` until a short page; same table, columns and filters, plus `.order("id")` so the pages join without overlap; any failed page fails the whole read (the existing error state); a guard of 100 pages. Applied to every past invoice, the month's Present marks, and the open enrolments (Students). | `readAllPages.ts`, `AdminAlerts.tsx`, `OverviewStats.tsx` |
| Minor: "·" starts a line | **Done.** "billed for N months" is its own line with no separator. | `AdminAlerts.tsx` `overdueDetail` |
| Minor: header ends on a ragged two-word line | **Done.** The sentence sits in a 46ch measure with `text-balance`; `keepLastWordsTogether` removed. | `OverviewTab.tsx` |
| Minor: caveat cause | **Done** (A1). | - |
| Minor: overdue rows ordered by account age | **Done.** Balances are listed by amount unpaid on the bills, largest first (a presentation order over computed values); other rows keep their order. | `AdminAlerts.tsx` |
| Minor: two rules for a one-item row | **Done ("1" on both).** A balance row now shows "1" like a single child's low-attendance row; the header still names the balances apart and the two parts add up to the figures shown. | `AdminAlerts.tsx`, `OverviewTab.tsx` comment |
| Minor: figures, alerts, queues do not roll over | **Done** (A2). | - |
| Major 1 (register link), Major 2 (detail names) | Already done by the lead before this round. | - |
| Minors in other files (sidebar entry scroll, UnderlineTabs fade, Install row, breadcrumb depth, initials, Admin tab transition) | **Not done**: not this package's files. | - |

### Reads changed (before -> after)
- `invoices` (`student_id, month, total_amount, recorded_payment, students(full_name, family_id)`, `month < <current>`): one request, device month -> pages of 1000 ordered by `id`, Hanoi month.
- `attendance` (`student_id, session_id, status`, `session_id in <held>`, `status = Present`): one request -> pages of 1000 ordered by `id`.
- `sessions` held this month: `date >= <device month start>` and `<= <device today>` -> Hanoi month start and Hanoi day (same columns).
- `invoices` needs_review count: device month -> Hanoi month.
- `enrollments` (`student_id`, open on today): one request, device day -> pages of 1000 ordered by `id`, Hanoi day.
- `enrollments` last month and `sessions` "Lessons ahead": device day -> Hanoi day (same columns and filters). The last-month enrolments read is NOT paged (the ruling named three reads; it is about 60 rows today; worth paging with the others).
- `useFinanceSummary(month)`: device month -> Hanoi month (same hook).

### Writes and auth calls
`git diff d6a3f30e -- src` read in full for these files: no insert, update, upsert, delete, rpc, edge-function or auth call added or changed; only `select` reads, paged.

### Owner decisions
- Admin landing on `/schedule` after sign-in (carried).

### Needs the lead
- The server's real `max_rows`: if it is set BELOW 1000, a full page shorter than 1000 reads as the last page and the list can still be short. Check the hosted setting.
- The overdue estimate itself still belongs on the server (`admin_balances_to_check()`, "Needs backend").
- Preview fixtures: (a) 1001+ past bills and 1001+ Present marks in the fake client to see two pages joined (and a failing second page to see the error state); (b) a balance row with a long amount at 375 (the "billed for" line on its own); (c) several balances of different amounts (largest first); (d) the home left open across Hanoi midnight and across the 1st (alerts, queues, figures move with the agenda); (e) the header sentence at 1280 with "2 balances to check and 16 more".
