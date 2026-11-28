Where I am / next step: every file of the package is done and committed except the printed statement, which I left alone on purpose (written, not run). Next: the lead type-checks and looks at Reports > Checks at 375 px and 1280 px.

# FIN-REPORTS status (Package P3: Reports and Reports > Checks)

Branch `aurelia/fin-reports`, base `b881ee85`. Nothing was type-checked, rendered or tested (shared machine rule). All paths in the prompt were found where expected: `tabs/ReportsTab.tsx`, `reports/*`, `TuitionBillCheck.tsx`, `PendingChangeBills.tsx`, `AttendanceEvidenceCheck.tsx`, `ClosedMonthChanges.tsx`, `SiblingSwaps.tsx`, `tabs/PaymentDetailsTable.tsx`, `CheckBadge.tsx`, all under `src/components/admin/`. `AdminAlerts.tsx` was not touched. One new file: `reports/checkParts.tsx` (presentational `Notice`, `Step`, `ConfirmApply`; no data, no server call).

URL parameters: `?view=checks` is read exactly as before (initial depth only). The inventory notes that the two forensic views were not in the URL; they are now mirrored in `?sub=` (`trail` default, `students`). I checked that Reports used no `sub` before (only Finance does, on its own tab), and the write copies the existing params with `replace: true`, as FinanceTab does. The four depths stay state, as before.

## 1. Screens, tabs and dialogs

