Where I am / next step: all ten owned files and one new file written and committed; waiting for the lead's type-check, render and corrections. Written, not run.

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