| Screen | What was wrong | What I changed | Loading / empty / failed / ready | Phone form | Left |
|---|---|---|---|---|---|
| Reports shell (`ReportsTab`) | PageHero card, stock pill tabs | `PageHeader`; `UnderlineTabs` for the four depths and, nested, the two forensic views (`?sub=`); badge kept in the Checks tab label | n/a (children own) | tab strip scrolls inside itself | `Page` not used: the shell (Layout) already wraps admin tabs, as FinanceTab does |
| Checks, problems list (`ProblemsList`, `ChecksPanel`) | Spinner line; "Nothing needs you" shown even when a check could not run; fix button kept its label while working; answer only in a toast; approve in one click | First section, undivided; each problem a row: kind eyebrow with icon, title, why it matters, figures, reasons, what to do, buttons exactly as `buildProblems` supplies them; pending button reads "Working..."; the last answer also shown in words above the list (success / info / warning / error); approve opens the dialog ("Charge X for <Month>?", old and new total, payment stays, reason recorded); zero state "No problems / Nothing needs you" with the scope; when notes exist it says "No problems are listed ... Some checks could not run, so this list may be incomplete" and lists them | yes (skeleton rows) / yes / no (see Needs the lead) / yes | yes (buttons stack, 44 px) | the hook has no failed state for the whole list, only `notes`; shown as notes |
| Bill check (`TuitionBillCheck`) | Card with a table that scrolled sideways; one-click recalculate | Own `Section` with one sentence; Step 1 "What the check found" (table, `RowList` on a phone, full names and figures as given), Step 2 "Save the bills again" button named with the count, confirm dialog | yes / yes (calm success note) / yes (`ErrorState` + Retry; the "not installed" case a warning note) / yes | yes | - |
| Pending changes (`PendingChangeBills`) | Returned nothing when loading, failed or empty (a failed read looked like "nothing waiting"); one-click finish | Own `Section`; skeleton; `ErrorState` + Retry; calm "No change is waiting" note; Step 1 list (10 shown, "and N more"), Step 2 finish named with the count and confirmed | yes / yes / yes / yes | yes | - |
| Attendance evidence (`AttendanceEvidenceCheck`) | Card; preview and confirm in one panel; table scrolled sideways | Own `Section`; found counts as a list; people table / `RowList` with "Mark present" naming the child for screen readers; Step 1 dry run (changes nothing, says so), the result panel, Step 2 "Add N and correct M marks" with confirm; done panel keeps the refresh buttons | yes / yes / yes (`ErrorState`; not installed is a note) / yes | yes | - |
| Closed months (`ClosedMonthChanges`) | Only raw palette in scope (`amber` chip), `text-muted-foreground`; no loading state; one-click approve | Tokens only; Step 1 check (reads, saves nothing), Step 2 approve one at a time; "What changed" rendered from `held.changes` exactly as given, two columns from `md`, stacked below; the opened detail has an `id` tied to its button; approve goes through the dialog (old total, new total, difference, payment stays, reason quoted) | the check runs on press, shown as a progress line and a button state (no auto load, as before) / yes / toasts as before / yes | yes (`RowList`, detail under the list) | - |
| Sibling swaps (`SiblingSwaps`) | Legacy classes; apply button next to check | Own `Section`; Step 1 "Check a month (changes nothing)" with the per-family lines (names and figures); Step 2 "Move N and save the bills" appears only after a dry run and is confirmed; "Moved so far" with skeleton, `ErrorState` + Retry, empty note | yes / yes / yes / yes | yes | - |
| Executive (`ExecutiveReport`) | Cards, spinners, green "Net profit", red/green deltas with no direction word, failed reads as text | Four `Section`s with the month and unit in words; `StatRow` / `Stat`; changes against last month as sentences ("Up 1.200.000 ₫ vs last month", ink arrow); Net profit alone under the 2 px ink rule, red only with "Loss"; trend as a table with `RowList` on a phone; `ErrorState` + Retry for the checks, the cash figures, the profit figures and the trend | yes / n.a. / yes / yes | yes | the trend's inline bars are kept as they were (not a recharts chart) |
| Top level (`OperationalReports`) | Cards; "Cancelled sessions" read 0 while loading or after a failed read | `Section`s: cancelled lessons and lost profit (`StatRow`), excused absences (table / `RowList`, total under the 2 px rule), payment details, class finance (table from `lg`, `RowList` below it, breakdown opened under a row or card, totals under the 2 px rule); skeleton and `ErrorState` + Retry for each of the three queries; profit in ink with "Loss"; break-even gap in words ("+3 short", "-2 clear"); the existing "unavailable" per cell kept | yes / yes / yes / yes | yes | `BulkReportExport` and `FamilyPaymentActivityLog` are other packages' and unchanged |
| Payment details (`PaymentDetailsTable`) | Failed or empty read drew an empty table with "TOTAL PAYMENTS 0" | Skeleton, `ErrorState` + Retry, `EmptyState`; columns "Bill last updated" / "Recorded on the bill" and a sentence saying it is money recorded on bills (opening balances included), not receipts | yes / yes / yes / yes | yes | - |
| Forensic > Payment trail | Native-feeling controls, negative amounts red, ledger text red/green, table scrolled sideways | `FilterBar` (search, month, live "N payments shown for <Month>", reset); opening-balance rows labelled in words ("Opening balance", "not cash received", "before 17 Nov 2026"); ledger state as a `StatusBadge` with its words; table from `lg`, `RowList` below; `ErrorState` for the trail and for a payments list that did not load; filtered and none empty states; the sum says opening balances are left out | yes / yes / yes / yes | yes | - |
| Forensic > Student accounts (`StudentAuditRoster`) | Search and selects unlabelled; "paid" was recorded money; green/red balances with no word | `FilterBar` with labelled Show / Sort by selects and a live count; balance shows the word "owes" / "credit"; "recorded" instead of "paid"; skeleton, `ErrorState` + Retry, filtered and none empty states | yes / yes / yes / yes | rows already stack | - |
| Student audit panel (`StudentAuditPanel`) | Table scrolled sideways on a phone; green and red amounts with no word; a plain error line | Cards on a phone (same figures, same detail); the month detail moved to one `MonthDetail` used by both forms; row toggle is a real button with `aria-expanded`; `Signed` adds "owes" / "credit"; money recorded stays ink; "Adjustment: not cash received" on adjustment events; "Recorded" in the headings with a sentence; skeleton and `ErrorState` + Retry | yes / yes (existing text) / yes / yes | yes | - |
| Printed statement (`StudentStatementPrint`) | - | NOT changed. It is a hidden print-only portal; it has no screen presentation. It uses raw colours on purpose (paper), and what it prints must not change | n/a | n/a | - |
| CheckBadge | `bg-hec-danger` with `text-white` | `bg-hec-danger-fill` with `text-hec-on-danger`; the number is the hook's | n/a | n/a | - |

## 2. Defect fixes made

- `ProblemsList.tsx` (zero state): before, "Nothing needs you" showed even when a check could not run. After, with notes it reads "No problems are listed ... this list may be incomplete" and lists them. The list's length and order are untouched.
- `PendingChangeBills.tsx` (was `:104`): before, a failed, loading or empty read all returned nothing. After, each is shown.
- `ExecutiveReport.tsx`: the Net profit figure was green when positive (green means fully paid only): now ink, red only with "Loss". The changes against last month had no direction word: now "Up" / "Down" / "same as last month". Failed reads were a red sentence or a spinner forever: now `ErrorState` + Retry.
- `OperationalReports.tsx`: the cancelled-sessions count showed 0 while loading or after a failed read; profit coloured green/red; class profit cells now ink with "Loss" when negative.
- `PaymentDetailsTable.tsx`: a failed read drew an empty table and a total of 0; now it says the figures are unavailable.
- `ClosedMonthChanges.tsx`, `ProblemsList.tsx`, `AttendanceEvidenceCheck.tsx`, `SiblingSwaps.tsx`, `TuitionBillCheck.tsx`, `PendingChangeBills.tsx`: every apply now sits behind `ConfirmApply` (title with the count, what will change, "Keep ..." button first and focused, verb and a busy label). The handlers they call are the same functions, called once, with the same arguments, in the same order.
- `StudentAuditRoster.tsx` / `StudentAuditPanel.tsx`: money recorded on the bills was labelled "Paid" and could include opening balances; now "Recorded", with a sentence. Adjustment events say they are not cash received.

## 3. Strings added (English only; these admin screens have no Vietnamese today)

Reports header: "Executive summary, school-wide detail, a forensic trace of every payment and account, and the checks that say what is wrong." Checks: "Each check in full", "No problems", "Nothing needs you", "No problems are listed", "Some checks could not run, so this list may be incomplete:", "Working...", "Close without approving", "Charge X for <Month>?", "Keep the bill as charged", "Change the bill". Steps: "What the check found", "Save the bills again", "Recalculate N bills", "Keep the bills as they are", "What is waiting", "Work the bills out again", "Finish N changes", "Leave them waiting", "Check what proof would fill in", "Discard this check", "Fill in the marks", "Add N and correct M marks", "Do not fill in", "Check a month (changes nothing)", "Move the discounts", "Do not move them", "Check the closed months (changes nothing)", "Approve a bill, one at a time". Reports: "Up / Down X vs last month", "Loss", "+N short / -N clear", "Recorded on the bill", "Bill last updated", "Opening balance / not cash received", "owes / credit", "Adjustment: not cash received". Executive profit sentence: "Charged tuition is the sum of the month's saved bills. If payroll could not be read, it shows 0 ₫ here." (true of `useFinanceSummary`; see Needs the lead).

## 4. Needs the lead

- `src/hooks/useFinanceSummary.ts` (not mine): `payrollError ? 0 : ...` returns 0 for payroll and a wrong net profit when calculate-payroll fails, with no flag (FinanceSummary uses `useFinanceOverview`, which has `payrollUnavailable`). I could only say so in the Executive's sentence. Suggested change: expose `payrollUnavailable` there, then the Executive can read "figure unavailable".
- `src/hooks/useCheckProblems.ts` (not mine): the hook has no whole-list error, only `notes`. A failed read of the problems is therefore a note, never "No problems" (the zero state names the incomplete case), but there is no Retry on the list itself.
- `finance/MonthMoneyTiles.tsx` exports `Tile`; the Executive no longer imports it (consumed `MonthMoneyTiles` as it is). Tile is now unused by the package: the tuition package may remove it.
- `ConfirmApply` (in my `checkParts.tsx`) closes after the handler finishes, like `ConfirmDestructiveDialog`; the failure stays a toast, as the handlers report it themselves.
- Type-check, render and run `scripts/checkProblems.test.ts`, `closed-month-changes.test.mjs`, `tuition-bill-check.test.mjs`, `attendance-proof.test.mjs`, `sibling-swap.test.mjs`, `class-tuition.test.mjs`, `payment-checks.test.mjs`. Look by eye at: Reports > Checks at 375 px with a problem that has an approve action (`?tab=reports&view=checks`); the dry-run to apply sequence of the attendance check and of sibling swaps; a held closed-month bill opened at 375 and 1280 px; Class finance at 768 (below `lg` it is the card list); Forensic > Student accounts with `?tab=reports&sub=students` (the depth state starts on Executive, so open Forensic first).
- `MonthDetail` in `StudentAuditPanel.tsx` repeats two display-only lines (`stored`, `payable`) that `MonthRow` also uses; the formulas are copied unchanged. A shared helper would have to live in `src/lib` (not mine).

## 5. Needs backend

Nothing for this package. (Retry for the whole problems list would need `useCheckProblems` to return the queries' `refetch`.)

## 6. Files deleted

None.

## Money lines untouched

For every file I edited I ran `git diff b881ee85 -- <file>` and read it, and also compared, with a script, every removed line against every added line for server calls, dry-run flags, queries, sums, rounding and the "Keep as charged" storage (`supabase.`, `.from(`, `.rpc(`, `invoke(`, `manageSession`, `approveClosedBill`, `keepAsCharged`, `buildProblems`, `problemLines`, `Math.`, `reduce(`, `localStorage`, `dryRun`, `p_dry_run`, `swapByPayments`, `queryFn`, `queryKey`, `useQuery(`, `fetchBill`, `fetchAttendance`, `callApply`, `heldRows`, `heldTotals`, `monthTotals`, `sumKnown`, `breakEven(`, `forgone`, `tuitionByClass`, `splitPayroll`, `ledgerByPayment`, `body:`). Every such line is identical before and after (current line numbers below), except these, none of which changes a call, an argument or a figure: the three `useQuery` destructurings in OperationalReports and the one in PaymentDetailsTable gained `isLoading` / `isError` / `refetch` / `isFetching` (the query bodies are unchanged); `ExecutiveReport`'s `Delta` component became `deltaOf` (same subtraction and the same `formatVND(Math.abs(d))`, now printed as a sentence); `ClosedMonthChanges`' difference is printed through `diffText` (same sign test and `formatVND(Math.abs(r.difference))`); `StudentAuditPanel`'s `stored` line moved into `MonthDetail` unchanged.

| File | Lines holding server calls, dry-run flags and calculations (current numbering) |
|---|---|
| TuitionBillCheck.tsx | 39-48 (the two reads), 51-79 (`recalculate`: `refresh-month-bills` invoke at 54, then the invalidations), `canRecalculate` / `future` at 36-37 |
| PendingChangeBills.tsx | 46-69 (the read of both views and `money_change_overrides`), 70-105 (`finish`: `guarded-change-refresh` at 78, `manageSession("refresh-tuition")` at 86, invalidations), 134 (`bills`, a count for display) |
| AttendanceEvidenceCheck.tsx | 40-44 (read), 46-82 (`reload`, `markPresent`: `mark-attendance` 51, `calculate-tuition` 62), 84-88 (`callApply`, `attendance_apply_evidence` with `p_dry_run` 85), 90-115 (`preview` dry run, `apply`), 117-135 (`refreshMonth`, `refresh-month-bills` 120) |
| ClosedMonthChanges.tsx | 201-263 (`check`: the invoices read at 210, the students read at 233, `calculate-tuition-bulk` at 244, `BULK_CHUNK`), 265-287 (`approve`: `approveClosedBill` at 274, invalidations) |
| SiblingSwaps.tsx | 63-75 (audit_log read), 77-100 (`run(dryRun)`: `compute-sibling-discounts` at 80 with `swapByPayments: true, dryRun` at 81; the dry run first, then the apply from the confirm), 102 (`wouldMove`) |
| reports/ProblemsList.tsx | 161-219 (`refresh` and `run`: `calculate-tuition` 172 and 205, `approveClosedBill` 178, `keepAsCharged` 182, `guarded-change-refresh` 187, `manageSession` 191, `mark-attendance` 198); only `toast.` became `say.` (which calls `toast.` first) inside it |
| reports/ChecksPanel.tsx | no server call; the `MonthPicker` state and the five checks in the same order |
| reports/ExecutiveReport.tsx | 33-62 (`monthOptions`, `useTrend` and its invoices read, `monthTotals`), 67 (`collected`), 94-95 (`margin`, `maxPayable`), the hooks `usePaymentChecks`, `useFinanceSummary` unchanged |
| reports/OperationalReports.tsx | 84-124 (`payrollFor`, `tuitionFor`), 147-187 (cancelled), 189-253 (excused), 255-390 (class finance incl. the three overhead rpcs 286-288 and `tuitionByClass` 294, `splitPayrollByClass` 305, the `Math.round` cells 363-368), 397-417 (`sumKnown`, totals, `breakEven`, `unallocatedOverhead`), 419-449 (`exportClassFinanceCSV`, the CSV contents unchanged), 538 (`Math.round(be.revenuePerStudent)`, moved into `classDetail`) |
| reports/ForensicPaymentTrail.tsx | 21-66 (rows with `ledgerByPayment`, `exportCsv` at 52, `total` at 66), the CSV contents unchanged |
| reports/StudentAuditRoster.tsx | 53-111 (`useRoster`), 151-152 (`owing`, `totalOwed`), the filter and sort in `visible` |
| tabs/PaymentDetailsTable.tsx | 14-27 (read), 29 (`totalPayments`) |
| tabs/ReportsTab.tsx | `useCheckProblems(true)`, `problemLines(checks.problems)`, `print` (`tryMakeDocument("statement", { audit })`, then the print portal: `StudentStatementPrint` rendered once, as before) |
| CheckBadge.tsx | class names only; `total` and `lines` are the caller's |

`git diff b881ee85 -- <file>` shows no change inside any of these ranges beyond the exceptions listed above.

## Round 2 (branch `aurelia/fin-payroll-reports-r2`, base `59204c4f`; written, not run)

Answers R1-FINANCE-PAYROLL-REPORTS (Majors 1, 2, 6; Minors 3, 4, 5, 6).

- Major 1, the lead's named additive edit to `src/hooks/useFinanceSummary.ts` (the whole diff):
  ```
  +  /** calculate-payroll could not be read. ... a caller that shows payroll or a net must read this first. */
  +  payrollUnavailable?: boolean;          (interface FinanceSummaryData, after billsFailed)
  +        payrollUnavailable: payrollFailed,   (returned object, after billsFailed)
  ```
  No existing field, query, fallback or arithmetic changed; `payrollFailed` already existed (`!!payrollError`). ExecutiveReport: with `payrollUnavailable` the Payroll stat reads "Unavailable" ("Payroll could not be read. This is not zero."), with `billsFailed` Tuition charged does the same; in either case Net profit reads "Unavailable" with "Net profit and margin need <payroll / the month's bills>, which could not be read. Retry when it loads." and a Retry (refetch); no margin, no Loss word, no comparison. A comparison is also withheld when LAST month's payroll or bills failed. The caption sentence "If payroll could not be read, it shows 0 ₫ here" is gone. `margin` is still computed exactly as before; it is only not rendered.
- Major 2, ProblemsList: "Nothing needs you" + green tick only when `checks.total === 0` and `checks.notes` is empty ("Every check ran."). With notes and no problems: heading "No problems found so far", a neutral Notice "One check / Some checks could not run, so this is not a full answer:" listing the notes. With notes and problems: heading "N problems found so far" and the same Notice at the top of the list. Counts come only from `checks.total`; the list is `checks.problems` as before; notes are never counted.
- Major 6, AttendanceEvidenceCheck: the range switch is no longer the Section's `action`; it is the first line of the body ("Range: the last 60 days" + outline button, full width on a phone). Grep: no `break-all` in any owned file; no other Checks Section passes `action`.
- Minor 3: break-even cell uses `describeGap` ("(2 clear)", "(3 students short)", "(exactly at break-even)").
- Minor 4: `CheckBadge` in ReportsTab gets `ml-1.5`.
- Minor 5: TuitionBillCheck prints `MMMM YYYY` (`monthLabel`) in every sentence, caption, skeleton label and dialog title; `month` stays the key in calls and queries. AttendanceEvidenceCheck: months in toasts, bill notes, "Refresh bills for <Month>" and the months list in words; lesson dates as "D MMM YYYY". ClosedMonthChanges: "Paid" -> "Recorded" (table and phone), month as "MMMM YYYY".
- Minor 6: StudentAuditPanel `MonthCard` computes `countsDisagree` with MonthRow's exact expression and shows the session count in warn tone with the words "differs from the bill".
- Craft: 44 px and full-width-on-phone for the dry-run and apply buttons in the attendance and bill checks.
- `git diff 59204c4f -- <file>` read for ExecutiveReport, ProblemsList, AttendanceEvidenceCheck, TuitionBillCheck, ClosedMonthChanges, OperationalReports, StudentAuditPanel, ReportsTab, useFinanceSummary: no call, argument, dry-run flag, order of dry run and apply, sum, rounding or CSV changed.

## Round 3 (FIN-R3, branch `aurelia/fin-r3`, base `d6a3f30e`; written, not run)

| Finding | State | Where |
|---|---|---|
| M2 Executive operating costs 0 on a failed read | done | `ExecutiveReport.tsx` reads the new `expendituresFailed`: Operating costs "Unavailable" with "The month's expenditures could not be loaded. This is not zero.", no comparison; Net profit and margin withheld with the existing sentence, now naming every missing part ("the month's bills, payroll and the operating costs") and its Retry; the ops and net comparisons are also withheld when last month's expenditures failed |
| Minor 1 red "Still owed" | done | via `MonthMoneyTiles.tsx` (see FIN-PAY): ink figure, warning word "Unpaid" |
| Minor 5 Checks spinners | done | `motion-safe:animate-spin` in ProblemsList (2), AttendanceEvidenceCheck (3), TuitionBillCheck, ClosedMonthChanges, PendingChangeBills, SiblingSwaps (2) |
| Minor 10 three primaries, double stop | partly | `ProblemsList.tsx`: only the first problem on the screen has a filled button (`primary` prop), every other card is outline. The double stop is in `src/lib/checkProblems.ts:258` (rule module, not mine): see Needs the lead |
| Minor 14 dates | already | Checks use "D MMM YYYY" / month names; the family page and teacher payroll now match (FIN-TUITION, FIN-PAYROLL) |
| M3 figures never wrap | done | OperationalReports (sentences, the profit description), ForensicPaymentTrail (receipts total, by-month lines), ClosedMonthChanges (what changed, confirm dialog), TuitionBillCheck and SiblingSwaps already nowrap where shown |

### Money (from `git diff d6a3f30e -- src`, every hunk read)

| File | State |
|---|---|
| `reports/ExecutiveReport.tsx` | `opsOut` / `prevOpsOut` from the hook's flag; `missing` joins up to three words; `dOps` / `dNet` are the same `deltaOf` calls, now also withheld on a failed expenditures read. `margin`, `collected`, `monthTotals`, the trend read unchanged |
| `reports/ProblemsList.tsx` | a `primary` prop for the button variant; `run`, the confirm flow and the approve reason unchanged |
| `AttendanceEvidenceCheck.tsx`, `TuitionBillCheck.tsx`, `ClosedMonthChanges.tsx`, `PendingChangeBills.tsx`, `SiblingSwaps.tsx` | spinner class; nowrap spans around existing expressions |
| `reports/OperationalReports.tsx`, `reports/ForensicPaymentTrail.tsx` | nowrap spans around existing `formatVND` / `vnd` expressions |

No call, argument, dry-run flag, order of dry run and apply, sum or rounding changed.

### Needs the lead (round 3)

- `src/lib/checkProblems.ts:258`: `${proof}` already ends in a stop, so the sentence reads "during the lesson.. Both cannot be true". Change `the record shows ${proof}. Both cannot be true.` to `the record shows ${proof.replace(/\.$/, "")}. Both cannot be true.` and check `scripts/checkProblems.test.ts` for the sentence.
- Fixtures: Executive with `from("expenditures")` refused (`{ data: null, error: { code: "42501", message: "permission denied for table expenditures" } }`) -> Operating costs and Net Unavailable; the same refusal for the previous month only -> no "vs last month" on Operating costs and Net. Checks with three problems -> one filled button.
